-- Prueba 101 · PERMISOS · SÓLO LECTURA
--
-- h179: el menú y la lista de módulos se arman en una vuelta, sin preguntar
-- módulo por módulo. Aquí se comparan, persona por persona, con las funciones
-- que autorizan cada consulta (has_module_access y module_enabled). Si el menú
-- enseña de más o de menos, falla.
do $$
declare
  r record; v_mal int; v_casos int := 0; v_fallas text[] := '{}'; v_bloqueado boolean;
begin
  for r in
    select m.user_id, m.organization_id from public.organization_memberships m
    union all select gen_random_uuid(), o.id from public.organizations o
  loop
    perform set_config('request.jwt.claims', json_build_object('sub', r.user_id, 'role', 'authenticated')::text, true);
    perform set_config('request.jwt.claim.sub', r.user_id::text, true);
    if not private.is_active_member(r.organization_id) then
      begin perform * from public.v2_my_navigation(r.organization_id); v_fallas := v_fallas || 'el menú se abrió sin acceso'::text;
      exception when others then v_casos := v_casos + 1; end;
      begin perform * from public.v2_my_modules(r.organization_id); v_fallas := v_fallas || 'los módulos se abrieron sin acceso'::text;
      exception when others then v_casos := v_casos + 1; end;
      if exists (select 1 from private.mis_modulos(r.organization_id)) then v_fallas := v_fallas || 'mis_modulos contestó sin acceso'::text; end if;
      continue;
    end if;
    select count(*) into v_mal from private.query_my_navigation(r.organization_id) n
    where (n.can_read, n.can_write, n.enabled) is distinct from
      (private.has_module_access(r.organization_id, n.module_code, false), private.has_module_access(r.organization_id, n.module_code, true), private.module_enabled(r.organization_id, n.module_code));
    if v_mal > 0 then v_fallas := v_fallas || (v_mal || ' módulos del menú no coinciden con el candado'); end if;
    v_bloqueado := private.club_write_hold(r.organization_id) is not null and not private.is_platform_admin();
    select count(*) into v_mal from private.query_my_modules(r.organization_id) n
    where (n.can_read, n.can_write, n.enabled) is distinct from
      (private.has_module_access(r.organization_id, n.module_code, false), not v_bloqueado and private.has_module_access(r.organization_id, n.module_code, true), private.module_enabled(r.organization_id, n.module_code));
    if v_mal > 0 then v_fallas := v_fallas || (v_mal || ' módulos de la lista no coinciden con el candado'); end if;
    v_casos := v_casos + 1;
  end loop;
  if has_function_privilege('authenticated', 'private.mis_modulos(uuid)', 'execute') or has_function_privilege('anon', 'private.mis_modulos(uuid)', 'execute') then
    v_fallas := v_fallas || 'mis_modulos quedó abierta'::text; end if;
  if cardinality(v_fallas) > 0 then raise exception 'PRUEBA FALLÓ: %', array_to_string(v_fallas, ' · '); end if;
  raise notice 'PRUEBA OK: % casos, el menú dice lo mismo que el candado', v_casos;
end $$;
