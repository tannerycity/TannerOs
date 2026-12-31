-- h215 · Precio de cada club: plan + sedes + extras − descuento (31/12/2026).
--
-- Presidencia: "tiene este club más la sucursal y eso tiene un costo de
-- tanto. Y le ponemos así como descuento... el motivo, pues es de que fue el
-- fundador... pero eso a la interna... hagamos precios fijos".
--
-- 1) Precios fijos de los extras en platform_settings 'extraPrices' (los
--    mismos que v2/precios-mcfc.js; scripts/barreras/precios-una-fuente.mjs
--    vigila que no se separen). 'extraBundles': lo que viene incluido con otro
--    extra (Catálogo con Tienda, Finanzas con Contabilidad...).
-- 2) El Portal de familias deja de venir en los planes a la venta: es el
--    extra de $400. Tannery y las demos no cambian (sus planes no se venden).
-- 3) private.club_monthly_price: el desglose de un club. Lo usan el panel y
--    el cobro del día 1, así que lo que ves es lo que se cobra.
-- 4) El trato de cada club en organizations.settings: 'deal' = sedes extra,
--    descuento y motivo (interno: el club ve su precio, no el motivo).
--    'billedWith' = la sucursal se cobra junto con su club principal.
-- repetible

insert into public.platform_settings(key, value, updated_at)
values ('extraPrices', '{"portal_familias":400,"tienda":300,"catalogo":0,"commerce_finance":0,"contabilidad":300,"finanzas":0,"pago_proveedor":0,"academias":200,"cursosVerano":200,"scouting":200,"callups":100,"convocatoria":0,"patrocinadores":100,"encuestas":100,"utileria":100,"sede":300}'::jsonb, now()),
       ('extraBundles', '{"catalogo":"tienda","commerce_finance":"tienda","finanzas":"contabilidad","pago_proveedor":"contabilidad","convocatoria":"callups"}'::jsonb, now())
on conflict (key) do update set value = excluded.value, updated_at = now();

update public.plan_modules pm set enabled = false
  from public.plans pl
 where pl.id = pm.plan_id and pm.module_code = 'portal_familias' and coalesce((pl.metadata->>'forSale')::boolean, false);

-- Las demos enseñan todo: conservan el Portal de familias aunque su plan ya no lo traiga.
insert into public.organization_module_overrides (organization_id, module_code, enabled, limits, reason, updated_at)
select o.id, 'portal_familias', true, '{}'::jsonb, 'demo', now() from public.organizations o
 where coalesce((o.settings->>'demo')::boolean, false)
on conflict (organization_id, module_code) do update set enabled = true, updated_at = now();

alter table public.club_invoices add column if not exists discount_mxn numeric not null default 0;

create or replace function private.club_invoice_total(i public.club_invoices)
returns numeric language sql immutable set search_path = ''
as $$ select greatest(i.base_mxn + i.extras_mxn - coalesce(i.discount_mxn, 0), 0) + i.late_fee_mxn $$;

create or replace function private.extra_prices() returns jsonb language sql stable security definer set search_path = ''
as $$ select coalesce((select value from public.platform_settings where key = 'extraPrices'), '{}'::jsonb) $$;
create or replace function private.extra_bundles() returns jsonb language sql stable security definer set search_path = ''
as $$ select coalesce((select value from public.platform_settings where key = 'extraBundles'), '{}'::jsonb) $$;

-- Se venden: los módulos de un plan a la venta y los que tienen precio de extra.
create or replace function private.modulos_vendibles()
returns table(code text, name text, category text, sort_order int)
language sql stable security definer set search_path = ''
as $$
  select m.code, m.name, m.category, m.sort_order from public.modules m
  where m.active and not m.is_core and (private.extra_prices() ? m.code or exists (
    select 1 from public.plan_modules pm join public.plans pl on pl.id = pm.plan_id
    where pm.module_code = m.code and pm.enabled and coalesce((pl.metadata->>'forSale')::boolean, false)))
$$;

-- Lo que cuesta un extra para un club: un precio guardado a mano, o el fijo.
create or replace function private.module_price(p_organization_id uuid, p_module text)
returns numeric language sql stable security definer set search_path = ''
as $$
  select coalesce(
    (select nullif(o.limits->>'priceMxn','')::numeric from public.organization_module_overrides o
      where o.organization_id = p_organization_id and o.module_code = p_module and o.enabled),
    nullif(private.extra_prices()->>p_module, '')::numeric, 0)
