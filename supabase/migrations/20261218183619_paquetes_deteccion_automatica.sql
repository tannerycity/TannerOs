-- 18/12/2026, Mich: "si están en un paquete de 2 días y se detecta que están
-- ocupando 3 días... automáticamente se les cobrará el siguiente paquete,
-- el de 4 días". Confirmado con él: 2 ocasiones (semanas) para disparar el
-- cambio, nunca retroactivo (aplica hasta la siguiente mensualidad), y se le
-- avisa a la familia en su cuenta.
--
-- Todo lo necesario ya existía: los paquetes tanner_2/tanner_4 (con sus
-- precios de 2027), command_set_player_package (que ya difiere el cobro al
-- mes siguiente y nunca es retroactivo) y el sistema de avisos del portal de
-- familia. Lo único que faltaba era la detección automática por asistencia
-- — 111 de 112 jugadores activos no tienen paquete asignado hoy, así que no
-- hace falta configurar a nadie de entrada: la asistencia es la señal.
--
-- command_set_player_package exigía ser Presidencia (auth.uid()), lo cual no
-- existe dentro de un cron. Se separa su lógica en una versión "system" que
-- recibe el actor como parámetro; command_set_player_package sigue validando
-- Presidencia igual que siempre y le delega el trabajo.

create or replace function private.set_player_package_system(p_organization_id uuid, p_player_id uuid, p_package_code text, p_reason text, p_actor_user_id uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  k app.club_packages%rowtype; bp app.billing_profiles%rowtype;
  v_motivo text := nullif(btrim(coalesce(p_reason,'')), '');
  v_hoy date := (now() at time zone 'America/Mexico_City')::date;
  v_mes date; v_sig date; v_grupo text; v_cat text; v_periodo date; v_precio numeric; v_cuota numeric;
  v_gk uuid; v_insc app.academy_enrollments%rowtype; v_antes jsonb; v_inicio_antes date;
begin
  if v_motivo is null or length(v_motivo) < 5 then raise exception 'Escribe el motivo (al menos 5 letras): queda en el registro.'; end if;
  v_mes := date_trunc('month', v_hoy)::date;
  v_sig := (v_mes + interval '1 month')::date;

  select * into k from app.club_packages where organization_id = p_organization_id and code = p_package_code and active;
  if not found then raise exception 'Ese paquete no existe en el club.'; end if;

  if not exists (select 1 from app.players p where p.id = p_player_id and p.organization_id = p_organization_id and p.status = 'active' and p.archived_at is null) then
    raise exception 'Ese Tanner no está activo en el club.';
  end if;

  select c.name, private.category_package_group(c.name, c.package_group) into v_cat, v_grupo
  from app.player_enrollments pe join app.categories c on c.id = pe.category_id and c.organization_id = pe.organization_id
  where pe.organization_id = p_organization_id and pe.player_id = p_player_id and pe.status = 'active'
  order by pe.starts_on desc nulls last limit 1;
  if v_grupo is null then raise exception 'Primero ponle categoría a este Tanner.'; end if;
  if k.audience in ('tanner','baby') and k.audience <> v_grupo then
    raise exception '% es para %, y este Tanner es de %.', k.name, case k.audience when 'baby' then 'Baby Tanner y T6' else 'Tanners' end, v_cat;
  end if;

  select * into bp from app.billing_profiles where organization_id = p_organization_id and player_id = p_player_id for update;
  if not found then
    insert into app.billing_profiles(organization_id, player_id, base_monthly_fee, billing_start, billing_day, status)
    values (p_organization_id, p_player_id, 0, v_sig, 1, 'active') returning * into bp;
  end if;
  v_antes := jsonb_build_object('package', (select code from app.club_packages where id = bp.package_id),
    'fee', bp.base_monthly_fee, 'planId', bp.plan_id, 'feeNote', bp.fee_note, 'billingStart', bp.billing_start);
  v_inicio_antes := bp.billing_start;

  -- Nunca dos veces el mismo mes: si este mes no tiene mensualidad (porque
  -- pagaba por la academia o no pagaba), el paquete empieza el mes que entra.
  if date_trunc('month', bp.billing_start)::date <= v_mes
     and not exists (select 1 from app.charges c where c.organization_id = p_organization_id and c.player_id = p_player_id
                     and c.charge_type = 'monthly_fee' and c.billing_period = v_mes and c.voided_at is null) then
    update app.billing_profiles set billing_start = v_sig where id = bp.id;
  end if;

  update app.billing_profiles
     set package_id = k.id, plan_id = null,
         fee_note = 'Paquete ' || k.name || ': ' || v_motivo, updated_at = now()
   where id = bp.id;

  v_periodo := private.package_target_period(p_organization_id, p_player_id);
  v_precio := private.package_price(k.id, v_periodo);
  if v_precio is null then raise exception '% todavía no tiene precio. Ponle precio en Paquetes.', k.name; end if;

  -- Becas "informativas" de este Tanner: desde hoy descuentan solas.
  update app.player_benefits b
     set calculation_type = case
           when b.benefit_type = 'scholarship_full' or coalesce(b.percentage, 0) >= 100 then 'full_waiver'
           when b.percentage is not null then 'percentage'
           when b.fixed_amount is not null then 'fixed_amount'
           else b.calculation_type end,
         updated_at = now()
   where b.organization_id = p_organization_id and b.player_id = p_player_id and b.active
     and b.calculation_type = 'informational' and b.benefit_type <> 'sponsor_funded';

  v_cuota := private.sync_package_fee(p_organization_id, p_player_id, v_periodo);

  -- Academia de porteros: el paquete de porteros lo inscribe con costo $0 (el
  -- precio va en el paquete); otro paquete lo saca al cierre del mes.
  select a.id into v_gk from app.academies a
  where a.organization_id = p_organization_id and a.academy_type = 'goalkeeper' and a.status = 'active' and a.archived_at is null
  order by a.created_at limit 1;
  select * into v_insc from app.academy_enrollments e
  where e.organization_id = p_organization_id and e.player_id = p_player_id and e.academy_id = v_gk and e.status = 'active'
  order by e.starts_on desc limit 1;
  if k.audience = 'porteros' then
    if v_gk is null then raise exception 'No hay Academia de porteros activa en el club.'; end if;
    if v_insc.id is null then
      insert into app.academy_enrollments(organization_id, academy_id, player_id, starts_on, agreed_fee, status, notes)
      values (p_organization_id, v_gk, p_player_id, v_hoy, 0, 'active', 'Paquete ' || k.name);
    elsif coalesce(v_insc.agreed_fee, -1) <> 0 then
      update app.academy_enrollments set agreed_fee = 0,
        notes = concat_ws(E'\n', nullif(btrim(notes), ''), 'Paquete ' || k.name || ': la academia va incluida en el paquete'), updated_at = now()
      where id = v_insc.id;
    end if;
  elsif v_insc.id is not null then
    update app.academy_enrollments set status = 'cancelled', ends_on = greatest(starts_on, (v_sig - 1)),
      notes = concat_ws(E'\n', nullif(btrim(notes), ''), 'Baja: cambió a paquete ' || k.name), updated_at = now()
    where id = v_insc.id;
  end if;

  insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload, actor_user_id)
  values (p_organization_id, 'PlayerPackageSet', 'player', p_player_id,
    jsonb_build_object('before', v_antes, 'package', k.code, 'packageName', k.name, 'price', v_precio, 'fee', v_cuota,
      'from', v_periodo, 'reason', v_motivo), p_actor_user_id);

  return jsonb_build_object('package', k.code, 'packageName', k.name, 'price', v_precio, 'fee', v_cuota, 'from', v_periodo);
