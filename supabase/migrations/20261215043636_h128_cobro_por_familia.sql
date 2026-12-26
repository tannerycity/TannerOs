-- h128 · Cobro por familia (15/12/2026)
--
-- Hermanos Tanner = los niños de un mismo tutor. Antes el portal mostraba y
-- cobraba por niño ("Agustín $350 · María $1,150"). Ahora:
--   · v2_portal_family_online_payment(player_id): lo que debe TODA la familia
--     del tutor que entra, con el niño y el mes de cada concepto, y un total.
--   · El pago en línea acepta conceptos de cualquier hijo del tutor (cada
--     línea lleva su playerId) y el aviso de Mercado Pago aplica cada línea al
--     niño correcto. Sin conceptos elegidos sigue igual: sólo ese niño.
--   · Permisos de imagen: cuando una familia cambia de Sí a No, lo ya publicado
--     se queda; el aviso a Marketing y Presidencia dice "no publiquen material
--     nuevo", ya no "retiren su material".
-- No cambia ningún precio, descuento ni cargo.

-- --------------------------------------------------------- familia del tutor
create or replace function private.portal_familia_ids(p_player_id uuid)
returns table(player_id uuid)
language sql stable security definer
set search_path to 'pg_catalog', 'app', 'private'
as $$
  select f.player_id from private.portal_player_ids() f
    join app.players pl on pl.id = f.player_id
   where pl.organization_id = (select organization_id from app.players where id = p_player_id)
     and private.portal_owns_player(p_player_id)
$$;
revoke all on function private.portal_familia_ids(uuid) from public, anon, authenticated;

create or replace function private.pago_en_linea_cargos_familia(p_player_id uuid, p_org uuid)
returns jsonb
language sql stable security definer
set search_path to ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'chargeId', cb.id,
           'playerId', cb.player_id,
           'playerName', coalesce(nullif(btrim(pl.first_name), ''), 'Tu Tanner'),
           'period', cb.billing_period,
           'label', private.etiqueta_cargo(cb.charge_type, cb.billing_period, cb.concept),
           'category', private.categoria_cobro(cb.charge_type),
           'type', cb.charge_type,
           'due', cb.due_date,
           'amount', round(cb.balance_due, 2))
         order by cb.billing_period nulls last, cb.due_date, pl.first_name, cb.created_at, cb.id), '[]'::jsonb)
    from app.charge_balances cb
    join app.charges c on c.id = cb.id
    join app.players pl on pl.id = cb.player_id
   where cb.player_id in (select f.player_id from private.portal_familia_ids(p_player_id) f)
     and cb.organization_id = p_org
     and c.status = 'posted' and cb.computed_status in ('pending', 'partial') and cb.balance_due > 0.004
     and coalesce(cb.payer_type, 'guardian') <> 'sponsor'
$$;
revoke all on function private.pago_en_linea_cargos_familia(uuid, uuid) from public, anon, authenticated;

create or replace function private.pago_en_linea_portal_familia(p_player_id uuid)
returns jsonb
language plpgsql stable security definer
set search_path to ''
as $$
declare v_org uuid; v_cargos jsonb; v_credito numeric; v_total numeric; v_hijos jsonb;
begin
  if not private.portal_owns_player(p_player_id) then raise exception 'Not authorized'; end if;
  select organization_id into v_org from app.players where id = p_player_id;
  v_cargos := private.pago_en_linea_cargos_familia(p_player_id, v_org);
  select round(coalesce(sum(private.pago_en_linea_credito(f.player_id, v_org)), 0), 2) into v_credito
    from private.portal_familia_ids(p_player_id) f;
  select round(coalesce(sum((c->>'amount')::numeric), 0), 2) into v_total from jsonb_array_elements(v_cargos) c;
  select coalesce(jsonb_agg(jsonb_build_object('id', pl.id, 'nombre', coalesce(nullif(btrim(pl.first_name), ''), 'Tu Tanner'))
           order by pl.first_name), '[]'::jsonb) into v_hijos
    from private.portal_familia_ids(p_player_id) f join app.players pl on pl.id = f.player_id;
  return jsonb_build_object('enabled', private.cobra_en_linea(v_org), 'hijos', v_hijos, 'cargos', v_cargos,
    'credito', v_credito, 'total', greatest(round(v_total - v_credito, 2), 0));
end $$;
revoke all on function private.pago_en_linea_portal_familia(uuid) from public, anon, authenticated;

