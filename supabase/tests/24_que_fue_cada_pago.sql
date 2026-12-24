-- Prueba 24 · COBRO · ESCRIBE Y SE REVIERTE
--
-- h164: cambiar qué fue un pago mueve la cuenta de verdad (lo que cubría queda
-- pendiente), el dinero total no cambia, y queda quién lo hizo. Todo se revierte.
do $$
declare
  v_org uuid := '3776f3a6-8c3d-4f46-bd03-5f1e59deb6f8'; v_pres uuid; v_profe uuid; v_pay uuid; v_pl uuid; v_monto numeric; v_cub numeric;
  v_debe0 numeric; v_debe1 numeric; v_debe2 numeric; v_tot0 numeric; v_tot1 numeric; j jsonb; d jsonb; v_fallas text[] := '{}'; v_ok int := 0; v_ped uuid; v_reg uuid; n int;
begin
  begin
    select m.user_id into v_pres from public.organization_memberships m where m.organization_id = v_org and m.active and m.role = 'Presidencia' limit 1;
    -- Un pago de este mes que cubre exacto su mensualidad, de alguien sin saldo a favor ni inscripción pendiente.
    select p.id, p.player_id, p.amount, a.s into v_pay, v_pl, v_monto, v_cub from app.payments p
      join lateral (select sum(amount) s from app.payment_allocations x where x.payment_id = p.id and x.status = 'posted') a on a.s = p.amount
     where p.organization_id = v_org and p.status = 'posted' and p.payment_purpose = 'billing' and p.category = 'Mensualidad' and p.payment_date >= date '2026-11-01'
       and private.payment_lock_reason(p.id) is null and p.method in ('cash', 'transfer', 'card')
       and not exists (select 1 from app.payment_balances b where b.player_id = p.player_id and b.available_credit > 0)
       and not exists (select 1 from app.charge_balances c where c.player_id = p.player_id and c.balance_due > 0) order by p.id limit 1;
    if v_pay is null then raise exception 'sin pago para la prueba'; end if;
    select sum(amount) into v_tot0 from app.payments where organization_id = v_org and status = 'posted';
    v_debe0 := 0;

    perform set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid(), 'role', 'authenticated')::text, true);
    begin perform public.v2_reclassify_payment(v_org, v_pay, 'inscripcion', null, null, null, null, 'Prueba QA h164'); v_fallas := v_fallas || 'un extraño pudo'::text; exception when others then v_ok := v_ok + 1; end;
    begin perform public.v2_player_payment_details(v_org, v_pl); v_fallas := v_fallas || 'un extraño lo vio'::text; exception when others then v_ok := v_ok + 1; end;

    perform set_config('request.jwt.claims', json_build_object('sub', v_pres, 'role', 'authenticated')::text, true);
    begin perform public.v2_reclassify_payment(v_org, v_pay, 'inscripcion', null, null, null, null, 'x'); v_fallas := v_fallas || 'pasó sin motivo'::text; exception when others then v_ok := v_ok + 1; end;
    begin perform public.v2_reclassify_payment(v_org, v_pay, 'mensualidad', null, null, null, null, 'Prueba QA h164'); v_fallas := v_fallas || 'aceptó lo mismo'::text; exception when others then v_ok := v_ok + 1; end;
    begin perform public.v2_reclassify_payment(v_org, v_pay, 'otro', ' ', null, null, null, 'Prueba QA h164'); v_fallas := v_fallas || 'otro sin concepto'::text; exception when others then v_ok := v_ok + 1; end;

    j := public.v2_reclassify_payment(v_org, v_pay, 'inscripcion', null, null, null, null, 'Prueba QA h164');
    select sum(balance_due) into v_debe1 from app.charge_balances where player_id = v_pl and computed_status in ('pending', 'partial');
    if v_debe1 <> v_cub or (j->>'owedAfter')::numeric <> v_cub then v_fallas := v_fallas || format('debe %s y cubría %s', v_debe1, v_cub); else v_ok := v_ok + 1; end if;
    select x into d from jsonb_array_elements(public.v2_player_payment_details(v_org, v_pl)) x where x->>'id' = v_pay::text;
    if d->>'type' <> 'inscripcion' or (d->>'inAccount')::boolean or jsonb_array_length(d->'covers') <> 0 then v_fallas := v_fallas || 'el detalle no dice inscripción'::text; else v_ok := v_ok + 1; end if;
    if d->'edits'->0->>'by' is null or d->'edits'->0->'before'->>'type' <> 'mensualidad' then v_fallas := v_fallas || 'no dice quién lo editó'::text; else v_ok := v_ok + 1; end if;

    j := public.v2_reclassify_payment(v_org, v_pay, 'mensualidad', null, null, null, null, 'Prueba QA h164 regreso');
    select coalesce(sum(balance_due), 0) into v_debe2 from app.charge_balances where player_id = v_pl and computed_status in ('pending', 'partial');
    if v_debe2 <> v_debe0 then v_fallas := v_fallas || format('al regresar debe %s', v_debe2); else v_ok := v_ok + 1; end if;

    -- Con la inscripción cargada a su cuenta, el pago la cubre a ella.
    insert into app.charges(organization_id, player_id, charge_type, concept, amount, due_date, status, source, late_fee_eligible, idempotency_key, posted_at)
      values (v_org, v_pl, 'registration', 'Inscripción QA', v_monto, current_date, 'posted', 'manual', false, 'qa-h164', now()) returning id into v_reg;
    perform public.v2_reclassify_payment(v_org, v_pay, 'inscripcion', null, null, null, null, 'Prueba QA h164 cargo');
    if (select balance_due from app.charge_balances where id = v_reg) <> 0 then v_fallas := v_fallas || 'no cubrió la inscripción cargada'::text; else v_ok := v_ok + 1; end if;
    if (select sum(balance_due) from app.charge_balances where player_id = v_pl and computed_status in ('pending', 'partial')) <> v_cub then v_fallas := v_fallas || 'la mensualidad no quedó pendiente'::text; else v_ok := v_ok + 1; end if;

    perform public.v2_reclassify_payment(v_org, v_pay, 'uniforme', 'Kit QA', null, null, 'REF-QA', 'Prueba QA h164 todo');
    if not exists (select 1 from app.payments where id = v_pay and reference = 'REF-QA' and category = 'Uniforme' and concept = 'Kit QA' and amount = v_monto) then v_fallas := v_fallas || 'no guardó tipo y referencia juntos'::text; else v_ok := v_ok + 1; end if;

    select sum(amount) into v_tot1 from app.payments where organization_id = v_org and status = 'posted';
    if v_tot0 <> v_tot1 then v_fallas := v_fallas || 'cambió el total de ingresos'::text; else v_ok := v_ok + 1; end if;
    select count(*) into n from app.payments p where p.organization_id = v_org and p.status = 'posted'
      and (select coalesce(sum(a.amount), 0) from app.payment_allocations a where a.payment_id = p.id and a.status = 'posted') > p.amount;
    if n <> 0 then v_fallas := v_fallas || 'un pago cubre más de lo que vale'::text; else v_ok := v_ok + 1; end if;

    select id into v_ped from app.payments where organization_id = v_org and status = 'posted' and category = 'Pedido Tienda' and player_id is not null limit 1;
    begin perform public.v2_reclassify_payment(v_org, v_ped, 'inscripcion', null, null, null, null, 'Prueba QA h164'); v_fallas := v_fallas || 'movió un pago de pedido'::text; exception when others then v_ok := v_ok + 1; end;
    raise exception 'REVERTIR_PRUEBA';
  exception when others then
    if sqlerrm <> 'REVERTIR_PRUEBA' then v_fallas := v_fallas || sqlerrm; end if;
  end;
  if array_length(v_fallas, 1) > 0 then raise exception 'PRUEBA FALLÓ: % (pasaron %)', array_to_string(v_fallas, ' | '), v_ok; end if;
  raise notice 'PRUEBA OK · 24 · % comprobaciones: qué fue cada pago se puede corregir y la cuenta cuadra', v_ok;
end $$;
