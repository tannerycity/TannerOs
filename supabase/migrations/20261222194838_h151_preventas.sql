-- h151 · Preventas (22/12/2026)
-- Presidencia: "un botón para decir: todos tienen que hacer la preventa, y que
-- les salga en su portal de familias, ellos digan 'yo quiero' y desde ahí lo
-- paguen". Y luego: "también la inscripción, un torneo o arbitrajes por
-- adelantado".
--
-- Una preventa es OPCIONAL: sólo paga quien toca «La quiero». Lo obligatorio
-- para toda una categoría sigue siendo Cargo a varios.
--
-- Dos tipos:
--   product · un producto del Catálogo (gorra, parches, uniforme). La familia
--             lo pide en la tienda de siempre: el pedido, el pago en línea,
--             «Mi pedido» y el pedido al proveedor ya existen. Aquí sólo vive
--             la ventana (abre/cierra), el mínimo y a quién le sale.
--   charge  · un cobro sin talla (inscripción, torneo, arbitrajes). Al tocar
--             «Me apunto» se crea el cargo en la cuenta del Tanner y la familia
--             lo paga en su portal como cualquier otro. Puede tener precio
--             anticipado: X hasta tal fecha, después el normal.
--
-- Nada se cobra solo. El cargo de una preventa entra a Dinero como cualquier
-- otro: Inscripción (registration) u Otros cargos (other).

create table if not exists app.presales (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  kind text not null check (kind in ('product', 'charge')),
  title text not null check (length(btrim(title)) between 3 and 80),
  description text check (description is null or length(description) <= 400),
  product_id uuid references app.products(id) on delete restrict,
  charge_type text check (charge_type in ('registration', 'other')),
  amount numeric(12,2) check (amount > 0 and amount <= 100000),
  early_amount numeric(12,2) check (early_amount > 0 and early_amount <= 100000),
  early_until date,
  opens_on date not null,
  closes_on date not null,
  delivery_on date,
  min_units integer check (min_units between 1 and 10000),
  categories text[],
  status text not null default 'open' check (status in ('open', 'closed')),
  closed_at timestamptz,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint presales_window_chk check (closes_on >= opens_on),
  constraint presales_kind_chk check (
    (kind = 'product' and product_id is not null and amount is null and charge_type is null and early_amount is null)
    or (kind = 'charge' and product_id is null and amount is not null and charge_type is not null)),
  constraint presales_early_chk check (
    (early_amount is null and early_until is null)
    or (early_amount is not null and early_until is not null and early_amount < amount))
);
create index if not exists presales_org_idx on app.presales (organization_id, status, closes_on);
alter table app.presales enable row level security;
revoke all on app.presales from public, anon, authenticated;

create table if not exists app.presale_signups (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  presale_id uuid not null references app.presales(id) on delete cascade,
  player_id uuid not null references app.players(id) on delete cascade,
  charge_id uuid references app.charges(id) on delete set null,
  amount numeric(12,2) not null check (amount > 0),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  unique (presale_id, player_id)
);
create index if not exists presale_signups_presale_idx on app.presale_signups (presale_id);
alter table app.presale_signups enable row level security;
revoke all on app.presale_signups from public, anon, authenticated;

-- Un club en modo demo (sólo lectura) tampoco lanza preventas ni apunta a nadie.
drop trigger if exists zz_club_read_only on app.presales;
create trigger zz_club_read_only before insert or update or delete on app.presales for each row execute function private.guard_club_read_only();
drop trigger if exists zz_club_read_only on app.presale_signups;
create trigger zz_club_read_only before insert or update or delete on app.presale_signups for each row execute function private.guard_club_read_only();

-- Hoy, en la hora del club.
create or replace function private.presale_today()
returns date language sql stable set search_path to ''
as $$ select (now() at time zone 'America/Mexico_City')::date $$;

-- El precio de un cobro el día d: el anticipado hasta su fecha (incluida),
-- después el normal. Un producto no tiene precio aquí: lo pone el Catálogo.
create or replace function private.presale_price(p app.presales, d date)
returns numeric language sql immutable set search_path to ''
as $$
  select case when p.kind <> 'charge' then null
              when p.early_amount is not null and d <= p.early_until then p.early_amount
              else p.amount end
$$;

