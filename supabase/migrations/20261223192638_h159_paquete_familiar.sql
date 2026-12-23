-- h159 · Paquete familiar: una cuota y un cobro por familia (23/12/2026).
--
-- Pedido de Presidencia: "a mí se me hace más fácil que paguen por familia".
-- Los hermanos se arman como una familia con su precio total (el del tarifario
-- 2027 o uno especial) y el club decide cuánto le toca a cada niño: el mayor
-- completo, mitad y mitad, o lo que se haya acordado. Lo que paga cada niño
-- sigue siendo su propia mensualidad: así cada mes, cada pago y cada beca se
-- siguen viendo por niño, y la familia se ve junta encima.
--
--   · app.family_groups / app.family_group_members: quién está en cada familia
--     y cuánto le toca. Un niño está en una sola familia.
--   · La parte de cada niño manda sobre su mensualidad: se escribe en
--     billing_profiles.base_monthly_fee al guardar, y sync_package_fee(s) la
--     respeta cada mes (un paquete no la pisa).
--   · Un recargo por familia y por mes, no uno por niño (assess_late_fees).
--     Si la familia tiene saldo a favor que cubre lo vencido de todos, no hay
--     recargo. Quien no está en una familia sigue exactamente igual.
--   · Lo que pasa ya cobrado no se toca: el cambio rige desde la siguiente
--     mensualidad que se genere.
--
-- Reverso (en este orden):
--   drop function if exists public.v2_family_groups(uuid);
--   drop function if exists public.v2_family_group(uuid, uuid);
--   drop function if exists public.v2_save_family_group(uuid, uuid, text, uuid, jsonb);
--   drop function if exists public.v2_dissolve_family_group(uuid, uuid);
--   drop function if exists private.query_family_groups(uuid);
--   drop function if exists private.query_family_group(uuid, uuid);
--   drop function if exists private.command_save_family_group(uuid, uuid, text, uuid, jsonb);
--   drop function if exists private.command_dissolve_family_group(uuid, uuid);
--   -- y volver a crear app.assess_late_fees, private.sync_package_fee,
--   -- private.sync_package_fees y private.query_player_family con su versión
--   -- anterior (en el manifiesto).
--   drop table if exists app.family_group_members; drop table if exists app.family_groups;