$$;

-- Los extras que paga un club: prendidos aparte de su plan, con precio.
create or replace function private.club_extra_modules(p_organization_id uuid)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('code', o.module_code, 'name', m.name, 'priceMxn', private.module_price(p_organization_id, o.module_code)) order by m.sort_order), '[]'::jsonb)
  from public.organization_module_overrides o join public.modules m on m.code = o.module_code
  where o.organization_id = p_organization_id and o.enabled and private.module_price(p_organization_id, o.module_code) > 0
$$;

create or replace function private.club_monthly_price(p_organization_id uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  o public.organizations%rowtype; pl public.plans%rowtype;
  v_deal jsonb; v_activos int; v_max int; v_extra int; v_plan numeric; v_jug numeric; v_sedes int; v_sedes_mxn numeric;
  v_mods jsonb; v_mods_mxn numeric; v_lista numeric; v_desc numeric;
begin
  select * into o from public.organizations where id = p_organization_id;
  if o.id is null then return null; end if;
  select p.* into pl from public.subscriptions s join public.plans p on p.id = s.plan_id
   where s.organization_id = o.id and s.status in ('active', 'trialing') order by s.created_at desc limit 1;
  v_deal := coalesce(o.settings->'deal', '{}'::jsonb);
  select count(*) into v_activos from app.players x where x.organization_id = o.id and x.status = 'active' and x.archived_at is null;
  v_max := nullif(pl.metadata->>'maxPlayers', '')::int;
  v_extra := case when v_max is null then 0 else greatest(v_activos - v_max, 0) end;
  v_plan := coalesce(nullif(pl.metadata->>'priceMxn', '')::numeric, 0)
            * case when coalesce((o.settings->>'founder')::boolean, false) and v_deal = '{}'::jsonb then 0.5 else 1 end;
  v_jug := v_extra * coalesce(nullif(pl.metadata->>'extraPlayerMxn', '')::numeric, 0);
  v_sedes := least(greatest(coalesce(nullif(v_deal->>'extraBranches', '')::int, 0), 0), 50);
  v_sedes_mxn := v_sedes * coalesce(nullif(private.extra_prices()->>'sede', '')::numeric, 0);
  v_mods := private.club_extra_modules(o.id);
  v_mods_mxn := coalesce((select sum((x->>'priceMxn')::numeric) from jsonb_array_elements(v_mods) x), 0);
  v_lista := v_plan + v_jug + v_sedes_mxn + v_mods_mxn;
  v_desc := least(greatest(coalesce(nullif(v_deal->>'discountMxn', '')::numeric, 0), 0), v_lista);
  return jsonb_build_object(
    'organizationId', o.id, 'planCode', pl.code, 'planName', pl.name, 'planMxn', v_plan,
    'extraPlayers', v_extra, 'extraPlayersMxn', v_jug,
    'extraBranches', v_sedes, 'branchesMxn', v_sedes_mxn,
    'modules', v_mods, 'modulesMxn', v_mods_mxn,
    'listMxn', v_lista, 'discountMxn', v_desc, 'reason', nullif(v_deal->>'reason', ''),
    'totalMxn', v_lista - v_desc,
    'billedWith', nullif(o.settings->>'billedWith', ''),
    'billedWithName', (select x.name from public.organizations x where x.id::text = o.settings->>'billedWith'));
end $$;

create or replace function private.run_club_billing(p_now timestamp with time zone default now())
returns jsonb
language plpgsql security definer set search_path = ''
as $function$
declare
  v_cfg jsonb := coalesce((select value from public.platform_settings where key = 'billing'), '{}'::jsonb);
  v_due int := least(greatest(coalesce(nullif(v_cfg->>'dueDay','')::int, 5), 1), 28);
  v_late numeric := coalesce(nullif(v_cfg->>'lateFeeMxn','')::numeric, 100);
  v_ro int := least(greatest(coalesce(nullif(v_cfg->>'readOnlyDay','')::int, 15), 1), 28);
  v_hoy date := (p_now at time zone 'America/Mexico_City')::date;
  v_periodo date := date_trunc('month', (p_now at time zone 'America/Mexico_City'))::date;
  r record; i record; v_inv uuid; v_n int := 0; v_rec int := 0; v_bloq int := 0; v_p jsonb;
begin
  if v_ro <= v_due then v_ro := v_due + 1; end if;

  -- 1. Emitir el cobro del mes a cada club que paga y ya existía al empezar el
  --    mes. Una sucursal que se cobra junto con su club principal no recibe cobro.
  for r in
    select o.id org, pl.code
    from public.organizations o
    join lateral (select s.plan_id from public.subscriptions s where s.organization_id = o.id and s.status = 'active' order by s.created_at desc limit 1) s on true
    join public.plans pl on pl.id = s.plan_id
    where o.status = 'active' and coalesce((pl.metadata->>'forSale')::boolean, false)
      and not coalesce((o.settings->>'demo')::boolean, false)
      and nullif(o.settings->>'billedWith', '') is null
      and (o.created_at at time zone 'America/Mexico_City')::date < v_periodo
      and not exists (select 1 from public.club_invoices ci where ci.organization_id = o.id and ci.period = v_periodo)
  loop
    v_p := private.club_monthly_price(r.org);
    insert into public.club_invoices(organization_id, period, plan_code, base_mxn, extra_players, extras_mxn, extra_modules, discount_mxn, due_date, read_only_date)
    values (r.org, v_periodo, r.code, (v_p->>'planMxn')::numeric, (v_p->>'extraPlayers')::int,
            (v_p->>'extraPlayersMxn')::numeric + (v_p->>'branchesMxn')::numeric + (v_p->>'modulesMxn')::numeric,
            (v_p->'modules') || case when (v_p->>'extraBranches')::int > 0 then jsonb_build_array(jsonb_build_object('code', 'sede', 'name', format('%s sede(s) extra', v_p->>'extraBranches'), 'priceMxn', (v_p->>'branchesMxn')::numeric)) else '[]'::jsonb end,
            (v_p->>'discountMxn')::numeric,
            v_periodo + (v_due - 1), v_periodo + (v_ro - 1))
    on conflict (organization_id, period) do nothing
    returning id into v_inv;
    if v_inv is not null then v_n := v_n + 1; end if;
  end loop;

  -- 2. Lo pendiente: avisos, recargo y candado.
  for i in select ci.*, private.club_invoice_total(ci) total from public.club_invoices ci where ci.status = 'pending' order by ci.period loop
    perform private.club_invoice_notify(i.id, 'emitido', 'Tu mensualidad',
      format('Tu mensualidad de %s es de %s. Págala a más tardar el %s; después lleva %s de recargo.',
        (array['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'])[extract(month from i.period)::int],
        to_char(i.total, 'FM$999,999,990'), to_char(i.due_date, 'DD/MM'), to_char(v_late, 'FM$999,990')));
    if v_hoy = i.due_date then
      perform private.club_invoice_notify(i.id, 'vence', 'Hoy vence tu mensualidad',
        format('Hoy es el último día para pagar %s sin recargo.', to_char(i.total, 'FM$999,999,990')));
    end if;
    if v_hoy > i.due_date and i.late_fee_mxn = 0 and v_late > 0 then
      update public.club_invoices set late_fee_mxn = v_late, updated_at = now() where id = i.id;
      v_rec := v_rec + 1;
      perform private.club_invoice_notify(i.id, 'recargo', 'Se sumó el recargo',
        format('Tu mensualidad ya lleva %s de recargo: total %s. Si no se paga, el %s el club queda en solo lectura.',
          to_char(v_late, 'FM$999,990'), to_char(i.total + v_late, 'FM$999,999,990'), to_char(i.read_only_date, 'DD/MM')));
    end if;
    if v_hoy >= i.read_only_date then
      if private.refresh_club_hold(i.organization_id, v_hoy) then
        v_bloq := v_bloq + 1;
        perform private.club_invoice_notify(i.id, 'bloqueo', 'Tu club quedó en solo lectura',
          'Tu equipo puede ver todo, pero no guardar cambios, hasta registrar el pago de la mensualidad. Las familias y la tienda siguen igual.');
      end if;
    end if;
  end loop;
  return jsonb_build_object('emitidos', v_n, 'recargos', v_rec, 'bloqueados', v_bloq);
end $function$;

-- Módulos del club en el panel: con su precio fijo y lo que viene incluido.
create or replace function private.platform_club_modules(p_organization_id uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare v_plan uuid; v_precios jsonb := private.extra_prices(); v_con jsonb := private.extra_bundles();
begin
  if not private.is_platform_admin() then raise exception 'Not authorized'; end if;
  select s.plan_id into v_plan from public.subscriptions s
   where s.organization_id = p_organization_id order by s.created_at desc limit 1;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'code', v.code, 'name', v.name, 'category', v.category,
      'inPlan', exists (select 1 from public.plan_modules pm where pm.plan_id = v_plan and pm.module_code = v.code and pm.enabled),
      'override', (select o.enabled from public.organization_module_overrides o where o.organization_id = p_organization_id and o.module_code = v.code),
      'priceMxn', private.module_price(p_organization_id, v.code),
      'listPriceMxn', nullif(v_precios->>v.code, '')::numeric,
      'includedWith', v_con->>v.code,
      'enabled', private.module_enabled(p_organization_id, v.code))
    order by v.sort_order) from private.modulos_vendibles() v), '[]'::jsonb);
