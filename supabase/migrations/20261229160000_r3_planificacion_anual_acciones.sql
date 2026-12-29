-- R3 · Planificación anual · Fase C: lo que hace la pantalla (29/12/2026)
--
--   · v2_annual_plan trae también a quién se le puede asignar (staff activo)
--     cuando quien la abre puede planear.
--   · v2_bulk_planned_events: carga varias actividades de un jalón. Lo que ya
--     existe con el mismo nombre y la misma fecha se salta: repetir la carga no
--     duplica.
--   · v2_create_next_year_plan: "Crear planificación del siguiente año". Copia
--     lo recurrente (nombre, descripción, tipo, área, categorías, impacto,
--     anticipación de la fecha límite y checklist en blanco) como BORRADOR
--     oculto. No copia estados, publicación, responsables, notas, suspensiones
--     ni festivos. Los eventos generales se sugieren en miércoles; la fecha
--     original queda de referencia. Se puede volver a correr: lo que ya está en
--     el año nuevo no se repite.

create or replace function private.query_annual_plan(p_organization_id uuid, p_year int)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to ''
as $function$
declare v_tz text; v_desde date := make_date(p_year, 1, 1); v_hasta date := make_date(p_year, 12, 31); v_puede boolean;
begin
  if not private.has_module_access(p_organization_id, 'calendar', false) then raise exception 'Not authorized'; end if;
  if p_year < 2020 or p_year > 2100 then raise exception 'Invalid year'; end if;
  select coalesce(timezone, 'America/Mexico_City') into v_tz from public.organizations where id = p_organization_id;
  v_puede := private.can_plan_year(p_organization_id);
  return jsonb_build_object(
    'year', p_year,
    'today', (now() at time zone v_tz)::date,
    'canPlan', v_puede,
    'seasons', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'code', s.code, 'name', s.name, 'startsOn', s.starts_on,
                  'endsOn', s.ends_on, 'status', s.status, 'evaluations', s.metadata->'evaluaciones') order by s.starts_on)
                from app.seasons s where s.organization_id = p_organization_id and s.status <> 'archived'
                 and s.starts_on <= v_hasta and s.ends_on >= v_desde), '[]'::jsonb),
    'events', coalesce((select jsonb_agg(private.planned_event_json(e) || jsonb_build_object(
                    'draft', coalesce((e.metadata->>'borrador')::boolean, false),
                    'reviewDate', coalesce((e.metadata->>'revisarFecha')::boolean, false),
                    'originalDate', e.metadata->>'fechaOriginal') order by e.starts_at)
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
                from app.categories c where c.organization_id = p_organization_id and coalesce(c.status, 'active') = 'active'), '[]'::jsonb),
    'people', case when v_puede then coalesce((select jsonb_agg(jsonb_build_object('id', m.user_id, 'name', private.chat_name(m.user_id), 'role', m.role)
                order by private.chat_name(m.user_id))
                from public.organization_memberships m where m.organization_id = p_organization_id and m.active and m.role <> 'Tanner'), '[]'::jsonb)
              else '[]'::jsonb end,
    'nextYearEvents', (select count(*) from app.club_events e where e.organization_id = p_organization_id and e.archived_at is null and e.plan_year = p_year + 1));
end $function$;

-- Borrador del año nuevo: guardar el evento desde el editor cuenta como "fecha
-- revisada"; publicarlo sin revisar la fecha no se puede, y al publicarlo deja
-- de ser borrador.
create or replace function private.planned_event_reviewed()
 returns trigger
 language plpgsql
 set search_path to ''
as $function$
begin
  if new.visibility = 'families' and old.visibility = 'staff' then
    if new.metadata ? 'revisarFecha' then raise exception 'Revisa la fecha antes de publicar'; end if;
    new.metadata := new.metadata - 'borrador';
  elsif new.visibility = old.visibility and old.metadata ? 'revisarFecha' then
    new.metadata := new.metadata - 'revisarFecha';
  end if;
  return new;
end $function$;
drop trigger if exists club_events_fecha_revisada on app.club_events;
create trigger club_events_fecha_revisada before update on app.club_events for each row execute function private.planned_event_reviewed();
revoke all on function private.planned_event_reviewed() from public, anon, authenticated;

