-- h211 · El administrador de la plataforma importa jugadores por el club (30/12/2026).
--
-- Presidencia: "que tú importes jugadores al cliente desde tu panel". La
-- importación (private.import_players) sólo dejaba a quien tiene Jugadores con
-- escritura en ese club. Ahora también al administrador de la plataforma
-- (public.platform_admins), para "te lo dejo listo" desde /panel/.
--
-- Cambio quirúrgico: se lee la función que ya existe y sólo se amplía la línea
-- del permiso. Si la línea ya no es la esperada, se detiene en vez de adivinar.
-- Repetible: si ya tiene el cambio, no hace nada.
-- repetible

do $$
declare
  d text := pg_get_functiondef('private.import_players(uuid,jsonb,boolean)'::regprocedure);
  antes constant text := $x$if not private.has_module_access(p_organization_id, 'players', true) then$x$;
  despues constant text := $x$if not (private.has_module_access(p_organization_id, 'players', true) or private.is_platform_admin()) then$x$;
begin
  if position(despues in d) > 0 then return; end if;
  if position(antes in d) = 0 then raise exception 'h211: private.import_players cambió; revisar a mano'; end if;
  execute replace(d, antes, despues);
end $$;