create or replace function public.v2_portal_family_online_payment(player_id uuid)
returns jsonb
language sql stable security definer
set search_path to ''
as $$ select private.pago_en_linea_portal_familia($1) $$;
revoke all on function public.v2_portal_family_online_payment(uuid) from public, anon;
grant execute on function public.v2_portal_family_online_payment(uuid) to authenticated, service_role;

-- ------------------------------------------- inicia: conceptos de la familia
create or replace function private.pago_en_linea_portal_inicia(p_player_id uuid, p_folio text, p_charge_ids uuid[])
returns jsonb
language plpgsql security definer
set search_path to ''
as $$
declare
  v_user uuid := (select auth.uid()); v_org uuid; v_nombre text; v_monto numeric := 0; v_id uuid;
  g app.guardians; o app.orders%rowtype; v_titulo text; v_todas jsonb; v_lineas jsonb := '[]'::jsonb;
  v_credito numeric; v_quita numeric; v_n int; v_jug uuid; v_nombres text;
begin
  if v_user is null or not private.portal_owns_player(p_player_id) then raise exception 'Not authorized'; end if;
  select organization_id, btrim(concat_ws(' ', first_name, last_name)) into v_org, v_nombre from app.players where id = p_player_id;
  if not private.cobra_en_linea(v_org) then raise exception 'El club todavía no cobra en línea. Paga por transferencia.'; end if;
  g := private.portal_guardian();

  if nullif(btrim(coalesce(p_folio, '')), '') is null then
    if p_charge_ids is null or cardinality(p_charge_ids) = 0 then
      perform pg_advisory_xact_lock(hashtext('pago_en_linea_cuenta:' || p_player_id::text));
      v_lineas := private.pago_en_linea_cargos(p_player_id, v_org);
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
      -- h128: los conceptos pueden ser de cualquier hijo del tutor.
      for v_jug in select f.player_id from private.portal_familia_ids(p_player_id) f order by f.player_id loop
        perform pg_advisory_xact_lock(hashtext('pago_en_linea_cuenta:' || v_jug::text));
      end loop;
      v_todas := private.pago_en_linea_cargos_familia(p_player_id, v_org);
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
    select string_agg(distinct x.l->>'playerName', ' y ') into v_nombres
      from jsonb_array_elements(v_lineas) x(l) where x.l ? 'playerName';
    v_nombres := coalesce(case when v_nombres like '% y %' then v_nombres end, nullif(v_nombre, ''), 'mi Tanner');
    v_titulo := case when jsonb_array_length(v_lineas) = 1 then (v_lineas->0->>'label') || ' · ' || v_nombres
                     else jsonb_array_length(v_lineas) || ' conceptos · ' || v_nombres end;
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

