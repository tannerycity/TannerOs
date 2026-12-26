-- h147 · Que el historial y las métricas de cobranza cuadren (22/12/2026)
--
-- Presidencia va a hacer cortes con las familias: "quiero que cuadre todo".
-- SÓLO cambia consultas de lectura. No toca pagos, cargos ni ajustes.
--
--   1. Estado de cuenta: el saldo a favor que se cerró en el corte contable del
--      1 de agosto no salía en ningún lado, así que el saldo renglón por
--      renglón quedaba menor al real. Ahora se manda aparte (closed_credit) y
--      la pantalla lo pinta como un renglón. Además, dos cargos del mismo día
--      salían al revés y el saldo de arriba no era el último.
--   2. Cobranza: "meses anteriores" sólo contaba lo previo a billing_cutover().
--      Ahora es todo lo anterior al mes en curso. Se agregan cuántos Tanners
--      deben de verdad, y lo que deben por todo concepto, activos y bajas.
--   3. Crecimiento: "Cobrado" sumaba pagos anulados que no traen voided_at.
do $h147$
declare v text; n int;
begin
  v := pg_get_functiondef('private.query_player_account_statement(uuid,uuid)'::regprocedure);
  n := (length(v) - length(replace(v, $a$'credit_held', coalesce($a$, ''))) / length($a$'credit_held', coalesce($a$);
  if n <> 1 then raise exception 'h147: el estado de cuenta cambió (%)', n; end if;
  if position('order by s.fecha desc, s.orden desc, s.ref_id)' in v) = 0 then raise exception 'h147: cambió el orden del historial'; end if;
  v := replace(v, 'order by s.fecha desc, s.orden desc, s.ref_id)', 'order by s.fecha desc, s.orden desc, s.ref_id desc)');
  execute replace(v, $a$'credit_held', coalesce($a$,
$b$'closed_credit', coalesce((select sum(greatest(0, pb.amount-pb.allocated_amount-pb.refunded_amount))
                             from app.payment_balances pb join app.payments px on px.id=pb.id
                             where pb.organization_id=p_organization_id and pb.player_id=p_player_id and pb.status='posted'
                               and px.payment_purpose='billing' and pb.credit_status='cutover_closed'),0),
        'closed_on', date '2026-08-01',
        'credit_held', coalesce($b$);

  v := pg_get_functiondef('public.v2_bi_tablero(uuid,date,date)'::regprocedure);
  n := (length(v) - length(replace(v, 'p.voided_at is null and p.payment_date', ''))) / length('p.voided_at is null and p.payment_date');
  if n <> 2 then raise exception 'h147: el tablero cambió (%)', n; end if;
  execute replace(v, 'p.voided_at is null and p.payment_date', $b$p.status = 'posted' and p.voided_at is null and p.payment_date$b$);
end $h147$;

create or replace function private.query_collection_snapshot(p_organization_id uuid, p_period date)
returns jsonb language plpgsql stable security definer
set search_path to 'pg_catalog', 'app', 'private'
as $function$
declare r record; v_extra jsonb; v_mes date := date_trunc('month', p_period)::date;
begin
  if not private.has_any_module_access(p_organization_id,array['billing','accounting'],false) then raise exception 'Not authorized'; end if;
  select * into r from app.collection_snapshot(p_organization_id,p_period);
  with pop as (
    -- La misma población que app.collection_snapshot.
    select s.player_id from app.player_billing_status s
     where s.organization_id=p_organization_id and s.player_status='active'
       and not s.has_full_scholarship and not (s.sponsor_funded and coalesce(s.base_monthly_fee,0)<=0)
  ), mens as (
    select cb.player_id, cb.billing_period, cb.balance_due from app.charge_balances cb join pop on pop.player_id=cb.player_id
     where cb.organization_id=p_organization_id and cb.charge_type='monthly_fee' and cb.billing_period<=v_mes and cb.balance_due>0
  ), todo as (
    -- Lo mismo que suma Dinero (query_open_receivables).
    select cb.player_id, cb.balance_due, coalesce(pl.status,'')='active' activo
      from app.charge_balances cb left join app.players pl on pl.id=cb.player_id and pl.organization_id=cb.organization_id
     where cb.organization_id=p_organization_id and cb.computed_status in ('pending','partial') and cb.balance_due>0
  )
  select jsonb_build_object(
    'receivable_players', (select count(distinct player_id) from mens),
    'residual_receivable', (select coalesce(sum(balance_due),0) from mens where billing_period<v_mes),
    'residual_players', (select count(distinct player_id) from mens where billing_period<v_mes),
    'open_active', (select coalesce(sum(balance_due),0) from todo where activo),
    'open_active_players', (select count(distinct player_id) from todo where activo),
    'open_inactive', (select coalesce(sum(balance_due),0) from todo where not activo),
    'open_inactive_players', (select count(distinct player_id) from todo where not activo)) into v_extra;
  return to_jsonb(r) || v_extra;
end;
$function$;
;
