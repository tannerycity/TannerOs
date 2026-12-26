-- h105 · Borrar los productos archivados sin foto (29/11/2026).
--
-- Presidencia: "quiero poder eliminar los archivados... los que dicen QA.
-- Todos los que están archivados, menos los que tengan fotos, elimínalos".
--
-- Antes de borrar se revisó (29/11/2026) que ninguno lo usa un kit, una
-- promoción, un banner ni un código de la tienda. Los renglones de pedidos
-- viejos que los citaban se quedan con su nombre, cantidad y precio
-- (order_items.product_id pasa a null por su llave, "on delete set null").
--
-- Respaldo: cada producto borrado queda completo en app.products_eliminados,
-- con los ids de los renglones de pedido que lo citaban, para poder
-- regresarlo si hiciera falta. No toca los archivados con foto.

create table if not exists app.products_eliminados (
  id uuid primary key,
  organization_id uuid not null,
  name text,
  producto jsonb not null,
  order_item_ids uuid[] not null default '{}',
  motivo text not null,
  eliminado_at timestamptz not null default now()
);
alter table app.products_eliminados enable row level security;
-- Sin políticas: sólo para recuperar a mano si hiciera falta.

with borrar as (
  select p.* from app.products p
   where p.archived_at is not null
     and p.photo_path is null and p.photo_thumb_path is null
     and jsonb_array_length(coalesce(p.photos, '[]'::jsonb)) = 0
     and not exists (select 1 from app.store_codes s where s.gift_product_id = p.id)
)
insert into app.products_eliminados (id, organization_id, name, producto, order_item_ids, motivo)
select b.id, b.organization_id, b.name, to_jsonb(b),
       coalesce((select array_agg(i.id) from app.order_items i where i.product_id = b.id), '{}'),
       'h105: archivado sin foto (Presidencia, 29/11/2026)'
  from borrar b
on conflict (id) do nothing;

delete from app.products p
 using app.products_eliminados e
 where e.id = p.id and p.archived_at is not null
   and p.photo_path is null and p.photo_thumb_path is null
   and jsonb_array_length(coalesce(p.photos, '[]'::jsonb)) = 0;
;
