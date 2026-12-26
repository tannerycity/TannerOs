-- h137 (21/12/2026): prueba social en la Tienda.
--   Presidencia: "más de 100 jerseys sí se han vendido... y lo más pedido,
--   que se le pueda ir agregando, quitando".
--   · app.products.best_seller: la etiqueta "Lo más pedido" la pone y la quita
--     Catálogo a mano.
--   · app.products.sold_outside: lo vendido antes de la tienda en línea o en
--     el club; se suma a lo vendido en línea.
--   · La tienda pública NO recibe la cifra exacta: sólo "+N" redondeado hacia
--     abajo (10, 20 … 100, 150 … 1,000, 1,100 …) y nada debajo de 10.

alter table app.products
  add column if not exists best_seller boolean not null default false,
  add column if not exists sold_outside integer not null default 0;
alter table app.products drop constraint if exists products_sold_outside_rango;
alter table app.products add constraint products_sold_outside_rango check (sold_outside between 0 and 100000);

-- Piezas vendidas en línea: pedidos ya pagados (o pagándose), sin cancelados.
create or replace function private.vendidos_en_linea(p_product_id uuid)
returns integer language sql stable security definer
set search_path to 'pg_catalog', 'app', 'private'
as $$
  select coalesce(sum(i.quantity),0)::int
    from app.order_items i join app.orders o on o.id = i.order_id
   where i.product_id = p_product_id
     and o.status in ('paid','partial_payment','in_production','ready','delivered');
$$;

-- Lo que enseña la tienda: "+N" redondeado hacia abajo; null debajo de 10.
create or replace function private.cifra_publica(p_n integer)
returns integer language sql immutable
as $$
  select case
    when coalesce(p_n,0) < 10 then null
    when p_n < 100 then (p_n / 10) * 10
    when p_n < 1000 then (p_n / 50) * 50
    else (p_n / 100) * 100 end;
$$;

create or replace function private.set_product_social(p_organization_id uuid, p_product_id uuid, p_best_seller boolean, p_sold_outside integer)
returns jsonb language plpgsql security definer
set search_path to 'pg_catalog', 'app', 'private'
as $$
declare v_row app.products%rowtype;
begin
  if not private.can_edit_catalog(p_organization_id) then raise exception 'No tienes permiso para editar el catálogo'; end if;
  if coalesce(p_sold_outside,0) < 0 or coalesce(p_sold_outside,0) > 100000 then raise exception 'Lo vendido fuera de la tienda va de 0 a 100,000.'; end if;
  update app.products set best_seller = coalesce(p_best_seller,false), sold_outside = coalesce(p_sold_outside,0), updated_at = now()
   where id = p_product_id and organization_id = p_organization_id returning * into v_row;
  if not found then raise exception 'Producto no encontrado'; end if;
  return jsonb_build_object('id', v_row.id, 'bestSeller', v_row.best_seller, 'soldOutside', v_row.sold_outside);
end $$;

create or replace function public.v2_set_product_social(organization_id uuid, product_id uuid, best_seller boolean, sold_outside integer)
returns jsonb language sql security definer
set search_path to 'pg_catalog', 'private'
as $$ select private.set_product_social(organization_id, product_id, best_seller, sold_outside) $$;

revoke all on function private.vendidos_en_linea(uuid) from public, anon, authenticated;
revoke all on function private.cifra_publica(integer) from public, anon, authenticated;
revoke all on function private.set_product_social(uuid,uuid,boolean,integer) from public, anon;
revoke all on function public.v2_set_product_social(uuid,uuid,boolean,integer) from public, anon;
grant execute on function public.v2_set_product_social(uuid,uuid,boolean,integer) to authenticated;

