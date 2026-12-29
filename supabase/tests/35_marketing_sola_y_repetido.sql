-- Prueba 35 · PERMISOS + FLUJO · ESCRIBE Y SE REVIERTE
--
-- Alguien con rol Marketing hace todo sin Presidencia, y el segundo escaneo seguido
-- de la misma tarjeta se marca como repetido (h189).

do $$
declare
  v_org uuid := '3776f3a6-8c3d-4f46-bd03-5f1e59deb6f8';
  v_u uuid; v_s uuid; v_b uuid; v_r jsonb; v_c jsonb; v_tok text; v_ok int := 0; v_usos int; v_fallas text[] := '{}';
begin
  -- Alguien que hoy no es de Marketing, con ese rol sólo durante la prueba.
  select m.user_id into v_u from public.organization_memberships m where m.organization_id = v_org and m.active and m.role = 'Formadores' order by m.user_id limit 1;
  if v_u is null then raise notice 'PRUEBA OMITIDA · falta un formador'; return; end if;
  begin
    update public.organization_memberships set role = 'Marketing' where organization_id = v_org and user_id = v_u;
    perform set_config('request.jwt.claims', json_build_object('sub', v_u, 'role', 'authenticated')::text, true); perform set_config('role', 'authenticated', true);
    -- 1. Marca, beneficio, escáner y tarjetas, sin Presidencia.
    v_s := public.v2_upsert_sponsor_admin(v_org, null, 'Heladería de Prueba', 'Convenio / beneficio', 'Ana', '4775551234', null, 'active', null, 'benefit_agreement', 'active', null, null, null, null);
    v_b := public.v2_tarjeta_beneficio(v_org, null, v_s, 'Helado gratis', null, null, null, null, 1, true, 'comida', 'siempre', 10);
    v_r := public.v2_tarjetas(v_org);
    select x->>'token' into v_tok from jsonb_array_elements(v_r->'brands') x where x->>'id' = v_s::text;
    select x into v_c from jsonb_array_elements(v_r->'cards') x where (x->>'valid')::boolean limit 1;
    if v_tok is not null and v_c is not null then v_ok := v_ok + 1; else v_fallas := v_fallas || 'Marketing no pudo sola'::text; end if;
    perform public.v2_tarjeta_enviada(v_org, (v_c->>'id')::uuid);
    -- 2. El segundo escaneo enseguida se marca como repetido y no cuenta.
    perform set_config('role', 'anon', true);
    v_r := public.v2_public_tarjeta_negocio(v_c->>'code', v_tok, v_b);
    if v_r->>'registro' = 'ok' and v_r->>'repetido' is null then v_ok := v_ok + 1; else v_fallas := v_fallas || 'el primero salió repetido'::text; end if;
    v_r := public.v2_public_tarjeta_negocio(v_c->>'code', v_tok, v_b);
    perform set_config('role', 'postgres', true); select count(*) into v_usos from app.card_uses u where u.sponsor_id = v_s and u.voided_at is null; perform set_config('role', 'anon', true);
    if (v_r->>'repetido')::boolean and v_usos = 1 then v_ok := v_ok + 1; else v_fallas := v_fallas || 'el segundo se ve como nuevo'::text; end if;
    -- 3. Corrige, apaga y cambia la liga por su cuenta.
    perform set_config('role', 'authenticated', true);
    perform public.v2_tarjeta_anula(v_org, (v_r->>'uso')::uuid, 'Prueba'); perform public.v2_tarjeta_beneficio(v_org, v_b, v_s, 'Helado gratis', null, null, null, null, 1, false); perform public.v2_tarjeta_clave(v_org, v_s);
    if public.v2_public_negocio(v_tok)->>'estado' = 'no_valida' then v_ok := v_ok + 1; else v_fallas := v_fallas || 'la liga vieja sirve'::text; end if;
    raise exception 'REVERTIR';
  exception when others then if sqlerrm <> 'REVERTIR' then raise; end if;
  end;
  perform set_config('role', 'postgres', true);
  if array_length(v_fallas, 1) > 0 then raise exception 'PRUEBA FALLÓ · %', array_to_string(v_fallas, ' | '); end if;
  if v_ok <> 4 then raise exception 'PRUEBA FALLÓ · pasaron % de 4', v_ok; end if;
  raise notice 'PRUEBA OK · 4';
end $$;
