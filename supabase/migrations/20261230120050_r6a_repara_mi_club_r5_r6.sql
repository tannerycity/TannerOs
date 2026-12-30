-- r6a · Repara Mi Club FC: rehace r5 y r6 sin repetir nada (30/12/2026).
--
-- Mi Club FC copió su estructura de Tannery antes de que r5 y r6 se aplicaran,
-- y su historial después: quedaron anotadas sin correr allá, y r6b tronó
-- ("private.training_impacts no existe"). Esta migración va entre r6 y r6b y
-- vuelve a crear lo de r5 y r6. Todo es repetible:
--   · r5 reemplaza public_calendar y portal_calendar sólo si no tienen ya el
--     cambio; las funciones son create or replace; el cron revisa si existe.
--   · r6 son create or replace y el disparador se borra y se vuelve a crear.
-- En Tannery no cambia nada: ya tiene todo.
-- repetible

-- ===== r5 =====
do $$
declare v_def text; v_viejo text; v_nuevo text;
begin
  v_def := pg_get_functiondef('private.public_calendar(text,timestamptz,timestamptz)'::regprocedure);
  v_viejo := $v$    select coalesce(jsonb_agg(r.item - 'sourceId' order by r.sort_at), '[]'::jsonb) into v_items
    from private.calendar_rule_items(v_org, p_from, p_to) r;$v$;
  v_nuevo := $v$    -- r5: sin Plan del mes publicado, igual salen las fechas de pago, los
    -- eventos publicados para familias y los días sin entreno.
    with items as (
      select r.sort_at, r.item - 'sourceId' as item from private.calendar_rule_items(v_org, p_from, p_to) r
      union all
      select e.starts_at, jsonb_build_object('source','event','title',e.title,'startsAt',e.starts_at,'endsAt',null,'allDay',e.all_day or e.time_tbd,
          'kind',coalesce(e.event_type,'event'),'family',private.calendar_event_family(coalesce(e.event_type,'event')),
          'location',e.location,'status',coalesce(e.status,'scheduled'),'detail',concat_ws(' · ',e.rival,e.jersey),
          'endsOn',e.ends_on,'timeTbd',e.time_tbd,'description',e.description,
          'categories',(select jsonb_agg(c.name order by c.sort_order,c.name) from app.categories c where c.organization_id=e.organization_id and c.id=any(e.audience_category_ids)))
      from app.club_events e
      where e.organization_id=v_org and e.archived_at is null and e.starts_at is not null
        and e.starts_at>=p_from and e.starts_at<p_to
        and coalesce(e.status,'scheduled') <> 'cancelled'
        and e.visibility = 'families' and e.published_at is not null
        and private.calendar_event_family(coalesce(e.event_type,'event')) <> 'internal'
      union all
      select make_timestamptz(extract(year from x.date)::int,extract(month from x.date)::int,extract(day from x.date)::int,12,0,0,v_tz),
        jsonb_build_object('source','sin_entreno','title',x.reason,
          'startsAt',make_timestamptz(extract(year from x.date)::int,extract(month from x.date)::int,extract(day from x.date)::int,12,0,0,v_tz),
          'endsAt',null,'allDay',true,'kind','no_training','family','closed','location',null,'status','scheduled','detail',x.cats)
      from (
        select e.date, coalesce(nullif(btrim(e.reason),''),'Sin entrenamiento') as reason,
               case when bool_or(e.category_id is null) then null else string_agg(distinct c.name, ' · ') end as cats
        from app.schedule_exceptions e
        left join app.categories c on c.id=e.category_id and c.organization_id=e.organization_id
        where e.organization_id=v_org and e.kind='cancelacion' and e.voided_at is null
          and e.date >= (p_from at time zone v_tz)::date and e.date < (p_to at time zone v_tz)::date
        group by e.date, coalesce(nullif(btrim(e.reason),''),'Sin entrenamiento')
      ) x
    )
    select coalesce(jsonb_agg(item order by sort_at),'[]'::jsonb) into v_items from items;$v$;
  if position(v_viejo in v_def) = 0 then
    if position('r5: sin Plan del mes' in v_def) > 0 then return; end if;
    raise exception 'public_calendar cambió: revisa r5';
  end if;
  execute replace(v_def, v_viejo, v_nuevo);