-- ¿Le sale a este Tanner? Sin categorías elegidas, a todos los activos.
create or replace function private.presale_for_player(p app.presales, pl app.players)
returns boolean language sql immutable set search_path to ''
as $$
  select pl.organization_id = p.organization_id and pl.archived_at is null and pl.status = 'active'
     and (p.categories is null or cardinality(p.categories) = 0 or pl.category = any (p.categories))
$$;

-- El marcador de una preventa. Todo sale de lo que ya existe: pedidos de la
-- tienda para un producto, cargos y sus pagos para un cobro.
create or replace function private.presale_stats(p app.presales)
returns jsonb language plpgsql stable security definer set search_path to ''
as $$
declare v jsonb; v_elig jsonb; v_cats jsonb;
begin
  -- Cuántos Tanners podían apuntarse, por categoría.
  select coalesce(jsonb_object_agg(cat, n), '{}'::jsonb) into v_elig
  from (select coalesce(pl.category, 'Sin categoría') cat, count(*) n
          from app.players pl where private.presale_for_player(p, pl) group by 1) x;

  if p.kind = 'product' then
    with lineas as (
      select o.id order_id, o.player_id, i.quantity q, i.unit_price precio, coalesce(i.unit_cost, 0) costo,
             nullif(coalesce(i.attributes->>'talla', i.attributes->>'size'), '') talla,
             nullif(coalesce(i.attributes->>'personalizationName', i.attributes->>'nombrePers'), '') nombre,
             (private.order_paid_amount(o.organization_id, o.id) >= o.total - 0.004) pagado
        from app.order_items i
        join app.orders o on o.id = i.order_id and o.organization_id = i.organization_id
       where i.organization_id = p.organization_id and i.product_id = p.product_id
         and o.archived_at is null and o.status not in ('cancelled', 'refunded', 'draft')
         and (o.created_at at time zone 'America/Mexico_City')::date between p.opens_on and p.closes_on)
    select jsonb_build_object(
      'units', coalesce(sum(q), 0),
      'paidUnits', coalesce(sum(q) filter (where pagado), 0),
      'orders', count(distinct order_id),
      'players', count(distinct player_id),
      'total', coalesce(sum(q * precio), 0),
      'collected', coalesce(sum(q * precio) filter (where pagado), 0),
      'cost', coalesce(sum(q * costo), 0),
      'named', coalesce(sum(q) filter (where nombre is not null), 0),
      'bySize', coalesce((select jsonb_object_agg(t, n) from (select coalesce(l2.talla, 'Sin talla') t, sum(l2.q) n from lineas l2 group by 1) s), '{}'::jsonb))
    into v from lineas;
    select coalesce(jsonb_object_agg(cat, n), '{}'::jsonb) into v_cats
    from (select coalesce(pl.category, 'Sin categoría') cat, count(distinct pl.id) n
            from app.order_items i
            join app.orders o on o.id = i.order_id and o.organization_id = i.organization_id
            join app.players pl on pl.id = o.player_id
           where i.organization_id = p.organization_id and i.product_id = p.product_id
             and o.archived_at is null and o.status not in ('cancelled', 'refunded', 'draft')
             and (o.created_at at time zone 'America/Mexico_City')::date between p.opens_on and p.closes_on
           group by 1) x;
  else
    with apuntados as (
      select s.player_id, c.amount monto,
             least(c.amount, coalesce((select sum(a.amount) from app.payment_allocations a
                                        where a.charge_id = c.id and a.status = 'posted'), 0)) pagado
        from app.presale_signups s
        join app.charges c on c.id = s.charge_id and c.status = 'posted'
       where s.presale_id = p.id)
    select jsonb_build_object(
      'units', count(*), 'players', count(*),
      'paidUnits', count(*) filter (where pagado >= monto - 0.004),
      'total', coalesce(sum(monto), 0), 'collected', coalesce(sum(pagado), 0),
      'cost', 0, 'named', 0, 'bySize', '{}'::jsonb)
    into v from apuntados;
    select coalesce(jsonb_object_agg(cat, n), '{}'::jsonb) into v_cats
    from (select coalesce(pl.category, 'Sin categoría') cat, count(*) n
            from app.presale_signups s
            join app.charges c on c.id = s.charge_id and c.status = 'posted'
            join app.players pl on pl.id = s.player_id
           where s.presale_id = p.id group by 1) x;
  end if;
  return v || jsonb_build_object('eligibleByCategory', v_elig, 'byCategory', v_cats,
    'eligible', (select coalesce(sum(value::int), 0) from jsonb_each_text(v_elig)));
end $$;

