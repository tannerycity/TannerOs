-- h113 · Pago con tarjeta por concepto (08/12/2026)
--
-- Lo que pidió Mich después de la primera prueba real (07/12/2026):
--   1. Que cada pago diga QUÉ se pagó. El de prueba cayó como "Mensualidad"
--      aunque era un gafete de estacionamiento.
--   2. Poder pagar un concepto, otro, o todo junto.
--   3. Si se paga todo junto, que quede el detalle de qué y qué (trazabilidad).
--
-- Cómo queda:
--   - El portal recibe la lista de cargos por pagar (etiqueta, categoría,
--     monto) y puede mandar los que la familia eligió (charge_ids). Sin
--     charge_ids = todo.
--   - El intento guarda las líneas (app.online_payments.lines) con cargo,
--     etiqueta, categoría y monto. Mercado Pago muestra cada línea.
--   - Al aprobarse, igual que la Taquilla: UN pago por concepto, con la
--     categoría del cargo (private.categoria_cobro) y su etiqueta
--     (private.etiqueta_cargo), aplicado a SU cargo. Cada pago lleva en notas
--     la orden de Mercado Pago y el desglose completo de lo que se pagó junto.
--   - Si mientras tanto el cargo se pagó en ventanilla, lo que sobre queda
--     como saldo a favor y se aplica de lo más viejo a lo más nuevo.
--   - Los cargos de patrocinador ya no entran en "tu saldo" del portal.
--   - Intentos viejos sin líneas siguen por el camino anterior.

alter table app.online_payments add column if not exists lines jsonb;
alter table app.online_payments add column if not exists payment_ids uuid[];

-- Lo que la familia puede pagar con tarjeta: sus cargos con saldo (no los de
-- patrocinador), del más viejo al más nuevo.
create or replace function private.pago_en_linea_cargos(p_player_id uuid, p_org uuid)
returns jsonb language sql stable security definer set search_path to '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'chargeId', cb.id,
           'label', private.etiqueta_cargo(cb.charge_type, cb.billing_period, cb.concept),
           'category', private.categoria_cobro(cb.charge_type),
           'type', cb.charge_type,
           'due', cb.due_date,
           'amount', round(cb.balance_due, 2))
         order by cb.billing_period nulls last, cb.due_date, cb.created_at, cb.id), '[]'::jsonb)
    from app.charge_balances cb join app.charges c on c.id = cb.id
   where cb.player_id = p_player_id and cb.organization_id = p_org
     and c.status = 'posted' and cb.computed_status in ('pending', 'partial') and cb.balance_due > 0.004
     and coalesce(cb.payer_type, 'guardian') <> 'sponsor'
$$;
revoke all on function private.pago_en_linea_cargos(uuid, uuid) from public, anon, authenticated;

create or replace function private.pago_en_linea_credito(p_player_id uuid, p_org uuid)
returns numeric language sql stable security definer set search_path to '' as $$
  select round(coalesce(sum(pb.available_credit), 0), 2) from app.payment_balances pb
   where pb.player_id = p_player_id and pb.organization_id = p_org and pb.available_credit > 0
$$;
revoke all on function private.pago_en_linea_credito(uuid, uuid) from public, anon, authenticated;

-- Portal: abrir el intento. p_folio → pedido de la tienda; si no, cargos:
-- p_charge_ids null = todo lo que debe; con ids = sólo esos.
drop function if exists public.v2_online_payment_portal_start(uuid, text);
drop function if exists private.pago_en_linea_portal_inicia(uuid, text);
create or replace function private.pago_en_linea_portal_inicia(p_player_id uuid, p_folio text, p_charge_ids uuid[])
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_user uuid := (select auth.uid()); v_org uuid; v_nombre text; v_monto numeric := 0; v_id uuid;
  g app.guardians; o app.orders%rowtype; v_titulo text; v_todas jsonb; v_lineas jsonb := '[]'::jsonb;
  v_credito numeric; v_quita numeric; v_n int;
