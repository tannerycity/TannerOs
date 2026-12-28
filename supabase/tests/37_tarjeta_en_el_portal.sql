-- Prueba 37 · TARJETA EN EL PORTAL · ESCRIBE Y SE REVIERTE
--
-- Cada tutor ve sólo la suya (h193); si no existe se crea una vez; sin beneficios no se
-- ofrece. El club puede verla sin que salga como abierta (h194) y sigue diciendo su
-- tope por niño (h195).

do $$
declare g app.guardians; r jsonb; v_pres uuid; v_ok int := 0; v_fallas text[] := '{}'; b jsonb;
begin
  select x.* into g from app.guardians x where x.user_id is not null and private.tarjeta_vigente(x.id) limit 1;
  select m.user_id into v_pres from public.organization_memberships m where m.organization_id = g.organization_id and m.active and m.role = 'Presidencia' limit 1;
  if g.id is null or v_pres is null or not exists (select 1 from app.card_benefits x where x.organization_id = g.organization_id and private.beneficio_vigente(x)) then raise exception 'PRUEBA OMITIDA · falta un tutor con cuenta o un beneficio'; end if;
  begin
    delete from app.card_uses where card_id in (select id from app.family_cards where guardian_id = g.id); delete from app.family_cards where guardian_id = g.id;
    perform set_config('request.jwt.claims', json_build_object('sub', g.user_id, 'role', 'authenticated')::text, true);
    r := public.v2_portal_tarjeta();
    if r->>'token' = public.v2_portal_tarjeta()->>'token' and (select count(*) from app.family_cards where guardian_id = g.id) = 1 then v_ok := v_ok + 1; else v_fallas := v_fallas || 'no se crea una sola'::text; end if;
    perform set_config('request.jwt.claims', json_build_object('sub', v_pres, 'role', 'authenticated')::text, true);
    perform public.v2_public_tarjeta(r->>'token');
    if v_pres = g.user_id or (select opened_at is null from app.family_cards where guardian_id = g.id) then v_ok := v_ok + 1; else v_fallas := v_fallas || 'verla desde el club la marca abierta'::text; end if;
    perform set_config('request.jwt.claims', '', true);
    b := public.v2_public_tarjeta(r->>'token')->'beneficios'->0;
    if (select opened_at is not null from app.family_cards where guardian_id = g.id) then v_ok := v_ok + 1; else v_fallas := v_fallas || 'la familia no la marca abierta'::text; end if;
    if b ? 'por' and b ? 'cada' and b ? 'limite' then v_ok := v_ok + 1; else v_fallas := v_fallas || 'perdió el tope por niño'::text; end if;
    update app.card_benefits set active = false where organization_id = g.organization_id;
    perform set_config('request.jwt.claims', json_build_object('sub', g.user_id, 'role', 'authenticated')::text, true);
    if public.v2_portal_tarjeta() is null then v_ok := v_ok + 1; else v_fallas := v_fallas || 'sale sin beneficios'::text; end if;
    perform set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid(), 'role', 'authenticated')::text, true);
    begin perform public.v2_portal_tarjeta(); v_fallas := v_fallas || 'entra quien no es tutor'::text; exception when others then if sqlerrm like '%Portal access%' then v_ok := v_ok + 1; end if; end;
    if not has_function_privilege('anon', 'public.v2_portal_tarjeta()', 'execute') then v_ok := v_ok + 1; else v_fallas := v_fallas || 'abierta sin sesión'::text; end if;
    raise exception 'DESHACER';
  exception when others then if sqlerrm <> 'DESHACER' then raise; end if; end;
  if v_ok <> 7 then raise exception 'PRUEBA FALLÓ · % de 7 · %', v_ok, array_to_string(v_fallas, ' | '); end if;
  raise notice 'PRUEBA OK · 7';
end $$;
