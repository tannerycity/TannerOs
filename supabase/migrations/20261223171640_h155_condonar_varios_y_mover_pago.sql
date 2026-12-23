-- h155 · Condonar varios y mover un pago, desde el mes de la ficha del Tanner.
--
-- Presidencia, 23/12/2026: "si le das clic al mes, que puedas ver cuándo se hizo
-- ese pago y que tenga el botón de condonar... muchísimo más fácil que Ajustar".
-- Venía de corregir a mano las cuentas de Iker y Jorge: la Academia de porteros
-- mal configurada se cobraba aparte y el pago de la mensualidad se aplicó a la
-- academia, así que el mes salía "sin pagar" aunque sí pagaron.
--
-- Tres funciones:
--   · v2_player_month_detail: los cargos de un mes con sus pagos (fecha, método,
--     monto) y lo que ya se quitó (condonación, descuento...). Lo ve quien ve el
--     estado de cuenta (billing o accounting).
--   · v2_waive_charges: condona de una vez lo que se debe de varios cargos de un
--     Tanner, con un solo motivo. Todo o nada. Cada cargo pasa por el mismo
--     camino de siempre (autorización + ajuste), así que cada uno queda en
--     "Cambios al saldo" con su motivo y su autor.
--   · v2_move_payment: "este pago era de otro mes". Saca un monto de un cargo y
--     lo pone en otro cargo abierto del mismo Tanner. No se crea ni se borra
--     dinero: el pago es el mismo, sólo cambia a qué cargo cubre.
--
-- Quién: Presidencia o Contabilidad con escritura (el mismo canAdjust del
-- estado de cuenta). Nada se borra: las asignaciones movidas quedan marcadas y
-- el evento PaymentReallocatedByCorrection guarda de dónde a dónde y por qué.

create or replace function private.query_player_month_detail(p_organization_id uuid, p_player_id uuid, p_period date)
returns jsonb language plpgsql stable security definer
set search_path to 'pg_catalog','app','public','private' as $$
declare v_mes date := date_trunc('month', p_period)::date;
begin
  if not private.has_any_module_access(p_organization_id, array['billing','accounting'], false)
    then raise exception 'Not authorized'; end if;
  if not exists (select 1 from app.players where id = p_player_id and organization_id = p_organization_id)
    then raise exception 'Player not found'; end if;

  return jsonb_build_object(
    'period', v_mes,
    'canAdjust', (private.is_presidency(p_organization_id) or private.has_module_access(p_organization_id,'accounting',true)),
    'charges', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id, 'type', c.charge_type, 'concept', c.concept, 'amount', c.amount,
        'dueDate', c.due_date, 'balance', coalesce(b.balance_due, 0), 'parentId', c.parent_charge_id,
        'adjusted', coalesce((select sum(a.amount) from app.charge_adjustments a
                               where a.charge_id = c.id and a.status = 'posted'), 0),
        'adjustments', coalesce((select jsonb_agg(jsonb_build_object(
              'type', a.adjustment_type, 'amount', a.amount, 'reason', a.reason, 'at', a.created_at)
              order by a.created_at)
            from app.charge_adjustments a where a.charge_id = c.id and a.status = 'posted'), '[]'::jsonb),
        'payments', coalesce((select jsonb_agg(jsonb_build_object(
              'paymentId', py.id, 'date', py.payment_date, 'method', py.method,
              'reference', py.reference, 'amount', al.amount, 'paymentTotal', py.amount)
              order by py.payment_date, py.created_at)
            from app.payment_allocations al join app.payments py on py.id = al.payment_id
            where al.charge_id = c.id and al.status = 'posted' and py.status = 'posted'), '[]'::jsonb))
        order by case c.charge_type when 'monthly_fee' then 0 when 'academy_fee' then 1 when 'late_fee' then 3 else 2 end, c.created_at)
      from app.charges c left join app.charge_balances b on b.id = c.id
      where c.organization_id = p_organization_id and c.player_id = p_player_id
        and c.status = 'posted' and c.voided_at is null
        and date_trunc('month', c.billing_period)::date = v_mes), '[]'::jsonb));
end $$;

create or replace function private.command_waive_charges(
  p_organization_id uuid, p_player_id uuid, p_charge_ids uuid[], p_reason text, p_idempotency_key text)