create or replace function private.presale_json(p app.presales)
returns jsonb language sql stable security definer set search_path to ''
as $$
  select jsonb_build_object(
    'id', p.id, 'kind', p.kind, 'title', p.title, 'description', p.description,
    'productId', p.product_id, 'productName', pr.name, 'productPrice', pr.price, 'productPriceKid', pr.price_kid,
    'productSizes', pr.sizes, 'productPersonalizable', coalesce(pr.personalizable, false), 'productActive', coalesce(pr.active and pr.archived_at is null, false),
    'chargeType', p.charge_type, 'amount', p.amount, 'earlyAmount', p.early_amount, 'earlyUntil', p.early_until,
    'priceToday', private.presale_price(p, private.presale_today()),
    'opensOn', p.opens_on, 'closesOn', p.closes_on, 'deliveryOn', p.delivery_on,
    'minUnits', p.min_units, 'categories', coalesce(to_jsonb(p.categories), '[]'::jsonb),
    'status', p.status, 'closedAt', p.closed_at, 'createdAt', p.created_at)
  from (select 1) _ left join app.products pr on pr.id = p.product_id
$$;

-- ---------- Staff ----------

create or replace function public.v2_presales(organization_id uuid)
returns jsonb language plpgsql stable security definer set search_path to ''
as $$
begin
  if not (private.can_edit_catalog($1) or private.is_presidency($1) or private.has_module_access($1, 'accounting', false)) then
    raise exception 'Not authorized';
  end if;
  -- Todo lo que la pantalla necesita en una llamada: las preventas con su
  -- marcador, los productos que se pueden prevender, las categorías y qué
  -- tipo puede lanzar quien la abre.
  return jsonb_build_object(
    'presales', coalesce((
      select jsonb_agg(private.presale_json(p) || jsonb_build_object('stats', private.presale_stats(p))
                       order by (p.status = 'open') desc, p.closes_on desc, p.created_at desc)
      from app.presales p where p.organization_id = $1), '[]'::jsonb),
    'products', coalesce((
      select jsonb_agg(jsonb_build_object('id', pr.id, 'name', pr.name, 'price', pr.price, 'priceKid', pr.price_kid,
                                          'cost', pr.cost, 'sizes', pr.sizes, 'personalizable', pr.personalizable)
                       order by pr.name)
      from app.products pr where pr.organization_id = $1 and pr.active and pr.archived_at is null), '[]'::jsonb),
    'categories', coalesce((
      select jsonb_agg(c order by c) from (
        select distinct pl.category c from app.players pl
         where pl.organization_id = $1 and pl.status = 'active' and pl.archived_at is null and pl.category is not null) x), '[]'::jsonb),
    'canProduct', private.can_edit_catalog($1),
    'canCharge', private.is_presidency($1) or private.has_module_access($1, 'accounting', true));
end $$;

-- Crear o editar. data: kind, title, description, productId, chargeType,
-- amount, earlyAmount, earlyUntil, opensOn, closesOn, deliveryOn, minUnits,
-- categories[].
create or replace function public.v2_upsert_presale(organization_id uuid, presale_id uuid, data jsonb)
returns jsonb language plpgsql security definer set search_path to ''
as $$
declare
  v_org uuid := $1; v_id uuid := $2; d jsonb := coalesce($3, '{}'::jsonb);
  v_old app.presales; v_kind text; v_cats text[]; v_signups int := 0;
