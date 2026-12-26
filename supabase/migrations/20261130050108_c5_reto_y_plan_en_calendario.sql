-- C5 · El Reto y el plan del profe en el calendario (30/11/2026)
--
-- Presidencia: "que vaya justo con lo que ponen los profes en los
-- entrenamientos… mi duda es que los papás vean que hay pendientes".
--
-- 1. private.calendar_training_status: para cada entrenamiento del rango, el
--    Reto de la semana de su categoría y si el profe ya tiene su plan
--    (listo / en borrador / sin plan). SOLO Dirección deportiva y Presidencia
--    (can_plan_month); a cualquier otro rol le responde una lista vacía.
--    No copia nada: lee las mismas sesiones, session_plans y training_weeks.
-- 2. Familias (v2_portal_calendar): cada entrenamiento lleva el nombre del
--    Reto de la semana, y SOLO cuando Dirección ya lo publicó. Nunca el estado
--    del plan, ni si falta algo: lo que sale hacia afuera es lo que ya está listo.

-- El nombre del Reto (o del mundo de Baby) que toca a una categoría esa semana.
create or replace function private.published_challenge_name(p_organization_id uuid, p_category_id uuid, p_day date)
returns text language sql stable security definer set search_path to 'pg_catalog','app'
as $$
  select fc.name
  from app.training_weeks w
  join app.formation_concepts fc on fc.organization_id = w.organization_id and fc.code = w.primary_challenge
       and fc.kind in ('reto','mundo_baby') and fc.active
  where w.organization_id = p_organization_id and w.category_id = p_category_id
    and w.week_start = date_trunc('week', p_day)::date
    and w.status = 'published' and w.removed_at is null
  order by (fc.kind = 'reto') desc, w.published_at desc nulls last
  limit 1
$$;
revoke all on function private.published_challenge_name(uuid,uuid,date) from public, anon, authenticated;

create or replace function private.calendar_training_status(p_organization_id uuid, p_from timestamptz, p_to timestamptz)
returns jsonb language plpgsql stable security definer
set search_path to 'pg_catalog','public','app','private'
as $function$
declare v_tz text; v jsonb;
begin
  if not private.can_plan_month(p_organization_id) then return '[]'::jsonb; end if;
  if p_to - p_from > interval '45 days' then raise exception 'Range too long'; end if;
  select coalesce(nullif(o.timezone,''),'America/Mexico_City') into v_tz from public.organizations o where o.id = p_organization_id;
  select coalesce(jsonb_agg(jsonb_build_object(
      'sessionId', s.id,
      'challenge', private.published_challenge_name(p_organization_id, s.category_id, (s.starts_at at time zone v_tz)::date),
      'plan', case when sp.status = 'ready' then 'ready' when sp.id is not null then 'draft' else 'none' end,
      'closed', s.closure is not null
    )), '[]'::jsonb) into v
  from app.sessions s
  left join lateral (select p.id, p.status from app.session_plans p where p.session_id = s.id order by p.updated_at desc nulls last limit 1) sp on true
  where s.organization_id = p_organization_id and s.session_type = 'training' and s.category_id is not null
    and coalesce(s.status,'') <> 'cancelled' and s.starts_at >= p_from and s.starts_at < p_to;
  return v;
end $function$;
revoke all on function private.calendar_training_status(uuid,timestamptz,timestamptz) from public, anon, authenticated;

create or replace function public.v2_calendar_training_status(organization_id uuid, from_at timestamptz, to_at timestamptz)
returns jsonb language sql stable security definer set search_path to 'pg_catalog','private'
as $$ select private.calendar_training_status(organization_id, from_at, to_at) $$;
revoke all on function public.v2_calendar_training_status(uuid,timestamptz,timestamptz) from public, anon;
grant execute on function public.v2_calendar_training_status(uuid,timestamptz,timestamptz) to authenticated;

