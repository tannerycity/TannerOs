-- h142 · Tarifario 2027: una sola fuente de precios (Presidencia, 21/12/2026).
--
-- "Que todos los precios salgan de una sola fuente... que todo se pueda
-- configurar desde un solo lado" + la imagen oficial TARIFARIO 2027.
--
-- La fuente es Paquetes:
--   · app.club_packages / club_package_prices: precio público por paquete
--     individual (categoría + días) y, nuevo, el mínimo con beca;
--   · app.club_family_packages (nuevo): paquetes de hermanos como lista de
--     paquetes individuales ("completo" = el paquete de más días);
--   · organizations.settings->'tarifario': nombre, categorías públicas,
--     inscripciones (individual / dos hermanos) y reglas.
-- /costos (v2_public_costos) se arma de ahí y nunca enseña precios con beca.
-- El mínimo con beca NO cambia ningún cobro: se enseña como regla.

alter table app.club_package_prices
  add column if not exists scholarship_min_fee numeric check (scholarship_min_fee is null or scholarship_min_fee >= 0);
alter table app.club_packages
  add column if not exists show_public boolean not null default true;

create table if not exists app.club_family_packages (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  code text not null check (code ~ '^[a-z0-9_-]{1,40}$'),
  name text not null check (length(btrim(name)) between 1 and 80),
  members text[] not null check (cardinality(members) between 2 and 5),
  monthly_fee numeric not null check (monthly_fee >= 0),
  active boolean not null default true,
  sort_order integer not null default 0,
  created_by_user_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, code)
);
alter table app.club_family_packages enable row level security;
revoke all on app.club_family_packages from anon, authenticated;

-- ---------- Tarifario 2027 de Tannery City (imagen oficial, USO INTERNO) ----------
do $$
declare v_org uuid;
begin
  select id into v_org from public.organizations where slug = 'tannery-city-fc';
  if v_org is null then return; end if;

  update app.club_package_prices pp set scholarship_min_fee = x.beca
  from (values ('tanner_2', 600), ('tanner_4', 800), ('baby_2', 400), ('baby_3', 500)) as x(code, beca), app.club_packages k
  where k.organization_id = v_org and k.code = x.code and pp.package_id = k.id and pp.effective_from = date '2027-01-01';

  -- La academia de porteros no está en el tarifario para familias.
  update app.club_packages set show_public = false where organization_id = v_org and audience = 'porteros';

  insert into app.club_family_packages (organization_id, code, name, members, monthly_fee, sort_order) values
    (v_org, 'hermanos_baby', 'Hermanos Baby Tanner', array['baby_3','baby_3'], 1200, 10),
    (v_org, 'tanner_baby', 'Tanner + Baby Tanner', array['tanner_4','baby_3'], 1500, 20),
    (v_org, 'hermanos_tanner_2', 'Hermanos Tanner 2 días', array['tanner_2','tanner_2'], 1600, 30),
    (v_org, 'hermanos_tanner_4', 'Hermanos Tanner 4 días', array['tanner_4','tanner_4'], 1900, 40)
  on conflict (organization_id, code) do nothing;

  update public.organizations set settings = coalesce(settings, '{}'::jsonb) || jsonb_build_object('tarifario', jsonb_build_object(
      'nombre', 'Tarifario 2027',
      'categorias', jsonb_build_object(
        'tanner', jsonb_build_object('nombre', 'Tanners', 'edades', 'De 6 a 12 años', 'lema', 'Desarrollo técnico, táctico y competitivo'),
        'baby', jsonb_build_object('nombre', 'Baby Tanners', 'edades', 'De 3 a 6 años', 'lema', 'Formación y motricidad')),
      'inscripcion', jsonb_build_object('individual', 1000, 'hermanos', 1600),
      'reglas', jsonb_build_array(
        jsonb_build_object('texto', 'Los precios con beca son apoyos especiales autorizados por Presidencia.', 'publica', false),
        jsonb_build_object('texto', 'Los paquetes familiares aplican para hermanos del mismo núcleo familiar.', 'publica', true),
        jsonb_build_object('texto', 'Los beneficios de beca y paquete familiar no son acumulables, salvo autorización de Presidencia.', 'publica', false),
        jsonb_build_object('texto', 'Si un hermano va 2 días y otro 4 días, se cobra tarifa individual, salvo autorización especial.', 'publica', true)),
      'actualizado', now()))
  where id = v_org;
