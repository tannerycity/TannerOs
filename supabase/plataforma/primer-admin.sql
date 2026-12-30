-- Mi Club FC · primer administrador y la demo (una sola vez, después de base-inicial.sh).
--
-- 1. Mich entra a la app de Mi Club FC con su correo (crea su cuenta).
-- 2. Se corre esto con su correo:
--      psql "$PLATAFORMA_DB_URL" -v correo='su@correo.com' -f supabase/plataforma/primer-admin.sql
--    (o el flujo "Mi Club FC" de GitHub → primer-admin).
-- Lo hace administrador de la plataforma (alta de clubes, cobro) y crea los
-- clubes demo: Halcones FC (con datos), Halcones FC · Sur (sucursal) y Club
-- Nuevo (vacío), los mismos que enseña /demo/. No toca ningún otro club.
\set ON_ERROR_STOP on
begin;
select set_config('mcfc.correo', :'correo', true);
do $$
declare v_admin uuid; v_res jsonb; v_org uuid;
begin
  select id into v_admin from auth.users where lower(email) = lower(current_setting('mcfc.correo'));
  if v_admin is null then raise exception 'Primero entra a la app con %: todavía no hay cuenta con ese correo', current_setting('mcfc.correo'); end if;
  insert into public.platform_admins(user_id) values (v_admin) on conflict do nothing;
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);

  if not exists (select 1 from public.organizations where settings->>'demoPublic' = 'datos') then
    v_res := private.create_demo_club('demo.dueno@example.com');
    v_org := (v_res->>'organizationId')::uuid;
    update public.organizations set settings = settings || jsonb_build_object(
      'demoPublic', 'datos', 'demoNovedades', true,
      'paymentInstructions', jsonb_build_object('online', jsonb_build_object('enabled', false), 'methods', jsonb_build_array('Transferencia', 'Efectivo'),
        'transfer', jsonb_build_object('bank', 'Banco Demo', 'clabe', '002180000000000009', 'holder', 'Halcones Demo AC')))
     where id = v_org;
  end if;

  if not exists (select 1 from public.organizations where settings->>'demoPublic' = 'sucursal') then
    v_res := private.provision_club(jsonb_build_object(
      'name', 'Halcones FC · Sur (demo)', 'slug', 'demo-halcones-sur', 'city', 'León, Gto.', 'planCode', 'seleccion', 'founder', false,
      'colors', jsonb_build_object('primary', '#1B2A41', 'secondary', '#2E7D5B', 'accent', '#E0B23A'),
      'categories', jsonb_build_array(jsonb_build_object('name', 'Sub-8', 'monthlyFee', 600), jsonb_build_object('name', 'Sub-10', 'monthlyFee', 650)),
      'chargeDay', 1, 'dueDay', 5, 'lateFee', 100,
      'owner', jsonb_build_object('name', 'Demo', 'email', 'demo.dueno.sur@example.com')));
    v_org := (v_res->>'organizationId')::uuid;
    update public.organizations set settings = settings || '{"demo":true,"demoPublic":"sucursal"}'::jsonb where id = v_org;
    perform private.siembra_club_demo(v_org);
  end if;

  if not exists (select 1 from public.organizations where settings->>'demoPublic' = 'vacio') then
    v_res := private.provision_club(jsonb_build_object(
      'name', 'Club Nuevo (demo)', 'slug', 'demo-club-nuevo', 'city', 'León, Gto.', 'planCode', 'seleccion', 'founder', false,
      'colors', jsonb_build_object('primary', '#23395B', 'secondary', '#3B8E7A', 'accent', '#E0B23A'),
      'categories', jsonb_build_array(jsonb_build_object('name', 'Sub-8', 'monthlyFee', 600), jsonb_build_object('name', 'Sub-10', 'monthlyFee', 650),
                                      jsonb_build_object('name', 'Sub-12', 'monthlyFee', 700)),
      'chargeDay', 1, 'dueDay', 5, 'lateFee', 100,
      'owner', jsonb_build_object('name', 'Demo', 'email', 'demo.dueno.nuevo@example.com')));
    update public.organizations set settings = settings || '{"demo":true,"demoPublic":"vacio"}'::jsonb where id = (v_res->>'organizationId')::uuid;
  end if;

  -- El administrador necesita un club donde "vivir" para entrar al vestidor
  -- (y de ahí al Portal de la plataforma): Presidencia del demo y su sucursal.
  insert into public.organization_memberships (organization_id, user_id, role, active, is_owner)
  select o.id, v_admin, 'Presidencia', true, true
    from public.organizations o where o.settings->>'demoPublic' in ('datos', 'sucursal')
  on conflict (organization_id, user_id) do update set role = 'Presidencia', active = true, is_owner = true;
end $$;
select slug, name from public.organizations order by created_at;
commit;