-- Catálogo (admin): la etiqueta, lo de fuera y lo vendido en línea.
CREATE OR REPLACE FUNCTION private.query_catalog(p_organization_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'app', 'private'
AS $function$
declare v_products jsonb; v_bundles jsonb; v_has_finance boolean;
begin
  if not private.has_module_access(p_organization_id,'commerce',false) then raise exception 'Not authorized'; end if;
  v_has_finance := private.has_module_access(p_organization_id,'commerce_finance',false);

  select coalesce(jsonb_agg(jsonb_build_object(
    'id',p.id,'name',p.name,'sku',p.sku,'slug',p.slug,'category',p.category,'description',p.description,
    'price',p.price,'priceKid',p.price_kid,'oferta',private.oferta_producto(p.id),'personalizable',p.personalizable,
    'cost', case when v_has_finance then p.cost else null end,
    'sizes',p.sizes,'active',p.active,'archived',p.archived_at is not null,
    'leadDays',p.lead_days,'legacyId',p.legacy_id,
    'marginPercent',case when v_has_finance and p.price>0 and p.cost is not null then round(((p.price-p.cost)/p.price)*100,2) else null end,
    -- Al final: las pantallas que ya leen este objeto no cambian de forma.
    'photos',p.photos,'photoPath',p.photo_path,'photoThumbPath',p.photo_thumb_path,'photoBucket',p.photo_bucket,
    -- h137: prueba social.
    'bestSeller',p.best_seller,'soldOutside',p.sold_outside,'soldOnline',private.vendidos_en_linea(p.id)
  ) order by p.name),'[]'::jsonb) into v_products
  from app.products p where p.organization_id=p_organization_id and p.product_type='product';

  with comp as (
    select b.id as bundle_id,
      coalesce(sum(coalesce(pr.cost,0)*greatest(1,least(20,coalesce((c->>'qty')::int,1)))),0) as cost_total,
      bool_and(pr.cost is not null) as cost_complete,
      bool_and(pr.id is not null) as components_resolved,
      coalesce(jsonb_agg(jsonb_build_object(
        'productId',coalesce(pr.id::text,c->>'productId'),'name',coalesce(pr.name,'(producto no encontrado)'),
        'qty',greatest(1,least(20,coalesce((c->>'qty')::int,1))),'pool',c->'pool','poolName',c->>'name',
        'unitCost',case when v_has_finance then pr.cost else null end,
        'unitPrice',pr.price,'active',coalesce(pr.active,false)
      ) order by coalesce(pr.name,'')) filter (where c is not null),'[]'::jsonb) as pieces
    from app.product_bundles b
    left join lateral jsonb_array_elements(b.components) c on true
    left join app.products pr on pr.organization_id=b.organization_id and (pr.id::text=c->>'productId' or pr.legacy_id=c->>'productId')
    where b.organization_id=p_organization_id
    group by b.id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',b.id,'name',b.name,'description',b.description,'priceAdult',b.price_adult,'priceKid',b.price_kid,'oferta',private.oferta_kit(b.id),
    'active',b.active,'archived',b.archived_at is not null,'validUntil',b.valid_until,'notes',b.notes,
    'components',coalesce(comp.pieces,'[]'::jsonb),
    'costTotal',case when v_has_finance then coalesce(comp.cost_total,0) else null end,
    'costComplete',coalesce(comp.cost_complete,false),
    'componentsResolved',coalesce(comp.components_resolved,false),
    'marginAdultPercent',case when v_has_finance and coalesce(b.price_adult,0)>0 and coalesce(comp.cost_complete,false) then round(((b.price_adult-comp.cost_total)/b.price_adult)*100,2) else null end,
    'marginKidPercent',case when v_has_finance and coalesce(b.price_kid,0)>0 and coalesce(comp.cost_complete,false) then round(((b.price_kid-comp.cost_total)/b.price_kid)*100,2) else null end
  ) order by b.name),'[]'::jsonb) into v_bundles
  from app.product_bundles b left join comp on comp.bundle_id=b.id
  where b.organization_id=p_organization_id;

  return jsonb_build_object('products',v_products,'bundles',v_bundles,'recargoMangaLarga',private.recargo_manga(p_organization_id),'recargoPersonalizacion',private.recargo_personalizacion(p_organization_id),'personalizacion',(select jsonb_build_object('activo',coalesce((o.settings->'tienda'->>'cobraPersonalizacion')::boolean,false),'monto',coalesce(nullif(o.settings->'tienda'->>'recargoPersonalizacion','')::numeric,0)) from public.organizations o where o.id=p_organization_id));
