-- Prueba 27 · PERMISOS + FLUJO · ESCRIBE Y SE REVIERTE
--
-- h172: cualquier profe apunta a un niño que llegó a la cancha y cae en
-- Fichajes, sin que el profe pueda ver Fichajes. Taquilla y anónimos no.

do $$
declare
  v_org uuid := '3776f3a6-8c3d-4f46-bd03-5f1e59deb6f8';
  v_u uuid; v_rol text; v_r jsonb; v_r2 jsonb; v_n int; v_p record; v_ok int := 0; v_fallas text[] := '{}'; v_hizo int := 0;
  v_nace date := ((now() at time zone 'America/Mexico_City')::date - interval '8 years 3 days')::date;
begin
  begin
    foreach v_rol in array array['Formadores','Academia','Scouting','Dirección deportiva','Presidencia'] loop
      select m.user_id into v_u from public.organization_memberships m join public.profiles p on p.user_id = m.user_id and p.active
        where m.organization_id = v_org and m.active and m.role = v_rol order by m.user_id limit 1;
      if v_u is null then v_fallas := v_fallas || ('no hay nadie de ' || v_rol); continue; end if;
      perform set_config('request.jwt.claims', json_build_object('sub', v_u, 'role', 'authenticated')::text, true);
      perform set_config('role', 'authenticated', true);
      v_r := public.v2_walk_in_prospect(v_org, 'Prueba', 'Cancha ' || v_rol, v_nace, v_rol = 'Academia', 'Papá Prueba', '477 123 4567', true, '2026-08-19-v1');
      perform set_config('role', 'postgres', true);
      if (v_r->>'already')::boolean = false and v_r->>'category' = 'T10' then v_ok := v_ok + 1; else v_fallas := v_fallas || (v_rol || ': ' || v_r::text); end if;
    end loop;
    select * into v_p from app.prospects where organization_id = v_org and last_name = 'Cancha Academia';
    if v_p.registration_type = 'goalkeeper' and v_p.phone = '+524771234567' and v_p.status = 'new' and v_p.data_consent and not v_p.image_consent and v_p.notes like 'Lo apuntó % en la cancha.'
      then v_ok := v_ok + 1; else v_fallas := v_fallas || 'no guardó bien al portero'::text; end if;
    select count(*) into v_n from app.announcements where source = 'prospect_walk_in' and source_id = v_p.id and audience_type = 'user';
    -- h201: un aviso por persona, a toda Presidencia y Dirección deportiva.
    if v_n = (select count(*) from public.organization_memberships m where m.organization_id = v_org and m.active and m.role in ('Presidencia','Dirección deportiva')) then v_ok := v_ok + 1; else v_fallas := v_fallas || ('avisos: ' || v_n); end if;

    -- Dos veces el mismo niño, escrito distinto: uno solo y sin repetir aviso.
    select m.user_id into v_u from public.organization_memberships m where m.organization_id = v_org and m.active and m.role = 'Academia' order by m.user_id limit 1;
    perform set_config('request.jwt.claims', json_build_object('sub', v_u, 'role', 'authenticated')::text, true);
    perform set_config('role', 'authenticated', true);
    v_r2 := public.v2_walk_in_prospect(v_org, ' PRUEBA ', 'cancha  academia', v_nace, false, 'Otra', '4777654321', true, '2026-08-19-v1');
    if (v_r2->>'already')::boolean and (v_r2->>'id')::uuid = v_p.id then v_ok := v_ok + 1; else v_fallas := v_fallas || 'lo duplicó'::text; end if;
    -- El profe apunta, pero no ve Fichajes.
    begin perform * from public.v2_prospects(v_org, null); v_fallas := v_fallas || 'vio Fichajes sin permiso'::text; exception when others then v_ok := v_ok + 1; end;
    -- Datos malos.
    begin perform public.v2_walk_in_prospect(v_org, 'Prueba', 'Sin permiso', v_nace, false, 'Papá', '4771234567', false, '2026-08-19-v1'); v_fallas := v_fallas || 'aceptó sin acuerdo del papá'::text; exception when others then v_hizo := v_hizo + 1; end;
    begin perform public.v2_walk_in_prospect(v_org, 'Prueba', 'Mal cel', v_nace, false, 'Papá', '12345', true, '2026-08-19-v1'); v_fallas := v_fallas || 'aceptó un celular malo'::text; exception when others then if sqlerrm like 'Revisa el celular%' then v_hizo := v_hizo + 1; else v_fallas := v_fallas || sqlerrm; end if; end;
    begin perform public.v2_walk_in_prospect(v_org, 'Prueba', 'Futuro', current_date + 5, false, 'Papá', '4771234567', true, '2026-08-19-v1'); v_fallas := v_fallas || 'aceptó una fecha futura'::text; exception when others then v_hizo := v_hizo + 1; end;
    if v_hizo = 3 then v_ok := v_ok + 1; end if;
    -- Otro club, Taquilla y anónimo: no.
    v_hizo := 0;
    begin perform public.v2_walk_in_prospect(gen_random_uuid(), 'Prueba', 'Otro club', v_nace, false, 'Papá', '4771234567', true, '2026-08-19-v1'); v_fallas := v_fallas || 'entró a otro club'::text; exception when others then v_hizo := v_hizo + 1; end;
    perform set_config('role', 'postgres', true);
    select m.user_id into v_u from public.organization_memberships m where m.organization_id = v_org and m.active and m.role = 'Taquilla' order by m.user_id limit 1;
    perform set_config('request.jwt.claims', json_build_object('sub', v_u, 'role', 'authenticated')::text, true);
    perform set_config('role', 'authenticated', true);
    begin perform public.v2_walk_in_prospect(v_org, 'Prueba', 'Taquilla', v_nace, false, 'Papá', '4771234567', true, '2026-08-19-v1'); v_fallas := v_fallas || 'Taquilla pudo'::text; exception when others then v_hizo := v_hizo + 1; end;
    perform set_config('role', 'anon', true);
    begin perform public.v2_walk_in_prospect(v_org, 'Prueba', 'Anon', v_nace, false, 'Papá', '4771234567', true, '2026-08-19-v1'); v_fallas := v_fallas || 'anónimo pudo'::text; exception when others then v_hizo := v_hizo + 1; end;
    perform set_config('role', 'postgres', true);
    if v_hizo = 3 then v_ok := v_ok + 1; end if;
    raise exception 'revierte';
  exception when others then
    perform set_config('role', 'postgres', true);
    if sqlerrm <> 'revierte' then v_fallas := v_fallas || sqlerrm; end if;
  end;
  if cardinality(v_fallas) > 0 or v_ok <> 11 then raise exception 'PRUEBA 27 FALLÓ (% de 11): %', v_ok, v_fallas; end if;
  raise notice 'PRUEBA 27 OK · 11 revisiones';
end $$;
