-- Prueba 33 · PERMISOS + FLUJO · ESCRIBE Y SE REVIERTE
--
-- h187: un regalo es una sola vez por familia (mamá y papá del mismo jugador cuentan
-- como una), hay cupo total, y el club puede apuntar un uso con su nombre.

do $$
declare
  v_org uuid := '3776f3a6-8c3d-4f46-bd03-5f1e59deb6f8';
  v_pres uuid; v_profe uuid; v_s uuid; v_b uuid; v_pin text; a app.family_cards; z app.family_cards; o app.family_cards; v_g uuid; v_r jsonb; v_ok int := 0; v_fallas text[] := '{}';
begin
  select m.user_id into v_pres from public.organization_memberships m where m.organization_id = v_org and m.active and m.role = 'Presidencia' order by m.user_id limit 1;
  select m.user_id into v_profe from public.organization_memberships m where m.organization_id = v_org and m.active and m.role = 'Formadores' order by m.user_id limit 1;
  if v_pres is null or v_profe is null then raise notice 'PRUEBA OMITIDA · faltan Presidencia y un formador'; return; end if;
  begin
    insert into app.sponsors(organization_id, name) values (v_org, 'Dental de Prueba') returning id into v_s;
    perform set_config('request.jwt.claims', json_build_object('sub', v_pres, 'role', 'authenticated')::text, true);
    v_b := public.v2_tarjeta_beneficio(v_org, null, v_s, 'Limpieza dental', null, null, null, null, 1, true, 'salud', 'siempre', 2);
    perform public.v2_tarjetas(v_org);
    select k.pin into v_pin from app.card_partner_keys k where k.sponsor_id = v_s;
    select * into a from app.family_cards c where c.organization_id = v_org and private.tarjeta_vigente(c.guardian_id) order by c.folio limit 1;
    -- Segundo tutor del mismo jugador.
    insert into app.guardians(organization_id, first_name) values (v_org, 'Tutor de Prueba') returning id into v_g;
    insert into app.player_guardians(organization_id, player_id, guardian_id) select v_org, pg.player_id, v_g from app.player_guardians pg join app.players p on p.id = pg.player_id and p.status = 'active' where pg.guardian_id = a.guardian_id limit 1;
    v_r := public.v2_tarjetas(v_org);
    select * into z from app.family_cards c where c.guardian_id = v_g;
    select * into o from app.family_cards c where c.organization_id = v_org and private.tarjeta_vigente(c.guardian_id) and c.id not in (select private.tarjetas_de_familia(a.id)) order by c.folio limit 1;
    -- 1. Mamá y papá salen como una familia.
    if exists (select 1 from jsonb_array_elements(v_r->'cards') x where x->>'id' = a.id::text and x->'family' ? z.id::text) then v_ok := v_ok + 1; else v_fallas := v_fallas || 'no juntó a la familia'::text; end if;
    -- 2. El profe y quien no tiene cuenta no apuntan usos.
    perform set_config('request.jwt.claims', json_build_object('sub', v_profe, 'role', 'authenticated')::text, true); perform set_config('role', 'authenticated', true);
    begin perform public.v2_tarjeta_registra(v_org, a.id, v_b); v_fallas := v_fallas || 'el profe apuntó'::text; exception when others then v_ok := v_ok + 1; end;
    perform set_config('role', 'anon', true);
    begin perform public.v2_tarjeta_registra(v_org, a.id, v_b); v_fallas := v_fallas || 'anon apuntó'::text; exception when others then v_ok := v_ok + 1; end;
    -- 3. Una sola vez por familia, aunque pasen meses y venga el otro tutor.
    if public.v2_public_tarjeta_negocio(a.code, v_pin, v_b)->>'registro' = 'ok' then v_ok := v_ok + 1; else v_fallas := v_fallas || 'no registró'::text; end if;
    perform set_config('role', 'postgres', true);
    update app.card_uses set used_at = now() - interval '70 days' where benefit_id = v_b;
    if public.v2_public_tarjeta_negocio(a.code, v_pin, v_b)->>'registro' = 'limite' then v_ok := v_ok + 1; else v_fallas := v_fallas || 'lo usó dos veces'::text; end if;
    if public.v2_public_tarjeta_negocio(z.code, v_pin, v_b)->>'registro' = 'limite' then v_ok := v_ok + 1; else v_fallas := v_fallas || 'el otro tutor lo volvió a usar'::text; end if;
    -- 4. Lo apunta el club, con su nombre; al llegar al cupo se agota para todos.
    perform set_config('request.jwt.claims', json_build_object('sub', v_pres, 'role', 'authenticated')::text, true);
    if public.v2_tarjeta_registra(v_org, a.id, v_b) = 'limite' and public.v2_tarjeta_registra(v_org, o.id, v_b) = 'ok' then v_ok := v_ok + 1; else v_fallas := v_fallas || 'apuntar a mano no respetó el límite'::text; end if;
    if exists (select 1 from jsonb_array_elements(public.v2_tarjetas(v_org)->'uses') x where x->>'cardId' = o.id::text and x->>'by' <> '') then v_ok := v_ok + 1; else v_fallas := v_fallas || 'no dice quién lo apuntó'::text; end if;
    select * into o from app.family_cards c where c.organization_id = v_org and private.tarjeta_vigente(c.guardian_id) and not exists (select 1 from app.card_uses u where u.benefit_id = v_b and u.card_id in (select private.tarjetas_de_familia(c.id))) order by c.folio limit 1;
    if public.v2_tarjeta_registra(v_org, o.id, v_b) = 'agotado' and public.v2_public_tarjeta_negocio(o.code, v_pin, v_b)->>'registro' = 'agotado' then v_ok := v_ok + 1; else v_fallas := v_fallas || 'pasó del cupo'::text; end if;
    if exists (select 1 from jsonb_array_elements(public.v2_public_tarjeta(o.token)->'beneficios') x where x->>'tipo' = 'salud' and (x->>'quedan')::int = 0) then v_ok := v_ok + 1; else v_fallas := v_fallas || 'la familia no ve que se agotó'::text; end if;
    raise exception 'REVERTIR';
  exception when others then if sqlerrm <> 'REVERTIR' then raise; end if;
  end;
  perform set_config('role', 'postgres', true);
  if array_length(v_fallas, 1) > 0 then raise exception 'PRUEBA FALLÓ · %', array_to_string(v_fallas, ' | '); end if;
  if v_ok <> 10 then raise exception 'PRUEBA FALLÓ · pasaron % de 10', v_ok; end if;
  raise notice 'PRUEBA OK · 10';
end $$;
