-- Prueba 24 · FICHA · ESCRIBE Y SE REVIERTE
--
-- h166: el paquete de porteros pone la posición Portero; los demás no la tocan
-- y no se crea ningún cargo. Todo se revierte al final.
do $$
declare
  v_org uuid := '3776f3a6-8c3d-4f46-bd03-5f1e59deb6f8';
  v_pres uuid; v_id uuid; v_pos text; v_c0 int; v_c1 int; v_fallas text[] := '{}';
begin
  begin
    select m.user_id into v_pres from public.organization_memberships m join public.profiles pf on pf.user_id = m.user_id and pf.active
      where m.organization_id = v_org and m.active and m.role = 'Presidencia' limit 1;
    select p.id into v_id from app.players p join app.player_enrollments pe on pe.player_id = p.id and pe.status = 'active'
      join app.categories c on c.id = pe.category_id and private.category_package_group(c.name, c.package_group) = 'tanner'
      where p.organization_id = v_org and p.status = 'active' and p.archived_at is null and coalesce(p.position, '') not ilike 'porter%' limit 1;
    if v_id is null then raise exception 'falta un Tanner para la prueba'; end if;
    update app.players set position = 'Delantero' where id = v_id;
    select count(*) into v_c0 from app.charges where organization_id = v_org;
    perform set_config('request.jwt.claims', json_build_object('sub', v_pres, 'role', 'authenticated')::text, true);

    perform public.v2_set_player_package(v_org, v_id, 'tanner_2', 'Prueba QA h166');
    select position into v_pos from app.players where id = v_id;
    if v_pos is distinct from 'Delantero' then v_fallas := v_fallas || 'otro paquete cambió la posición'::text; end if;
    perform public.v2_set_player_package(v_org, v_id, 'porteros_4', 'Prueba QA h166');
    select position into v_pos from app.players where id = v_id;
    if v_pos is distinct from 'Portero' then v_fallas := v_fallas || 'el paquete de porteros no puso Portero'::text; end if;
    if not exists (select 1 from app.academy_enrollments where player_id = v_id and status = 'active') then v_fallas := v_fallas || 'no entró a la lista de porteros'::text; end if;
    select count(*) into v_c1 from app.charges where organization_id = v_org;
    if v_c1 <> v_c0 then v_fallas := v_fallas || 'creó cargos'::text; end if;
    raise exception 'revertir' using errcode = 'ZZ999';
  exception when sqlstate 'ZZ999' then null; end;
  if cardinality(v_fallas) > 0 then raise exception 'PRUEBA FALLÓ: %', array_to_string(v_fallas, ' · '); end if;
  raise notice 'PRUEBA OK · 4 comprobaciones';
end $$;
