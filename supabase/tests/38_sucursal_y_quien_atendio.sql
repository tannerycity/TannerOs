-- Prueba 38 · SUCURSAL Y QUIÉN ATENDIÓ · ESCRIBE Y SE REVIERTE
--
-- El uso guarda sucursal y persona (h196); la de otra marca no entra; quitar una
-- sucursal no borra su historial; la familia ve direcciones, nunca al equipo.

do $$
declare
  v_org uuid := '3776f3a6-8c3d-4f46-bd03-5f1e59deb6f8';
  v_p uuid; v_s uuid; v_s2 uuid; v_b uuid; v_d uuid; v_otra uuid; v_r jsonb; v_c jsonb; v_tok text; v_ok int := 0; v_fallas text[] := '{}';
begin
  select m.user_id into v_p from public.organization_memberships m where m.organization_id = v_org and m.active and m.role = 'Presidencia' order by m.user_id limit 1;
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_p, 'role', 'authenticated')::text, true); perform set_config('role', 'authenticated', true);
    v_s := public.v2_upsert_sponsor_admin(v_org, null, 'Dental de Prueba', 'Convenio / beneficio', 'Ana', '4775551234', null, 'active', null, 'benefit_agreement', 'active', null, null, null, null);
    v_s2 := public.v2_upsert_sponsor_admin(v_org, null, 'Otra de Prueba', 'Convenio / beneficio', 'Ana', '4775551235', null, 'active', null, 'benefit_agreement', 'active', null, null, null, null);
    v_b := public.v2_tarjeta_beneficio(v_org, null, v_s, 'Limpieza de prueba', null, null, null, null, null, true, 'salud', 'siempre', null, 'familia');
    perform public.v2_tarjeta_sucursales(v_org, v_s, '[{"name":" Delta ","address":"Blvd. Delta 109"},{"name":"Medina","address":""}]');
    perform public.v2_tarjeta_sucursales(v_org, v_s2, '[{"name":"Ajena"}]');
    v_r := public.v2_tarjetas(v_org);
    select x->>'token', (x->'branches'->0->>'id')::uuid into v_tok, v_d from jsonb_array_elements(v_r->'brands') x where x->>'id' = v_s::text;
    select (x->'branches'->0->>'id')::uuid into v_otra from jsonb_array_elements(v_r->'brands') x where x->>'id' = v_s2::text;
    select x into v_c from jsonb_array_elements(v_r->'cards') x where (x->>'valid')::boolean limit 1;
    if v_d is not null and v_otra is not null then v_ok := v_ok + 1; else v_fallas := v_fallas || 'no guardó sucursales'::text; end if;
    perform set_config('role', 'anon', true);
    v_r := public.v2_public_tarjeta_negocio(v_c->>'code', v_tok, v_b, 1, v_d, '  Dra.   Ruiz ');
    if v_r->>'registro' = 'ok' and v_r->>'sucursal' = 'Delta' and v_r->>'atendio' = 'Dra. Ruiz' then v_ok := v_ok + 1; else v_fallas := v_fallas || 'no guardó dónde y quién'::text; end if;
    v_r := public.v2_public_negocio(v_tok);
    if v_r->'sucursales'->0->'gente' = '["Dra. Ruiz"]' and not (v_r ?| array['mes', 'usos', 'por_sucursal']) and not (v_r->'beneficios'->0 ?| array['total', 'quedan']) then v_ok := v_ok + 1; else v_fallas := v_fallas || 'el negocio ve de más o de menos (h197)'::text; end if;
    select x into v_r from jsonb_array_elements(public.v2_public_tarjeta(v_c->>'token')->'beneficios') x where x->>'titulo' = 'Limpieza de prueba';
    if jsonb_array_length(v_r->'sucursales') = 2 and v_r->'sucursales'->0->>'direccion' = 'Blvd. Delta 109' and v_r::text !~ 'Ruiz|gente' then v_ok := v_ok + 1; else v_fallas := v_fallas || 'la familia ve de más o de menos'::text; end if;
    -- La sucursal de otra marca no se apunta.
    perform set_config('role', 'postgres', true); update app.card_uses set used_at = now() - interval '5 minutes' where sponsor_id = v_s; perform set_config('role', 'anon', true);
    v_r := public.v2_public_tarjeta_negocio(v_c->>'code', v_tok, v_b, 1, v_otra, null);
    if v_r->>'registro' = 'ok' and v_r->>'sucursal' is null then v_ok := v_ok + 1; else v_fallas := v_fallas || 'aceptó sucursal ajena'::text; end if;
    -- Quitarla conserva el historial; volver a escribirla es la misma.
    perform set_config('role', 'authenticated', true);
    perform public.v2_tarjeta_sucursales(v_org, v_s, '[{"name":"Medina"}]'); perform public.v2_tarjeta_sucursales(v_org, v_s, '[{"name":"Medina"},{"name":"delta"}]');
    v_r := public.v2_tarjetas(v_org);
    if exists (select 1 from jsonb_array_elements(v_r->'uses') x where x->>'branchId' = v_d::text and x->>'branch' = 'Delta' and x->>'attendedBy' = 'Dra. Ruiz') and exists (select 1 from jsonb_array_elements(v_r->'brands') x, jsonb_array_elements(x->'branches') y where y->>'id' = v_d::text) then v_ok := v_ok + 1; else v_fallas := v_fallas || 'perdió el historial'::text; end if;
    if public.v2_tarjeta_usos_sucursal(v_org, v_s)->0->>'usos' = '1' then v_ok := v_ok + 1; else v_fallas := v_fallas || 'el reporte no suma'::text; end if;
    begin perform public.v2_tarjeta_sucursales(v_org, v_s, '[{"name":"Uno"},{"name":"UNO"}]'); v_fallas := v_fallas || 'dejó repetir'::text; exception when unique_violation then v_ok := v_ok + 1; end;
    perform set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid(), 'role', 'authenticated')::text, true);
    begin perform public.v2_tarjeta_sucursales(v_org, v_s, '[]'); v_fallas := v_fallas || 'entra cualquiera'::text; exception when others then if sqlerrm like '%Not authorized%' then v_ok := v_ok + 1; end if; end;
    perform set_config('role', 'postgres', true);
    if not has_function_privilege('anon', 'public.v2_tarjeta_sucursales(uuid,uuid,jsonb)', 'execute') and not has_table_privilege('anon', 'app.sponsor_branches', 'select') then v_ok := v_ok + 1; else v_fallas := v_fallas || 'abierta sin sesión'::text; end if;
    raise exception 'DESHACER';
  exception when others then if sqlerrm <> 'DESHACER' then raise; end if; end;
  if v_ok <> 10 then raise exception 'PRUEBA FALLÓ · % de 10 · %', v_ok, array_to_string(v_fallas, ' | '); end if;
  raise notice 'PRUEBA OK · 10';
end $$;