-- Familias: el Reto publicado en cada entrenamiento. Igual que antes en todo lo
-- demás (sesiones de su categoría o academia, cumpleaños con nombre de pila).
create or replace function private.portal_calendar(p_from timestamp with time zone, p_to timestamp with time zone)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'pg_catalog', 'app', 'private'
as $function$
declare g app.guardians; v_sesiones jsonb; v_cumples jsonb;
begin
  select * into g from private.portal_guardian();
  if g.id is null then raise exception 'Portal access required'; end if;

  select coalesce(jsonb_agg(jsonb_build_object(
      'id', s.id, 'title', coalesce(nullif(s.title,''), initcap(replace(s.session_type,'_',' '))),
      'starts_at', s.starts_at, 'ends_at', s.ends_at, 'location', s.location,
      'type', s.session_type, 'category', coalesce(c.name, a.name),
      'kind', 'session', 'mine', true,
      'challenge', case when s.category_id is not null
                        then private.published_challenge_name(g.organization_id, s.category_id, (s.starts_at at time zone 'America/Mexico_City')::date) end)
      order by s.starts_at), '[]'::jsonb)
    into v_sesiones
  from app.sessions s
  left join app.categories c on c.id = s.category_id
  left join app.academies a on a.id = s.academy_id
  where s.organization_id = g.organization_id
    and coalesce(s.status,'') <> 'cancelled'
    and s.starts_at >= p_from and s.starts_at <= p_to
    and (
      (s.category_id is null and s.academy_id is null)
      or s.category_id in (
          select pe.category_id from app.player_enrollments pe
          where pe.player_id in (select player_id from private.portal_player_ids()))
      or exists (
          select 1 from app.academy_enrollments ae
          where ae.organization_id = s.organization_id
            and ae.academy_id = s.academy_id
            and ae.player_id in (select player_id from private.portal_player_ids())
            and ae.starts_on <= s.starts_at::date
            and (ae.ends_on is null or ae.ends_on >= s.starts_at::date))
    );

  -- El cumpleanos se repite cada ano: se proyecta en cada ano que toque el rango
  -- y se queda el que caiga dentro. El 29 de febrero cae al 28 en anos comunes.
  with mis_categorias as (
    select distinct pe.category_id
    from app.player_enrollments pe
    where pe.player_id in (select player_id from private.portal_player_ids())
  ), companeros as (
    select pl.id, pl.first_name, pl.birth_date,
      (select c.name from app.player_enrollments pe join app.categories c on c.id=pe.category_id
        where pe.player_id=pl.id order by pe.starts_on desc nulls last limit 1) as categoria,
      exists (select 1 from app.player_enrollments pe
              where pe.player_id=pl.id and pe.category_id in (select category_id from mis_categorias)) as es_companero
    from app.players pl
    where pl.organization_id = g.organization_id
      and pl.status = 'active' and pl.archived_at is null
      and pl.birth_date is not null
  ), anos as (
    select generate_series(extract(year from p_from)::int, extract(year from p_to)::int) as ano
  ), fechas as (
    select k.id, k.first_name, k.categoria, k.es_companero,
      make_date(a.ano,
        extract(month from k.birth_date)::int,
        least(extract(day from k.birth_date)::int,
              extract(day from (date_trunc('month',
                make_date(a.ano, extract(month from k.birth_date)::int, 1))
                + interval '1 month - 1 day'))::int)) as dia
    from companeros k cross join anos a
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', 'bday-'||f.id::text||'-'||f.dia::text,
      'title', 'Cumple ' || f.first_name,
      'starts_at', (f.dia + time '09:00') at time zone 'America/Mexico_City',
      'ends_at', null, 'location', null,
      'type', 'birthday', 'category', f.categoria,
      'kind', 'birthday', 'mine', f.es_companero)
      order by f.dia), '[]'::jsonb)
    into v_cumples
  from fechas f
  where (f.dia + time '09:00') at time zone 'America/Mexico_City' between p_from and p_to;

  return v_sesiones || v_cumples;
end $function$;
;