end $$;

-- 2 ------------------------------------------------------------------------
do $$
declare v_def text;
begin
  v_def := pg_get_functiondef('private.portal_calendar(timestamptz,timestamptz)'::regprocedure);
  if position('v_eventos' in v_def) > 0 then return; end if;
  if position('declare g app.guardians; v_sesiones jsonb; v_cumples jsonb;' in v_def) = 0
     or position('  return v_sesiones || v_cumples;' in v_def) = 0 then raise exception 'portal_calendar cambió: revisa r5'; end if;
  v_def := replace(v_def, 'declare g app.guardians; v_sesiones jsonb; v_cumples jsonb;',
                          'declare g app.guardians; v_sesiones jsonb; v_cumples jsonb; v_eventos jsonb; v_tz text;');
  v_def := replace(v_def, '  return v_sesiones || v_cumples;', $v$  -- r5: eventos publicados del club y días sin entreno que les tocan.
  select coalesce(nullif(o.timezone,''), 'America/Mexico_City') into v_tz from public.organizations o where o.id = g.organization_id;
  with mis_cats as (
    select distinct pe.category_id from app.player_enrollments pe
     where pe.player_id in (select player_id from private.portal_player_ids()) and pe.category_id is not null
  ), ev as (
    select e.starts_at as orden, jsonb_build_object(
      'id', 'ev-' || e.id, 'title', e.title, 'starts_at', e.starts_at, 'ends_at', null, 'location', e.location,
      'type', coalesce(e.event_type, 'event'), 'kind', 'event', 'mine', true,
      'category', (select string_agg(c.name, ' · ' order by c.sort_order, c.name) from app.categories c
                    where c.organization_id = e.organization_id and c.id = any(e.audience_category_ids)),
      'allDay', e.all_day or e.time_tbd, 'timeTbd', e.time_tbd, 'endsOn', e.ends_on, 'description', e.description) as j
      from app.club_events e
     where e.organization_id = g.organization_id and e.archived_at is null and e.starts_at is not null
       and e.starts_at >= p_from and e.starts_at <= p_to
       and coalesce(e.status, 'scheduled') <> 'cancelled'
       and e.visibility = 'families' and e.published_at is not null
       and private.calendar_event_family(coalesce(e.event_type, 'event')) <> 'internal'
       and (coalesce(cardinality(e.audience_category_ids), 0) = 0 or e.audience_category_ids && array(select category_id from mis_cats))
    union all
    select make_timestamptz(extract(year from x.date)::int, extract(month from x.date)::int, extract(day from x.date)::int, 12, 0, 0, v_tz),
      jsonb_build_object('id', 'sin-' || x.date, 'title', x.reason,
        'starts_at', make_timestamptz(extract(year from x.date)::int, extract(month from x.date)::int, extract(day from x.date)::int, 12, 0, 0, v_tz),
        'ends_at', null, 'location', null, 'type', 'no_training', 'kind', 'no_training', 'mine', true, 'category', x.cats, 'allDay', true)
      from (
        select s.date, coalesce(nullif(btrim(s.reason), ''), 'Sin entrenamiento') as reason,
               case when bool_or(s.category_id is null) then null else string_agg(distinct c.name, ' · ') end as cats
          from app.schedule_exceptions s
          left join app.categories c on c.id = s.category_id and c.organization_id = s.organization_id
         where s.organization_id = g.organization_id and s.kind = 'cancelacion' and s.voided_at is null and s.slot_id is null
           and (s.category_id is null or s.category_id in (select category_id from mis_cats))
           and s.date >= (p_from at time zone v_tz)::date and s.date <= (p_to at time zone v_tz)::date
         group by s.date, coalesce(nullif(btrim(s.reason), ''), 'Sin entrenamiento')
      ) x
  )
  select coalesce(jsonb_agg(j order by orden), '[]'::jsonb) into v_eventos from ev;
  return v_sesiones || v_cumples || v_eventos;$v$);
  execute v_def;
end $$;

