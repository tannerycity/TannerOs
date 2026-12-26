-- C6 · La cadena del club (30/11/2026)
--
-- Presidencia: "todo es una cadenita: los profes tienen que llenar sus
-- entrenamientos; si no, al director deportivo le tiene que salir para que les
-- esté diciendo, y él tiene que llenar el mes. Y los que somos Presidencia
-- necesitamos ver que hayan hecho todo lo demás. Que tenga trazabilidad."
--
-- Eslabón 1 · Profes: "Mi semana" ya pedía planear la PRÓXIMA semana. Ahora
--   también cuentan las sesiones de ESTA semana que todavía no pasan y no
--   tienen plan (si no la planeó a tiempo, ya no se le olvida).
-- Eslabón 2 · Director deportivo: "Mi semana" ya pedía publicar la Semana
--   Tanner. Ahora también "Plan del mes": el mes en curso si no está
--   publicado y, desde el día 15, el siguiente (límite el 24).
-- Eslabón 3 · Presidencia (y el director): v2_club_chain, la cadena completa
--   en una sola respuesta para la tarjeta "Cadena del club" del Inicio.
--
-- private.week_status se cambia INSERTANDO dos bloques en su lugar exacto; si
-- la función ya no trae los marcadores, la migración falla y no toca nada.