end $function$;

create or replace function private.command_set_player_package(p_organization_id uuid, p_player_id uuid, p_package_code text, p_reason text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
begin
  if not private.is_presidency(p_organization_id) then raise exception 'Not authorized'; end if;
  return private.set_player_package_system(p_organization_id, p_player_id, p_package_code, p_reason, (select auth.uid()));
end $function$;

-- El contador de "ocasiones": una fila por semana (lunes) en que un jugador
-- de paquete de 2 días asistió a más de 2 días. Al llegar a 2 filas se sube
-- de paquete y se borran (ya no hace falta seguir contando).
create table if not exists app.package_overage_weeks (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  player_id uuid not null references app.players(id) on delete cascade,
  week_start date not null,
  days_attended smallint not null,
  package_code text not null,
  package_days smallint not null,
  created_at timestamptz not null default now(),
  unique (organization_id, player_id, week_start)
);
revoke all on app.package_overage_weeks from public, anon, authenticated;

create or replace function private.detect_package_overages(p_organization_id uuid, p_as_of date)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'pg_catalog', 'app', 'public', 'private'
as $function$
declare
  v_fin_semana date := p_as_of - (extract(dow from p_as_of)::int);
  v_ini_semana date := v_fin_semana - 6;
  v_tanner2 uuid; v_tanner4 uuid;
  r record;
  v_guardian_uid uuid;
  v_dias int;
  v_ocasiones int;
  v_cambios int := 0;
begin
  -- Sólo evalúa una semana (lunes a domingo) que ya haya terminado por completo.
  if v_fin_semana >= p_as_of then return jsonb_build_object('cambios', 0); end if;

  select id into v_tanner2 from app.club_packages where organization_id = p_organization_id and code = 'tanner_2' and active;
  select id into v_tanner4 from app.club_packages where organization_id = p_organization_id and code = 'tanner_4' and active;
  if v_tanner2 is null or v_tanner4 is null then return jsonb_build_object('cambios', 0); end if;

  for r in
    select p.id as player_id, p.first_name, pe.category_id
    from app.players p
    join app.player_enrollments pe on pe.player_id = p.id and pe.organization_id = p.organization_id and pe.status = 'active'
    join app.categories c on c.id = pe.category_id and c.organization_id = p.organization_id
    join app.billing_profiles bp on bp.player_id = p.id and bp.organization_id = p.organization_id and bp.status = 'active'
    where p.organization_id = p_organization_id
      and p.status = 'active' and p.archived_at is null
      and private.category_package_group(c.name, c.package_group) = 'tanner'
      and (bp.package_id is null or bp.package_id = v_tanner2)
  loop
    select count(distinct s.id) into v_dias
    from app.sessions s
    join app.attendance_records ar on ar.session_id = s.id and ar.player_id = r.player_id
    where s.organization_id = p_organization_id
      and s.category_id = r.category_id
      and s.session_type = 'training'
      and s.status <> 'cancelled'
      and s.starts_at::date between v_ini_semana and v_fin_semana
      and ar.status in ('present','late');

    if v_dias > 2 then
      insert into app.package_overage_weeks(organization_id, player_id, week_start, days_attended, package_code, package_days)
      values (p_organization_id, r.player_id, v_ini_semana, v_dias, 'tanner_2', 2)
      on conflict (organization_id, player_id, week_start) do nothing;

      select count(*) into v_ocasiones from app.package_overage_weeks
      where organization_id = p_organization_id and player_id = r.player_id;

      if v_ocasiones >= 2 then
        perform private.set_player_package_system(p_organization_id, r.player_id, 'tanner_4',
          'Automático: superó los 2 días de su paquete en ' || v_ocasiones || ' semanas distintas.', null);

        delete from app.package_overage_weeks where organization_id = p_organization_id and player_id = r.player_id;

        for v_guardian_uid in
          select g.user_id from app.player_guardians pg
          join app.guardians g on g.id = pg.guardian_id and g.organization_id = p_organization_id
          where pg.player_id = r.player_id and g.user_id is not null and coalesce(g.status,'active') <> 'inactive'
        loop
          perform private.publish_system_announcement(p_organization_id,
            'Tu paquete de entrenamientos cambió',
            coalesce(r.first_name, 'Tu Tanner') || ' ha estado entrenando más días de los que cubre su paquete de 2 días, así que a partir de tu próxima mensualidad aplica el paquete de 4 días. Si tienes dudas, escríbele al club.',
            'user', v_guardian_uid::text, 'package_overage', r.player_id);
        end loop;

        v_cambios := v_cambios + 1;
      end if;
    end if;
  end loop;

  return jsonb_build_object('semana', v_ini_semana, 'cambios', v_cambios);
end
$function$;

create or replace function private.run_billing_automation()
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'pg_catalog', 'public', 'app', 'private'
as $function$
declare
  r record; v_local_date date; v_local_hour integer; v_period date;
  v_club integer; v_academy integer; v_late integer; v_credit integer; v_paquetes integer;
  v_results jsonb := '[]'::jsonb;
begin
  for r in
    select o.id, o.slug, o.timezone
    from public.organizations o
    join app.billing_policies bp on bp.organization_id = o.id
    where o.status = 'active'
  loop
    v_local_date := (now() at time zone coalesce(nullif(r.timezone,''),'UTC'))::date;
    v_local_hour := extract(hour from (now() at time zone coalesce(nullif(r.timezone,''),'UTC')))::integer;
    if v_local_hour <> 3 then continue; end if;

    v_period := date_trunc('month', v_local_date)::date;
    -- Todos los días, no sólo el 1: alcanza a quien entró a media quincena.
    v_club    := app.generate_monthly_charges(r.id, v_period);
    v_academy := app.generate_academy_charges(r.id, v_period);
    v_late    := app.assess_late_fees(r.id, v_local_date);
    -- Red de seguridad: el trigger ya aplicó lo de los cargos nuevos, pero
    -- esto recoge lo que haya quedado suelto por cualquier otra razón.
    perform private.apply_december_punctuality(r.id, v_local_date);
    perform private.issue_punctuality_kit_codes(r.id, v_local_date);
    v_credit  := app.apply_available_credit(r.id);
    -- h113: quién se está pasando de su paquete de 2 días, semana con semana.
    v_paquetes := (private.detect_package_overages(r.id, v_local_date)->>'cambios')::int;

    v_results := v_results || jsonb_build_array(jsonb_build_object(
      'organization', r.slug,
      'local_date', v_local_date,
      'club_charges_created', v_club,
      'academy_charges_created', v_academy,
      'late_fees_created', v_late,
      'credits_applied', v_credit,
      'package_changes', v_paquetes));
  end loop;
  return v_results;
end $function$;
;
