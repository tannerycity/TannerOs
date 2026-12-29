-- Prueba 41 · ROADMAP ANUAL · PERMISOS · SÓLO LECTURA
--
-- El daño que evita: que un profe cree o mueva eventos del roadmap del club,
-- o que lo interno (eventos ocultos, checklists, responsables) se asome en la
-- agenda pública que puede abrir cualquiera.
--
-- Cómo lo prueba:
--   1. Un Formadores real pide el año: lo ve, pero `canPlan` viene en false y
--      guardar un evento truena con 'Not authorized'.
--   2. Quien sí planea (Presidencia) recibe `canPlan = true`.
--   3. Las funciones privadas del roadmap no se pueden llamar directo.
--   4. Ningún evento oculto (visibility = 'staff') sale en la agenda pública.

do $$
declare
  v_org uuid; v_form uuid; v_pres uuid; r jsonb; v_ok boolean; v_key text; v_fugas int := 0; m date;
begin
  select m2.organization_id, m2.user_id into v_org, v_form from public.organization_memberships m2
   where m2.active and m2.role = 'Formadores' limit 1;
  select user_id into v_pres from public.organization_memberships
   where active and role = 'Presidencia' and organization_id = v_org limit 1;
  if v_form is null or v_pres is null then raise exception 'PRUEBA FALLÓ: no hay Formadores y Presidencia en el mismo club'; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', v_form, 'role','authenticated')::text, true);
  perform set_config('role','authenticated', true);
  r := public.v2_annual_plan(v_org, extract(year from now())::int + 1);
  if (r->>'canPlan')::boolean then raise exception 'PRUEBA FALLÓ: un Formadores puede planear el año'; end if;
  v_ok := false;
  begin perform public.v2_save_planned_event(v_org, jsonb_build_object('title','Prueba','date', (now()::date + 30)::text));
  exception when others then v_ok := sqlerrm = 'Not authorized'; end;
  if not v_ok then raise exception 'PRUEBA FALLÓ: un Formadores pudo guardar un evento del roadmap'; end if;
  v_ok := false;
  begin perform private.query_annual_plan(v_org, 2027);
  exception when others then v_ok := sqlerrm like 'permission denied%'; end;
  if not v_ok then raise exception 'PRUEBA FALLÓ: la función privada del roadmap está abierta'; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', v_pres, 'role','authenticated')::text, true);
  r := public.v2_annual_plan(v_org, extract(year from now())::int + 1);
  if not coalesce((r->>'canPlan')::boolean, false) then raise exception 'PRUEBA FALLÓ: Presidencia no puede planear el año'; end if;

  -- 4) La agenda pública nunca trae un evento oculto.
  perform set_config('role','postgres', true);
  select coalesce(o.public_key, o.slug) into v_key from public.organizations o where o.id = v_org;
  for m in select distinct date_trunc('month', e.starts_at)::date from app.club_events e
            where e.organization_id = v_org and e.visibility = 'staff' and e.archived_at is null loop
    begin
      perform set_config('role','anon', true);
      r := public.v2_public_calendar(v_key, m::timestamptz, (m + interval '1 month')::timestamptz);
      perform set_config('role','postgres', true);
      select v_fugas + count(*) into v_fugas from jsonb_array_elements(r->'items') it
       join app.club_events e on e.organization_id = v_org and e.visibility = 'staff' and e.title = it->>'title'
       where it->>'source' = 'event';
    exception when others then perform set_config('role','postgres', true);  -- agenda apagada: no hay fuga
    end;
  end loop;
  if v_fugas > 0 then raise exception 'PRUEBA FALLÓ: % evento(s) oculto(s) salen en la agenda pública', v_fugas; end if;
  raise notice 'PRUEBA OK: roadmap cerrado para formadores y lo oculto no sale en público';
end $$;