create table if not exists app.family_groups (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (length(btrim(name)) between 3 and 80),
  family_package_id uuid references app.club_family_packages(id) on delete set null,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists family_groups_org_idx on app.family_groups (organization_id);
alter table app.family_groups enable row level security;
revoke all on app.family_groups from public, anon, authenticated;

create table if not exists app.family_group_members (
  family_group_id uuid not null references app.family_groups(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  player_id uuid not null references app.players(id) on delete cascade,
  monthly_share numeric(12,2) not null check (monthly_share >= 0 and monthly_share <= 100000),
  -- Lo que pagaba antes de entrar: se le regresa si sale de la familia.
  previous_fee numeric(12,2),
  created_at timestamptz not null default now(),
  primary key (family_group_id, player_id)
);
create unique index if not exists family_group_members_player_uq on app.family_group_members (player_id);
create index if not exists family_group_members_org_idx on app.family_group_members (organization_id);
alter table app.family_group_members enable row level security;
revoke all on app.family_group_members from public, anon, authenticated;

-- Un club en modo demo (sólo lectura) tampoco arma familias.
drop trigger if exists zz_club_read_only on app.family_groups;
create trigger zz_club_read_only before insert or update or delete on app.family_groups for each row execute function private.guard_club_read_only();
drop trigger if exists zz_club_read_only on app.family_group_members;
create trigger zz_club_read_only before insert or update or delete on app.family_group_members for each row execute function private.guard_club_read_only();

-- ===== La parte de la familia manda sobre la mensualidad =====
create or replace function private.sync_package_fee(p_organization_id uuid, p_player_id uuid, p_period date default null)
returns numeric language plpgsql security definer set search_path to '' as $$
declare v_pkg uuid; v_periodo date; v_precio numeric; v_cuota numeric; v_parte numeric;
begin
  -- h159: quien está en una familia paga lo que le tocó en el reparto.
  select m.monthly_share into v_parte from app.family_group_members m
   where m.organization_id = p_organization_id and m.player_id = p_player_id;
  if found then
    update app.billing_profiles set base_monthly_fee = v_parte, updated_at = now()
     where organization_id = p_organization_id and player_id = p_player_id and base_monthly_fee is distinct from v_parte;
    return v_parte;
  end if;

  select bp.package_id into v_pkg from app.billing_profiles bp
  where bp.organization_id = p_organization_id and bp.player_id = p_player_id;
  if v_pkg is null then return null; end if;
  v_periodo := coalesce(p_period, private.package_target_period(p_organization_id, p_player_id));
  v_precio := private.package_price(v_pkg, v_periodo);
  if v_precio is null then return null; end if;
  v_cuota := greatest(0, v_precio - private.package_discount(p_organization_id, p_player_id, v_precio, v_periodo));
  update app.billing_profiles set base_monthly_fee = v_cuota, updated_at = now()
  where organization_id = p_organization_id and player_id = p_player_id and base_monthly_fee is distinct from v_cuota;
  return v_cuota;
end $$;

create or replace function private.sync_package_fees(p_organization_id uuid, p_period date)
returns integer language plpgsql security definer set search_path to '' as $$
declare r record; v_n integer := 0;
begin
  for r in
    select bp.player_id from app.billing_profiles bp
    where bp.organization_id = p_organization_id
      and (bp.package_id is not null
           or exists (select 1 from app.family_group_members m
                       where m.organization_id = bp.organization_id and m.player_id = bp.player_id))
      and not exists (select 1 from app.charges c
                      where c.organization_id = bp.organization_id and c.player_id = bp.player_id
                        and c.charge_type = 'monthly_fee' and c.billing_period = date_trunc('month', p_period)::date
                        and c.voided_at is null)
  loop
    perform private.sync_package_fee(p_organization_id, r.player_id, date_trunc('month', p_period)::date);
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

-- ===== Un recargo por familia y por mes =====
-- Igual que antes para quien no está en una familia: un recargo por cargo
-- vencido, nada si su saldo a favor cubre lo vencido o si cumple su acuerdo.
-- En una familia: el saldo a favor y lo vencido se suman entre los hermanos, y
-- por cada mes se cobra un solo recargo (sobre la mensualidad del primero).
create or replace function app.assess_late_fees(p_organization_id uuid, p_as_of date)
returns integer language plpgsql security definer set search_path to 'pg_catalog', 'app', 'public' as $$
declare v_policy app.billing_policies%rowtype; v_count integer:=0;
begin
  select * into v_policy from app.billing_policies where organization_id=p_organization_id;

  with fam as (
    select m.player_id, m.family_group_id from app.family_group_members m
    where m.organization_id = p_organization_id
  ), credito as (
    select coalesce(f.family_group_id, pb.player_id) as g, sum(pb.available_credit) as disponible
    from app.payment_balances pb
    left join fam f on f.player_id = pb.player_id
    where pb.organization_id = p_organization_id
    group by 1
  ), vencido_j as (
    select c.player_id, coalesce(f.family_group_id, c.player_id) as g, sum(cb.balance_due) as debe
    from app.charges c
    join app.charge_balances cb on cb.id = c.id
    left join fam f on f.player_id = c.player_id
    where c.organization_id = p_organization_id
      and c.status = 'posted' and c.voided_at is null
      and cb.balance_due > 0 and p_as_of > c.due_date
    group by 1, 2
  ), vencido as (
    select g, sum(debe) as debe from vencido_j group by 1
  ),
  -- Quien ya pago: su dinero sin aplicar cubre todo lo que trae vencido. La
  -- regla del club es "si no pagaron al dia 5"; lo que importa es si el club
  -- tiene su dinero, no si un capturista alcanzo a aplicarlo. En una familia
  -- cuenta el dinero y la deuda de todos los hermanos.
  al_corriente as (
    select v.g, v.debe, coalesce(cr.disponible,0) as disponible
    from vencido v
    left join credito cr on cr.g = v.g
    where coalesce(cr.disponible,0) >= v.debe
  ),
  -- Quien cumple su acuerdo de pago (h26): mientras cumpla no hay recargo.
  con_acuerdo as (
    select a.player_id from app.payment_agreements a
    where a.organization_id = p_organization_id and a.cancelled_at is null
      and private.agreement_status(a.id, p_as_of)->>'state' = 'active'
  ),
  candidatos as (
    select c.id, c.organization_id, c.player_id, c.billing_profile_id, c.billing_period, c.concept,
           c.payer_type, c.payer_name, c.academy_enrollment_id, c.player_benefit_id, c.charge_type, c.created_at,
           f.family_group_id as fam
    from app.charges c
    join app.charge_balances cb on cb.id=c.id
    left join fam f on f.player_id = c.player_id
    where c.organization_id=p_organization_id
      and c.charge_type in ('monthly_fee','academy_fee')
      and c.status='posted' and c.late_fee_eligible=true
      and cb.balance_due>0
      and c.billing_period>=date_trunc('month',v_policy.effective_from)::date
      and p_as_of>c.due_date
      and coalesce(f.family_group_id, c.player_id) not in (select g from al_corriente)
      and c.player_id not in (select player_id from con_acuerdo)
  ),
  -- h159: en una familia, uno por mes. Si ya hay un recargo de la familia en
  -- ese mes (aunque se haya condonado), no se cobra otro.
  de_familia as (
    select distinct on (k.fam, k.billing_period) k.*
    from candidatos k
    where k.fam is not null
      and not exists (
        select 1 from app.charges lf
        join fam f2 on f2.player_id = lf.player_id
        where lf.organization_id = p_organization_id and lf.charge_type = 'late_fee'
          and lf.status = 'posted' and lf.voided_at is null
          and f2.family_group_id = k.fam and lf.billing_period = k.billing_period)
    order by k.fam, k.billing_period, (k.charge_type <> 'monthly_fee'), k.created_at, k.id
  ),
  elegidos as (
    select * from candidatos where fam is null
    union all
    select * from de_familia
  ),
  nuevos as (
    insert into app.charges(organization_id,player_id,billing_profile_id,parent_charge_id,charge_type,
      billing_period,concept,amount,due_date,status,source,late_fee_eligible,idempotency_key,posted_at,
      payer_type,payer_name,academy_enrollment_id,player_benefit_id)
    select e.organization_id,e.player_id,e.billing_profile_id,e.id,'late_fee',e.billing_period,
      case when e.fam is null then 'Recargo · '||e.concept else 'Recargo de la familia · '||e.concept end,
      v_policy.late_fee_amount,p_as_of,'posted','billing_engine',false,
      'late-fee:'||e.id::text,now(),e.payer_type,e.payer_name,e.academy_enrollment_id,e.player_benefit_id
    from elegidos e
    on conflict do nothing
    returning 1
  ),
  -- Trazabilidad: queda la huella de a quien NO se le cobro mora y por que. Una
  -- sola por jugador y fecha de corte: el motor puede correrse varias veces.
  huella as (
    insert into app.domain_events(organization_id,event_type,aggregate_type,aggregate_id,payload)
    select p_organization_id,'LateFeeSkippedPlayerHasCredit','player',vj.player_id,
           jsonb_build_object('asOf',p_as_of,'vencido',a.debe,'creditoDisponible',a.disponible,
                              'familia', case when a.g <> vj.player_id then a.g end)
    from vencido_j vj
    join al_corriente a on a.g = vj.g
    where not exists (
      select 1 from app.domain_events e
      where e.organization_id = p_organization_id
        and e.event_type = 'LateFeeSkippedPlayerHasCredit'
        and e.aggregate_id = vj.player_id
        and e.payload->>'asOf' = p_as_of::text)
    returning 1
  ),
  huella_acuerdo as (
    insert into app.domain_events(organization_id,event_type,aggregate_type,aggregate_id,payload)
    select p_organization_id,'LateFeeSkippedPlayerHasAgreement','player',a.player_id,jsonb_build_object('asOf',p_as_of)
    from con_acuerdo a
    where a.player_id in (select player_id from vencido_j)
      and not exists (
      select 1 from app.domain_events e
      where e.organization_id = p_organization_id
        and e.event_type = 'LateFeeSkippedPlayerHasAgreement'
        and e.aggregate_id = a.player_id
        and e.payload->>'asOf' = p_as_of::text)
    returning 1
  )
  select count(*) into v_count from nuevos;

  return v_count;
end $$;

-- ===== Ver la familia de un Tanner =====
create or replace function private.query_family_group(p_organization_id uuid, p_player_id uuid)
returns jsonb language plpgsql stable security definer
set search_path to 'pg_catalog','app','public','private' as $$
declare v_fam uuid;
begin
  if not private.has_any_module_access(p_organization_id, array['billing','accounting','taquilla'], false)
    then raise exception 'Not authorized'; end if;
  if not exists (select 1 from app.players where id = p_player_id and organization_id = p_organization_id)
    then raise exception 'Player not found'; end if;

  select m.family_group_id into v_fam from app.family_group_members m
   where m.organization_id = p_organization_id and m.player_id = p_player_id;

  return jsonb_build_object(
    'canEdit', (private.is_presidency(p_organization_id) or private.has_module_access(p_organization_id,'accounting',true)),
    'family', (
      select jsonb_build_object('id', g.id, 'name', g.name, 'packageId', g.family_package_id,
        'packageName', fp.name, 'packageFee', fp.monthly_fee,
        'total', (select coalesce(sum(m.monthly_share),0) from app.family_group_members m where m.family_group_id = g.id),
        'members', (select jsonb_agg(jsonb_build_object(
            'id', pl.id, 'name', btrim(concat_ws(' ', pl.first_name, pl.last_name)), 'category', pl.category,
            'birthDate', pl.birth_date, 'status', pl.status, 'share', m.monthly_share, 'previousFee', m.previous_fee,
            'balance', coalesce((select sum(cb.balance_due) from app.charge_balances cb join app.charges c on c.id = cb.id
                                  where c.player_id = pl.id and c.status = 'posted' and c.voided_at is null and cb.balance_due > 0
                                    and coalesce(c.payer_type,'guardian') = 'guardian'), 0))
            order by pl.birth_date nulls last, pl.first_name)
          from app.family_group_members m join app.players pl on pl.id = m.player_id
          where m.family_group_id = g.id))
      from app.family_groups g left join app.club_family_packages fp on fp.id = g.family_package_id
      where g.id = v_fam),
    -- Con quién se puede armar: él mismo y sus hermanos (comparten tutor).
    'candidates', coalesce((
      select jsonb_agg(jsonb_build_object(
          'id', pl.id, 'name', btrim(concat_ws(' ', pl.first_name, pl.last_name)), 'category', pl.category,
          'birthDate', pl.birth_date, 'fee', coalesce(bp.base_monthly_fee, 0), 'hasBilling', bp.id is not null,
          'packageCode', cp.code,
          'otherFamily', (select g2.name from app.family_group_members m2 join app.family_groups g2 on g2.id = m2.family_group_id
                           where m2.player_id = pl.id and m2.family_group_id is distinct from v_fam),
          'previousFee', (select m3.previous_fee from app.family_group_members m3 where m3.player_id = pl.id and m3.family_group_id = v_fam))
        order by pl.birth_date nulls last, pl.first_name)
      from app.players pl
      left join app.billing_profiles bp on bp.player_id = pl.id and bp.organization_id = pl.organization_id
      left join app.club_packages cp on cp.id = bp.package_id
      where pl.organization_id = p_organization_id and pl.archived_at is null and pl.status = 'active'
        and (pl.id = p_player_id
             or pl.id in (select pg2.player_id from app.player_guardians pg1
                            join app.player_guardians pg2 on pg2.guardian_id = pg1.guardian_id
                           where pg1.player_id = p_player_id)
             or pl.id in (select m4.player_id from app.family_group_members m4 where m4.family_group_id = v_fam))), '[]'::jsonb),
    'packages', coalesce((
      select jsonb_agg(jsonb_build_object('id', fp.id, 'code', fp.code, 'name', fp.name, 'fee', fp.monthly_fee, 'members', fp.members)
        order by fp.sort_order, fp.name)
      from app.club_family_packages fp where fp.organization_id = p_organization_id and fp.active), '[]'::jsonb));
end $$;

-- ===== El cobro junta a la familia =====
-- Los hermanos del cobro (h128) eran sólo los que comparten tutor. Ahora
-- también entra quien está en la misma familia, aunque no compartan tutor.
create or replace function private.query_player_family(p_organization_id uuid, p_player_id uuid)
returns jsonb language plpgsql stable security definer
set search_path to 'pg_catalog', 'app', 'private' as $$
begin
  if not private.has_any_module_access(p_organization_id, array['billing','taquilla','accounting'], false) then raise exception 'Not authorized'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', pl.id, 'name', btrim(concat_ws(' ', pl.first_name, pl.last_name)), 'birthDate', pl.birth_date,
      'balance', coalesce((select sum(cb.balance_due) from app.charge_balances cb join app.charges c on c.id = cb.id
                            where c.player_id = pl.id and c.status = 'posted' and cb.balance_due > 0), 0))
      order by pl.first_name)
      from app.players pl
     where pl.organization_id = p_organization_id and pl.id <> p_player_id and pl.archived_at is null
       and (pl.id in (select pg2.player_id from app.player_guardians pg1
                        join app.player_guardians pg2 on pg2.guardian_id = pg1.guardian_id
                       where pg1.player_id = p_player_id)
            or pl.id in (select m2.player_id from app.family_group_members m1
                           join app.family_group_members m2 on m2.family_group_id = m1.family_group_id
                          where m1.player_id = p_player_id))), '[]');
