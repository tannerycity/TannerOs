-- h112 · Pago en línea de TODO con Mercado Pago (aplicada el 07/12/2026)
--
-- Antes h50 (28/10/2026), que sólo cobraba pedidos de la tienda y nunca se
-- aplicó. Presidencia (01/12/2026): "todo lo que se pueda pagar por ahí:
-- mensualidades, inscripción, arbitrajes, uniformes, todo" y "la comisión la
-- absorbe el club". Este archivo reemplaza a h50 completo.
--
-- Qué se paga en línea:
--   cuenta  El saldo de cargos del Tanner: cualquier charge con balance_due > 0
--           (mensualidad, inscripción, arbitrajes, recargos, estacionamiento,
--           otros). Se registra como un pago normal de la cuenta y se reparte con
--           app.allocate_payment_oldest_first: lo más viejo primero, igual que
--           Taquilla. Lo que sobre (si alguien pagó en ventanilla mientras tanto)
--           queda como saldo a favor.
--   pedido  Lo que falta de un pedido de la tienda (uniformes, kits). Igual que
--           h50: app.payments + app.order_payments y el pedido pasa a 'paid'.
--
-- Comisión: la absorbe el club. La familia paga exactamente su saldo; Mercado
-- Pago descuenta su comisión del depósito al club. Aquí no hay recargo.
--
-- Cómo funciona:
--   1. Portal de familias: "Pagar con tarjeta". La Edge Function pago-en-linea
--      llama con la sesión de la familia a v2_online_payment_portal_start, que
--      revisa que el Tanner sea suyo (private.portal_owns_player), calcula lo
--      que debe y abre el intento (app.online_payments, 'creado').
--      Tienda pública: igual que h50, con pedido + folio.
--   2. La función crea la preferencia en Mercado Pago (external_reference = id
--      del intento) y manda a la familia a pagar: tarjeta, OXXO, saldo MP, MSI.
--   3. Mercado Pago avisa al webhook. La función verifica la firma, CONSULTA el
--      pago en la API (nunca cree el cuerpo del aviso) y llama a
--      private.pago_en_linea_aviso.
--   4. Aprobado y cuadra el monto: se registra el pago (llave mp:<id>, ya
--      conciliado). Repetir el aviso no duplica.
--
-- Mientras el club no tenga settings.paymentInstructions.online.enabled = true
-- el portal y la tienda no enseñan el botón y todo responde "no configurado".

create table if not exists app.online_payments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  kind text not null default 'pedido' check (kind in ('pedido', 'cuenta')),
  order_id uuid references app.orders(id),
  player_id uuid references app.players(id),
  created_by_user_id uuid,
  provider text not null default 'mercadopago' check (provider in ('mercadopago')),
  status text not null default 'creado' check (status in ('creado', 'pendiente', 'aprobado', 'rechazado', 'cancelado', 'reembolsado')),
  amount numeric(12,2) not null check (amount > 0),
  currency text not null default 'MXN',
  preference_id text,
  provider_payment_id text,
  method_detail text,
  payment_id uuid references app.payments(id),
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint online_payments_que_se_paga check (
    (kind = 'pedido' and order_id is not null) or (kind = 'cuenta' and player_id is not null and order_id is null))
);
create index if not exists online_payments_order on app.online_payments(order_id) where order_id is not null;
create index if not exists online_payments_player on app.online_payments(player_id) where player_id is not null;
create unique index if not exists online_payments_provider_id on app.online_payments(provider, provider_payment_id) where provider_payment_id is not null;
alter table app.online_payments enable row level security;
revoke all on app.online_payments from anon, authenticated;

-- ¿El club cobra en línea? Lo dice settings.paymentInstructions.online.
create or replace function private.cobra_en_linea(p_org uuid)
returns boolean language sql stable security definer set search_path to '' as $$
  select coalesce((o.settings->'paymentInstructions'->'online'->>'enabled')::boolean, false)
    from public.organizations o where o.id = p_org
$$;
revoke all on function private.cobra_en_linea(uuid) from public, anon, authenticated;

create or replace function private.pago_en_linea_club(p_org uuid)
returns text language sql stable security definer set search_path to '' as $$
  select coalesce(nullif(btrim(settings->>'brand'), ''), name) from public.organizations where id = p_org
$$;
revoke all on function private.pago_en_linea_club(uuid) from public, anon, authenticated;

