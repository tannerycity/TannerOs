-- Prueba 36 · LÍMITE POR NIÑO · ESCRIBE Y SE REVIERTE
--
-- "Uno por niño" (h190): la familia recibe uno por cada jugador activo, los hermanos
-- se registran en un escaneo y se corrigen juntos. "Por familia" sigue siendo uno.

do $$
declare
  v_org uuid := '3776f3a6-8c3d-4f46-bd03-5f1e59deb6f8';
  v_p uuid; v_s uuid; v_n uuid; v_f uuid; v_r jsonb; v_c jsonb; v_tok text; v_k int; v_si boolean; v_ok int := 0; v_usos int; v_fallas text[] := '{}';
begin
  select m.user_id into v_p from public.organization_memberships m where m.organization_id = v_org and m.active and m.role = 'Presidencia' order by m.user_id limit 1;
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_p, 'role', 'authenticated')::text, true); perform set_config('role', 'authenticated', true);
    v_s := public.v2_upsert_sponsor_admin(v_org, null, 'Dental de Prueba', 'Convenio / beneficio', 'Ana', '4775551234', null, 'active', null, 'benefit_agreement', 'active', null, null, null, null);
    v_n := public.v2_tarjeta_beneficio(v_org, null, v_s, 'Limpieza por niño', null, null, null, null, 1, true, 'salud', 'siempre', null, 'nino');
    v_f := public.v2_tarjeta_beneficio(v_org, null, v_s, 'Limpieza por familia', null, null, null, null, 1, true, 'salud', 'siempre', null, 'familia');
    v_r := public.v2_tarjetas(v_org);
    select x->>'token' into v_tok from jsonb_array_elements(v_r->'brands') x where x->>'id' = v_s::text;
    select x into v_c from jsonb_array_elements(v_r->'cards') x where (x->>'valid')::boolean and (x->>'kids')::int >= 2 order by (x->>'kids')::int desc limit 1;
    if v_c is null then raise exception 'PRUEBA OMITIDA · falta una familia con dos jugadores'; end if;
    v_k := (v_c->>'kids')::int;
    -- 1. La familia ve su tope; el negocio también, sin nombres de niños.
    perform set_config('role', 'anon', true);
    select (x->>'limite')::int = v_k and x->>'por' = 'nino' into v_si from jsonb_array_elements(public.v2_public_tarjeta(v_c->>'token')->'beneficios') x where x->>'titulo' = 'Limpieza por niño';
    if v_si then v_ok := v_ok + 1; else v_fallas := v_fallas || 'la tarjeta no dice el tope'::text; end if;
    -- 2. Pedir más de los que hay no registra nada.
    v_r := public.v2_public_tarjeta_negocio(v_c->>'code', v_tok, v_n, v_k + 1);
    perform set_config('role', 'postgres', true); select count(*) into v_usos from app.card_uses u where u.sponsor_id = v_s and u.voided_at is null; perform set_config('role', 'anon', true);
    if v_r->>'registro' = 'limite' and v_usos = 0 then v_ok := v_ok + 1; else v_fallas := v_fallas || 'dejó pasar de más'::text; end if;
    -- 3. Todos los hermanos en un escaneo.
    v_r := public.v2_public_tarjeta_negocio(v_c->>'code', v_tok, v_n, v_k);
    perform set_config('role', 'postgres', true); select count(*) into v_usos from app.card_uses u where u.sponsor_id = v_s and u.voided_at is null; perform set_config('role', 'anon', true);
    if v_r->>'registro' = 'ok' and v_usos = v_k then v_ok := v_ok + 1; else v_fallas := v_fallas || 'no registró a los hermanos'::text; end if;
    -- 4. Deshacer los quita a todos.
    v_si := public.v2_public_negocio_uso(v_tok, (v_r->>'uso')::uuid, 'deshace');
    perform set_config('role', 'postgres', true); select count(*) into v_usos from app.card_uses u where u.sponsor_id = v_s and u.voided_at is null; perform set_config('role', 'anon', true);
    if v_si and v_usos = 0 then v_ok := v_ok + 1; else v_fallas := v_fallas || 'deshacer dejó usos'::text; end if;
    -- 5. Por familia sigue siendo uno, aunque se pidan más.
    v_r := public.v2_public_tarjeta_negocio(v_c->>'code', v_tok, v_f, v_k);
    perform set_config('role', 'postgres', true); select count(*) into v_usos from app.card_uses u where u.sponsor_id = v_s and u.voided_at is null; perform set_config('role', 'anon', true);
    if v_r->>'registro' = 'ok' and v_usos = 1 then v_ok := v_ok + 1; else v_fallas := v_fallas || 'por familia dio más de uno'::text; end if;
    raise exception 'REVERTIR';
  exception when others then if sqlerrm <> 'REVERTIR' then raise; end if;
  end;
  perform set_config('role', 'postgres', true);
  if array_length(v_fallas, 1) > 0 then raise exception 'PRUEBA FALLÓ · %', array_to_string(v_fallas, ' | '); end if;
  if v_ok <> 5 then raise exception 'PRUEBA FALLÓ · pasaron % de 5', v_ok; end if;
  raise notice 'PRUEBA OK · 5';
end $$;