end $$;

-- Prender un extra prende también lo que viene incluido con él.
create or replace function private.platform_set_club_module(p_organization_id uuid, p_module_code text, p_enabled boolean, p_price_mxn numeric default null)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_plan uuid; v_code text;
begin
  if not private.is_platform_admin() then raise exception 'Not authorized'; end if;
  if not exists (select 1 from public.organizations where id = p_organization_id) then raise exception 'Club no encontrado'; end if;
  if not exists (select 1 from private.modulos_vendibles() v where v.code = p_module_code) then raise exception 'Ese módulo no se vende'; end if;
  if p_price_mxn is not null and (p_price_mxn < 0 or p_price_mxn > 100000) then raise exception 'Precio fuera de rango'; end if;
  select s.plan_id into v_plan from public.subscriptions s
   where s.organization_id = p_organization_id order by s.created_at desc limit 1;
  for v_code in select p_module_code union select k from jsonb_each_text(private.extra_bundles()) b(k, v) where b.v = p_module_code loop
    if p_enabled = exists (select 1 from public.plan_modules pm where pm.plan_id = v_plan and pm.module_code = v_code and pm.enabled) then
      delete from public.organization_module_overrides where organization_id = p_organization_id and module_code = v_code;
    else
      insert into public.organization_module_overrides (organization_id, module_code, enabled, limits, reason, updated_at)
      values (p_organization_id, v_code, p_enabled,
              case when p_enabled and p_price_mxn is not null and v_code = p_module_code then jsonb_build_object('priceMxn', p_price_mxn) else '{}'::jsonb end,
              case when p_enabled then 'extra' else 'quitado' end, now())
      on conflict (organization_id, module_code) do update set enabled = excluded.enabled, reason = excluded.reason, updated_at = now(),
        limits = case when not excluded.enabled then '{}'::jsonb
                      when p_price_mxn is not null and v_code = p_module_code then excluded.limits
                      else public.organization_module_overrides.limits end;
    end if;
  end loop;
  return private.platform_club_modules(p_organization_id);