-- Carga múltiple ---------------------------------------------------------------
create or replace function private.command_bulk_planned_events(p_organization_id uuid, p_events jsonb)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare v_tz text; x jsonb; v_creados int := 0; v_saltados jsonb := '[]'::jsonb; v_fecha date; v_titulo text;
begin
  if not private.can_plan_year(p_organization_id) then raise exception 'Not authorized'; end if;
  if jsonb_typeof(p_events) <> 'array' or jsonb_array_length(p_events) = 0 then raise exception 'Nada que cargar'; end if;
  if jsonb_array_length(p_events) > 200 then raise exception 'Máximo 200 actividades por carga'; end if;
  select coalesce(timezone, 'America/Mexico_City') into v_tz from public.organizations where id = p_organization_id;
  for x in select value from jsonb_array_elements(p_events) loop
    v_fecha := nullif(x->>'date', '')::date; v_titulo := btrim(coalesce(x->>'title', ''));
    if exists (select 1 from app.club_events e where e.organization_id = p_organization_id and e.archived_at is null
                 and lower(btrim(e.title)) = lower(v_titulo) and (e.starts_at at time zone v_tz)::date = v_fecha) then
      v_saltados := v_saltados || jsonb_build_object('title', v_titulo, 'date', v_fecha);
    else
      perform private.command_save_planned_event(p_organization_id, x - 'id');
      v_creados := v_creados + 1;
    end if;
  end loop;
  return jsonb_build_object('created', v_creados, 'skipped', v_saltados);
end $function$;

-- Crear la planificación del siguiente año ------------------------------------
create or replace function private.command_create_next_year_plan(p_organization_id uuid, p_from_year int)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_tz text; v_uid uuid := (select auth.uid()); v_to int := p_from_year + 1; e record; v_fecha date; v_nueva date;
  v_fin date; v_id uuid; v_creados int := 0; v_ya int := 0; v_tareas int := 0; v_general boolean; t record;