end $$;

-- ===== Todas las familias del club (para juntar a los hermanos en Dinero) =====
create or replace function private.query_family_groups(p_organization_id uuid)
returns jsonb language plpgsql stable security definer
set search_path to 'pg_catalog','app','public','private' as $$
begin
  if not private.has_any_module_access(p_organization_id, array['billing','accounting','taquilla'], false)
    then raise exception 'Not authorized'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name,
        'total', (select coalesce(sum(m.monthly_share),0) from app.family_group_members m where m.family_group_id = g.id),
        'members', (select jsonb_agg(m.player_id order by m.created_at) from app.family_group_members m where m.family_group_id = g.id))
      order by g.name)
    from app.family_groups g where g.organization_id = p_organization_id), '[]'::jsonb);
end $$;

-- ===== Armar o cambiar una familia =====
-- members: [{"playerId": "...", "share": 550}, ...]. De 2 a 8 hermanos, cada
-- parte de 0 en adelante y el total mayor a cero. Rige desde la siguiente
-- mensualidad que se genere; lo ya cobrado no se toca.
create or replace function private.command_save_family_group(
  p_organization_id uuid, p_family_id uuid, p_name text, p_package_id uuid, p_members jsonb)
returns jsonb language plpgsql security definer
set search_path to 'pg_catalog','app','public','private' as $$
declare
  v_nombre text := nullif(btrim(coalesce(p_name,'')), '');
  v_fam uuid := p_family_id; v_n int; v_total numeric; r record;
  v_ids uuid[]; v_partes numeric[];
