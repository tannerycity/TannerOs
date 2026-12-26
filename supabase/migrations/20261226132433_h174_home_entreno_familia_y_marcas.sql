-- h174 · Home: el entrenamiento de sus hijos y patrocinadores que se tocan (26/12/2026)
--
-- Presidencia: "esa mejora me gusta, yo sí la haría" (al papá con sesión, sólo
-- lo de sus hijos) y "los logos también que se puedan tocar a huevos".
--
-- 1. app.sponsors.website: la página o red de la marca. Sólo https.
-- 2. v2_set_sponsor_web la guarda, con el mismo permiso que el logo.
-- 3. v2_public_home manda la liga; v2_public_home_toque cuenta 'marca:<id>'
--    sólo si esa marca de verdad sale en Home. Sigue sin guardar personas.
-- 4. v2_portal_entreno: el próximo entrenamiento de las categorías de sus
--    hijos. Sólo la categoría: Home se abre en teléfonos compartidos, así que
--    no lleva el nombre de ningún niño. Respeta el Plan del mes publicado.

alter table app.sponsors add column if not exists website text;
alter table app.sponsors add constraint sponsors_website_https check (website is null or (website ~ '^https://[^\s/?#@"<>]+\.[^\s"<>]+$' and length(website) <= 300));

create or replace function private.command_set_sponsor_web(p_org uuid, p_sponsor uuid, p_url text)
returns text language plpgsql security definer set search_path to '' as $$
declare v_url text := nullif(btrim(p_url), '');
begin
  if not private.has_module_access(p_org, 'sponsors', true) then raise exception 'Not authorized'; end if;
  if v_url is not null and (v_url !~ '^https://[^\s/?#@"<>]+\.[^\s"<>]+$' or length(v_url) > 300) then raise exception 'Invalid website'; end if;
  update app.sponsors s set website = v_url, updated_at = now()
   where s.id = p_sponsor and s.organization_id = p_org and s.archived_at is null;
  if not found then raise exception 'Sponsor not found'; end if;
  return v_url;
end $$;
create or replace function public.v2_set_sponsor_web(organization_id uuid, sponsor_id uuid, website text)
returns text language sql security definer set search_path to '' as $$
  select private.command_set_sponsor_web(organization_id, sponsor_id, website)
$$;

-- La ficha necesita la liga guardada; query_sponsor_admin ya valida el permiso.
create or replace function public.v2_sponsor_admin(organization_id uuid)
returns jsonb language sql stable security definer set search_path to 'pg_catalog', 'private' as $$
  select private.query_sponsor_admin(organization_id) || jsonb_build_object('sponsorWebs',
    coalesce((select jsonb_object_agg(s.id, s.website) from app.sponsors s
      where s.organization_id = v2_sponsor_admin.organization_id and s.website is not null and s.archived_at is null), '{}'::jsonb))
$$;

create or replace function public.v2_public_home_toque(club_key text, evento text, aparato text, quien text)
returns void language plpgsql security definer set search_path to '' as $$
declare v_org uuid;
begin
  if evento is null or coalesce(aparato, '') not in ('celular','web') or coalesce(quien, '') not in ('sin_sesion','familia','staff') then return; end if;
  if not (evento = any(private.home_eventos()))
     and evento !~ '^marca:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return; end if;
  v_org := private.public_organization(club_key);
  if v_org is null then return; end if;
  if evento like 'marca:%' and not private.sponsor_en_home(v_org, substr(evento, 7)::uuid) then return; end if;
  insert into app.home_daily as h (organization_id, day, evento, aparato, quien, total)
  values (v_org, (now() at time zone 'America/Mexico_City')::date, v2_public_home_toque.evento, v2_public_home_toque.aparato, v2_public_home_toque.quien, 1)
  on conflict on constraint home_daily_pkey do update set total = h.total + 1 where h.total < 5000;
end $$;