-- ------------------------------------- aviso: cada línea a su hijo
create or replace function private.pago_en_linea_aviso(p_id uuid, p_provider_payment_id text, p_status text, p_amount numeric, p_method text, p_detail text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  r app.online_payments%rowtype; o app.orders%rowtype; v_estado text; v_pay uuid; v_pagado numeric; v_falta numeric; v_monto numeric;
  v_hoy date := (now() at time zone 'America/Mexico_City')::date; v_pagador text; v_tutor uuid;
  v_metodo text := case when p_method in ('credit_card', 'debit_card', 'prepaid_card') then 'card'
                        when p_method = 'bank_transfer' then 'transfer' else 'other' end;
  l jsonb; v_i int; v_n int; v_rev int; v_desglose text; v_pagos uuid[] := '{}'; v_saldo numeric; v_toma numeric; v_cargo uuid; v_productos text; v_jug uuid;
begin
  if coalesce(btrim(p_provider_payment_id), '') = '' then raise exception 'Falta el id del pago'; end if;
  select * into r from app.online_payments where id = p_id for update;
  if not found then raise exception 'Intento de pago no encontrado'; end if;
  v_estado := case p_status when 'approved' then 'aprobado' when 'rejected' then 'rechazado' when 'cancelled' then 'cancelado'
                when 'refunded' then 'reembolsado' when 'charged_back' then 'reembolsado'
                when 'partially_refunded' then 'reembolso_parcial' else 'pendiente' end;
  -- Ya se registró este pago: el aviso repetido no hace nada.
  if r.payment_id is not null and r.provider_payment_id = p_provider_payment_id and v_estado = 'aprobado' then
    return jsonb_build_object('ok', true, 'repetido', true, 'estado', r.status);
  end if;
  if v_estado <> 'aprobado' then
    -- h114: devolución completa o contracargo de un pago ya registrado → se
    -- deshace solo (como "Reembolsar" en Caja) y el cargo vuelve a deberse.
    if v_estado = 'reembolsado' and r.payment_id is not null then
      v_rev := private.pago_en_linea_revierte(p_id, p_provider_payment_id,
        case when p_status = 'charged_back' then 'Contracargo en Mercado Pago' else 'Mercado Pago devolvió el pago' end);
      update app.online_payments set status = 'reembolsado', method_detail = coalesce(p_detail, method_detail), updated_at = now() where id = p_id;
      return jsonb_build_object('ok', true, 'estado', 'reembolsado', 'revertidos', v_rev);
    end if;
    -- Devolución parcial: no se adivina qué concepto; queda marcada para Caja.
    if v_estado = 'reembolso_parcial' and r.payment_id is not null then
      if r.status <> 'reembolso_parcial' then
        update app.online_payments set status = 'reembolso_parcial', note = 'Mercado Pago devolvió una parte: corrige el pago en Caja',
          method_detail = coalesce(p_detail, method_detail), updated_at = now() where id = p_id;
        insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload)
        values (r.organization_id, 'OnlinePaymentPartiallyRefunded', 'payment', r.payment_id,
                jsonb_build_object('onlinePaymentId', r.id, 'paymentIds', to_jsonb(coalesce(r.payment_ids, array[r.payment_id])), 'providerPaymentId', p_provider_payment_id));
      end if;
      return jsonb_build_object('ok', true, 'estado', 'reembolso_parcial');
    end if;
    update app.online_payments set status = case when r.payment_id is not null then status else v_estado end,
      provider_payment_id = coalesce(provider_payment_id, p_provider_payment_id), method_detail = coalesce(p_detail, method_detail), updated_at = now()
     where id = p_id;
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
      -- h128: en un pago de familia cada línea dice de qué hijo es.
      v_jug := coalesce(nullif(l->>'playerId', '')::uuid, r.player_id);
      insert into app.payments(organization_id, player_id, payer_guardian_id, amount, payment_date, method, reference, concept, notes, status, source, category, idempotency_key,
        payer_type, payer_name, payment_purpose, credit_status, collected_by_name, created_by_user_id,
        reconciliation_status, reconciled_at, reconciliation_reference, allocation_note, created_at, updated_at)
      values (r.organization_id, v_jug, v_tutor, v_monto, v_hoy, v_metodo, 'Mercado Pago ' || p_provider_payment_id,
        coalesce(nullif(l->>'label', ''), 'Pago en línea') || case when v_n > 1 then ' (' || v_i || ' de ' || v_n || ')' else '' end,
        v_desglose, 'posted', 'mercadopago', coalesce(nullif(l->>'category', ''), 'Mensualidad'),
        'mp:' || p_provider_payment_id || case when v_n > 1 or v_i > 1 then ':' || v_i else '' end,
        'guardian', nullif(btrim(coalesce(v_pagador, '')), ''), 'billing', 'available', 'Mercado Pago', r.created_by_user_id,
        'approved', now(), p_provider_payment_id, 'Pagado en línea: ' || coalesce(l->>'label', 'cargo'), now(), now())
      returning id into v_pay;
      -- A su cargo, hasta lo que deba hoy.
      select cb.balance_due into v_saldo from app.charge_balances cb join app.charges c on c.id = cb.id
       where cb.id = v_cargo and cb.player_id = v_jug and c.status = 'posted' and coalesce(cb.payer_type, 'guardian') <> 'sponsor';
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
              jsonb_build_object('player_id', v_jug, 'amount', v_monto, 'payment_date', v_hoy, 'payerType', 'guardian',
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

-- ---------------------------- permisos de imagen: lo publicado se queda
create or replace function private.portal_decide_image_permissions(p_player_id uuid, p_decisiones jsonb)
returns jsonb
language plpgsql security definer
set search_path to 'pg_catalog', 'app', 'private'
as $$
declare g app.guardians; pl app.players; d app.consent_documents;
  k text; v jsonb; v_antes text; v_nueva text; v_retirados text[] := '{}';
  v_redes text; v_alguno_si boolean; v_nombre text;
  etiqueta constant jsonb := '{"club":"dentro del club","redes":"redes, transmisiones y página","publicidad":"publicidad del club","patrocinadores":"patrocinadores del club"}';
begin
  if not private.portal_owns_player(p_player_id) then raise exception 'Not authorized'; end if;
  if p_decisiones is null or jsonb_typeof(p_decisiones) <> 'object' or p_decisiones = '{}'::jsonb then
    raise exception 'Elige sí o no en cada uso';
  end if;
  select * into g from private.portal_guardian();
  select * into pl from app.players where id = p_player_id and organization_id = g.organization_id;
  if pl.id is null then raise exception 'Not authorized'; end if;

  for k, v in select * from jsonb_each(p_decisiones) loop
    if k not in ('club','redes','publicidad','patrocinadores') then raise exception 'Uso desconocido: %', k; end if;
    if jsonb_typeof(v) <> 'boolean' then raise exception 'Elige sí o no en cada uso'; end if;
    v_nueva := case when v::text = 'true' then 'si' else 'no' end;
    select decision into v_antes from app.player_image_permissions where player_id = p_player_id and uso = k;
    if v_antes is distinct from v_nueva then
      insert into app.player_image_permissions(organization_id, player_id, uso, decision, decided_at, decided_by_user_id, guardian_id, origen)
      values (g.organization_id, p_player_id, k, v_nueva, now(), auth.uid(), g.id, 'portal')
      on conflict (player_id, uso) do update set decision = excluded.decision, decided_at = now(),
        decided_by_user_id = excluded.decided_by_user_id, guardian_id = excluded.guardian_id,
        origen = 'portal', texto_version = 2;
      insert into app.domain_events(organization_id,event_type,aggregate_type,aggregate_id,payload,actor_user_id)
      values (g.organization_id,'ImagePermissionDecided','player',p_player_id,
              jsonb_build_object('uso',k,'antes',v_antes,'despues',v_nueva,'texto_version',2,'origen','portal_familias'), auth.uid());
      if v_antes = 'si' and v_nueva = 'no' then v_retirados := v_retirados || (etiqueta->>k); end if;
    end if;
  end loop;

  -- players.image_consent = respuesta de "redes" (la llave de Fotos y redes).
  select decision into v_redes from app.player_image_permissions where player_id = p_player_id and uso = 'redes';
  select bool_or(decision = 'si') into v_alguno_si from app.player_image_permissions where player_id = p_player_id;
  select * into d from app.consent_documents where organization_id = g.organization_id and code = 'uso_de_imagen' and active;
  if v_redes is not null then
    perform set_config('tanner.imagen_por_uso', 'on', true);
    update app.players set
      image_consent = (v_redes = 'si'),
      image_consent_at = case when v_redes = 'si' then coalesce(image_consent_at, now()) else null end,
      privacy_notice_version = coalesce(nullif(trim(privacy_notice_version),''),
                               case when d.id is null then 'portal' else 'uso_de_imagen v'||d.version end),
      updated_at = now()
    where id = p_player_id;
  end if;
  if d.id is not null then
    insert into app.consent_acceptances(organization_id,document_id,document_version,player_id,guardian_id,accepted_by_user_id,decision)
    values (g.organization_id, d.id, d.version, p_player_id, g.id, auth.uid(),
            case when coalesce(v_alguno_si,false) then 'accepted' else 'declined' end)
    on conflict (document_id, document_version, player_id) do update
      set decision = excluded.decision, guardian_id = excluded.guardian_id,
          accepted_by_user_id = excluded.accepted_by_user_id, accepted_at = now();
  end if;

  -- h128: lo ya publicado se queda; desde hoy no se publica material nuevo.
  if array_length(v_retirados, 1) > 0 then
    v_nombre := trim(coalesce(pl.first_name,'')||' '||coalesce(pl.last_name,''));
    perform private.publish_system_announcement(g.organization_id,
      'Fotos: '||v_nombre,
      'La familia de '||v_nombre||' (' || coalesce(pl.category,'sin categoría') || ') ya no autoriza: '
        || array_to_string(v_retirados, ', ') || '. Lo ya publicado se queda. Desde hoy no publiquen fotos ni video nuevos de '
        || coalesce(nullif(btrim(pl.first_name),''), v_nombre) || ' en esos canales.',
      'role', r.rol, 'imagen_retiro', p_player_id)
    from (values ('Marketing'),('Presidencia')) r(rol);
  end if;

  return jsonb_build_object('ok', true, 'permisos', private.imagen_por_uso(p_player_id));
end $$;
revoke all on function private.portal_decide_image_permissions(uuid, jsonb) from public, anon, authenticated;;