-- 3 ------------------------------------------------------------------------
create or replace function private.command_check_plan_task(p_org uuid, p_idea uuid, p_index integer, p_done boolean)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_row app.ideas; v_n int; v_hechos int;
begin
  if not private.can_plan_year(p_org) then raise exception 'Not authorized'; end if;
  select * into v_row from app.ideas i
   where i.id = p_idea and i.organization_id = p_org and i.status <> 'archived'
     and (i.club_event_id is not null or i.source_key like 'roadmap-%')
   for update;
  if v_row.id is null then raise exception 'Ese pendiente ya no existe'; end if;
  v_n := coalesce(jsonb_array_length(v_row.checklist), 0);
  if p_index >= 0 then
    if p_index >= v_n then raise exception 'Ese punto ya no existe'; end if;
    v_row.checklist := jsonb_set(v_row.checklist, array[p_index::text, 'done'], to_jsonb(coalesce(p_done, false)));
    select count(*) filter (where coalesce((x->>'done')::boolean, false)) into v_hechos from jsonb_array_elements(v_row.checklist) x;
    v_row.status := case when v_hechos = v_n then 'done' when v_hechos > 0 then 'doing' when v_row.status in ('doing', 'done') then 'todo' else v_row.status end;
  else
    -- Sin checklist: la tarea entera se marca hecha o pendiente.
    v_row.status := case when p_done then 'done' else 'todo' end;
  end if;
  update app.ideas i set checklist = v_row.checklist, status = v_row.status, updated_at = now(),
         done_at = case when v_row.status = 'done' then coalesce(i.done_at, now()) end
   where i.id = v_row.id
  returning * into v_row;
  return private.idea_json(v_row);
end $$;
revoke all on function private.command_check_plan_task(uuid, uuid, integer, boolean) from public, anon, authenticated;

create or replace function public.v2_check_plan_task(organization_id uuid, idea_id uuid, item_index integer, done boolean)
 returns jsonb language sql security definer set search_path to ''
as $function$ select private.command_check_plan_task(organization_id, idea_id, item_index, done) $function$;
revoke all on function public.v2_check_plan_task(uuid, uuid, integer, boolean) from public, anon;
grant execute on function public.v2_check_plan_task(uuid, uuid, integer, boolean) to authenticated;

-- 4 ------------------------------------------------------------------------
create or replace function private.avisa_preparacion_de_eventos()
returns integer language plpgsql security definer set search_path to '' as $$
declare r record; u record; v_n int := 0; v_titulo text; v_texto text;
begin
  for r in
    select e.id, e.organization_id, e.title, e.owner_user_id, e.plan_deadline, o.tz,
           (e.starts_at at time zone o.tz)::date as dia, (now() at time zone o.tz)::date as hoy
      from app.club_events e
      join (select id, coalesce(nullif(timezone, ''), 'America/Mexico_City') tz from public.organizations where status = 'active') o
        on o.id = e.organization_id
     where e.archived_at is null and e.plan_year is not null and e.starts_at is not null
       and coalesce(e.status, 'scheduled') <> 'cancelled'
       and coalesce(e.prep_status, 'sin_iniciar') not in ('listo', 'ejecutado')
       and coalesce((e.metadata->>'borrador')::boolean, false) = false
       and extract(hour from now() at time zone o.tz) between 9 and 20
  loop
    if r.plan_deadline = r.hoy then
      v_titulo := 'Hoy se aprueba: ' || r.title; v_texto := 'Hoy es la fecha límite para aprobar su planeación.';
    elsif r.dia - r.hoy = 60 then
      v_titulo := 'Faltan 60 días: ' || r.title; v_texto := 'Es momento de empezar a prepararlo.';
    elsif r.dia - r.hoy = 30 then
      v_titulo := 'Faltan 30 días: ' || r.title; v_texto := 'Ciérralo: proveedores, diseño, comunicación y staff.';
    elsif r.dia - r.hoy = 7 then
      v_titulo := 'Falta una semana: ' || r.title; v_texto := 'Confirma la logística y que todo esté listo.';
    else
      continue;
    end if;
    for u in
      select m.user_id from public.organization_memberships m
       where m.organization_id = r.organization_id and m.active
         and (m.user_id = r.owner_user_id or (r.owner_user_id is null and m.role in ('Presidencia', 'Marketing')))
    loop
      if exists (select 1 from app.announcements a where a.organization_id = r.organization_id and a.source = 'evento_prepara'
                   and a.source_id = r.id and a.audience_value = u.user_id::text and (a.published_at at time zone r.tz)::date = r.hoy) then
        continue;
      end if;
      insert into app.announcements(organization_id, title, body, source, source_id, audience_type, audience_value, published_by)
      values (r.organization_id, v_titulo, v_texto, 'evento_prepara', r.id, 'user', u.user_id::text, null);
      perform private.notify_push(r.organization_id, v_titulo, v_texto, 'user', u.user_id::text, '/marketing/planificacion/');
      v_n := v_n + 1;
    end loop;
  end loop;
  return v_n;
