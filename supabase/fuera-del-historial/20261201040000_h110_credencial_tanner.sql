-- h110 · Credencial Tanner con QR verificable (01/12/2026)
--
-- Presidencia: "credenciales digitales de todos los jugadores... con todos sus
-- datos para descargar en PDF y enseñar con código QR". Decisiones:
--   · La foto sale en la verificación pública SÓLO con permiso de imagen.
--   · La credencial vale mientras el Tanner esté activo (no por temporada).
--
-- Diseño:
-- - Cada Tanner tiene un código aleatorio (128 bits) que va en el QR. No es el
--   id ni el folio: no se adivina y se puede cancelar. Si se pierde la
--   credencial, se genera otro y el viejo deja de servir.
-- - La tabla no se lee directo (RLS sin políticas): sólo por estas funciones.
-- - Lo público dice si el Tanner está activo, su nombre, categoría y dorsal, y
--   la foto sólo con permiso de imagen. Nunca datos médicos, teléfonos, pagos
--   ni adeudos. Si está de baja: "Credencial no vigente", sin nombre ni motivo.
-- - La verificación la hace la función de borde `credencial` (con la llave de
--   servicio) para poder firmar la foto por unos minutos; por eso
--   query_credencial_publica sólo la puede llamar service_role.

create table if not exists app.player_credentials (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  player_id uuid not null references app.players(id) on delete cascade,
  token text not null unique,
  created_at timestamptz not null default now(),
  created_by uuid,
  revoked_at timestamptz
);
create unique index if not exists player_credentials_una_vigente on app.player_credentials(player_id) where revoked_at is null;
alter table app.player_credentials enable row level security;
revoke all on app.player_credentials from public, anon, authenticated;

create or replace function private.credencial_nuevo_token()
 returns text language sql volatile set search_path to 'pg_catalog', 'extensions'
as $function$ select rtrim(translate(encode(extensions.gen_random_bytes(16), 'base64'), '+/', '-_'), '=') $function$;

-- Los códigos de varios Tanners de una vez (para el PDF de una categoría). Si
-- un Tanner no tiene, se le crea. Quien ve Jugadores puede generarlos.
create or replace function private.query_credenciales(p_organization_id uuid, p_players uuid[])
 returns jsonb language plpgsql security definer set search_path to 'pg_catalog', 'app', 'private'
as $function$
declare v_uid uuid := auth.uid(); v_out jsonb;
begin
  if not private.has_module_access(p_organization_id, 'players', false) then raise exception 'Not authorized'; end if;
  if coalesce(array_length(p_players, 1), 0) > 400 then raise exception 'Demasiados Tanners a la vez'; end if;
  insert into app.player_credentials(organization_id, player_id, token, created_by)
  select p_organization_id, p.id, private.credencial_nuevo_token(), v_uid
    from app.players p
   where p.organization_id = p_organization_id and p.id = any(p_players)
     and not exists (select 1 from app.player_credentials c where c.player_id = p.id and c.revoked_at is null)
  on conflict do nothing;
  select coalesce(jsonb_object_agg(c.player_id::text, c.token), '{}'::jsonb) into v_out
    from app.player_credentials c
   where c.organization_id = p_organization_id and c.player_id = any(p_players) and c.revoked_at is null;
  return v_out;
end $function$;

-- Credencial perdida: cancela la vieja y da una nueva. Sólo quien edita Jugadores.
create or replace function private.command_credencial_reponer(p_organization_id uuid, p_player uuid)
 returns jsonb language plpgsql security definer set search_path to 'pg_catalog', 'app', 'private'
as $function$
declare v_token text;
begin
  if not private.has_module_access(p_organization_id, 'players', true) then raise exception 'Not authorized'; end if;
  if not exists (select 1 from app.players where id = p_player and organization_id = p_organization_id) then raise exception 'Tanner no encontrado'; end if;
  update app.player_credentials set revoked_at = now() where player_id = p_player and revoked_at is null;
  v_token := private.credencial_nuevo_token();
  insert into app.player_credentials(organization_id, player_id, token, created_by) values (p_organization_id, p_player, v_token, auth.uid());
  return jsonb_build_object('token', v_token);
end $function$;

-- Lo que enseña la verificación pública. Sólo para la función de borde.
create or replace function private.query_credencial_publica(p_token text)
 returns jsonb language plpgsql stable security definer set search_path to 'pg_catalog', 'app', 'public', 'private'
as $function$
declare c app.player_credentials; p app.players; o public.organizations;
begin
  if coalesce(p_token, '') !~ '^[A-Za-z0-9_-]{16,64}$' then return jsonb_build_object('estado', 'no_valida'); end if;
  select * into c from app.player_credentials where token = p_token;
  if not found then return jsonb_build_object('estado', 'no_valida'); end if;
  select * into o from public.organizations where id = c.organization_id;
  if c.revoked_at is not null then
    return jsonb_build_object('estado', 'reemplazada', 'club', o.name, 'marca', private.normalized_branding(o.id));
  end if;
  select * into p from app.players where id = c.player_id;
  if not found or p.status <> 'active' then
    return jsonb_build_object('estado', 'no_vigente', 'club', o.name, 'marca', private.normalized_branding(o.id));
  end if;
  return jsonb_build_object(
    'estado', 'activo', 'club', o.name, 'marca', private.normalized_branding(o.id),
    'nombre', btrim(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')),
    'categoria', p.category, 'dorsal', nullif(btrim(coalesce(p.jersey_number, '')), ''),
    'folio', p.code,
    -- La foto sólo con permiso de imagen (decisión de Presidencia, 01/12/2026).
    'foto', case when p.image_consent is true then jsonb_build_object('bucket', p.photo_bucket, 'ruta', coalesce(p.photo_thumb_path, p.photo_path)) end
  );
end $function$;

create or replace function public.v2_credenciales(organization_id uuid, players uuid[])
 returns jsonb language sql security definer set search_path to 'pg_catalog', 'private'
as $function$ select private.query_credenciales(organization_id, players) $function$;
create or replace function public.v2_credencial_reponer(organization_id uuid, player_id uuid)
 returns jsonb language sql security definer set search_path to 'pg_catalog', 'private'
as $function$ select private.command_credencial_reponer(organization_id, player_id) $function$;
create or replace function public.v2_credencial_publica(token text)
 returns jsonb language sql stable security definer set search_path to 'pg_catalog', 'private'
as $function$ select private.query_credencial_publica(token) $function$;

revoke all on function private.credencial_nuevo_token() from public, anon, authenticated;
revoke all on function private.query_credenciales(uuid, uuid[]) from public, anon, authenticated;
revoke all on function private.command_credencial_reponer(uuid, uuid) from public, anon, authenticated;
revoke all on function private.query_credencial_publica(text) from public, anon, authenticated;
revoke all on function public.v2_credenciales(uuid, uuid[]) from public, anon;
revoke all on function public.v2_credencial_reponer(uuid, uuid) from public, anon;
revoke all on function public.v2_credencial_publica(text) from public, anon, authenticated;
grant execute on function public.v2_credenciales(uuid, uuid[]) to authenticated;
grant execute on function public.v2_credencial_reponer(uuid, uuid) to authenticated;
grant execute on function public.v2_credencial_publica(text) to service_role;
