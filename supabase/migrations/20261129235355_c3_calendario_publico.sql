-- C3 · Calendario público con link (fase 3 del Tanner Calendar, 29/11/2026)
--
-- "El calendario público lo abre cualquiera con el link." Sin sesión.
-- Lo que entrega, y lo que NUNCA:
--   ✔ entrenamientos (título, hora, lugar, categoría), partidos (categoría,
--     rival, torneo, fase, sede), programas, eventos del club y las fechas
--     fijas (último día de pago, reinscripción).
--   ✘ cumpleaños, nombres de jugadores, notas internas de los eventos,
--     reuniones y todo lo de la familia "interno".
-- Candados:
--   - El club lo prende: organizations.settings->'calendar'->>'public' = true.
--     Un club que no lo prendió responde "Calendar unavailable".
--   - Un rango de 45 días como máximo: es para ver un mes, no para bajarse
--     el año entero de golpe.

create or replace function private.public_calendar(p_club_key text, p_from timestamptz, p_to timestamptz)
returns jsonb
language plpgsql stable security definer
set search_path to 'pg_catalog', 'public', 'app', 'private'
as $function$
declare v_org uuid; v_tz text; v_name text; v_slug text; v_public boolean; v_brand jsonb; v_items jsonb;
begin
  if p_from is null or p_to is null or p_to <= p_from then raise exception 'Invalid range'; end if;
  if p_to - p_from > interval '45 days' then raise exception 'Range too long'; end if;
  v_org := private.public_organization(p_club_key);
  if v_org is null then raise exception 'Calendar unavailable'; end if;
  select coalesce(o.timezone,'America/Mexico_City'), o.name, o.slug,
         coalesce((o.settings->'calendar'->>'public')::boolean, false)
    into v_tz, v_name, v_slug, v_public
    from public.organizations o where o.id = v_org and o.status = 'active';
  if v_name is null or not v_public then raise exception 'Calendar unavailable'; end if;
  v_brand := private.normalized_branding(v_org);

  with items as (
    select s.starts_at as sort_at, jsonb_build_object('source','session','title',coalesce(nullif(s.title,''),'Entrenamiento'),
        'startsAt',s.starts_at,'endsAt',s.ends_at,'allDay',false,'kind',s.session_type,'family','sport',
        'location',s.location,'status',s.status,'detail',coalesce(c.name,a.name)) as item
    from app.sessions s
    left join app.categories c on c.id=s.category_id and c.organization_id=s.organization_id
    left join app.academies a on a.id=s.academy_id and a.organization_id=s.organization_id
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
    -- Eventos del club: sin notas internas y sin lo de la familia "interno".
    select e.starts_at, jsonb_build_object('source','event','title',e.title,'startsAt',e.starts_at,'endsAt',null,'allDay',false,
        'kind',coalesce(e.event_type,'event'),'family',private.calendar_event_family(coalesce(e.event_type,'event')),
        'location',e.location,'status',coalesce(e.status,'scheduled'),'detail',concat_ws(' · ',e.rival,e.jersey))
    from app.club_events e
    where e.organization_id=v_org and e.archived_at is null and e.starts_at is not null
      and e.starts_at>=p_from and e.starts_at<p_to
      and coalesce(e.status,'scheduled') <> 'cancelled'
      and private.calendar_event_family(coalesce(e.event_type,'event')) <> 'internal'
    union all
    select r.sort_at, r.item - 'sourceId' from private.calendar_rule_items(v_org,p_from,p_to) r
  )
  select coalesce(jsonb_agg(item order by sort_at),'[]'::jsonb) into v_items from items;

  return jsonb_build_object(
    'club', jsonb_build_object('name', v_name, 'slug', v_slug,
       'brand', coalesce(nullif(v_brand->>'brand',''), v_name),
       'colors', coalesce(v_brand->'colors','{}'::jsonb),
       'mark', v_brand#>>'{assets,mark}'),
    'items', v_items);
end $function$;
revoke all on function private.public_calendar(text,timestamptz,timestamptz) from public, anon, authenticated;

create or replace function public.v2_public_calendar(club_key text, from_at timestamptz, to_at timestamptz)
returns jsonb language sql stable security definer set search_path to 'pg_catalog','private'
as $$ select private.public_calendar(club_key, from_at, to_at) $$;
revoke all on function public.v2_public_calendar(text,timestamptz,timestamptz) from public;
grant execute on function public.v2_public_calendar(text,timestamptz,timestamptz) to anon, authenticated;

-- Tannery City lo prende (Presidencia, 29/11/2026: "lo abre cualquiera con el link").
update public.organizations
   set settings = coalesce(settings,'{}'::jsonb) || jsonb_build_object('calendar',
         coalesce(settings->'calendar','{}'::jsonb) || jsonb_build_object('public', true)),
       updated_at = now()
 where slug = 'tannery-city-fc';
;
