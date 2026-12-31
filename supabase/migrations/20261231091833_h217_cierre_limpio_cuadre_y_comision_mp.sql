-- h217 · Cierre 2026, ya limpio (31/12/2026, autorizado por Presidencia).
-- 1) "Uniforme" y "Tienda" son lo mismo que "Pedido Tienda": editar qué fue
--    un pago ya no vuelve a escribir "Uniforme".
-- 2) Día 1 de cada mes: aviso a Presidencia para cuadrar efectivo y banco.
-- 3) Comisión de Mercado Pago: lista, pero apagada. Cuando se prenda, cada
--    pago en línea aprobado registra su comisión como gasto (Administración).

-- 1) Editar qué fue un pago: "uniforme" se guarda como "Pedido Tienda".
do $h217$
declare d text;
begin
  d := pg_get_functiondef('private.command_reclassify_payment(uuid,uuid,text,text,date,text,text,text)'::regprocedure);
  if position('when ''uniforme'' then ''Uniforme''' in d) > 0 then
    execute replace(d, 'when ''uniforme'' then ''Uniforme''', 'when ''uniforme'' then ''Pedido Tienda''');
  elsif position('when ''uniforme'' then ''Pedido Tienda''' in d) = 0 then
    raise exception 'h217: command_reclassify_payment cambió; revisar a mano';
  end if;
end $h217$;

