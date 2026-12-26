-- Prueba 30 · PERMISOS + FLUJO · ESCRIBE Y SE REVIERTE
--
-- h177: el registro y la tienda se cuentan sin personas; las entradas del
-- staff, con nombre, sólo las ve Presidencia.
do $$
declare
  v_org uuid := '3776f3a6-8c3d-4f46-bd03-5f1e59deb6f8'; v_slug text; v_pres uuid; v_otro uuid; v_prod uuid; v_r jsonb; v_n int; v_a int;
  v_ok int := 0; v_fallas text[] := '{}';
begin
  select slug into v_slug from public.organizations where id = v_org;
  select m.user_id into v_pres from public.organization_memberships m join public.profiles p on p.user_id = m.user_id and p.active where m.organization_id = v_org and m.active and m.role = 'Presidencia' limit 1;
  select m.user_id into v_otro from public.organization_memberships m where m.organization_id = v_org and m.active and m.role = 'Formadores' limit 1;
  select id into v_prod from app.products where organization_id = v_org and archived_at is null limit 1;
  begin
    select coalesce(sum(total), 0) into v_a from app.public_daily where organization_id = v_org;
    perform set_config('request.jwt.claims', '{"role":"anon"}', true); perform set_config('role', 'anon', true);
    -- Valen 3 (abrio, campo una vez, ver producto); el resto no.
    perform public.v2_public_toque(v_slug, 'registro', array['abrio','campo:escuela','campo:escuela','campo:Ana López','otra'], 'instagram', 'celular');
    perform public.v2_public_toque(v_slug, 'tienda', array['ver:p:' || v_prod, 'ver:p:00000000-0000-0000-0000-000000000000'], 'directo', 'web');
    perform public.v2_public_toque(v_slug, 'registro', array['abrio'], 'Juan Pérez', 'celular');
    perform public.v2_public_toque(v_slug, 'nomina', array['abrio'], 'directo', 'celular');
    perform public.v2_public_toque('club-que-no-existe', 'registro', array['abrio'], 'directo', 'celular');
    begin perform 1 from app.public_daily; v_fallas := v_fallas || 'anónimo leyó la tabla'::text; exception when insufficient_privilege then v_ok := v_ok + 1; end;
    begin perform public.v2_publico_resumen(v_org, 'registro', 7); v_fallas := v_fallas || 'anónimo vio el resumen'::text; exception when others then v_ok := v_ok + 1; end;
    begin perform public.v2_staff_entradas(v_org); v_fallas := v_fallas || 'anónimo vio al staff'::text; exception when others then v_ok := v_ok + 1; end;
    perform set_config('role', 'postgres', true);
    select coalesce(sum(total), 0) - v_a into v_n from app.public_daily where organization_id = v_org;
    if v_n = 3 then v_ok := v_ok + 1; else v_fallas := v_fallas || ('esperaba 3 toques, hubo ' || v_n); end if;
    update app.public_daily set total = 5000 where organization_id = v_org and evento = 'abrio' and origen = 'instagram' and aparato = 'celular' and lugar = 'registro' and day = private.hoy_mx();
    perform public.v2_public_toque(v_slug, 'registro', array['abrio'], 'instagram', 'celular');
    select max(total) into v_n from app.public_daily where organization_id = v_org and evento = 'abrio';
    if v_n = 5000 then v_ok := v_ok + 1; else v_fallas := v_fallas || 'pasó el tope'::text; end if;
    -- Un formador: su visita cuenta una vez en 30 minutos y no ve a los demás.
    delete from app.staff_visits where user_id = v_otro;
    perform set_config('request.jwt.claims', json_build_object('sub', v_otro, 'role', 'authenticated')::text, true); perform set_config('role', 'authenticated', true);
    perform public.v2_staff_visita(v_org); perform public.v2_staff_visita(v_org);
    perform public.v2_usage_health(v_org, 'inicio', 5200, 1); perform public.v2_usage_health(v_org, 'Ana', 100, 0);
    begin perform public.v2_staff_entradas(v_org); v_fallas := v_fallas || 'un formador vio las entradas'::text; exception when others then v_ok := v_ok + 1; end;
    begin perform public.v2_registro_a_cancha(v_org, 90); v_fallas := v_fallas || 'un formador vio el embudo'::text; exception when others then v_ok := v_ok + 1; end;
    perform set_config('role', 'postgres', true);
    select sum(visits) into v_n from app.staff_visits where user_id = v_otro;
    if v_n = 1 then v_ok := v_ok + 1; else v_fallas := v_fallas || ('visitas: ' || v_n); end if;
    update app.staff_visits set last_at = now() - interval '31 minutes' where user_id = v_otro;
    perform set_config('role', 'authenticated', true); perform public.v2_staff_visita(v_org);
    perform set_config('request.jwt.claims', json_build_object('sub', v_pres, 'role', 'authenticated')::text, true);
    v_r := public.v2_staff_entradas(v_org);
    if exists (select 1 from jsonb_array_elements(v_r->'personas') x where x->>'rol' = 'Formadores' and (x->>'entradas')::int = 2) then v_ok := v_ok + 1; else v_fallas := v_fallas || ('entradas: ' || v_r::text); end if;
    if exists (select 1 from jsonb_array_elements(public.v2_usage_health_summary(v_org, 1)) x where x->>'module' = 'inicio' and (x->>'slow')::int >= 1 and (x->>'errors')::int >= 1) then v_ok := v_ok + 1; else v_fallas := v_fallas || 'salud'::text; end if;
    v_r := public.v2_registro_a_cancha(v_org, 90);
    if (v_r->>'registros')::int >= (v_r->>'vinieron')::int and (v_r->>'vinieron')::int >= (v_r->>'inscritos')::int then v_ok := v_ok + 1; else v_fallas := v_fallas || ('embudo: ' || v_r::text); end if;
    if public.v2_publico_resumen(v_org, 'tienda', 7)->'productos' ? ('p:' || v_prod) then v_ok := v_ok + 1; else v_fallas := v_fallas || 'sin productos'::text; end if;
    raise exception 'REVIERTE';
  exception when others then perform set_config('role', 'postgres', true); if sqlerrm <> 'REVIERTE' then v_fallas := v_fallas || sqlerrm; end if; end;
  if array_length(v_fallas, 1) > 0 then raise exception 'FALLAS (%): %', v_ok, v_fallas; end if;
  raise notice 'PRUEBA 30 OK · % revisiones', v_ok;
end $$;
