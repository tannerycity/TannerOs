-- h164 · Qué fue cada pago, y poder corregirlo (24/12/2026).
create or replace function private.payment_type_key(p_purpose text, p_category text)
returns text language sql immutable set search_path to '' as $$
  select case
    when p_purpose = 'registration' or p_category ilike 'inscrip%' then 'inscripcion'
    when p_purpose = 'commerce' or p_category in ('Uniforme', 'Tienda', 'Pedido Tienda') then 'uniforme'
    when p_category ilike 'academia%' then 'academia'
    when p_category ilike 'torneo%' then 'torneo'
    when p_category ilike 'mensualidad%' and p_purpose = 'billing' then 'mensualidad'
    when p_purpose = 'program' or p_category ilike 'curso%' then 'curso'
    else 'otro' end
$$;

-- Los pagos amarrados a otra cosa se corrigen donde nacieron.
create or replace function private.payment_lock_reason(p_payment_id uuid)
returns text language sql stable security definer set search_path to '' as $$
  select case
    when p.category = 'Pedido Tienda' or exists (select 1 from app.order_payments o where o.payment_id = p.id) then 'Es de un pedido de la tienda: se corrige en Pedidos.'
    when p.program_id is not null or p.payment_purpose = 'program' then 'Es de un curso: se corrige en Programas.'
    when p.category = 'Estacionamiento' then 'Es de un gafete de estacionamiento.'
    when p.category = 'Ajuste' then 'Es un ajuste del sistema, no un pago.'
    when p.payer_type = 'sponsor' then 'Lo pagó un patrocinador.'
    when p.credit_status = 'legacy_hold' then 'Es un saldo retenido del sistema anterior.'
    when exists (select 1 from app.refunds r where r.payment_id = p.id and r.status = 'posted') then 'Tiene un reembolso.'
  end from app.payments p where p.id = p_payment_id
$$;

create or replace function private.query_player_payment_details(p_organization_id uuid, p_player_id uuid)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
  if not private.has_any_module_access(p_organization_id, array['billing','accounting'], false) then raise exception 'Not authorized'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', p.id, 'date', p.payment_date, 'amount', p.amount, 'method', p.method, 'reference', p.reference,
      'concept', p.concept, 'type', private.payment_type_key(p.payment_purpose, p.category),
      'inAccount', p.payment_purpose = 'billing', 'locked', private.payment_lock_reason(p.id),
      'covers', coalesce((select jsonb_agg(jsonb_build_object('type', c.charge_type, 'concept', c.concept, 'period', c.billing_period, 'amount', a.amount)
                            order by c.billing_period nulls last, (c.charge_type = 'late_fee'), c.id)
                          from app.payment_allocations a join app.charges c on c.id = a.charge_id
                          where a.payment_id = p.id and a.status = 'posted'), '[]'::jsonb),
      'edits', coalesce((select jsonb_agg(jsonb_build_object('at', e.occurred_at, 'by', pf.display_name, 'reason', e.payload->>'reason',
                                   'before', e.payload->'before', 'after', e.payload->'after') order by e.occurred_at desc)
                         from app.domain_events e left join public.profiles pf on pf.user_id = e.actor_user_id
                         where e.organization_id = p.organization_id and e.aggregate_type = 'payment' and e.aggregate_id = p.id
                           and e.event_type in ('PaymentEdited', 'PaymentReclassified')), '[]'::jsonb)
    ) order by p.payment_date desc, p.created_at desc)
    from app.payments p
    where p.organization_id = p_organization_id and p.player_id = p_player_id and p.status = 'posted' and p.voided_at is null), '[]'::jsonb);
end $$;

