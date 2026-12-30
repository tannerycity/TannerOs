-- R1 · Planificación anual · Fase A: el modelo (29/12/2026)
--
-- Presidencia: "Una sola fuente de información, múltiples vistas y cero
-- duplicidad". El roadmap del año NO es otro calendario: es app.club_events con
-- lo que le faltaba para planear (fecha fin, horario por confirmar, a quién va,
-- quién lo lleva, cómo va la preparación, fecha límite, qué le pasa a los
-- entrenos) y los Pendientes de Marketing (app.ideas) ligados a su evento para
-- el checklist y las tareas. Todo es aditivo: lo que ya existe sigue igual.
--
-- Publicación ≠ preparación: `visibility` + `published_at` dicen si las
-- familias lo ven; `prep_status` dice cómo va por dentro. Un evento puede estar
-- publicado y todavía "en preparación".

-- 1) Lo que le faltaba a un evento ------------------------------------------
alter table app.club_events
  add column if not exists description text,
  add column if not exists ends_on date,
  add column if not exists all_day boolean not null default false,
  add column if not exists time_tbd boolean not null default false,
  add column if not exists visibility text not null default 'families',
  add column if not exists published_at timestamptz,
  add column if not exists audience_category_ids uuid[],
  add column if not exists area text,
  add column if not exists owner_user_id uuid,
  add column if not exists prep_status text,
  add column if not exists plan_deadline date,
  add column if not exists training_impact text not null default 'none',
  add column if not exists impact_note text,
  add column if not exists series_key text,
  add column if not exists plan_year smallint,
  add column if not exists recurring boolean not null default false;

