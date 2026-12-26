-- h121 · Tanner LIVE "un botón" (10/12/2026).
--
-- Presidencia: "que tenga un botón que los administradores puedan prender y
-- apagar y ya". Con h111 había que programar 4 directos en YouTube, prender
-- la laptop y pegar los enlaces. Ahora:
--   1. La laptop del parque (gateway/youtube/agente.mjs) se queda prendida y
--      se conecta a Tanner LIVE con un código propio (live_agentes).
--   2. Un administrador toca Transmitir › YouTube: se crea la transmisión en
--      estado 'pidiendo' para esa laptop.
--   3. La laptop la ve en su siguiente latido (cada ~10 s), crea los directos
--      en YouTube con la cuenta del club, manda las cámaras y reporta los ids:
--      la transmisión pasa a 'al_aire' y el enlace de Tanner LIVE ya enseña
--      video. Si algo falla, reporta 'error' con el motivo.
--   4. Detener (o Pausar todo, o la hora de fin) la saca de la lista de la
--      laptop y la laptop apaga todo y termina los directos.
--
-- Reglas:
--   * El código de la laptop (64 hex) se enseña UNA vez; aquí sólo su huella
--     sha256. Se puede revocar. Sólo sirve para el latido y el reporte de SU
--     club: no lee nada más.
--   * La laptop nunca recibe datos de jugadores ni de usuarios: sólo qué
--     cámaras prender, título y hora de fin.
--   * El modo manual de h111 (pegar enlaces) sigue igual.

-- ================================================================ tablas ====

create table app.live_agentes(
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  nombre text not null check (length(nombre) between 1 and 40),
  token_hash bytea not null unique,
  -- Lo que la laptop dice tener en su config: [{"n": 1, "nombre": "Cancha 1"}, …]
  camaras jsonb not null default '[]'::jsonb check (jsonb_typeof(camaras) = 'array' and jsonb_array_length(camaras) <= 8),
  version text check (version is null or length(version) <= 20),
  created_at timestamptz not null default now(),
  created_by uuid,
  last_seen_at timestamptz,
  revoked_at timestamptz,
  revoked_by uuid
);
create index live_agentes_org on app.live_agentes(organization_id) where revoked_at is null;

alter table app.live_agentes enable row level security;
revoke all on table app.live_agentes from public, anon, authenticated;
create trigger zz_club_read_only before insert or update or delete on app.live_agentes
  for each row execute function private.guard_club_read_only();

alter table app.live_youtube
  add column estado text not null default 'manual' check (estado in ('manual', 'pidiendo', 'al_aire', 'error')),
  add column agente_id uuid references app.live_agentes(id) on delete set null,
  add column camaras jsonb check (camaras is null or (jsonb_typeof(camaras) = 'array' and jsonb_array_length(camaras) between 1 and 8)),
  add column error text check (error is null or length(error) <= 200);
-- Mientras la laptop prende YouTube (o si falló) todavía no hay directos.
alter table app.live_youtube drop constraint live_youtube_canales_check;
alter table app.live_youtube add constraint live_youtube_canales_check check (
  jsonb_typeof(canales) = 'array' and jsonb_array_length(canales) <= 8
  and (estado in ('pidiendo', 'error') or jsonb_array_length(canales) >= 1));

-- ======================================================= laptop (agente) ====

-- Agente vivo a partir de su código. null si no existe o está revocado.
create or replace function private.live_agente_de(p_token text)
returns app.live_agentes language plpgsql stable security definer set search_path to '' as $$
declare a app.live_agentes;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then return null; end if;
  select * into a from app.live_agentes where token_hash = extensions.digest(p_token, 'sha256') and revoked_at is null;
  return a;
end $$;

