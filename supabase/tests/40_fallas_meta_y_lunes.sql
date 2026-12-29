-- Prueba 40 · PERMISOS Y AVISO · SE REVIERTE SOLA
--
-- h199: el motivo de una falla se guarda limpio y sin quién; la meta la cambia
-- sólo Presidencia; el resumen sale los lunes, una vez, y cuadra con la gráfica.
-- Borra las suscripciones de avisos dentro de la prueba para que nadie reciba
-- nada en su celular; todo se revierte.
do $$
declare v_org uuid := '3776f3a6-8c3d-4f46-bd03-5f1e59deb6f8'; v_pres uuid; v_otro uuid; v_r jsonb; v_n int; v_hoy date := private.hoy_mx(); v_act int; v_alt int; v_txt text; v_lunes timestamptz; v_ok int := 0; v_f text[] := '{}';
begin
  select m.user_id into v_pres from public.organization_memberships m join public.profiles p on p.user_id = m.user_id and p.active where m.organization_id = v_org and m.active and m.role = 'Presidencia' limit 1;
  select m.user_id into v_otro from public.organization_memberships m where m.organization_id = v_org and m.active and m.role = 'Formadores' limit 1;
  select count(*) into v_act from app.players where organization_id = v_org and status = 'active' and archived_at is null;
  begin
    delete from app.push_subscriptions where organization_id = v_org; -- en la prueba no sale ningún aviso al celular
    delete from app.usage_errors where organization_id = v_org;
    v_txt := private.limpia_motivo('Juan "Pérez López" a@b.com https://x.mx/t?k=1 477 123 4567 11111111-1111-4111-8111-111111111111 fin');
    if v_txt !~ '(Pérez|@|https|4567|1111)' and v_txt ~ 'fin$' then v_ok := v_ok + 1; else v_f := v_f || ('motivo sin limpiar: ' || v_txt); end if;
    perform set_config('request.jwt.claims', '{"role":"anon"}', true); perform set_config('role', 'anon', true);
    begin perform public.v2_metas(v_org); v_f := v_f || 'anónimo vio la meta'::text; exception when others then v_ok := v_ok + 1; end;
    begin perform public.v2_usage_error(v_org, 'inicio', 'js', 'x'); v_f := v_f || 'anónimo escribió fallas'::text; exception when others then v_ok := v_ok + 1; end;
    perform set_config('request.jwt.claims', json_build_object('sub', v_otro, 'role', 'authenticated')::text, true); perform set_config('role', 'authenticated', true);
    begin perform public.v2_set_meta(v_org, 5); v_f := v_f || 'un formador cambió la meta'::text; exception when others then v_ok := v_ok + 1; end;
    begin perform public.v2_usage_errors(v_org, 28); v_f := v_f || 'un formador leyó fallas'::text; exception when others then v_ok := v_ok + 1; end;
    begin perform 1 from app.growth_goals; v_f := v_f || 'tabla abierta'::text; exception when others then v_ok := v_ok + 1; end;
    perform public.v2_usage_error(v_org, 'inicio', 'js', 'Falla de prueba', '/v2/x.js:12'); perform public.v2_usage_error(v_org, 'inicio', 'js', 'Falla de prueba', '/v2/x.js:12');
    perform public.v2_usage_error(v_org, 'nada', 'js', 'x'); perform public.v2_usage_error(v_org, 'inicio', 'otro', 'x'); perform public.v2_usage_error(v_org, 'inicio', 'red', 'Otra', 'javascript:alert(1)');
    perform set_config('request.jwt.claims', json_build_object('sub', v_pres, 'role', 'authenticated')::text, true);
    v_r := public.v2_usage_errors(v_org, 1);
    if jsonb_array_length(v_r) = 2 and exists (select 1 from jsonb_array_elements(v_r) x where x->>'reason' = 'Falla de prueba' and (x->>'times')::int = 2 and x->>'place' = '/v2/x.js:12') and v_r::text !~ 'javascript' then v_ok := v_ok + 1; else v_f := v_f || ('fallas: ' || v_r::text); end if;
    begin perform public.v2_set_meta(v_org, 0); v_f := v_f || 'aceptó meta 0'::text; exception when others then v_ok := v_ok + 1; end;
    begin perform public.v2_set_meta(v_org, 100, v_hoy); v_f := v_f || 'aceptó fecha de hoy'::text; exception when others then v_ok := v_ok + 1; end;
    perform public.v2_set_meta(v_org, 120, v_hoy + 90); v_r := public.v2_metas(v_org);
    if (v_r->>'meta')::int = 120 and (v_r->>'activos')::int = v_act and jsonb_array_length(v_r->'meses') = 6 and (v_r->>'edita')::boolean and (v_r->>'para')::date = v_hoy + 90 then v_ok := v_ok + 1; else v_f := v_f || ('metas: ' || v_r::text); end if;
    select coalesce(sum((x->>'n')::int), 0) into v_alt from jsonb_array_elements(public.v2_bi_serie(v_org, date_trunc('month', v_hoy)::date, v_hoy)->'inscripciones') x;
    if (v_r->'meses'->0->>'entraron')::int = v_alt then v_ok := v_ok + 1; else v_f := v_f || 'entraron no cuadra con la gráfica'::text; end if;
    perform set_config('role', 'postgres', true);
    v_lunes := ((v_hoy + (8 - extract(isodow from v_hoy)::int))::timestamp + interval '10 hours') at time zone 'America/Mexico_City';
    if private.avisa_lunes(v_lunes + interval '1 day') = 0 and private.avisa_lunes(v_lunes - interval '4 hours') = 0 then v_ok := v_ok + 1; else v_f := v_f || 'avisó fuera de lunes'::text; end if;
    v_n := private.avisa_lunes(v_lunes); update app.announcements set published_at = v_lunes where source = 'resumen_lunes';
    select title || ' / ' || body into v_txt from app.announcements where source = 'resumen_lunes' and organization_id = v_org;
    if v_n = 1 and private.avisa_lunes(v_lunes + interval '1 hour') = 0 and v_txt like 'Van ' || v_act || ' de 120 Tanners / La semana pasada: %Toca: %' then v_ok := v_ok + 1; else v_f := v_f || ('lunes: ' || coalesce(v_txt, 'nada')); end if;
    raise exception using errcode = 'P0099';
  exception when sqlstate 'P0099' then null; end;
  if array_length(v_f, 1) > 0 then raise exception 'PRUEBA FALLÓ · %', array_to_string(v_f, ' | '); end if;
  if v_ok <> 13 then raise exception 'PRUEBA FALLÓ · pasaron % de 13', v_ok; end if;
  raise notice 'PRUEBA OK · 13 revisiones';
end $$;