do $$ begin
  alter table app.club_events add constraint club_events_visibility_check check (visibility in ('staff','families'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table app.club_events add constraint club_events_prep_status_check
    check (prep_status is null or prep_status in ('sin_iniciar','en_preparacion','aprobado','listo','ejecutado'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table app.club_events add constraint club_events_training_impact_check check (training_impact in ('none','modified','suspended'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table app.club_events add constraint club_events_series_key_check check (series_key is null or series_key ~ '^[a-z0-9][a-z0-9-]{1,59}$');
exception when duplicate_object then null; end $$;
do $$ begin
  alter table app.club_events add constraint club_events_textos_check check (
    (description is null or length(description) <= 2000) and (area is null or length(area) <= 40)
    and (impact_note is null or length(impact_note) <= 300));
exception when duplicate_object then null; end $$;

-- Lo que ya estaba lo veían las familias (la agenda pública lo enseñaba): se
-- queda igual, ahora con fecha de publicación.
update app.club_events set published_at = coalesce(published_at, created_at)
 where visibility = 'families' and published_at is null;

-- Un evento de una serie (la Copa, el Christmas…) existe una sola vez por año:
-- la carga del roadmap se puede repetir sin duplicar.
create unique index if not exists club_events_serie_por_ano
  on app.club_events (organization_id, series_key, plan_year)
  where series_key is not null and archived_at is null;
create index if not exists club_events_ano on app.club_events (organization_id, plan_year) where archived_at is null;

-- 2) Los Pendientes ligados a su evento ---------------------------------------
alter table app.ideas
  add column if not exists club_event_id uuid references app.club_events(id) on delete set null,
  add column if not exists source_key text;
do $$ begin
  alter table app.ideas add constraint ideas_source_key_check check (source_key is null or source_key ~ '^[a-z0-9][a-z0-9:-]{1,99}$');
exception when duplicate_object then null; end $$;
create unique index if not exists ideas_source_key_unico on app.ideas (organization_id, source_key) where source_key is not null;
create index if not exists ideas_por_evento on app.ideas (club_event_id) where club_event_id is not null;

create or replace function private.idea_json(i app.ideas)
 returns jsonb
 language sql
 stable security definer
 set search_path to 'pg_catalog', 'private'
as $function$
  select jsonb_build_object('id', i.id, 'title', i.title, 'notes', i.notes, 'status', i.status, 'area', i.area,
    'priority', i.priority, 'ownerId', i.owner_user_id, 'ownerName', case when i.owner_user_id is not null then private.chat_name(i.owner_user_id) end,
    'dueDate', i.due_date, 'checklist', i.checklist, 'position', i.position, 'createdBy', i.created_by, 'createdByName', i.created_by_name,
    'createdAt', i.created_at, 'updatedAt', i.updated_at, 'doneAt', i.done_at,
    'linkUrl', i.link_url, 'photoPath', i.photo_path, 'photoThumbPath', i.photo_thumb_path,
    'clubEventId', i.club_event_id, 'sourceKey', i.source_key,
    'votes', (select count(*) from app.idea_votes v where v.idea_id = i.id),
    'voted', exists (select 1 from app.idea_votes v where v.idea_id = i.id and v.user_id = (select auth.uid())))
$function$;

-- 3) Tipos nuevos: evento institucional, evaluación y campaña -------------------
create or replace function private.calendar_event_family(p_type text)
 returns text
 language sql
 immutable
 set search_path to 'pg_catalog'
as $function$
  select case
    when p_type in ('tournament','preseason','evaluation') then 'sport'
    when p_type in ('payment_deadline','registration','reenrollment','administrative','campaign') then 'admin'
    when p_type in ('launch','jersey_sale','uniform_sale') then 'store'
    when p_type in ('meeting','other') then 'internal'
    else 'community'  -- event, anniversary, summer_camp, activation, institutional
  end
$function$;

-- 4) Auditoría: cada cambio de un evento queda con lo de antes y lo de después --
create or replace function private.club_event_audit()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare v_antes jsonb := '{}'::jsonb; v_despues jsonb := '{}'::jsonb; k text;
begin
  foreach k in array array['title','starts_at','ends_on','time_tbd','all_day','location','status','visibility','published_at',
                           'training_impact','audience_category_ids','archived_at','event_type'] loop
    if (to_jsonb(old)->k) is distinct from (to_jsonb(new)->k) then
      v_antes := v_antes || jsonb_build_object(k, to_jsonb(old)->k);
      v_despues := v_despues || jsonb_build_object(k, to_jsonb(new)->k);
    end if;
  end loop;
  if v_despues <> '{}'::jsonb then
    insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload, actor_user_id)
    values (new.organization_id, 'ClubEventChanged', 'club_event', new.id,
            jsonb_build_object('antes', v_antes, 'despues', v_despues, 'publicado', old.visibility = 'families'), (select auth.uid()));
  end if;
  return new;
end $function$;
drop trigger if exists club_events_audit on app.club_events;
create trigger club_events_audit after update on app.club_events for each row execute function private.club_event_audit();

-- 5) Quién planea el año: quien escribe en el Calendario o en Pendientes ------
create or replace function private.can_plan_year(p_organization_id uuid)
 returns boolean
 language sql
 stable security definer
 set search_path to ''
as $function$
  select private.has_module_access(p_organization_id, 'calendar', true)
      or private.has_module_access(p_organization_id, 'ideas', true)
$function$;

-- Un evento como lo ve el staff (con todo lo interno).
create or replace function private.planned_event_json(e app.club_events)
 returns jsonb
 language sql
 stable security definer
 set search_path to 'pg_catalog', 'app', 'private', 'public'
as $function$
  select jsonb_build_object(
    'id', e.id, 'title', e.title, 'description', e.description, 'type', coalesce(e.event_type, 'event'),
    'family', private.calendar_event_family(coalesce(e.event_type, 'event')),
    'date', (e.starts_at at time zone coalesce(o.timezone, 'America/Mexico_City'))::date,
    'endDate', e.ends_on,
    'time', case when e.all_day or e.time_tbd then null else to_char(e.starts_at at time zone coalesce(o.timezone, 'America/Mexico_City'), 'HH24:MI') end,
    'allDay', e.all_day, 'timeTbd', e.time_tbd, 'location', e.location, 'status', coalesce(e.status, 'scheduled'),
    'visibility', e.visibility, 'publishedAt', e.published_at,
    'categoryIds', coalesce(to_jsonb(e.audience_category_ids), '[]'::jsonb),
    'categories', coalesce((select jsonb_agg(c.name order by c.sort_order, c.name) from app.categories c
                             where c.organization_id = e.organization_id and c.id = any(e.audience_category_ids)), '[]'::jsonb),
    'area', e.area, 'ownerId', e.owner_user_id,
    'ownerName', case when e.owner_user_id is not null then private.chat_name(e.owner_user_id) end,
    'prepStatus', e.prep_status, 'planDeadline', e.plan_deadline,
    'impact', e.training_impact, 'impactNote', e.impact_note,
    'seriesKey', e.series_key, 'year', e.plan_year, 'recurring', e.recurring,
    'notes', e.notes, 'updatedAt', e.updated_at,
    'tasks', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'title', i.title, 'status', i.status, 'dueDate', i.due_date,
                         'ownerName', case when i.owner_user_id is not null then private.chat_name(i.owner_user_id) end,
                         'checklist', i.checklist) order by i.due_date nulls last, i.created_at)
                       from app.ideas i where i.club_event_id = e.id and i.status <> 'archived'), '[]'::jsonb))
  from public.organizations o where o.id = e.organization_id