begin
  if not (private.is_presidency(p_organization_id) or private.has_module_access(p_organization_id,'accounting',true))
    then raise exception 'No tienes permiso para armar una familia'; end if;
  if v_nombre is null or length(v_nombre) < 3 then raise exception 'Ponle nombre a la familia.'; end if;
  if length(v_nombre) > 80 then raise exception 'El nombre es muy largo.'; end if;
  if jsonb_typeof(p_members) is distinct from 'array' then raise exception 'Faltan los hermanos.'; end if;

  begin
    select array_agg((x->>'playerId')::uuid order by o), array_agg(round((x->>'share')::numeric, 2) order by o)
      into v_ids, v_partes
      from jsonb_array_elements(p_members) with ordinality t(x, o);
  exception when invalid_text_representation then raise exception 'Revisa los montos de cada niño.';
  end;
  v_n := coalesce(cardinality(v_ids), 0);
  if v_n < 2 then raise exception 'Una familia necesita al menos dos Tanners.'; end if;
  if v_n > 8 then raise exception 'Son demasiados Tanners en una familia (máximo 8).'; end if;
  if exists (select 1 from unnest(v_ids) u where u is null) then raise exception 'Falta un Tanner.'; end if;
  if (select count(distinct u) from unnest(v_ids) u) <> v_n then raise exception 'Un hermano viene dos veces.'; end if;
  if exists (select 1 from unnest(v_partes) s where s is null or s < 0) then raise exception 'Ninguna parte puede ser negativa.'; end if;
  select coalesce(sum(s), 0) into v_total from unnest(v_partes) s;
  if v_total <= 0 then raise exception 'El total de la familia tiene que ser mayor a cero.'; end if;
  if v_total > 100000 then raise exception 'El total es demasiado alto.'; end if;
  if exists (select 1 from unnest(v_ids) u where not exists (
      select 1 from app.players pl join app.billing_profiles bp on bp.player_id = pl.id and bp.organization_id = pl.organization_id
       where pl.id = u and pl.organization_id = p_organization_id and pl.archived_at is null and pl.status = 'active'))
    then raise exception 'Uno de los Tanners no está activo o no tiene cuenta.'; end if;
  if p_package_id is not null and not exists (select 1 from app.club_family_packages where id = p_package_id and organization_id = p_organization_id)
    then raise exception 'Ese paquete familiar no existe.'; end if;

  if v_fam is null then
    if exists (select 1 from app.family_group_members m where m.player_id = any(v_ids))
      then raise exception 'Uno de los Tanners ya está en otra familia.'; end if;
    insert into app.family_groups(organization_id, name, family_package_id)
    values (p_organization_id, v_nombre, p_package_id) returning id into v_fam;
  else
    perform 1 from app.family_groups where id = v_fam and organization_id = p_organization_id for update;
    if not found then raise exception 'Esa familia no existe.'; end if;
    if exists (select 1 from app.family_group_members m where m.player_id = any(v_ids) and m.family_group_id <> v_fam)
      then raise exception 'Uno de los Tanners ya está en otra familia.'; end if;
    update app.family_groups set name = v_nombre, family_package_id = p_package_id, updated_at = now() where id = v_fam;

    -- Quien sale de la familia regresa a lo que pagaba (o a su paquete).
    for r in select m.player_id, m.previous_fee from app.family_group_members m
              where m.family_group_id = v_fam and not (m.player_id = any(v_ids))
    loop
      delete from app.family_group_members where family_group_id = v_fam and player_id = r.player_id;
      update app.billing_profiles set base_monthly_fee = coalesce(r.previous_fee, base_monthly_fee), updated_at = now()
       where organization_id = p_organization_id and player_id = r.player_id;
      perform private.sync_package_fee(p_organization_id, r.player_id, null);
    end loop;
  end if;

  insert into app.family_group_members(family_group_id, organization_id, player_id, monthly_share, previous_fee)
  select v_fam, p_organization_id, n.player_id, n.share, bp.base_monthly_fee
    from unnest(v_ids, v_partes) as n(player_id, share) join app.billing_profiles bp on bp.player_id = n.player_id and bp.organization_id = p_organization_id
  on conflict (family_group_id, player_id) do update set monthly_share = excluded.monthly_share;

  update app.billing_profiles bp set base_monthly_fee = n.share, updated_at = now()
    from unnest(v_ids, v_partes) as n(player_id, share)
   where bp.organization_id = p_organization_id and bp.player_id = n.player_id and bp.base_monthly_fee is distinct from n.share;

  insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload, actor_user_id)
  values (p_organization_id, 'FamilyGroupSaved', 'family_group', v_fam,
    jsonb_build_object('name', v_nombre, 'packageId', p_package_id, 'total', v_total,
      'members', (select jsonb_agg(jsonb_build_object('playerId', n.player_id, 'share', n.share)) from unnest(v_ids, v_partes) as n(player_id, share))),
    (select auth.uid()));

  return jsonb_build_object('ok', true, 'familyId', v_fam, 'total', v_total, 'count', v_n);