-- Admin: conectar una laptop. El código sale una sola vez.
create or replace function private.live_agente_crear(p_org uuid, p_nombre text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_token text := encode(extensions.gen_random_bytes(32), 'hex'); a app.live_agentes;
begin
  if not private.live_admin(p_org) then raise exception 'Not authorized'; end if;
  insert into app.live_agentes(organization_id, nombre, token_hash, created_by)
  values (p_org, coalesce(left(nullif(btrim(coalesce(p_nombre, '')), ''), 40), 'Laptop del parque'), extensions.digest(v_token, 'sha256'), (select auth.uid()))
  returning * into a;
  perform private.live_audita(p_org, 'laptop_conectada', 'live_agente', a.id, jsonb_build_object('nombre', a.nombre));
  return jsonb_build_object('ok', true, 'id', a.id, 'nombre', a.nombre, 'codigo', v_token);
end $$;

create or replace function private.live_agente_revocar(p_org uuid, p_id uuid)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare a app.live_agentes;
begin
  if not private.live_admin(p_org) then raise exception 'Not authorized'; end if;
  update app.live_agentes set revoked_at = now(), revoked_by = (select auth.uid())
   where id = p_id and organization_id = p_org and revoked_at is null returning * into a;
  if not found then raise exception 'Agent not found'; end if;
  -- Lo que estaba prendiendo o transmitiendo esa laptop se detiene.
  update app.live_youtube set stopped_at = now(), stopped_by = (select auth.uid()), stop_reason = 'laptop desconectada'
   where agente_id = a.id and stopped_at is null;
  perform private.live_audita(p_org, 'laptop_desconectada', 'live_agente', a.id, jsonb_build_object('nombre', a.nombre));
  return jsonb_build_object('ok', true);
end $$;

create or replace function private.live_agentes(p_org uuid)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
  if not private.live_admin(p_org) then raise exception 'Not authorized'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', a.id, 'nombre', a.nombre, 'camaras', a.camaras, 'version', a.version,
             'ultimo', a.last_seen_at, 'en_linea', coalesce(a.last_seen_at > now() - interval '90 seconds', false)) order by a.created_at)
      from app.live_agentes a where a.organization_id = p_org and a.revoked_at is null), '[]'::jsonb);
end $$;