$function$;

-- Guardar un evento del año (crear o editar). Fecha local + hora opcional: sin
-- hora queda "Horario por confirmar" y no se inventa ninguna.
create or replace function private.command_save_planned_event(p_organization_id uuid, p jsonb)
 returns uuid
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_id uuid := nullif(p->>'id', '')::uuid;
  v_tz text; v_uid uuid := (select auth.uid());
  v_fecha date := nullif(p->>'date', '')::date;
  v_fin date := nullif(p->>'endDate', '')::date;
  v_hora time := nullif(p->>'time', '')::time;
  v_tipo text := coalesce(nullif(p->>'type', ''), 'institutional');
  v_cats uuid[]; v_owner uuid := nullif(p->>'ownerId', '')::uuid;
  v_titulo text := btrim(coalesce(p->>'title', ''));
  v_existe app.club_events;
begin
  if not private.can_plan_year(p_organization_id) then raise exception 'Not authorized'; end if;
  if length(v_titulo) < 2 or length(v_titulo) > 160 then raise exception 'Escribe el nombre del evento'; end if;
  if v_fecha is null then raise exception 'Falta la fecha'; end if;
  if v_fin is not null and v_fin < v_fecha then raise exception 'La fecha fin va después del inicio'; end if;
  if v_tipo not in ('institutional','event','anniversary','activation','summer_camp','tournament','preseason','evaluation',
                    'campaign','registration','reenrollment','payment_deadline','administrative','launch','jersey_sale','uniform_sale',
                    'meeting','other') then raise exception 'Invalid event type'; end if;
  select coalesce(timezone, 'America/Mexico_City') into v_tz from public.organizations where id = p_organization_id;

  select array_agg(distinct x::uuid) into v_cats from jsonb_array_elements_text(coalesce(p->'categoryIds', '[]'::jsonb)) x;
  if v_cats is not null and exists (select 1 from unnest(v_cats) c
       where not exists (select 1 from app.categories k where k.id = c and k.organization_id = p_organization_id)) then
    raise exception 'Category not found';
  end if;
  if v_owner is not null and not exists (select 1 from public.organization_memberships m
       where m.organization_id = p_organization_id and m.user_id = v_owner and m.active) then
    raise exception 'El responsable no es del club';
  end if;

  if v_id is not null then
    select * into v_existe from app.club_events where id = v_id and organization_id = p_organization_id and archived_at is null;
    if v_existe.id is null then raise exception 'Event not found'; end if;
    update app.club_events set
      title = v_titulo, description = nullif(btrim(coalesce(p->>'description', '')), ''), event_type = v_tipo,
      starts_at = make_timestamptz(extract(year from v_fecha)::int, extract(month from v_fecha)::int, extract(day from v_fecha)::int,
                    coalesce(extract(hour from v_hora)::int, 12), coalesce(extract(minute from v_hora)::int, 0), 0, v_tz),
      ends_on = v_fin, time_tbd = v_hora is null and not coalesce((p->>'allDay')::boolean, false),
      all_day = coalesce((p->>'allDay')::boolean, false) and v_hora is null,
      location = nullif(btrim(coalesce(p->>'location', '')), ''),
      status = coalesce(nullif(p->>'status', ''), status),
      audience_category_ids = v_cats, area = nullif(btrim(coalesce(p->>'area', '')), ''), owner_user_id = v_owner,
      prep_status = nullif(p->>'prepStatus', ''), plan_deadline = nullif(p->>'planDeadline', '')::date,
      training_impact = coalesce(nullif(p->>'impact', ''), 'none'), impact_note = nullif(btrim(coalesce(p->>'impactNote', '')), ''),
      recurring = coalesce((p->>'recurring')::boolean, recurring),
      plan_year = coalesce(nullif(p->>'year', '')::smallint, extract(year from v_fecha)::smallint),
      notes = case when p ? 'notes' then nullif(btrim(coalesce(p->>'notes', '')), '') else notes end,
      updated_at = now()
    where id = v_id;
  else
    insert into app.club_events(organization_id, title, description, event_type, starts_at, ends_on, time_tbd, all_day, location, status,
      visibility, audience_category_ids, area, owner_user_id, prep_status, plan_deadline, training_impact, impact_note,
      series_key, plan_year, recurring, notes, metadata, created_at, updated_at)
    values (p_organization_id, v_titulo, nullif(btrim(coalesce(p->>'description', '')), ''), v_tipo,
      make_timestamptz(extract(year from v_fecha)::int, extract(month from v_fecha)::int, extract(day from v_fecha)::int,
        coalesce(extract(hour from v_hora)::int, 12), coalesce(extract(minute from v_hora)::int, 0), 0, v_tz),
      v_fin, v_hora is null and not coalesce((p->>'allDay')::boolean, false), coalesce((p->>'allDay')::boolean, false) and v_hora is null,
      nullif(btrim(coalesce(p->>'location', '')), ''), coalesce(nullif(p->>'status', ''), 'scheduled'),
      'staff', v_cats, nullif(btrim(coalesce(p->>'area', '')), ''), v_owner,
      coalesce(nullif(p->>'prepStatus', ''), 'sin_iniciar'), nullif(p->>'planDeadline', '')::date,
      coalesce(nullif(p->>'impact', ''), 'none'), nullif(btrim(coalesce(p->>'impactNote', '')), ''),
      nullif(p->>'seriesKey', ''), coalesce(nullif(p->>'year', '')::smallint, extract(year from v_fecha)::smallint),
      coalesce((p->>'recurring')::boolean, false), nullif(btrim(coalesce(p->>'notes', '')), ''),
      jsonb_build_object('origen', 'planificacion_anual'), now(), now())
    returning id into v_id;
    insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload, actor_user_id)
    values (p_organization_id, 'ClubEventCreated', 'club_event', v_id, jsonb_build_object('origen', 'planificacion_anual'), v_uid);
  end if;
  return v_id;
