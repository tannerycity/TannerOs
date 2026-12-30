-- h203 · Sucursales en la demo (30/12/2026).
-- Un cliente tiene dos sedes con el mismo nombre y las quiere llevar por
-- separado. Cada sucursal es un club (sus jugadores, su cobranza, su staff) y
-- quien pertenece a las dos cambia con "Cambiar de sucursal". Para enseñarlo,
-- la demo tiene una segunda sucursal más chica, "Halcones FC · Sur (demo)", y
-- Presidencia de la demo pertenece a las dos.
do $$
declare v_admin uuid := (select user_id from public.platform_admins order by created_at limit 1); v_res jsonb; v_org uuid;
begin
  if v_admin is null then raise exception 'Falta un administrador de plataforma'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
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
end $$;

-- Presidencia de la demo con datos también es de la sucursal Sur.
create or replace function private.prepare_demo_user(p_user uuid, p_perfil text, p_variante text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_org public.organizations%rowtype;
  v_rol text := case p_perfil when 'presidencia' then 'Presidencia' when 'direccion' then 'Operaciones' when 'formador' then 'Formadores'
                              when 'taquilla' then 'Taquilla' when 'contabilidad' then 'Contabilidad' end;
  v_guardian uuid; v_sur uuid;
begin
  if p_variante not in ('datos', 'vacio') then raise exception 'Variante inválida'; end if;
  if v_rol is null and p_perfil <> 'familia' then raise exception 'Perfil inválido'; end if;
  select * into v_org from public.organizations where settings->>'demoPublic' = p_variante and coalesce((settings->>'demo')::boolean, false) limit 1;
  if v_org.id is null then raise exception 'No hay club demo'; end if;

  if p_perfil = 'familia' then
    select id into v_guardian from app.guardians where organization_id = v_org.id and user_id = p_user limit 1;
    if v_guardian is null then
      select g.id into v_guardian from app.guardians g where g.organization_id = v_org.id and g.user_id is null
       and exists (select 1 from app.player_guardians pg where pg.guardian_id = g.id) order by g.created_at limit 1;
      if v_guardian is null then raise exception 'Este club demo no tiene familias'; end if;
      update app.guardians set user_id = p_user, updated_at = now() where id = v_guardian;
    end if;
    return jsonb_build_object('organizationId', v_org.id, 'slug', v_org.slug, 'landing', '/familias/');
  end if;

  insert into public.organization_memberships(organization_id, user_id, role, active, is_owner)
  values (v_org.id, p_user, v_rol, true, p_perfil = 'presidencia')
  on conflict (organization_id, user_id) do update set role = excluded.role, active = true, is_owner = excluded.is_owner;
  if p_perfil = 'formador' then
    insert into app.category_staff_assignments(organization_id, category_id, user_id)
    select v_org.id, c.id, p_user from app.categories c where c.organization_id = v_org.id
    on conflict (category_id, user_id) do nothing;
  end if;
  if p_perfil = 'presidencia' and p_variante = 'datos' then
    select id into v_sur from public.organizations where settings->>'demoPublic' = 'sucursal' and coalesce((settings->>'demo')::boolean, false) limit 1;
    if v_sur is not null then
      insert into public.organization_memberships(organization_id, user_id, role, active, is_owner)
      values (v_sur, p_user, 'Presidencia', true, true)
      on conflict (organization_id, user_id) do update set role = excluded.role, active = true, is_owner = true;
    end if;
  end if;
  return jsonb_build_object('organizationId', v_org.id, 'slug', v_org.slug, 'landing', '/');
end $$;
revoke all on function private.prepare_demo_user(uuid, text, text) from public, anon, authenticated;

-- Con dos clubes el orden ya importa: sin uno elegido en el teléfono, se abre
-- el primero en que entró la persona (la sucursal principal), no uno al azar.
-- La elección de sucursal la guarda cada teléfono (v2/sucursales.js).
create or replace function public.v2_my_context()
 returns table(user_id uuid, display_name text, organization_id uuid, organization_name text, organization_slug text, role text, is_owner boolean)
 language sql
 set search_path to 'pg_catalog', 'public'
as $function$
  select p.user_id,p.display_name,o.id,o.name,o.slug,m.role,m.is_owner
  from public.profiles p
  join public.organization_memberships m on m.user_id=p.user_id and m.active=true
  join public.organizations o on o.id=m.organization_id and o.status='active'
  where p.user_id=(select auth.uid()) and p.active=true
  order by m.created_at, o.name
$function$;