returns jsonb language plpgsql security definer
set search_path to 'pg_catalog','app','public','private' as $$
declare r record; v_n int := 0; v_total numeric := 0; v_motivo text := nullif(btrim(coalesce(p_reason,'')), '');
begin
  if not (private.is_presidency(p_organization_id) or private.has_module_access(p_organization_id,'accounting',true))
    then raise exception 'No tienes permiso para ajustar un saldo'; end if;
  if v_motivo is null or length(v_motivo) < 5 then raise exception 'Adjustment reason required'; end if;
  if p_idempotency_key is null or length(btrim(p_idempotency_key)) < 8 then raise exception 'Idempotency key required'; end if;
  if coalesce(cardinality(p_charge_ids), 0) = 0 then raise exception 'Elige al menos un cargo.'; end if;
  if cardinality(p_charge_ids) > 60 then raise exception 'Son demasiados cargos de una vez (máximo 60).'; end if;
  if exists (select 1 from unnest(p_charge_ids) x
             where not exists (select 1 from app.charges c where c.id = x and c.organization_id = p_organization_id
                                 and c.player_id = p_player_id and c.status = 'posted' and c.voided_at is null))
    then raise exception 'Uno de los cargos no es de este Tanner.'; end if;

  for r in
    select c.id, b.balance_due
      from app.charges c join app.charge_balances b on b.id = c.id
     where c.id = any(p_charge_ids) and b.balance_due > 0
     order by c.billing_period, c.created_at
     for update of c
  loop
    perform private.command_presidency_adjust_charge(p_organization_id, r.id, 'waiver', r.balance_due, v_motivo,
      btrim(p_idempotency_key) || ':' || r.id);
    v_n := v_n + 1; v_total := v_total + r.balance_due;
  end loop;
  if v_n = 0 then raise exception 'Charge has no outstanding balance'; end if;

  return jsonb_build_object('ok', true, 'count', v_n, 'amount', v_total);
end $$;

create or replace function private.command_move_payment(
  p_organization_id uuid, p_payment_id uuid, p_from_charge_id uuid, p_to_charge_id uuid, p_amount numeric, p_reason text)
returns jsonb language plpgsql security definer
set search_path to 'pg_catalog','app','public','private' as $$
declare
  v_actor uuid := (select auth.uid());
  v_motivo text := nullif(btrim(coalesce(p_reason,'')), '');
  v_desde app.payment_allocations%rowtype; v_hacia app.payment_allocations%rowtype;
  v_jug_desde uuid; v_jug_hacia uuid; v_saldo_hacia numeric; v_monto numeric := round(coalesce(p_amount,0), 2);
begin
  if not (private.is_presidency(p_organization_id) or private.has_module_access(p_organization_id,'accounting',true))
    then raise exception 'No tienes permiso para mover un pago'; end if;
  if v_motivo is null or length(v_motivo) < 5 then raise exception 'Adjustment reason required'; end if;
  if v_monto <= 0 then raise exception 'Amount must be greater than zero'; end if;
  if p_from_charge_id = p_to_charge_id then raise exception 'Elige un cargo distinto.'; end if;

  if not exists (select 1 from app.payments where id = p_payment_id and organization_id = p_organization_id and status = 'posted')
    then raise exception 'Payment not found'; end if;
  select player_id into v_jug_desde from app.charges where id = p_from_charge_id and organization_id = p_organization_id for update;
  select player_id into v_jug_hacia from app.charges where id = p_to_charge_id and organization_id = p_organization_id
     and status = 'posted' and voided_at is null for update;
  if v_jug_desde is null or v_jug_hacia is null then raise exception 'Charge not found'; end if;
  if v_jug_desde <> v_jug_hacia then raise exception 'Los dos cargos tienen que ser del mismo Tanner.'; end if;

  select * into v_desde from app.payment_allocations
   where payment_id = p_payment_id and charge_id = p_from_charge_id and status = 'posted' for update;
  if not found then raise exception 'Ese pago no está aplicado a ese cargo.'; end if;
  if v_monto > v_desde.amount + 0.005 then raise exception 'No se puede mover más de lo que ese pago cubre de ese cargo.'; end if;

  select balance_due into v_saldo_hacia from app.charge_balances where id = p_to_charge_id;
  if v_monto > coalesce(v_saldo_hacia, 0) + 0.005 then raise exception 'El otro cargo no debe tanto: no se puede pasar más de lo que debe.'; end if;

  -- Sale del cargo de origen: si se mueve todo, la asignación queda revertida
  -- (con motivo); si es una parte, baja su monto.
  if abs(v_monto - v_desde.amount) < 0.005 then
    update app.payment_allocations set status = 'reversed', reversed_at = now(), reversed_by = v_actor, reversal_reason = v_motivo
     where id = v_desde.id;
  else
    update app.payment_allocations set amount = amount - v_monto where id = v_desde.id;
  end if;

  -- Entra al cargo de destino. Hay una sola asignación por pago y cargo: si ya
  -- existía (viva o revertida), se reusa.
  select * into v_hacia from app.payment_allocations where payment_id = p_payment_id and charge_id = p_to_charge_id for update;
  if not found then
    insert into app.payment_allocations(organization_id, payment_id, charge_id, amount, status)
    values (p_organization_id, p_payment_id, p_to_charge_id, v_monto, 'posted');
  elsif v_hacia.status = 'posted' then
    update app.payment_allocations set amount = amount + v_monto where id = v_hacia.id;
  else
    update app.payment_allocations set amount = v_monto, status = 'posted', reversed_at = null, reversed_by = null, reversal_reason = null
     where id = v_hacia.id;
  end if;

  insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload, actor_user_id)
  values (p_organization_id, 'PaymentReallocatedByCorrection', 'payment', p_payment_id,
    jsonb_build_object('from', p_from_charge_id, 'to', p_to_charge_id, 'amount', v_monto, 'reason', v_motivo, 'playerId', v_jug_desde), v_actor);

  return jsonb_build_object('ok', true, 'amount', v_monto,
    'fromBalance', (select balance_due from app.charge_balances where id = p_from_charge_id),
    'toBalance', (select balance_due from app.charge_balances where id = p_to_charge_id));
