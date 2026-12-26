-- h146 (25/12/2026): recibir el corte contra lo pedido, talla por talla.
-- Presidencia: corte del viernes fase 3. Al llegar el corte se revisa pieza
-- por pieza; lo que llegó completo pasa a "Para entregar" y lo que faltó
-- queda pendiente y a la vista, con el proveedor.
--
-- private.receive_production_batch_parts(org, batch, missing_item_ids):
--   - Los pedidos sin piezas faltantes pasan a "Para entregar" (ready).
--   - Los que tienen faltantes se quedan con el proveedor (in_production) y
--     guardan en metadata.faltaDelProveedor qué falta.
--   - Si ya no queda ninguno esperando, el corte queda recibido. Si queda
--     alguno, el corte sigue "submitted" pero con received_at: "llegó
--     incompleto". Llamarla otra vez sin faltantes recibe lo que faltaba.
-- Las hojas del corte dicen, por pieza, si se marcó como faltante y en qué
-- estado está su pedido. "Ya llegó" de siempre sigue igual.

create or replace function private.receive_production_batch_parts(p_organization_id uuid, p_batch_id uuid, p_missing_item_ids jsonb default '[]'::jsonb)
returns jsonb language plpgsql security definer set search_path = 'pg_catalog', 'app', 'private' as $$
declare v app.production_batches%rowtype; r record; v_falta jsonb; v_listos int := 0; v_esperan int := 0; v_piezas int := 0;
  v_ids uuid[];
begin
  if not private.has_module_access(p_organization_id, 'commerce', true) then raise exception 'Not authorized'; end if;
  select * into v from app.production_batches where id = p_batch_id and organization_id = p_organization_id for update;
  if not found then raise exception 'Production batch not found'; end if;
  if v.batch_type <> 'orders' then raise exception 'Este corte no es de pedidos'; end if;
  if v.status <> 'submitted' then raise exception 'Este corte ya se recibió'; end if;
  if jsonb_typeof(coalesce(p_missing_item_ids, '[]'::jsonb)) <> 'array' then raise exception 'Lista de faltantes inválida'; end if;
  select coalesce(array_agg(x::uuid), '{}') into v_ids from jsonb_array_elements_text(coalesce(p_missing_item_ids, '[]'::jsonb)) x;
  if exists (select 1 from unnest(v_ids) i where not exists (
      select 1 from app.order_items oi join app.production_batch_orders bo on bo.order_id = oi.order_id and bo.organization_id = oi.organization_id
      where oi.id = i and bo.batch_id = p_batch_id and bo.organization_id = p_organization_id)) then
    raise exception 'Una pieza marcada no es de este corte';
  end if;

  for r in
    select o.id from app.production_batch_orders bo join app.orders o on o.id = bo.order_id and o.organization_id = bo.organization_id
    where bo.batch_id = p_batch_id and bo.organization_id = p_organization_id and o.status = 'in_production'
    order by o.folio
  loop
    select coalesce(jsonb_agg(jsonb_build_object('itemId', oi.id, 'description', oi.description,
        'talla', private.talla_de_renglon(oi.attributes),
        'nombre', nullif(coalesce(oi.attributes->>'nombrePers', oi.attributes->>'personalizationName'), ''),
        'numero', nullif(coalesce(oi.attributes->>'numero', oi.attributes->>'number'), ''),
        'quantity', oi.quantity) order by oi.description), '[]'::jsonb), coalesce(sum(greatest(1, round(coalesce(oi.quantity, 1))))::int, 0)
      into v_falta, v_piezas
    from app.order_items oi where oi.order_id = r.id and oi.id = any(v_ids);
    if jsonb_array_length(v_falta) = 0 then
      perform private.command_update_order_status(p_organization_id, r.id, 'ready');
      update app.orders set metadata = metadata - 'faltaDelProveedor' where id = r.id and metadata ? 'faltaDelProveedor';
      v_listos := v_listos + 1;
    else
      update app.orders set metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object('faltaDelProveedor',
        jsonb_build_object('batchId', p_batch_id, 'folio', v.folio, 'items', v_falta, 'at', now())), updated_at = now()
      where id = r.id;
      v_esperan := v_esperan + 1;
    end if;
  end loop;

  if v_esperan = 0 then
    update app.production_batches set status = 'received', received_at = coalesce(received_at, now()), updated_at = now() where id = p_batch_id;
    insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload, actor)
    values (p_organization_id, 'ProductionBatchReceived', 'production_batch', p_batch_id, jsonb_build_object('batchType', 'orders'), coalesce((select auth.uid())::text, 'system'));
  else
    update app.production_batches set received_at = now(), updated_at = now() where id = p_batch_id;
    insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload, actor)
    values (p_organization_id, 'ProductionBatchPartlyReceived', 'production_batch', p_batch_id,
      jsonb_build_object('listos', v_listos, 'esperan', v_esperan, 'faltan', to_jsonb(v_ids)), coalesce((select auth.uid())::text, 'system'));
  end if;
  return jsonb_build_object('listos', v_listos, 'esperan', v_esperan, 'completo', v_esperan = 0);
end $$;

create or replace function public.v2_receive_production_batch_parts(organization_id uuid, batch_id uuid, missing_item_ids jsonb)
returns jsonb language sql security definer set search_path = '' as $$ select private.receive_production_batch_parts(organization_id, batch_id, missing_item_ids) $$;
revoke all on function private.receive_production_batch_parts(uuid, uuid, jsonb) from public, anon, authenticated;
revoke all on function public.v2_receive_production_batch_parts(uuid, uuid, jsonb) from public, anon;
grant execute on function public.v2_receive_production_batch_parts(uuid, uuid, jsonb) to authenticated;

-- La hoja del corte: por pieza, si faltó y en qué estado va su pedido.
do $$
begin
  execute replace(pg_get_functiondef('private.query_production_batch_sheet(uuid,uuid)'::regprocedure),
    $r$'productId', p.id,$r$,
    $r$'productId', p.id, 'orderStatus', o.status, 'falto', coalesce(o.metadata->'faltaDelProveedor'->'items', '[]'::jsonb) @> jsonb_build_array(jsonb_build_object('itemId', oi.id)),$r$);
end $$;;