end $$;
revoke all on function private.avisa_preparacion_de_eventos() from public, anon, authenticated;
-- Si la base no tiene pg_cron (otra instalación), la función queda lista y el
-- aviso se programa cuando lo tenga.
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    if not exists (select 1 from cron.job where jobname = 'tanneros-eventos-prepara') then
      perform cron.schedule('tanneros-eventos-prepara', '41 * * * *', 'select private.avisa_preparacion_de_eventos();');
    end if;
  end if;
end $$;

-- ===== r6 =====
create or replace function private.training_impacts(p_org uuid, p_from date, p_to date)
returns jsonb language sql stable security definer set search_path to '' as $$
  with tz as (
    select coalesce(nullif(o.timezone, ''), 'America/Mexico_City') z from public.organizations o where o.id = p_org
  ), cierres as (
    select s.date as dia, case when s.category_id is null then '[]'::jsonb else jsonb_build_array(s.category_id) end as cats,
           'suspended'::text as nivel, coalesce(nullif(btrim(s.reason), ''), 'Sin entrenamiento') as titulo,
           null::text as nota, 'sin_entreno'::text as fuente, null::uuid as evento
      from app.schedule_exceptions s
     where s.organization_id = p_org and s.kind = 'cancelacion' and s.voided_at is null
       and s.date between p_from and p_to
  ), eventos as (
    select g.dia::date as dia, to_jsonb(coalesce(e.audience_category_ids, '{}'::uuid[])) as cats,
           e.training_impact as nivel, e.title as titulo, nullif(btrim(e.impact_note), '') as nota, 'evento'::text as fuente, e.id as evento
      from app.club_events e cross join tz
      cross join lateral generate_series((e.starts_at at time zone tz.z)::date,
                                         greatest(coalesce(e.ends_on, (e.starts_at at time zone tz.z)::date), (e.starts_at at time zone tz.z)::date),
                                         interval '1 day') g(dia)
     where e.organization_id = p_org and e.archived_at is null and e.starts_at is not null
       and coalesce(e.status, 'scheduled') <> 'cancelled'
       and e.training_impact in ('modified', 'suspended')
       and coalesce((e.metadata->>'borrador')::boolean, false) = false
       and g.dia::date between p_from and p_to
  )
  select coalesce(jsonb_agg(jsonb_build_object('date', x.dia, 'categoryIds', x.cats, 'level', x.nivel, 'title', x.titulo,
           'note', x.nota, 'source', x.fuente, 'eventId', x.evento) order by x.dia, x.nivel desc), '[]'::jsonb)
    from (select * from cierres union all select * from eventos) x
$$;
revoke all on function private.training_impacts(uuid, date, date) from public, anon, authenticated;

-- 2. El impacto de un día para una categoría (null = sesión sin categoría) ---
create or replace function private.training_impact_for(p_org uuid, p_date date, p_category uuid)
returns jsonb language sql stable security definer set search_path to '' as $$
  with aplica as (
    select i from jsonb_array_elements(private.training_impacts(p_org, p_date, p_date)) i
     where jsonb_array_length(i->'categoryIds') = 0
        or (p_category is not null and i->'categoryIds' ? p_category::text)
  )
  select jsonb_build_object(
    'level', (select case when count(*) = 0 then 'none' when bool_or(i->>'level' = 'suspended') then 'suspended' else 'modified' end from aplica),
    'items', coalesce((select jsonb_agg(i) from aplica), '[]'::jsonb),
    'reason', (select string_agg(distinct i->>'title', ' · ') from aplica where i->>'level' = 'suspended'),
    'authorized', p_category is not null and exists (
      select 1 from app.schedule_exceptions s where s.organization_id = p_org and s.kind = 'sesion_extra'
         and s.voided_at is null and s.date = p_date and s.category_id = p_category))
