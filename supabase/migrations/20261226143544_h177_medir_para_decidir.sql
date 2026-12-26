-- h177 · Medir para decidir: registro, tienda, registro→cancha, patrocinadores y uso del staff (26/12/2026)
--
-- Presidencia: "si, arma las 6 cosas" — incluye el permiso para contar el
-- registro, en totales anónimos como Home (docs/medicion/PRIVACIDAD.md, 7c).
--
-- 1. app.public_daily: un total por día, lugar, evento, origen y aparato. Sin
--    nombre, teléfono, IP, huella ni cookie: qué campo se llenó, nunca qué dice.
--    Catálogo cerrado y tope de 5,000 por renglón al día, igual que Home.
-- 2. app.usage_health: cuánto tarda cada módulo del staff y cuántas veces
--    falló. Sin persona ni mensaje de error.
-- 3. Cada vez que se ve la franja de patrocinadores en Home, se anota
--    'vista:<id>' a cada marca que estaba ahí, para su reporte.

create table app.public_daily (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  day date not null,
  lugar text not null check (lugar in ('registro','tienda')),
  evento text not null,
  origen text not null,
  aparato text not null check (aparato in ('celular','web')),
  total integer not null default 0,
  primary key (organization_id, day, lugar, evento, origen, aparato)
);
create table app.usage_health (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  day date not null,
  module text not null,
  loads integer not null default 0,
  load_ms bigint not null default 0,
  slow integer not null default 0,
  errors integer not null default 0,
  primary key (organization_id, day, module)
);
alter table app.public_daily enable row level security;
alter table app.usage_health enable row level security;
revoke all on table app.public_daily, app.usage_health from public, anon, authenticated;

create or replace function private.toque_valido(p_org uuid, p_lugar text, p_evento text)
returns boolean language plpgsql stable security definer set search_path to '' as $$
declare v_id uuid;
begin
  if p_lugar = 'registro' then
    return p_evento in ('abrio','empezo','intento','termino','fallo')
      or p_evento ~ '^(campo|falta):(foto|tipo|nombre|apellidos|nacimiento|sexo|motivo|pierna|escuela|dia|tutor|telefono|conocio|aviso)$';
  end if;
  if p_evento in ('abrio','agrego','pagar','pidio') then return true; end if;
  if p_evento !~ '^(ver|agrego|pidio):[pk]:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return false; end if;
  v_id := split_part(p_evento, ':', 3)::uuid;
  if split_part(p_evento, ':', 2) = 'p' then return exists (select 1 from app.products x where x.id = v_id and x.organization_id = p_org and x.archived_at is null); end if;
  return exists (select 1 from app.product_bundles x where x.id = v_id and x.organization_id = p_org and x.archived_at is null);
end $$;

create or replace function public.v2_public_toque(club_key text, lugar text, eventos text[], origen text, aparato text)
returns void language plpgsql security definer set search_path to '' as $$
declare v_org uuid; v_e text;
begin
  if coalesce(lugar, '') not in ('registro','tienda') or coalesce(aparato, '') not in ('celular','web')
     or coalesce(origen, '') not in ('instagram','facebook','tiktok','whatsapp','google','qr','patrocinador','home','sitio','directo','otro')
     or coalesce(array_length(eventos, 1), 0) not between 1 and 20 then return; end if;
  v_org := private.public_organization(club_key);
  if v_org is null then return; end if;
  -- En orden, para que dos visitas al mismo tiempo no se estorben.
  for v_e in select distinct x from unnest(eventos) x where x is not null order by x loop
    if private.toque_valido(v_org, v2_public_toque.lugar, v_e) then
      insert into app.public_daily as d (organization_id, day, lugar, evento, origen, aparato, total)
      values (v_org, private.hoy_mx(), v2_public_toque.lugar, v_e, v2_public_toque.origen, v2_public_toque.aparato, 1)
      on conflict on constraint public_daily_pkey do update set total = d.total + 1 where d.total < 5000;
    end if;
  end loop;
end $$;

create or replace function public.v2_publico_resumen(organization_id uuid, lugar text, days integer default 28)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare v_org uuid := v2_publico_resumen.organization_id; v_l text := v2_publico_resumen.lugar; v_d int := greatest(1, least(coalesce(days, 28), 365));
        v_hoy date := private.hoy_mx(); v_desde date := v_hoy - (v_d - 1);
