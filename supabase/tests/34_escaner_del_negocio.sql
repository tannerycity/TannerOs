-- Prueba 34 · PERMISOS + FLUJO · ESCRIBE Y SE REVIERTE
--
-- h188: la liga de una marca abre sólo su página, registra sin clave, deshace lo
-- suyo hasta 15 minutos después y deja de servir al cambiarla.

do $$
declare
  v_org uuid := '3776f3a6-8c3d-4f46-bd03-5f1e59deb6f8';
  v_pres uuid; v_s uuid; v_s2 uuid; v_b uuid; k app.card_partner_keys; k2 app.card_partner_keys; a app.family_cards; v_r jsonb; v_u uuid; v_si boolean; v_ok int := 0; v_usos int; v_fallas text[] := '{}';
begin
  select m.user_id into v_pres from public.organization_memberships m where m.organization_id = v_org and m.active and m.role = 'Presidencia' order by m.user_id limit 1;
  if v_pres is null then raise notice 'PRUEBA OMITIDA · falta Presidencia'; return; end if;
  begin
    insert into app.sponsors(organization_id, name) values (v_org, 'Dental de Prueba') returning id into v_s;
    insert into app.sponsors(organization_id, name) values (v_org, 'Otra de Prueba') returning id into v_s2;
    perform set_config('request.jwt.claims', json_build_object('sub', v_pres, 'role', 'authenticated')::text, true);
    v_b := public.v2_tarjeta_beneficio(v_org, null, v_s, 'Limpieza dental', null, null, null, null, 1, true, 'salud', 'siempre', 5);
    perform public.v2_tarjeta_beneficio(v_org, null, v_s2, 'Café gratis', null, null, null, null, 1, true);
    v_r := public.v2_tarjetas(v_org);
    select * into k from app.card_partner_keys x where x.sponsor_id = v_s;
    select * into k2 from app.card_partner_keys x where x.sponsor_id = v_s2;
    select * into a from app.family_cards c where c.organization_id = v_org and private.tarjeta_vigente(c.guardian_id) order by c.folio limit 1;
    if exists (select 1 from jsonb_array_elements(v_r->'brands') x where x->>'token' = k.token) then v_ok := v_ok + 1; else v_fallas := v_fallas || 'el club no ve la liga'::text; end if;
    perform set_config('request.jwt.claims', '{"role":"anon"}', true); perform set_config('role', 'anon', true);
    -- 1. La liga abre su página y nada más; la clave corta no la abre.
    v_r := public.v2_public_negocio(k.token);
    if v_r->>'negocio' = 'Dental de Prueba' and jsonb_array_length(v_r->'beneficios') = 1 and v_r::text !~* 'phone|telefono|Café' then v_ok := v_ok + 1; else v_fallas := v_fallas || 'su página no es sólo suya'::text; end if;
    if public.v2_public_negocio(k.pin)->>'estado' = 'no_valida' and public.v2_public_negocio(repeat('x', 24))->>'estado' = 'no_valida' then v_ok := v_ok + 1; else v_fallas := v_fallas || 'abrió sin liga'::text; end if;
    -- 2. Registra con la liga, sin escribir clave; la liga de otra marca no puede.
    if public.v2_public_tarjeta_negocio(a.code, k2.token, v_b)->>'registro' = 'no_disponible' then v_ok := v_ok + 1; else v_fallas := v_fallas || 'otra marca lo registró'::text; end if;
    v_r := public.v2_public_tarjeta_negocio(a.code, k.token, v_b); v_u := (v_r->>'uso')::uuid;
    if v_r->>'registro' = 'ok' and v_u is not null then v_ok := v_ok + 1; else v_fallas := v_fallas || 'no registró con la liga'::text; end if;
    -- 3. Cliente nuevo y deshacer: sólo la marca del uso.
    if not public.v2_public_negocio_uso(k2.token, v_u, 'deshace') and not public.v2_public_negocio_uso('', v_u, 'deshace') and public.v2_public_negocio_uso(k.token, v_u, 'nuevo') then v_ok := v_ok + 1; else v_fallas := v_fallas || 'otra marca tocó el uso'::text; end if;
    perform set_config('role', 'postgres', true); select count(*) into v_usos from app.card_uses u where u.sponsor_id = v_s and u.voided_at is null and u.is_new; perform set_config('role', 'anon', true);
    if v_usos = 1 then v_ok := v_ok + 1; else v_fallas := v_fallas || 'no contó al nuevo'::text; end if;
    perform set_config('role', 'postgres', true);
    update app.card_uses set used_at = now() - interval '20 minutes' where id = v_u;
    if not public.v2_public_negocio_uso(k.token, v_u, 'deshace') then v_ok := v_ok + 1; else v_fallas := v_fallas || 'deshizo tarde'::text; end if;
    v_r := public.v2_public_tarjeta_negocio(a.code, k.token, v_b);
    if v_r->>'registro' = 'limite' and v_r->>'ultimo' is not null then v_ok := v_ok + 1; else v_fallas := v_fallas || 'no dice cuándo lo usó'::text; end if;
    update app.card_uses set used_at = now() where id = v_u;
    v_si := public.v2_public_negocio_uso(k.token, v_u, 'deshace');
    if v_si and exists (select 1 from app.card_uses where id = v_u and voided_at is not null and void_reason <> '') then v_ok := v_ok + 1; else v_fallas := v_fallas || 'no se pudo deshacer'::text; end if;
    -- 4. Claves malas de alguien más no le cierran la liga al negocio.
    for i in 1..10 loop perform public.v2_public_tarjeta_negocio(a.code, '000000x', null); end loop;
    if public.v2_public_tarjeta_negocio(a.code, k.pin, null)->>'clave' = 'espera' and public.v2_public_tarjeta_negocio(a.code, k.token, null)->>'clave' = 'ok' then v_ok := v_ok + 1; else v_fallas := v_fallas || 'el freno de claves falló'::text; end if;
    -- 5. Cambiarla apaga la anterior.
    perform set_config('request.jwt.claims', json_build_object('sub', v_pres, 'role', 'authenticated')::text, true);
    perform public.v2_tarjeta_clave(v_org, v_s);
    if public.v2_public_negocio(k.token)->>'estado' = 'no_valida' and public.v2_public_negocio((select token from app.card_partner_keys where sponsor_id = v_s))->>'estado' = 'ok' then v_ok := v_ok + 1; else v_fallas := v_fallas || 'la liga vieja sirve'::text; end if;
    raise exception 'REVERTIR';
  exception when others then if sqlerrm <> 'REVERTIR' then raise; end if;
  end;
  perform set_config('role', 'postgres', true);
  if array_length(v_fallas, 1) > 0 then raise exception 'PRUEBA FALLÓ · %', array_to_string(v_fallas, ' | '); end if;
  if v_ok <> 12 then raise exception 'PRUEBA FALLÓ · pasaron % de 12', v_ok; end if;
  raise notice 'PRUEBA OK · 12';
end $$;