-- La laptop, cada ~10 s: "sigo aquí, tengo estas cámaras". Responde qué
-- transmisiones debe tener prendidas AHORA (las demás, apagarlas).
create or replace function private.live_agente_latido(p_token text, p_camaras jsonb, p_version text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare a app.live_agentes; v_cams jsonb := '[]'::jsonb; v_item jsonb; v_pausado boolean;
begin
  a := private.live_agente_de(p_token);
  if a.id is null then return jsonb_build_object('ok', false, 'motivo', 'codigo_invalido'); end if;
  if jsonb_typeof(p_camaras) = 'array' then
    for v_item in select value from jsonb_array_elements(p_camaras) limit 8 loop
      if (v_item->>'n') ~ '^[1-8]$' then
        v_cams := v_cams || jsonb_build_array(jsonb_build_object('n', (v_item->>'n')::int,
          'nombre', coalesce(left(nullif(btrim(coalesce(v_item->>'nombre', '')), ''), 40), 'Cámara ' || (v_item->>'n'))));
      end if;
    end loop;
  end if;
  update app.live_agentes set last_seen_at = now(), camaras = v_cams, version = left(p_version, 20) where id = a.id;
  if not private.module_enabled(a.organization_id, 'live') then return jsonb_build_object('ok', false, 'motivo', 'modulo_apagado'); end if;
  v_pausado := coalesce((select paused from app.live_settings where organization_id = a.organization_id), false);
  return jsonb_build_object('ok', true, 'pausado', v_pausado, 'transmitir', case when v_pausado then '[]'::jsonb else coalesce((
    select jsonb_agg(jsonb_build_object('id', y.id, 'titulo', y.title, 'termina', y.ends_at, 'estado', y.estado, 'camaras', y.camaras) order by y.started_at)
      from app.live_youtube y
     where y.agente_id = a.id and y.stopped_at is null and now() < y.ends_at and y.estado in ('pidiendo', 'al_aire')), '[]'::jsonb) end);
end $$;

-- La laptop reporta: 'al_aire' con los directos creados, o 'error' con el
-- motivo (ya tapado del lado de la laptop; aquí se vuelve a limpiar).
create or replace function private.live_agente_reporta(p_token text, p_id uuid, p_estado text, p_canales jsonb, p_error text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare a app.live_agentes; y app.live_youtube; v_canales jsonb := '[]'::jsonb; v_item jsonb; v_video text; i integer := 0;
begin
  a := private.live_agente_de(p_token);
  if a.id is null then return jsonb_build_object('ok', false, 'motivo', 'codigo_invalido'); end if;
  select * into y from app.live_youtube where id = p_id and agente_id = a.id and organization_id = a.organization_id for update;
  if not found then return jsonb_build_object('ok', false, 'motivo', 'no_existe'); end if;
  if y.stopped_at is not null or now() >= y.ends_at then return jsonb_build_object('ok', false, 'motivo', 'terminada'); end if;
  if p_estado = 'al_aire' then
    if jsonb_typeof(p_canales) <> 'array' or jsonb_array_length(p_canales) = 0 or jsonb_array_length(p_canales) > 8 then
      return jsonb_build_object('ok', false, 'motivo', 'youtube_sin_canales');
    end if;
    for v_item in select value from jsonb_array_elements(p_canales) loop
      i := i + 1;
      v_video := private.live_youtube_video(v_item->>'video');
      if v_video is null then return jsonb_build_object('ok', false, 'motivo', 'youtube_invalido', 'canal', i); end if;
      v_canales := v_canales || jsonb_build_array(jsonb_build_object('nombre',
        coalesce(left(nullif(btrim(coalesce(v_item->>'nombre', '')), ''), 40), 'Cámara ' || i), 'video', v_video));
    end loop;
    update app.live_youtube set estado = 'al_aire', canales = v_canales, error = null where id = y.id;
    if y.estado <> 'al_aire' then
      perform private.live_audita(a.organization_id, 'youtube_al_aire', 'live_youtube', y.id, jsonb_build_object('canales', jsonb_array_length(v_canales), 'laptop', a.nombre));
    end if;
  elsif p_estado = 'error' then
    update app.live_youtube set estado = 'error', canales = '[]'::jsonb,
      error = coalesce(left(nullif(private.live_limpia(p_error), ''), 200), 'La laptop no pudo prender YouTube.') where id = y.id;
    perform private.live_audita(a.organization_id, 'youtube_fallo', 'live_youtube', y.id, jsonb_build_object('laptop', a.nombre));
  else
    raise exception 'Invalid state';
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- ============================================================= un botón ====

-- Admin: Transmitir › YouTube, automático. p_camaras = [1, 2, 3, 4] (las de
-- la laptop). La laptop hace lo demás.
create or replace function private.live_youtube_automatico(p_org uuid, p_titulo text, p_camaras jsonb, p_minutos integer)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare a app.live_agentes; v_sel jsonb := '[]'::jsonb; v_n jsonb; v_cam jsonb; y app.live_youtube;
begin
  if not private.live_admin(p_org) then raise exception 'Not authorized'; end if;
  if p_minutos is null or p_minutos < 15 or p_minutos > 360 then raise exception 'Duration must be 15 to 360 minutes'; end if;
  if coalesce((select paused from app.live_settings where organization_id = p_org), false) then
    return jsonb_build_object('ok', false, 'motivo', 'pausado');
  end if;
  select * into a from app.live_agentes
   where organization_id = p_org and revoked_at is null and last_seen_at > now() - interval '90 seconds'
   order by last_seen_at desc limit 1;
  if not found then return jsonb_build_object('ok', false, 'motivo', 'sin_laptop'); end if;
  if jsonb_typeof(p_camaras) <> 'array' or jsonb_array_length(p_camaras) = 0 then
    return jsonb_build_object('ok', false, 'motivo', 'youtube_sin_canales');
  end if;
  for v_n in select value from jsonb_array_elements(p_camaras) loop
    select value into v_cam from jsonb_array_elements(a.camaras) where value->>'n' = v_n #>> '{}';
    if v_cam is null then return jsonb_build_object('ok', false, 'motivo', 'camara_no_en_laptop'); end if;
    if not v_sel @> jsonb_build_array(v_cam) then v_sel := v_sel || jsonb_build_array(v_cam); end if;
    v_cam := null;
  end loop;
  if jsonb_array_length(v_sel) > 8 then raise exception 'Too many channels'; end if;
  -- Una laptop, una transmisión a la vez: si ya hay una, se regresa esa.
  select * into y from app.live_youtube where agente_id = a.id and stopped_at is null and now() < ends_at and estado in ('pidiendo', 'al_aire')
   order by started_at desc limit 1;
  if found then
    return jsonb_build_object('ok', true, 'ya_estaba', true, 'id', y.id, 'enlace', y.link_token, 'termina', y.ends_at, 'estado', y.estado);
  end if;
  insert into app.live_youtube(organization_id, title, link_token, canales, ends_at, created_by, estado, agente_id, camaras)
  values (p_org, left(nullif(btrim(coalesce(p_titulo, '')), ''), 80), encode(extensions.gen_random_bytes(16), 'hex'),
          '[]'::jsonb, now() + make_interval(mins => p_minutos), (select auth.uid()), 'pidiendo', a.id, v_sel)
  returning * into y;
  perform private.live_audita(p_org, 'youtube_iniciada', 'live_youtube', y.id,
    jsonb_build_object('titulo', y.title, 'canales', jsonb_array_length(v_sel), 'termina', y.ends_at, 'automatico', true, 'laptop', a.nombre));
  return jsonb_build_object('ok', true, 'id', y.id, 'enlace', y.link_token, 'termina', y.ends_at, 'estado', y.estado);
end $$;

-- Activas para el staff: ahora con estado, error y cámaras pedidas.
create or replace function private.live_youtube_activas(p_org uuid)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
  if not private.live_admin(p_org) then raise exception 'Not authorized'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', y.id, 'titulo', y.title, 'enlace', y.link_token, 'desde', y.started_at,
             'termina', y.ends_at, 'canales', y.canales, 'estado', y.estado, 'error', y.error, 'camaras', y.camaras,
             'automatico', y.agente_id is not null) order by y.started_at desc)
      from app.live_youtube y
     where y.organization_id = p_org and y.stopped_at is null and now() < y.ends_at), '[]'::jsonb);
end $$;

