-- h198 (29/12/2026): la bodega se cuida sola.
-- Presidencia: "siempre voy a tratar de tener tres en el stock... siempre que
-- ya nomás tengamos uno, hay que mandar a pedir, porque tarda un chingo
-- nuestro proveedor".
--
-- 1. La bodega se cuenta por producto, talla y manga (corta y larga aparte).
-- 2. Cada talla tiene su meta (3). Al quedar 1 o menos, se pide lo que falta.
-- 3. app.stock_orders: lo que se pidió para bodega, por proveedor. Al llegar
--    se suma solo a la bodega.
-- 4. Si un pedido que salió de bodega se cancela, se reembolsa o regresa un
--    paso antes de entregarse, sus piezas vuelven a la bodega.
-- 5. "Me los van a dar todos sin nombre y sin número, ya yo se los voy a
--    estampar": la bodega es de piezas lisas y un pedido con nombre o número
--    también sale de ahí. Se queda en Recibir como "Falta estampar" y al
--    marcarlo pasa a Entregar. Una pieza ya estampada no regresa a la bodega.
-- Sólo agrega: la pantalla anterior sigue funcionando.

-- 1 y 2. Manga y meta.
alter table app.product_stock add column if not exists manga text not null default '';
alter table app.product_stock add column if not exists meta integer not null default 3;
alter table app.product_stock drop constraint if exists product_stock_manga_check;
alter table app.product_stock add constraint product_stock_manga_check check (manga in ('', 'corta', 'larga'));
alter table app.product_stock drop constraint if exists product_stock_meta_check;
alter table app.product_stock add constraint product_stock_meta_check check (meta between 0 and 50);
alter table app.product_stock drop constraint if exists product_stock_product_id_talla_key;
alter table app.product_stock drop constraint if exists product_stock_celda_key;
alter table app.product_stock add constraint product_stock_celda_key unique (product_id, talla, manga);
alter table app.product_stock_moves add column if not exists manga text not null default '';
alter table app.product_stock_moves add column if not exists se_estampa boolean not null default false;
alter table app.product_stock_moves drop constraint if exists product_stock_moves_reason_check;
alter table app.product_stock_moves add constraint product_stock_moves_reason_check check (reason in ('conteo', 'pedido', 'regreso', 'llegada'));
create index if not exists product_stock_moves_order_idx on app.product_stock_moves(order_id) where order_id is not null;

-- 3. Lo pedido para bodega.
create table if not exists app.stock_orders (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  request_id uuid not null,
  supplier_name text not null,
  status text not null default 'pedido' check (status in ('pedido', 'recibido', 'cancelado')),
  created_at timestamptz not null default now(),
  created_by uuid,
  closed_at timestamptz,
  unique (organization_id, request_id, supplier_name)
);
create table if not exists app.stock_order_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  stock_order_id uuid not null references app.stock_orders(id) on delete cascade,
  product_id uuid not null references app.products(id) on delete cascade,
  talla text not null,
  manga text not null default '' check (manga in ('', 'corta', 'larga')),
  quantity integer not null check (quantity between 1 and 200),
  received integer not null default 0,
  check (received between 0 and quantity),
  unique (stock_order_id, product_id, talla, manga)
);
create index if not exists stock_orders_abiertos_idx on app.stock_orders(organization_id) where status = 'pedido';
create index if not exists stock_order_items_product_idx on app.stock_order_items(product_id);
alter table app.stock_orders enable row level security;
alter table app.stock_order_items enable row level security;
revoke all on app.stock_orders, app.stock_order_items from public, anon, authenticated;
do $$ declare t text; begin
  foreach t in array array['product_stock', 'stock_orders', 'stock_order_items'] loop
    execute format('drop trigger if exists zz_club_read_only on app.%I', t);
    execute format('create trigger zz_club_read_only before insert or update or delete on app.%I for each row execute function private.guard_club_read_only()', t);
  end loop;
end $$;

-- La manga es de la prenda (misma regla que llevaManga en la Tienda).
create or replace function private.producto_lleva_manga(p_name text)
returns boolean language sql immutable set search_path = '' as $$ select coalesce(p_name, '') ~* '(jersey|uniforme|playera)' $$;

