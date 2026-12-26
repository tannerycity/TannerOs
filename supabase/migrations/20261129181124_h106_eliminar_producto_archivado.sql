-- h106 · Eliminar un producto archivado desde el Catálogo (29/11/2026).
--
-- Presidencia: "quiero poder eliminar los archivados".
--
-- v2_delete_product: sólo quien puede editar el catálogo, sólo productos ya
-- archivados y sólo si ningún kit, oferta, banner ni código lo usa (si lo
-- usan, dice cuál). Se respalda completo en app.products_eliminados (h105),
-- con los renglones de pedidos viejos que lo citaban; esos renglones se
-- quedan con su nombre, cantidad y precio (product_id pasa a null).

create or replace function public.v2_delete_product(organization_id uuid, id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_org uuid := organization_id; v_id uuid := id;
  v_p app.products%rowtype; v_usa text;
begin
  if not private.can_edit_catalog(v_org) then raise exception 'No tienes permiso para editar el catálogo'; end if;
  select * into v_p from app.products p where p.id = v_id and p.organization_id = v_org for update;
  if not found then raise exception 'Producto no encontrado'; end if;
  if v_p.archived_at is null then raise exception 'Primero archívalo; sólo se eliminan productos archivados.'; end if;

  select coalesce(
    (select 'el kit ' || b.name from app.product_bundles b where b.organization_id = v_org and to_jsonb(b)::text like '%' || v_id::text || '%' limit 1),
    (select 'una oferta' from app.promotions x where x.organization_id = v_org and to_jsonb(x)::text like '%' || v_id::text || '%' limit 1),
    (select 'un banner' from app.store_banners x where x.organization_id = v_org and to_jsonb(x)::text like '%' || v_id::text || '%' limit 1),
    (select 'el código ' || coalesce(to_jsonb(x)->>'code', '') from app.store_codes x where x.organization_id = v_org and (x.gift_product_id = v_id or to_jsonb(x)::text like '%' || v_id::text || '%') limit 1))
  into v_usa;
  if v_usa is not null then raise exception 'No se puede eliminar: lo usa %. Quítalo de ahí primero.', v_usa; end if;

  insert into app.products_eliminados (id, organization_id, name, producto, order_item_ids, motivo)
  values (v_p.id, v_org, v_p.name, to_jsonb(v_p),
          coalesce((select array_agg(i.id) from app.order_items i where i.product_id = v_id), '{}'),
          'Eliminado desde el Catálogo')
  on conflict on constraint products_eliminados_pkey do update set producto = excluded.producto, order_item_ids = excluded.order_item_ids, motivo = excluded.motivo, eliminado_at = now();

  delete from app.products p where p.id = v_id and p.organization_id = v_org;
  insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload, actor_user_id)
  values (v_org, 'ProductDeleted', 'product', v_id, jsonb_build_object('name', v_p.name), (select auth.uid()));
end
$$;

revoke all on function public.v2_delete_product(uuid, uuid) from public, anon;
grant execute on function public.v2_delete_product(uuid, uuid) to authenticated;
;
