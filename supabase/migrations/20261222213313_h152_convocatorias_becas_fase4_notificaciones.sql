-- h152 · Convocatorias de becas, fase 4 — notificaciones (punto 17 del
-- encargo). Campana + push, sin datos sensibles, siempre apuntando al Panel
-- de Familias. Las de la convocatoria (7 días antes, apertura, 2 días antes
-- del cierre, cierre) sólo corren sobre convocatorias YA PUBLICADAS — así
-- Presidencia sigue controlando cuándo "abre" de verdad, como pidió Mich.
-- Las de cambio de estado / resolución van para TODOS los tutores del
-- jugador (igual que la detección de paquetes, h113).

alter table app.scholarship_campaigns
  add column if not exists notified_7_before_open_at timestamptz,
  add column if not exists notified_open_at timestamptz,
  add column if not exists notified_2_before_close_at timestamptz,
  add column if not exists notified_closed_at timestamptz;

create or replace function private.scholarship_campaign_notifications(p_organization_id uuid, p_today date)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'pg_catalog', 'app', 'private'
as $function$
declare c record; v_enviados integer := 0; v_nombre text;
begin
  for c in
    select * from app.scholarship_campaigns
    where organization_id = p_organization_id and lifecycle = 'publicada'
  loop
    v_nombre := initcap(c.season) || ' ' || c.year;

    if c.notified_7_before_open_at is null and p_today >= (c.application_open_at - 7) and p_today < c.application_open_at then
      perform private.publish_system_announcement(p_organization_id,
        'Próxima convocatoria de becas',
        'En unos días abre la convocatoria de becas ' || v_nombre || '. Revisa el Panel de Familias para prepararte.',
        'familias', '', 'scholarship_campaign', c.id);
      update app.scholarship_campaigns set notified_7_before_open_at = now() where id = c.id;
      v_enviados := v_enviados + 1;
    end if;

    if c.notified_open_at is null and p_today >= c.application_open_at and p_today <= c.application_close_at then
      perform private.publish_system_announcement(p_organization_id,
        'Ya puedes solicitar tu beca',
        'Ya puedes solicitar una beca para la próxima temporada. Entra al Panel de Familias.',
        'familias', '', 'scholarship_campaign', c.id);
      update app.scholarship_campaigns set notified_open_at = now() where id = c.id;
      v_enviados := v_enviados + 1;
    end if;

    if c.notified_2_before_close_at is null and p_today >= (c.application_close_at - 2) and p_today < c.application_close_at then
      perform private.publish_system_announcement(p_organization_id,
        'La convocatoria de becas cierra pronto',
        'La convocatoria de becas ' || v_nombre || ' cierra en 2 días. Si vas a solicitar, hazlo desde el Panel de Familias.',
        'familias', '', 'scholarship_campaign', c.id);
      update app.scholarship_campaigns set notified_2_before_close_at = now() where id = c.id;
      v_enviados := v_enviados + 1;
    end if;

    if c.notified_closed_at is null and p_today >= c.application_close_at then
      perform private.publish_system_announcement(p_organization_id,
        'La convocatoria de becas ha cerrado',
        'La convocatoria de becas ' || v_nombre || ' ha cerrado. Revisa el estado de tu solicitud en el Panel de Familias.',
        'familias', '', 'scholarship_campaign', c.id);
      update app.scholarship_campaigns set notified_closed_at = now() where id = c.id;
      v_enviados := v_enviados + 1;
    end if;
  end loop;
  return jsonb_build_object('enviados', v_enviados);
end $function$;
revoke all on function private.scholarship_campaign_notifications(uuid, date) from public, anon, authenticated;

-- Engancha al cron nocturno que ya corre h113 (paquetes).
create or replace function private.run_billing_automation()
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'pg_catalog', 'public', 'app', 'private'
as $function$
declare
  r record; v_local_date date; v_local_hour integer; v_period date;
  v_club integer; v_academy integer; v_late integer; v_credit integer; v_paquetes integer; v_becas integer;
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
    v_club    := app.generate_monthly_charges(r.id, v_period);
    v_academy := app.generate_academy_charges(r.id, v_period);
    v_late    := app.assess_late_fees(r.id, v_local_date);
    perform private.apply_december_punctuality(r.id, v_local_date);
    perform private.issue_punctuality_kit_codes(r.id, v_local_date);
    v_credit  := app.apply_available_credit(r.id);
    v_paquetes := (private.detect_package_overages(r.id, v_local_date)->>'cambios')::int;
    -- h152: avisos de convocatoria de becas (7 días antes / apertura / 2 días antes de cerrar / cierre).
    v_becas := (private.scholarship_campaign_notifications(r.id, v_local_date)->>'enviados')::int;

    v_results := v_results || jsonb_build_array(jsonb_build_object(
      'organization', r.slug,
      'local_date', v_local_date,
      'club_charges_created', v_club,
      'academy_charges_created', v_academy,
      'late_fees_created', v_late,
      'credits_applied', v_credit,
      'package_changes', v_paquetes,
      'scholarship_notifications', v_becas));
  end loop;
  return v_results;