-- La manga con la que se busca un renglón. '?' = jersey sin manga definida.
create or replace function private.manga_de_renglon(p_name text, p_attrs jsonb)
returns text language sql immutable set search_path = '' as $$
  select case when not private.producto_lleva_manga(p_name) then ''
    when p_attrs->>'manga' in ('corta', 'larga') then p_attrs->>'manga'
    when p_name ~* 'jersey' then '?' else 'corta' end $$;

-- La bodega. 'stock' (por talla) se queda para la pantalla anterior.
create or replace function private.store_stock(p_organization_id uuid)
returns jsonb language plpgsql stable security definer set search_path = 'pg_catalog', 'app', 'private' as $$
begin
  if not private.has_module_access(p_organization_id, 'commerce', false) then raise exception 'Not authorized'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', p.id, 'name', p.name, 'category', p.category,
      'sizes', case when jsonb_typeof(p.sizes) = 'array' and jsonb_array_length(p.sizes) > 0 then p.sizes else '["Única"]'::jsonb end,
      'mangas', case when private.producto_lleva_manga(p.name) then '["corta","larga"]'::jsonb else '[""]'::jsonb end,
      'supplier', p.supplier_name,
      'photoPath', coalesce(p.photo_thumb_path, p.photo_path), 'photoBucket', p.photo_bucket,
      'stock', coalesce((select jsonb_object_agg(x.talla, x.n) from (select s.talla, sum(s.quantity) n from app.product_stock s
                 where s.product_id = p.id group by s.talla having sum(s.quantity) > 0) x), '{}'::jsonb),
      'celdas', coalesce((select jsonb_agg(jsonb_build_object('talla', c.talla, 'manga', c.manga, 'hay', c.hay, 'meta', c.meta, 'enCamino', c.camino))
         from (select coalesce(s.talla, v.talla) talla, coalesce(s.manga, v.manga) manga, coalesce(s.quantity, 0) hay, coalesce(s.meta, 0) meta, coalesce(v.n, 0) camino
                 from (select * from app.product_stock where product_id = p.id) s
                 full join (select i.talla, i.manga, sum(i.quantity - i.received)::int n from app.stock_order_items i
                              join app.stock_orders o on o.id = i.stock_order_id and o.status = 'pedido'
                             where i.product_id = p.id group by 1, 2) v on v.talla = s.talla and v.manga = s.manga) c), '[]'::jsonb)
    ) order by p.category nulls last, p.name)
    from app.products p
    where p.organization_id = p_organization_id and p.archived_at is null and coalesce(p.active, true)
      and coalesce(p.product_type, '') <> 'service'
  ), '[]'::jsonb);
end $$;

-- Mueve piezas de una celda y lo anota. Nunca baja de cero.
create or replace function private.mueve_bodega(p_organization_id uuid, p_product_id uuid, p_talla text, p_manga text, p_delta integer, p_reason text, p_order_id uuid default null, p_se_estampa boolean default false)
returns integer language plpgsql security definer set search_path = 'pg_catalog', 'app', 'private' as $$
declare v_antes integer; v_ahora integer;
begin
  insert into app.product_stock (organization_id, product_id, talla, manga, quantity) values (p_organization_id, p_product_id, p_talla, p_manga, 0)
  on conflict (product_id, talla, manga) do nothing;
  select quantity into v_antes from app.product_stock where product_id = p_product_id and talla = p_talla and manga = p_manga for update;
  v_ahora := least(9999, greatest(0, v_antes + p_delta));
  if v_ahora <> v_antes then
    update app.product_stock set quantity = v_ahora, updated_at = now(), updated_by = (select auth.uid())
     where product_id = p_product_id and talla = p_talla and manga = p_manga;
    insert into app.product_stock_moves (organization_id, product_id, talla, manga, delta, reason, order_id, se_estampa, actor_user_id)
    values (p_organization_id, p_product_id, p_talla, p_manga, v_ahora - v_antes, p_reason, p_order_id, p_se_estampa, (select auth.uid()));
  end if;
  return v_ahora;
end $$;