end $$;

-- El precio de todos los clubes, para las tarjetas del panel.
create or replace function private.platform_club_prices()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.is_platform_admin() then raise exception 'Not authorized'; end if;
  return coalesce((select jsonb_object_agg(o.id, private.club_monthly_price(o.id))
    from public.organizations o where not coalesce((o.settings->>'demo')::boolean, false)), '{}'::jsonb);
end $$;

create or replace function private.platform_set_club_deal(p_organization_id uuid, p_extra_branches int, p_discount_mxn numeric, p_reason text, p_billed_with uuid default null)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_deal jsonb;
begin
  if not private.is_platform_admin() then raise exception 'Not authorized'; end if;
  if not exists (select 1 from public.organizations where id = p_organization_id) then raise exception 'Club no encontrado'; end if;
  if coalesce(p_extra_branches, 0) not between 0 and 50 then raise exception 'Sedes extra: de 0 a 50'; end if;
  if coalesce(p_discount_mxn, 0) < 0 or coalesce(p_discount_mxn, 0) > 1000000 then raise exception 'Descuento fuera de rango'; end if;
  if p_billed_with is not null then
    if p_billed_with = p_organization_id then raise exception 'Un club no se cobra junto consigo mismo'; end if;
    if not exists (select 1 from public.organizations where id = p_billed_with and nullif(settings->>'billedWith', '') is null)
      then raise exception 'El club principal no existe o ya se cobra con otro'; end if;
    if exists (select 1 from public.organizations where settings->>'billedWith' = p_organization_id::text)
      then raise exception 'Este club es principal de otra sucursal'; end if;
  end if;
  v_deal := jsonb_strip_nulls(jsonb_build_object('extraBranches', nullif(coalesce(p_extra_branches, 0), 0),
    'discountMxn', nullif(coalesce(p_discount_mxn, 0), 0), 'reason', nullif(left(btrim(coalesce(p_reason, '')), 120), '')));
  update public.organizations
     set settings = (settings - 'deal' - 'billedWith')
       || case when v_deal = '{}'::jsonb then '{}'::jsonb else jsonb_build_object('deal', v_deal) end
       || case when p_billed_with is null then '{}'::jsonb else jsonb_build_object('billedWith', p_billed_with::text) end,
         updated_at = now()
   where id = p_organization_id;
  return private.club_monthly_price(p_organization_id);
