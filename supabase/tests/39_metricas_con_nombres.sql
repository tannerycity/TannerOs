-- Prueba 39 · PERMISOS · NO ESCRIBE
--
-- h198: los nombres detrás de las gráficas sólo llegan a quien puede verlos, y
-- cada lista cuadra con el número de su gráfica.
do $$
declare v_org uuid := '3776f3a6-8c3d-4f46-bd03-5f1e59deb6f8'; v_pres uuid; v_otro uuid; v_r jsonb; v_s jsonb; v_hoy date := private.hoy_mx(); v_ok int := 0; v_fallas text[] := '{}';
begin
  select m.user_id into v_pres from public.organization_memberships m join public.profiles p on p.user_id = m.user_id and p.active where m.organization_id = v_org and m.active and m.role = 'Presidencia' limit 1;
  select m.user_id into v_otro from public.organization_memberships m where m.organization_id = v_org and m.active and m.role = 'Formadores' limit 1;
  begin
    perform set_config('request.jwt.claims', '{"role":"anon"}', true); perform set_config('role', 'anon', true);
    begin perform public.v2_staff_dias(v_org, 28); v_fallas := v_fallas || 'anónimo vio al staff'::text; exception when others then v_ok := v_ok + 1; end;
    begin perform public.v2_metricas_quienes(v_org, v_hoy - 28); v_fallas := v_fallas || 'anónimo vio nombres'::text; exception when others then v_ok := v_ok + 1; end;
    perform set_config('request.jwt.claims', json_build_object('sub', v_otro, 'role', 'authenticated')::text, true); perform set_config('role', 'authenticated', true);
    begin perform public.v2_staff_dias(v_org, 28); v_fallas := v_fallas || 'un formador vio al staff'::text; exception when others then v_ok := v_ok + 1; end;
    begin perform public.v2_metricas_quienes(v_org, v_hoy - 28); v_fallas := v_fallas || 'un formador vio nombres'::text; exception when others then v_ok := v_ok + 1; end;
    perform set_config('request.jwt.claims', json_build_object('sub', v_pres, 'role', 'authenticated')::text, true);
    v_r := public.v2_metricas_quienes(v_org, v_hoy - 28); v_s := public.v2_bi_serie(v_org, v_hoy - 28, v_hoy);
    if jsonb_array_length(v_r->'prospectos') = (select coalesce(sum((x->>'n')::int), 0) from jsonb_array_elements(v_s->'prospectos') x) then v_ok := v_ok + 1; else v_fallas := v_fallas || 'prospectos no cuadra'::text; end if;
    if jsonb_array_length(v_r->'inscritos') = (select coalesce(sum((x->>'n')::int), 0) from jsonb_array_elements(v_s->'inscripciones') x) then v_ok := v_ok + 1; else v_fallas := v_fallas || 'inscritos no cuadra'::text; end if;
    if (select count(*) from jsonb_array_elements(v_r->'prospectos') x where (x->>'formulario')::boolean and (x->>'dia')::date > v_hoy - 28) = (public.v2_registro_a_cancha(v_org, 28)->>'registros')::int then v_ok := v_ok + 1; else v_fallas := v_fallas || 'registros no cuadra'::text; end if;
    if not exists (select 1 from jsonb_array_elements(v_r->'prospectos') x, jsonb_object_keys(x) k where k not in ('nombre','dia','canal','estado','formulario','vino','inscrito')) and jsonb_typeof(public.v2_staff_dias(v_org, 28)->'filas') = 'array' then v_ok := v_ok + 1; else v_fallas := v_fallas || 'llegó un dato de más'::text; end if;
    raise exception using errcode = 'P0099';
  exception when sqlstate 'P0099' then null; end;
  if array_length(v_fallas, 1) > 0 then raise exception 'PRUEBA FALLÓ · %', array_to_string(v_fallas, ' | '); end if;
  if v_ok <> 8 then raise exception 'PRUEBA FALLÓ · pasaron % de 8', v_ok; end if;
  raise notice 'PRUEBA OK · 8 revisiones';
end $$;