-- Lo que falta de un pedido (0 si ya no se puede pagar).
create or replace function private.pago_en_linea_falta_pedido(p_order app.orders)
returns numeric language sql stable security definer set search_path to '' as $$
  select case when p_order.status in ('pending_payment', 'partial_payment')
              then greatest(round(coalesce(p_order.total, 0) - private.order_paid_amount(p_order.organization_id, p_order.id), 2), 0)
              else 0 end
$$;
revoke all on function private.pago_en_linea_falta_pedido(app.orders) from public, anon, authenticated;

-- 1a. Tienda pública: abrir el intento de un pedido. Pide el folio además del
-- id: sólo quien hizo el pedido los tiene.
create or replace function private.pago_en_linea_inicia(p_order_id uuid, p_folio text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare o app.orders%rowtype; v_falta numeric; v_id uuid;
begin
  select * into o from app.orders where id = p_order_id and folio = btrim(coalesce(p_folio, '')) for update;
  if not found then raise exception 'Pedido no encontrado'; end if;
  if not private.cobra_en_linea(o.organization_id) then raise exception 'Este club todavía no cobra en línea'; end if;
  v_falta := private.pago_en_linea_falta_pedido(o);
  if v_falta <= 0.004 then raise exception 'Este pedido ya está pagado'; end if;
  insert into app.online_payments(organization_id, kind, order_id, player_id, amount)
  values (o.organization_id, 'pedido', o.id, o.player_id, v_falta) returning id into v_id;
  return jsonb_build_object('id', v_id, 'organizationId', o.organization_id, 'kind', 'pedido', 'folio', o.folio,
    'title', 'Pedido ' || o.folio, 'amount', v_falta, 'club', private.pago_en_linea_club(o.organization_id),
    'customerName', o.customer_name, 'customerEmail', o.customer_email, 'customerPhone', o.customer_phone);
end $$;
revoke all on function private.pago_en_linea_inicia(uuid, text) from public, anon, authenticated;
grant execute on function private.pago_en_linea_inicia(uuid, text) to service_role;

-- 1b. Portal de familias: abrir el intento con la sesión de la familia.
--   p_folio null → el saldo de cargos del Tanner (todo lo que debe).
--   p_folio      → lo que falta de ese pedido de la tienda del Tanner.
create or replace function private.pago_en_linea_portal_inicia(p_player_id uuid, p_folio text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_user uuid := (select auth.uid()); v_org uuid; v_nombre text; v_monto numeric; v_id uuid;
  g app.guardians; o app.orders%rowtype; v_titulo text;
begin
  if v_user is null or not private.portal_owns_player(p_player_id) then raise exception 'Not authorized'; end if;
  select organization_id, btrim(concat_ws(' ', first_name, last_name)) into v_org, v_nombre from app.players where id = p_player_id;
  if not private.cobra_en_linea(v_org) then raise exception 'El club todavía no cobra en línea. Paga por transferencia.'; end if;
  g := private.portal_guardian();

  if nullif(btrim(coalesce(p_folio, '')), '') is null then
    -- Serializa dos clics seguidos sobre la misma cuenta.
    perform pg_advisory_xact_lock(hashtext('pago_en_linea_cuenta:' || p_player_id::text));
    select coalesce(sum(cb.balance_due), 0) into v_monto from app.charge_balances cb
     where cb.player_id = p_player_id and cb.organization_id = v_org and cb.balance_due > 0;
    v_monto := round(v_monto - coalesce((select sum(pb.available_credit) from app.payment_balances pb
                                          where pb.player_id = p_player_id and pb.organization_id = v_org and pb.available_credit > 0), 0), 2);
    if v_monto <= 0.004 then raise exception 'No tienes saldo pendiente'; end if;
    insert into app.online_payments(organization_id, kind, player_id, amount, created_by_user_id)
    values (v_org, 'cuenta', p_player_id, v_monto, v_user) returning id into v_id;
    v_titulo := 'Cuenta de ' || coalesce(nullif(v_nombre, ''), 'mi Tanner');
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
    'folio', o.folio, 'title', v_titulo, 'amount', v_monto, 'club', private.pago_en_linea_club(v_org),
    'customerName', nullif(btrim(concat_ws(' ', g.first_name, g.last_name)), ''), 'customerEmail', nullif(btrim(coalesce(g.email, '')), ''));
end $$;
revoke all on function private.pago_en_linea_portal_inicia(uuid, text) from public, anon, authenticated;

-- Lo que el portal necesita para pintar los botones: ¿cobra en línea? ¿cuánto
-- de la cuenta? ¿qué pedidos tienen algo por pagar?
create or replace function private.pago_en_linea_portal_info(p_player_id uuid)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare v_org uuid; v_cuenta numeric; v_pedidos jsonb;
begin
  if not private.portal_owns_player(p_player_id) then raise exception 'Not authorized'; end if;
  select organization_id into v_org from app.players where id = p_player_id;
  if not private.cobra_en_linea(v_org) then return jsonb_build_object('enabled', false); end if;
  select round(coalesce(sum(cb.balance_due), 0) - coalesce((select sum(pb.available_credit) from app.payment_balances pb
                where pb.player_id = p_player_id and pb.organization_id = v_org and pb.available_credit > 0), 0), 2)
    into v_cuenta from app.charge_balances cb where cb.player_id = p_player_id and cb.organization_id = v_org and cb.balance_due > 0;
  select coalesce(jsonb_agg(jsonb_build_object('folio', x.folio, 'falta', x.falta) order by x.created_at), '[]'::jsonb) into v_pedidos
    from (select o.folio, o.created_at, private.pago_en_linea_falta_pedido(o) falta from app.orders o
           where o.player_id = p_player_id and o.organization_id = v_org and o.archived_at is null
             and o.status in ('pending_payment', 'partial_payment')) x
   where x.falta > 0.004;
  return jsonb_build_object('enabled', true, 'cuenta', greatest(v_cuenta, 0), 'pedidos', v_pedidos);
end $$;
revoke all on function private.pago_en_linea_portal_info(uuid) from public, anon, authenticated;

create or replace function private.pago_en_linea_preferencia(p_id uuid, p_preference text)
returns void language sql security definer set search_path to '' as $$
  update app.online_payments set preference_id = p_preference, updated_at = now() where id = p_id
$$;
revoke all on function private.pago_en_linea_preferencia(uuid, text) from public, anon, authenticated;
grant execute on function private.pago_en_linea_preferencia(uuid, text) to service_role;

-- 3-4. El aviso, ya consultado contra Mercado Pago. p_status es el de Mercado
-- Pago (approved, pending, in_process, rejected, cancelled, refunded,
-- charged_back); p_method su payment_type_id (credit_card, debit_card,
-- ticket, bank_transfer, account_money...).
create or replace function private.pago_en_linea_aviso(p_id uuid, p_provider_payment_id text, p_status text, p_amount numeric, p_method text, p_detail text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  r app.online_payments%rowtype; o app.orders%rowtype; v_estado text; v_pay uuid; v_pagado numeric; v_falta numeric; v_monto numeric;
  v_hoy date := (now() at time zone 'America/Mexico_City')::date; v_pagador text; v_tutor uuid;
  v_metodo text := case when p_method in ('credit_card', 'debit_card', 'prepaid_card') then 'card'
                        when p_method = 'bank_transfer' then 'transfer' else 'other' end;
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
              jsonb_build_object('onlinePaymentId', r.id, 'kind', r.kind, 'orderId', r.order_id, 'playerId', r.player_id, 'providerPaymentId', p_provider_payment_id));
    end if;
    return jsonb_build_object('ok', true, 'estado', v_estado);
  end if;
  if abs(coalesce(p_amount, 0) - r.amount) > 0.01 then raise exception 'El monto pagado (%) no cuadra con el del intento (%)', p_amount, r.amount; end if;
  update app.online_payments set status = 'aprobado', provider_payment_id = p_provider_payment_id, method_detail = p_detail, updated_at = now() where id = p_id;
  select g.id, nullif(btrim(concat_ws(' ', g.first_name, g.last_name)), '') into v_tutor, v_pagador
    from app.guardians g where g.user_id = r.created_by_user_id and g.organization_id = r.organization_id limit 1;

  -- Cuenta del Tanner: un pago normal, repartido de lo más viejo a lo más nuevo.
  -- Si mientras tanto pagó en ventanilla, lo que sobre queda como saldo a favor
  -- (es dinero de la familia y se aplica solo a su siguiente cargo).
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
    update app.online_payments set payment_id = v_pay where id = p_id;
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
  insert into app.payments(organization_id, player_id, amount, payment_date, method, reference, concept, status, source, category, idempotency_key,
    payer_type, payer_name, payment_purpose, credit_status, collected_by_name, created_by_user_id,
    reconciliation_status, reconciled_at, reconciliation_reference, created_at, updated_at)
  values (o.organization_id, o.player_id, v_monto, v_hoy, v_metodo, 'Mercado Pago ' || p_provider_payment_id,
    'Pago en línea pedido ' || o.folio, 'posted', 'mercadopago', 'Pedido Tienda', 'mp:' || p_provider_payment_id,
    'other', nullif(btrim(coalesce(v_pagador, o.customer_name, '')), ''), 'commerce', 'not_applicable', 'Mercado Pago', r.created_by_user_id,
    'approved', now(), p_provider_payment_id, now(), now())
  returning id into v_pay;
  insert into app.order_payments(organization_id, order_id, payment_id, amount) values (o.organization_id, o.id, v_pay, v_monto);
  update app.orders set status = case when v_pagado + v_monto + 0.005 >= total then 'paid' else 'partial_payment' end, updated_at = now()
   where id = o.id and status in ('pending_payment', 'partial_payment');
  update app.online_payments set payment_id = v_pay where id = p_id;
  insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload)
  values (o.organization_id, 'OrderPaymentPosted', 'order', o.id, jsonb_build_object('payment_id', v_pay, 'amount', v_monto, 'paid_total', v_pagado + v_monto, 'source', 'mercadopago'));
  return jsonb_build_object('ok', true, 'estado', 'aprobado', 'paymentId', v_pay, 'kind', 'pedido', 'folio', o.folio);