do $migracion$
declare d text; n int;
begin
  d := pg_get_functiondef('private.week_status(uuid,uuid,date)'::regprocedure);
  if position('planeacion_hoy' in d) > 0 then raise notice 'week_status ya trae la cadena'; return; end if;

  -- Eslabón 1: las sesiones de esta semana que vienen y no tienen plan.
  n := length(d);
  d := replace(d, $m$    -- Partidos de sus categorías con resultado.$m$, $n$    -- Cadena (30/11/2026): las sesiones de ESTA semana que todavía no pasan y no tienen plan.
    if v_ini = date_trunc('week', v_hoy)::date then
      select count(*) filter (where x.lista), count(*),
        coalesce(jsonb_agg(jsonb_build_object('text', 'Planea hoy: ' || x.cat || ' · ' || to_char(x.dia, 'DD/MM'), 'href', '/formacion/')
          order by x.dia) filter (where not x.lista), '[]')
        into v_hecho, v_total, v_items
      from (select s.id, c.name as cat, coalesce(s.planned_date, (s.starts_at at time zone 'America/Mexico_City')::date) as dia,
              exists(select 1 from app.session_plans sp where sp.session_id = s.id and sp.ready_at is not null) as lista
            from app.sessions s join app.categories c on c.id = s.category_id
            where s.organization_id = p_organization_id and s.status <> 'cancelled'
              and coalesce(s.planned_date, (s.starts_at at time zone 'America/Mexico_City')::date) between v_ini and v_fin
              and s.starts_at >= now()
              and (s.responsible_user_id = p_user_id or s.category_id = any(v_cats))) x;
      if v_total > 0 then
        v_sec := v_sec || jsonb_build_object('key', 'planeacion_hoy', 'title', 'Planeación de esta semana', 'done', v_hecho, 'total', v_total, 'href', '/formacion/', 'items', v_items);
      end if;
    end if;
    -- Partidos de sus categorías con resultado.$n$);
  if length(d) = n then raise exception 'week_status: no encontré dónde poner la planeación de esta semana'; end if;

  -- Eslabón 2: el plan del mes del director deportivo.
  n := length(d);
  d := replace(d, $m$    -- Categorías sin profe.$m$, $n$    -- Cadena (30/11/2026): el plan del mes (límite el día 24 del mes anterior).
    if coalesce((select (o.settings->'calendar'->>'requirePlan')::boolean from public.organizations o where o.id = p_organization_id), false) then
      declare
        v_ref date := least(v_fin, v_hoy);
        v_act date := date_trunc('month', least(v_fin, v_hoy))::date;
        v_sig date := (date_trunc('month', least(v_fin, v_hoy)) + interval '1 month')::date;
        v_mn text[] := array['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
        v_pa boolean; v_ps boolean; v_t int := 0; v_h int := 0; v_it jsonb := '[]'::jsonb;
      begin
        v_pa := private.month_plan_published(p_organization_id, v_act);
        v_ps := private.month_plan_published(p_organization_id, v_sig);
        if not v_pa then
          v_t := v_t + 1;
          v_it := v_it || jsonb_build_object('text', 'Publica el plan de ' || v_mn[extract(month from v_act)::int], 'href', '/calendario/');
        end if;
        if extract(day from v_ref) >= 15 then
          v_t := v_t + 1;
          if v_ps then v_h := v_h + 1;
          else v_it := v_it || jsonb_build_object('text', 'Publica el plan de ' || v_mn[extract(month from v_sig)::int] || ' (vence el ' || extract(day from private.month_plan_deadline(p_organization_id, v_sig))::int || ')', 'href', '/calendario/');
          end if;
        end if;
        if v_t > 0 then
          v_sec := v_sec || jsonb_build_object('key', 'plan_mes', 'title', 'Plan del mes', 'done', v_h, 'total', v_t, 'href', '/calendario/', 'items', v_it);
        end if;
      end;
    end if;
    -- Categorías sin profe.$n$);
  if length(d) = n then raise exception 'week_status: no encontré dónde poner el plan del mes'; end if;

  execute d;
end
$migracion$;

-- Eslabón 3: la cadena completa (Presidencia y Dirección deportiva).
create or replace function private.query_club_chain(p_organization_id uuid)
returns jsonb language plpgsql stable security definer
set search_path to 'pg_catalog','public','app','private'
as $function$
declare
  v_tz text; v_hoy date; v_ini date; v_act date; v_sig date; v_require boolean;
  v_mn text[] := array['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
  v jsonb;
begin
  if not (private.is_presidency(p_organization_id) or private.has_module_access(p_organization_id, 'formacion_direccion', false)) then
    raise exception 'Not authorized';
  end if;
  select coalesce(nullif(o.timezone,''),'America/Mexico_City'), coalesce((o.settings->'calendar'->>'requirePlan')::boolean, false)
    into v_tz, v_require from public.organizations o where o.id = p_organization_id;
  v_hoy := (now() at time zone v_tz)::date;
  v_ini := date_trunc('week', v_hoy)::date;
  v_act := date_trunc('month', v_hoy)::date;
  v_sig := (v_act + interval '1 month')::date;

  with ses as (
    select s.id, s.category_id, c.name cat, coalesce(s.planned_date, (s.starts_at at time zone v_tz)::date) dia, s.starts_at, s.ends_at,
      exists(select 1 from app.session_plans sp where sp.session_id = s.id and sp.ready_at is not null) plan_listo,
      exists(select 1 from app.attendance_records ar where ar.session_id = s.id) con_lista
    from app.sessions s join app.categories c on c.id = s.category_id
    where s.organization_id = p_organization_id and coalesce(s.status,'') <> 'cancelled' and s.session_type = 'training'
      and coalesce(s.planned_date, (s.starts_at at time zone v_tz)::date) between v_ini and v_ini + 13
  ), semana as (
    select x.sem, count(*) total, count(*) filter (where x.plan_listo) listos from (select ses.*, case when dia < v_ini + 7 then 'esta' else 'siguiente' end sem from ses) x group by x.sem
  ), pend as (
    -- Quién debe planes: por categoría, con sus profes asignados.
    select ses.category_id, ses.cat, count(*) faltan,
      (select string_agg(coalesce(nullif(pr.display_name,''),'Sin nombre'), ', ' order by pr.display_name)
         from app.category_staff_assignments a left join public.profiles pr on pr.user_id = a.user_id
         where a.category_id = ses.category_id) profes
    from ses where not ses.plan_listo and coalesce(ses.ends_at, ses.starts_at) >= now()
    group by ses.category_id, ses.cat
  ), retos as (
    select w.wk, count(*) total,
      count(*) filter (where exists(select 1 from app.training_weeks t where t.category_id = w.category_id and t.week_start = w.wk and t.status = 'published' and t.removed_at is null)) publicados
    from (select distinct ses.category_id, date_trunc('week', ses.dia)::date wk from ses) w group by w.wk
  ), listas as (
    select count(*) total, count(*) filter (where con_lista) tomadas from ses where dia < v_ini + 7 and coalesce(ends_at, starts_at) < now()
  )
  select jsonb_build_object(
    'today', v_hoy, 'weekStart', v_ini, 'requirePlan', v_require,
    'plan', jsonb_build_object(
      'current', jsonb_build_object('month', v_act, 'name', v_mn[extract(month from v_act)::int], 'published', private.month_plan_published(p_organization_id, v_act)),
      'next', jsonb_build_object('month', v_sig, 'name', v_mn[extract(month from v_sig)::int], 'published', private.month_plan_published(p_organization_id, v_sig),
                                 'deadline', private.month_plan_deadline(p_organization_id, v_sig))),
    'retos', jsonb_build_object(
      'esta', coalesce((select jsonb_build_object('total', total, 'published', publicados) from retos where wk = v_ini), jsonb_build_object('total', 0, 'published', 0)),
      'siguiente', coalesce((select jsonb_build_object('total', total, 'published', publicados) from retos where wk = v_ini + 7), jsonb_build_object('total', 0, 'published', 0))),
    'planes', jsonb_build_object(
      'esta', coalesce((select jsonb_build_object('total', total, 'ready', listos) from semana where sem = 'esta'), jsonb_build_object('total', 0, 'ready', 0)),
      'siguiente', coalesce((select jsonb_build_object('total', total, 'ready', listos) from semana where sem = 'siguiente'), jsonb_build_object('total', 0, 'ready', 0)),
      'pendientes', coalesce((select jsonb_agg(jsonb_build_object('category', cat, 'missing', faltan, 'coaches', profes) order by faltan desc, cat) from pend), '[]'::jsonb)),
    'listas', (select jsonb_build_object('total', total, 'taken', tomadas) from listas)
  ) into v;
  return v;
end $function$;
revoke all on function private.query_club_chain(uuid) from public, anon, authenticated;

create or replace function public.v2_club_chain(organization_id uuid)
returns jsonb language sql stable security definer set search_path to 'pg_catalog','private'
as $$ select private.query_club_chain(organization_id) $$;
revoke all on function public.v2_club_chain(uuid) from public, anon;
grant execute on function public.v2_club_chain(uuid) to authenticated;
;
