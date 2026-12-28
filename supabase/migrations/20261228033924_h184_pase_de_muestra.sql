-- h184 · Pase de muestra: estacionamiento gratis en su semana muestra (28/12/2026)
--
-- Presidencia: "de Baby Tanner son 3 días y de los Tanner son 4 días", con un QR
-- "que solo funciona en esas clases", que no lo pueda usar cualquiera y "que se
-- pueda detectar si ya entró un coche ese día".
--
-- El pase es de la PLACA, no del QR: la caseta enseña la placa en grande y el
-- guardia anota la entrada con «Dejar entrar». Una entrada por día, sólo en sus
-- días y uno por placa y por teléfono.

create table app.parking_trial_passes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  prospect_id uuid not null unique references app.prospects(id) on delete cascade,
  verify_token text not null unique default (replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')),
  vehicle_plate text not null,
  plate_norm text not null,
  phone_norm text,
  -- Coche o moto y color: el guardia lo reconoce de un vistazo.
  vehicle_kind text not null check (vehicle_kind in ('coche', 'moto')),
  vehicle_color text not null check (length(vehicle_color) between 3 and 30),
  created_at timestamptz not null default now()
);
create index parking_trial_passes_plate on app.parking_trial_passes(organization_id, plate_norm);
create index parking_trial_passes_phone on app.parking_trial_passes(organization_id, phone_norm);

create table app.parking_trial_entries (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  pass_id uuid not null references app.parking_trial_passes(id) on delete cascade,
  key_id uuid references app.parking_gate_keys(id) on delete set null,
  entry_on date not null,
  entered_at timestamptz not null default now(),
  -- El candado de «una vez al día» vive aquí: aguanta dos toques al mismo tiempo.
  unique (pass_id, entry_on)
);
create index parking_trial_entries_org on app.parking_trial_entries(organization_id);
create index parking_trial_entries_key on app.parking_trial_entries(key_id);

-- Nadie las toca directo: sólo por las funciones de abajo.
alter table app.parking_trial_passes enable row level security;
alter table app.parking_trial_entries enable row level security;
revoke all on app.parking_trial_passes, app.parking_trial_entries from public, anon, authenticated;

-- Baby Tanner (y T6) 3 entrenamientos; Tanners 4. Sin categoría, por su edad.
create or replace function private.trial_days_allowed(p_organization_id uuid, p_interest text, p_birth date)
returns integer language sql stable security definer set search_path to '' as $$
  select case when coalesce(
      (select c.package_group = 'baby' from app.categories c where c.id = private.trial_category(p_organization_id, p_interest, p_birth)),
      p_birth > (now() at time zone 'America/Mexico_City')::date - interval '7 years', false) then 3 else 4 end
$$;

-- Los próximos N entrenamientos desde un día. Manda el calendario; en una semana
-- sin entrenamientos publicados, lunes a miércoles (3) o lunes a jueves (4).
create or replace function private.trial_training_days(p_organization_id uuid, p_category_id uuid, p_from date, p_n integer)
returns date[] language sql stable security definer set search_path to '' as $$
  with e as (
    select (s.starts_at at time zone 'America/Mexico_City')::date d, s.status <> 'cancelled' va
    from app.sessions s
    where s.organization_id = p_organization_id and s.category_id = p_category_id and s.session_type = 'training'
      and s.starts_at >= p_from::timestamp - interval '8 days' and s.starts_at < p_from::timestamp + interval '50 days'
  ), dias as (
    select g::date d from generate_series(p_from::timestamp, p_from::timestamp + interval '40 days', interval '1 day') g
    where exists (select 1 from e where e.d = g::date and e.va)
       or (extract(isodow from g) <= p_n and not exists (select 1 from e where date_trunc('week', e.d::timestamp) = date_trunc('week', g)))
    order by 1 limit p_n
  )
  select coalesce(array_agg(d order by d), '{}') from dias
$$;

-- Qué puede hacer este pase en este momento.
create or replace function private.trial_parking_state(p_pass_id uuid, p_now timestamptz default now())
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare t app.parking_trial_passes; p app.prospects; v_hoy date := (p_now at time zone 'America/Mexico_City')::date;
  v_n integer; v_cat uuid; v_ini date; v_dias date[]; v_usados date[]; v_entro timestamptz; v_estado text;
