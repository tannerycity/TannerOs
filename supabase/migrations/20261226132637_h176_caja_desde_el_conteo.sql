-- h176 · Taquilla: la caja vuelve a ser un número confiable (26/12/2026).
-- "Debe haber en efectivo" sumaba TODO el efectivo desde el primer día y salía
-- en -$2,035.50: se pagaron cosas en efectivo con dinero que nunca entró por la
-- Taquilla (retiros del banco, dinero puesto por alguien).
--
-- 1. app.cash_adjustments: tres tipos de movimiento de la caja física que no
--    son cobros ni pagos:
--      deposit     "Meter efectivo a la caja" (retiro del banco, fondo inicial)
--      withdrawal  "Sacar efectivo" (se lleva al banco)
--      count       "Conteo": lo que se contó al hacer el corte de ese día.
-- 2. El efectivo esperado arranca desde el último conteo (fin de ese día) y
--    suma lo que entró y salió en efectivo DESPUÉS, más metidas y sacadas.
--    Sin conteo, como antes, desde el primer día.
-- No toca ni borra pagos ni egresos.

create table if not exists app.cash_adjustments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  adjustment_date date not null,
  kind text not null check (kind in ('deposit','withdrawal','count')),
  amount numeric(12,2) not null check (amount >= 0),
  note text check (note is null or length(note) <= 300),
  status text not null default 'posted' check (status in ('posted','void')),
  created_by_user_id uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists cash_adjustments_org_date on app.cash_adjustments(organization_id, adjustment_date desc, created_at desc);
alter table app.cash_adjustments enable row level security;
revoke all on app.cash_adjustments from anon, authenticated;

-- Efectivo esperado al cierre de un día.
create or replace function private.expected_cash(p_organization_id uuid, p_date date)
returns jsonb language plpgsql stable security definer
set search_path to 'pg_catalog','public','app','private'
as $$
declare v_count record; v_from date; v_base numeric := 0; v_in numeric; v_out numeric; v_dep numeric; v_wd numeric;
begin
  select adjustment_date, amount, created_at into v_count from app.cash_adjustments
   where organization_id=p_organization_id and kind='count' and status='posted' and adjustment_date<=p_date
   order by adjustment_date desc, created_at desc limit 1;
  if found then v_from := v_count.adjustment_date; v_base := v_count.amount; end if;
  select coalesce(sum(amount),0) into v_in from app.payments
   where organization_id=p_organization_id and status='posted' and lower(trim(coalesce(method,''))) in ('efectivo','cash')
     and payment_date<=p_date and (v_from is null or payment_date>v_from);
  select coalesce(sum(amount),0) into v_out from app.expenses
   where organization_id=p_organization_id and status='posted' and lower(trim(coalesce(method,''))) in ('efectivo','cash')
     and expense_date<=p_date and (v_from is null or expense_date>v_from);
  select coalesce(sum(amount) filter (where kind='deposit'),0), coalesce(sum(amount) filter (where kind='withdrawal'),0)
    into v_dep, v_wd from app.cash_adjustments
   where organization_id=p_organization_id and status='posted' and kind in ('deposit','withdrawal')
     and adjustment_date<=p_date and (v_from is null or adjustment_date>v_from);
  return jsonb_build_object('expected', v_base+v_in-v_out+v_dep-v_wd, 'countDate', v_from, 'countAmount', case when v_from is null then null else v_base end,
    'cashIn', v_in, 'cashOut', v_out, 'deposits', v_dep, 'withdrawals', v_wd);
end $$;
revoke all on function private.expected_cash(uuid,date) from public, anon, authenticated;

-- Registrar metida, sacada o conteo. Quien puede ver el libro de caja con permiso de escritura.
create or replace function private.command_cash_adjust(p_organization_id uuid, p_kind text, p_amount numeric, p_date date, p_note text)
returns jsonb language plpgsql security definer
set search_path to 'pg_catalog','public','app','private'
as $$
declare v_role text; v_id uuid;
begin
  if auth.uid() is null then raise exception 'authentication required'; end if;
  if not private.has_module_access(p_organization_id,'taquilla',true) then raise exception 'cashier access denied'; end if;
  select m.role into v_role from public.organization_memberships m
   where m.organization_id=p_organization_id and m.user_id=(select auth.uid()) and m.active=true limit 1;
  if coalesce(v_role,'')='Taquilla' then raise exception 'ledger access denied'; end if;
  if p_kind not in ('deposit','withdrawal','count') then raise exception 'tipo inválido'; end if;
  if p_amount is null or p_amount<0 or p_amount>10000000 then raise exception 'monto inválido'; end if;
  if p_kind<>'count' and p_amount=0 then raise exception 'monto inválido'; end if;
  if p_date is null or p_date>current_date+1 then raise exception 'fecha inválida'; end if;
  insert into app.cash_adjustments(organization_id, adjustment_date, kind, amount, note)
  values (p_organization_id, p_date, p_kind, round(p_amount,2), nullif(trim(coalesce(p_note,'')),''))
  returning id into v_id;
  insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload, actor_user_id)
  values (p_organization_id, 'CashAdjusted', 'cash_adjustment', v_id,
          jsonb_build_object('kind',p_kind,'amount',p_amount,'date',p_date,'note',p_note), auth.uid());
  return jsonb_build_object('id',v_id) || private.expected_cash(p_organization_id, p_date);