begin
  if not private.bi_puede_ver(v_org) then raise exception 'Not authorized'; end if;
  return jsonb_build_object('desde', v_desde, 'hasta', v_hoy, 'dias', v_d,
    'midiendoDesde', (select min(x.day) from app.public_daily x where x.organization_id = v_org and x.lugar = v_l),
    'toques', coalesce((select jsonb_agg(jsonb_build_object('evento', t.evento, 'origen', t.origen, 'aparato', t.aparato, 'total', t.n))
      from (select x.evento, x.origen, x.aparato, sum(x.total) n from app.public_daily x
             where x.organization_id = v_org and x.lugar = v_l and x.day between v_desde and v_hoy group by 1, 2, 3) t), '[]'::jsonb),
    'antes', coalesce((select jsonb_object_agg(t.evento, t.n) from (select x.evento, sum(x.total) n from app.public_daily x
             where x.organization_id = v_org and x.lugar = v_l and x.day >= v_desde - v_d and x.day < v_desde and x.evento not like '%:%' group by 1) t), '{}'::jsonb),
    'productos', case when v_l = 'tienda' then coalesce((select jsonb_object_agg(z.k, z.name) from (
        select 'p:' || p.id k, p.name from app.products p where p.organization_id = v_org and p.archived_at is null
        union all select 'k:' || b.id, b.name from app.product_bundles b where b.organization_id = v_org and b.archived_at is null) z), '{}'::jsonb) end);
end $$;

-- Del registro a la cancha: quienes se registraron en los últimos N días y qué
-- pasó con ellos hasta hoy. "Vino": lo marcó Fichajes, llegó a la visoria,
-- tiene una asistencia o ya se inscribió. Sólo números.
create or replace function public.v2_registro_a_cancha(organization_id uuid, days integer default 90)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare v_org uuid := v2_registro_a_cancha.organization_id; v_d int := greatest(1, least(coalesce(days, 90), 365)); v_r jsonb;
begin
  if not private.bi_puede_ver(v_org) then raise exception 'Not authorized'; end if;
  with base as (
    select p.id, p.created_at, p.status, coalesce(nullif(btrim(p.source_channel), ''), 'Sin dato') canal,
           (p.converted_player_id is not null or p.status = 'converted') inscrito,
           pl.registered_at alta,
           (p.status = 'trial_completed' or p.metadata#>>'{visoria,llegoAt}' is not null
             or exists (select 1 from app.attendance_records a where a.player_id = p.converted_player_id and a.status in ('present','late'))) vino
      from app.prospects p left join app.players pl on pl.id = p.converted_player_id and pl.organization_id = p.organization_id
     where p.organization_id = v_org and p.source = 'public_form'
       and (p.archived_at is null or p.converted_player_id is not null)
       and (p.created_at at time zone 'America/Mexico_City')::date > private.hoy_mx() - v_d)
  select jsonb_build_object('dias', v_d, 'registros', count(*), 'vinieron', count(*) filter (where vino or inscrito), 'inscritos', count(*) filter (where inscrito),
    'noContinuan', count(*) filter (where status = 'not_continuing'),
    'sinMover', count(*) filter (where status = 'new' and not vino and not inscrito and created_at < now() - interval '2 days'),
    'medianaDias', percentile_cont(0.5) within group (order by greatest(0, extract(epoch from alta - created_at) / 86400)) filter (where inscrito and alta is not null),
    'canales', coalesce((select jsonb_agg(jsonb_build_object('canal', c.canal, 'registros', c.n, 'inscritos', c.i) order by c.n desc, c.canal)
       from (select canal, count(*) n, count(*) filter (where inscrito) i from base group by canal) c), '[]'::jsonb)) into v_r from base;
  return v_r;
end $$;

-- Home: además del total de la franja, una vista para cada marca que salía.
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
  select v_org, private.hoy_mx(), e.evento, v2_public_home_toque.aparato, v2_public_home_toque.quien, 1
    from (select v2_public_home_toque.evento
          union all
          select 'vista:' || s.id from (select x.id from app.sponsors x where v2_public_home_toque.evento = 'patrocinadores'
             and x.organization_id = v_org and private.sponsor_en_home(v_org, x.id) order by x.name limit 12) s) e
   order by e.evento
  on conflict on constraint home_daily_pkey do update set total = h.total + 1 where h.total < 5000;