begin
  if v_user is null or not private.portal_owns_player(p_player_id) then raise exception 'Not authorized'; end if;
  select organization_id, btrim(concat_ws(' ', first_name, last_name)) into v_org, v_nombre from app.players where id = p_player_id;
  if not private.cobra_en_linea(v_org) then raise exception 'El club todavía no cobra en línea. Paga por transferencia.'; end if;
  g := private.portal_guardian();

  if nullif(btrim(coalesce(p_folio, '')), '') is null then
    -- Serializa dos clics seguidos sobre la misma cuenta.
    perform pg_advisory_xact_lock(hashtext('pago_en_linea_cuenta:' || p_player_id::text));
    v_todas := private.pago_en_linea_cargos(p_player_id, v_org);
    if p_charge_ids is null or cardinality(p_charge_ids) = 0 then
      v_lineas := v_todas;
      -- Todo junto: el saldo a favor se descuenta de lo más nuevo hacia atrás,
      -- así la familia paga exactamente lo que debe.
      v_credito := private.pago_en_linea_credito(p_player_id, v_org);
      if v_credito > 0 then
        for v_n in reverse jsonb_array_length(v_lineas) - 1 .. 0 loop
          exit when v_credito <= 0;
          v_quita := least(v_credito, (v_lineas->v_n->>'amount')::numeric);
          v_lineas := jsonb_set(v_lineas, array[v_n::text, 'amount'], to_jsonb(round((v_lineas->v_n->>'amount')::numeric - v_quita, 2)));
          v_credito := v_credito - v_quita;
        end loop;
        select coalesce(jsonb_agg(x.l order by x.i), '[]'::jsonb) into v_lineas
          from jsonb_array_elements(v_lineas) with ordinality x(l, i) where (x.l->>'amount')::numeric > 0.004;
      end if;
    else
      select coalesce(jsonb_agg(t.l order by t.i), '[]'::jsonb) into v_lineas
        from jsonb_array_elements(v_todas) with ordinality t(l, i)
       where (t.l->>'chargeId')::uuid = any(p_charge_ids);
      if jsonb_array_length(v_lineas) <> (select count(distinct x) from unnest(p_charge_ids) x) then
        raise exception 'Uno de los conceptos ya está pagado. Recarga la página.';
      end if;
    end if;
    select coalesce(sum((l2->>'amount')::numeric), 0) into v_monto from jsonb_array_elements(v_lineas) l2;
    v_monto := round(v_monto, 2);
    if v_monto <= 0.004 then raise exception 'No tienes saldo pendiente'; end if;
    insert into app.online_payments(organization_id, kind, player_id, amount, created_by_user_id, lines)
    values (v_org, 'cuenta', p_player_id, v_monto, v_user, v_lineas) returning id into v_id;
    v_titulo := case when jsonb_array_length(v_lineas) = 1 then (v_lineas->0->>'label') || ' · ' || coalesce(nullif(v_nombre, ''), 'mi Tanner')
                     else jsonb_array_length(v_lineas) || ' conceptos · ' || coalesce(nullif(v_nombre, ''), 'mi Tanner') end;
  else
    select * into o from app.orders where player_id = p_player_id and organization_id = v_org
       and folio = btrim(p_folio) and archived_at is null for update;
    if not found then raise exception 'Pedido no encontrado'; end if;
    v_monto := private.pago_en_linea_falta_pedido(o);
    if v_monto <= 0.004 then raise exception 'Este pedido ya está pagado'; end if;
    insert into app.online_payments(organization_id, kind, order_id, player_id, amount, created_by_user_id)
    values (v_org, 'pedido', o.id, p_player_id, v_monto, v_user) returning id into v_id;
    v_titulo := 'Pedido ' || o.folio;
  end if;

  return jsonb_build_object('id', v_id, 'organizationId', v_org, 'kind', case when o.id is null then 'cuenta' else 'pedido' end,
    'folio', o.folio, 'title', v_titulo, 'amount', v_monto, 'lines', case when o.id is null then v_lineas end,
    'club', private.pago_en_linea_club(v_org),
    'customerName', nullif(btrim(concat_ws(' ', g.first_name, g.last_name)), ''), 'customerEmail', nullif(btrim(coalesce(g.email, '')), ''));