end $$;
revoke all on function private.pago_en_linea_aviso(uuid, text, text, numeric, text, text) from public, anon, authenticated;
grant execute on function private.pago_en_linea_aviso(uuid, text, text, numeric, text, text) to service_role;

-- Puertas de PostgREST (sólo ve public).
-- Tienda y aviso: sólo service_role.
create or replace function public.v2_online_payment_start(order_id uuid, folio text)
returns jsonb language sql security definer set search_path to 'pg_catalog','private' as $$
  select private.pago_en_linea_inicia(order_id, folio)
$$;
revoke all on function public.v2_online_payment_start(uuid, text) from public, anon, authenticated;
grant execute on function public.v2_online_payment_start(uuid, text) to service_role;

create or replace function public.v2_online_payment_preference(attempt_id uuid, preference_id text)
returns void language sql security definer set search_path to 'pg_catalog','private' as $$
  select private.pago_en_linea_preferencia(attempt_id, preference_id)
$$;
revoke all on function public.v2_online_payment_preference(uuid, text) from public, anon, authenticated;
grant execute on function public.v2_online_payment_preference(uuid, text) to service_role;

create or replace function public.v2_online_payment_notice(attempt_id uuid, provider_payment_id text, status text, amount numeric, method text, detail text)
returns jsonb language sql security definer set search_path to 'pg_catalog','private' as $$
  select private.pago_en_linea_aviso(attempt_id, provider_payment_id, status, amount, method, detail)