begin
  select * into t from app.parking_trial_passes where id = p_pass_id;
  select * into p from app.prospects where id = t.prospect_id;
  if p.id is null or p.archived_at is not null or p.status = 'not_continuing' then return null; end if;
  v_n := private.trial_days_allowed(p.organization_id, p.category_interest, p.birth_date);
  v_cat := private.trial_category(p.organization_id, p.category_interest, p.birth_date);
  select coalesce(array_agg(e.entry_on order by e.entry_on), '{}'), max(e.entered_at) filter (where e.entry_on = v_hoy)
    into v_usados, v_entro from app.parking_trial_entries e where e.pass_id = t.id;
  -- Su semana empieza el día que entró; si no ha venido, el que agendó el club; si no, el que pidió.
  v_ini := coalesce(v_usados[1],
    case when p.status = 'trial_scheduled' then (p.next_action_at at time zone 'America/Mexico_City')::date end,
    (p.metadata->'ficha'->>'firstClassOn')::date);
  if v_ini is not null then
    v_dias := private.trial_training_days(p.organization_id, v_cat, v_ini, v_n);
    -- El día que el club agendó siempre cuenta, aunque no sea de entrenamiento.
    if not v_ini = any(v_dias) then v_dias := (array[v_ini] || v_dias)[1:v_n]; end if;
  end if;
  v_estado := case
    when v_entro is not null then 'muestra_ya_entro'
    when cardinality(v_usados) >= v_n then 'muestra_terminada'
    -- Sin día todavía: vale en su primer entrenamiento, y ése fija su semana.
    when v_dias is null then case
      when t.created_at < p_now - interval '45 days' then 'muestra_terminada'
      when (private.trial_training_days(p.organization_id, v_cat, v_hoy, v_n))[1] = v_hoy then 'muestra_entra'
      else 'muestra_otro_dia' end
    when v_hoy = any(v_dias) then 'muestra_entra'
    when v_hoy > v_dias[cardinality(v_dias)] then 'muestra_terminada'
    else 'muestra_otro_dia' end;
  return jsonb_build_object('estado', v_estado, 'pase', t.id, 'placas', t.vehicle_plate,
    'vehiculo', initcap(t.vehicle_kind) || ' · ' || t.vehicle_color, 'total', v_n,
    'usados', cardinality(v_usados), 'entro', v_entro,
    'dias', coalesce((select jsonb_agg(jsonb_build_object('dia', d, 'usado', d = any(v_usados)) order by d) from unnest(v_dias) d), '[]'::jsonb));
end $$;

