-- C1 · Tanner Calendar, fase 1 (29/11/2026)
--
-- 1. Los eventos del club se ordenan en familias (deportivo, comunidad, pagos y
--    trámites, tienda, interno) y aceptan los tipos que el club usa de verdad:
--    torneo, pretemporada, curso de verano, aniversario, inscripciones,
--    reinscripción, último día de pago, venta de jerseys, uniformes, lanzamiento.
--    Los cinco tipos de antes siguen valiendo: nada guardado se rompe.
-- 2. Reglas fijas del club, en organizations.settings->'calendar' (cada club las
--    suyas; un club sin reglas no ve nada nuevo):
--      paymentDeadlineDay        → "Último día de pago" ese día de cada mes.
--      reenrollment.month        → "Reinscripciones abiertas" el día 1 de ese mes.
--      reenrollment.week/weekday → "Último día de reinscripción": el día ISO
--                                  `weekday` (5 = viernes) de la semana `week`.
--    No son filas: se calculan al consultar, así nunca se quedan sin generar.
-- 3. Cada renglón del calendario trae `family`, para que la app, el póster y el
--    calendario público pinten y filtren igual.

create or replace function private.calendar_event_family(p_type text)
returns text language sql immutable set search_path = 'pg_catalog' as $$
  select case
    when p_type in ('tournament','preseason') then 'sport'
    when p_type in ('payment_deadline','registration','reenrollment','administrative') then 'admin'
    when p_type in ('launch','jersey_sale','uniform_sale') then 'store'
    when p_type in ('meeting','other') then 'internal'
    else 'community'  -- event, anniversary, summer_camp, activation
  end
$$;
revoke all on function private.calendar_event_family(text) from public, anon, authenticated;

create or replace function private.command_upsert_club_event(p_organization_id uuid, p_event_id uuid, p_title text, p_starts_at timestamp with time zone, p_event_type text, p_location text, p_status text, p_rival text, p_jersey text, p_notes text)
 returns uuid
 language plpgsql
 security definer
 set search_path to 'pg_catalog', 'app', 'private'
as $function$
declare v_id uuid;
begin
  if not private.has_module_access(p_organization_id,'calendar',true) then raise exception 'Not authorized'; end if;
  if coalesce(length(trim(p_title)),0)<2 then raise exception 'Event title required'; end if;
  if p_starts_at is null then raise exception 'Event date required'; end if;
  if coalesce(p_event_type,'event') not in (
      'event','meeting','activation','administrative','other',
      'tournament','preseason','summer_camp','anniversary',
      'registration','reenrollment','payment_deadline',
      'launch','jersey_sale','uniform_sale') then raise exception 'Invalid event type'; end if;
  if coalesce(p_status,'scheduled') not in ('scheduled','completed','cancelled') then raise exception 'Invalid event status'; end if;
  if p_event_id is null then
    insert into app.club_events(organization_id,title,starts_at,event_type,location,status,rival,jersey,notes,metadata,created_at,updated_at)
    values(p_organization_id,trim(p_title),p_starts_at,coalesce(p_event_type,'event'),nullif(trim(coalesce(p_location,'')),''),coalesce(p_status,'scheduled'),nullif(trim(coalesce(p_rival,'')),''),nullif(trim(coalesce(p_jersey,'')),''),nullif(trim(coalesce(p_notes,'')),''),'{}'::jsonb,now(),now()) returning id into v_id;
  else
    update app.club_events set title=trim(p_title),starts_at=p_starts_at,event_type=coalesce(p_event_type,'event'),location=nullif(trim(coalesce(p_location,'')),''),status=coalesce(p_status,'scheduled'),rival=nullif(trim(coalesce(p_rival,'')),''),jersey=nullif(trim(coalesce(p_jersey,'')),''),notes=nullif(trim(coalesce(p_notes,'')),''),updated_at=now()
    where id=p_event_id and organization_id=p_organization_id and archived_at is null returning id into v_id;
    if v_id is null then raise exception 'Event not found'; end if;
  end if;
  insert into app.domain_events(organization_id,event_type,aggregate_type,aggregate_id,payload,actor_user_id)
  values(p_organization_id,case when p_event_id is null then 'ClubEventCreated' else 'ClubEventUpdated' end,'club_event',v_id,jsonb_build_object('status',coalesce(p_status,'scheduled'),'startsAt',p_starts_at),(select auth.uid()));
  return v_id;
end $function$;

