-- h107 · Candados de los códigos de la tienda (30/11/2026) — aplicada.
--
-- Presidencia: "que no me puedan hackear con los códigos... que no me puedan
-- hacer pendejo". Revisión del 30/11/2026:
--   Ya estaba bien: el descuento lo calcula la base con el subtotal guardado
--   (no el celular), los precios salen del catálogo, "arriba del 10% lo
--   autoriza Presidencia" lo exige la base, la liga del embajador es un uuid
--   y crear pedidos y revisar códigos tienen límite por persona.
--   Lo que se cierra aquí:
--   1. Carrera: dos pedidos al mismo tiempo podían pasar el tope de usos
--      (se contaba sin bloquear el código). Ahora el código se bloquea y se
--      vuelve a revisar antes de aplicarlo.
--   2. El límite por persona se basa en IP + navegador, que un atacante puede
--      cambiar para probar códigos sin parar. Se agregan dos candados de
--      intentos FALLIDOS: 15 por hora por persona y 300 por hora por club.
--   3. Códigos de al menos 5 letras o números (antes 3): uno de 3 se adivina.
--      Hoy no hay códigos guardados; los de puntualidad ya miden 13.

alter table app.store_codes drop constraint if exists store_codes_code_check;
alter table app.store_codes add constraint store_codes_code_check check (code ~ '^[A-Z0-9]{5,20}$');

create or replace function public.v2_public_check_code(club_key text, code text, subtotal numeric default 0, customer_phone text default null::text)
returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare v_org uuid; c app.store_codes; v_phone text; v_fp text := private.request_fingerprint();
begin
  perform private.enforce_public_rate_limit('store_code', 40, interval '1 hour');
  v_org := private.public_organization(club_key);
  if v_org is null or not private.module_enabled(v_org, 'commerce') then raise exception 'Club not found'; end if;
  -- Candados de intentos fallidos (h107): por persona y por club.
  if (select count(*) from private.public_request_log l where l.action = 'store_code_fail' and l.fingerprint = v_fp and l.occurred_at >= now() - interval '1 hour') >= 15
     or (select count(*) from private.public_request_log l where l.action = 'store_code_fail_club' and l.fingerprint = v_org::text and l.occurred_at >= now() - interval '1 hour') >= 300 then
    return jsonb_build_object('ok', false, 'motivo', 'Demasiados intentos. Espera un rato y vuelve a intentar.');
  end if;
  v_phone := case when nullif(btrim(coalesce(customer_phone, '')), '') is null then null else private.normalize_public_phone(customer_phone) end;
  begin
    c := private.valida_codigo(v_org, code, v_phone, coalesce(subtotal, 0));
  exception when raise_exception then
    insert into private.public_request_log(action, fingerprint) values ('store_code_fail', v_fp), ('store_code_fail_club', v_org::text);
    return jsonb_build_object('ok', false, 'motivo', sqlerrm);
  end;
  return jsonb_build_object('ok', true, 'code', c.code, 'kind', c.kind, 'label', private.etiqueta_codigo(c),
    'discountType', c.discount_type, 'discountValue', c.discount_value, 'minPurchase', c.min_purchase,
    'giftProductId', c.gift_product_id, 'giftName', (select p.name from app.products p where p.id = c.gift_product_id),
    'endsOn', c.ends_on);
end $function$;

create or replace function private.aplica_codigo(p_order_id uuid, p_code text)
returns numeric language plpgsql security definer set search_path to ''
as $function$
declare o app.orders; c app.store_codes; g app.products; v_desc numeric := 0; v_total numeric; v_talla text;
begin
  select * into o from app.orders where id = p_order_id for update;
  if not exists (select 1 from app.order_items where order_id = p_order_id) then raise exception 'Order needs at least one item'; end if;
  c := private.valida_codigo(o.organization_id, p_code, o.customer_phone, o.subtotal);
  -- h107: el código se bloquea y se revisa otra vez, así dos pedidos al mismo
  -- tiempo no pasan el tope de usos.
  perform 1 from app.store_codes where id = c.id for update;
  c := private.valida_codigo(o.organization_id, p_code, o.customer_phone, o.subtotal);
  if c.kind = 'descuento' then
    v_desc := case when c.discount_type = 'pct' then round(o.subtotal * c.discount_value / 100, 2) else least(c.discount_value, o.subtotal) end;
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
         store_code_id = c.id, code_reward = round(v_total * c.reward_pct / 100, 2),
         metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object('codigo', c.code), updated_at = now()
   where id = p_order_id;
  insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload)
  values (o.organization_id, 'StoreCodeUsed', 'order', p_order_id,
          jsonb_build_object('code', c.code, 'codeId', c.id, 'discount', v_desc, 'total', v_total));
  return v_total;
end $function$;