end
$function$;

-- Tienda pública: sólo la etiqueta y la cifra redondeada.
CREATE OR REPLACE FUNCTION private.public_offerings(p_public_key text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'app', 'private'
AS $function$
declare v_org uuid; v_products jsonb; v_bundles jsonb;
begin
  perform private.enforce_public_rate_limit('catalog',120,interval '1 hour');
  v_org:=private.public_organization(p_public_key);
  if v_org is null or not private.module_enabled(v_org,'commerce') then raise exception 'Catalog unavailable'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',p.id,'kind','product','sku',p.sku,'slug',p.slug,'name',p.name,'description',p.description,'type',p.product_type,'category',p.category,
    'price',p.price,'oferta',private.oferta_producto(p.id),'personalizable',p.personalizable,'stock',p.stock,'sizes',p.sizes,'attributes',p.attributes,'leadDays',p.lead_days,'available',true,
    'priceKid',p.price_kid,'photos',p.photos,'photoPath',p.photo_path,'photoThumbPath',p.photo_thumb_path,'photoBucket',coalesce(p.photo_bucket,'tanneros-private'),
    'masPedido',p.best_seller,'loUsan',private.cifra_publica(p.sold_outside + private.vendidos_en_linea(p.id))
  ) order by p.name),'[]'::jsonb) into v_products
  from app.products p where p.organization_id=v_org and p.active=true and p.archived_at is null;

  with b as (
    select x.*,
      coalesce((select sum(greatest(1,least(20,coalesce((c->>'qty')::int,1)))) from jsonb_array_elements(x.components) c),0) expected_units,
      coalesce((select sum(greatest(1,least(20,coalesce((c->>'qty')::int,1))))
        from jsonb_array_elements(x.components) c
        join app.products p on p.organization_id=x.organization_id and (p.id::text=c->>'productId' or p.legacy_id=c->>'productId') and p.active=true and p.archived_at is null),0) available_units,
      coalesce((select jsonb_agg(jsonb_build_object(
        'legacyProductId',c->>'productId','productId',p.id,'name',coalesce(p.name,c->>'name','Prenda'),
        'qty',greatest(1,least(20,coalesce((c->>'qty')::int,1))),'pool',c->'pool','poolName',c->>'name','sizes',coalesce(p.sizes,'[]'::jsonb),'active',coalesce(p.active,false) and p.archived_at is null,
        'category',p.category,'photoThumbPath',p.photo_thumb_path,'photoBucket',coalesce(p.photo_bucket,'tanneros-private')
      ) order by coalesce(p.name,c->>'name','Prenda'))
      from jsonb_array_elements(x.components) c
      left join app.products p on p.organization_id=x.organization_id and (p.id::text=c->>'productId' or p.legacy_id=c->>'productId')),'[]'::jsonb) resolved_components
    from app.product_bundles x
    where x.organization_id=v_org and x.active=true and x.archived_at is null and (x.valid_until is null or x.valid_until>=current_date)
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',b.id,'legacyId',b.legacy_id,'kind','bundle','name',b.name,'description',b.description,'priceAdult',b.price_adult,'priceKid',b.price_kid,'oferta',private.oferta_kit(b.id),
    'components',b.resolved_components,'available',(b.expected_units>0 and b.expected_units=b.available_units),
    'blockedReason',case when b.expected_units=0 then 'Paquete sin componentes' when b.expected_units<>b.available_units then 'Incluye una prenda fuera del catálogo V2' else null end,
    'validUntil',b.valid_until
  ) order by b.name),'[]'::jsonb) into v_bundles from b;
  return jsonb_build_object('products',v_products,'bundles',v_bundles,'recargoMangaLarga',private.recargo_manga(v_org),'recargoPersonalizacion',private.recargo_personalizacion(v_org));
end
$function$;
;