-- Contar: suma o resta (así dos personas contando no se pisan) y cambia la meta.
create or replace function private.count_store_stock(p_organization_id uuid, p_product_id uuid, p_talla text, p_manga text, p_delta integer, p_meta integer)
returns jsonb language plpgsql security definer set search_path = 'pg_catalog', 'app', 'private' as $$
declare v_talla text := nullif(btrim(coalesce(p_talla, '')), ''); v_manga text := coalesce(p_manga, ''); v_name text; v_n integer;
begin
  if not private.has_module_access(p_organization_id, 'commerce', true) then raise exception 'Not authorized'; end if;
  if v_talla is null or length(v_talla) > 40 then raise exception 'Falta la talla'; end if;
  if p_delta is null or abs(p_delta) > 999 then raise exception 'Cantidad inválida'; end if;
  if p_meta is not null and (p_meta < 0 or p_meta > 50) then raise exception 'Meta inválida'; end if;
  select name into v_name from app.products where id = p_product_id and organization_id = p_organization_id;
  if v_name is null then raise exception 'Producto no encontrado'; end if;
  if private.producto_lleva_manga(v_name) <> (v_manga in ('corta', 'larga')) then raise exception 'Elige manga corta o larga'; end if;
  v_n := private.mueve_bodega(p_organization_id, p_product_id, v_talla, v_manga, p_delta, 'conteo');
  if p_meta is not null then update app.product_stock set meta = p_meta, updated_at = now() where product_id = p_product_id and talla = v_talla and manga = v_manga; end if;
  return (select jsonb_build_object('hay', quantity, 'meta', meta) from app.product_stock where product_id = p_product_id and talla = v_talla and manga = v_manga);
end $$;

-- La de la pantalla anterior: con manga pide actualizar, para no revolverlas.
create or replace function private.set_store_stock(p_organization_id uuid, p_product_id uuid, p_talla text, p_quantity integer)
returns integer language plpgsql security definer set search_path = 'pg_catalog', 'app', 'private' as $$
declare v_talla text := nullif(btrim(coalesce(p_talla, '')), ''); v_name text;
begin
  if not private.has_module_access(p_organization_id, 'commerce', true) then raise exception 'Not authorized'; end if;
  if v_talla is null then raise exception 'Falta la talla'; end if;
  if p_quantity is null or p_quantity < 0 or p_quantity > 9999 then raise exception 'Cantidad inválida'; end if;
  select name into v_name from app.products where id = p_product_id and organization_id = p_organization_id;
  if v_name is null then raise exception 'Producto no encontrado'; end if;
  if private.producto_lleva_manga(v_name) then raise exception 'Recarga la página: ahora se cuenta la manga corta y la larga por separado'; end if;
  return private.mueve_bodega(p_organization_id, p_product_id, v_talla, '', p_quantity - coalesce((select quantity from app.product_stock
    where product_id = p_product_id and talla = v_talla and manga = ''), 0), 'conteo');
end $$;