end $$;

create or replace function public.v2_player_month_detail(organization_id uuid, player_id uuid, period date)
returns jsonb language sql stable security definer set search_path to 'pg_catalog','private'
as $$ select private.query_player_month_detail(organization_id, player_id, period) $$;

create or replace function public.v2_waive_charges(organization_id uuid, player_id uuid, charge_ids uuid[], reason text, idempotency_key text)
returns jsonb language sql security definer set search_path to 'pg_catalog','private'
as $$ select private.command_waive_charges(organization_id, player_id, charge_ids, reason, idempotency_key) $$;

create or replace function public.v2_move_payment(organization_id uuid, payment_id uuid, from_charge_id uuid, to_charge_id uuid, amount numeric, reason text)
returns jsonb language sql security definer set search_path to 'pg_catalog','private'
as $$ select private.command_move_payment(organization_id, payment_id, from_charge_id, to_charge_id, amount, reason) $$;

revoke all on function private.query_player_month_detail(uuid, uuid, date) from public, anon, authenticated;
revoke all on function private.command_waive_charges(uuid, uuid, uuid[], text, text) from public, anon, authenticated;
revoke all on function private.command_move_payment(uuid, uuid, uuid, uuid, numeric, text) from public, anon, authenticated;
revoke all on function public.v2_player_month_detail(uuid, uuid, date) from public, anon;
revoke all on function public.v2_waive_charges(uuid, uuid, uuid[], text, text) from public, anon;
revoke all on function public.v2_move_payment(uuid, uuid, uuid, uuid, numeric, text) from public, anon;
grant execute on function public.v2_player_month_detail(uuid, uuid, date) to authenticated;
grant execute on function public.v2_waive_charges(uuid, uuid, uuid[], text, text) to authenticated;
grant execute on function public.v2_move_payment(uuid, uuid, uuid, uuid, numeric, text) to authenticated;

-- Aplicada en producción el 23/12/2026 (versión 20261223171640).
-- Reverso:
-- drop function if exists public.v2_player_month_detail(uuid, uuid, date);
-- drop function if exists public.v2_waive_charges(uuid, uuid, uuid[], text, text);
-- drop function if exists public.v2_move_payment(uuid, uuid, uuid, uuid, numeric, text);
-- drop function if exists private.query_player_month_detail(uuid, uuid, date);
-- drop function if exists private.command_waive_charges(uuid, uuid, uuid[], text, text);
-- drop function if exists private.command_move_payment(uuid, uuid, uuid, uuid, numeric, text);
-- (Las condonaciones y movimientos ya hechos se quedan: son movimientos con motivo.)