$$;
revoke all on function public.v2_online_payment_notice(uuid, text, text, numeric, text, text) from public, anon, authenticated;
grant execute on function public.v2_online_payment_notice(uuid, text, text, numeric, text, text) to service_role;

-- Portal: la familia con su sesión (el candado es portal_owns_player).
create or replace function public.v2_online_payment_portal_start(player_id uuid, folio text default null)
returns jsonb language sql security definer set search_path to 'pg_catalog','private' as $$
  select private.pago_en_linea_portal_inicia(player_id, folio)
$$;
revoke all on function public.v2_online_payment_portal_start(uuid, text) from public, anon;
grant execute on function public.v2_online_payment_portal_start(uuid, text) to authenticated;

create or replace function public.v2_portal_online_payment(player_id uuid)
returns jsonb language sql stable security definer set search_path to 'pg_catalog','private' as $$
  select private.pago_en_linea_portal_info(player_id)
$$;
revoke all on function public.v2_portal_online_payment(uuid) from public, anon;
grant execute on function public.v2_portal_online_payment(uuid) to authenticated;

-- La tienda pública sabe si enseñar "Pagar ahora" (y con quién).
create or replace function public.v2_public_payment_info(club_key text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v_org uuid; v_s jsonb;
begin
  v_org := private.public_organization(club_key);
  if v_org is null then raise exception 'Club not found'; end if;
  select settings into v_s from public.organizations where id = v_org;
  return jsonb_build_object(
    'transfer', v_s->'paymentInstructions'->'transfer',
    'methods', coalesce(v_s->'paymentInstructions'->'methods', '[]'::jsonb),
    'delivery', nullif(trim(coalesce(v_s->'paymentInstructions'->>'delivery', '')), ''),
    'whatsapp', nullif(regexp_replace(coalesce(v_s->>'whatsappNumber', ''), '\D', '', 'g'), ''),
    'online', case when private.cobra_en_linea(v_org) then 'mercadopago' end);
end
$$;;