end $function$;

-- Publicar u ocultar para las familias. Solo eso: no toca la preparación.
create or replace function private.command_publish_planned_event(p_organization_id uuid, p_event_id uuid, p_publish boolean)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
begin
  if not private.can_plan_year(p_organization_id) then raise exception 'Not authorized'; end if;
  update app.club_events set visibility = case when p_publish then 'families' else 'staff' end,
         published_at = case when p_publish then coalesce(published_at, now()) else null end, updated_at = now()
   where id = p_event_id and organization_id = p_organization_id and archived_at is null;
  if not found then raise exception 'Event not found'; end if;
end $function$;

-- El año completo para planear: temporadas, eventos con lo interno,
-- suspensiones del club y los pendientes del roadmap.
create or replace function private.query_annual_plan(p_organization_id uuid, p_year int)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to ''
as $function$
declare v_tz text; v_desde date := make_date(p_year, 1, 1); v_hasta date := make_date(p_year, 12, 31);
begin
  if not private.has_module_access(p_organization_id, 'calendar', false) then raise exception 'Not authorized'; end if;
  if p_year < 2020 or p_year > 2100 then raise exception 'Invalid year'; end if;
  select coalesce(timezone, 'America/Mexico_City') into v_tz from public.organizations where id = p_organization_id;
  return jsonb_build_object(
    'year', p_year,
    'canPlan', private.can_plan_year(p_organization_id),
    'seasons', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'code', s.code, 'name', s.name, 'startsOn', s.starts_on,
                  'endsOn', s.ends_on, 'status', s.status, 'evaluations', s.metadata->'evaluaciones') order by s.starts_on)
                from app.seasons s where s.organization_id = p_organization_id and s.status <> 'archived'
                 and s.starts_on <= v_hasta and s.ends_on >= v_desde), '[]'::jsonb),
    'events', coalesce((select jsonb_agg(private.planned_event_json(e) order by e.starts_at)
                from app.club_events e where e.organization_id = p_organization_id and e.archived_at is null
                 and (e.starts_at at time zone v_tz)::date <= v_hasta and coalesce(e.ends_on, (e.starts_at at time zone v_tz)::date) >= v_desde), '[]'::jsonb),
    'suspensions', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'date', x.date, 'reason', x.reason,
                  'category', c.name, 'allClub', x.category_id is null) order by x.date)
                from app.schedule_exceptions x left join app.categories c on c.id = x.category_id
                where x.organization_id = p_organization_id and x.kind = 'cancelacion' and x.voided_at is null
                  and x.slot_id is null and x.date between v_desde and v_hasta), '[]'::jsonb),
    'tasks', coalesce((select jsonb_agg(private.idea_json(i) order by i.due_date nulls last, i.position)
                from app.ideas i where i.organization_id = p_organization_id and i.status <> 'archived'
                 and (i.source_key like 'roadmap-' || p_year || '%' or i.club_event_id in (
                      select e.id from app.club_events e where e.organization_id = p_organization_id and e.plan_year = p_year))), '[]'::jsonb),
    'categories', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) order by c.sort_order, c.name)
                from app.categories c where c.organization_id = p_organization_id and coalesce(c.status, 'active') = 'active'), '[]'::jsonb));
