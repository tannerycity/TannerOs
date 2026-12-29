-- h202 · Demo blindada (29/12/2026)
--
-- Mich: "blíndala y ponle el límite". La demo regala una sesión sin
-- contraseña a cualquiera, y cada perfil es UNA cuenta compartida por todos
-- los visitantes. Auditoría del 29/12/2026:
--   2. Un visitante podía cambiarle a la cuenta compartida el correo, la
--      contraseña, el teléfono o el nombre (/auth/v1/user), o inscribirle un
--      segundo factor, y tumbar la demo para los demás.
--   3. demo-login no tenía límite: se podían pedir sesiones en bucle.
--
-- 2 · Las cuentas demo (app_metadata.demo = true) no cambian: un trigger
--     regresa a su valor esos campos en cualquier UPDATE. Nadie los cambia a
--     propósito: demo-login sólo crea la cuenta y abre sesión con enlace
--     mágico, que no toca correo ni contraseña. Tampoco se les puede inscribir
--     un segundo factor (MFA).
-- 3 · public.v2_demo_login_gate(ip): 20 entradas por IP cada 10 minutos y
--     600 por hora en total. Sólo la llama demo-login con la llave de servicio.
--     La IP se guarda como huella (md5), no en claro, y se borra a las 24 h.

create or replace function private.demo_user_inmutable()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(old.raw_app_meta_data->>'demo', '') = 'true' then
    new.email := old.email;
    new.encrypted_password := old.encrypted_password;
    new.phone := old.phone;
    new.raw_user_meta_data := old.raw_user_meta_data;
    new.raw_app_meta_data := old.raw_app_meta_data;
    new.email_change := old.email_change;
    new.email_change_token_new := old.email_change_token_new;
    new.email_change_token_current := old.email_change_token_current;
    new.email_change_confirm_status := old.email_change_confirm_status;
    new.phone_change := old.phone_change;
    new.phone_change_token := old.phone_change_token;
    new.banned_until := old.banned_until;
    new.deleted_at := old.deleted_at;
  end if;
  return new;
end $$;
revoke all on function private.demo_user_inmutable() from public, anon, authenticated;

drop trigger if exists trg_demo_user_inmutable on auth.users;
create trigger trg_demo_user_inmutable before update on auth.users
  for each row execute function private.demo_user_inmutable();

create or replace function private.demo_sin_mfa()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from auth.users u where u.id = new.user_id and coalesce(u.raw_app_meta_data->>'demo', '') = 'true') then
    raise exception 'La cuenta de demostración no admite segundo factor';
  end if;
  return new;
end $$;
revoke all on function private.demo_sin_mfa() from public, anon, authenticated;

drop trigger if exists trg_demo_sin_mfa on auth.mfa_factors;
create trigger trg_demo_sin_mfa before insert on auth.mfa_factors
  for each row execute function private.demo_sin_mfa();

create table if not exists private.demo_login_hits (
  id bigserial primary key,
  ip_hash text not null,
  at timestamptz not null default now()
);
create index if not exists demo_login_hits_ip_at on private.demo_login_hits (ip_hash, at);
create index if not exists demo_login_hits_at on private.demo_login_hits (at);
alter table private.demo_login_hits enable row level security;
revoke all on private.demo_login_hits from public, anon, authenticated;

create or replace function public.v2_demo_login_gate(ip text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  huella text := md5(coalesce(nullif(trim(ip), ''), 'desconocida'));
  por_ip int;
  total int;
begin
  delete from private.demo_login_hits where at < now() - interval '1 day';
  select count(*) into por_ip from private.demo_login_hits h where h.ip_hash = huella and h.at > now() - interval '10 minutes';
  if por_ip >= 20 then
    return jsonb_build_object('ok', false, 'motivo', 'ip', 'mensaje', 'Entraste muchas veces seguidas. Espera unos minutos y vuelve a intentar.');
  end if;
  select count(*) into total from private.demo_login_hits h where h.at > now() - interval '1 hour';
  if total >= 600 then
    return jsonb_build_object('ok', false, 'motivo', 'global', 'mensaje', 'La demo está muy concurrida. Intenta en unos minutos.');
  end if;
  insert into private.demo_login_hits (ip_hash) values (huella);
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.v2_demo_login_gate(text) from public, anon, authenticated;
grant execute on function public.v2_demo_login_gate(text) to service_role;