-- Reglas fijas del club, ya resueltas a fechas dentro del rango.
create or replace function private.calendar_rule_items(p_organization_id uuid, p_from timestamptz, p_to timestamptz)
returns table(sort_at timestamptz, item jsonb)
language plpgsql stable security definer
set search_path to 'pg_catalog', 'public', 'private'
as $function$
declare v_tz text; v_cfg jsonb; v_day int; v_month int; v_week int; v_wd int;
begin
  select coalesce(o.timezone,'America/Mexico_City'), o.settings->'calendar'
    into v_tz, v_cfg from public.organizations o where o.id = p_organization_id;
  if v_cfg is null or jsonb_typeof(v_cfg) <> 'object' then return; end if;

  v_day := nullif(v_cfg->>'paymentDeadlineDay','')::int;
  if v_day between 1 and 31 then
    return query
    select t.at, jsonb_build_object('source','rule','sourceId','payment-'||to_char(m.mes,'YYYY-MM'),
        'title','Último día de pago','startsAt',t.at,'endsAt',null,'allDay',true,
        'kind','payment_deadline','family','admin','location',null,'status','scheduled',
        'detail','Mensualidad del mes')
    from generate_series(date_trunc('month',(p_from at time zone v_tz)::date)::date,
                         (p_to at time zone v_tz)::date, interval '1 month') as m(mes)
    cross join lateral (select make_timestamptz(extract(year from m.mes)::int, extract(month from m.mes)::int,
        least(v_day, extract(day from (date_trunc('month',m.mes) + interval '1 month - 1 day'))::int),
        9,0,0,v_tz) as at) t
    where t.at >= p_from and t.at < p_to;
  end if;

  v_month := nullif(v_cfg#>>'{reenrollment,month}','')::int;
  if v_month between 1 and 12 then
    v_week := coalesce(nullif(v_cfg#>>'{reenrollment,week}','')::int, 3);
    v_wd := coalesce(nullif(v_cfg#>>'{reenrollment,weekday}','')::int, 5);
    return query
    with anos as (
      select generate_series(extract(year from (p_from at time zone v_tz))::int,
                             extract(year from (p_to at time zone v_tz))::int) as ano
    ), fechas as (
      select a.ano, make_date(a.ano, v_month, 1) as d1 from anos a
    ), items as (
      select make_timestamptz(f.ano, v_month, 1, 9,0,0, v_tz) as at,
        'reenrollment-open-'||f.ano as id, 'Reinscripciones abiertas' as title, 'Todo el mes' as detail
      from fechas f
      union all
      select make_timestamptz(extract(year from x.dia)::int, extract(month from x.dia)::int, extract(day from x.dia)::int, 9,0,0, v_tz),
        'reenrollment-last-'||f.ano, 'Último día de reinscripción', 'Aparta tu lugar para el próximo año'
      from fechas f
      cross join lateral (select f.d1 + ((v_wd - extract(isodow from f.d1)::int + 7) % 7) + (greatest(v_week,1) - 1) * 7 as dia) x
      where extract(month from x.dia)::int = v_month
    )
    select i.at, jsonb_build_object('source','rule','sourceId',i.id,'title',i.title,'startsAt',i.at,'endsAt',null,
        'allDay',true,'kind','reenrollment','family','admin','location',null,'status','scheduled','detail',i.detail)
    from items i where i.at >= p_from and i.at < p_to;
  end if;
end $function$;
revoke all on function private.calendar_rule_items(uuid,timestamptz,timestamptz) from public, anon, authenticated;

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
    select s.starts_at as sort_at,jsonb_build_object('source','session','sourceId',s.id,'title',coalesce(s.title,'Entrenamiento'),'startsAt',s.starts_at,'endsAt',s.ends_at,'allDay',false,'kind',s.session_type,'family','sport','location',s.location,'status',s.status,'detail',coalesce(c.name,a.name)) item
    from app.sessions s left join app.categories c on c.id=s.category_id and c.organization_id=s.organization_id left join app.academies a on a.id=s.academy_id and a.organization_id=s.organization_id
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

-- Las reglas de Tannery City: pago el 5, reinscripción en diciembre y su último
-- día el viernes de la tercera semana. Se fusiona con lo que ya tenga settings.
update public.organizations
   set settings = coalesce(settings,'{}'::jsonb) || jsonb_build_object('calendar',
         coalesce(settings->'calendar','{}'::jsonb) || jsonb_build_object(
           'paymentDeadlineDay', 5,
           'reenrollment', jsonb_build_object('month', 12, 'week', 3, 'weekday', 5))),
       updated_at = now()
 where slug = 'tannery-city-fc';
;