end $function$;

create or replace function public.v2_save_planned_event(organization_id uuid, event jsonb)
 returns uuid language sql security definer set search_path to ''
as $function$ select private.command_save_planned_event(organization_id, event) $function$;
create or replace function public.v2_publish_planned_event(organization_id uuid, event_id uuid, publish boolean)
 returns void language sql security definer set search_path to ''
as $function$ select private.command_publish_planned_event(organization_id, event_id, publish) $function$;
create or replace function public.v2_annual_plan(organization_id uuid, year integer)
 returns jsonb language sql stable security definer set search_path to ''
as $function$ select private.query_annual_plan(organization_id, year) $function$;
revoke all on function public.v2_save_planned_event(uuid, jsonb) from public, anon;
revoke all on function public.v2_publish_planned_event(uuid, uuid, boolean) from public, anon;
revoke all on function public.v2_annual_plan(uuid, integer) from public, anon;
grant execute on function public.v2_save_planned_event(uuid, jsonb) to authenticated;
grant execute on function public.v2_publish_planned_event(uuid, uuid, boolean) to authenticated;
grant execute on function public.v2_annual_plan(uuid, integer) to authenticated;
-- Las privadas quedan cerradas (sólo postgres): las abre su cáscara pública.
revoke all on function private.can_plan_year(uuid) from public, anon, authenticated;
revoke all on function private.planned_event_json(app.club_events) from public, anon, authenticated;
revoke all on function private.command_save_planned_event(uuid, jsonb) from public, anon, authenticated;
revoke all on function private.command_publish_planned_event(uuid, uuid, boolean) from public, anon, authenticated;
revoke all on function private.query_annual_plan(uuid, integer) from public, anon, authenticated;
revoke all on function private.club_event_audit() from public, anon, authenticated;