end $$;

create or replace function public.v2_home_marcas(organization_id uuid, days integer default 28)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare v_org uuid := v2_home_marcas.organization_id; v_d int := greatest(1, least(coalesce(days, 28), 365)); v_hoy date := private.hoy_mx();
begin
  if not private.bi_puede_ver(v_org) then raise exception 'Not authorized'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('nombre', x.name, 'total', x.n, 'vistas', x.v, 'web', x.web) order by x.n desc, x.v desc, x.name)
    from (select s.name, s.website is not null web, coalesce(sum(h.total) filter (where h.evento like 'marca:%'), 0) n, coalesce(sum(h.total) filter (where h.evento like 'vista:%'), 0) v
            from app.sponsors s
            left join app.home_daily h on h.organization_id = v_org and h.evento in ('marca:' || s.id, 'vista:' || s.id) and h.day between v_hoy - (v_d - 1) and v_hoy
           where s.organization_id = v_org group by s.id, s.name, s.website
          having private.sponsor_en_home(v_org, s.id) or coalesce(sum(h.total), 0) > 0) x), '[]'::jsonb);
end $$;

-- Para el reporte de la marca: mes por mes, cuántas veces se vio y se tocó.
create or replace function public.v2_sponsor_home_stats(organization_id uuid, sponsor_id uuid)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare v_org uuid := v2_sponsor_home_stats.organization_id; v_s uuid := v2_sponsor_home_stats.sponsor_id;
begin
  if not private.has_module_access(v_org, 'sponsors', false) then raise exception 'Not authorized'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('mes', to_char(x.mes, 'YYYY-MM'), 'vistas', x.v, 'toques', x.t) order by x.mes desc)
    from (select date_trunc('month', h.day)::date mes, coalesce(sum(h.total) filter (where h.evento like 'vista:%'), 0) v, coalesce(sum(h.total) filter (where h.evento like 'marca:%'), 0) t
            from app.home_daily h where h.organization_id = v_org and h.evento in ('marca:' || v_s, 'vista:' || v_s)
             and h.day >= (date_trunc('month', private.hoy_mx()) - interval '11 months')::date group by 1) x), '[]'::jsonb);
end $$;

create or replace function public.v2_usage_health(organization_id uuid, module text, load_ms integer default null, errors integer default 0)
returns void language plpgsql security definer set search_path to '' as $$
declare v_org uuid := v2_usage_health.organization_id; v_ms int := least(greatest(v2_usage_health.load_ms, 0), 60000); v_e int := least(greatest(coalesce(v2_usage_health.errors, 0), 0), 20);
begin
  if (select auth.uid()) is null or not (v2_usage_health.module = any(private.usage_modulos())) or (v_ms is null and v_e = 0) then return; end if;
  if not exists (select 1 from public.organization_memberships m where m.organization_id = v_org and m.user_id = (select auth.uid()) and m.active and m.role <> 'Tanner') then return; end if;
  insert into app.usage_health as u (organization_id, day, module, loads, load_ms, slow, errors)
  values (v_org, private.hoy_mx(), v2_usage_health.module, (v_ms is not null)::int, coalesce(v_ms, 0), coalesce((v_ms > 4000)::int, 0), v_e)
  on conflict on constraint usage_health_pkey do update set loads = u.loads + excluded.loads, load_ms = u.load_ms + excluded.load_ms, slow = u.slow + excluded.slow, errors = u.errors + excluded.errors
   where u.loads < 5000 and u.errors < 5000;
end $$;

create or replace function public.v2_usage_health_summary(organization_id uuid, days integer default 28)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare v_org uuid := v2_usage_health_summary.organization_id; v_d int := greatest(1, least(coalesce(days, 28), 365));
begin
  if not private.has_module_access(v_org, 'admin', false) then raise exception 'Not authorized'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('module', x.module, 'loads', x.l, 'avgMs', case when x.l > 0 then round(x.ms::numeric / x.l) end, 'slow', x.s, 'errors', x.e) order by x.module)
    from (select u.module, sum(u.loads) l, sum(u.load_ms) ms, sum(u.slow) s, sum(u.errors) e from app.usage_health u
           where u.organization_id = v_org and u.day > private.hoy_mx() - v_d group by u.module) x), '[]'::jsonb);
end $$;

