-- Prueba 28 · PERMISOS + FLUJO · ESCRIBE Y SE REVIERTE
--
-- h173: Home cuenta toques sin guardar personas, enseña el próximo
-- entrenamiento sólo si el mes está publicado y a los patrocinadores sólo con
-- convenio vigente y logo. Todo dentro de un bloque que se revierte solo.
do $$
declare
  v_org uuid := '3776f3a6-8c3d-4f46-bd03-5f1e59deb6f8'; v_slug text; v_pres uuid; v_sp uuid; v_r jsonb; v_a int; v_n int;
  v_ruta text; v_ok int := 0; v_fallas text[] := '{}'; v_hoy date := (now() at time zone 'America/Mexico_City')::date;
begin
  select slug into v_slug from public.organizations where id = v_org;
  select m.user_id into v_pres from public.organization_memberships m where m.organization_id = v_org and m.active and m.role = 'Presidencia' limit 1;
  begin
    select coalesce(sum(total), 0) into v_a from app.home_daily where organization_id = v_org and day = v_hoy;
    -- 1. Sin sesión cuenta; lo que no está en la lista, no.
    perform set_config('request.jwt.claims', '{"role":"anon"}', true); perform set_config('role', 'anon', true);
    perform public.v2_public_home_toque(v_slug, 'inscribir', 'celular', 'sin_sesion');
    perform public.v2_public_home_toque(v_slug, 'inscribir', 'celular', 'sin_sesion');
    perform public.v2_public_home_toque(v_slug, 'boton_inventado', 'celular', 'sin_sesion');
    perform public.v2_public_home_toque(v_slug, 'inscribir', 'reloj', 'sin_sesion');
    perform public.v2_public_home_toque(v_slug, 'inscribir', 'celular', 'Ana López');
    perform public.v2_public_home_toque('club-que-no-existe', 'inscribir', 'celular', 'sin_sesion');
    -- 2. Sin sesión no lee la tabla ni el resumen.
    begin perform 1 from app.home_daily; v_fallas := v_fallas || 'anónimo leyó la tabla'::text; exception when insufficient_privilege then v_ok := v_ok + 1; end;
    begin perform public.v2_home_resumen(v_org, 7); v_fallas := v_fallas || 'anónimo vio el resumen'::text; exception when others then v_ok := v_ok + 1; end;
    perform set_config('role', 'postgres', true);
    select coalesce(sum(total), 0) - v_a into v_n from app.home_daily where organization_id = v_org and day = v_hoy;
    if v_n = 2 then v_ok := v_ok + 1; else v_fallas := v_fallas || ('esperaba 2 toques, hubo ' || v_n); end if;
    -- 3. El tope diario.
    update app.home_daily set total = 5000 where organization_id = v_org and day = v_hoy and evento = 'inscribir' and aparato = 'celular' and quien = 'sin_sesion';
    perform public.v2_public_home_toque(v_slug, 'inscribir', 'celular', 'sin_sesion');
    select total into v_n from app.home_daily where organization_id = v_org and day = v_hoy and evento = 'inscribir' and aparato = 'celular' and quien = 'sin_sesion';
    if v_n = 5000 then v_ok := v_ok + 1; else v_fallas := v_fallas || 'pasó el tope'::text; end if;
    -- 4. La tabla no tiene dónde guardar a una persona.
    select count(*) into v_n from information_schema.columns where table_schema = 'app' and table_name = 'home_daily';
    if v_n = 6 then v_ok := v_ok + 1; else v_fallas := v_fallas || 'home_daily tiene columnas de más'::text; end if;
    -- 5. Entrenamientos: publicado sí, borrador no.
    insert into app.sessions(organization_id, category_id, session_type, status, starts_at, ends_at)
      select v_org, c.id, 'training', 'scheduled', now() + interval '1 minute', now() + interval '1 hour' from app.categories c where c.organization_id = v_org and c.status = 'active' limit 1;
    insert into app.calendar_month_plans(organization_id, month, status) values
      (v_org, date_trunc('month', v_hoy)::date, 'published'), (v_org, (date_trunc('month', v_hoy) + interval '1 month')::date, 'published')
      on conflict (organization_id, month) do update set status = 'published';
    v_r := public.v2_public_home(v_slug);
    if jsonb_array_length(v_r#>'{entreno,bloques}') >= 1 then v_ok := v_ok + 1; else v_fallas := v_fallas || ('sin entreno: ' || v_r::text); end if;
    update app.calendar_month_plans set status = 'draft' where organization_id = v_org;
    if jsonb_typeof(public.v2_public_home(v_slug)->'entreno') = 'null' then v_ok := v_ok + 1; else v_fallas := v_fallas || 'enseñó un mes en borrador'::text; end if;
    -- 6. Patrocinadores: hacen falta convenio vigente Y logo; el logo de otro no se lee.
    insert into app.sponsors(organization_id, name) values (v_org, 'Marca Prueba 28') returning id into v_sp;
    v_ruta := 'organizations/' || v_org || '/sponsors/logos/' || v_sp || '/logo-1790000000000.png';
    insert into app.sponsor_agreements(organization_id, sponsor_id, status) values (v_org, v_sp, 'active');
    if public.v2_public_home(v_slug)::text !~ 'Marca Prueba 28' then v_ok := v_ok + 1; else v_fallas := v_fallas || 'salió sin logo'::text; end if;
    update app.sponsors set logo_path = v_ruta where id = v_sp;
    if public.v2_public_home(v_slug)::text ~ 'Marca Prueba 28' and private.es_logo_de_home(v_ruta) then v_ok := v_ok + 1; else v_fallas := v_fallas || 'no salió con convenio y logo'::text; end if;
    update app.sponsor_agreements set ends_on = v_hoy - 1 where sponsor_id = v_sp;
    if public.v2_public_home(v_slug)::text !~ 'Marca Prueba 28' and not private.es_logo_de_home(v_ruta) then v_ok := v_ok + 1; else v_fallas := v_fallas || 'siguió con convenio vencido'::text; end if;
    -- 7. Presidencia sí ve el resumen.
    perform set_config('request.jwt.claims', json_build_object('sub', v_pres, 'role', 'authenticated')::text, true); perform set_config('role', 'authenticated', true);
    v_r := public.v2_home_resumen(v_org, 7);
    if exists (select 1 from jsonb_array_elements(v_r->'toques') t where t->>'evento' = 'inscribir' and (t->>'total')::int >= 5000) then v_ok := v_ok + 1; else v_fallas := v_fallas || ('resumen: ' || v_r::text); end if;
    raise exception 'REVIERTE';
  exception when others then
    if sqlerrm <> 'REVIERTE' then v_fallas := v_fallas || ('Reventó: ' || sqlerrm); end if;
  end;
  perform set_config('role', 'postgres', true);
  if cardinality(v_fallas) > 0 or v_ok <> 11 then raise exception 'PRUEBA 28 FALLÓ (% de 11): %', v_ok, v_fallas; end if;
  raise notice 'PRUEBA 28 OK · 11 comprobaciones';
end $$;
