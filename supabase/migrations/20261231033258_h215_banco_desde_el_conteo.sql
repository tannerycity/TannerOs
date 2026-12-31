-- h215 · Dinero: cuánto hay hoy, en efectivo y en banco (30/12/2026).
-- Presidencia: "que cuadre lo que tenemos ahorita, el dinero en la cuenta y en
-- efectivo, y que el movimiento diga cierre de año 2026". Sencillo: dos números.
--
-- El efectivo ya tiene su conteo (h176, app.cash_adjustments). El banco (tarjeta,
-- transferencia y Mercado Pago, todo junto) no tenía ninguno: el sistema sabía
-- cuánto entró y salió por banco, pero no desde qué saldo.
--
-- 1. app.bank_counts: "hoy hay $X en banco". No es ingreso ni egreso: no cambia
--    ningún reporte de lo que entró o salió.
-- 2. Banco esperado = último conteo (fin de ese día)
--      + cobros que no son en efectivo, después del conteo
--      − pagos que no son en efectivo, después del conteo
--      + efectivo que se sacó de la caja al banco ("Sacar efectivo al banco").
--    Sin conteo: todo desde el primer día.
-- 3. v2_money_position: los dos números de hoy (día de León), para Dinero.
-- No toca ni borra pagos, egresos ni la caja.

create table if not exists app.bank_counts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  count_date date not null,
  amount numeric(12,2) not null check (amount >= 0 and amount <= 100000000),
  note text check (note is null or length(note) <= 300),
  status text not null default 'posted' check (status in ('posted','void')),
  created_by_user_id uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists bank_counts_org_date on app.bank_counts(organization_id, count_date desc, created_at desc);
alter table app.bank_counts enable row level security;
revoke all on app.bank_counts from anon, authenticated;

create or replace function private.expected_bank(p_organization_id uuid, p_date date)
returns jsonb language plpgsql stable security definer
set search_path to 'pg_catalog','public','app','private'
as $$
declare v_count record; v_from date; v_base numeric := 0; v_in numeric; v_out numeric; v_cash numeric; v_note text;
begin
  select count_date, amount, note into v_count from app.bank_counts
   where organization_id=p_organization_id and status='posted' and count_date<=p_date
   order by count_date desc, created_at desc limit 1;
  if found then v_from := v_count.count_date; v_base := v_count.amount; v_note := v_count.note; end if;
  select coalesce(sum(amount),0) into v_in from app.payments
   where organization_id=p_organization_id and status='posted' and lower(trim(coalesce(method,''))) not in ('efectivo','cash')
     and payment_date<=p_date and (v_from is null or payment_date>v_from);
  select coalesce(sum(amount),0) into v_out from app.expenses
   where organization_id=p_organization_id and status='posted' and lower(trim(coalesce(method,''))) not in ('efectivo','cash')
     and expense_date<=p_date and (v_from is null or expense_date>v_from);
  select coalesce(sum(amount),0) into v_cash from app.cash_adjustments
   where organization_id=p_organization_id and status='posted' and kind='withdrawal'
     and adjustment_date<=p_date and (v_from is null or adjustment_date>v_from);
  return jsonb_build_object('expected', v_base+v_in-v_out+v_cash, 'countDate', v_from,
    'countAmount', case when v_from is null then null else v_base end, 'countNote', v_note,
    'bankIn', v_in, 'bankOut', v_out, 'fromCash', v_cash);
end $$;
revoke all on function private.expected_bank(uuid,date) from public, anon, authenticated;

-- Guardar el conteo del banco. Quien puede escribir en Contabilidad; Taquilla no.
create or replace function private.command_bank_count(p_organization_id uuid, p_amount numeric, p_date date, p_note text)
returns jsonb language plpgsql security definer
set search_path to 'pg_catalog','public','app','private'
as $$
declare v_role text; v_id uuid; v_hoy date := (now() at time zone 'America/Mexico_City')::date;
begin
  if auth.uid() is null then raise exception 'authentication required'; end if;
  if not private.has_module_access(p_organization_id,'accounting',true) then raise exception 'Not authorized'; end if;
  select m.role into v_role from public.organization_memberships m
   where m.organization_id=p_organization_id and m.user_id=(select auth.uid()) and m.active=true limit 1;
  if coalesce(v_role,'')='Taquilla' then raise exception 'Not authorized'; end if;
  if p_amount is null or p_amount<0 or p_amount>100000000 then raise exception 'monto inválido'; end if;
  if p_date is null or p_date>v_hoy then raise exception 'fecha inválida'; end if;
  insert into app.bank_counts(organization_id, count_date, amount, note)
  values (p_organization_id, p_date, round(p_amount,2), nullif(trim(coalesce(p_note,'')),''))
  returning id into v_id;
  insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload, actor_user_id)
  values (p_organization_id, 'BankCounted', 'bank_count', v_id,
          jsonb_build_object('amount',p_amount,'date',p_date,'note',p_note), auth.uid());
  return jsonb_build_object('id',v_id) || private.expected_bank(p_organization_id, v_hoy);
end $$;
revoke all on function private.command_bank_count(uuid,numeric,date,text) from public, anon, authenticated;

create or replace function public.v2_bank_count(organization_id uuid, amount numeric, count_date date default null, note text default null)
returns jsonb language sql security definer
set search_path to 'pg_catalog','public','private'
as $$ select private.command_bank_count(organization_id, amount, coalesce(count_date,(now() at time zone 'America/Mexico_City')::date), note); $$;
revoke all on function public.v2_bank_count(uuid,numeric,date,text) from public, anon;
grant execute on function public.v2_bank_count(uuid,numeric,date,text) to authenticated;

-- Cuánto hay hoy: efectivo y banco, con desde cuándo se cuenta cada uno.
create or replace function public.v2_money_position(organization_id uuid)
returns jsonb language plpgsql stable security definer
set search_path to 'pg_catalog','public','app','private'
as $$
declare v_org uuid := organization_id; v_hoy date := (now() at time zone 'America/Mexico_City')::date;
begin
  if auth.uid() is null then raise exception 'authentication required'; end if;
  if not private.has_module_access(v_org,'accounting',false) then raise exception 'Not authorized'; end if;
  return jsonb_build_object('date', v_hoy, 'cash', private.expected_cash(v_org, v_hoy), 'bank', private.expected_bank(v_org, v_hoy),
    'canCount', private.has_module_access(v_org,'accounting',true)
      and coalesce((select m.role from public.organization_memberships m where m.organization_id=v_org and m.user_id=auth.uid() and m.active limit 1),'')<>'Taquilla');
end $$;
revoke all on function public.v2_money_position(uuid) from public, anon;
grant execute on function public.v2_money_position(uuid) to authenticated;
