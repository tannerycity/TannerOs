-- Prueba 32 · PERMISOS + FLUJO · ESCRIBE Y SE REVIERTE
--
-- h186: el club da de alta un beneficio, la familia lo ve sin datos del menor, el
-- negocio lo registra sólo con su clave, no se cuenta doble, respeta el límite del
-- mes, se anula sin borrarse, y la tarjeta deja de servir si el Tanner se va.

do $$
declare
  v_org uuid := '3776f3a6-8c3d-4f46-bd03-5f1e59deb6f8';
  v_pres uuid; v_profe uuid; v_r jsonb; v_c jsonb; v_s uuid; v_s2 uuid; v_b uuid; v_b2 uuid; v_pin text; v_pin2 text; v_u uuid; v_ok int := 0; v_fallas text[] := '{}';
begin
  select m.user_id into v_pres from public.organization_memberships m where m.organization_id = v_org and m.active and m.role = 'Presidencia' order by m.user_id limit 1;
  select m.user_id into v_profe from public.organization_memberships m where m.organization_id = v_org and m.active and m.role = 'Formadores' order by m.user_id limit 1;
  if v_pres is null or v_profe is null then raise notice 'PRUEBA OMITIDA · faltan Presidencia y un formador'; return; end if;
  begin
    insert into app.sponsors(organization_id, name) values (v_org, 'Marca de Prueba Uno') returning id into v_s;
    insert into app.sponsors(organization_id, name) values (v_org, 'Marca de Prueba Dos') returning id into v_s2;
    -- 1. El profe no ve tarjetas ni pone beneficios.
    perform set_config('request.jwt.claims', json_build_object('sub', v_profe, 'role', 'authenticated')::text, true); perform set_config('role', 'authenticated', true);
    begin perform public.v2_tarjetas(v_org); v_fallas := v_fallas || 'el profe vio las tarjetas'::text; exception when others then v_ok := v_ok + 1; end;
    begin perform public.v2_tarjeta_beneficio(v_org, null, v_s, 'Diez por ciento', null, null, null, null, null, true); v_fallas := v_fallas || 'el profe puso un beneficio'::text; exception when others then v_ok := v_ok + 1; end;
    -- 2. Presidencia: beneficio, clave de la marca y tarjetas listas.
    perform set_config('request.jwt.claims', json_build_object('sub', v_pres, 'role', 'authenticated')::text, true);
    v_b := public.v2_tarjeta_beneficio(v_org, null, v_s, 'Diez por ciento', 'No aplica en promociones', 'Sucursal Centro', null, null, 1, true);
    v_b2 := public.v2_tarjeta_beneficio(v_org, null, v_s2, 'Café gratis', null, null, null, null, null, true);
    v_r := public.v2_tarjetas(v_org);
    select x->>'pin' into v_pin from jsonb_array_elements(v_r->'brands') x where x->>'id' = v_s::text;
    select x->>'pin' into v_pin2 from jsonb_array_elements(v_r->'brands') x where x->>'id' = v_s2::text;
    select x into v_c from jsonb_array_elements(v_r->'cards') x where (x->>'valid')::boolean limit 1;
    if v_pin ~ '^\d{6}$' and v_pin <> v_pin2 and v_c is not null then v_ok := v_ok + 1; else v_fallas := v_fallas || 'sin clave o sin tarjetas'::text; end if;
    if jsonb_array_length(v_r->'cards') = jsonb_array_length(public.v2_tarjetas(v_org)->'cards') then v_ok := v_ok + 1; else v_fallas := v_fallas || 'duplicó tarjetas'::text; end if;
    -- 3. La familia, sin cuenta.
    perform set_config('request.jwt.claims', '{"role":"anon"}', true); perform set_config('role', 'anon', true);
    v_r := public.v2_public_tarjeta(v_c->>'token');
    if v_r->>'estado' = 'vigente' and v_r->>'codigo' = v_c->>'code' and exists (select 1 from jsonb_array_elements(v_r->'beneficios') x where x->>'titulo' = 'Diez por ciento') then v_ok := v_ok + 1; else v_fallas := v_fallas || 'la familia no la ve'::text; end if;
    if public.v2_public_tarjeta(repeat('x', 24))->>'estado' = 'no_valida' and public.v2_public_tarjeta(v_c->>'code')->>'estado' = 'no_valida' then v_ok := v_ok + 1; else v_fallas := v_fallas || 'el código abre la tarjeta'::text; end if;
    begin perform 1 from app.family_cards; v_fallas := v_fallas || 'anon leyó la tabla'::text; exception when others then v_ok := v_ok + 1; end;
    begin perform public.v2_tarjetas(v_org); v_fallas := v_fallas || 'anon vio la lista'::text; exception when others then v_ok := v_ok + 1; end;
    -- 4. El negocio.
    v_r := public.v2_public_tarjeta_negocio(v_c->>'code');
    if v_r->>'estado' = 'vigente' and not v_r ? 'beneficios' and not v_r ? 'telefono' then v_ok := v_ok + 1; else v_fallas := v_fallas || 'sin clave enseñó de más'::text; end if;
    if public.v2_public_tarjeta_negocio(v_c->>'code', 'nopin1', v_b)->>'clave' = 'mal' then v_ok := v_ok + 1; else v_fallas := v_fallas || 'aceptó una clave mala'::text; end if;
    if public.v2_public_tarjeta_negocio(v_c->>'code', v_pin2, v_b)->>'registro' = 'no_disponible' then v_ok := v_ok + 1; else v_fallas := v_fallas || 'registró el beneficio de otra marca'::text; end if;
    if public.v2_public_tarjeta_negocio(v_c->>'code', v_pin, v_b)->>'registro' = 'ok' and public.v2_public_tarjeta_negocio(v_c->>'code', v_pin, v_b)->>'registro' = 'ok' then v_ok := v_ok + 1; else v_fallas := v_fallas || 'no registró'::text; end if;
    perform set_config('role', 'postgres', true);
    if (select count(*) from app.card_uses where benefit_id = v_b) = 1 then v_ok := v_ok + 1; else v_fallas := v_fallas || 'contó doble'::text; end if;
    update app.card_uses set used_at = greatest(now() - interval '3 minutes', date_trunc('month', now() at time zone 'America/Mexico_City') at time zone 'America/Mexico_City') where benefit_id = v_b returning id into v_u;
    if public.v2_public_tarjeta_negocio(v_c->>'code', v_pin, v_b)->>'registro' = 'limite' then v_ok := v_ok + 1; else v_fallas := v_fallas || 'pasó del límite'::text; end if;
    -- 5. Anular pide motivo, no borra y devuelve el uso.
    perform set_config('request.jwt.claims', json_build_object('sub', v_pres, 'role', 'authenticated')::text, true); perform set_config('role', 'authenticated', true);
    begin perform public.v2_tarjeta_anula(v_org, v_u, ''); v_fallas := v_fallas || 'anuló sin motivo'::text; exception when others then v_ok := v_ok + 1; end;
    perform public.v2_tarjeta_anula(v_org, v_u, 'Se registró por error');
    v_r := public.v2_tarjetas(v_org);
    if exists (select 1 from jsonb_array_elements(v_r->'uses') x where x->>'id' = v_u::text and x->>'voidReason' = 'Se registró por error') and public.v2_tarjeta_usos_marca(v_org, v_s) = '[]'::jsonb then v_ok := v_ok + 1; else v_fallas := v_fallas || 'anular borró o siguió contando'::text; end if;
    -- 6. Pausarlo lo quita de la tarjeta y queda en el historial con quién lo hizo.
    perform public.v2_tarjeta_beneficio(v_org, v_b, v_s, 'Diez por ciento', null, null, null, null, 1, false);
    if exists (select 1 from jsonb_array_elements(public.v2_tarjetas(v_org)->'log') x where x->>'type' = 'card_benefit.paused' and x->>'actor' <> '') and not exists (select 1 from jsonb_array_elements(public.v2_public_tarjeta(v_c->>'token')->'beneficios') x where x->>'titulo' = 'Diez por ciento') then v_ok := v_ok + 1; else v_fallas := v_fallas || 'pausar no se anotó'::text; end if;
    begin perform public.v2_tarjeta_beneficio(v_org, v_b, v_s2, 'Diez por ciento', null, null, null, null, 1, true); v_fallas := v_fallas || 'cambió de marca'::text; exception when others then v_ok := v_ok + 1; end;
    -- 7. Liga nueva: la anterior deja de abrir.
    perform public.v2_tarjeta_renueva(v_org, (v_c->>'id')::uuid);
    if public.v2_public_tarjeta(v_c->>'token')->>'estado' = 'no_valida' and public.v2_public_tarjeta_negocio(v_c->>'code')->>'estado' = 'no_valida' then v_ok := v_ok + 1; else v_fallas := v_fallas || 'la liga vieja sirve'::text; end if;
    -- 8. Diez claves malas cierran esa tarjeta aunque llegue la buena; sin jugador activo, vence.
    perform set_config('role', 'postgres', true);
    for i in 1..10 loop perform public.v2_public_tarjeta_negocio((select code from app.family_cards where id = (v_c->>'id')::uuid), 'x', null); end loop;
    if public.v2_public_tarjeta_negocio((select code from app.family_cards where id = (v_c->>'id')::uuid), v_pin2, null)->>'clave' = 'espera' then v_ok := v_ok + 1; else v_fallas := v_fallas || 'no frenó las claves'::text; end if;
    delete from app.player_guardians where guardian_id = (select guardian_id from app.family_cards where id = (v_c->>'id')::uuid);
    v_r := public.v2_public_tarjeta((select token from app.family_cards where id = (v_c->>'id')::uuid));
    if v_r->>'estado' = 'vencida' and v_r->>'codigo' is null then v_ok := v_ok + 1; else v_fallas := v_fallas || 'siguió vigente'::text; end if;
    raise exception 'REVERTIR';
  exception when others then if sqlerrm <> 'REVERTIR' then raise; end if;
  end;
  perform set_config('role', 'postgres', true);
  if array_length(v_fallas, 1) > 0 then raise exception 'PRUEBA FALLÓ · %', array_to_string(v_fallas, ' | '); end if;
  if v_ok <> 21 then raise exception 'PRUEBA FALLÓ · pasaron % de 21', v_ok; end if;
  raise notice 'PRUEBA OK · 21';
end $$;