begin
  if v_id is not null then
    select * into v_old from app.presales p where p.id = v_id and p.organization_id = v_org;
    if v_old.id is null then raise exception 'Preventa no encontrada'; end if;
    v_kind := v_old.kind;
    select count(*) into v_signups from app.presale_signups s where s.presale_id = v_id;
  else
    v_kind := d->>'kind';
  end if;
  if v_kind not in ('product', 'charge') then raise exception 'Elige si es un producto o un cobro'; end if;
  if v_kind = 'product' and not (private.can_edit_catalog(v_org)) then
    raise exception 'No tienes permiso para lanzar preventas de la tienda';
  end if;
  if v_kind = 'charge' and not (private.is_presidency(v_org) or private.has_module_access(v_org, 'accounting', true)) then
    raise exception 'Sólo Presidencia o Contabilidad lanzan preventas de cobro';
  end if;
  if v_kind = 'product' and not exists (
    select 1 from app.products pr where pr.id = nullif(d->>'productId', '')::uuid and pr.organization_id = v_org
      and pr.active and pr.archived_at is null) then
    raise exception 'Elige un producto activo del Catálogo';
  end if;
  if v_kind = 'charge' and v_signups > 0 and (nullif(d->>'amount', '')::numeric is distinct from v_old.amount
      or nullif(d->>'earlyAmount', '')::numeric is distinct from v_old.early_amount
      or nullif(d->>'earlyUntil', '')::date is distinct from v_old.early_until) then
    raise exception 'Ya hay familias apuntadas: el precio ya no se cambia';
  end if;
  select array_agg(distinct btrim(x)) filter (where btrim(x) <> '') into v_cats
    from jsonb_array_elements_text(coalesce(d->'categories', '[]'::jsonb)) x;

  if v_id is null then
    insert into app.presales (organization_id, kind, title, description, product_id, charge_type, amount,
                              early_amount, early_until, opens_on, closes_on, delivery_on, min_units, categories)
    values (v_org, v_kind, btrim(d->>'title'), nullif(btrim(coalesce(d->>'description', '')), ''),
            case when v_kind = 'product' then (d->>'productId')::uuid end,
            case when v_kind = 'charge' then coalesce(nullif(d->>'chargeType', ''), 'other') end,
            case when v_kind = 'charge' then round(nullif(d->>'amount', '')::numeric, 2) end,
            case when v_kind = 'charge' then round(nullif(d->>'earlyAmount', '')::numeric, 2) end,
            case when v_kind = 'charge' then nullif(d->>'earlyUntil', '')::date end,
            coalesce(nullif(d->>'opensOn', '')::date, private.presale_today()), (d->>'closesOn')::date,
            nullif(d->>'deliveryOn', '')::date, nullif(d->>'minUnits', '')::int, v_cats)
    returning id into v_id;
    insert into app.domain_events (organization_id, event_type, aggregate_type, aggregate_id, payload, actor_user_id, request_id)
    values (v_org, 'PresaleLaunched', 'presale', v_id, jsonb_build_object('kind', v_kind, 'title', btrim(d->>'title')),
            auth.uid(), 'presale:' || v_id::text);
  else
    update app.presales p set
      title = btrim(d->>'title'),
      description = nullif(btrim(coalesce(d->>'description', '')), ''),
      product_id = case when v_kind = 'product' then (d->>'productId')::uuid end,
      charge_type = case when v_kind = 'charge' then coalesce(nullif(d->>'chargeType', ''), 'other') end,
      amount = case when v_kind = 'charge' then round(nullif(d->>'amount', '')::numeric, 2) end,
      early_amount = case when v_kind = 'charge' then round(nullif(d->>'earlyAmount', '')::numeric, 2) end,
      early_until = case when v_kind = 'charge' then nullif(d->>'earlyUntil', '')::date end,
      opens_on = coalesce(nullif(d->>'opensOn', '')::date, p.opens_on),
      closes_on = (d->>'closesOn')::date,
      delivery_on = nullif(d->>'deliveryOn', '')::date,
      min_units = nullif(d->>'minUnits', '')::int,
      categories = v_cats,
      updated_at = now()
    where p.id = v_id;
  end if;
  return (select private.presale_json(p) from app.presales p where p.id = v_id);
end $$;

-- Cerrar: deja de salir en el portal. No borra pedidos ni cargos, y no toca
-- el producto: si ya no se vende, se desactiva en el Catálogo.
create or replace function public.v2_close_presale(organization_id uuid, presale_id uuid)
returns jsonb language plpgsql security definer set search_path to ''
as $$
declare p app.presales;
begin
  select * into p from app.presales x where x.id = $2 and x.organization_id = $1;
  if p.id is null then raise exception 'Preventa no encontrada'; end if;
  if not (case when p.kind = 'product' then private.can_edit_catalog($1)
               else private.is_presidency($1) or private.has_module_access($1, 'accounting', true) end) then
    raise exception 'Not authorized';
  end if;
  if p.status = 'closed' then return private.presale_json(p); end if;
  update app.presales x set status = 'closed', closed_at = now(), updated_at = now() where x.id = p.id
  returning * into p;
  insert into app.domain_events (organization_id, event_type, aggregate_type, aggregate_id, payload, actor_user_id, request_id)
  values ($1, 'PresaleClosed', 'presale', p.id, jsonb_build_object('title', p.title), auth.uid(), 'presale-close:' || p.id::text);
  return private.presale_json(p);