-- Público: 'preparando' mientras la laptop prende YouTube; 'fallo_transmision'
-- si no pudo. Los ids sólo salen al aire.
create or replace function private.live_youtube_publico(p_token text)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare y app.live_youtube; v_m text := 'ok';
begin
  if p_token is null or p_token !~ '^[0-9a-f]{32}$' then return jsonb_build_object('ok', false, 'motivo', 'no_existe'); end if;
  select * into y from app.live_youtube where link_token = p_token;
  if not found then return jsonb_build_object('ok', false, 'motivo', 'no_existe'); end if;
  if not private.module_enabled(y.organization_id, 'live') then return jsonb_build_object('ok', false, 'motivo', 'modulo_apagado'); end if;
  if y.stopped_at is not null or now() >= y.ends_at then v_m := 'terminada';
  elsif coalesce((select paused from app.live_settings where organization_id = y.organization_id), false) then v_m := 'pausado';
  elsif y.estado = 'pidiendo' then v_m := 'preparando';
  elsif y.estado = 'error' then v_m := 'fallo_transmision';
  end if;
  return jsonb_build_object('ok', v_m = 'ok', 'motivo', v_m, 'proveedor', 'youtube', 'titulo', y.title, 'termina', y.ends_at,
    'canales', case when v_m = 'ok' then y.canales else '[]'::jsonb end);
end $$;

-- ============================================================ envoltorios ====

create or replace function public.v2_live_agente_crear(organization_id uuid, nombre text default null)
returns jsonb language sql security definer set search_path to '' as $$ select private.live_agente_crear($1, $2) $$;
create or replace function public.v2_live_agente_revocar(organization_id uuid, agente_id uuid)
returns jsonb language sql security definer set search_path to '' as $$ select private.live_agente_revocar($1, $2) $$;
create or replace function public.v2_live_agentes(organization_id uuid)
returns jsonb language sql stable security definer set search_path to '' as $$ select private.live_agentes($1) $$;
create or replace function public.v2_live_youtube_automatico(organization_id uuid, camaras jsonb, titulo text default null, minutos integer default 120)
returns jsonb language sql security definer set search_path to '' as $$ select private.live_youtube_automatico($1, $3, $2, $4) $$;
-- La laptop: sin cuenta, con su código.
create or replace function public.v2_live_agente_latido(codigo text, camaras jsonb default '[]'::jsonb, version text default null)
returns jsonb language sql security definer set search_path to '' as $$ select private.live_agente_latido($1, $2, $3) $$;
create or replace function public.v2_live_agente_reporta(codigo text, youtube_id uuid, estado text, canales jsonb default null, error text default null)
returns jsonb language sql security definer set search_path to '' as $$ select private.live_agente_reporta($1, $2, $3, $4, $5) $$;

-- Cerrados a public y anon por escrito (barrera funcion-interna-cerrada-a-anon).
revoke all on function public.v2_live_agente_crear(uuid,text) from public, anon;
revoke all on function public.v2_live_agente_revocar(uuid,uuid) from public, anon;
revoke all on function public.v2_live_agentes(uuid) from public, anon;
revoke all on function public.v2_live_youtube_automatico(uuid,jsonb,text,integer) from public, anon;
revoke all on function public.v2_live_agente_latido(text,jsonb,text) from public, anon;
revoke all on function public.v2_live_agente_reporta(text,uuid,text,jsonb,text) from public, anon;
revoke all on function private.live_agente_de(text) from public, anon, authenticated;
revoke all on function private.live_agente_crear(uuid,text) from public, anon, authenticated;
revoke all on function private.live_agente_revocar(uuid,uuid) from public, anon, authenticated;
revoke all on function private.live_agentes(uuid) from public, anon, authenticated;
revoke all on function private.live_agente_latido(text,jsonb,text) from public, anon, authenticated;
revoke all on function private.live_agente_reporta(text,uuid,text,jsonb,text) from public, anon, authenticated;
revoke all on function private.live_youtube_automatico(uuid,text,jsonb,integer) from public, anon, authenticated;
revoke all on function private.live_youtube_activas(uuid) from public, anon, authenticated;
revoke all on function private.live_youtube_publico(text) from public, anon, authenticated;

grant execute on function public.v2_live_agente_crear(uuid,text) to authenticated;
grant execute on function public.v2_live_agente_revocar(uuid,uuid) to authenticated;
grant execute on function public.v2_live_agentes(uuid) to authenticated;
grant execute on function public.v2_live_youtube_automatico(uuid,jsonb,text,integer) to authenticated;
-- La laptop usa la clave pública (anon) + su código de 64 hex.
grant execute on function public.v2_live_agente_latido(text,jsonb,text) to anon, authenticated;
grant execute on function public.v2_live_agente_reporta(text,uuid,text,jsonb,text) to anon, authenticated;
;