end $$;
revoke all on function private.pago_en_linea_portal_inicia(uuid, text, uuid[]) from public, anon, authenticated;

-- Lo que el portal necesita para pintar los botones.
create or replace function private.pago_en_linea_portal_info(p_player_id uuid)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare v_org uuid; v_cargos jsonb; v_cuenta numeric; v_pedidos jsonb;
begin
  if not private.portal_owns_player(p_player_id) then raise exception 'Not authorized'; end if;
  select organization_id into v_org from app.players where id = p_player_id;
  if not private.cobra_en_linea(v_org) then return jsonb_build_object('enabled', false); end if;
  v_cargos := private.pago_en_linea_cargos(p_player_id, v_org);
  select round(coalesce(sum((c->>'amount')::numeric), 0) - private.pago_en_linea_credito(p_player_id, v_org), 2)
    into v_cuenta from jsonb_array_elements(v_cargos) c;
  select coalesce(jsonb_agg(jsonb_build_object('folio', x.folio, 'falta', x.falta) order by x.created_at), '[]'::jsonb) into v_pedidos
    from (select o.folio, o.created_at, private.pago_en_linea_falta_pedido(o) falta from app.orders o
           where o.player_id = p_player_id and o.organization_id = v_org and o.archived_at is null
             and o.status in ('pending_payment', 'partial_payment')) x
   where x.falta > 0.004;
  return jsonb_build_object('enabled', true, 'cuenta', greatest(v_cuenta, 0), 'cargos', v_cargos, 'pedidos', v_pedidos);
end $$;
revoke all on function private.pago_en_linea_portal_info(uuid) from public, anon, authenticated;