$$;
revoke all on function private.training_impact_for(uuid, date, uuid) from public, anon, authenticated;

-- Lanza el error si ese día no hay entreno y no hay sesión extra autorizada.
create or replace function private.assert_training_allowed(p_org uuid, p_date date, p_category uuid)
returns void language plpgsql stable security definer set search_path to '' as $$
declare v jsonb;
begin
  v := private.training_impact_for(p_org, p_date, p_category);
  if v->>'level' = 'suspended' and not coalesce((v->>'authorized')::boolean, false) then
    raise exception 'Ese día no hay entrenamiento (%). Para entrenar, Dirección debe autorizar una sesión extra.', coalesce(v->>'reason', 'suspensión');
  end if;
end $$;
revoke all on function private.assert_training_allowed(uuid, date, uuid) from public, anon, authenticated;

-- 3. Para las pantallas de Formación, Asistencia y Calendario -----------------
create or replace function public.v2_training_impacts(organization_id uuid, from_date date, to_date date)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
  if not (private.has_module_access(organization_id, 'calendar', false) or private.has_module_access(organization_id, 'attendance', false)
          or private.has_module_access(organization_id, 'formacion', false) or private.has_module_access(organization_id, 'formacion_direccion', false)) then
    raise exception 'Not authorized';
  end if;
  if from_date is null or to_date is null or to_date < from_date or to_date - from_date > 62 then raise exception 'Invalid range'; end if;
  return private.training_impacts(organization_id, from_date, to_date);
end $$;
revoke all on function public.v2_training_impacts(uuid, date, date) from public, anon;
grant execute on function public.v2_training_impacts(uuid, date, date) to authenticated;

-- 4. Crear una sesión ordinaria en un día suspendido: no, salvo sesión extra --
create or replace function public.v2_create_attendance_session(organization_id uuid, category_id uuid, starts_at timestamp with time zone,
  ends_at timestamp with time zone default null, title text default null, location text default null)
 returns uuid language plpgsql security definer set search_path to 'pg_catalog', 'private'
as $function$
declare v_tz text;
begin
  if not private.has_module_access(organization_id, 'attendance', true) then raise exception 'Not authorized'; end if;
  select coalesce(nullif(o.timezone, ''), 'America/Mexico_City') into v_tz from public.organizations o where o.id = v2_create_attendance_session.organization_id;
  if starts_at is not null then perform private.assert_training_allowed(organization_id, (starts_at at time zone v_tz)::date, category_id); end if;
  return private.command_create_attendance_session(organization_id, category_id, starts_at, ends_at, title, location);
end $function$;
revoke all on function public.v2_create_attendance_session(uuid, uuid, timestamptz, timestamptz, text, text) from public, anon;
grant execute on function public.v2_create_attendance_session(uuid, uuid, timestamptz, timestamptz, text, text) to authenticated;

create or replace function public.v2_create_academy_session(organization_id uuid, academy_id uuid, starts_at timestamp with time zone,
  ends_at timestamp with time zone default null, title text default null, location text default null, session_type text default 'training')
 returns uuid language plpgsql security definer set search_path to 'pg_catalog', 'private'
as $function$
declare v_tz text;
begin
  select coalesce(nullif(o.timezone, ''), 'America/Mexico_City') into v_tz from public.organizations o where o.id = v2_create_academy_session.organization_id;
  -- Una academia no es categoría: sólo la frena un día sin entreno de todo el club.
  if starts_at is not null and coalesce(session_type, 'training') = 'training' then
    perform private.assert_training_allowed(organization_id, (starts_at at time zone v_tz)::date, null);
  end if;
  return private.command_create_academy_session(organization_id, academy_id, starts_at, ends_at, title, location, session_type);
end $function$;
revoke all on function public.v2_create_academy_session(uuid, uuid, timestamptz, timestamptz, text, text, text) from public, anon;
grant execute on function public.v2_create_academy_session(uuid, uuid, timestamptz, timestamptz, text, text, text) to authenticated;