end $$;

-- El mínimo con beca vigente para un mes.
create or replace function private.package_scholarship_min(p_package_id uuid, p_period date)
returns numeric language sql stable security definer set search_path to '' as $$
  select pp.scholarship_min_fee from app.club_package_prices pp
  where pp.package_id = p_package_id and pp.effective_from <= date_trunc('month', p_period)::date
  order by pp.effective_from desc limit 1
$$;

-- El mes cuyos precios ve quien se inscribe hoy: el que entra.
create or replace function private.tariff_month()
returns date language sql stable set search_path to '' as $$
  select (date_trunc('month', (now() at time zone 'America/Mexico_City')::date) + interval '1 month')::date
$$;

-- ---------- Lo que ve el club (Paquetes › Precios) ----------
create or replace function private.query_club_packages(p_organization_id uuid)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare v_mes date := date_trunc('month', (now() at time zone 'America/Mexico_City')::date)::date;
  v_tm date := private.tariff_month(); v_t jsonb;
begin
  if not private.has_any_module_access(p_organization_id, array['billing','accounting','players'], false) then raise exception 'Not authorized'; end if;
  select settings->'tarifario' into v_t from public.organizations where id = p_organization_id;
  return jsonb_build_object(
    'canEdit', private.is_presidency(p_organization_id),
    'packages', coalesce((select jsonb_agg(jsonb_build_object(
        'code', k.code, 'name', k.name, 'audience', k.audience, 'days', k.days_per_week,
        'goalkeeperDays', k.goalkeeper_days, 'trainsWithCategory', k.trains_with_category, 'public', k.show_public,
        'price', private.package_price(k.id, v_mes),
        'nextPrice', private.package_price(k.id, (v_mes + interval '1 month')::date),
        'scholarshipMin', private.package_scholarship_min(k.id, v_mes),
        'tariffPrice', private.package_price(k.id, v_tm),
        'tariffScholarshipMin', private.package_scholarship_min(k.id, v_tm),
        'upcoming', coalesce((select jsonb_agg(jsonb_build_object('fee', pp.monthly_fee, 'from', pp.effective_from, 'scholarshipMin', pp.scholarship_min_fee) order by pp.effective_from)
                              from app.club_package_prices pp where pp.package_id = k.id and pp.effective_from > v_mes), '[]'::jsonb),
        'players', (select count(*) from app.billing_profiles bp join app.players p on p.id = bp.player_id
                    where bp.package_id = k.id and p.status = 'active' and p.archived_at is null)
      ) order by k.sort_order, k.name) from app.club_packages k where k.organization_id = p_organization_id and k.active), '[]'::jsonb),
    'tariff', case when v_t is null then null else jsonb_build_object(
      'name', v_t->>'nombre', 'month', v_tm,
      'categories', coalesce(v_t->'categorias', '{}'::jsonb),
      'enrollment', coalesce(v_t->'inscripcion', '{}'::jsonb),
      'rules', coalesce(v_t->'reglas', '[]'::jsonb),
      'families', coalesce((select jsonb_agg(jsonb_build_object(
          'code', f.code, 'name', f.name, 'members', to_jsonb(f.members), 'fee', f.monthly_fee,
          'individual', (select sum(private.package_price(k.id, v_tm)) from unnest(f.members) m join app.club_packages k
                         on k.organization_id = p_organization_id and k.code = m)
        ) order by f.sort_order, f.name) from app.club_family_packages f where f.organization_id = p_organization_id and f.active), '[]'::jsonb)
    ) end);