-- El próximo día con entrenamiento: de todo el club (p_cats nulo) o de ciertas categorías.
create or replace function private.home_entreno(p_org uuid, p_cats uuid[] default null)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare v_tz text; v_cal jsonb; v_hoy date; v_dia date; v_bloques jsonb;
begin
  select coalesce(nullif(o.timezone, ''), 'America/Mexico_City'), coalesce(o.settings->'calendar', '{}'::jsonb) into v_tz, v_cal
    from public.organizations o where o.id = p_org and o.status = 'active';
  if v_tz is null or (p_cats is null and not coalesce((v_cal->>'public')::boolean, false)) then return null; end if;
  v_hoy := (now() at time zone v_tz)::date;
  select min((s.starts_at at time zone v_tz)::date) into v_dia from app.sessions s
   where s.organization_id = p_org and s.session_type = 'training' and s.status = 'scheduled' and s.category_id is not null
     and (p_cats is null or s.category_id = any(p_cats))
     and s.starts_at > now() and s.starts_at < now() + interval '8 days'
     and (not coalesce((v_cal->>'requirePlan')::boolean, false) or private.month_plan_published(p_org, (s.starts_at at time zone v_tz)::date));
  if v_dia is null then return null; end if;
  select jsonb_agg(jsonb_build_object('hora', b.hora, 'categorias', b.cats) order by b.hora) into v_bloques
    from (select x.hora, jsonb_agg(x.name order by x.orden nulls last, x.name) cats
            from (select distinct to_char(s.starts_at at time zone v_tz, 'HH24:MI') hora, c.name, c.sort_order orden
                    from app.sessions s join app.categories c on c.id = s.category_id and c.organization_id = s.organization_id
                   where s.organization_id = p_org and s.session_type = 'training' and s.status = 'scheduled'
                     and (p_cats is null or s.category_id = any(p_cats))
                     and s.starts_at > now() and (s.starts_at at time zone v_tz)::date = v_dia) x group by x.hora) b;
  return jsonb_build_object('dia', v_dia, 'hoy', v_hoy, 'bloques', v_bloques);
end $$;

create or replace function public.v2_public_home(club_key text)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare v_org uuid := private.public_organization(club_key);
begin
  if v_org is null then raise exception 'Club unavailable'; end if;
  return jsonb_build_object('entreno', private.home_entreno(v_org),
    'patrocinadores', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'nombre', s.name, 'logo', s.logo_path, 'web', s.website) order by s.name)
      from (select x.id, x.name, x.logo_path, x.website from app.sponsors x where x.organization_id = v_org and private.sponsor_en_home(v_org, x.id) order by x.name limit 12) s), '[]'::jsonb));
end $$;

create or replace function public.v2_portal_entreno()
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare v_org uuid; v_hoy date := private.hoy_mx(); r record; v_uno jsonb; v_todos jsonb := '[]'::jsonb;
begin
  select g.organization_id into v_org from private.portal_guardian() g;
  if v_org is null then return null; end if;
  -- Una respuesta por categoría: si entrenan días distintos, cada quien con su día.
  for r in select distinct e.category_id, c.sort_order, c.name from app.player_enrollments e
             join app.players p on p.id = e.player_id and p.organization_id = v_org and p.status = 'active'
             join app.categories c on c.id = e.category_id and c.organization_id = v_org
            where e.player_id in (select i.player_id from private.portal_player_ids() i) and e.status = 'active'
              and e.starts_on <= v_hoy and (e.ends_on is null or e.ends_on >= v_hoy)
            order by c.sort_order, c.name loop
    v_uno := private.home_entreno(v_org, array[r.category_id]);
    if v_uno is not null then v_todos := v_todos || jsonb_build_array(v_uno); end if;
  end loop;
  return nullif(v_todos, '[]'::jsonb);
end $$;

create or replace function public.v2_home_marcas(organization_id uuid, days integer default 28)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare v_org uuid := v2_home_marcas.organization_id; v_d int := greatest(1, least(coalesce(days, 28), 365)); v_hoy date := private.hoy_mx();
begin
  if not private.bi_puede_ver(v_org) then raise exception 'Not authorized'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('nombre', x.name, 'total', x.n, 'web', x.web) order by x.n desc, x.name)
    from (select s.name, s.website is not null web, coalesce(sum(h.total), 0) n from app.sponsors s
            left join app.home_daily h on h.organization_id = v_org and h.evento = 'marca:' || s.id and h.day between v_hoy - (v_d - 1) and v_hoy
           where s.organization_id = v_org group by s.id, s.name, s.website
          having private.sponsor_en_home(v_org, s.id) or coalesce(sum(h.total), 0) > 0) x), '[]'::jsonb);
end $$;

revoke all on function private.command_set_sponsor_web(uuid, uuid, text), private.home_entreno(uuid, uuid[]),
  public.v2_set_sponsor_web(uuid, uuid, text), public.v2_portal_entreno(), public.v2_home_marcas(uuid, integer) from public, anon, authenticated;
grant execute on function public.v2_set_sponsor_web(uuid, uuid, text), public.v2_portal_entreno(), public.v2_home_marcas(uuid, integer) to authenticated;
notify pgrst, 'reload schema';
;