-- El aviso ya consultado contra Mercado Pago.
create or replace function private.pago_en_linea_aviso(p_id uuid, p_provider_payment_id text, p_status text, p_amount numeric, p_method text, p_detail text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  r app.online_payments%rowtype; o app.orders%rowtype; v_estado text; v_pay uuid; v_pagado numeric; v_falta numeric; v_monto numeric;
  v_hoy date := (now() at time zone 'America/Mexico_City')::date; v_pagador text; v_tutor uuid;
  v_metodo text := case when p_method in ('credit_card', 'debit_card', 'prepaid_card') then 'card'
                        when p_method = 'bank_transfer' then 'transfer' else 'other' end;
  l jsonb; v_i int; v_n int; v_desglose text; v_pagos uuid[] := '{}'; v_saldo numeric; v_toma numeric; v_cargo uuid; v_productos text;
begin
  if coalesce(btrim(p_provider_payment_id), '') = '' then raise exception 'Falta el id del pago'; end if;
  select * into r from app.online_payments where id = p_id for update;
  if not found then raise exception 'Intento de pago no encontrado'; end if;
  v_estado := case p_status when 'approved' then 'aprobado' when 'rejected' then 'rechazado' when 'cancelled' then 'cancelado'
                when 'refunded' then 'reembolsado' when 'charged_back' then 'reembolsado' else 'pendiente' end;
  -- Ya se registró este pago: el aviso repetido no hace nada.
  if r.payment_id is not null and r.provider_payment_id = p_provider_payment_id and v_estado = 'aprobado' then
    return jsonb_build_object('ok', true, 'repetido', true, 'estado', r.status);
  end if;
  if v_estado <> 'aprobado' then
    update app.online_payments set status = case when r.payment_id is not null and v_estado <> 'reembolsado' then status else v_estado end,
      provider_payment_id = coalesce(provider_payment_id, p_provider_payment_id), method_detail = coalesce(p_detail, method_detail), updated_at = now()
     where id = p_id;
    if v_estado = 'reembolsado' and r.payment_id is not null then
      -- Un contracargo o reembolso no se deshace solo: se avisa para revisarlo a mano.
      insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload)
      values (r.organization_id, 'OnlinePaymentRefunded', 'payment', r.payment_id,
              jsonb_build_object('onlinePaymentId', r.id, 'kind', r.kind, 'orderId', r.order_id, 'playerId', r.player_id,
                                 'paymentIds', to_jsonb(coalesce(r.payment_ids, array[r.payment_id])), 'providerPaymentId', p_provider_payment_id));
    end if;
    return jsonb_build_object('ok', true, 'estado', v_estado);
  end if;
  if abs(coalesce(p_amount, 0) - r.amount) > 0.01 then raise exception 'El monto pagado (%) no cuadra con el del intento (%)', p_amount, r.amount; end if;
  update app.online_payments set status = 'aprobado', provider_payment_id = p_provider_payment_id, method_detail = p_detail, updated_at = now() where id = p_id;
  select g.id, nullif(btrim(concat_ws(' ', g.first_name, g.last_name)), '') into v_tutor, v_pagador
    from app.guardians g where g.user_id = r.created_by_user_id and g.organization_id = r.organization_id limit 1;

  -- Cuenta del Tanner por concepto (h113): un pago por línea, con su
  -- categoría, aplicado a su cargo. Las notas llevan el desglose completo.
  if r.kind = 'cuenta' and r.lines is not null and jsonb_array_length(r.lines) > 0 then
    v_n := jsonb_array_length(r.lines);
    select 'Pago en línea Mercado Pago ' || p_provider_payment_id || ' · total $' || to_char(r.amount, 'FM999,999,990.00')
           || case when v_n > 1 then ' · ' || v_n || ' conceptos: ' else ' · ' end
           || string_agg((x.l->>'label') || ' $' || to_char((x.l->>'amount')::numeric, 'FM999,999,990.00'), ', ' order by x.i)
      into v_desglose from jsonb_array_elements(r.lines) with ordinality x(l, i);
    for l, v_i in select x.l, x.i::int from jsonb_array_elements(r.lines) with ordinality x(l, i) order by x.i loop
      v_monto := round((l->>'amount')::numeric, 2);
      v_cargo := nullif(l->>'chargeId', '')::uuid;
      insert into app.payments(organization_id, player_id, payer_guardian_id, amount, payment_date, method, reference, concept, notes, status, source, category, idempotency_key,
        payer_type, payer_name, payment_purpose, credit_status, collected_by_name, created_by_user_id,
        reconciliation_status, reconciled_at, reconciliation_reference, allocation_note, created_at, updated_at)
      values (r.organization_id, r.player_id, v_tutor, v_monto, v_hoy, v_metodo, 'Mercado Pago ' || p_provider_payment_id,
        coalesce(nullif(l->>'label', ''), 'Pago en línea') || case when v_n > 1 then ' (' || v_i || ' de ' || v_n || ')' else '' end,
        v_desglose, 'posted', 'mercadopago', coalesce(nullif(l->>'category', ''), 'Mensualidad'),
        'mp:' || p_provider_payment_id || case when v_n > 1 or v_i > 1 then ':' || v_i else '' end,
        'guardian', nullif(btrim(coalesce(v_pagador, '')), ''), 'billing', 'available', 'Mercado Pago', r.created_by_user_id,
        'approved', now(), p_provider_payment_id, 'Pagado en línea: ' || coalesce(l->>'label', 'cargo'), now(), now())
      returning id into v_pay;
      -- A su cargo, hasta lo que deba hoy.
      select cb.balance_due into v_saldo from app.charge_balances cb join app.charges c on c.id = cb.id
       where cb.id = v_cargo and cb.player_id = r.player_id and c.status = 'posted' and coalesce(cb.payer_type, 'guardian') <> 'sponsor';
      v_toma := least(v_monto, coalesce(v_saldo, 0));
      if v_toma > 0.004 then
        insert into app.payment_allocations(organization_id, payment_id, charge_id, amount)
        values (r.organization_id, v_pay, v_cargo, v_toma);
      end if;
      -- Si ya lo habían pagado en ventanilla, lo que sobra cubre lo siguiente (o queda a favor).
      if v_monto - v_toma > 0.004 then perform app.allocate_payment_oldest_first(v_pay); end if;
      v_pagos := v_pagos || v_pay;
      insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload, actor_user_id, request_id)
      values (r.organization_id, 'PaymentPosted', 'payment', v_pay,
              jsonb_build_object('player_id', r.player_id, 'amount', v_monto, 'payment_date', v_hoy, 'payerType', 'guardian',
                                 'collectedBy', 'Mercado Pago', 'source', 'mercadopago', 'chargeId', v_cargo,
                                 'category', l->>'category', 'label', l->>'label', 'onlinePaymentId', r.id),
              r.created_by_user_id, 'mp:' || p_provider_payment_id || ':' || v_i);
    end loop;
    update app.online_payments set payment_id = v_pagos[1], payment_ids = v_pagos where id = p_id;
    return jsonb_build_object('ok', true, 'estado', 'aprobado', 'paymentId', v_pagos[1], 'paymentIds', to_jsonb(v_pagos), 'kind', 'cuenta');
  end if;

  -- Cuenta, intento viejo sin líneas (antes de h113): un pago repartido de lo
  -- más viejo a lo más nuevo.
  if r.kind = 'cuenta' then
    insert into app.payments(organization_id, player_id, payer_guardian_id, amount, payment_date, method, reference, concept, status, source, category, idempotency_key,
      payer_type, payer_name, payment_purpose, credit_status, collected_by_name, created_by_user_id,
      reconciliation_status, reconciled_at, reconciliation_reference, created_at, updated_at)
    values (r.organization_id, r.player_id, v_tutor, r.amount, v_hoy, v_metodo, 'Mercado Pago ' || p_provider_payment_id,
      'Pago en línea', 'posted', 'mercadopago', 'Mensualidad', 'mp:' || p_provider_payment_id,
      'guardian', nullif(btrim(coalesce(v_pagador, '')), ''), 'billing', 'available', 'Mercado Pago', r.created_by_user_id,
      'approved', now(), p_provider_payment_id, now(), now())
    returning id into v_pay;
    perform app.allocate_payment_oldest_first(v_pay);
    update app.online_payments set payment_id = v_pay, payment_ids = array[v_pay] where id = p_id;
    insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload, actor_user_id, request_id)
    values (r.organization_id, 'PaymentPosted', 'payment', v_pay,
            jsonb_build_object('player_id', r.player_id, 'amount', r.amount, 'payment_date', v_hoy, 'payerType', 'guardian',
                               'collectedBy', 'Mercado Pago', 'source', 'mercadopago'),
            r.created_by_user_id, 'mp:' || p_provider_payment_id);
    return jsonb_build_object('ok', true, 'estado', 'aprobado', 'paymentId', v_pay, 'kind', 'cuenta');
  end if;

  -- Pedido de la tienda.
  select * into o from app.orders where id = r.order_id for update;
  v_pagado := private.order_paid_amount(o.organization_id, o.id);
  v_falta := round(coalesce(o.total, 0) - v_pagado, 2);
  if v_falta <= 0.004 then
    -- Ya estaba pagado (pagó también por transferencia): no se cobra doble; se avisa para devolver.
    update app.online_payments set note = 'El pedido ya estaba pagado: devolver este pago' where id = p_id;
    insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload)
    values (o.organization_id, 'OnlinePaymentDuplicate', 'order', o.id, jsonb_build_object('onlinePaymentId', r.id, 'providerPaymentId', p_provider_payment_id, 'amount', p_amount));
    return jsonb_build_object('ok', true, 'estado', 'aprobado', 'duplicado', true);
  end if;
  v_monto := least(r.amount, v_falta);
  select string_agg(coalesce(nullif(btrim(i.description), ''), 'Producto') || case when i.quantity <> 1 then ' x' || i.quantity else '' end, ', ' order by i.created_at)
    into v_productos from app.order_items i where i.order_id = o.id;
  insert into app.payments(organization_id, player_id, amount, payment_date, method, reference, concept, notes, status, source, category, idempotency_key,
    payer_type, payer_name, payment_purpose, credit_status, collected_by_name, created_by_user_id,
    reconciliation_status, reconciled_at, reconciliation_reference, created_at, updated_at)
  values (o.organization_id, o.player_id, v_monto, v_hoy, v_metodo, 'Mercado Pago ' || p_provider_payment_id,
    'Pedido ' || o.folio, 'Pago en línea Mercado Pago ' || p_provider_payment_id || ' · pedido ' || o.folio
      || coalesce(': ' || v_productos, ''), 'posted', 'mercadopago', 'Pedido Tienda', 'mp:' || p_provider_payment_id,
    'other', nullif(btrim(coalesce(v_pagador, o.customer_name, '')), ''), 'commerce', 'not_applicable', 'Mercado Pago', r.created_by_user_id,
    'approved', now(), p_provider_payment_id, now(), now())
  returning id into v_pay;
  insert into app.order_payments(organization_id, order_id, payment_id, amount) values (o.organization_id, o.id, v_pay, v_monto);
  update app.orders set status = case when v_pagado + v_monto + 0.005 >= total then 'paid' else 'partial_payment' end, updated_at = now()
   where id = o.id and status in ('pending_payment', 'partial_payment');
  update app.online_payments set payment_id = v_pay, payment_ids = array[v_pay] where id = p_id;
  insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload)
  values (o.organization_id, 'OrderPaymentPosted', 'order', o.id, jsonb_build_object('payment_id', v_pay, 'amount', v_monto, 'paid_total', v_pagado + v_monto, 'source', 'mercadopago'));
  return jsonb_build_object('ok', true, 'estado', 'aprobado', 'paymentId', v_pay, 'kind', 'pedido', 'folio', o.folio);