-- Aviso a quien ve Estacionamiento (Presidencia: "a nosotros en estacionamiento
-- debe de llegarnos un aviso"). Avisar nunca tumba el pase de la familia.
create or replace function private.notify_trial_pass(p_pass_id uuid)
returns void language plpgsql security definer set search_path to '' as $$
declare t app.parking_trial_passes; p app.prospects; v jsonb; v_dia date; v_texto text; v_user uuid;
  v_titulo constant text := 'Estacionamiento: viene alguien nuevo';
  v_dias text[] := array['lunes','martes','miércoles','jueves','viernes','sábado','domingo'];
  v_meses text[] := array['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
begin
  select * into t from app.parking_trial_passes where id = p_pass_id;
  select * into p from app.prospects where id = t.prospect_id;
  v := private.trial_parking_state(t.id);
  v_dia := (v->'dias'->0->>'dia')::date;
  v_texto := (v->>'vehiculo') || ', placas ' || t.vehicle_plate || '. Trae a ' || left(split_part(btrim(p.first_name), ' ', 1), 30) || ' a su semana muestra. '
    || case when v_dia is null then 'Todavía no elige día.'
            else 'Su primer día es el ' || v_dias[extract(isodow from v_dia)::int] || ' ' || extract(day from v_dia)::int || ' de ' || v_meses[extract(month from v_dia)::int] || '.' end;
  for v_user in
    select distinct m.user_id from public.organization_memberships m
    left join public.role_module_permissions rp on rp.organization_id = m.organization_id and rp.role = m.role and rp.module_code = 'estacionamiento'
    left join private.membership_module_overrides mo on mo.organization_id = m.organization_id and mo.membership_id = m.id and mo.module_code = 'estacionamiento'
    where m.organization_id = t.organization_id and m.active and coalesce(mo.can_read, rp.can_read, false)
  loop
    insert into app.announcements(organization_id, title, body, source, source_id, audience_type, audience_value, expires_at)
    values (t.organization_id, v_titulo, v_texto, 'parking_trial', t.id, 'user', v_user::text, now() + interval '14 days');
    perform private.notify_push(t.organization_id, v_titulo, v_texto, 'user', v_user::text, '/estacionamiento/?ver=muestra');
  end loop;
exception when others then
  raise warning 'notify_trial_pass: %', sqlerrm;
end $$;

-- La familia pide su pase al terminar el registro ------------------------------
create or replace function public.v2_public_pase_muestra(club_key text, prospect_id uuid, plate text, kind text, color text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_org uuid := private.public_organization(club_key); p app.prospects; t app.parking_trial_passes;
  v_plate text := upper(btrim(coalesce(plate, ''))); v_norm text := app.normalize_plate(plate); v_tel text;
  v_color text := left(btrim(regexp_replace(coalesce(color, ''), '\s+', ' ', 'g')), 30);
begin
  perform private.enforce_public_rate_limit('pase_muestra', 30, interval '1 hour');
  if not exists (select 1 from public.organizations o where o.id = v_org and o.slug = 'tannery-city-fc') then raise exception 'Club unavailable'; end if;
  if v_norm is null or length(v_norm) not between 5 and 12 or length(v_plate) > 15 then raise exception 'Plate not valid'; end if;
  if coalesce(kind, '') not in ('coche', 'moto') or length(v_color) < 3 then raise exception 'Vehicle not valid'; end if;
  select * into p from app.prospects x
   where x.id = v2_public_pase_muestra.prospect_id and x.organization_id = v_org and x.source = 'public_form'
     and x.archived_at is null and x.created_at >= now() - interval '1 hour' and coalesce(x.purpose, '') !~* 'visor|informaci';
  if p.id is null then raise exception 'Prospect not available'; end if;
  v_tel := nullif(right(regexp_replace(coalesce(p.phone, ''), '\D', '', 'g'), 10), '');
  -- Dos registros al mismo tiempo con la misma placa: uno espera al otro.
  perform pg_advisory_xact_lock(hashtextextended('pase_muestra:' || v_org::text, 0));

  select * into t from app.parking_trial_passes x where x.prospect_id = p.id;
  if t.id is null then
    -- Un pase archivado que nunca se usó no cuenta.
    select x.* into t from app.parking_trial_passes x join app.prospects y on y.id = x.prospect_id
     where x.organization_id = v_org and (x.plate_norm = v_norm or x.phone_norm = v_tel)
       and (y.archived_at is null or exists (select 1 from app.parking_trial_entries e where e.pass_id = x.id))
     order by (x.plate_norm = v_norm and x.phone_norm is not distinct from v_tel) desc, x.created_at desc limit 1;
    if t.id is null then
      insert into app.parking_trial_passes(organization_id, prospect_id, vehicle_plate, plate_norm, phone_norm, vehicle_kind, vehicle_color)
      values (v_org, p.id, v_plate, v_norm, v_tel, kind, v_color) returning * into t;
      perform private.notify_trial_pass(t.id);
    elsif t.plate_norm = v_norm and t.phone_norm is not distinct from v_tel and t.created_at > now() - interval '1 day' then
      -- Hermanos el mismo día, mismo coche: un solo pase, con los días del que viene más.
      if private.trial_days_allowed(v_org, p.category_interest, p.birth_date) >
         (select private.trial_days_allowed(v_org, y.category_interest, y.birth_date) from app.prospects y where y.id = t.prospect_id) then
        update app.parking_trial_passes x set prospect_id = p.id where x.id = t.id returning * into t;
      end if;
    else
      return jsonb_build_object('estado', 'ya_tuvo');
    end if;
  end if;
  return (private.trial_parking_state(t.id) - 'pase' - 'entro') || jsonb_build_object('token', t.verify_token);
end $$;

-- La caseta --------------------------------------------------------------------
-- Primero lo de siempre; si esa placa o ese QR no trae gafete vigente, su muestra.
create or replace function private.caseta_con_muestra(p_token text, p_texto text, p_gafete text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare r jsonb := private.caseta_consulta(p_token, p_texto, p_gafete); t app.parking_trial_passes; v jsonb;
begin
  if coalesce(r->>'estado', '') not in ('sin_gafete', 'falta_pagar', 'qr_no_valido') then return r; end if;
  select x.* into t from app.parking_trial_passes x join app.parking_gate_keys k on k.organization_id = x.organization_id
   where k.token = p_token
     and case when nullif(btrim(coalesce(p_gafete, '')), '') is not null then x.verify_token = p_gafete
              else x.plate_norm = app.normalize_plate(left(p_texto, 20)) end
   order by x.created_at desc limit 1;
  if t.id is null then return r; end if;
  v := private.trial_parking_state(t.id);
  if v is null then return r; end if;
  -- La bitácora de la caseta dice lo que vio el guardia, no «sin gafete».
  update app.parking_gate_lookups l set result = v->>'estado', plate_norm = t.plate_norm
   where l.id = (select x.id from app.parking_gate_lookups x join app.parking_gate_keys k on k.id = x.key_id
                  where k.token = p_token order by x.id desc limit 1);
  return r || v;
end $$;

create or replace function public.v2_public_caseta(token text, placa text default null)
returns jsonb language sql security definer set search_path to 'pg_catalog', 'private'
as $$ select private.caseta_con_muestra(token, placa, null) $$;
create or replace function public.v2_public_caseta_qr(token text, gafete text)
returns jsonb language sql security definer set search_path to 'pg_catalog', 'private'
as $$ select private.caseta_con_muestra(token, null, gafete) $$;

-- «Dejar entrar»: lo único que gasta un día.
create or replace function public.v2_public_caseta_entrada(token text, pase uuid)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare k app.parking_gate_keys; v jsonb; v_hoy date := (now() at time zone 'America/Mexico_City')::date; v_nueva uuid;
begin
  select * into k from app.parking_gate_keys x
   where x.token = v2_public_caseta_entrada.token and x.revoked_at is null and x.expires_on >= v_hoy;
  if k.id is null then return jsonb_build_object('estado', 'link_no_valido'); end if;
  perform 1 from app.parking_trial_passes x where x.id = v2_public_caseta_entrada.pase and x.organization_id = k.organization_id for update;
  if not found then return jsonb_build_object('estado', 'sin_gafete'); end if;
  v := private.trial_parking_state(v2_public_caseta_entrada.pase);
  if v is null then return jsonb_build_object('estado', 'sin_gafete'); end if;
  if v->>'estado' <> 'muestra_entra' then return v; end if;
  insert into app.parking_trial_entries(organization_id, pass_id, key_id, entry_on)
  values (k.organization_id, v2_public_caseta_entrada.pase, k.id, v_hoy) on conflict do nothing returning id into v_nueva;
  v := private.trial_parking_state(v2_public_caseta_entrada.pase);
  return case when v_nueva is null then v else v || jsonb_build_object('estado', 'muestra_adentro') end;
end $$;

-- La página que abre el QR -----------------------------------------------------
create or replace function public.v2_public_gafete(token text)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare r jsonb := private.query_gafete_publico(token); t app.parking_trial_passes; v jsonb;
begin
  if r->>'estado' <> 'no_valido' then return r; end if;
  select * into t from app.parking_trial_passes x where x.verify_token = v2_public_gafete.token;
  if t.id is null then return r; end if;
  v := private.trial_parking_state(t.id);
  if v is null then return r; end if;
  return (v - 'pase') || jsonb_build_object('club', (select o.name from public.organizations o where o.id = t.organization_id),
    'marca', private.normalized_branding(t.organization_id));
end $$;

-- Estacionamiento: quién viene, cuál es su primer día y cada entrada con su hora
create or replace function public.v2_parking_trials(organization_id uuid)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
  if not private.has_any_module_access(v2_parking_trials.organization_id, array['estacionamiento', 'billing', 'accounting'], false)
    then raise exception 'Not authorized'; end if;
  return coalesce((select jsonb_agg((s.v - 'entro') || jsonb_build_object(
        'nombre', btrim(concat_ws(' ', p.first_name, p.last_name)),
        'categoria', (select c.name from app.categories c where c.id = private.trial_category(p.organization_id, p.category_interest, p.birth_date)),
        'registro', t.created_at,
        'confirmado', p.status = 'trial_scheduled',
        'entradas', coalesce((select jsonb_agg(jsonb_build_object('dia', e.entry_on, 'at', e.entered_at, 'quien', k.nombre) order by e.entry_on)
            from app.parking_trial_entries e left join app.parking_gate_keys k on k.id = e.key_id where e.pass_id = t.id), '[]'::jsonb))
      order by s.v->'dias'->0->>'dia' nulls last, t.created_at)
    from app.parking_trial_passes t join app.prospects p on p.id = t.prospect_id
    cross join lateral (select private.trial_parking_state(t.id) v) s
    where t.organization_id = v2_parking_trials.organization_id and s.v is not null and t.created_at > now() - interval '90 days'), '[]'::jsonb);
end $$;

-- Fichajes ve la placa y cuántos días lleva ------------------------------------
create or replace function public.v2_prospect_fichas(organization_id uuid)
returns jsonb language plpgsql stable security definer set search_path to '' as $function$
begin
  if not private.has_module_access(v2_prospect_fichas.organization_id, 'prospects', false) then raise exception 'Not authorized'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', p.id,
             'firstClassOn', p.metadata->'ficha'->>'firstClassOn', 'whatsappAt', p.metadata->'ficha'->>'whatsappAt',
             'pase', (select jsonb_build_object('placas', t.vehicle_plate, 'vehiculo', initcap(t.vehicle_kind) || ' · ' || t.vehicle_color,
                 'usados', (select count(*) from app.parking_trial_entries e where e.pass_id = t.id),
                 'total', private.trial_days_allowed(p.organization_id, p.category_interest, p.birth_date))
               from app.parking_trial_passes t where t.prospect_id = p.id)))
    from app.prospects p
    where p.organization_id = v2_prospect_fichas.organization_id and p.archived_at is null and p.metadata ? 'ficha'), '[]'::jsonb);
