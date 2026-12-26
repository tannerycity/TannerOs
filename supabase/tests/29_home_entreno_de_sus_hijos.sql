-- Prueba 29 · PERMISOS + FLUJO · ESCRIBE Y SE REVIERTE (correr en un ambiente aparte)
--
-- h174: al papá, Home sólo le enseña las categorías de sus hijos; los toques
-- por marca sólo cuentan si la marca sale en Home; la liga sólo acepta https.
do $$
declare
  v_org uuid := '3776f3a6-8c3d-4f46-bd03-5f1e59deb6f8'; v_slug text; v_pres uuid; v_papa uuid := gen_random_uuid(); v_otro uuid := gen_random_uuid();
  v_g uuid; v_p uuid; v_c1 uuid; v_c2 uuid; v_n1 text; v_n2 text; v_sp uuid; v_r jsonb; v_n int; v_ok int := 0; v_fallas text[] := '{}'; v_hoy date := private.hoy_mx();
begin
  select slug into v_slug from public.organizations where id = v_org;
  select m.user_id into v_pres from public.organization_memberships m where m.organization_id = v_org and m.active and m.role = 'Presidencia' limit 1;
  select id, name into v_c1, v_n1 from app.categories where organization_id = v_org and status = 'active' order by sort_order, name limit 1;
  select id, name into v_c2, v_n2 from app.categories where organization_id = v_org and status = 'active' and id <> v_c1 order by sort_order, name limit 1;
  begin
    insert into app.guardians(organization_id, first_name, last_name, user_id) values (v_org, 'Papá', 'Prueba', v_papa) returning id into v_g;
    insert into app.players(organization_id, first_name, last_name, status) values (v_org, 'NiñoPrueba', 'X', 'active') returning id into v_p;
    insert into app.player_guardians(organization_id, player_id, guardian_id) values (v_org, v_p, v_g);
    insert into app.player_enrollments(organization_id, player_id, category_id, status, starts_on) values (v_org, v_p, v_c1, 'active', v_hoy - 10);
    delete from app.sessions where organization_id = v_org and starts_at between now() and now() + interval '8 days';
    insert into app.sessions(organization_id, category_id, session_type, status, starts_at, ends_at) values
      (v_org, v_c2, 'training', 'scheduled', now() + interval '1 minute', now() + interval '1 hour'),
      (v_org, v_c1, 'training', 'scheduled', now() + interval '1 minute', now() + interval '1 hour');
    insert into app.calendar_month_plans(organization_id, month, status) values
      (v_org, date_trunc('month', v_hoy)::date, 'published'), (v_org, (date_trunc('month', v_hoy) + interval '1 month')::date, 'published')
      on conflict (organization_id, month) do update set status = 'published';
    -- 1. Sólo su categoría, y sin el nombre del niño.
    perform set_config('request.jwt.claims', json_build_object('sub', v_papa, 'role', 'authenticated')::text, true); perform set_config('role', 'authenticated', true);
    v_r := public.v2_portal_entreno();
    if v_r#>'{0,bloques,0,categorias}' = jsonb_build_array(v_n1) and jsonb_array_length(v_r) = 1 and v_r::text !~ 'NiñoPrueba' then v_ok := v_ok + 1; else v_fallas := v_fallas || ('entreno: ' || coalesce(v_r::text, 'nulo')); end if;
    -- 2. Una sesión que no es familia no recibe nada; un papá no pone ligas.
    begin perform public.v2_set_sponsor_web(v_org, gen_random_uuid(), 'https://x.mx'); v_fallas := v_fallas || 'un papá cambió una liga'::text; exception when others then if sqlerrm = 'Not authorized' then v_ok := v_ok + 1; else v_fallas := v_fallas || sqlerrm; end if; end;
    perform set_config('request.jwt.claims', json_build_object('sub', v_otro, 'role', 'authenticated')::text, true);
    if public.v2_portal_entreno() is null then v_ok := v_ok + 1; else v_fallas := v_fallas || 'alguien ajeno recibió entrenamientos'::text; end if;
    perform set_config('role', 'anon', true);
    begin perform public.v2_portal_entreno(); v_fallas := v_fallas || 'anónimo entró a v2_portal_entreno'::text; exception when insufficient_privilege then v_ok := v_ok + 1; end;
    -- 3. Mes en borrador: nada. El público general ve las dos categorías.
    perform set_config('role', 'postgres', true);
    if public.v2_public_home(v_slug)#>>'{entreno,bloques}' ~ v_n1 and public.v2_public_home(v_slug)#>>'{entreno,bloques}' ~ v_n2 then v_ok := v_ok + 1; else v_fallas := v_fallas || 'el público no vio las dos'::text; end if;
    update app.calendar_month_plans set status = 'draft' where organization_id = v_org;
    perform set_config('request.jwt.claims', json_build_object('sub', v_papa, 'role', 'authenticated')::text, true);
    if public.v2_portal_entreno() is null then v_ok := v_ok + 1; else v_fallas := v_fallas || 'el papá vio un mes en borrador'::text; end if;
    -- 4. La liga: https sí; javascript y http no.
    insert into app.sponsors(organization_id, name) values (v_org, 'Marca Prueba 29') returning id into v_sp;
    perform set_config('request.jwt.claims', json_build_object('sub', v_pres, 'role', 'authenticated')::text, true); perform set_config('role', 'authenticated', true);
    begin perform public.v2_set_sponsor_web(v_org, v_sp, 'javascript:alert(1)'); v_fallas := v_fallas || 'aceptó javascript:'::text; exception when others then v_ok := v_ok + 1; end;
    begin perform public.v2_set_sponsor_web(v_org, v_sp, 'http://marca.mx'); v_fallas := v_fallas || 'aceptó http'::text; exception when others then v_ok := v_ok + 1; end;
    perform public.v2_set_sponsor_web(v_org, v_sp, 'https://marca.mx/hola');
    if public.v2_sponsor_admin(v_org)->'sponsorWebs'->>v_sp::text = 'https://marca.mx/hola' then v_ok := v_ok + 1; else v_fallas := v_fallas || 'no guardó la liga'::text; end if;
    -- 5. Los toques por marca: sólo si sale en Home.
    perform set_config('role', 'anon', true);
    perform public.v2_public_home_toque(v_slug, 'marca:' || v_sp, 'web', 'sin_sesion');
    perform set_config('role', 'postgres', true);
    select count(*) into v_n from app.home_daily where evento = 'marca:' || v_sp;
    insert into app.sponsor_agreements(organization_id, sponsor_id, status) values (v_org, v_sp, 'active');
    update app.sponsors set logo_path = 'organizations/' || v_org || '/sponsors/logos/' || v_sp || '/logo-1790000000000.png' where id = v_sp;
    perform public.v2_public_home_toque(v_slug, 'marca:' || v_sp, 'web', 'sin_sesion');
    perform public.v2_public_home_toque(v_slug, 'marca:no-es-un-id', 'web', 'sin_sesion');
    perform set_config('role', 'authenticated', true);
    v_r := public.v2_home_marcas(v_org, 7);
    if v_n = 0 and exists (select 1 from jsonb_array_elements(v_r) m where m->>'nombre' = 'Marca Prueba 29' and (m->>'total')::int = 1) then v_ok := v_ok + 1; else v_fallas := v_fallas || ('marcas: ' || v_r::text); end if;
    raise exception 'REVIERTE';
  exception when others then
    if sqlerrm <> 'REVIERTE' then v_fallas := v_fallas || ('Reventó: ' || sqlerrm); end if;
  end;
  perform set_config('role', 'postgres', true);
  if cardinality(v_fallas) > 0 or v_ok <> 10 then raise exception 'PRUEBA 29 FALLÓ (% de 10): %', v_ok, v_fallas; end if;
  raise notice 'PRUEBA 29 OK · 10 comprobaciones';
end $$;