create or replace function private.renglon_se_estampa(p_attrs jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select nullif(btrim(coalesce(nullif(p_attrs->>'nombrePers', ''), p_attrs->>'personalizationName', '')), '') is not null
      or nullif(btrim(coalesce(nullif(p_attrs->>'numero', ''), p_attrs->>'number', '')), '') is not null $$;

-- ¿Este pedido sale de bodega? null = sí; si no, el motivo en una frase.
create or replace function private.motivo_no_bodega(p_organization_id uuid, p_order_id uuid)
returns text language plpgsql stable security definer set search_path = 'pg_catalog', 'app', 'private' as $$
declare v_status text; r record;
begin
  select status into v_status from app.orders where id = p_order_id and organization_id = p_organization_id and archived_at is null;
  if v_status is null then return 'Pedido no encontrado'; end if;
  if v_status not in ('pending_payment', 'partial_payment', 'paid') then return 'Este pedido ya no está por pedir'; end if;
  if exists (select 1 from app.production_batch_orders where order_id = p_order_id) then return 'Este pedido ya va con el proveedor'; end if;
  if not exists (select 1 from app.order_items where order_id = p_order_id) then return 'El pedido no tiene piezas'; end if;
  if exists (select 1 from app.order_items i where i.order_id = p_order_id and i.product_id is null) then return 'Trae una pieza que no está en Catálogo'; end if;
  for r in select p.name, i.product_id, private.talla_de_renglon(i.attributes) talla, private.manga_de_renglon(p.name, i.attributes) manga,
                  sum(greatest(1, round(coalesce(i.quantity, 1))))::int n
             from app.order_items i join app.products p on p.id = i.product_id where i.order_id = p_order_id group by 1, 2, 3, 4 loop
    if r.manga = '?' then return 'Falta la manga de ' || r.name; end if;
    if coalesce((select quantity from app.product_stock where product_id = r.product_id and talla = r.talla and manga = r.manga and organization_id = p_organization_id), 0) < r.n then
      return format('No alcanza la bodega: %s, talla %s%s', r.name, r.talla, case when r.manga = '' then '' else ', manga ' || r.manga end);
    end if;
  end loop;
  return null;
end $$;

create or replace function private.query_order_stock(p_organization_id uuid, p_order_id uuid)
returns jsonb language plpgsql stable security definer set search_path = 'pg_catalog', 'app', 'private' as $$
declare v text;
begin
  if not private.has_module_access(p_organization_id, 'commerce', false) then raise exception 'Not authorized'; end if;
  v := private.motivo_no_bodega(p_organization_id, p_order_id);
  return jsonb_build_object('alcanza', v is null, 'motivo', v, 'seEstampa', exists (select 1 from app.order_items i
    where i.order_id = p_order_id and i.organization_id = p_organization_id and private.renglon_se_estampa(i.attributes)));
end $$;

create or replace function private.fulfill_order_from_stock(p_organization_id uuid, p_order_id uuid)
returns jsonb language plpgsql security definer set search_path = 'pg_catalog', 'app', 'private' as $$
declare v_status text; v_motivo text; r record; v_piezas integer := 0; v_estampa boolean := false;
begin
  if not private.has_module_access(p_organization_id, 'commerce', true) then raise exception 'Not authorized'; end if;
  select status into v_status from app.orders where id = p_order_id and organization_id = p_organization_id for update;
  if v_status is null then raise exception 'Pedido no encontrado'; end if;
  -- Aparta las celdas en orden fijo: dos entregas a la vez no toman la misma pieza.
  perform 1 from app.product_stock s where s.product_id in (select product_id from app.order_items where order_id = p_order_id) order by s.id for update;
  v_motivo := private.motivo_no_bodega(p_organization_id, p_order_id);
  if v_motivo is not null then raise exception '%', v_motivo; end if;
  for r in select i.product_id, private.talla_de_renglon(i.attributes) talla, private.manga_de_renglon(p.name, i.attributes) manga,
                  private.renglon_se_estampa(i.attributes) estampa, sum(greatest(1, round(coalesce(i.quantity, 1))))::int n
             from app.order_items i join app.products p on p.id = i.product_id where i.order_id = p_order_id group by 1, 2, 3, 4 loop
    perform private.mueve_bodega(p_organization_id, r.product_id, r.talla, r.manga, -r.n, 'pedido', p_order_id, r.estampa);
    v_piezas := v_piezas + r.n; v_estampa := v_estampa or r.estampa;
  end loop;
  -- Con nombre o número se queda en Recibir hasta estamparlo; liso pasa a Entregar.
  if v_status = 'pending_payment' or v_estampa then perform private.command_update_order_status(p_organization_id, p_order_id, 'in_production'); end if;
  if not v_estampa then perform private.command_update_order_status(p_organization_id, p_order_id, 'ready'); end if;
  update app.orders set metadata = (coalesce(metadata, '{}'::jsonb) - 'porEstampar') || jsonb_build_object('deBodega', jsonb_build_object('at', now(), 'by', (select auth.uid())))
    || case when v_estampa then jsonb_build_object('porEstampar', true) else '{}'::jsonb end where id = p_order_id;
  return jsonb_build_object('orderId', p_order_id, 'piezas', v_piezas, 'porEstampar', v_estampa);
end $$;

-- Lo que falta estampar: qué nombre y número va en cada pieza.
create or replace function private.query_to_stamp(p_organization_id uuid)
returns jsonb language plpgsql stable security definer set search_path = 'pg_catalog', 'app', 'private' as $$
begin
  if not private.has_module_access(p_organization_id, 'commerce', false) then raise exception 'Not authorized'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('orderId', o.id, 'folio', o.folio, 'desde', o.metadata->'deBodega'->>'at',
      'piezas', (select jsonb_agg(jsonb_build_object('productName', coalesce(p.name, i.description), 'cantidad', i.quantity, 'talla', private.talla_de_renglon(i.attributes),
                   'manga', nullif(i.attributes->>'manga', ''), 'nombre', nullif(btrim(coalesce(nullif(i.attributes->>'nombrePers', ''), i.attributes->>'personalizationName', '')), ''),
                   'numero', nullif(btrim(coalesce(nullif(i.attributes->>'numero', ''), i.attributes->>'number', '')), '')) order by p.name, i.id)
                 from app.order_items i left join app.products p on p.id = i.product_id where i.order_id = o.id and private.renglon_se_estampa(i.attributes))) order by o.metadata->'deBodega'->>'at')
    from app.orders o where o.organization_id = p_organization_id and o.status = 'in_production' and o.archived_at is null and o.metadata ? 'porEstampar'), '[]'::jsonb);