end $$;

-- ---------- Portal de familias ----------

-- Las preventas abiertas hoy que le tocan a algún Tanner de esta familia.
create or replace function public.v2_portal_presales()
returns jsonb language plpgsql stable security definer set search_path to ''
as $$
declare g app.guardians; v_hoy date := private.presale_today();
begin
  select * into g from private.portal_guardian();
  if g.id is null then raise exception 'Portal access required'; end if;
  return coalesce((
    select jsonb_agg(private.presale_json(p) || jsonb_build_object(
             'count', coalesce((private.presale_stats(p)->>'players')::int, 0),
             'daysLeft', p.closes_on - v_hoy,
             'players', (select coalesce(jsonb_agg(jsonb_build_object(
                  'playerId', pl.id, 'name', btrim(coalesce(pl.first_name, '') || ' ' || coalesce(pl.last_name, '')),
                  'category', pl.category, 'jerseyNumber', pl.jersey_number,
                  'signed', s.id is not null, 'chargeId', s.charge_id, 'amount', s.amount,
                  'paid', s.charge_id is not null and coalesce((select sum(a.amount) from app.payment_allocations a
                            where a.charge_id = s.charge_id and a.status = 'posted'), 0) >= s.amount - 0.004)
                  order by pl.first_name), '[]'::jsonb)
                from private.portal_player_ids() ids
                join app.players pl on pl.id = ids.player_id
                left join app.presale_signups s on s.presale_id = p.id and s.player_id = pl.id
               where private.presale_for_player(p, pl)))
           order by p.closes_on)
    from app.presales p
    where p.organization_id = g.organization_id and p.status = 'open'
      and v_hoy between p.opens_on and p.closes_on
      and (p.kind = 'charge' or exists (select 1 from app.products pr where pr.id = p.product_id and pr.active and pr.archived_at is null))
      and exists (select 1 from private.portal_player_ids() ids join app.players pl on pl.id = ids.player_id
                   where private.presale_for_player(p, pl))), '[]'::jsonb);
end $$;

-- «Me apunto» a un cobro: crea el cargo en la cuenta del Tanner. Si ya estaba
-- apuntado regresa lo mismo (tocar dos veces no cobra dos veces).
create or replace function public.v2_portal_presale_signup(presale_id uuid, player_id uuid)
returns jsonb language plpgsql security definer set search_path to ''
as $$
declare
  g app.guardians; p app.presales; pl app.players; s app.presale_signups;
  v_hoy date := private.presale_today(); v_monto numeric; v_vence date; v_charge uuid; v_profile uuid;
begin
  select * into g from private.portal_guardian();
  if g.id is null then raise exception 'Portal access required'; end if;
  if not private.portal_owns_player($2) then raise exception 'Not authorized'; end if;
  select * into p from app.presales x where x.id = $1 and x.organization_id = g.organization_id;
  if p.id is null then raise exception 'Esa preventa ya no existe'; end if;
  if p.kind <> 'charge' then raise exception 'Ese producto se pide en la tienda'; end if;
  select * into s from app.presale_signups x where x.presale_id = p.id and x.player_id = $2;
  if s.id is not null then
    return jsonb_build_object('ok', true, 'already', true, 'chargeId', s.charge_id, 'amount', s.amount);
  end if;
  if p.status <> 'open' or v_hoy not between p.opens_on and p.closes_on then raise exception 'La preventa ya cerró'; end if;
  select * into pl from app.players x where x.id = $2;
  if not private.presale_for_player(p, pl) then raise exception 'Esta preventa no es para su categoría'; end if;

  v_monto := private.presale_price(p, v_hoy);
  v_vence := case when p.early_amount is not null and v_hoy <= p.early_until then p.early_until else p.closes_on end;
  select bp.id into v_profile from app.billing_profiles bp where bp.player_id = pl.id and bp.organization_id = p.organization_id limit 1;
  insert into app.charges (organization_id, player_id, billing_profile_id, charge_type, billing_period, concept, amount, due_date,
                           status, source, late_fee_eligible, idempotency_key, posted_at, payer_type)
  values (p.organization_id, pl.id, v_profile, p.charge_type, date_trunc('month', v_vence)::date, p.title, v_monto, v_vence,
          'posted', 'preventa', false, 'presale:' || p.id::text || ':' || pl.id::text, now(), 'guardian')
  returning id into v_charge;
  insert into app.presale_signups (organization_id, presale_id, player_id, charge_id, amount)
  values (p.organization_id, p.id, pl.id, v_charge, v_monto);
  insert into app.domain_events (organization_id, event_type, aggregate_type, aggregate_id, payload, actor_user_id, request_id)
  values (p.organization_id, 'PresaleSignup', 'presale', p.id,
          jsonb_build_object('playerId', pl.id, 'chargeId', v_charge, 'amount', v_monto), auth.uid(),
          'presale:' || p.id::text || ':' || pl.id::text);
  return jsonb_build_object('ok', true, 'already', false, 'chargeId', v_charge, 'amount', v_monto, 'dueDate', v_vence);