end $$;

-- ---------- Precio de un paquete (+ mínimo con beca) ----------
drop function if exists public.v2_set_package_price(uuid, text, numeric, date, text);
drop function if exists private.command_set_package_price(uuid, text, numeric, date, text);
create or replace function private.command_set_package_price(p_organization_id uuid, p_package_code text, p_monthly_fee numeric,
  p_effective_from date, p_note text, p_scholarship_min numeric default null)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare k app.club_packages%rowtype; v_desde date := date_trunc('month', p_effective_from)::date;
  v_sig date := (date_trunc('month', (now() at time zone 'America/Mexico_City')::date) + interval '1 month')::date; r record;
  v_beca numeric;
begin
  if not private.is_presidency(p_organization_id) then raise exception 'Not authorized'; end if;
  select * into k from app.club_packages where organization_id = p_organization_id and code = p_package_code;
  if not found then raise exception 'Ese paquete no existe en el club.'; end if;
  if p_monthly_fee is null or p_monthly_fee < 0 then raise exception 'Escribe un precio (puede ser 0).'; end if;
  if v_desde is null or v_desde < v_sig then raise exception 'Un precio nuevo cuenta desde el mes que entra o después: lo ya cobrado no cambia.'; end if;
  -- Sin mínimo nuevo, se queda el que ya tenía el paquete.
  v_beca := coalesce(p_scholarship_min, private.package_scholarship_min(k.id, v_desde));
  if v_beca is not null and (v_beca < 0 or v_beca > p_monthly_fee) then raise exception 'El precio con beca va de $0 al precio público.'; end if;
  insert into app.club_package_prices(organization_id, package_id, monthly_fee, effective_from, note, created_by_user_id, scholarship_min_fee)
  values (p_organization_id, k.id, p_monthly_fee, v_desde, nullif(btrim(coalesce(p_note,'')), ''), (select auth.uid()), v_beca)
  on conflict (package_id, effective_from) do update set monthly_fee = excluded.monthly_fee, note = excluded.note,
    scholarship_min_fee = excluded.scholarship_min_fee, created_by_user_id = excluded.created_by_user_id, created_at = now();
  for r in select bp.player_id from app.billing_profiles bp where bp.organization_id = p_organization_id and bp.package_id = k.id loop
    perform private.sync_package_fee(p_organization_id, r.player_id, null);
  end loop;
  insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload, actor_user_id)
  values (p_organization_id, 'PackagePriceSet', 'club_package', k.id,
    jsonb_build_object('package', k.code, 'fee', p_monthly_fee, 'scholarshipMin', v_beca, 'from', v_desde, 'note', nullif(btrim(coalesce(p_note,'')), '')), (select auth.uid()));
  return private.query_club_packages(p_organization_id);
end $$;
revoke all on function private.command_set_package_price(uuid, text, numeric, date, text, numeric) from public, anon, authenticated;

create or replace function public.v2_set_package_price(organization_id uuid, package_code text, monthly_fee numeric, effective_from date,
  note text default null, scholarship_min_fee numeric default null)
returns jsonb language sql security definer set search_path to '' as
$$ select private.command_set_package_price(organization_id, package_code, monthly_fee, effective_from, note, scholarship_min_fee) $$;
revoke all on function public.v2_set_package_price(uuid, text, numeric, date, text, numeric) from public, anon;
grant execute on function public.v2_set_package_price(uuid, text, numeric, date, text, numeric) to authenticated;