end $$;

create or replace function private.mark_order_stamped(p_organization_id uuid, p_order_id uuid)
returns void language plpgsql security definer set search_path = 'pg_catalog', 'app', 'private' as $$
begin
  if not private.has_module_access(p_organization_id, 'commerce', true) then raise exception 'Not authorized'; end if;
  perform 1 from app.orders where id = p_order_id and organization_id = p_organization_id and status = 'in_production' and archived_at is null and metadata ? 'porEstampar' for update;
  if not found then raise exception 'Este pedido no está por estampar'; end if;
  perform private.command_update_order_status(p_organization_id, p_order_id, 'ready');
  update app.orders set metadata = (metadata - 'porEstampar') || jsonb_build_object('estampado', jsonb_build_object('at', now(), 'by', (select auth.uid()))) where id = p_order_id;
end $$;

-- 4. Lo que salió de bodega y no se entregó, regresa. Entregado no: la pieza
-- la tiene la familia (si la devuelve, se cuenta con +). Con una entrega por
-- partes tampoco: no se sabe qué quedó aquí.
create or replace function private.regresa_a_bodega()
returns trigger language plpgsql security definer set search_path = 'pg_catalog', 'app', 'private' as $$
declare r record;
begin
  if old.status not in ('in_production', 'ready') or old.archived_at is not null then return new; end if;
  if new.status in ('in_production', 'ready', 'delivered') and new.archived_at is null then return new; end if;
  if exists (select 1 from app.order_deliveries where order_id = new.id and voided_at is null) then return new; end if;
  -- Ya estampada no vuelve: trae el nombre de alguien.
  for r in select product_id, talla, manga, se_estampa, -sum(delta)::int n from app.product_stock_moves
            where order_id = new.id and not (se_estampa and old.status = 'ready') group by 1, 2, 3, 4 having sum(delta) < 0 loop
    perform private.mueve_bodega(new.organization_id, r.product_id, r.talla, r.manga, r.n, 'regreso', new.id, r.se_estampa);
  end loop;
  return new;
end $$;
drop trigger if exists trg_regresa_a_bodega on app.orders;
create trigger trg_regresa_a_bodega after update of status, archived_at on app.orders for each row execute function private.regresa_a_bodega();

-- 3. Pedir para bodega: un pedido por proveedor. El mismo request_id no se repite.
create or replace function private.create_stock_orders(p_organization_id uuid, p_request_id uuid, p_supplier text, p_items jsonb)
returns jsonb language plpgsql security definer set search_path = 'pg_catalog', 'app', 'private' as $$
declare v_base text := coalesce(nullif(left(btrim(coalesce(p_supplier, '')), 80), ''), 'Proveedor'); r record; v_id uuid;
begin
  if not private.has_module_access(p_organization_id, 'commerce', true) then raise exception 'Not authorized'; end if;
  if p_request_id is null then raise exception 'Falta la llave del pedido'; end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 500 then raise exception 'No hay piezas que pedir'; end if;
  perform pg_advisory_xact_lock(hashtext('stock_order:' || p_request_id::text));
  if not exists (select 1 from app.stock_orders where organization_id = p_organization_id and request_id = p_request_id) then
    for r in select x.pid, btrim(x.talla) talla, coalesce(x.manga, '') manga, sum(x.n)::int n, p.name, coalesce(nullif(btrim(p.supplier_name), ''), v_base) prov
               from (select (e->>'productId')::uuid pid, e->>'talla' talla, e->>'manga' manga, (e->>'cantidad')::int n from jsonb_array_elements(p_items) e) x
               left join app.products p on p.id = x.pid and p.organization_id = p_organization_id
              group by 1, 2, 3, 5, 6 loop
      if r.name is null then raise exception 'Producto no encontrado'; end if;
      if coalesce(r.talla, '') = '' or r.n is null or r.n not between 1 and 200 then raise exception 'Cantidad inválida'; end if;
      if private.producto_lleva_manga(r.name) <> (r.manga in ('corta', 'larga')) then raise exception 'Elige manga corta o larga'; end if;
      select id into v_id from app.stock_orders where organization_id = p_organization_id and request_id = p_request_id and lower(supplier_name) = lower(r.prov);
      if v_id is null then insert into app.stock_orders (organization_id, request_id, supplier_name, created_by) values (p_organization_id, p_request_id, r.prov, (select auth.uid())) returning id into v_id; end if;
      insert into app.stock_order_items (organization_id, stock_order_id, product_id, talla, manga, quantity) values (p_organization_id, v_id, r.pid, r.talla, r.manga, r.n);
    end loop;
  end if;
  return private.query_stock_orders(p_organization_id, p_request_id);