begin
  if not private.can_plan_year(p_organization_id) then raise exception 'Not authorized'; end if;
  if p_from_year < 2020 or p_from_year > 2099 then raise exception 'Invalid year'; end if;
  select coalesce(timezone, 'America/Mexico_City') into v_tz from public.organizations where id = p_organization_id;

  for e in select * from app.club_events c where c.organization_id = p_organization_id and c.archived_at is null
             and c.plan_year = p_from_year and c.recurring and c.series_key is not null
             and coalesce(c.status, 'scheduled') <> 'cancelled' order by c.starts_at loop
    if exists (select 1 from app.club_events n where n.organization_id = p_organization_id and n.series_key = e.series_key
                 and n.plan_year = v_to and n.archived_at is null) then
      v_ya := v_ya + 1; continue;
    end if;
    v_fecha := (e.starts_at at time zone v_tz)::date;
    v_general := e.audience_category_ids is null and e.event_type in ('institutional','event','anniversary','launch','activation');
    if v_general then
      -- Mismo día del año que viene; si no cae lunes a miércoles, el miércoles de esa semana.
      v_nueva := (v_fecha + interval '1 year')::date;
      if extract(isodow from v_nueva) > 3 then v_nueva := date_trunc('week', v_nueva)::date + 2; end if;
    else
      -- Mismo día de la semana, 52 semanas después (evaluaciones y campañas).
      v_nueva := v_fecha + 364;
    end if;
    v_fin := case when e.ends_on is null then null else v_nueva + (e.ends_on - v_fecha) end;
    insert into app.club_events(organization_id, title, description, event_type, starts_at, ends_on, time_tbd, all_day, status,
      visibility, published_at, audience_category_ids, area, owner_user_id, prep_status, plan_deadline, training_impact, impact_note,
      series_key, plan_year, recurring, metadata, created_at, updated_at)
    values (p_organization_id, e.title, e.description, e.event_type,
      make_timestamptz(extract(year from v_nueva)::int, extract(month from v_nueva)::int, extract(day from v_nueva)::int,
        12, 0, 0, v_tz),
      v_fin, not e.all_day, e.all_day, 'scheduled', 'staff', null, e.audience_category_ids, e.area, null, 'sin_iniciar',
      case when e.plan_deadline is null then null else v_nueva - (v_fecha - e.plan_deadline) end,
      e.training_impact, e.impact_note, e.series_key, v_to, true,
      jsonb_build_object('origen', 'planificacion-' || v_to, 'borrador', true, 'revisarFecha', true,
                         'fechaOriginal', v_fecha, 'copiaDe', e.id), now(), now())
    returning id into v_id;  -- sin hora: la del año pasado no se hereda
    v_creados := v_creados + 1;
    -- Su preparación: el mismo checklist, todo sin palomear y sin responsable.
    for t in select i.* from app.ideas i where i.club_event_id = e.id and i.status <> 'archived' loop
      insert into app.ideas(organization_id, title, notes, status, area, priority, due_date, checklist, club_event_id, source_key, created_by, created_by_name)
      values (p_organization_id, t.title, t.notes, 'todo', t.area, t.priority,
        case when t.due_date is null then null else v_nueva - (v_fecha - t.due_date) end,
        coalesce((select jsonb_agg(c - 'done' || jsonb_build_object('done', false)) from jsonb_array_elements(t.checklist) c), '[]'::jsonb),
        v_id, 'roadmap-' || v_to || ':evento:' || e.series_key, v_uid, 'Roadmap ' || v_to)
      on conflict (organization_id, source_key) where source_key is not null do nothing;
      get diagnostics v_ya = row_count; v_tareas := v_tareas + v_ya; v_ya := 0;
    end loop;
  end loop;

  -- El roadmap mensual: la misma plantilla, sin palomear.
  for t in select i.* from app.ideas i where i.organization_id = p_organization_id and i.status <> 'archived'
             and i.source_key like 'roadmap-' || p_from_year || ':mes:%' loop
    insert into app.ideas(organization_id, title, status, area, priority, due_date, checklist, source_key, created_by, created_by_name)
    values (p_organization_id, replace(t.title, p_from_year::text, v_to::text), 'todo', t.area, t.priority,
      case when t.due_date is null then null else (date_trunc('month', t.due_date + interval '1 year') + interval '1 month - 1 day')::date end,
      coalesce((select jsonb_agg(c - 'done' || jsonb_build_object('done', false)) from jsonb_array_elements(t.checklist) c), '[]'::jsonb),
      replace(t.source_key, 'roadmap-' || p_from_year, 'roadmap-' || v_to), v_uid, 'Roadmap ' || v_to)
    on conflict (organization_id, source_key) where source_key is not null do nothing;
    get diagnostics v_ya = row_count; v_tareas := v_tareas + v_ya; v_ya := 0;
  end loop;

  insert into app.domain_events(organization_id, event_type, aggregate_type, payload, actor_user_id)
  values (p_organization_id, 'AnnualPlanCopied', 'annual_plan', jsonb_build_object('from', p_from_year, 'to', v_to,
          'events', v_creados, 'tasks', v_tareas), v_uid);
  return jsonb_build_object('year', v_to, 'created', v_creados, 'tasks', v_tareas,
    'alreadyThere', (select count(*) from app.club_events n where n.organization_id = p_organization_id and n.plan_year = v_to and n.archived_at is null) - v_creados);
end $function$;

create or replace function public.v2_bulk_planned_events(organization_id uuid, events jsonb)
 returns jsonb language sql security definer set search_path to ''
as $function$ select private.command_bulk_planned_events(organization_id, events) $function$;
create or replace function public.v2_create_next_year_plan(organization_id uuid, from_year integer)
 returns jsonb language sql security definer set search_path to ''
as $function$ select private.command_create_next_year_plan(organization_id, from_year) $function$;
revoke all on function public.v2_bulk_planned_events(uuid, jsonb) from public, anon;
revoke all on function public.v2_create_next_year_plan(uuid, integer) from public, anon;
grant execute on function public.v2_bulk_planned_events(uuid, jsonb) to authenticated;
grant execute on function public.v2_create_next_year_plan(uuid, integer) to authenticated;
revoke all on function private.command_bulk_planned_events(uuid, jsonb) from public, anon, authenticated;
revoke all on function private.command_create_next_year_plan(uuid, integer) from public, anon, authenticated;
revoke all on function private.query_annual_plan(uuid, integer) from public, anon, authenticated;