-- Planear una sesión que cae en un día suspendido: tampoco (sin tocar la sesión).
create or replace function public.v2_save_session_plan(organization_id uuid, session_id uuid, plan jsonb)
 returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare v_dia date; v_cat uuid;
begin
  select (s.starts_at at time zone coalesce(nullif(o.timezone, ''), 'America/Mexico_City'))::date, s.category_id into v_dia, v_cat
    from app.sessions s join public.organizations o on o.id = s.organization_id
   where s.id = v2_save_session_plan.session_id and s.organization_id = v2_save_session_plan.organization_id;
  if v_dia is not null then perform private.assert_training_allowed(v2_save_session_plan.organization_id, v_dia, v_cat); end if;
  return private.command_save_session_plan(organization_id, session_id, plan);
end $function$;
revoke all on function public.v2_save_session_plan(uuid, uuid, jsonb) from public, anon;
grant execute on function public.v2_save_session_plan(uuid, uuid, jsonb) to authenticated;

-- 5. Si un evento cambia y choca con sesiones ya programadas, se avisa ------
create or replace function private.avisa_conflicto_de_evento()
returns trigger language plpgsql security definer set search_path to '' as $$
declare r record; v_tz text; v_desde date; v_hasta date; v_titulo text; v_texto text;
begin
  if new.archived_at is not null or coalesce(new.status, 'scheduled') = 'cancelled' or new.starts_at is null
     or coalesce(new.training_impact, 'none') not in ('modified', 'suspended')
     or coalesce((new.metadata->>'borrador')::boolean, false) then return new; end if;
  if tg_op = 'UPDATE' and old.starts_at is not distinct from new.starts_at and old.ends_on is not distinct from new.ends_on
     and old.training_impact is not distinct from new.training_impact and old.audience_category_ids is not distinct from new.audience_category_ids
     and old.archived_at is not distinct from new.archived_at and old.status is not distinct from new.status
     and coalesce((old.metadata->>'borrador')::boolean, false) = coalesce((new.metadata->>'borrador')::boolean, false) then return new; end if;
  select coalesce(nullif(o.timezone, ''), 'America/Mexico_City') into v_tz from public.organizations o where o.id = new.organization_id;
  v_desde := (new.starts_at at time zone v_tz)::date; v_hasta := greatest(coalesce(new.ends_on, v_desde), v_desde);
  for r in
    select s.responsible_user_id as uid, min((s.starts_at at time zone v_tz)::date) as dia,
           string_agg(distinct coalesce(c.name, 'tu sesión'), ', ') as cats
      from app.sessions s left join app.categories c on c.id = s.category_id
     where s.organization_id = new.organization_id and s.status = 'scheduled' and s.starts_at > now()
       and (s.starts_at at time zone v_tz)::date between v_desde and v_hasta
       and s.responsible_user_id is not null
       and (coalesce(cardinality(new.audience_category_ids), 0) = 0 or s.category_id = any(new.audience_category_ids))
     group by s.responsible_user_id
  loop
    if exists (select 1 from app.announcements a where a.organization_id = new.organization_id and a.source = 'conflicto_evento'
                 and a.source_id = new.id and a.audience_value = r.uid::text and a.published_at > now() - interval '12 hours') then continue; end if;
    v_titulo := case when new.training_impact = 'suspended' then 'Se suspende el entreno: ' else 'Ojo con tu sesión: ' end || new.title;
    v_texto := format('%s el %s choca con %s. Revisa tu planeación; tu sesión no se movió.', new.title, to_char(r.dia, 'DD/MM'), r.cats);
    insert into app.announcements(organization_id, title, body, source, source_id, audience_type, audience_value, published_by)
    values (new.organization_id, v_titulo, v_texto, 'conflicto_evento', new.id, 'user', r.uid::text, null);
    perform private.notify_push(new.organization_id, v_titulo, v_texto, 'user', r.uid::text, '/formacion/');
  end loop;
  return new;
end $$;
revoke all on function private.avisa_conflicto_de_evento() from public, anon, authenticated;
drop trigger if exists club_events_avisa_conflicto on app.club_events;
create trigger club_events_avisa_conflicto after insert or update on app.club_events
  for each row execute function private.avisa_conflicto_de_evento();