end $$;

-- Lo que viene en camino para bodega (o lo de un request_id).
create or replace function private.query_stock_orders(p_organization_id uuid, p_request_id uuid default null)
returns jsonb language plpgsql stable security definer set search_path = 'pg_catalog', 'app', 'private' as $$
begin
  if not private.has_module_access(p_organization_id, 'commerce', false) then raise exception 'Not authorized'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'proveedor', o.supplier_name, 'status', o.status, 'pedidoEl', o.created_at,
      'items', (select jsonb_agg(jsonb_build_object('itemId', i.id, 'productId', i.product_id, 'productName', p.name, 'categoria', p.category,
                  'photoPath', coalesce(p.photo_thumb_path, p.photo_path), 'photoBucket', p.photo_bucket,
                  'talla', i.talla, 'manga', i.manga, 'quantity', i.quantity, 'received', i.received) order by p.name, i.manga, i.talla)
                from app.stock_order_items i join app.products p on p.id = i.product_id where i.stock_order_id = o.id)) order by o.created_at, o.supplier_name)
    from app.stock_orders o where o.organization_id = p_organization_id
      and case when p_request_id is null then o.status = 'pedido' else o.request_id = p_request_id end), '[]'::jsonb);
end $$;

-- Llegó: suma a la bodega. Lo que no llegó sigue en camino.
-- p_items: [{itemId, llegaron}]
create or replace function private.receive_stock_order(p_organization_id uuid, p_stock_order_id uuid, p_items jsonb)
returns jsonb language plpgsql security definer set search_path = 'pg_catalog', 'app', 'private' as $$
declare v_status text; r record; v_n integer := 0; v_faltan integer;
begin
  if not private.has_module_access(p_organization_id, 'commerce', true) then raise exception 'Not authorized'; end if;
  select status into v_status from app.stock_orders where id = p_stock_order_id and organization_id = p_organization_id for update;
  if v_status is null then raise exception 'Pedido de bodega no encontrado'; end if;
  if v_status <> 'pedido' then raise exception 'Este pedido de bodega ya se cerró'; end if;
  if jsonb_typeof(p_items) is distinct from 'array' then raise exception 'Faltan las piezas'; end if;
  for r in select i.*, x.n from (select (e->>'itemId')::uuid id, sum((e->>'llegaron')::int)::int n from jsonb_array_elements(p_items) e group by 1) x
             left join app.stock_order_items i on i.id = x.id and i.stock_order_id = p_stock_order_id order by i.id loop
    if r.stock_order_id is null then raise exception 'Pieza no encontrada'; end if;
    if r.n is null or r.n < 0 or r.received + r.n > r.quantity then raise exception 'Llegaron más piezas de las pedidas'; end if;
    if r.n > 0 then
      update app.stock_order_items set received = received + r.n where id = r.id;
      perform private.mueve_bodega(p_organization_id, r.product_id, r.talla, r.manga, r.n, 'llegada');
      v_n := v_n + r.n;
    end if;
  end loop;
  select coalesce(sum(quantity - received), 0) into v_faltan from app.stock_order_items where stock_order_id = p_stock_order_id;
  if v_faltan = 0 then update app.stock_orders set status = 'recibido', closed_at = now() where id = p_stock_order_id; end if;
  return jsonb_build_object('llegaron', v_n, 'faltan', v_faltan);
