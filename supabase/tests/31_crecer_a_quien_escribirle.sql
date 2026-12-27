-- Prueba 31 · PERMISOS + FLUJO · ESCRIBE Y SE REVIERTE
--
-- h182: dos faltas seguidas le salen primero al profe en su lista y, a las 24
-- horas, al encargado de Crecer. Escribir la saca de la lista. El profe no ve
-- Crecer ni cambia al encargado, y el aviso del día sale una vez.

do $$
declare
  v_org uuid := '3776f3a6-8c3d-4f46-bd03-5f1e59deb6f8';
  v_pres uuid; v_profe uuid; v_r jsonb; v_n int; v_id uuid; v_ses uuid; v_pl uuid; v_ok int := 0; v_fallas text[] := '{}';
begin
  select m.user_id into v_pres from public.organization_memberships m where m.organization_id = v_org and m.active and m.role = 'Presidencia' order by m.user_id limit 1;
  select m.user_id into v_profe from public.organization_memberships m where m.organization_id = v_org and m.active and m.role = 'Formadores' order by m.user_id limit 1;
  if v_pres is null or v_profe is null then raise notice 'PRUEBA OMITIDA · faltan Presidencia y un formador'; return; end if;
  begin
    -- Un Tanner que vino y luego faltó dos veces; la segunda se acaba de registrar.
    select a.player_id, s.id into v_pl, v_ses from app.attendance_records a join app.sessions s on s.id = a.session_id join app.players p on p.id = a.player_id
      where a.organization_id = v_org and p.status = 'active' and p.pause_until is null and s.academy_id is null and s.status = 'completed'
        and private.tutor_para_escribir(v_org, p.id) is not null and cardinality(private.profes_de(v_org, s.category_id)) > 0
        and (select count(*) from app.attendance_records b where b.player_id = p.id) >= 3 order by s.starts_at desc, a.player_id limit 1;
    if v_pl is null then raise notice 'PRUEBA OMITIDA · no hay listas'; return; end if;
    delete from app.growth_contacts where player_id = v_pl;
    update app.attendance_records a set status = 'present' where a.player_id = v_pl;
    update app.sessions set starts_at = now() - interval '2 hours', ends_at = null where id = v_ses;
    update app.attendance_records a set status = 'absent', recorded_at = now() where a.player_id = v_pl and a.session_id = v_ses;
    if not exists (select 1 from private.tanners_que_faltan(v_org) f where f.player_id = v_pl and f.motivo = 'faltas') then v_ok := v_ok + 1; else v_fallas := v_fallas || 'salió con una sola falta'::text; end if;
    update app.attendance_records a set status = 'absent' where a.id = (select b.id from app.attendance_records b join app.sessions s on s.id = b.session_id
      where b.player_id = v_pl and b.session_id <> v_ses order by s.starts_at desc limit 1);

    -- 1. El profe la ve en su lista, no ve Crecer y no puede marcar sin su lista.
    perform set_config('request.jwt.claims', json_build_object('sub', v_profe, 'role', 'authenticated')::text, true);
    perform set_config('role', 'authenticated', true);
    v_r := public.v2_lista_faltan(v_org, v_ses);
    if exists (select 1 from jsonb_array_elements(v_r) x where x->>'id' = v_pl::text and (x->>'missed')::int >= 2 and x->'guardian'->>'phone' <> '') then v_ok := v_ok + 1; else v_fallas := v_fallas || 'el profe no la vio'::text; end if;
    begin perform public.v2_crecer(v_org); v_fallas := v_fallas || 'el profe vio Crecer'::text; exception when others then v_ok := v_ok + 1; end;
    begin perform public.v2_crecer_tanner(v_org, v_pl); v_fallas := v_fallas || 'el profe marcó sin lista'::text; exception when others then v_ok := v_ok + 1; end;
    begin perform public.v2_crecer_encargado(v_org, v_profe); v_fallas := v_fallas || 'el profe cambió al encargado'::text; exception when others then v_ok := v_ok + 1; end;
    -- 2. Primeras 24 horas: es del profe. Después, del encargado.
    perform set_config('request.jwt.claims', json_build_object('sub', v_pres, 'role', 'authenticated')::text, true);
    v_r := public.v2_crecer(v_org);
    if exists (select 1 from jsonb_array_elements(v_r->'tanners') x where x->>'id' = v_pl::text and (x->>'coachTurn')::boolean) then v_ok := v_ok + 1; else v_fallas := v_fallas || 'no le tocaba al profe'::text; end if;
    perform set_config('role', 'postgres', true);
    update app.attendance_records set recorded_at = now() - interval '25 hours' where player_id = v_pl and session_id = v_ses;
    perform set_config('role', 'authenticated', true);
    v_r := public.v2_crecer(v_org);
    if exists (select 1 from jsonb_array_elements(v_r->'tanners') x where x->>'id' = v_pl::text and not (x->>'coachTurn')::boolean) then v_ok := v_ok + 1; else v_fallas := v_fallas || 'no pasó al encargado'::text; end if;
    -- 3. El profe le escribe: sale de la lista y no se repite.
    perform set_config('request.jwt.claims', json_build_object('sub', v_profe, 'role', 'authenticated')::text, true);
    if public.v2_crecer_tanner(v_org, v_pl, v_ses) and not public.v2_crecer_tanner(v_org, v_pl, v_ses) then v_ok := v_ok + 1; else v_fallas := v_fallas || 'marcar del profe'::text; end if;
    -- 4. Registro: sale, se marca, ya no sale y queda para dentro de 3 días. Uno que no existe no truena.
    perform set_config('role', 'postgres', true);
    insert into app.prospects(organization_id, first_name, last_name, phone, guardian_name, status, source, referral_name)
      values (v_org, 'Zzprueba', 'Crecer', '4770000000', 'Tutora Prueba', 'new', 'public_form', 'Nadie Conocido Zz') returning id into v_id;
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_pres, 'role', 'authenticated')::text, true);
    v_r := public.v2_crecer(v_org);
    v_n := public.v2_crecer_registro(v_org, array[v_id, gen_random_uuid()]);
    if v_n = 1 and exists (select 1 from jsonb_array_elements(v_r->'registros') x where x->>'id' = v_id::text and x->>'step' = '1')
      and public.v2_crecer_registro(v_org, array[v_id]) = 0
      and (public.v2_crecer(v_org)->>'sentToday')::int = (v_r->>'sentToday')::int + 1 then v_ok := v_ok + 1; else v_fallas := v_fallas || 'registro'::text; end if;
    if exists (select 1 from jsonb_array_elements(v_r->'quienes') x where x->>'key' = 'nadie conocido zz' and x->>'phone' is null) then v_ok := v_ok + 1; else v_fallas := v_fallas || 'inventó un teléfono'::text; end if;
    -- 5. Encargado: sólo alguien de Marketing o Presidencia. Un aviso al día, no dos.
    begin perform public.v2_crecer_encargado(v_org, v_profe); v_fallas := v_fallas || 'aceptó a un profe'::text; exception when others then v_ok := v_ok + 1; end;
    perform public.v2_crecer_encargado(v_org, v_pres);
    perform set_config('role', 'postgres', true);
    delete from app.announcements where source = 'crecer_dia';
    perform private.avisa_crecer(); perform private.avisa_crecer();
    select count(*) into v_n from app.announcements where source = 'crecer_dia' and organization_id = v_org;
    if v_n = (case when extract(isodow from now() at time zone 'America/Mexico_City') <= 5 and extract(hour from now() at time zone 'America/Mexico_City') between 10 and 18 then 1 else 0 end)
      then v_ok := v_ok + 1; else v_fallas := v_fallas || ('avisos: ' || v_n); end if;
    raise exception 'REVIERTE';
  exception when others then if sqlerrm <> 'REVIERTE' then raise; end if;
  end;
  perform set_config('role', 'postgres', true);
  if cardinality(v_fallas) > 0 then raise exception 'PRUEBA FALLÓ · %', array_to_string(v_fallas, ' | '); end if;
  if v_ok <> 12 then raise exception 'PRUEBA FALLÓ · pasaron % de 12', v_ok; end if;
  raise notice 'PRUEBA OK · 12';
end $$;
