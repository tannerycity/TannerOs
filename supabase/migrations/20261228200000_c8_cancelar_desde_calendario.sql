-- C8 · Cancelar un entrenamiento desde el calendario (28/12/2026)
-- Presidencia: "todavía es un pedo darle click para cancelar los entrenamientos…
-- que se pueda hacer desde ahí, y se cancele en todos lados".
-- El calendario del staff necesita, por cada entrenamiento, su categoría y su
-- horario (para guardar la cancelación igual que el Plan del mes) y, si ya está
-- cancelado, qué cancelación lo quitó y por qué (para regresarlo). La
-- cancelación sigue siendo una sola: app.schedule_exceptions. De ahí salen la
-- sesión cancelada (sync_after_schedule_change), la agenda pública y el póster.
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
    select e.starts_at,jsonb_build_object('source','event','sourceId',e.id,'title',e.title,'startsAt',e.starts_at,'endsAt',null,'allDay',false,'kind',coalesce(e.event_type,'event'),'family',private.calendar_event_family(coalesce(e.event_type,'event')),'location',e.location,'status',coalesce(e.status,'scheduled'),'detail',concat_ws(' · ',e.rival,e.jersey,e.notes))
    from app.club_events e where e.organization_id=p_organization_id and e.archived_at is null and e.starts_at is not null and e.starts_at>=p_from and e.starts_at<p_to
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

