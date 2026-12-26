-- h108 · Eliminar un código sin usar y descuentos en pesos cerrados (30/11/2026).
--
-- Presidencia: "me gustaría que se pudiera eliminar el código" y "lo que no me
-- gusta es que el descuento se vea en centavos, que lo redondeemos para más
-- fácil contabilidad" (TANNERYZUL: 10% de $799 = −$79.90).
--
-- 1. v2_delete_store_code: sólo quien edita el catálogo y sólo si el código
--    nunca se usó (ningún pedido ni pago de premio). Uno usado se archiva:
--    borrarlo perdería lo vendido y lo que se le debe al embajador.
-- 2. aplica_codigo: el descuento y el premio del embajador se redondean al
--    peso (79.90 → 80; 5% de 719 = 35.95 → 36). Mismo bloqueo de h107.

create or replace function public.v2_delete_store_code(organization_id uuid, code_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_org uuid := organization_id; v_id uuid := code_id; c app.store_codes;
begin
  if not private.can_edit_catalog(v_org) then raise exception 'No tienes permiso para editar el catálogo'; end if;
  select * into c from app.store_codes s where s.id = v_id and s.organization_id = v_org for update;
  if c.id is null then raise exception 'Ese código ya no existe.'; end if;
  if exists (select 1 from app.orders o where o.store_code_id = v_id)
     or exists (select 1 from app.store_code_payouts p where p.code_id = v_id) then
    raise exception 'Este código ya se usó: archívalo para conservar lo vendido y los premios.';
  end if;
  delete from app.store_codes s where s.id = v_id and s.organization_id = v_org;
  insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload, actor_user_id)
  values (v_org, 'StoreCodeDeleted', 'store_code', v_id, jsonb_build_object('code', c.code), (select auth.uid()));
end
$$;
revoke all on function public.v2_delete_store_code(uuid, uuid) from public, anon;
grant execute on function public.v2_delete_store_code(uuid, uuid) to authenticated;

create or replace function private.aplica_codigo(p_order_id uuid, p_code text)
returns numeric language plpgsql security definer set search_path to ''
as $function$
declare o app.orders; c app.store_codes; g app.products; v_desc numeric := 0; v_total numeric; v_talla text;
begin
  select * into o from app.orders where id = p_order_id for update;
  if not exists (select 1 from app.order_items where order_id = p_order_id) then raise exception 'Order needs at least one item'; end if;
  c := private.valida_codigo(o.organization_id, p_code, o.customer_phone, o.subtotal);
  -- h107: el código se bloquea y se revisa otra vez (dos pedidos al mismo tiempo no pasan el tope).
  perform 1 from app.store_codes where id = c.id for update;
  c := private.valida_codigo(o.organization_id, p_code, o.customer_phone, o.subtotal);
  if c.kind = 'descuento' then
    -- h108: en pesos cerrados, para cuadrar fácil la contabilidad.
    v_desc := case when c.discount_type = 'pct' then round(o.subtotal * c.discount_value / 100, 0) else least(round(c.discount_value, 0), o.subtotal) end;
  elsif c.kind = 'personalizacion' then
    select coalesce(sum(quantity * coalesce((attributes->>'recargoPersonalizacion')::numeric, 0)), 0) into v_desc
      from app.order_items where order_id = p_order_id;
  elsif c.kind = 'regalo' then
    select * into g from app.products where id = c.gift_product_id;
    v_talla := case when jsonb_typeof(g.sizes) = 'array' and jsonb_array_length(g.sizes) = 1 then g.sizes->>0 end;
    insert into app.order_items(organization_id, order_id, product_id, description, quantity, unit_price, unit_cost, attributes)
    values (o.organization_id, p_order_id, g.id, g.name, 1, 0, g.cost,
            jsonb_strip_nulls(jsonb_build_object('talla', v_talla, 'size', v_talla, 'regalo', true, 'codigo', c.code)));
  end if;
  v_total := greatest(0, o.subtotal - v_desc);
  update app.orders
     set discount = v_desc, total = v_total, discount_reason = 'Código ' || c.code,
         store_code_id = c.id, code_reward = round(v_total * c.reward_pct / 100, 0),
         metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object('codigo', c.code), updated_at = now()
   where id = p_order_id;
  insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload)
  values (o.organization_id, 'StoreCodeUsed', 'order', p_order_id,
          jsonb_build_object('code', c.code, 'codeId', c.id, 'discount', v_desc, 'total', v_total));
  return v_total;
end $function$;
;