-- ---------- Inscripciones y paquetes familiares ----------
create or replace function private.command_save_tariff(p_organization_id uuid, p jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_actor uuid := (select auth.uid()); v_t jsonb; x jsonb; m text; v_codes text[] := '{}'; v_code text; v_name text;
  v_members text[]; v_fee numeric; v_ind numeric; v_her numeric; i int := 0;
begin
  if v_actor is null then raise exception 'Authentication required'; end if;
  if not private.is_presidency(p_organization_id) then raise exception 'Sólo Presidencia cambia el tarifario.'; end if;
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'Tarifario inválido'; end if;
  select coalesce(settings->'tarifario', '{}'::jsonb) into v_t from public.organizations where id = p_organization_id;
  if not found then raise exception 'Organization not found'; end if;

  if p ? 'nombre' then
    v_name := btrim(coalesce(p->>'nombre', ''));
    if v_name = '' or length(v_name) > 60 then raise exception 'El nombre del tarifario va de 1 a 60 letras.'; end if;
    v_t := v_t || jsonb_build_object('nombre', v_name);
  end if;
  if p ? 'inscripcion' then
    v_ind := private.precio_publico(p->'inscripcion', 'individual');
    v_her := private.precio_publico(p->'inscripcion', 'hermanos');
    if v_ind is null then raise exception 'Escribe la inscripción individual (puede ser 0).'; end if;
    if v_her is not null and v_her > v_ind * 2 then raise exception 'La inscripción de dos hermanos no puede costar más que dos individuales.'; end if;
    v_t := v_t || jsonb_build_object('inscripcion', jsonb_strip_nulls(jsonb_build_object('individual', v_ind, 'hermanos', v_her)));
  end if;

  if jsonb_typeof(p->'familias') = 'array' then
    if jsonb_array_length(p->'familias') > 12 then raise exception 'Hasta 12 paquetes familiares.'; end if;
    for x in select * from jsonb_array_elements(p->'familias') loop
      i := i + 1;
      v_name := btrim(coalesce(x->>'name', ''));
      if v_name = '' or length(v_name) > 80 then raise exception 'Cada paquete familiar lleva nombre.'; end if;
      v_fee := private.precio_publico(x, 'fee');
      if v_fee is null then raise exception 'Ponle precio a %.', v_name; end if;
      if jsonb_typeof(x->'members') <> 'array' or jsonb_array_length(x->'members') not between 2 and 5 then raise exception '% lleva de 2 a 5 hermanos.', v_name; end if;
      select array_agg(e order by e) into v_members from jsonb_array_elements_text(x->'members') e;
      foreach m in array v_members loop
        if not exists (select 1 from app.club_packages k where k.organization_id = p_organization_id and k.code = m and k.active) then
          raise exception '% usa un paquete que no existe.', v_name; end if;
      end loop;
      v_code := coalesce(nullif(x->>'code', ''), 'familia_' || i);
      if v_code !~ '^[a-z0-9_-]{1,40}$' or v_code = any(v_codes) then raise exception 'Clave de paquete familiar inválida o repetida.'; end if;
      v_codes := v_codes || v_code;
      insert into app.club_family_packages (organization_id, code, name, members, monthly_fee, active, sort_order, created_by_user_id)
      values (p_organization_id, v_code, v_name, v_members, v_fee, true, i * 10, v_actor)
      on conflict (organization_id, code) do update set name = excluded.name, members = excluded.members, monthly_fee = excluded.monthly_fee,
        active = true, sort_order = excluded.sort_order, updated_at = now();
    end loop;
    update app.club_family_packages set active = false, updated_at = now()
    where organization_id = p_organization_id and active and not (code = any(v_codes));
  end if;

  v_t := v_t || jsonb_build_object('actualizado', now());
  update public.organizations set settings = coalesce(settings, '{}'::jsonb) || jsonb_build_object('tarifario', v_t), updated_at = now()
  where id = p_organization_id;
  insert into app.domain_events (organization_id, event_type, aggregate_type, aggregate_id, payload, actor_user_id)
  values (p_organization_id, 'TariffUpdated', 'organization', p_organization_id, p, v_actor);
  return private.query_club_packages(p_organization_id);
end $$;
revoke all on function private.command_save_tariff(uuid, jsonb) from public, anon, authenticated;

create or replace function public.v2_save_tariff(organization_id uuid, tariff jsonb)
returns jsonb language sql security definer set search_path to '' as $$ select private.command_save_tariff(organization_id, tariff) $$;
revoke all on function public.v2_save_tariff(uuid, jsonb) from public, anon;
grant execute on function public.v2_save_tariff(uuid, jsonb) to authenticated;

-- ---------- Lo que ven las familias (/costos): sin precios con beca ----------
create or replace function private.public_tariff(p_organization_id uuid)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare v_t jsonb; v_tm date := private.tariff_month(); v_cats jsonb; v_ins jsonb;
begin
  select settings->'tarifario' into v_t from public.organizations where id = p_organization_id;
  if v_t is null then return null; end if;
  v_ins := coalesce(v_t->'inscripcion', '{}'::jsonb);
  select jsonb_agg(c order by c->>'orden') into v_cats from (
    select jsonb_build_object('clave', k.audience,
      'nombre', coalesce(v_t->'categorias'->k.audience->>'nombre', initcap(k.audience)),
      'edades', coalesce(v_t->'categorias'->k.audience->>'edades', ''),
      'lema', coalesce(v_t->'categorias'->k.audience->>'lema', ''),
      'inscripcion', coalesce((v_ins->>'individual')::numeric, 0),
      'orden', lpad(min(k.sort_order)::text, 6, '0'),
      'opciones', jsonb_agg(jsonb_build_object('clave', k.code, 'dias', k.days_per_week, 'mensualidad', private.package_price(k.id, v_tm)) order by k.days_per_week)) c
    from app.club_packages k
    where k.organization_id = p_organization_id and k.active and k.show_public and private.package_price(k.id, v_tm) is not null
    group by k.audience) s;
  if v_cats is null then return null; end if;
  return jsonb_strip_nulls(jsonb_build_object(
    'fuente', 'tarifario', 'nombre', v_t->>'nombre', 'vigenteDesde', v_tm,
    'categorias', (select jsonb_agg(c - 'orden') from jsonb_array_elements(v_cats) c),
    'paquetes', jsonb_build_object('confirmado', true, 'porDias', true, 'lista', coalesce((select jsonb_agg(jsonb_build_object(
        'clave', f.code, 'nombre', f.name, 'mensualidad', f.monthly_fee,
        'cantidades', (select jsonb_object_agg(a, n) from (select k.audience a, count(*) n from unnest(f.members) m
                        join app.club_packages k on k.organization_id = p_organization_id and k.code = m group by k.audience) q),
        'miembros', (select jsonb_agg(jsonb_build_object('categoria', k.audience, 'dias', k.days_per_week) order by k.sort_order)
                     from unnest(f.members) m join app.club_packages k on k.organization_id = p_organization_id and k.code = m)
      ) order by f.sort_order, f.name) from app.club_family_packages f where f.organization_id = p_organization_id and f.active), '[]'::jsonb)),
    'inscripcion', jsonb_build_object('individual', v_ins->'individual', 'hermanos', v_ins->'hermanos'),
    'reglas', (select jsonb_agg(r->>'texto') from jsonb_array_elements(coalesce(v_t->'reglas', '[]'::jsonb)) r where coalesce((r->>'publica')::boolean, false)),
    'incluyeInscripcion', nullif(v_t->>'incluyeInscripcion', '')));
end $$;
revoke all on function private.public_tariff(uuid) from public, anon, authenticated;

create or replace function public.v2_public_costos(club_key text)
returns jsonb language plpgsql stable security definer set search_path to 'pg_catalog', 'public', 'private' as $$
declare v_org uuid;
begin
  v_org := private.public_organization(club_key);
  if v_org is null then return null; end if;
  if not exists (select 1 from public.organizations where id = v_org and status = 'active') then return null; end if;
  -- El tarifario manda; los costos públicos capturados a mano quedan para clubes sin tarifario.
  return coalesce(private.public_tariff(v_org), (select settings->'publicPrices' from public.organizations where id = v_org));
end $$;;