end $$;

-- Ya no viene: lo que falta deja de contar como "en camino".
create or replace function private.cancel_stock_order(p_organization_id uuid, p_stock_order_id uuid)
returns void language plpgsql security definer set search_path = 'pg_catalog', 'app', 'private' as $$
begin
  if not private.has_module_access(p_organization_id, 'commerce', true) then raise exception 'Not authorized'; end if;
  update app.stock_orders set status = 'cancelado', closed_at = now() where id = p_stock_order_id and organization_id = p_organization_id and status = 'pedido';
  if not found then raise exception 'Este pedido de bodega ya se cerró'; end if;
end $$;

create or replace function public.v2_count_store_stock(organization_id uuid, product_id uuid, talla text, manga text, delta integer, meta integer default null)
returns jsonb language sql security definer set search_path = '' as $$ select private.count_store_stock(organization_id, product_id, talla, manga, delta, meta) $$;
create or replace function public.v2_order_stock(organization_id uuid, order_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$ select private.query_order_stock(organization_id, order_id) $$;
create or replace function public.v2_stock_orders(organization_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$ select private.query_stock_orders(organization_id) $$;
create or replace function public.v2_create_stock_orders(organization_id uuid, request_id uuid, supplier text, items jsonb)
returns jsonb language sql security definer set search_path = '' as $$ select private.create_stock_orders(organization_id, request_id, supplier, items) $$;
create or replace function public.v2_receive_stock_order(organization_id uuid, stock_order_id uuid, items jsonb)
returns jsonb language sql security definer set search_path = '' as $$ select private.receive_stock_order(organization_id, stock_order_id, items) $$;
create or replace function public.v2_cancel_stock_order(organization_id uuid, stock_order_id uuid)
returns void language sql security definer set search_path = '' as $$ select private.cancel_stock_order(organization_id, stock_order_id) $$;

create or replace function public.v2_to_stamp(organization_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$ select private.query_to_stamp(organization_id) $$;
create or replace function public.v2_mark_order_stamped(organization_id uuid, order_id uuid)
returns void language sql security definer set search_path = '' as $$ select private.mark_order_stamped(organization_id, order_id) $$;

revoke all on function private.renglon_se_estampa(jsonb), private.query_to_stamp(uuid), private.mark_order_stamped(uuid, uuid), private.producto_lleva_manga(text), private.manga_de_renglon(text, jsonb), private.store_stock(uuid),
  private.mueve_bodega(uuid, uuid, text, text, integer, text, uuid, boolean), private.count_store_stock(uuid, uuid, text, text, integer, integer),
  private.set_store_stock(uuid, uuid, text, integer), private.motivo_no_bodega(uuid, uuid), private.query_order_stock(uuid, uuid),
  private.fulfill_order_from_stock(uuid, uuid), private.regresa_a_bodega(), private.create_stock_orders(uuid, uuid, text, jsonb),
  private.query_stock_orders(uuid, uuid), private.receive_stock_order(uuid, uuid, jsonb), private.cancel_stock_order(uuid, uuid) from public, anon, authenticated;
revoke all on function public.v2_count_store_stock(uuid, uuid, text, text, integer, integer), public.v2_order_stock(uuid, uuid), public.v2_stock_orders(uuid),
  public.v2_create_stock_orders(uuid, uuid, text, jsonb), public.v2_receive_stock_order(uuid, uuid, jsonb), public.v2_cancel_stock_order(uuid, uuid), public.v2_to_stamp(uuid), public.v2_mark_order_stamped(uuid, uuid) from public, anon;
grant execute on function public.v2_count_store_stock(uuid, uuid, text, text, integer, integer), public.v2_order_stock(uuid, uuid), public.v2_stock_orders(uuid),
  public.v2_create_stock_orders(uuid, uuid, text, jsonb), public.v2_receive_stock_order(uuid, uuid, jsonb), public.v2_cancel_stock_order(uuid, uuid), public.v2_to_stamp(uuid), public.v2_mark_order_stamped(uuid, uuid) to authenticated;