end $function$;

-- Avisa a todos los tutores del jugador cuando su solicitud cambia de estado.
create or replace function private.scholarship_application_advance(p_organization_id uuid, p_id uuid, p_new_status text, p_note text default null::text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'pg_catalog', 'app', 'public', 'private'
as $function$
declare a app.scholarship_applications; v_ok boolean := false; v_guardian_uid uuid; v_nombre text;
begin
  if not private.puede_ver_becas(p_organization_id) then raise exception 'Not authorized'; end if;
  select * into a from app.scholarship_applications where id=p_id and organization_id=p_organization_id for update;
  if not found then raise exception 'Solicitud no encontrada'; end if;

  if p_new_status = 'retirada' then
    v_ok := a.status not in ('aprobada','no_aprobada','retirada');
  else
    v_ok := (a.status='enviada' and p_new_status in ('en_revision_administrativa'))
         or (a.status='en_revision_administrativa' and p_new_status in ('info_pendiente','en_evaluacion'))
         or (a.status='info_pendiente' and p_new_status in ('en_revision_administrativa'))
         or (a.status='en_evaluacion' and p_new_status in ('comite'))
         or (a.status='comite' and p_new_status in ('presidencia'));
  end if;
  if not v_ok then raise exception 'No se puede mover de "%" a "%".', a.status, p_new_status; end if;

  update app.scholarship_applications set
    status=p_new_status,
    info_requested_note = case when p_new_status='info_pendiente' then p_note else info_requested_note end,
    committee_note = case when p_new_status in ('comite','presidencia') then coalesce(p_note,committee_note) else committee_note end,
    updated_at=now()
  where id=p_id;

  insert into app.domain_events(organization_id,event_type,aggregate_type,aggregate_id,payload,actor_user_id)
  values (p_organization_id,'ScholarshipApplicationAdvanced','scholarship_application',p_id,
    jsonb_build_object('from',a.status,'to',p_new_status,'note',p_note), auth.uid());

  select pl.first_name into v_nombre from app.players pl where pl.id = a.player_id;
  for v_guardian_uid in
    select g.user_id from app.player_guardians pg
    join app.guardians g on g.id = pg.guardian_id and g.organization_id = p_organization_id
    where pg.player_id = a.player_id and g.user_id is not null and coalesce(g.status,'active') <> 'inactive'
  loop
    perform private.publish_system_announcement(p_organization_id,
      'Tu solicitud de beca cambió de estado',
      'La solicitud de ' || coalesce(v_nombre,'tu Tanner') || ' tiene una actualización. Revísala en el Panel de Familias.',
      'user', v_guardian_uid::text, 'scholarship_application', p_id);
  end loop;

  return jsonb_build_object('id',p_id,'status',p_new_status);
end $function$;

-- Avisa a todos los tutores del jugador cuando se resuelve (aprobada o no).
create or replace function private.scholarship_application_decide(p_organization_id uuid, p_id uuid, p_decision text, p_percentage numeric default null::numeric, p_duration_months integer default null::integer, p_starts_on date default null::date, p_ends_on date default null::date, p_covers text[] default null::text[], p_note text default null::text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'pg_catalog', 'app', 'public', 'private'
as $function$
declare
  a app.scholarship_applications; s app.scholarship_settings;
  v_benefit_type text; v_funding text; v_benefit_id uuid; v_cap_exceeded boolean := false;
  v_full_count integer; v_guardian_uid uuid; v_nombre text;
begin
  if not private.is_presidency(p_organization_id) then raise exception 'Not authorized'; end if;
  if p_decision not in ('aprobada','no_aprobada') then raise exception 'Decisión inválida'; end if;

  select * into a from app.scholarship_applications where id=p_id and organization_id=p_organization_id for update;
  if not found then raise exception 'Solicitud no encontrada'; end if;
  if a.status in ('aprobada','no_aprobada','retirada') then raise exception 'Esta solicitud ya se cerró.'; end if;

  select pl.first_name into v_nombre from app.players pl where pl.id = a.player_id;

  if p_decision = 'no_aprobada' then
    update app.scholarship_applications set status='no_aprobada', decision_note=p_note,
      decided_by_user_id=auth.uid(), decided_at=now(), updated_at=now() where id=p_id;
    insert into app.domain_events(organization_id,event_type,aggregate_type,aggregate_id,payload,actor_user_id)
    values (p_organization_id,'ScholarshipRejected','scholarship_application',p_id,jsonb_build_object('note',p_note), auth.uid());

    for v_guardian_uid in
      select g.user_id from app.player_guardians pg
      join app.guardians g on g.id = pg.guardian_id and g.organization_id = p_organization_id
      where pg.player_id = a.player_id and g.user_id is not null and coalesce(g.status,'active') <> 'inactive'
    loop
      perform private.publish_system_announcement(p_organization_id,
        'Ya puedes consultar el resultado de tu solicitud',
        'Tannery City ya resolvió la solicitud de beca de ' || coalesce(v_nombre,'tu Tanner') || '. Consulta el resultado en el Panel de Familias.',
        'user', v_guardian_uid::text, 'scholarship_application', p_id);
    end loop;

    return jsonb_build_object('id',p_id,'status','no_aprobada');
  end if;

  select * into s from app.scholarship_settings where organization_id=p_organization_id;
  if p_percentage is null then raise exception 'Indica el porcentaje que Tannery City otorga.'; end if;
  if p_percentage < coalesce(s.min_percentage,10) or p_percentage > 100 then
    raise exception 'El apoyo debe ir de % a 100%%.', coalesce(s.min_percentage,10);
  end if;
  if p_starts_on is null then raise exception 'Indica la fecha de inicio del apoyo.'; end if;

  if p_percentage = 100 and a.modality <> 'curtibrother' then
    select count(*) into v_full_count from app.player_benefits
     where organization_id=p_organization_id and active=true and percentage=100
       and scholarship_modality is not null and scholarship_modality <> 'curtibrother';
    if v_full_count >= coalesce(s.max_full_scholarships,3) then v_cap_exceeded := true; end if;
  end if;

  v_benefit_type := case when a.modality='curtibrother' then 'sponsor_funded'
                         when p_percentage=100 then 'scholarship_full'
                         else 'scholarship_partial' end;
  v_funding := case when a.modality='curtibrother' then 'Curtibrother' else 'Tannery City' end;

  update app.player_benefits set active=false, updated_at=now()
   where organization_id=p_organization_id and player_id=a.player_id and active=true;

  insert into app.player_benefits(organization_id,player_id,benefit_type,calculation_type,percentage,
    funding_source_name,starts_on,ends_on,active,notes,scholarship_modality,next_review_at,source_application_id)
  values (p_organization_id,a.player_id,v_benefit_type,'percentage',p_percentage,
    v_funding,p_starts_on,p_ends_on,true,p_note,a.modality,(p_starts_on + interval '3 months')::date,p_id)
  returning id into v_benefit_id;

  update app.scholarship_applications set
    status='aprobada', decided_percentage=p_percentage, decided_duration_months=p_duration_months,
    decided_starts_on=p_starts_on, decided_ends_on=p_ends_on, decided_covers=p_covers,
    decision_note=p_note, resulting_benefit_id=v_benefit_id, decided_by_user_id=auth.uid(),
    decided_at=now(), updated_at=now()
  where id=p_id;

  insert into app.domain_events(organization_id,event_type,aggregate_type,aggregate_id,payload,actor_user_id)
  values (p_organization_id,'ScholarshipApproved','scholarship_application',p_id,
    jsonb_build_object('modality',a.modality,'percentage',p_percentage,'benefitId',v_benefit_id,'capExceeded',v_cap_exceeded), auth.uid());

  for v_guardian_uid in
    select g.user_id from app.player_guardians pg
    join app.guardians g on g.id = pg.guardian_id and g.organization_id = p_organization_id
    where pg.player_id = a.player_id and g.user_id is not null and coalesce(g.status,'active') <> 'inactive'
  loop
    perform private.publish_system_announcement(p_organization_id,
      'Ya puedes consultar el resultado de tu solicitud',
      'Tannery City ya resolvió la solicitud de beca de ' || coalesce(v_nombre,'tu Tanner') || '. Consulta el resultado en el Panel de Familias.',
      'user', v_guardian_uid::text, 'scholarship_application', p_id);
  end loop;

  return jsonb_build_object('id',p_id,'status','aprobada','resultingBenefitId',v_benefit_id,'capExceeded',v_cap_exceeded);
end $function$;
;
