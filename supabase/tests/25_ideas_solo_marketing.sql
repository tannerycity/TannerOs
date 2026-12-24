-- Prueba 25 · PERMISOS + FLUJO · ESCRIBE Y SE REVIERTE
--
-- h166: el banco de ideas completo es de Marketing y Presidencia. Un formador
-- sólo ve lo que le asignan. Un voto por persona. A quien propuso se le avisa
-- una vez por etapa, y nunca de lo que movió él mismo.

do $$
declare
  v_org uuid := '3776f3a6-8c3d-4f46-bd03-5f1e59deb6f8';
  v_pres uuid; v_pres2 uuid; v_profe uuid; v_r jsonb; v_id uuid; v_ajena uuid; v_n int; v_ok int := 0; v_fallas text[] := '{}';
begin
  select m.user_id into v_pres from public.organization_memberships m where m.organization_id = v_org and m.active and m.role = 'Presidencia' order by m.user_id limit 1;
  select m.user_id into v_pres2 from public.organization_memberships m where m.organization_id = v_org and m.active and m.role = 'Presidencia' and m.user_id <> v_pres order by m.user_id limit 1;
  select m.user_id into v_profe from public.organization_memberships m where m.organization_id = v_org and m.active and m.role = 'Formadores' order by m.user_id limit 1;
  if v_pres is null or v_pres2 is null or v_profe is null then raise notice 'PRUEBA OMITIDA · faltan dos de Presidencia y un formador'; return; end if;
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_pres, 'role', 'authenticated')::text, true);
    perform set_config('role', 'authenticated', true);
    v_ajena := (public.v2_save_idea(v_org, '{"title":"Prueba ajena"}')->>'id')::uuid;
    v_id := (public.v2_save_idea(v_org, jsonb_build_object('title', 'Prueba asignada', 'ownerId', v_profe))->>'id')::uuid;
    -- 1. Votar dos veces cuenta una; quitarlo lo baja.
    perform public.v2_vote_idea(v_org, v_ajena, true); v_r := public.v2_vote_idea(v_org, v_ajena, true);
    if (v_r->>'votes')::int = 1 and (v_r->>'voted')::boolean then v_ok := v_ok + 1; else v_fallas := v_fallas || ('voto doble: ' || v_r::text); end if;
    v_r := public.v2_vote_idea(v_org, v_ajena, false);
    if (v_r->>'votes')::int = 0 then v_ok := v_ok + 1; else v_fallas := v_fallas || 'el voto no se quitó'::text; end if;
    -- 2. Quien la mueve y la propuso no se avisa a sí mismo.
    perform public.v2_move_idea(v_org, v_ajena, 'doing', 0);
    perform set_config('role', 'postgres', true);
    select count(*) into v_n from app.announcements where source_id = v_ajena;
    if v_n = 0 then v_ok := v_ok + 1; else v_fallas := v_fallas || 'se avisó a sí mismo'::text; end if;
    -- 3. Otra persona la mueve ida y vuelta: un aviso por etapa.
    perform set_config('request.jwt.claims', json_build_object('sub', v_pres2, 'role', 'authenticated')::text, true);
    perform set_config('role', 'authenticated', true);
    perform public.v2_move_idea(v_org, v_ajena, 'todo', 0); perform public.v2_move_idea(v_org, v_ajena, 'doing', 0);
    perform public.v2_move_idea(v_org, v_ajena, 'todo', 0); perform public.v2_move_idea(v_org, v_ajena, 'doing', 0);
    perform public.v2_move_idea(v_org, v_ajena, 'done', 0);
    perform set_config('role', 'postgres', true);
    select count(*) into v_n from app.announcements where source_id = v_ajena and audience_type = 'user' and audience_value = v_pres::text;
    if v_n = 2 then v_ok := v_ok + 1; else v_fallas := v_fallas || ('avisos: ' || v_n); end if;
    -- 4. El formador sólo ve lo suyo.
    perform set_config('request.jwt.claims', json_build_object('sub', v_profe, 'role', 'authenticated')::text, true);
    perform set_config('role', 'authenticated', true);
    v_r := public.v2_ideas(v_org);
    if not (v_r->>'seesAll')::boolean and exists (select 1 from jsonb_array_elements(v_r->'ideas') i where i->>'id' = v_id::text)
       and not exists (select 1 from jsonb_array_elements(v_r->'ideas') i where i->>'ownerId' is distinct from v_profe::text and i->>'createdBy' is distinct from v_profe::text)
      then v_ok := v_ok + 1; else v_fallas := v_fallas || 'el formador vio ideas ajenas'::text; end if;
    -- 5. Mueve la suya; la ajena, votar y proponer no.
    perform public.v2_move_idea(v_org, v_id, 'doing', 0); v_ok := v_ok + 1;
    begin perform public.v2_move_idea(v_org, v_ajena, 'todo', 0); v_fallas := v_fallas || 'movió una ajena'::text; exception when others then v_ok := v_ok + 1; end;
    begin perform public.v2_vote_idea(v_org, v_ajena, true); v_fallas := v_fallas || 'votó sin Marketing'::text; exception when others then v_ok := v_ok + 1; end;
    begin perform public.v2_save_idea(v_org, '{"title":"x"}'); v_fallas := v_fallas || 'propuso sin Marketing'::text; exception when others then v_ok := v_ok + 1; end;
    perform set_config('role', 'postgres', true);
    raise exception 'revierte';
  exception when others then
    perform set_config('role', 'postgres', true);
    if sqlerrm <> 'revierte' then v_fallas := v_fallas || sqlerrm; end if;
  end;
  if cardinality(v_fallas) > 0 or v_ok <> 9 then raise exception 'PRUEBA 25 FALLÓ (% de 9): %', v_ok, v_fallas; end if;
  raise notice 'PRUEBA 25 OK · 9 revisiones';
end $$;
