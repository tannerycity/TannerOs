-- h136 · Tanner LIVE · marcador en vivo (20/12/2026).
--
-- Presidencia: "un marcador como el de la Premier, bien fácil de cambiar:
-- marcador, tiempo, colores y patrocinadores". Cualquiera lo maneja desde el
-- celular: un administrador, o alguien de fuera con el ENLACE DE CONTROL.
-- Se ve encima del video en el enlace de Tanner LIVE (/ver/) y en OBS como
-- "Fuente de navegador" (/marcador/#<vista>).
--
-- Reglas:
--   * Dos enlaces por marcador, de 32 hex cada uno: CONTROL (cambia goles,
--     reloj, periodo, equipos) y VISTA (sólo lee). Vencen con el marcador
--     (máximo 12 horas) o al cerrarlo.
--   * Los patrocinadores sólo los elige un administrador (no el enlace de
--     control), y sus logos sólo pueden ser enlaces firmados del almacén del
--     club en Supabase: los de Patrocinios, o un PNG que se sube aquí mismo
--     (organizations/<club>/live/marcador/...).
--   * El reloj lo lleva el servidor: segundos acumulados + desde cuándo corre.
--     Cada pantalla lo calcula con la hora del servidor (no la del teléfono).
--   * Nadie lee la tabla directo: todo por funciones.

create table app.live_marcadores(
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  youtube_id uuid references app.live_youtube(id) on delete set null,
  control_token text not null unique check (control_token ~ '^[0-9a-f]{32}$'),
  vista_token text not null unique check (vista_token ~ '^[0-9a-f]{32}$'),
  titulo text check (titulo is null or length(titulo) <= 60),
  local_nombre text not null check (length(local_nombre) between 1 and 24),
  local_corto text not null check (local_corto ~ '^[A-Z0-9]{2,4}$'),
  local_color text not null check (local_color ~ '^#[0-9a-f]{6}$'),
  visita_nombre text not null check (length(visita_nombre) between 1 and 24),
  visita_corto text not null check (visita_corto ~ '^[A-Z0-9]{2,4}$'),
  visita_color text not null check (visita_color ~ '^#[0-9a-f]{6}$'),
  goles_local integer not null default 0 check (goles_local between 0 and 99),
  goles_visita integer not null default 0 check (goles_visita between 0 and 99),
  periodo text not null default 'pre' check (periodo in ('pre', '1t', 'mt', '2t', 'te', 'pen', 'fin')),
  reloj_base integer not null default 0 check (reloj_base between 0 and 35999),
  reloj_desde timestamptz,
  visible boolean not null default true,
  -- [{"nombre": "Marca", "logo": "https://…/storage/v1/object/sign/…" | null}, …]
  patrocinios jsonb not null default '[]'::jsonb check (jsonb_typeof(patrocinios) = 'array' and jsonb_array_length(patrocinios) <= 12),
  version integer not null default 0,
  created_at timestamptz not null default now(),
  created_by uuid,
  updated_at timestamptz not null default now(),
  ends_at timestamptz not null,
  cerrado_at timestamptz,
  check (ends_at > created_at and ends_at <= created_at + interval '12 hours')
);
create index live_marcadores_activos on app.live_marcadores(organization_id) where cerrado_at is null;
create index live_marcadores_youtube on app.live_marcadores(youtube_id) where cerrado_at is null;

alter table app.live_marcadores enable row level security;
revoke all on table app.live_marcadores from public, anon, authenticated;
create trigger zz_club_read_only before insert or update or delete on app.live_marcadores
  for each row execute function private.guard_club_read_only();

-- ============================================================== almacén ====
-- Logos que se suben desde el marcador (PNG): organizations/<club>/live/...
-- Misma regla que el resto del almacén privado: leer con acceso a Tanner LIVE,
-- subir/borrar con escritura en Tanner LIVE. Se agrega 'live' a la lista.
create or replace function private.storage_module_code(p_name text)
returns text
language sql
immutable
set search_path = pg_catalog
as $$
  select case (string_to_array(p_name,'/'))[3]
    when 'players' then 'players'
    when 'guardians' then 'players'
    when 'billing' then 'billing'
    when 'accounting' then 'accounting'
    when 'academies' then 'academies'
    when 'attendance' then 'attendance'
    when 'programs' then 'programs'
    when 'commerce' then 'commerce'
    when 'prospects' then 'prospects'
    when 'scouting' then 'scouting'
    when 'sponsors' then 'sponsors'
    when 'equipment' then 'equipment'
    when 'admin' then 'admin'
    when 'live' then 'live'
    else null end
$$;
revoke all on function private.storage_module_code(text) from public;
grant execute on function private.storage_module_code(text) to authenticated, service_role;

-- ============================================================== ayudantes ====

-- Lo que ve cualquier pantalla (sin enlaces ni ids internos).
create or replace function private.live_marcador_estado(m app.live_marcadores)
returns jsonb language sql stable security definer set search_path to '' as $$
  select jsonb_build_object('ok', true, 'titulo', m.titulo, 'visible', m.visible, 'periodo', m.periodo, 'version', m.version,
    'local', jsonb_build_object('nombre', m.local_nombre, 'corto', m.local_corto, 'color', m.local_color, 'goles', m.goles_local),
    'visita', jsonb_build_object('nombre', m.visita_nombre, 'corto', m.visita_corto, 'color', m.visita_color, 'goles', m.goles_visita),
    'reloj', jsonb_build_object('base', m.reloj_base, 'desde', m.reloj_desde, 'corriendo', m.reloj_desde is not null),
    'patrocinios', m.patrocinios, 'ahora', now(), 'termina', m.ends_at)
$$;

-- Equipo a partir de lo que manda la pantalla. null si no sirve.
create or replace function private.live_marcador_equipo(d jsonb, p_omision text)
returns jsonb language plpgsql immutable set search_path to '' as $$
declare v_nombre text := left(nullif(btrim(coalesce(d->>'nombre', '')), ''), 24);
        v_corto text := upper(regexp_replace(coalesce(d->>'corto', ''), '[^A-Za-z0-9]', '', 'g'));
        v_color text := lower(coalesce(d->>'color', ''));
begin
  v_nombre := coalesce(v_nombre, p_omision);
  if v_corto = '' then v_corto := upper(left(regexp_replace(v_nombre, '[^A-Za-z0-9]', '', 'g'), 3)); end if;
  v_corto := left(v_corto, 4);
  if length(v_corto) < 2 then v_corto := rpad(v_corto, 2, 'X'); end if;
  if v_color !~ '^#[0-9a-f]{6}$' then return null; end if;
  return jsonb_build_object('nombre', v_nombre, 'corto', v_corto, 'color', v_color);
end $$;

-- ================================================================ admin ====

create or replace function private.live_marcador_crear(p_org uuid, d jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_local jsonb; v_visita jsonb; v_yt uuid; v_horas integer; m app.live_marcadores;
begin
  if not private.live_admin(p_org) then raise exception 'Not authorized'; end if;
  v_local := private.live_marcador_equipo(d->'local', 'Local');
  v_visita := private.live_marcador_equipo(d->'visita', 'Visita');
  if v_local is null or v_visita is null then return jsonb_build_object('ok', false, 'motivo', 'marcador_color'); end if;
  if d ? 'youtube_id' and nullif(d->>'youtube_id', '') is not null then
    select id into v_yt from app.live_youtube where id = (d->>'youtube_id')::uuid and organization_id = p_org and stopped_at is null;
    if v_yt is null then raise exception 'Broadcast not found'; end if;
  end if;
  v_horas := coalesce(nullif(d->>'horas', '')::int, 4);
  if v_horas < 1 or v_horas > 12 then raise exception 'Duration must be 1 to 12 hours'; end if;
  insert into app.live_marcadores(organization_id, youtube_id, control_token, vista_token, titulo,
    local_nombre, local_corto, local_color, visita_nombre, visita_corto, visita_color, ends_at, created_by)
  values (p_org, v_yt, encode(extensions.gen_random_bytes(16), 'hex'), encode(extensions.gen_random_bytes(16), 'hex'),
    left(nullif(btrim(coalesce(d->>'titulo', '')), ''), 60),
    v_local->>'nombre', v_local->>'corto', v_local->>'color', v_visita->>'nombre', v_visita->>'corto', v_visita->>'color',
    now() + make_interval(hours => v_horas), (select auth.uid()))
  returning * into m;
  perform private.live_audita(p_org, 'marcador_creado', 'live_marcador', m.id,
    jsonb_build_object('local', m.local_nombre, 'visita', m.visita_nombre, 'youtube', v_yt is not null));
  return jsonb_build_object('ok', true, 'id', m.id, 'control', m.control_token, 'vista', m.vista_token, 'termina', m.ends_at,
    'estado', private.live_marcador_estado(m));
end $$;

-- Patrocinadores: sólo admin, y sólo logos firmados del almacén del club.
create or replace function private.live_marcador_patrocinios(p_org uuid, p_id uuid, p_lista jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v jsonb := '[]'::jsonb; v_item jsonb; v_logo text; m app.live_marcadores;
begin
  if not private.live_admin(p_org) then raise exception 'Not authorized'; end if;
  if jsonb_typeof(p_lista) <> 'array' or jsonb_array_length(p_lista) > 12 then raise exception 'Invalid sponsors'; end if;
  for v_item in select value from jsonb_array_elements(p_lista) loop
    v_logo := nullif(btrim(coalesce(v_item->>'logo', '')), '');
    if v_logo is not null and v_logo !~ '^https://[a-z0-9]+\.supabase\.co/storage/v1/object/sign/[A-Za-z0-9_./%-]+\?token=[A-Za-z0-9_.-]+$' then
      return jsonb_build_object('ok', false, 'motivo', 'logo_invalido');
    end if;
    if nullif(btrim(coalesce(v_item->>'nombre', '')), '') is null then continue; end if;
    v := v || jsonb_build_array(jsonb_build_object('nombre', left(btrim(v_item->>'nombre'), 40), 'logo', v_logo));
  end loop;
  update app.live_marcadores set patrocinios = v, version = version + 1, updated_at = now()
   where id = p_id and organization_id = p_org and cerrado_at is null and now() < ends_at returning * into m;
  if not found then raise exception 'Scoreboard not found'; end if;
  return private.live_marcador_estado(m);
end $$;

create or replace function private.live_marcadores(p_org uuid)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
  if not private.live_admin(p_org) then raise exception 'Not authorized'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', m.id, 'titulo', m.titulo, 'youtube_id', m.youtube_id, 'control', m.control_token,
             'vista', m.vista_token, 'termina', m.ends_at, 'estado', private.live_marcador_estado(m)) order by m.created_at desc)
      from app.live_marcadores m where m.organization_id = p_org and m.cerrado_at is null and now() < m.ends_at), '[]'::jsonb);