end $$;

-- ===== Deshacer la familia: cada niño regresa a lo que pagaba =====
create or replace function private.command_dissolve_family_group(p_organization_id uuid, p_family_id uuid)
returns jsonb language plpgsql security definer
set search_path to 'pg_catalog','app','public','private' as $$
declare r record; v_n int := 0; v_nombre text;
begin
  if not (private.is_presidency(p_organization_id) or private.has_module_access(p_organization_id,'accounting',true))
    then raise exception 'No tienes permiso para deshacer una familia'; end if;
  select name into v_nombre from app.family_groups where id = p_family_id and organization_id = p_organization_id for update;
  if not found then raise exception 'Esa familia no existe.'; end if;

  for r in select m.player_id, m.previous_fee from app.family_group_members m where m.family_group_id = p_family_id loop
    delete from app.family_group_members where family_group_id = p_family_id and player_id = r.player_id;
    update app.billing_profiles set base_monthly_fee = coalesce(r.previous_fee, base_monthly_fee), updated_at = now()
     where organization_id = p_organization_id and player_id = r.player_id;
    perform private.sync_package_fee(p_organization_id, r.player_id, null);
    v_n := v_n + 1;
  end loop;
  delete from app.family_groups where id = p_family_id;

  insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload, actor_user_id)
  values (p_organization_id, 'FamilyGroupDissolved', 'family_group', p_family_id,
    jsonb_build_object('name', v_nombre, 'members', v_n), (select auth.uid()));
  return jsonb_build_object('ok', true, 'count', v_n);
