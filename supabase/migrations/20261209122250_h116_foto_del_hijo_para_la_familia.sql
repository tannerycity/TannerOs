-- h116 (08/12/2026): la familia ve la foto de su hijo en el portal.
--
-- Mich: "deberían de salir la foto". Los niños sí tienen foto, pero la regla
-- de Storage (tanneros_family_player_photo_read) sólo dejaba leerla si el
-- usuario tenía membresía 'Tanner' y una fila en app.user_player_access, y
-- esa tabla está vacía: las familias del portal se ligan por
-- app.player_guardians (private.portal_player_ids). Resultado: el portal
-- pedía la miniatura, Storage la negaba y salían las iniciales.
--
-- Ahora también puede leerla el tutor del portal ligado a ese jugador, del
-- mismo club. Sólo fotos de SUS hijos (la ruta lleva el id del jugador y se
-- cruza contra portal_player_ids); no abre fotos de otros niños.

create or replace function private.can_read_family_player_photo(p_organization_id uuid, p_player_id uuid)
returns boolean
language sql
stable security definer
set search_path to 'pg_catalog', 'public', 'app'
as $function$
  select (select auth.uid()) is not null
    and (
      exists(
        select 1
        from public.organization_memberships m
        where m.organization_id = p_organization_id
          and m.user_id = (select auth.uid())
          and m.active = true
          and m.role = 'Tanner'
      )
      and exists(
        select 1
        from app.user_player_access upa
        where upa.organization_id = p_organization_id
          and upa.user_id = (select auth.uid())
          and upa.player_id = p_player_id
          and upa.access_kind = 'family'
      )
      or exists(
        select 1
        from private.portal_player_ids() x
        join app.players pl on pl.id = x.player_id
        where x.player_id = p_player_id
          and pl.organization_id = p_organization_id
      )
    )
$function$;

revoke all on function private.can_read_family_player_photo(uuid, uuid) from public, anon;
grant execute on function private.can_read_family_player_photo(uuid, uuid) to authenticated;;