end $$;
revoke all on function private.command_cash_adjust(uuid,text,numeric,date,text) from public, anon, authenticated;

create or replace function public.v2_cash_adjust(organization_id uuid, kind text, amount numeric, adjustment_date date default current_date, note text default null)
returns jsonb language sql security definer
set search_path to 'pg_catalog','public','private'
as $$ select private.command_cash_adjust(organization_id, kind, amount, adjustment_date, note); $$;
revoke all on function public.v2_cash_adjust(uuid,text,numeric,date,text) from public, anon;
grant execute on function public.v2_cash_adjust(uuid,text,numeric,date,text) to authenticated;

-- El snapshot de la caja: efectivo esperado desde el último conteo, cuántos
-- cobros hubo por método y las metidas/sacadas/conteos del día.
-- Igual que antes en todo lo demás (misma forma, mismos permisos).
create or replace function private.query_cashier_snapshot(p_organization_id uuid, p_business_date date default current_date)
returns jsonb language plpgsql security definer
set search_path to 'pg_catalog','public','app','private'
as $function$
declare
  v_income numeric := 0; v_expense numeric := 0; v_expected_cash numeric := 0; v_cash_today numeric := 0;
  v_methods jsonb := '[]'::jsonb; v_movements jsonb := '[]'::jsonb; v_role text; v_can_view_ledger boolean;
  v_cash jsonb := '{}'::jsonb; v_adjustments jsonb := '[]'::jsonb;