end $function$;

revoke all on function private.trial_days_allowed(uuid, text, date), private.trial_training_days(uuid, uuid, date, integer),
  private.trial_parking_state(uuid, timestamptz), private.caseta_con_muestra(text, text, text),
  private.notify_trial_pass(uuid), public.v2_parking_trials(uuid),
  public.v2_public_pase_muestra(text, uuid, text, text, text), public.v2_public_caseta_entrada(text, uuid) from public, anon, authenticated;
grant execute on function public.v2_parking_trials(uuid) to authenticated, service_role;
grant execute on function public.v2_public_pase_muestra(text, uuid, text, text, text), public.v2_public_caseta_entrada(text, uuid)
  to anon, authenticated, service_role;

-- El reglamento dice lo mismo que el sistema -----------------------------------
do $$
declare v_org uuid; v_muestra text;
begin
  select id into v_org from public.organizations where slug = 'tannery-city-fc';
  if v_org is null then return; end if;
  v_muestra := 'Solo puede usarse una vez por jugador. Tanners: 4 entrenamientos. Baby Tanners: 3 entrenamientos. Incluye estacionamiento gratis esos días para un coche o moto, con la placa que la familia registró. Durante la semana muestra se usa la indumentaria indicada por el club si aún no existe uniforme oficial.';
  update app.policies set short_answer = v_muestra, official_content = v_muestra where organization_id = v_org and policy_code = 'TC-016';
  update app.policies set
      short_answer = replace(short_answer, 'Costo de inscripción Tannery City: $800 MXN.', 'Costo de inscripción Tannery City: $800 MXN. Incluye un Pase Tanner de estacionamiento y el seguro, ambos anuales.'),
      official_content = replace(official_content, 'Costo de inscripción Tannery City: $800 MXN.', 'Costo de inscripción Tannery City: $800 MXN. Incluye un Pase Tanner de estacionamiento y el seguro, ambos anuales.')
   where organization_id = v_org and policy_code = 'TC-001' and official_content not like '%Incluye un Pase Tanner%';
  update app.policies set
      short_answer = 'Un Pase Tanner va incluido en la inscripción. Un coche extra cuesta $500 MXN al año. Evita el cobro ordinario de estacionamiento durante su vigencia, conforme a las condiciones.',
      official_content = replace(official_content, 'El Gafete de estacionamiento anual cuesta $500 MXN (mismo precio para auto y moto)', 'Al pagar la inscripción ya va incluido un Pase Tanner (Gafete de estacionamiento anual) para un coche. Un coche extra cuesta $500 MXN al año (mismo precio para auto y moto)')
   where organization_id = v_org and policy_code = 'TC-105';
  update app.faqs set answer = 'Sí, el Pase Tanner (Gafete de estacionamiento anual). Uno va incluido en tu inscripción; un coche extra cuesta $500 MXN al año.'
   where organization_id = v_org and question = '¿Hay una forma de no pagar cada vez que entro?';
  update app.faqs set answer = 'El primero va incluido en tu inscripción. Un coche extra cuesta $500 MXN al año, mismo precio para auto y moto.'
   where organization_id = v_org and question = '¿Cuánto cuesta el Gafete de estacionamiento?';
end $$;
notify pgrst, 'reload schema';