end $$;

revoke all on function private.presale_today() from public, anon, authenticated;
revoke all on function private.presale_price(app.presales, date) from public, anon, authenticated;
revoke all on function private.presale_for_player(app.presales, app.players) from public, anon, authenticated;
revoke all on function private.presale_stats(app.presales) from public, anon, authenticated;
revoke all on function private.presale_json(app.presales) from public, anon, authenticated;
revoke all on function public.v2_presales(uuid) from public, anon;
revoke all on function public.v2_upsert_presale(uuid, uuid, jsonb) from public, anon;
revoke all on function public.v2_close_presale(uuid, uuid) from public, anon;
revoke all on function public.v2_portal_presales() from public, anon;
revoke all on function public.v2_portal_presale_signup(uuid, uuid) from public, anon;
grant execute on function public.v2_presales(uuid) to authenticated;
grant execute on function public.v2_upsert_presale(uuid, uuid, jsonb) to authenticated;
grant execute on function public.v2_close_presale(uuid, uuid) to authenticated;
grant execute on function public.v2_portal_presales() to authenticated;
grant execute on function public.v2_portal_presale_signup(uuid, uuid) to authenticated;

-- Preventas (/preventas/) es pantalla nueva del menú: la analítica de uso la
-- cuenta. La lista de dinero_en_analitica_de_uso más 'preventas' (39). Va
-- junto con MODULOS en v2/analitica-uso.js.
create or replace function private.usage_modulos()
returns text[] language sql immutable set search_path to '' as $$
  select array['inicio','mensajes','club','direccion','taquilla','dinero','contabilidad','finanzas','jugadores','asistencia','becas','partidos',
    'calendario','centro_tanner','academias','formacion','prospectos','candidatos','staff','cumpleanos','encuestas','scouting','visorias',
    'cursosVerano','tienda','catalogo','preventas','utileria','estacionamiento','patrocinadores','metricas','ideas','usuarios','invitaciones','admin','cambios','qa','convocatoria','live']
$$;
revoke all on function private.usage_modulos() from public, anon, authenticated;

-- Reverso (no se ejecuta; está aquí para tenerlo a la mano):
-- -- Reverso de h151 · Preventas. Quita las funciones y las tablas.
-- -- Los cargos que ya se crearon desde una preventa NO se borran: son deuda real
-- -- de las familias y viven en app.charges (source = 'preventa').
-- drop function if exists public.v2_portal_presale_signup(uuid, uuid);
-- drop function if exists public.v2_portal_presales();
-- drop function if exists public.v2_close_presale(uuid, uuid);
-- drop function if exists public.v2_upsert_presale(uuid, uuid, jsonb);
-- drop function if exists public.v2_presales(uuid);
-- drop function if exists private.presale_json(app.presales);
-- drop function if exists private.presale_stats(app.presales);
-- drop function if exists private.presale_for_player(app.presales, app.players);
-- drop function if exists private.presale_price(app.presales, date);
-- drop function if exists private.presale_today();
-- drop table if exists app.presale_signups;
-- drop table if exists app.presales;
-- -- Y la analítica de uso regresa a 38 módulos (sin 'preventas').
-- create or replace function private.usage_modulos()
-- returns text[] language sql immutable set search_path to '' as $$
--   select array['inicio','mensajes','club','direccion','taquilla','dinero','contabilidad','finanzas','jugadores','asistencia','becas','partidos',
--     'calendario','centro_tanner','academias','formacion','prospectos','candidatos','staff','cumpleanos','encuestas','scouting','visorias',
--     'cursosVerano','tienda','catalogo','utileria','estacionamiento','patrocinadores','metricas','ideas','usuarios','invitaciones','admin','cambios','qa','convocatoria','live']
-- $$;
-- revoke all on function private.usage_modulos() from public, anon, authenticated;
