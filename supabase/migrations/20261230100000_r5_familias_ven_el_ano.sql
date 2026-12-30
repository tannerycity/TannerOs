-- r5 · Las familias ven el año y la preparación se mueve sola (30/12/2026).
--
-- Presidencia: "todo lo que ya habíamos decidido ya lo publiques… y los
-- pendientes que quede interno… que te mande 60 o 30 días antes para
-- planearlo y terminarlo".
--
-- 1. Agenda pública: lo publicado para familias (eventos) y los días sin
--    entreno salen aunque el Plan del mes no esté publicado. Los
--    entrenamientos siguen esperando al Plan del mes, como antes.
-- 2. Centro Tanner (portal_calendar): suma los eventos publicados (de todo el
--    club o de las categorías de sus hijos) y los días sin entreno que les
--    tocan. Nada interno: ni borradores, ni ocultos, ni juntas.
-- 3. Palomear el checklist de preparación desde Planificación anual
--    (v2_check_plan_task). Sólo quien planea el año (can_plan_year) y sólo
--    tareas del roadmap o ligadas a un evento.
-- 4. Avisos: 60, 30 y 7 días antes del evento y el día de su fecha límite, al
--    responsable (o, si no tiene, a Presidencia y Marketing). Sin repetir.
-- 5. Publica los eventos 2027 de Tannery que se cargaron en r2 (Presidencia lo
--    pidió). Idempotente; deja su rastro en la auditoría.

-- 1 ------------------------------------------------------------------------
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
do $$ begin
  if not exists (select 1 from cron.job where jobname = 'tanneros-eventos-prepara') then
    perform cron.schedule('tanneros-eventos-prepara', '41 * * * *', 'select private.avisa_preparacion_de_eventos();');
  end if;
end $$;

-- 5 ------------------------------------------------------------------------
update app.club_events e set visibility = 'families', published_at = coalesce(e.published_at, now())
  from public.organizations o
 where o.id = e.organization_id and o.slug = 'tannery-city-fc'
   and e.plan_year = 2027 and e.series_key is not null and e.archived_at is null
   and e.visibility = 'staff' and coalesce((e.metadata->>'borrador')::boolean, false) = false;
