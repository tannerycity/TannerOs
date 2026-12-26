-- h111 · Tanner LIVE por YouTube (02/12/2026).
--
-- Presidencia: "transmitir las 4 cámaras por YouTube para no comprar
-- servidor, que la gente entre por Tanner LIVE y elija cámara 1, 2, 3 o 4".
-- Una laptop del parque manda cada cámara del DVR a un directo NO LISTADO de
-- YouTube (gateway/youtube/). Aquí sólo se guarda qué directo es cada cámara
-- y se da un enlace de Tanner LIVE que vence: el video lo reparte YouTube.
--
-- Reglas:
--   * Sólo se ve cuando un administrador de Tanner LIVE lo activa, y se apaga
--     sola (máximo 6 horas) o cuando la detienen. "Pausar todo" también la
--     oculta. Aplica igual a entrenamientos, partidos y rentas.
--   * Del directo sólo se guarda el id de 11 caracteres de YouTube: nunca la
--     clave de transmisión (esa vive sólo en la laptop del parque).
--   * Nadie lee la tabla directo: todo por funciones.

create table app.live_youtube(
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  title text check (title is null or length(title) <= 80),
  link_token text not null unique check (link_token ~ '^[0-9a-f]{32}$'),
  -- [{"nombre": "Cámara 1", "video": "dQw4w9WgXcQ"}, …] (1 a 8)
  canales jsonb not null check (jsonb_typeof(canales) = 'array' and jsonb_array_length(canales) between 1 and 8),
  started_at timestamptz not null default now(),
  ends_at timestamptz not null,
  stopped_at timestamptz,
  stop_reason text check (stop_reason is null or length(stop_reason) <= 120),
  created_by uuid,
  stopped_by uuid,
  check (ends_at > started_at and ends_at <= started_at + interval '6 hours')
);
create index live_youtube_activas on app.live_youtube(organization_id) where stopped_at is null;

alter table app.live_youtube enable row level security;
revoke all on table app.live_youtube from public, anon, authenticated;
create trigger zz_club_read_only before insert or update or delete on app.live_youtube
  for each row execute function private.guard_club_read_only();

-- El id del directo a partir de lo que pegue la persona: el enlace de YouTube
-- (watch?v=, youtu.be/, /live/, /embed/, /shorts/) o el id solo. null si no es
-- de YouTube.
create or replace function private.live_youtube_video(p text)
returns text language plpgsql immutable set search_path to '' as $$
declare v text := btrim(coalesce(p, ''));
begin
  if v ~ '^[A-Za-z0-9_-]{11}$' then return v; end if;
  if v !~* '^(https?://)?([a-z0-9-]+\.)?(youtube\.com|youtube-nocookie\.com|youtu\.be)/' then return null; end if;
  return substring(v from '(?:[?&]v=|youtu\.be/|/live/|/embed/|/shorts/|/video/)([A-Za-z0-9_-]{11})(?:[^A-Za-z0-9_-]|$)');
end $$;

create or replace function private.live_youtube_transmitir(p_org uuid, p_titulo text, p_canales jsonb, p_minutos integer)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_canales jsonb := '[]'::jsonb; v_item jsonb; v_video text; v_nombre text; i integer := 0;
  y app.live_youtube;
begin
  if not private.live_admin(p_org) then raise exception 'Not authorized'; end if;
  if p_minutos is null or p_minutos < 15 or p_minutos > 360 then raise exception 'Duration must be 15 to 360 minutes'; end if;
  if p_canales is null or jsonb_typeof(p_canales) <> 'array' or jsonb_array_length(p_canales) = 0 then
    return jsonb_build_object('ok', false, 'motivo', 'youtube_sin_canales');
  end if;
  if jsonb_array_length(p_canales) > 8 then raise exception 'Too many channels'; end if;
  if coalesce((select paused from app.live_settings where organization_id = p_org), false) then
    return jsonb_build_object('ok', false, 'motivo', 'pausado');
  end if;
  for v_item in select value from jsonb_array_elements(p_canales) loop
    i := i + 1;
    v_video := private.live_youtube_video(v_item->>'video');
    if v_video is null then return jsonb_build_object('ok', false, 'motivo', 'youtube_invalido', 'canal', i); end if;
    v_nombre := left(nullif(btrim(coalesce(v_item->>'nombre', '')), ''), 40);
    v_canales := v_canales || jsonb_build_array(jsonb_build_object('nombre', coalesce(v_nombre, 'Cámara ' || i), 'video', v_video));
  end loop;
  insert into app.live_youtube(organization_id, title, link_token, canales, ends_at, created_by)
  values (p_org, left(nullif(btrim(coalesce(p_titulo, '')), ''), 80), encode(extensions.gen_random_bytes(16), 'hex'),
          v_canales, now() + make_interval(mins => p_minutos), (select auth.uid()))
  returning * into y;
  perform private.live_audita(p_org, 'youtube_iniciada', 'live_youtube', y.id,
    jsonb_build_object('titulo', y.title, 'canales', jsonb_array_length(v_canales), 'termina', y.ends_at));
  return jsonb_build_object('ok', true, 'id', y.id, 'enlace', y.link_token, 'termina', y.ends_at, 'canales', v_canales);
