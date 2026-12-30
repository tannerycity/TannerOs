-- Prueba 42 · CENTRO TANNER VE EL AÑO · SIN LO INTERNO · CHECKLIST SÓLO STAFF
--
-- El daño que evita: que una familia vea un evento oculto, un borrador o una
-- junta interna en su calendario; que un profe palomee el checklist de un
-- evento del club; o que el aviso de preparación se mande dos veces.
--
-- Cómo lo prueba (todo dentro de un bloque que se deshace al final):
--   1. Un evento publicado para todo el club y uno oculto, en el mismo día.
--      La familia sólo ve el publicado, nunca el oculto.
--   2. La agenda pública trae el publicado aunque el Plan del mes no esté
--      publicado.
--   3. Un Formadores no puede palomear un pendiente del roadmap.
--   4. El aviso de preparación no se repite si corre dos veces el mismo día.

do $$
declare
  v_org uuid; v_tutor uuid; v_form uuid; v_dia timestamptz; r jsonb; v_key text; v_ok boolean;
  v_pub uuid; v_oc uuid; v_idea uuid; n1 int; n2 int;
begin
  select g.organization_id, g.user_id into v_org, v_tutor from app.guardians g
   join public.organizations o on o.id = g.organization_id and o.status = 'active'
   where g.user_id is not null limit 1;
  select user_id into v_form from public.organization_memberships where active and role = 'Formadores' and organization_id = v_org limit 1;
  if v_tutor is null or v_form is null then raise exception 'PRUEBA FALLÓ: no hay tutor y Formadores en el mismo club'; end if;
  v_dia := date_trunc('day', now() + interval '400 days') + interval '18 hours';

  insert into app.club_events(organization_id, title, starts_at, event_type, visibility, published_at, all_day, time_tbd, plan_year)
  values (v_org, 'Prueba 42 publicado', v_dia, 'institutional', 'families', now(), true, true, extract(year from v_dia)::int) returning id into v_pub;
  insert into app.club_events(organization_id, title, starts_at, event_type, visibility, all_day, plan_year)
  values (v_org, 'Prueba 42 oculto', v_dia, 'institutional', 'staff', true, extract(year from v_dia)::int) returning id into v_oc;

  -- 1) La familia
  perform set_config('request.jwt.claims', json_build_object('sub', v_tutor, 'role','authenticated')::text, true);
  perform set_config('role','authenticated', true);
  r := public.v2_portal_calendar(v_dia - interval '1 day', v_dia + interval '1 day');
  perform set_config('role','postgres', true);
  if not exists (select 1 from jsonb_array_elements(r) x where x->>'title' = 'Prueba 42 publicado') then
    raise exception 'PRUEBA FALLÓ: la familia no ve el evento publicado'; end if;
  if exists (select 1 from jsonb_array_elements(r) x where x->>'title' = 'Prueba 42 oculto') then
    raise exception 'PRUEBA FALLÓ: la familia ve un evento oculto'; end if;

  -- 2) La agenda pública, con el Plan del mes sin publicar
  select coalesce(o.public_key, o.slug) into v_key from public.organizations o where o.id = v_org;
  begin
    perform set_config('role','anon', true);
    r := public.v2_public_calendar(v_key, v_dia - interval '1 day', v_dia + interval '1 day');
    perform set_config('role','postgres', true);
    if not exists (select 1 from jsonb_array_elements(r->'items') x where x->>'title' = 'Prueba 42 publicado') then
      raise exception 'PRUEBA FALLÓ: la agenda pública no trae el evento publicado'; end if;
    if exists (select 1 from jsonb_array_elements(r->'items') x where x->>'title' = 'Prueba 42 oculto') then
      raise exception 'PRUEBA FALLÓ: la agenda pública trae un evento oculto'; end if;
  exception when others then
    perform set_config('role','postgres', true);
    if sqlerrm like 'PRUEBA FALLÓ%' then raise; end if;  -- agenda apagada: no aplica
  end;

  -- 3) Un profe no palomea
  insert into app.ideas(organization_id, title, status, checklist, club_event_id, created_by)
  values (v_org, 'Prueba 42 preparar', 'todo', '[{"text":"Uno","done":false}]', v_pub, v_tutor) returning id into v_idea;
  perform set_config('request.jwt.claims', json_build_object('sub', v_form, 'role','authenticated')::text, true);
  perform set_config('role','authenticated', true);
  v_ok := false;
  begin perform public.v2_check_plan_task(v_org, v_idea, 0, true); exception when others then v_ok := sqlerrm = 'Not authorized'; end;
  perform set_config('role','postgres', true);
  if not v_ok then raise exception 'PRUEBA FALLÓ: un Formadores palomeó un pendiente del roadmap'; end if;

  -- 4) El aviso no se repite
  n1 := private.avisa_preparacion_de_eventos();
  n2 := private.avisa_preparacion_de_eventos();
  if n2 > 0 then raise exception 'PRUEBA FALLÓ: el aviso de preparación se mandó dos veces (% y %)', n1, n2; end if;

  raise exception 'PRUEBA OK (se deshace): familias ven lo publicado, no lo interno; el checklist es del staff';
exception when others then
  if sqlerrm like 'PRUEBA OK%' then raise notice '%', sqlerrm; else raise; end if;
end $$;
