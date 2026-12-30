-- Prueba 43 · FASE D · EVENTOS DEL CLUB FRENTE A LOS ENTRENAMIENTOS
--
-- El daño que evita: que un profe programe un entreno ordinario en un día sin
-- entreno sin que nadie lo autorice; que una suspensión de una categoría frene
-- a las demás; que el inicio o fin de temporada se vuelva suspensión; o que un
-- evento que cambia no avise a quien ya tenía sesión ese día.
--
-- Cómo lo prueba (todo se deshace al final):
--   1. Un día sin nada: 'none'. Un evento que modifica: 'modified'.
--   2. Una suspensión sólo de una categoría: la otra sigue 'none'.
--   3. Crear una sesión ordinaria ese día suspendido truena; con una sesión
--      extra autorizada por Dirección, sí se puede.
--   4. Un evento nuevo que suspende un día con sesión programada avisa a su
--      responsable, una sola vez, y la sesión no se mueve.

do $$
declare
  v_org uuid; v_pres uuid; c1 uuid; c2 uuid; v_dia date := (now() + interval '500 days')::date; v_ok boolean; v_sid uuid;
  v_ev uuid; v_ini timestamptz; n int;
begin
  select m.organization_id, m.user_id into v_org, v_pres from public.organization_memberships m
   where m.active and m.role = 'Presidencia' limit 1;
  select id into c1 from app.categories where organization_id = v_org and status = 'active' order by sort_order limit 1;
  select id into c2 from app.categories where organization_id = v_org and status = 'active' and id <> c1 order by sort_order limit 1;
  if c2 is null then raise exception 'PRUEBA FALLÓ: hacen falta dos categorías'; end if;

  -- 1)
  if exists (select 1 from app.schedule_exceptions where organization_id = v_org and date = v_dia and voided_at is null) then
    v_dia := v_dia + 1; end if;
  if private.training_impact_for(v_org, v_dia, c1)->>'level' <> 'none' then raise exception 'PRUEBA FALLÓ: un día sin nada no es "none"'; end if;
  insert into app.club_events(organization_id, title, starts_at, event_type, visibility, training_impact, all_day)
  values (v_org, 'Prueba 43 modifica', (v_dia + time '12:00') at time zone 'America/Mexico_City', 'institutional', 'staff', 'modified', true);
  if private.training_impact_for(v_org, v_dia, c1)->>'level' <> 'modified' then raise exception 'PRUEBA FALLÓ: el evento no marca "modified"'; end if;

  -- 2) y 3)
  insert into app.schedule_exceptions(organization_id, category_id, date, kind, reason, created_by)
  values (v_org, c1, v_dia + 1, 'cancelacion', 'Prueba 43', v_pres);
  if private.training_impact_for(v_org, v_dia + 1, c2)->>'level' <> 'none' then raise exception 'PRUEBA FALLÓ: la suspensión de una categoría frena a otra'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', v_pres, 'role','authenticated')::text, true);
  perform set_config('role','authenticated', true);
  v_ini := ((v_dia + 1) + time '17:00') at time zone 'America/Mexico_City';
  v_ok := false;
  begin perform public.v2_create_attendance_session(v_org, c1, v_ini, v_ini + interval '90 minutes', null, null);
  exception when others then v_ok := sqlerrm like 'Ese día no hay entrenamiento%'; end;
  if not v_ok then raise exception 'PRUEBA FALLÓ: se programó un entreno ordinario en un día suspendido'; end if;
  perform public.v2_create_attendance_session(v_org, c2, v_ini, v_ini + interval '90 minutes', null, null);  -- la otra, normal
  perform set_config('role','postgres', true);
  insert into app.schedule_exceptions(organization_id, category_id, date, kind, new_start, new_end, reason, authorized_by, created_by)
  values (v_org, c1, v_dia + 1, 'sesion_extra', '17:00', '18:30', 'Prueba 43 autorizada', v_pres, v_pres);
  perform set_config('role','authenticated', true);
  perform public.v2_create_attendance_session(v_org, c1, v_ini, v_ini + interval '90 minutes', null, null);
  perform set_config('role','postgres', true);

  -- 4)
  v_ini := now() + interval '2 days';
  insert into app.sessions(organization_id, session_type, category_id, starts_at, ends_at, responsible_user_id, title, status)
  values (v_org, 'training', c2, v_ini, v_ini + interval '90 minutes', v_pres, 'Prueba 43', 'scheduled') returning id into v_sid;
  insert into app.club_events(organization_id, title, starts_at, event_type, visibility, training_impact, all_day)
  values (v_org, 'Prueba 43 suspende', v_ini, 'institutional', 'staff', 'suspended', true) returning id into v_ev;
  update app.club_events set description = 'otro texto' where id = v_ev;
  select count(*) into n from app.announcements where source = 'conflicto_evento' and source_id = v_ev;
  if n <> 1 then raise exception 'PRUEBA FALLÓ: se esperaba un aviso de conflicto y hubo %', n; end if;
  if not exists (select 1 from app.sessions where id = v_sid and starts_at = v_ini and status = 'scheduled') then
    raise exception 'PRUEBA FALLÓ: la sesión se movió o cambió sola'; end if;

  raise exception 'PRUEBA OK (se deshace): avisa, frena el día suspendido salvo sesión extra y no mueve sesiones';
exception when others then
  if sqlerrm like 'PRUEBA OK%' then raise notice '%', sqlerrm; else raise; end if;
end $$;