-- 6) El calendario del staff trae lo nuevo de cada evento, y los de varios días
--    salen aunque hayan empezado antes del mes que se ve.
create or replace function private.query_calendar(p_organization_id uuid, p_from timestamp with time zone, p_to timestamp with time zone)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'pg_catalog', 'public', 'app', 'private'
as $function$
declare v_tz text; v_data jsonb;
begin
  if not private.has_module_access(p_organization_id,'calendar',false) then raise exception 'Not authorized'; end if;
  select timezone into v_tz from public.organizations where id=p_organization_id;
  v_tz:=coalesce(v_tz,'America/Mexico_City');
  with items as (
    select s.starts_at as sort_at,jsonb_build_object('source','session','sourceId',s.id,'title',coalesce(s.title,'Entrenamiento'),'startsAt',s.starts_at,'endsAt',s.ends_at,'allDay',false,'kind',s.session_type,'family','sport','location',s.location,'status',s.status,'detail',coalesce(c.name,a.name),
      'categoryId',s.category_id,'slotId',s.schedule_slot_id,'plannedDate',s.planned_date,'origin',s.origin,
      'exceptionId',x.id,'reason',x.reason,'exceptionAll',x.category_id is null) item
    from app.sessions s left join app.categories c on c.id=s.category_id and c.organization_id=s.organization_id left join app.academies a on a.id=s.academy_id and a.organization_id=s.organization_id
    left join lateral (
      select e.id, e.reason, e.category_id from app.schedule_exceptions e
      where s.status='cancelled' and e.organization_id=s.organization_id and e.voided_at is null
        and e.date=s.planned_date and (e.kind='cancelacion' or e.replaces_session)
        and (e.category_id is null or e.category_id=s.category_id)
        and (e.slot_id is null or e.slot_id=s.schedule_slot_id)
      order by (e.slot_id is not null) desc, (e.category_id is not null) desc, e.created_at desc limit 1
    ) x on true
    where s.organization_id=p_organization_id and s.starts_at>=p_from and s.starts_at<p_to
    union all
    select make_timestamptz(extract(year from m.match_date)::int,extract(month from m.match_date)::int,extract(day from m.match_date)::int,12,0,0,v_tz),jsonb_build_object('source','match','sourceId',m.id,'title',concat_ws(' · ',nullif(m.category,''),case when nullif(m.opponent,'') is not null then 'vs '||m.opponent end),'startsAt',make_timestamptz(extract(year from m.match_date)::int,extract(month from m.match_date)::int,extract(day from m.match_date)::int,12,0,0,v_tz),'endsAt',null,'allDay',true,'kind','match','family','sport','location',m.location,'status',m.status,'detail',concat_ws(' · ',m.tournament,m.phase,m.result))
    from app.matches m where m.organization_id=p_organization_id and m.match_date is not null and m.archived_at is null and m.match_date >= (p_from at time zone v_tz)::date and m.match_date < (p_to at time zone v_tz)::date
    union all
    select make_timestamptz(extract(year from p.starts_on)::int,extract(month from p.starts_on)::int,extract(day from p.starts_on)::int,12,0,0,v_tz),jsonb_build_object('source','program','sourceId',p.id,'title',p.name,'startsAt',make_timestamptz(extract(year from p.starts_on)::int,extract(month from p.starts_on)::int,extract(day from p.starts_on)::int,12,0,0,v_tz),'endsAt',case when p.ends_on is null then null else make_timestamptz(extract(year from p.ends_on)::int,extract(month from p.ends_on)::int,extract(day from p.ends_on)::int,12,0,0,v_tz) end,'allDay',true,'kind',p.program_type,'family','community','location',p.location,'status',p.status,'detail',p.category_label)
    from app.programs p where p.organization_id=p_organization_id and p.starts_on is not null and p.archived_at is null and p.starts_on >= (p_from at time zone v_tz)::date and p.starts_on < (p_to at time zone v_tz)::date
    union all
    select e.starts_at,jsonb_build_object('source','event','sourceId',e.id,'title',e.title,'startsAt',e.starts_at,'endsAt',null,'allDay',e.all_day or e.time_tbd,'kind',coalesce(e.event_type,'event'),'family',private.calendar_event_family(coalesce(e.event_type,'event')),'location',e.location,'status',coalesce(e.status,'scheduled'),'detail',concat_ws(' · ',e.rival,e.jersey,e.notes),
      'endsOn',e.ends_on,'timeTbd',e.time_tbd,'visibility',e.visibility,'impact',e.training_impact,'impactNote',e.impact_note,'prepStatus',e.prep_status,
      'categories',(select jsonb_agg(c.name order by c.sort_order,c.name) from app.categories c where c.organization_id=e.organization_id and c.id=any(e.audience_category_ids)))
    from app.club_events e where e.organization_id=p_organization_id and e.archived_at is null and e.starts_at is not null and e.starts_at<p_to and (e.starts_at>=p_from or e.ends_on>=(p_from at time zone v_tz)::date)
    union all
    select r.sort_at, r.item from private.calendar_rule_items(p_organization_id,p_from,p_to) r
    union all
    select b.bday as sort_at,jsonb_build_object('source','birthday','sourceId',pl.id,'title',trim(concat_ws(' ',pl.first_name,pl.last_name)),'startsAt',b.bday,'endsAt',null,'allDay',true,'kind','birthday','family','birthday','location',null,'status','scheduled','detail','Cumple '||(y.yr - extract(year from pl.birth_date)::int)::text)
    from app.players pl
    cross join lateral (select generate_series(extract(year from (p_from at time zone v_tz))::int, extract(year from (p_to at time zone v_tz))::int) as yr) y
    cross join lateral (select extract(month from pl.birth_date)::int as bm, least(extract(day from pl.birth_date)::int, extract(day from (make_date(y.yr, extract(month from pl.birth_date)::int, 1) + interval '1 month - 1 day'))::int) as bd) mm
    cross join lateral (select make_timestamptz(y.yr, mm.bm, mm.bd, 12,0,0, v_tz) as bday) b
    where pl.organization_id=p_organization_id and pl.birth_date is not null and pl.archived_at is null and pl.status='active' and b.bday>=p_from and b.bday<p_to
  )
  select coalesce(jsonb_agg(item order by sort_at),'[]'::jsonb) into v_data from items;
  return v_data;
