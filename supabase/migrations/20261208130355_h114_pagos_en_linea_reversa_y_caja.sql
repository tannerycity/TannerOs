-- h114 · Pagos en línea: reversa automática, lista en Caja y "Revisar con Mercado Pago" (08/12/2026).
-- Ver supabase/migrations/20261208060000_h114_pagos_en_linea_reversa_y_caja.sql

alter table app.online_payments drop constraint if exists online_payments_status_check;
alter table app.online_payments add constraint online_payments_status_check
  check (status in ('creado', 'pendiente', 'aprobado', 'rechazado', 'cancelado', 'reembolsado', 'reembolso_parcial'));
create index if not exists online_payments_org_fecha on app.online_payments(organization_id, created_at desc);

create or replace function private.pago_en_linea_revierte(p_id uuid, p_provider text, p_motivo text)
returns int language plpgsql security definer set search_path to '' as $$
declare
  r app.online_payments%rowtype; v app.payments%rowtype; v_pay uuid; v_n int := 0; o app.orders%rowtype; v_pagado numeric;
  v_hoy date := (now() at time zone 'America/Mexico_City')::date;
begin
  select * into r from app.online_payments where id = p_id for update;
  if not found then raise exception 'Intento de pago no encontrado'; end if;
  foreach v_pay in array coalesce(r.payment_ids, array[r.payment_id]) loop
    continue when v_pay is null;
    select * into v from app.payments where id = v_pay for update;
    continue when not found or v.status <> 'posted';
    update app.payment_allocations set status = 'reversed', reversed_at = now(), reversal_reason = p_motivo
     where payment_id = v_pay and status = 'posted';
    if not exists (select 1 from app.refunds where organization_id = v.organization_id and idempotency_key = 'mp-refund:' || v_pay) then
      insert into app.refunds(organization_id, payment_id, amount, refund_date, method, reference, reason, status, idempotency_key, created_at, updated_at)
      values (v.organization_id, v_pay, v.amount, v_hoy, coalesce(nullif(v.method, ''), 'card'), 'Mercado Pago ' || coalesce(p_provider, ''), p_motivo, 'posted',
              'mp-refund:' || v_pay, now(), now());
    end if;
    update app.payments set status = 'refunded', voided_at = now(), void_reason = p_motivo, updated_at = now() where id = v_pay;
    v_n := v_n + 1;
  end loop;
  if r.kind = 'pedido' and r.order_id is not null then
    select * into o from app.orders where id = r.order_id for update;
    v_pagado := private.order_paid_amount(o.organization_id, o.id);
    update app.orders set status = case when v_pagado > 0.004 then 'partial_payment' else 'pending_payment' end, updated_at = now()
     where id = o.id and status in ('paid', 'partial_payment');
  end if;
  if v_n > 0 then
    insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload)
    values (r.organization_id, 'OnlinePaymentReversed', 'payment', coalesce(r.payment_id, r.payment_ids[1]),
            jsonb_build_object('onlinePaymentId', r.id, 'kind', r.kind, 'playerId', r.player_id, 'orderId', r.order_id,
                               'paymentIds', to_jsonb(coalesce(r.payment_ids, array[r.payment_id])), 'providerPaymentId', p_provider, 'motivo', p_motivo));
  end if;
  return v_n;
end $$;
revoke all on function private.pago_en_linea_revierte(uuid, text, text) from public, anon, authenticated;

do $do$
declare d text := pg_get_functiondef('private.pago_en_linea_aviso(uuid,text,text,numeric,text,text)'::regprocedure); o text;
begin
  o := d;
  d := replace(d, $q$when 'refunded' then 'reembolsado' when 'charged_back' then 'reembolsado' else 'pendiente' end;$q$,
                  $q$when 'refunded' then 'reembolsado' when 'charged_back' then 'reembolsado'
                when 'partially_refunded' then 'reembolso_parcial' else 'pendiente' end;$q$);
  d := replace(d, $q$l jsonb; v_i int; v_n int; v_desglose text;$q$, $q$l jsonb; v_i int; v_n int; v_rev int; v_desglose text;$q$);
  d := replace(d, $q$  if v_estado <> 'aprobado' then
    update app.online_payments set status = case when r.payment_id is not null and v_estado <> 'reembolsado' then status else v_estado end,
      provider_payment_id = coalesce(provider_payment_id, p_provider_payment_id), method_detail = coalesce(p_detail, method_detail), updated_at = now()
     where id = p_id;
    if v_estado = 'reembolsado' and r.payment_id is not null then
      insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload)
      values (r.organization_id, 'OnlinePaymentRefunded', 'payment', r.payment_id,
              jsonb_build_object('onlinePaymentId', r.id, 'kind', r.kind, 'orderId', r.order_id, 'playerId', r.player_id,
                                 'paymentIds', to_jsonb(coalesce(r.payment_ids, array[r.payment_id])), 'providerPaymentId', p_provider_payment_id));
    end if;
    return jsonb_build_object('ok', true, 'estado', v_estado);
  end if;$q$, $q$  if v_estado <> 'aprobado' then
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
  end if;$q$);
  if d = o or position('pago_en_linea_revierte' in d) = 0 or position('partially_refunded' in d) = 0 or position('v_rev int' in d) = 0 then
    raise exception 'h114: la función del aviso no coincide con la esperada';
  end if;
  execute d;
