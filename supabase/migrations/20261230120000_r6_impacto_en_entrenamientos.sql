-- r6 · Fase D: los eventos del club y los días sin entreno frente a la
-- planeación deportiva (30/12/2026).
--
-- Presidencia: "Dirección Deportiva debe poder consultar estas actividades
-- desde su planificación habitual". Tres niveles:
--   none       · sin afectación: se planea normal.
--   modified   · un evento del club puede cambiar la sesión: se avisa.
--   suspended  · no hay entreno: no se programa una sesión ordinaria, salvo
--                una "sesión extra" autorizada por Dirección (la excepción
--                que ya existe en app.schedule_exceptions).
--
-- Fuentes (las mismas de siempre, sin tablas nuevas):
--   · app.schedule_exceptions kind='cancelacion' (días sin entreno).
--   · app.club_events con training_impact 'modified' o 'suspended'.
-- Nunca se mueve, borra ni cambia una sesión existente. Si un evento cambia y
-- choca con sesiones ya programadas, se avisa a su responsable.

-- 1. Los impactos de un rango de días ---------------------------------------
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