end $function$;

-- 7) Agenda pública: sólo lo publicado para las familias (los eventos que el
--    roadmap carga ocultos no se asoman), sin nada interno.
create or replace function private.public_calendar(p_club_key text, p_from timestamp with time zone, p_to timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'app', 'private'
AS $function$
declare v_org uuid; v_tz text; v_name text; v_slug text; v_public boolean; v_require boolean; v_brand jsonb; v_items jsonb; v_month date; v_published boolean;
begin
  if p_from is null or p_to is null or p_to <= p_from then raise exception 'Invalid range'; end if;
  if p_to - p_from > interval '45 days' then raise exception 'Range too long'; end if;
  v_org := private.public_organization(p_club_key);
  if v_org is null then raise exception 'Calendar unavailable'; end if;
  select coalesce(o.timezone,'America/Mexico_City'), o.name, o.slug,
         coalesce((o.settings->'calendar'->>'public')::boolean, false),
         coalesce((o.settings->'calendar'->>'requirePlan')::boolean, false)
    into v_tz, v_name, v_slug, v_public, v_require
    from public.organizations o where o.id = v_org and o.status = 'active';
  if v_name is null or not v_public then raise exception 'Calendar unavailable'; end if;
  v_brand := private.normalized_branding(v_org);
  -- El mes que se está viendo: el del punto medio del rango.
  v_month := date_trunc('month', ((p_from + (p_to - p_from) / 2) at time zone v_tz))::date;
  v_published := not v_require or private.month_plan_published(v_org, v_month);

  if not v_published then
    select coalesce(jsonb_agg(r.item - 'sourceId' order by r.sort_at), '[]'::jsonb) into v_items
    from private.calendar_rule_items(v_org, p_from, p_to) r;
  else
    with items as (
      select s.starts_at as sort_at, jsonb_build_object('source','session','title',coalesce(nullif(s.title,''),'Entrenamiento'),
          'startsAt',s.starts_at,'endsAt',s.ends_at,'allDay',false,'kind',s.session_type,'family','sport',
          'location',coalesce(s.location, v.name),'status',s.status,'detail',coalesce(c.name,a.name)) as item
      from app.sessions s
      left join app.categories c on c.id=s.category_id and c.organization_id=s.organization_id
      left join app.academies a on a.id=s.academy_id and a.organization_id=s.organization_id
      left join app.venues v on v.id=s.venue_id
      where s.organization_id=v_org and s.starts_at>=p_from and s.starts_at<p_to
        and coalesce(s.status,'') <> 'cancelled'
      union all
      select make_timestamptz(extract(year from m.match_date)::int,extract(month from m.match_date)::int,extract(day from m.match_date)::int,12,0,0,v_tz),
        jsonb_build_object('source','match','title',concat_ws(' · ',nullif(m.category,''),case when nullif(m.opponent,'') is not null then 'vs '||m.opponent end),
          'startsAt',make_timestamptz(extract(year from m.match_date)::int,extract(month from m.match_date)::int,extract(day from m.match_date)::int,12,0,0,v_tz),
          'endsAt',null,'allDay',true,'kind','match','family','sport','location',m.location,'status',m.status,
          'detail',concat_ws(' · ',m.tournament,m.phase,m.result))
      from app.matches m
      where m.organization_id=v_org and m.match_date is not null and m.archived_at is null
        and coalesce(m.status,'') <> 'cancelled'
        and m.match_date >= (p_from at time zone v_tz)::date and m.match_date < (p_to at time zone v_tz)::date
      union all
      select make_timestamptz(extract(year from p.starts_on)::int,extract(month from p.starts_on)::int,extract(day from p.starts_on)::int,12,0,0,v_tz),
        jsonb_build_object('source','program','title',p.name,
          'startsAt',make_timestamptz(extract(year from p.starts_on)::int,extract(month from p.starts_on)::int,extract(day from p.starts_on)::int,12,0,0,v_tz),
          'endsAt',null,'allDay',true,'kind',p.program_type,'family','community','location',p.location,'status',p.status,'detail',p.category_label)
      from app.programs p
      where p.organization_id=v_org and p.starts_on is not null and p.archived_at is null
        and coalesce(p.status,'') not in ('cancelled','draft','archived')
        and p.starts_on >= (p_from at time zone v_tz)::date and p.starts_on < (p_to at time zone v_tz)::date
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
          'endsAt',null,'allDay',true,'kind','no_training','family','closed','location',null,'status','scheduled',
          'detail',x.cats)
      from (
        select e.date, coalesce(nullif(btrim(e.reason),''),'Sin entrenamiento') as reason,
               case when bool_or(e.category_id is null) then null
                    else string_agg(distinct c.name, ' · ') end as cats
        from app.schedule_exceptions e
        left join app.categories c on c.id=e.category_id and c.organization_id=e.organization_id
        where e.organization_id=v_org and e.kind='cancelacion' and e.voided_at is null
          and e.date >= (p_from at time zone v_tz)::date and e.date < (p_to at time zone v_tz)::date
        group by e.date, coalesce(nullif(btrim(e.reason),''),'Sin entrenamiento')
      ) x
      union all
      select r.sort_at, r.item - 'sourceId' from private.calendar_rule_items(v_org,p_from,p_to) r
    )
    select coalesce(jsonb_agg(item order by sort_at),'[]'::jsonb) into v_items from items;
  end if;

  return jsonb_build_object(
    'club', jsonb_build_object('name', v_name, 'slug', v_slug,
       'brand', coalesce(nullif(v_brand->>'brand',''), v_name),
       'colors', coalesce(v_brand->'colors','{}'::jsonb),
       'mark', v_brand#>>'{assets,mark}'),
    'published', v_published,
    'items', v_items);
end $function$;
