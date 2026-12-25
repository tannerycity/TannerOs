-- h145 (24/12/2026): la bodega de la Tienda y el proveedor de cada producto.
-- Presidencia: "pidieron 10 playeras, ¿tenemos en stock, sí o no? ... o
-- necesitamos mandar pedir tantos" y "todo va a Tremor, un 80-90%; lo demás
-- con otros proveedores" (Estudio Nueve Uno para los Japanese, Mockap las gorras).
--
-- 1. app.products.supplier_name: quién lo hace. Nulo = el proveedor principal
--    (el que se escribe al mandar el corte; hoy Tremor).
-- 2. app.product_stock: piezas en bodega por producto y talla.
-- 3. app.product_stock_moves: cada movimiento (conteo o pedido entregado de
--    bodega), para saber por qué cambió.
-- 4. RPCs: ver la bodega, contar, elegir proveedor, entregar un pedido de
--    bodega (descuenta y lo pasa a "Para entregar" sin mandarlo a producir).
-- 5. Las hojas del corte traen productId y proveedor: el PDF sale por proveedor.
-- Todo aditivo: lo que ya funciona sigue igual.

alter table app.products add column if not exists supplier_name text;

create table if not exists app.product_stock (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  product_id uuid not null references app.products(id) on delete cascade,
  talla text not null,
  quantity integer not null default 0 check (quantity >= 0),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  unique (product_id, talla)
);
create index if not exists product_stock_org_idx on app.product_stock(organization_id);
alter table app.product_stock enable row level security;

create table if not exists app.product_stock_moves (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  product_id uuid not null references app.products(id) on delete cascade,
  talla text not null,
  delta integer not null,
  reason text not null check (reason in ('conteo', 'pedido')),
  order_id uuid references app.orders(id) on delete set null,
  actor_user_id uuid,
  created_at timestamptz not null default now()
);
create index if not exists product_stock_moves_org_idx on app.product_stock_moves(organization_id, created_at desc);
alter table app.product_stock_moves enable row level security;

-- La talla de un renglón, igual que en la hoja del corte; sin talla = "Única".
create or replace function private.talla_de_renglon(p_attrs jsonb)
returns text language sql immutable set search_path = '' as $$
  select coalesce(nullif(btrim(p_attrs->>'talla'), ''), nullif(btrim(p_attrs->>'size'), ''), 'Única')
$$;

-- La bodega: productos activos con sus tallas, proveedor y piezas.
create or replace function private.store_stock(p_organization_id uuid)
returns jsonb language plpgsql stable security definer set search_path = 'pg_catalog', 'app', 'private' as $$
begin
  if not private.has_module_access(p_organization_id, 'commerce', false) then raise exception 'Not authorized'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', p.id, 'name', p.name, 'category', p.category,
      'sizes', case when jsonb_typeof(p.sizes) = 'array' and jsonb_array_length(p.sizes) > 0 then p.sizes else '["Única"]'::jsonb end,
      'supplier', p.supplier_name,
      'photoPath', coalesce(p.photo_thumb_path, p.photo_path), 'photoBucket', p.photo_bucket,
      'stock', coalesce((select jsonb_object_agg(s.talla, s.quantity) from app.product_stock s where s.product_id = p.id and s.quantity > 0), '{}'::jsonb)
    ) order by p.category nulls last, p.name)
    from app.products p
    where p.organization_id = p_organization_id and p.archived_at is null and coalesce(p.active, true)
      and coalesce(p.product_type, '') <> 'service'
  ), '[]'::jsonb);
end $$;

-- Contar: deja la talla con esa cantidad (no suma), y anota el movimiento.
create or replace function private.set_store_stock(p_organization_id uuid, p_product_id uuid, p_talla text, p_quantity integer)
returns integer language plpgsql security definer set search_path = 'pg_catalog', 'app', 'private' as $$
declare v_talla text := nullif(btrim(coalesce(p_talla, '')), ''); v_antes integer;
begin
  if not private.has_module_access(p_organization_id, 'commerce', true) then raise exception 'Not authorized'; end if;
  if v_talla is null then raise exception 'Falta la talla'; end if;
  if p_quantity is null or p_quantity < 0 or p_quantity > 9999 then raise exception 'Cantidad inválida'; end if;
  if not exists (select 1 from app.products where id = p_product_id and organization_id = p_organization_id) then raise exception 'Producto no encontrado'; end if;
  select quantity into v_antes from app.product_stock where product_id = p_product_id and talla = v_talla for update;
  insert into app.product_stock (organization_id, product_id, talla, quantity, updated_at, updated_by)
  values (p_organization_id, p_product_id, v_talla, p_quantity, now(), (select auth.uid()))
  on conflict (product_id, talla) do update set quantity = excluded.quantity, updated_at = now(), updated_by = excluded.updated_by;
  if coalesce(v_antes, 0) <> p_quantity then
    insert into app.product_stock_moves (organization_id, product_id, talla, delta, reason, actor_user_id)
    values (p_organization_id, p_product_id, v_talla, p_quantity - coalesce(v_antes, 0), 'conteo', (select auth.uid()));
  end if;
  return p_quantity;
end $$;

-- Quién hace el producto. Vacío = el proveedor principal.
create or replace function private.set_product_supplier(p_organization_id uuid, p_product_id uuid, p_supplier text)
returns text language plpgsql security definer set search_path = 'pg_catalog', 'app', 'private' as $$
declare v text := nullif(left(btrim(coalesce(p_supplier, '')), 80), '');
begin
  if not private.has_module_access(p_organization_id, 'commerce', true) then raise exception 'Not authorized'; end if;
  update app.products set supplier_name = v, updated_at = now() where id = p_product_id and organization_id = p_organization_id;
  if not found then raise exception 'Producto no encontrado'; end if;
  return v;