begin
  if auth.uid() is null then raise exception 'authentication required'; end if;
  if not private.has_module_access(p_organization_id,'taquilla',false) then raise exception 'cashier access denied'; end if;
  select m.role into v_role from public.organization_memberships m
   where m.organization_id=p_organization_id and m.user_id=(select auth.uid()) and m.active=true limit 1;
  v_can_view_ledger := coalesce(v_role,'') <> 'Taquilla';

  select coalesce((select sum(amount) from app.payments where organization_id=p_organization_id and payment_date=p_business_date and status='posted' and lower(trim(coalesce(method,''))) in ('efectivo','cash')),0)
       - coalesce((select sum(amount) from app.expenses where organization_id=p_organization_id and expense_date=p_business_date and status='posted' and lower(trim(coalesce(method,''))) in ('efectivo','cash')),0)
    into v_cash_today;

  if v_can_view_ledger then
    select coalesce(sum(amount),0) into v_income from app.payments where organization_id=p_organization_id and payment_date=p_business_date and status='posted';
    select coalesce(sum(amount),0) into v_expense from app.expenses where organization_id=p_organization_id and expense_date=p_business_date and status='posted';
    v_cash := private.expected_cash(p_organization_id, p_business_date);
    v_expected_cash := (v_cash->>'expected')::numeric;

    select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'kind',a.kind,'amount',a.amount,'note',a.note,'createdAt',a.created_at,
             'by',nullif(trim(pr.display_name),'')) order by a.created_at),'[]'::jsonb)
      into v_adjustments
      from app.cash_adjustments a left join public.profiles pr on pr.user_id=a.created_by_user_id
     where a.organization_id=p_organization_id and a.adjustment_date=p_business_date and a.status='posted';

    with movement_methods as (
      select case lower(trim(coalesce(method,''))) when 'cash' then 'Efectivo' when 'efectivo' then 'Efectivo' when 'transfer' then 'Transferencia' when 'transferencia' then 'Transferencia' when 'card' then 'Tarjeta' when 'tarjeta' then 'Tarjeta' else coalesce(nullif(trim(method),''),'Otro') end as method_label,
             amount::numeric as income, 0::numeric as expense, 1 as n_in, 0 as n_out
        from app.payments where organization_id=p_organization_id and payment_date=p_business_date and status='posted'
      union all
      select case lower(trim(coalesce(method,''))) when 'cash' then 'Efectivo' when 'efectivo' then 'Efectivo' when 'transfer' then 'Transferencia' when 'transferencia' then 'Transferencia' when 'card' then 'Tarjeta' when 'tarjeta' then 'Tarjeta' else coalesce(nullif(trim(method),''),'Otro') end,
             0::numeric, amount::numeric, 0, 1
        from app.expenses where organization_id=p_organization_id and expense_date=p_business_date and status='posted'
    ), grouped as (
      select method_label, sum(income) income, sum(expense) expense, sum(n_in) n_in, sum(n_out) n_out from movement_methods group by method_label
    )
    select coalesce(jsonb_agg(jsonb_build_object('method',method_label,'income',income,'expense',expense,'net',income-expense,'incomeCount',n_in,'expenseCount',n_out)
             order by case method_label when 'Efectivo' then 1 when 'Transferencia' then 2 when 'Tarjeta' then 3 else 4 end, method_label),'[]'::jsonb)
      into v_methods from grouped;

    with movement_rows as (
      select p.id,'income'::text movement_type,p.payment_date movement_date,p.created_at,
        coalesce(nullif(p.category,''),'Ingreso') category, coalesce(nullif(p.concept,''),'Ingreso') concept,
        coalesce(nullif(p.payer_name,''),nullif(concat_ws(' ',pl.first_name,pl.last_name),''),'—') who,
        nullif(concat_ws(' ',pl.first_name,pl.last_name),'') player_name,
        case lower(trim(coalesce(p.method,''))) when 'cash' then 'Efectivo' when 'efectivo' then 'Efectivo' when 'transfer' then 'Transferencia' when 'transferencia' then 'Transferencia' when 'card' then 'Tarjeta' when 'tarjeta' then 'Tarjeta' else coalesce(nullif(trim(p.method),''),'Otro') end method,
        p.amount::numeric amount,p.status,p.source,p.reference,p.player_id,
        coalesce(nullif(trim(p.collected_by_name),''), nullif(trim(prp.display_name),'')) registered_by,
        (nullif(trim(p.collected_by_name),'') is null and nullif(trim(prp.display_name),'') is not null) registered_by_is_account
      from app.payments p
      left join app.players pl on pl.id=p.player_id and pl.organization_id=p.organization_id
      left join public.profiles prp on prp.user_id = p.created_by_user_id
      where p.organization_id=p_organization_id and p.payment_date<=p_business_date
      union all
      select e.id,'expense',e.expense_date,e.created_at,
        coalesce(nullif(e.category,''),'Egreso'),coalesce(nullif(e.concept,''),'Egreso'),
        coalesce(nullif(e.supplier_name,''),nullif(e.metadata->>'who',''),'—'), null::text,
        case lower(trim(coalesce(e.method,''))) when 'cash' then 'Efectivo' when 'efectivo' then 'Efectivo' when 'transfer' then 'Transferencia' when 'transferencia' then 'Transferencia' when 'card' then 'Tarjeta' when 'tarjeta' then 'Tarjeta' else coalesce(nullif(trim(e.method),''),'Otro') end,
        e.amount::numeric,e.status,e.source,e.reference,null::uuid,
        coalesce(nullif(trim(e.paid_by_name),''), nullif(trim(pre.display_name),'')),
        (nullif(trim(e.paid_by_name),'') is null and nullif(trim(pre.display_name),'') is not null)
      from app.expenses e
      left join public.profiles pre on pre.user_id = e.created_by_user_id
      where e.organization_id=p_organization_id and e.expense_date<=p_business_date
    ), limited as (
      select * from movement_rows order by movement_date desc,created_at desc limit 60
    )
    select coalesce(jsonb_agg(jsonb_build_object(
      'id',id,'type',movement_type,'date',movement_date,'createdAt',created_at,
      'category',category,'concept',concept,'who',who,'playerName',player_name,'method',method,'amount',amount,
      'status',status,'source',source,'reference',reference,'playerId',player_id,
      'registeredBy',registered_by,'registeredByIsAccount',registered_by_is_account
    ) order by movement_date desc,created_at desc),'[]'::jsonb) into v_movements from limited;
  end if;

  return jsonb_build_object(
    'businessDate',p_business_date,'incomeTotal',v_income,'expenseTotal',v_expense,'netTotal',v_income-v_expense,
    'expectedCash',v_expected_cash,'cashTodayNet',v_cash_today,'methods',v_methods,'movements',v_movements,
    'canViewLedger',v_can_view_ledger,'cash',v_cash,'cashAdjustments',v_adjustments);
end;
$function$;
;
