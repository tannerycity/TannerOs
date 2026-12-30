-- h213 · Módulos por club desde el panel y el Portal de familias como módulo (30/12/2026).
--
-- Presidencia, primer cliente: "no dejarle el portal de familias... eso es lo
-- más caro... ¿qué quieres? El portal de familias, pues eso sale tanto. Cada
-- módulo extra, pues algo a mí".
--
-- 1) "portal_familias" pasa a ser un módulo. Entra prendido en TODOS los planes:
--    nadie pierde nada hoy. Para un club se apaga desde el panel (override).
-- 2) El panel ve y cambia los módulos de cada club: lo que trae su plan y lo
--    que se le prende o apaga aparte (public.organization_module_overrides, que
--    private.module_enabled ya respeta). Sólo el administrador de la plataforma.
-- 3) El portal pregunta si su club tiene el portal de familias.
-- repetible

insert into public.modules (code, name, category, description, is_core, active, sort_order)
values ('portal_familias', 'Portal de familias', 'club',
        'La app de los papás: pagos, avisos, calendario y la carrera de su hijo.', false, true,
        coalesce((select max(sort_order) from public.modules), 0) + 1)
on conflict (code) do nothing;

insert into public.plan_modules (plan_id, module_code, enabled)
select id, 'portal_familias', true from public.plans
on conflict (plan_id, module_code) do nothing;

-- Módulos que se venden: los que vienen en al menos un plan a la venta.
create or replace function private.modulos_vendibles()
returns table(code text, name text, category text, sort_order int)
language sql stable security definer set search_path = ''
as $$
  select m.code, m.name, m.category, m.sort_order from public.modules m
  where m.active and not m.is_core and exists (
    select 1 from public.plan_modules pm join public.plans pl on pl.id = pm.plan_id
    where pm.module_code = m.code and pm.enabled and coalesce((pl.metadata->>'forSale')::boolean, false))
$$;

create or replace function private.platform_club_modules(p_organization_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare v_plan uuid;
begin
  if not private.is_platform_admin() then raise exception 'Not authorized'; end if;
  select s.plan_id into v_plan from public.subscriptions s
   where s.organization_id = p_organization_id order by s.created_at desc limit 1;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'code', v.code, 'name', v.name, 'category', v.category,
      'inPlan', exists (select 1 from public.plan_modules pm where pm.plan_id = v_plan and pm.module_code = v.code and pm.enabled),
      'override', (select o.enabled from public.organization_module_overrides o where o.organization_id = p_organization_id and o.module_code = v.code),
      'priceMxn', (select nullif(o.limits->>'priceMxn','')::numeric from public.organization_module_overrides o where o.organization_id = p_organization_id and o.module_code = v.code and o.enabled),
      'enabled', private.module_enabled(p_organization_id, v.code))
    order by v.sort_order) from private.modulos_vendibles() v), '[]'::jsonb);
end $$;

-- p_price_mxn: lo que se le cobra al mes por un extra (se suma a su mensualidad).
create or replace function private.platform_set_club_module(p_organization_id uuid, p_module_code text, p_enabled boolean, p_price_mxn numeric default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v_plan uuid; v_en_plan boolean;
begin
  if not private.is_platform_admin() then raise exception 'Not authorized'; end if;
  if not exists (select 1 from public.organizations where id = p_organization_id) then raise exception 'Club no encontrado'; end if;
  if not exists (select 1 from private.modulos_vendibles() v where v.code = p_module_code) then raise exception 'Ese módulo no se vende'; end if;
  if p_price_mxn is not null and (p_price_mxn < 0 or p_price_mxn > 100000) then raise exception 'Precio fuera de rango'; end if;
  select s.plan_id into v_plan from public.subscriptions s
   where s.organization_id = p_organization_id order by s.created_at desc limit 1;
  v_en_plan := exists (select 1 from public.plan_modules pm where pm.plan_id = v_plan and pm.module_code = p_module_code and pm.enabled);
  if p_enabled = v_en_plan then
    -- Igual que su plan: sin excepción guardada.
    delete from public.organization_module_overrides where organization_id = p_organization_id and module_code = p_module_code;
  else
    insert into public.organization_module_overrides (organization_id, module_code, enabled, limits, reason, updated_at)
    values (p_organization_id, p_module_code, p_enabled,
            case when p_enabled and p_price_mxn is not null then jsonb_build_object('priceMxn', p_price_mxn) else '{}'::jsonb end,
            case when p_enabled then 'extra' else 'quitado' end, now())
    on conflict (organization_id, module_code) do update set enabled = excluded.enabled, reason = excluded.reason, updated_at = now(),
      limits = case when not excluded.enabled then '{}'::jsonb
                    when p_price_mxn is not null then coalesce(public.organization_module_overrides.limits, '{}'::jsonb) || excluded.limits
                    else public.organization_module_overrides.limits end;
  end if;
  return private.platform_club_modules(p_organization_id);
end $$;

create or replace function private.portal_familias_activo()
returns boolean
language plpgsql stable security definer set search_path = ''
as $$
declare g app.guardians;
begin
  begin select * into g from private.portal_guardian(); exception when others then return true; end;
  if g.id is null or g.organization_id is null then return true; end if;
  return private.module_enabled(g.organization_id, 'portal_familias');
end $$;

create or replace function public.v2_platform_club_modules(organization_id uuid)
returns jsonb language sql stable security definer set search_path = ''
as $$ select private.platform_club_modules(organization_id) $$;
create or replace function public.v2_platform_set_club_module(organization_id uuid, module_code text, enabled boolean, price_mxn numeric default null)
returns jsonb language sql security definer set search_path = ''
as $$ select private.platform_set_club_module(organization_id, module_code, enabled, price_mxn) $$;
create or replace function public.v2_portal_family_portal_enabled()
returns boolean language sql stable security definer set search_path = ''
as $$ select private.portal_familias_activo() $$;

revoke all on function private.modulos_vendibles() from public, anon, authenticated;
revoke all on function private.platform_club_modules(uuid) from public, anon, authenticated;
revoke all on function private.platform_set_club_module(uuid, text, boolean, numeric) from public, anon, authenticated;
revoke all on function private.portal_familias_activo() from public, anon, authenticated;
revoke all on function public.v2_platform_club_modules(uuid) from public, anon;
revoke all on function public.v2_platform_set_club_module(uuid, text, boolean, numeric) from public, anon;
revoke all on function public.v2_portal_family_portal_enabled() from public, anon;
grant execute on function public.v2_platform_club_modules(uuid) to authenticated;
grant execute on function public.v2_platform_set_club_module(uuid, text, boolean, numeric) to authenticated;
grant execute on function public.v2_portal_family_portal_enabled() to authenticated;