end $$;

create or replace function public.v2_family_group(organization_id uuid, player_id uuid)
returns jsonb language sql stable security definer set search_path to 'pg_catalog','private'
as $$ select private.query_family_group(organization_id, player_id) $$;

create or replace function public.v2_family_groups(organization_id uuid)
returns jsonb language sql stable security definer set search_path to 'pg_catalog','private'
as $$ select private.query_family_groups(organization_id) $$;

create or replace function public.v2_save_family_group(organization_id uuid, family_id uuid, name text, package_id uuid, members jsonb)
returns jsonb language sql security definer set search_path to 'pg_catalog','private'
as $$ select private.command_save_family_group(organization_id, family_id, name, package_id, members) $$;

create or replace function public.v2_dissolve_family_group(organization_id uuid, family_id uuid)
returns jsonb language sql security definer set search_path to 'pg_catalog','private'
as $$ select private.command_dissolve_family_group(organization_id, family_id) $$;

revoke all on function private.query_family_group(uuid, uuid) from public, anon, authenticated;
revoke all on function private.query_family_groups(uuid) from public, anon, authenticated;
revoke all on function private.command_save_family_group(uuid, uuid, text, uuid, jsonb) from public, anon, authenticated;
revoke all on function private.command_dissolve_family_group(uuid, uuid) from public, anon, authenticated;
revoke all on function public.v2_family_group(uuid, uuid) from public, anon;
revoke all on function public.v2_family_groups(uuid) from public, anon;
revoke all on function public.v2_save_family_group(uuid, uuid, text, uuid, jsonb) from public, anon;
revoke all on function public.v2_dissolve_family_group(uuid, uuid) from public, anon;
grant execute on function public.v2_family_group(uuid, uuid) to authenticated;
grant execute on function public.v2_family_groups(uuid) to authenticated;
grant execute on function public.v2_save_family_group(uuid, uuid, text, uuid, jsonb) to authenticated;
grant execute on function public.v2_dissolve_family_group(uuid, uuid) to authenticated;