end $$;
revoke all on function private.pago_en_linea_aviso(uuid, text, text, numeric, text, text) from public, anon, authenticated;
grant execute on function private.pago_en_linea_aviso(uuid, text, text, numeric, text, text) to service_role;

-- Puerta del portal con los conceptos elegidos.
create or replace function public.v2_online_payment_portal_start(player_id uuid, folio text default null, charge_ids uuid[] default null)
returns jsonb language sql security definer set search_path to 'pg_catalog','private' as $$
  select private.pago_en_linea_portal_inicia(player_id, folio, charge_ids)
$$;
revoke all on function public.v2_online_payment_portal_start(uuid, text, uuid[]) from public, anon;
grant execute on function public.v2_online_payment_portal_start(uuid, text, uuid[]) to authenticated;

-- El pago de prueba del 07/12 (gafete de Ana Sofía) se queda (decisión de
-- Mich), pero con su categoría y concepto reales.
update app.payments p set category = private.categoria_cobro(c.charge_type),
       concept = private.etiqueta_cargo(c.charge_type, c.billing_period, c.concept),
       notes = coalesce(p.notes, 'Pago en línea Mercado Pago ' || p.reconciliation_reference || ' · total $' || to_char(p.amount, 'FM999,999,990.00')
                                 || ' · ' || private.etiqueta_cargo(c.charge_type, c.billing_period, c.concept)),
       updated_at = now()
  from app.payment_allocations a join app.charges c on c.id = a.charge_id
 where a.payment_id = p.id and a.status = 'posted' and p.source = 'mercadopago' and p.concept = 'Pago en línea'
   and (select count(*) from app.payment_allocations a2 where a2.payment_id = p.id and a2.status = 'posted') = 1;
