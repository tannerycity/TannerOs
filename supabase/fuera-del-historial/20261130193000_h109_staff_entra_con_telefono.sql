-- h109 · El staff entra con su teléfono (30/11/2026)
--
-- Presidencia: "que puedan entrar con su número si se lo ponemos... para que
-- sea más fácil, y que eso aplique para todos". Las familias ya podían
-- (family_login_lookup); faltaba el staff en la entrada principal: Checo
-- escribía su teléfono y lo que viajaba era 4776…@staff.tanneros.invalid,
-- una cuenta que no existe.
--
-- Mismo diseño que el de familias:
-- - Sólo devuelve el correo de la cuenta si la contraseña es correcta; si no,
--   null. Así nadie puede averiguar desde la pantalla qué teléfonos tienen
--   cuenta en el club.
-- - Tope de intentos por IP (enforce_public_rate_limit, 20 por hora).
-- - Busca el teléfono en la ficha del staff (staff_members.phone) y en el
--   perfil (profiles.phone), a 10 dígitos (phone10), sólo de cuentas con
--   membresía activa y ficha activa.
-- No cambia ni guarda datos de nadie.

create or replace function private.staff_login_lookup(p_identifier text, p_password text)
 returns text
 language plpgsql
 security definer
 set search_path to 'pg_catalog', 'app', 'private'
as $function$
declare
  v_id text := btrim(coalesce(p_identifier, ''));
  v_tel text;
  v_login text;
begin
  perform private.enforce_public_rate_limit('staff_login', 20, interval '1 hour');
  if v_id = '' or coalesce(p_password, '') = '' or length(p_password) > 200 then return null; end if;
  if v_id !~ '^[\d\s()+.-]+$' then return null; end if;
  v_tel := private.phone10(v_id);
  if v_tel is null then return null; end if;

  select u.email into v_login
    from auth.users u
   where u.deleted_at is null
     and u.encrypted_password like '$2%'
     and exists (select 1 from public.organization_memberships m where m.user_id = u.id and m.active)
     and u.id in (
       select s.user_id from app.staff_members s
        where s.user_id is not null and s.active and private.phone10(s.phone) = v_tel
       union
       select p.user_id from public.profiles p
        where p.user_id is not null and private.phone10(p.phone) = v_tel
     )
     and u.encrypted_password = extensions.crypt(p_password, u.encrypted_password)
   limit 1;
  return v_login;
end $function$;

create or replace function public.v2_public_staff_login(identificador text, contrasena text)
 returns jsonb
 language sql
 security definer
 set search_path to 'pg_catalog', 'private'
as $function$ select jsonb_build_object('login', private.staff_login_lookup(identificador, contrasena)) $function$;

revoke all on function private.staff_login_lookup(text, text) from public, anon, authenticated;
revoke all on function public.v2_public_staff_login(text, text) from public;
grant execute on function public.v2_public_staff_login(text, text) to anon, authenticated;