end $$;

create or replace function private.live_marcador_cerrar(p_org uuid, p_id uuid)
returns jsonb language plpgsql security definer set search_path to '' as $$
begin
  if not private.live_admin(p_org) then raise exception 'Not authorized'; end if;
  update app.live_marcadores set cerrado_at = now(), version = version + 1, updated_at = now()
   where id = p_id and organization_id = p_org and cerrado_at is null;
  if not found then raise exception 'Scoreboard not found'; end if;
  perform private.live_audita(p_org, 'marcador_cerrado', 'live_marcador', p_id, '{}'::jsonb);
  return jsonb_build_object('ok', true);
end $$;

-- ======================================================= enlace de control ====

-- Quien tiene el enlace de control (admin o alguien de fuera, sin cuenta).
-- p_accion: ver | gol | reloj | periodo | equipos | visible | titulo.
create or replace function private.live_marcador_control(p_control text, p_accion text, p_valor jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare m app.live_marcadores; v_delta integer; v_cmd text; v_seg integer; v_l jsonb; v_v jsonb; v_corre integer;
begin
  if p_control is null or p_control !~ '^[0-9a-f]{32}$' then return jsonb_build_object('ok', false, 'motivo', 'no_existe'); end if;
  select * into m from app.live_marcadores where control_token = p_control for update;
  if not found then return jsonb_build_object('ok', false, 'motivo', 'no_existe'); end if;
  if not private.module_enabled(m.organization_id, 'live') then return jsonb_build_object('ok', false, 'motivo', 'modulo_apagado'); end if;
  if m.cerrado_at is not null or now() >= m.ends_at then return jsonb_build_object('ok', false, 'motivo', 'terminada'); end if;
  p_valor := coalesce(p_valor, '{}'::jsonb);
  -- Segundos corridos hasta ahora (para pausar o ajustar sin perder tiempo).
  v_corre := m.reloj_base + coalesce(floor(extract(epoch from now() - m.reloj_desde))::int, 0);

  -- El control también recibe el enlace de vista: con él avisa los cambios
  -- al instante (canal de tiempo real) y da la dirección para OBS.
  if p_accion = 'ver' then
    return private.live_marcador_estado(m) || jsonb_build_object('vista', m.vista_token);
  elsif p_accion = 'gol' then
    v_delta := case when (p_valor->>'delta') = '-1' then -1 else 1 end;
    if p_valor->>'lado' = 'local' then m.goles_local := greatest(0, least(99, m.goles_local + v_delta));
    elsif p_valor->>'lado' = 'visita' then m.goles_visita := greatest(0, least(99, m.goles_visita + v_delta));
    else raise exception 'Invalid side'; end if;
  elsif p_accion = 'reloj' then
    v_cmd := p_valor->>'cmd';
    if v_cmd = 'iniciar' then
      if m.reloj_desde is null then m.reloj_desde := now(); end if;
    elsif v_cmd = 'pausar' then
      m.reloj_base := least(35999, v_corre); m.reloj_desde := null;
    elsif v_cmd = 'poner' then
      -- Pone el reloj en N segundos (ej. 45:00 al empezar el 2.º tiempo); sigue corriendo si corría.
      v_seg := (p_valor->>'segundos')::int;
      if v_seg is null or v_seg < 0 or v_seg > 35999 then raise exception 'Invalid seconds'; end if;
      m.reloj_base := v_seg; m.reloj_desde := case when m.reloj_desde is null then null else now() end;
    elsif v_cmd = 'sumar' then
      v_seg := (p_valor->>'segundos')::int;
      if v_seg is null or abs(v_seg) > 3600 then raise exception 'Invalid seconds'; end if;
      m.reloj_base := greatest(0, least(35999, v_corre + v_seg)); m.reloj_desde := case when m.reloj_desde is null then null else now() end;
    else raise exception 'Invalid clock command'; end if;
  elsif p_accion = 'periodo' then
    if coalesce(p_valor->>'periodo', '') not in ('pre', '1t', 'mt', '2t', 'te', 'pen', 'fin') then raise exception 'Invalid period'; end if;
    m.periodo := p_valor->>'periodo';
    -- Medio tiempo y final paran el reloj solos.
    if m.periodo in ('mt', 'fin', 'pen') and m.reloj_desde is not null then m.reloj_base := least(35999, v_corre); m.reloj_desde := null; end if;
  elsif p_accion = 'equipos' then
    -- Lo que no se manda se queda; la abreviatura, sólo si el nombre no cambia.
    v_l := private.live_marcador_equipo(jsonb_build_object('color', m.local_color)
      || case when coalesce(p_valor->'local'->>'nombre', m.local_nombre) = m.local_nombre then jsonb_build_object('corto', m.local_corto) else '{}'::jsonb end
      || coalesce(p_valor->'local', '{}'::jsonb), m.local_nombre);
    v_v := private.live_marcador_equipo(jsonb_build_object('color', m.visita_color)
      || case when coalesce(p_valor->'visita'->>'nombre', m.visita_nombre) = m.visita_nombre then jsonb_build_object('corto', m.visita_corto) else '{}'::jsonb end
      || coalesce(p_valor->'visita', '{}'::jsonb), m.visita_nombre);
    if v_l is null or v_v is null then return jsonb_build_object('ok', false, 'motivo', 'marcador_color'); end if;
    m.local_nombre := v_l->>'nombre'; m.local_corto := v_l->>'corto'; m.local_color := v_l->>'color';
    m.visita_nombre := v_v->>'nombre'; m.visita_corto := v_v->>'corto'; m.visita_color := v_v->>'color';
  elsif p_accion = 'visible' then
    m.visible := coalesce((p_valor->>'visible')::boolean, not m.visible);
  elsif p_accion = 'titulo' then
    m.titulo := left(nullif(btrim(coalesce(p_valor->>'titulo', '')), ''), 60);
  else
    raise exception 'Invalid action';
  end if;
  update app.live_marcadores set goles_local = m.goles_local, goles_visita = m.goles_visita, periodo = m.periodo,
    reloj_base = m.reloj_base, reloj_desde = m.reloj_desde, visible = m.visible, titulo = m.titulo,
    local_nombre = m.local_nombre, local_corto = m.local_corto, local_color = m.local_color,
    visita_nombre = m.visita_nombre, visita_corto = m.visita_corto, visita_color = m.visita_color,
    version = version + 1, updated_at = now()
   where id = m.id returning * into m;
  return private.live_marcador_estado(m) || jsonb_build_object('vista', m.vista_token);
end $$;

-- ========================================================= enlace de vista ====

create or replace function private.live_marcador_ver(p_vista text)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare m app.live_marcadores;
begin
  if p_vista is null or p_vista !~ '^[0-9a-f]{32}$' then return jsonb_build_object('ok', false, 'motivo', 'no_existe'); end if;
  select * into m from app.live_marcadores where vista_token = p_vista;
  if not found then return jsonb_build_object('ok', false, 'motivo', 'no_existe'); end if;
  if not private.module_enabled(m.organization_id, 'live') then return jsonb_build_object('ok', false, 'motivo', 'modulo_apagado'); end if;
  if m.cerrado_at is not null or now() >= m.ends_at then return jsonb_build_object('ok', false, 'motivo', 'terminada'); end if;
  return private.live_marcador_estado(m);
end $$;

-- El enlace de YouTube de Tanner LIVE también dice qué marcador va encima.
create or replace function private.live_youtube_publico(p_token text)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare y app.live_youtube; v_m text := 'ok'; v_marcador text;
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
  if v_m = 'ok' then
    select m.vista_token into v_marcador from app.live_marcadores m
     where m.youtube_id = y.id and m.cerrado_at is null and now() < m.ends_at order by m.created_at desc limit 1;
  end if;
  return jsonb_build_object('ok', v_m = 'ok', 'motivo', v_m, 'proveedor', 'youtube', 'titulo', y.title, 'termina', y.ends_at,
    'canales', case when v_m = 'ok' then y.canales else '[]'::jsonb end, 'marcador', v_marcador);
end $$;

-- ============================================================ envoltorios ====

create or replace function public.v2_live_marcador_crear(organization_id uuid, datos jsonb)
returns jsonb language sql security definer set search_path to '' as $$ select private.live_marcador_crear($1, $2) $$;
create or replace function public.v2_live_marcador_patrocinios(organization_id uuid, marcador_id uuid, patrocinios jsonb)
returns jsonb language sql security definer set search_path to '' as $$ select private.live_marcador_patrocinios($1, $2, $3) $$;
create or replace function public.v2_live_marcadores(organization_id uuid)
returns jsonb language sql stable security definer set search_path to '' as $$ select private.live_marcadores($1) $$;
create or replace function public.v2_live_marcador_cerrar(organization_id uuid, marcador_id uuid)
returns jsonb language sql security definer set search_path to '' as $$ select private.live_marcador_cerrar($1, $2) $$;
-- Enlaces (sin cuenta).
create or replace function public.v2_live_marcador_control(control text, accion text, valor jsonb default '{}'::jsonb)
returns jsonb language sql security definer set search_path to '' as $$ select private.live_marcador_control($1, $2, $3) $$;
create or replace function public.v2_live_marcador_ver(vista text)
returns jsonb language sql stable security definer set search_path to '' as $$ select private.live_marcador_ver($1) $$;

-- Cerrados a public y anon por escrito (barrera funcion-interna-cerrada-a-anon).
revoke all on function public.v2_live_marcador_crear(uuid,jsonb) from public, anon;
revoke all on function public.v2_live_marcador_patrocinios(uuid,uuid,jsonb) from public, anon;
revoke all on function public.v2_live_marcadores(uuid) from public, anon;
revoke all on function public.v2_live_marcador_cerrar(uuid,uuid) from public, anon;
revoke all on function public.v2_live_marcador_control(text,text,jsonb) from public, anon;
revoke all on function public.v2_live_marcador_ver(text) from public, anon;
revoke all on function private.live_marcador_estado(app.live_marcadores) from public, anon, authenticated;
revoke all on function private.live_marcador_equipo(jsonb,text) from public, anon, authenticated;
revoke all on function private.live_marcador_crear(uuid,jsonb) from public, anon, authenticated;
revoke all on function private.live_marcador_patrocinios(uuid,uuid,jsonb) from public, anon, authenticated;
revoke all on function private.live_marcadores(uuid) from public, anon, authenticated;
revoke all on function private.live_marcador_cerrar(uuid,uuid) from public, anon, authenticated;
revoke all on function private.live_marcador_control(text,text,jsonb) from public, anon, authenticated;
revoke all on function private.live_marcador_ver(text) from public, anon, authenticated;
revoke all on function private.live_youtube_publico(text) from public, anon, authenticated;

grant execute on function public.v2_live_marcador_crear(uuid,jsonb) to authenticated;
grant execute on function public.v2_live_marcador_patrocinios(uuid,uuid,jsonb) to authenticated;
grant execute on function public.v2_live_marcadores(uuid) to authenticated;
grant execute on function public.v2_live_marcador_cerrar(uuid,uuid) to authenticated;
grant execute on function public.v2_live_marcador_control(text,text,jsonb) to anon, authenticated;
grant execute on function public.v2_live_marcador_ver(text) to anon, authenticated;
;