-- 2) Aviso mensual: cuadrar con el banco.
-- Sale una vez al mes, del día 1 al 3 entre 9 y 18 h (por si el día 1 no
-- corrió), y no sale si ese mes ya se cuadró el banco.
create or replace function private.avisa_cuadre_mes(p_ahora timestamptz default now())
returns integer language plpgsql security definer set search_path to '' as $$
declare r record; v_hoy date; v_mes date; v_prev date; v_titulo text; v_body text; v_total int := 0;
  v_meses constant text[] := array['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
begin
  for r in select o.id organization_id, coalesce(nullif(o.timezone, ''), 'America/Mexico_City') tz from public.organizations o where o.status = 'active'
  loop
    v_hoy := (p_ahora at time zone r.tz)::date;
    continue when extract(day from v_hoy) > 3 or extract(hour from p_ahora at time zone r.tz) not between 9 and 18;
    v_mes := date_trunc('month', v_hoy)::date; v_prev := (v_mes - interval '1 month')::date;
    -- Sólo clubes que movieron dinero el mes pasado.
    continue when not exists (select 1 from app.payments p where p.organization_id = r.organization_id and p.status = 'posted' and p.payment_date >= v_prev and p.payment_date < v_mes)
              and not exists (select 1 from app.expenses e where e.organization_id = r.organization_id and e.status = 'posted' and e.expense_date >= v_prev and e.expense_date < v_mes);
    continue when exists (select 1 from app.bank_counts b where b.organization_id = r.organization_id and b.status = 'posted' and b.count_date >= v_mes);
    continue when exists (select 1 from app.announcements a where a.organization_id = r.organization_id and a.source = 'cuadre_mes' and (a.published_at at time zone r.tz)::date >= v_mes);
    v_titulo := 'Toca cuadrar ' || v_meses[extract(month from v_prev)::int] || case when extract(month from v_prev) = 12 then ' ' || extract(year from v_prev)::int else '' end;
    v_body := 'Cuenta el efectivo de la caja y revisa el saldo del banco. En Dinero toca "Cuadrar con el banco": si cuadra, listo en un toque.';
    insert into app.announcements(organization_id, title, body, source, audience_type, audience_value, published_by)
    values (r.organization_id, v_titulo, v_body, 'cuadre_mes', 'role', 'Presidencia', null);
    perform private.notify_push(r.organization_id, v_titulo, v_body, 'role', 'Presidencia', '/dinero/');
    v_total := v_total + 1;
  end loop;
  return v_total;
end $$;
revoke all on function private.avisa_cuadre_mes(timestamptz) from public, anon, authenticated;
select cron.schedule('tanneros-cuadre-mes', '23 * 1-3 * *', 'select private.avisa_cuadre_mes();');

-- 3) Comisión de Mercado Pago (apagada hasta que Presidencia la prenda).
-- La API de órdenes de Mercado Pago no trae la comisión de cada pago, así
-- que se calcula con la tarifa del club: % + fijo, más IVA si aplica.
create table if not exists app.online_fee_settings (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  enabled boolean not null default false,
  rate_pct numeric(6,3) not null default 0 check (rate_pct >= 0 and rate_pct < 20),
  fixed_fee numeric(10,2) not null default 0 check (fixed_fee >= 0),
  add_iva boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
alter table app.online_fee_settings enable row level security;
revoke all on app.online_fee_settings from anon, authenticated;

-- Pura: comisión de un cobro. Nunca negativa ni mayor que el cobro.
create or replace function private.comision_en_linea(p_amount numeric, p_rate_pct numeric, p_fixed numeric, p_iva boolean)
returns numeric language sql immutable set search_path to '' as $$
  select case when coalesce(p_amount, 0) <= 0 then 0::numeric
    else least(p_amount, round((p_amount * coalesce(p_rate_pct, 0) / 100 + coalesce(p_fixed, 0)) * case when p_iva then 1.16 else 1 end, 2)) end
$$;

create or replace function private.registra_comision_en_linea()
returns trigger language plpgsql security definer set search_path to '' as $$
declare s app.online_fee_settings%rowtype; v_fee numeric; v_key text := 'comision-mp-' || new.id;
begin
  if new.status = 'aprobado' and (tg_op = 'INSERT' or old.status is distinct from 'aprobado') then
    select * into s from app.online_fee_settings where organization_id = new.organization_id and enabled;
    if not found then return new; end if;
    v_fee := private.comision_en_linea(new.amount, s.rate_pct, s.fixed_fee, s.add_iva);
    if v_fee <= 0 then return new; end if;
    insert into app.expenses(organization_id, amount, expense_date, category, concept, method, supplier_name, source, idempotency_key, metadata)
    values (new.organization_id, v_fee, (coalesce(new.updated_at, now()) at time zone 'America/Mexico_City')::date, 'Administración',
            'Comisión Mercado Pago', 'transfer', 'Mercado Pago', 'mercado_pago_fee', v_key,
            jsonb_build_object('onlinePaymentId', new.id, 'charged', new.amount, 'ratePct', s.rate_pct, 'fixedFee', s.fixed_fee, 'iva', s.add_iva))
    on conflict (organization_id, idempotency_key) where idempotency_key is not null do nothing;
  elsif new.status = 'reembolsado' and old.status is distinct from 'reembolsado' then
    -- Si Mercado Pago devuelve el pago, también devuelve su comisión.
    update app.expenses set status = 'void', voided_at = now(), void_reason = 'Pago en línea reembolsado', updated_at = now()
     where organization_id = new.organization_id and idempotency_key = v_key and status = 'posted';
  end if;
  return new;
end $$;
revoke all on function private.registra_comision_en_linea(), private.comision_en_linea(numeric, numeric, numeric, boolean) from public, anon, authenticated;
drop trigger if exists trg_comision_en_linea on app.online_payments;
create trigger trg_comision_en_linea after insert or update of status on app.online_payments
  for each row execute function private.registra_comision_en_linea();

-- Prender/apagar y tarifa: sólo Presidencia.
create or replace function public.v2_online_fee(p_organization_id uuid)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare s app.online_fee_settings%rowtype;
begin
  if not private.is_presidency(p_organization_id) then raise exception 'Sólo Presidencia'; end if;
  select * into s from app.online_fee_settings where organization_id = p_organization_id;
  return jsonb_build_object('enabled', coalesce(s.enabled, false), 'ratePct', coalesce(s.rate_pct, 0), 'fixedFee', coalesce(s.fixed_fee, 0), 'addIva', coalesce(s.add_iva, true),
    'example', private.comision_en_linea(1000, coalesce(s.rate_pct, 0), coalesce(s.fixed_fee, 0), coalesce(s.add_iva, true)));
end $$;

create or replace function public.v2_set_online_fee(p_organization_id uuid, p_enabled boolean, p_rate_pct numeric, p_fixed_fee numeric, p_add_iva boolean default true)
returns jsonb language plpgsql security definer set search_path to '' as $$
begin
  if not private.is_presidency(p_organization_id) then raise exception 'Sólo Presidencia'; end if;
  if p_rate_pct is null or p_rate_pct < 0 or p_rate_pct >= 20 then raise exception 'El porcentaje va de 0 a 19.99'; end if;
  if p_fixed_fee is null or p_fixed_fee < 0 then raise exception 'El cargo fijo no puede ser negativo'; end if;
  if p_enabled and p_rate_pct = 0 and p_fixed_fee = 0 then raise exception 'Pon la tarifa antes de prenderla'; end if;
  insert into app.online_fee_settings(organization_id, enabled, rate_pct, fixed_fee, add_iva, updated_at, updated_by)
  values (p_organization_id, coalesce(p_enabled, false), p_rate_pct, p_fixed_fee, coalesce(p_add_iva, true), now(), (select auth.uid()))
  on conflict (organization_id) do update set enabled = excluded.enabled, rate_pct = excluded.rate_pct, fixed_fee = excluded.fixed_fee,
    add_iva = excluded.add_iva, updated_at = now(), updated_by = excluded.updated_by;
  insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload, actor_user_id)
  values (p_organization_id, 'OnlineFeeSettingsChanged', 'organization', p_organization_id,
    jsonb_build_object('enabled', p_enabled, 'ratePct', p_rate_pct, 'fixedFee', p_fixed_fee, 'addIva', p_add_iva), (select auth.uid()));
  return public.v2_online_fee(p_organization_id);
end $$;
revoke all on function public.v2_online_fee(uuid), public.v2_set_online_fee(uuid, boolean, numeric, numeric, boolean) from public, anon;
grant execute on function public.v2_online_fee(uuid), public.v2_set_online_fee(uuid, boolean, numeric, numeric, boolean) to authenticated;