end $do$;

create or replace function private.pagos_en_linea_lista(p_org uuid, p_limit int)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare v_items jsonb; v_resumen jsonb;
begin
  if not private.has_any_module_access(p_org, array['billing', 'taquilla'], false) then raise exception 'Not authorized'; end if;
  select coalesce(jsonb_agg(x order by x->>'createdAt' desc), '[]'::jsonb) into v_items from (
    select jsonb_build_object(
      'id', op.id, 'createdAt', op.created_at, 'updatedAt', op.updated_at, 'kind', op.kind, 'status', op.status, 'amount', op.amount,
      'tanner', nullif(btrim(concat_ws(' ', pl.first_name, pl.last_name)), ''),
      'folio', o.folio,
      'conceptos', case when op.kind = 'pedido' then 'Pedido ' || coalesce(o.folio, '')
                        else (select string_agg(l->>'label', ', ' order by i) from jsonb_array_elements(op.lines) with ordinality t(l, i)) end,
      'metodo', op.method_detail, 'orden', op.preference_id, 'nota', op.note,
      'pagos', coalesce(cardinality(op.payment_ids), case when op.payment_id is null then 0 else 1 end),
      'atencion', case when op.note is not null then op.note
                       when op.status = 'reembolso_parcial' then 'Mercado Pago devolvió una parte: corrige el pago en Caja'
                       when op.status = 'aprobado' and op.payment_id is null then 'Aprobado sin registrar: revisa con Mercado Pago' end,
      'porRevisar', op.status in ('creado', 'pendiente') and op.preference_id is not null and op.created_at > now() - interval '30 days'
    ) x
    from app.online_payments op
    left join app.players pl on pl.id = op.player_id
    left join app.orders o on o.id = op.order_id
    where op.organization_id = p_org
      and coalesce(op.provider_payment_id, '') not like 'sin-correo-%'
    order by op.created_at desc
    limit greatest(1, least(coalesce(p_limit, 80), 300))
  ) s;
  select jsonb_build_object(
    'aprobadoMes', coalesce(sum(op.amount) filter (where op.status = 'aprobado' and op.created_at >= date_trunc('month', now() at time zone 'America/Mexico_City')), 0),
    'pagosMes', count(*) filter (where op.status = 'aprobado' and op.created_at >= date_trunc('month', now() at time zone 'America/Mexico_City')),
    'atencion', count(*) filter (where op.note is not null or op.status = 'reembolso_parcial' or (op.status = 'aprobado' and op.payment_id is null)),
    'porRevisar', count(*) filter (where op.status in ('creado', 'pendiente') and op.preference_id is not null and op.created_at > now() - interval '30 days'))
    into v_resumen from app.online_payments op where op.organization_id = p_org and coalesce(op.provider_payment_id, '') not like 'sin-correo-%';
  return jsonb_build_object('enabled', private.cobra_en_linea(p_org), 'resumen', v_resumen, 'items', v_items);
end $$;
revoke all on function private.pagos_en_linea_lista(uuid, int) from public, anon, authenticated;

create or replace function public.v2_online_payments(organization_id uuid, max_rows int default 80)
returns jsonb language sql stable security definer set search_path to 'pg_catalog','private' as $$
  select private.pagos_en_linea_lista(organization_id, max_rows)
$$;
revoke all on function public.v2_online_payments(uuid, int) from public, anon;
grant execute on function public.v2_online_payments(uuid, int) to authenticated;

create or replace function private.pagos_en_linea_por_revisar(p_org uuid, p_id uuid)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
  if not private.has_any_module_access(p_org, array['billing', 'taquilla'], false) then raise exception 'Not authorized'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', op.id, 'orden', op.preference_id))
    from (select id, preference_id from app.online_payments op
           where op.organization_id = p_org and op.preference_id is not null
             and (case when p_id is not null then op.id = p_id
                       else op.status in ('creado', 'pendiente') and op.created_at > now() - interval '30 days' end)
           order by op.created_at desc limit 25) op), '[]'::jsonb);
end $$;
revoke all on function private.pagos_en_linea_por_revisar(uuid, uuid) from public, anon, authenticated;

create or replace function public.v2_online_payments_to_check(organization_id uuid, attempt_id uuid default null)
returns jsonb language sql stable security definer set search_path to 'pg_catalog','private' as $$
  select private.pagos_en_linea_por_revisar(organization_id, attempt_id)
$$;
revoke all on function public.v2_online_payments_to_check(uuid, uuid) from public, anon;
grant execute on function public.v2_online_payments_to_check(uuid, uuid) to authenticated;
;