revoke all on function private.toque_valido(uuid, text, text), public.v2_public_toque(text, text, text[], text, text), public.v2_publico_resumen(uuid, text, integer),
  public.v2_registro_a_cancha(uuid, integer), public.v2_sponsor_home_stats(uuid, uuid), public.v2_usage_health(uuid, text, integer, integer),
  public.v2_usage_health_summary(uuid, integer) from public, anon, authenticated;
grant execute on function public.v2_public_toque(text, text, text[], text, text) to anon, authenticated;
grant execute on function public.v2_publico_resumen(uuid, text, integer), public.v2_registro_a_cancha(uuid, integer), public.v2_sponsor_home_stats(uuid, uuid),
  public.v2_usage_health(uuid, text, integer, integer), public.v2_usage_health_summary(uuid, integer) to authenticated;
-- Quién del staff entra (Presidencia: "quién del staff cuándo fue la última vez
-- que entró y cuántas veces entró en el mes"). Va con nombre, así que sólo lo ve
-- Presidencia. Se guarda aparte: el conteo por módulo sigue sin decir quién.
-- Una "entrada" es abrir la app después de 30 minutos sin usarla.
create table app.staff_visits (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null,
  day date not null,
  visits integer not null default 0,
  last_at timestamptz not null default now(),
  primary key (organization_id, user_id, day)
);
alter table app.staff_visits enable row level security;
revoke all on table app.staff_visits from public, anon, authenticated;

create or replace function public.v2_staff_visita(organization_id uuid)
returns void language plpgsql security definer set search_path to '' as $$
declare v_org uuid := v2_staff_visita.organization_id; v_uid uuid := (select auth.uid()); v_antes timestamptz; v_nueva int;
begin
  if v_uid is null or not exists (select 1 from public.organization_memberships m where m.organization_id = v_org and m.user_id = v_uid and m.active and m.role <> 'Tanner') then return; end if;
  select max(x.last_at) into v_antes from app.staff_visits x where x.organization_id = v_org and x.user_id = v_uid;
  v_nueva := (v_antes is null or v_antes < now() - interval '30 minutes')::int;
  insert into app.staff_visits as x (organization_id, user_id, day, visits, last_at) values (v_org, v_uid, private.hoy_mx(), v_nueva, now())
  on conflict on constraint staff_visits_pkey do update set visits = x.visits + excluded.visits, last_at = now();
end $$;

-- La última vez también mira la sesión de la cuenta: así el primer día ya dice algo.
create or replace function public.v2_staff_entradas(organization_id uuid)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare v_org uuid := v2_staff_entradas.organization_id; v_mes date := date_trunc('month', private.hoy_mx())::date;
begin
  if not private.is_presidency(v_org) then raise exception 'Not authorized'; end if;
  return jsonb_build_object('mes', v_mes, 'desde', (select min(x.day) from app.staff_visits x where x.organization_id = v_org),
    'personas', coalesce((select jsonb_agg(jsonb_build_object('nombre', z.nombre, 'rol', z.role, 'ultima', z.ultima, 'entradas', z.entradas, 'dias', z.dias) order by z.ultima desc nulls last, z.nombre)
      from (select coalesce(nullif(btrim(p.display_name), ''), 'Sin nombre') nombre, m.role,
              greatest(u.last_sign_in_at, (select max(greatest(s.updated_at, s.refreshed_at at time zone 'UTC')) from auth.sessions s where s.user_id = m.user_id),
                (select max(x.last_at) from app.staff_visits x where x.organization_id = v_org and x.user_id = m.user_id)) ultima,
              coalesce((select sum(x.visits) from app.staff_visits x where x.organization_id = v_org and x.user_id = m.user_id and x.day >= v_mes), 0) entradas,
              (select count(*) from app.staff_visits x where x.organization_id = v_org and x.user_id = m.user_id and x.day >= v_mes) dias
              from public.organization_memberships m join auth.users u on u.id = m.user_id left join public.profiles p on p.user_id = m.user_id
             where m.organization_id = v_org and m.active and m.role <> 'Tanner' and coalesce(p.active, true)) z), '[]'::jsonb));
end $$;
revoke all on function public.v2_staff_visita(uuid), public.v2_staff_entradas(uuid) from public, anon, authenticated;
grant execute on function public.v2_staff_visita(uuid), public.v2_staff_entradas(uuid) to authenticated;
notify pgrst, 'reload schema';
;
