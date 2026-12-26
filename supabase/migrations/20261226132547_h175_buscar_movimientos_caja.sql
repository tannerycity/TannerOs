-- h175 · Taquilla: buscar movimientos en TODO el historial (26/12/2026).
-- Antes la lista de "Últimos movimientos" traía sólo los 60 más recientes y no
-- tenía buscador: un pago a Alexis de hace dos meses ya no se encontraba.
-- Sólo lectura. Mismo permiso que ver el libro de caja (no el rol Taquilla).
--
-- Busca por palabras sin acentos ni mayúsculas en: Tanner, a quién se pagó o
-- quién pagó, concepto, categoría, quién cobró y referencia. Todas las
-- palabras de 3+ letras deben aparecer; las de 1-2 letras ("DT", "EP") no
-- obligan, para que "DT Alexis" encuentre los pagos de Alexis.

create or replace function private.query_cashier_search(
  p_organization_id uuid, p_query text default null, p_method text default null,
  p_type text default null, p_status text default 'posted', p_until date default null, p_limit int default 100)
returns jsonb language plpgsql stable security definer
set search_path to 'pg_catalog','public','app','private'
as $$
declare
  v_role text; v_tokens text[]; v_limit int := least(greatest(coalesce(p_limit,100),1),300);
  v_method text := case lower(trim(coalesce(p_method,''))) when 'efectivo' then 'Efectivo' when 'cash' then 'Efectivo'
    when 'transferencia' then 'Transferencia' when 'transfer' then 'Transferencia' when 'tarjeta' then 'Tarjeta' when 'card' then 'Tarjeta' else null end;
  v_rows jsonb; v_total int; v_in numeric; v_out numeric;
begin
  if auth.uid() is null then raise exception 'authentication required'; end if;
  if not private.has_module_access(p_organization_id,'taquilla',false) then raise exception 'cashier access denied'; end if;
  select m.role into v_role from public.organization_memberships m
   where m.organization_id=p_organization_id and m.user_id=(select auth.uid()) and m.active=true limit 1;
  if coalesce(v_role,'')='Taquilla' then raise exception 'ledger access denied'; end if;

  select coalesce(array_agg(t),'{}') into v_tokens
    from unnest(regexp_split_to_array(lower(public.unaccent(coalesce(p_query,''))),'\s+')) t where length(t)>=3;

  with movement_rows as (
    select p.id,'income'::text movement_type,p.payment_date movement_date,p.created_at,
      coalesce(nullif(p.category,''),'Ingreso') category, coalesce(nullif(p.concept,''),'Ingreso') concept,
      coalesce(nullif(p.payer_name,''),nullif(concat_ws(' ',pl.first_name,pl.last_name),''),'—') who,
      nullif(concat_ws(' ',pl.first_name,pl.last_name),'') player_name,
      case lower(trim(coalesce(p.method,''))) when 'cash' then 'Efectivo' when 'efectivo' then 'Efectivo'
        when 'transfer' then 'Transferencia' when 'transferencia' then 'Transferencia' when 'card' then 'Tarjeta' when 'tarjeta' then 'Tarjeta'
        else coalesce(nullif(trim(p.method),''),'Otro') end method,
      p.amount::numeric amount,p.status,p.source,p.reference,p.player_id,
      coalesce(nullif(trim(p.collected_by_name),''), nullif(trim(prp.display_name),'')) registered_by,
      (nullif(trim(p.collected_by_name),'') is null and nullif(trim(prp.display_name),'') is not null) registered_by_is_account
    from app.payments p
    left join app.players pl on pl.id=p.player_id and pl.organization_id=p.organization_id
    left join public.profiles prp on prp.user_id=p.created_by_user_id
    where p.organization_id=p_organization_id and (p_until is null or p.payment_date<=p_until)
    union all
    select e.id,'expense',e.expense_date,e.created_at,
      coalesce(nullif(e.category,''),'Egreso'),coalesce(nullif(e.concept,''),'Egreso'),
      coalesce(nullif(e.supplier_name,''),nullif(e.metadata->>'who',''),'—'), null::text,
      case lower(trim(coalesce(e.method,''))) when 'cash' then 'Efectivo' when 'efectivo' then 'Efectivo'
        when 'transfer' then 'Transferencia' when 'transferencia' then 'Transferencia' when 'card' then 'Tarjeta' when 'tarjeta' then 'Tarjeta'
        else coalesce(nullif(trim(e.method),''),'Otro') end,
      e.amount::numeric,e.status,e.source,e.reference,null::uuid,
      coalesce(nullif(trim(e.paid_by_name),''), nullif(trim(pre.display_name),'')),
      (nullif(trim(e.paid_by_name),'') is null and nullif(trim(pre.display_name),'') is not null)
    from app.expenses e
    left join public.profiles pre on pre.user_id=e.created_by_user_id
    where e.organization_id=p_organization_id and (p_until is null or e.expense_date<=p_until)
  ), filtered as (
    select r.* from movement_rows r
    where (coalesce(p_status,'posted')='all' or r.status=coalesce(p_status,'posted'))
      and (v_method is null or r.method=v_method)
      and (p_type is null or r.movement_type=p_type)
      and not exists (
        select 1 from unnest(v_tokens) t
        where position(t in lower(public.unaccent(concat_ws(' ',r.player_name,r.who,r.concept,r.category,r.registered_by,r.reference)))) = 0)
  ), limited as (
    select * from filtered order by movement_date desc, created_at desc limit v_limit
  )
  select (select count(*) from filtered),
         (select coalesce(sum(amount),0) from filtered where movement_type='income' and status='posted'),
         (select coalesce(sum(amount),0) from filtered where movement_type='expense' and status='posted'),
         coalesce(jsonb_agg(jsonb_build_object(
           'id',id,'type',movement_type,'date',movement_date,'createdAt',created_at,
           'category',category,'concept',concept,'who',who,'playerName',player_name,'method',method,'amount',amount,
           'status',status,'source',source,'reference',reference,'playerId',player_id,
           'registeredBy',registered_by,'registeredByIsAccount',registered_by_is_account
         ) order by movement_date desc, created_at desc),'[]'::jsonb)
    into v_total, v_in, v_out, v_rows from limited;

  return jsonb_build_object('total',v_total,'incomeTotal',v_in,'expenseTotal',v_out,'limit',v_limit,'movements',v_rows);
end $$;

create or replace function public.v2_cashier_search(
  organization_id uuid, query text default null, method text default null,
  movement_type text default null, status text default 'posted', until date default null, max_rows int default 100)
returns jsonb language sql security definer
set search_path to 'pg_catalog','public','private'
as $$ select private.query_cashier_search(organization_id, query, method, movement_type, status, until, max_rows); $$;

revoke all on function private.query_cashier_search(uuid,text,text,text,text,date,int) from public, anon, authenticated;
revoke all on function public.v2_cashier_search(uuid,text,text,text,text,date,int) from public, anon;
grant execute on function public.v2_cashier_search(uuid,text,text,text,text,date,int) to authenticated;
;