end $$;

create or replace function private.live_youtube_detener(p_org uuid, p_id uuid)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare y app.live_youtube;
begin
  if not private.live_admin(p_org) then raise exception 'Not authorized'; end if;
  update app.live_youtube set stopped_at = now(), stopped_by = (select auth.uid()), stop_reason = 'detenida'
   where id = p_id and organization_id = p_org and stopped_at is null returning * into y;
  if not found then raise exception 'Broadcast not found'; end if;
  perform private.live_audita(p_org, 'youtube_detenida', 'live_youtube', y.id, '{}'::jsonb);
  return jsonb_build_object('ok', true);
end $$;

create or replace function private.live_youtube_nuevo_enlace(p_org uuid, p_id uuid)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_token text := encode(extensions.gen_random_bytes(16), 'hex');
begin
  if not private.live_admin(p_org) then raise exception 'Not authorized'; end if;
  update app.live_youtube set link_token = v_token
   where id = p_id and organization_id = p_org and stopped_at is null and now() < ends_at;
  if not found then raise exception 'Broadcast not found'; end if;
  perform private.live_audita(p_org, 'youtube_enlace_cambiado', 'live_youtube', p_id, '{}'::jsonb);
  return jsonb_build_object('ok', true, 'enlace', v_token);
end $$;

-- Las que están al aire, para la pantalla del staff.
create or replace function private.live_youtube_activas(p_org uuid)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
  if not private.live_admin(p_org) then raise exception 'Not authorized'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', y.id, 'titulo', y.title, 'enlace', y.link_token, 'desde', y.started_at,
             'termina', y.ends_at, 'canales', y.canales) order by y.started_at desc)
      from app.live_youtube y
     where y.organization_id = p_org and y.stopped_at is null and now() < y.ends_at), '[]'::jsonb);
end $$;

-- Quien abre el enlace (sin cuenta). Los ids de YouTube sólo salen si se
-- puede ver AHORA.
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
  end if;
  return jsonb_build_object('ok', v_m = 'ok', 'motivo', v_m, 'proveedor', 'youtube', 'titulo', y.title, 'termina', y.ends_at,
    'canales', case when v_m = 'ok' then y.canales else '[]'::jsonb end);
end $$;

-- ============================================================ envoltorios ====

create or replace function public.v2_live_youtube_transmitir(organization_id uuid, canales jsonb, titulo text default null, minutos integer default 120)
returns jsonb language sql security definer set search_path to '' as $$ select private.live_youtube_transmitir($1, $3, $2, $4) $$;
create or replace function public.v2_live_youtube_detener(organization_id uuid, youtube_id uuid)
returns jsonb language sql security definer set search_path to '' as $$ select private.live_youtube_detener($1, $2) $$;
create or replace function public.v2_live_youtube_nuevo_enlace(organization_id uuid, youtube_id uuid)
returns jsonb language sql security definer set search_path to '' as $$ select private.live_youtube_nuevo_enlace($1, $2) $$;
create or replace function public.v2_live_youtube_activas(organization_id uuid)
returns jsonb language sql stable security definer set search_path to '' as $$ select private.live_youtube_activas($1) $$;
create or replace function public.v2_live_youtube_publico(enlace text)
returns jsonb language sql stable security definer set search_path to '' as $$ select private.live_youtube_publico($1) $$;

-- Cerrados a public y anon por escrito (barrera funcion-interna-cerrada-a-anon).
revoke all on function public.v2_live_youtube_transmitir(uuid,jsonb,text,integer) from public, anon;
revoke all on function public.v2_live_youtube_detener(uuid,uuid) from public, anon;
revoke all on function public.v2_live_youtube_nuevo_enlace(uuid,uuid) from public, anon;
revoke all on function public.v2_live_youtube_activas(uuid) from public, anon;
revoke all on function public.v2_live_youtube_publico(text) from public, anon;
revoke all on function private.live_youtube_video(text) from public, anon, authenticated;
revoke all on function private.live_youtube_transmitir(uuid,text,jsonb,integer) from public, anon, authenticated;
revoke all on function private.live_youtube_detener(uuid,uuid) from public, anon, authenticated;
revoke all on function private.live_youtube_nuevo_enlace(uuid,uuid) from public, anon, authenticated;
revoke all on function private.live_youtube_activas(uuid) from public, anon, authenticated;
revoke all on function private.live_youtube_publico(text) from public, anon, authenticated;

grant execute on function public.v2_live_youtube_transmitir(uuid,jsonb,text,integer) to authenticated;
grant execute on function public.v2_live_youtube_detener(uuid,uuid) to authenticated;
grant execute on function public.v2_live_youtube_nuevo_enlace(uuid,uuid) to authenticated;
grant execute on function public.v2_live_youtube_activas(uuid) to authenticated;
-- El enlace: anon y authenticated (quien lo abre puede tener o no cuenta).
grant execute on function public.v2_live_youtube_publico(text) to anon, authenticated;
;