end $$;

-- El club ve su precio y el descuento, pero no el motivo interno.
create or replace function private.my_club_invoice(p_organization_id uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $function$
declare v_i public.club_invoices%rowtype; v_cfg jsonb := (select value from public.platform_settings where key = 'billing');
begin
  if not private.has_module_access(p_organization_id, 'admin', false) then raise exception 'Not authorized'; end if;
  select * into v_i from public.club_invoices where organization_id = p_organization_id and status <> 'void'
   order by (status = 'pending') desc, period desc limit 1;
  if v_i.id is null then return null; end if;
  return jsonb_build_object('id', v_i.id, 'period', v_i.period, 'status', v_i.status, 'baseMxn', v_i.base_mxn,
    'extrasMxn', v_i.extras_mxn, 'extraModules', v_i.extra_modules, 'discountMxn', v_i.discount_mxn, 'lateFeeMxn', v_i.late_fee_mxn,
    'total', private.club_invoice_total(v_i),
    'dueDate', v_i.due_date, 'readOnlyDate', v_i.read_only_date, 'paidAt', v_i.paid_at,
    'readOnly', private.club_write_hold(p_organization_id) = 'pago',
    'payTo', jsonb_build_object('bank', v_cfg->>'bank', 'clabe', v_cfg->>'clabe', 'holder', v_cfg->>'holder',
      'cashCode', v_cfg->>'cashCode', 'payUrl', v_cfg->>'payUrl'));
end $function$;

create or replace function public.v2_platform_club_prices() returns jsonb language sql stable security definer set search_path = '' as $$ select private.platform_club_prices() $$;
create or replace function public.v2_platform_set_club_deal(organization_id uuid, extra_branches int, discount_mxn numeric, reason text, billed_with uuid default null)
returns jsonb language sql security definer set search_path = '' as $$ select private.platform_set_club_deal(organization_id, extra_branches, discount_mxn, reason, billed_with) $$;

revoke all on function private.extra_prices() from public, anon, authenticated;
revoke all on function private.extra_bundles() from public, anon, authenticated;
revoke all on function private.module_price(uuid, text) from public, anon, authenticated;
revoke all on function private.club_monthly_price(uuid) from public, anon, authenticated;
revoke all on function private.platform_club_prices() from public, anon, authenticated;
revoke all on function private.platform_set_club_deal(uuid, int, numeric, text, uuid) from public, anon, authenticated;
revoke all on function public.v2_platform_club_prices() from public, anon;
revoke all on function public.v2_platform_set_club_deal(uuid, int, numeric, text, uuid) from public, anon;
grant execute on function public.v2_platform_club_prices() to authenticated;
grant execute on function public.v2_platform_set_club_deal(uuid, int, numeric, text, uuid) to authenticated;