end $$;

-- Entregar un pedido de bodega: sólo si TODAS sus piezas están en bodega y
-- ninguna lleva nombre o número (ésas se estampan: van a producción).
-- Descuenta, anota y lo deja en "Para entregar" sin pasar por el proveedor.
create or replace function private.fulfill_order_from_stock(p_organization_id uuid, p_order_id uuid)
returns jsonb language plpgsql security definer set search_path = 'pg_catalog', 'app', 'private' as $$
declare v_status text; r record; v_hay integer; v_piezas integer := 0;
begin
  if not private.has_module_access(p_organization_id, 'commerce', true) then raise exception 'Not authorized'; end if;
  select status into v_status from app.orders where id = p_order_id and organization_id = p_organization_id for update;
  if v_status is null then raise exception 'Pedido no encontrado'; end if;
  if v_status not in ('pending_payment', 'partial_payment', 'paid') then raise exception 'Este pedido ya no está por pedir'; end if;
  if exists (select 1 from app.production_batch_orders where order_id = p_order_id) then raise exception 'Este pedido ya va con el proveedor'; end if;
  if not exists (select 1 from app.order_items where order_id = p_order_id) then raise exception 'El pedido no tiene piezas'; end if;
  if exists (select 1 from app.order_items i where i.order_id = p_order_id and (i.product_id is null
      or nullif(btrim(coalesce(i.attributes->>'nombrePers', i.attributes->>'personalizationName', '')), '') is not null
      or nullif(btrim(coalesce(i.attributes->>'numero', i.attributes->>'number', '')), '') is not null)) then
    raise exception 'Este pedido lleva nombre o número (o una pieza sin producto): va a producción';
  end if;
  for r in
    select i.product_id, private.talla_de_renglon(i.attributes) talla, sum(greatest(1, round(coalesce(i.quantity, 1))))::int n
    from app.order_items i where i.order_id = p_order_id group by 1, 2
  loop
    select quantity into v_hay from app.product_stock where product_id = r.product_id and talla = r.talla and organization_id = p_organization_id for update;
    if coalesce(v_hay, 0) < r.n then raise exception 'No alcanza la bodega: hay % de la talla %', coalesce(v_hay, 0), r.talla; end if;
    update app.product_stock set quantity = quantity - r.n, updated_at = now(), updated_by = (select auth.uid()) where product_id = r.product_id and talla = r.talla;
    insert into app.product_stock_moves (organization_id, product_id, talla, delta, reason, order_id, actor_user_id)
    values (p_organization_id, r.product_id, r.talla, -r.n, 'pedido', p_order_id, (select auth.uid()));
    v_piezas := v_piezas + r.n;
  end loop;
  -- De "pendiente de pago" no se puede saltar a Listo: pasa por producción
  -- (las mismas reglas de siempre, incluida la de que esté completo).
  if v_status = 'pending_payment' then perform private.command_update_order_status(p_organization_id, p_order_id, 'in_production'); end if;
  perform private.command_update_order_status(p_organization_id, p_order_id, 'ready');
  update app.orders set metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object('deBodega', jsonb_build_object('at', now(), 'by', (select auth.uid()))) where id = p_order_id;
  return jsonb_build_object('orderId', p_order_id, 'piezas', v_piezas);
end $$;

create or replace function public.v2_store_stock(organization_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$ select private.store_stock(organization_id) $$;
create or replace function public.v2_set_store_stock(organization_id uuid, product_id uuid, talla text, quantity integer)
returns integer language sql security definer set search_path = '' as $$ select private.set_store_stock(organization_id, product_id, talla, quantity) $$;
create or replace function public.v2_set_product_supplier(organization_id uuid, product_id uuid, supplier text)
returns text language sql security definer set search_path = '' as $$ select private.set_product_supplier(organization_id, product_id, supplier) $$;
create or replace function public.v2_fulfill_order_from_stock(organization_id uuid, order_id uuid)
returns jsonb language sql security definer set search_path = '' as $$ select private.fulfill_order_from_stock(organization_id, order_id) $$;

revoke all on function private.talla_de_renglon(jsonb), private.store_stock(uuid), private.set_store_stock(uuid, uuid, text, integer),
  private.set_product_supplier(uuid, uuid, text), private.fulfill_order_from_stock(uuid, uuid) from public, anon, authenticated;
revoke all on function public.v2_store_stock(uuid), public.v2_set_store_stock(uuid, uuid, text, integer),
  public.v2_set_product_supplier(uuid, uuid, text), public.v2_fulfill_order_from_stock(uuid, uuid) from public, anon;
grant execute on function public.v2_store_stock(uuid), public.v2_set_store_stock(uuid, uuid, text, integer),
  public.v2_set_product_supplier(uuid, uuid, text), public.v2_fulfill_order_from_stock(uuid, uuid) to authenticated;

-- 5. Las hojas del corte con productId y proveedor (y nada más cambia).
do $$
declare f text;
begin
  foreach f in array array['private.query_orders_sheet(uuid,jsonb)', 'private.query_production_batch_sheet(uuid,uuid)'] loop
    execute replace(pg_get_functiondef(f::regprocedure),
      $r$'productName', nullif(p.name,''),$r$,
      $r$'productName', nullif(p.name,''), 'productId', p.id, 'proveedor', nullif(btrim(coalesce(p.supplier_name,'')),''),$r$);
  end loop;
end $$;