create or replace function private.command_reclassify_payment(p_organization_id uuid, p_payment_id uuid, p_type text, p_concept text,
  p_payment_date date, p_method text, p_reference text, p_reason text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  pay app.payments%rowtype; v_actor uuid := (select auth.uid()); v_pres boolean := private.is_presidency(p_organization_id);
  v_motivo text := nullif(btrim(coalesce(p_reason, '')), ''); v_antes text; v_candado text;
  v_cat text; v_purpose text; v_concepto text; v_libera numeric := 0; v_cubre numeric := 0; v_libre numeric; v_pieza numeric; r record;
  v_debia numeric; v_debe numeric; v_favor numeric; v_quitados jsonb := null; v_cierre constant date := date '2026-08-01';
begin
  if not (v_pres or private.has_module_access(p_organization_id, 'accounting', true)) then raise exception 'No tienes permiso para editar un pago'; end if;
  if v_motivo is null or length(v_motivo) < 5 then raise exception 'Escribe el motivo (al menos 5 letras): queda en el registro.'; end if;
  if p_type is null or p_type not in ('mensualidad', 'inscripcion', 'uniforme', 'torneo', 'otro') then raise exception 'Elige qué fue este pago.'; end if;
  select * into pay from app.payments where id = p_payment_id and organization_id = p_organization_id for update;
  if not found then raise exception 'Ese pago no existe.'; end if;
  if pay.status <> 'posted' or pay.voided_at is not null then raise exception 'Ese pago ya está revertido: no se puede editar.'; end if;
  if pay.player_id is null then raise exception 'Ese pago no es de un Tanner.'; end if;
  v_candado := private.payment_lock_reason(pay.id);
  if v_candado is not null then raise exception '%', v_candado; end if;
  v_antes := private.payment_type_key(pay.payment_purpose, pay.category);
  if v_antes = p_type then raise exception 'Ese pago ya está como lo elegiste.'; end if;

  -- Fecha, método y referencia, si también cambian (misma operación: o todo o nada).
  if coalesce(p_payment_date, pay.payment_date) <> pay.payment_date
     or coalesce(nullif(btrim(coalesce(p_method, '')), ''), pay.method) is distinct from pay.method
     or (p_reference is not null and nullif(btrim(p_reference), '') is distinct from pay.reference) then
    perform private.command_edit_payment(p_organization_id, pay.id, p_payment_date, p_method, p_reference, p_reason);
    select * into pay from app.payments where id = p_payment_id;
  end if;

  select coalesce(sum(balance_due), 0) into v_debia from app.charge_balances where organization_id = p_organization_id and player_id = pay.player_id and computed_status in ('pending', 'partial');

  -- La inscripción que se cargó a su cuenta se paga desde su cuenta; la que
  -- nunca se cargó es un ingreso aparte, como la registra Taquilla.
  v_purpose := case p_type when 'mensualidad' then 'billing' when 'uniforme' then 'commerce'
    when 'inscripcion' then case when exists (select 1 from app.charge_balances cb where cb.organization_id = p_organization_id and cb.player_id = pay.player_id
        and cb.charge_type = 'registration' and cb.computed_status in ('pending', 'partial') and cb.balance_due > 0) then 'billing' else 'registration' end
    else 'other' end;
  v_cat := case p_type when 'mensualidad' then 'Mensualidad' when 'inscripcion' then 'Inscripción' when 'uniforme' then 'Uniforme' when 'torneo' then 'Torneo' else 'Otro ingreso' end;
  v_concepto := left(coalesce(nullif(btrim(coalesce(p_concept, '')), ''), case p_type when 'otro' then null else v_cat end), 120);
  if v_concepto is null then raise exception 'Escribe qué fue el pago.'; end if;

  select coalesce(sum(amount), 0) into v_libera from app.payment_allocations where payment_id = pay.id and status = 'posted';
  update app.payment_allocations set status = 'reversed', reversed_at = now(), reversed_by = v_actor, reversal_reason = 'Cambió qué fue el pago: ' || v_motivo
   where payment_id = pay.id and status = 'posted';

  update app.payments set payment_purpose = v_purpose, category = v_cat, concept = v_concepto,
      credit_status = case when v_purpose = 'billing' then 'available' else 'not_applicable' end,
      reconciliation_status = case when not v_pres and reconciliation_status = 'approved' then 'pending' else reconciliation_status end,
      updated_at = now()
   where id = pay.id;

  if v_purpose = 'billing' then
    if p_type = 'inscripcion' then
      v_libre := pay.amount;
      for r in select cb.id, cb.balance_due from app.charge_balances cb where cb.organization_id = p_organization_id and cb.player_id = pay.player_id
          and cb.charge_type = 'registration' and cb.computed_status in ('pending', 'partial') and cb.balance_due > 0 order by cb.due_date, cb.id loop
        exit when v_libre <= 0;
        v_pieza := least(v_libre, r.balance_due);
        insert into app.payment_allocations(organization_id, payment_id, charge_id, amount) values (p_organization_id, pay.id, r.id, v_pieza)
        on conflict (payment_id, charge_id) do update set amount = excluded.amount, status = 'posted', reversed_at = null, reversal_reason = null, reversed_by = null;
        v_libre := v_libre - v_pieza;
      end loop;
    end if;
    perform app.allocate_payment_oldest_first(pay.id);
    select coalesce(sum(amount), 0) into v_cubre from app.payment_allocations where payment_id = pay.id and status = 'posted';
    -- Lo anterior al corte contable no deja saldo a favor vivo.
    if pay.payment_date < v_cierre and v_cubre < pay.amount then update app.payments set credit_status = 'cutover_closed' where id = pay.id; end if;
    v_quitados := private.waive_on_time_late_fees(p_organization_id, pay.player_id);
  end if;
  -- Lo que quedó sin cubrir lo toma su saldo a favor, si tiene.
  perform app.apply_available_credit_for_player(p_organization_id, pay.player_id);

  select coalesce(sum(balance_due), 0) into v_debe from app.charge_balances where organization_id = p_organization_id and player_id = pay.player_id and computed_status in ('pending', 'partial');
  select coalesce(sum(available_credit), 0) into v_favor from app.payment_balances where organization_id = p_organization_id and player_id = pay.player_id;

  insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload, actor_user_id)
  values (p_organization_id, 'PaymentReclassified', 'payment', pay.id, jsonb_build_object(
    'before', jsonb_build_object('type', v_antes, 'category', pay.category, 'concept', pay.concept, 'purpose', pay.payment_purpose, 'creditStatus', pay.credit_status, 'covered', v_libera),
    'after', jsonb_build_object('type', p_type, 'category', v_cat, 'concept', v_concepto, 'purpose', v_purpose, 'covered', v_cubre),
    'playerId', pay.player_id, 'amount', pay.amount, 'reason', v_motivo, 'owedBefore', v_debia, 'owedAfter', v_debe), v_actor);
  return jsonb_build_object('ok', true, 'type', p_type, 'owedBefore', v_debia, 'owedAfter', v_debe, 'credit', v_favor, 'lateFeesAmount', coalesce((v_quitados->>'amount')::numeric, 0));
end $$;

create or replace function public.v2_player_payment_details(organization_id uuid, player_id uuid)
returns jsonb language sql stable security definer set search_path to '' as $$ select private.query_player_payment_details(organization_id, player_id) $$;
create or replace function public.v2_reclassify_payment(organization_id uuid, payment_id uuid, payment_type text, concept text, payment_date date, method text, reference text, reason text)
returns jsonb language sql security definer set search_path to '' as $$ select private.command_reclassify_payment(organization_id, payment_id, payment_type, concept, payment_date, method, reference, reason) $$;

revoke all on function private.payment_type_key(text, text), private.payment_lock_reason(uuid), private.query_player_payment_details(uuid, uuid),
  private.command_reclassify_payment(uuid, uuid, text, text, date, text, text, text) from public, anon, authenticated;
revoke all on function public.v2_player_payment_details(uuid, uuid), public.v2_reclassify_payment(uuid, uuid, text, text, date, text, text, text) from public, anon;
grant execute on function public.v2_player_payment_details(uuid, uuid), public.v2_reclassify_payment(uuid, uuid, text, text, date, text, text, text) to authenticated;;
