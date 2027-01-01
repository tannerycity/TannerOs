-- h221 · Cada club se registra solo y mejora su plan pagando (31/12/2026).
--
-- Presidencia: "que se inscribieran y que pagaran y ya nomás yo me metiera y
-- dijera, mira, una solicitud, sí, aceptar". Fases 1 y 2:
--
-- 1) Registro: un usuario con correo confirmado crea su club. Nace en
--    Semilla (gratis, 20 jugadores) y él queda como dueño. Sin aprobación:
--    Semilla no cuesta y tiene tope. Candados:
--      · interruptor platform_settings 'selfSignup' (en Tannery va apagado,
--        ver h221b);
--      · un club por cuenta, 20 por hora en toda la plataforma;
--      · identificador válido, libre y que no choque con una ruta de la app.
--    provision_club se parte en dos: provision_club_base (sin candado de
--    administrador, nunca expuesta) y provision_club (con candado, la misma
--    firma de siempre). El alta del panel no cambia.
-- 2) Mejorar plan: el club arma su plan, extras y sedes; el precio lo calcula
--    el servidor con los precios fijos de h216. Recibe una referencia única
--    para pagar, toca "Ya pagué" (con foto del comprobante, opcional) y queda
--    en revisión. Sólo un administrador de la plataforma lo confirma: ahí
--    cambia el plan, se prenden los extras y se guardan las sedes. El club
--    nunca se sube de plan solo.
-- 3) La bandeja del panel: clubes nuevos y pagos por confirmar.
-- repetible

insert into public.platform_settings(key, value, updated_at)
values ('selfSignup', '{"enabled": true, "maxPerHour": 20}'::jsonb, now())
on conflict (key) do nothing;

-- ===== 1. Registro =====

-- Las rutas de la app que no pueden ser el link de un club (vercel.json manda
-- miclubfc.mx/<club> al registro, salvo estas). La barrera
-- scripts/barreras/rutas-reservadas.mjs vigila que coincidan.
create or replace function private.slug_reservado(p_slug text)
returns boolean language sql immutable set search_path = '' as $$
  select lower(coalesce(p_slug, '')) = any (array[
    'academias','admin','agenda','api','app','asistencia','aviso-de-privacidad','ayuda','becas','brand','calendario','cambios',
    'candidatos','captura','caseta','catalogo','centro-tanner','club','clubes','contabilidad','convocatoria','costos','crear',
    'credencial','cumpleanos','demo','deportivo','dinero','direccion','dist','docs','encuesta','encuestas','entrar',
    'estacionamiento','familias','ficha','finanzas','fonts','formacion','gafete','gateway','ideas','index','inscripcion',
    'invitaciones','jugadores','live','login','marcador','marketing','mensajes','metricas','mi-academia','mi-club-fc','miclubfc',
    'modulos','nuevo','operacion','pagar','panel','paquetes','partidos','patrocinadores','pedido','pedidos','planes','porteros',
    'precio','precios','preventas','produccion','programas','prospectos','qa','registro','salir','scouting','scripts','soporte',
    'staff','supabase','taquilla','tarjeta','tienda','trabaja','unete','usuarios','utileria',
    'v2','vendor','ver','visoria','visorias','voz','www']) or lower(coalesce(p_slug, '')) like 'tanner%'
$$;

-- ¿Está libre ese link? Lo pregunta la pantalla de registro mientras escribe.
create or replace function private.club_slug_available(p_slug text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_slug text := lower(btrim(coalesce(p_slug, '')));
begin
  if v_slug !~ '^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$' then
    return jsonb_build_object('available', false, 'reason', 'Usa de 3 a 50 letras minúsculas, números o guiones');
  end if;
  if private.slug_reservado(v_slug) or v_slug like 'demo-%' then
    return jsonb_build_object('available', false, 'reason', 'Ese nombre está reservado');
  end if;
  if exists (select 1 from public.organizations where lower(slug) = v_slug) then
    return jsonb_build_object('available', false, 'reason', 'Ya hay un club con ese link');
  end if;
  return jsonb_build_object('available', true);
end $$;

-- El alta de siempre, sin el candado de administrador. Nunca se expone: la
-- llaman provision_club (administrador) y self_create_club (registro).
create or replace function private.provision_club_base(p jsonb)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'pg_catalog', 'public', 'app', 'private', 'extensions'
as $function$
declare
  v_org uuid; v_plan uuid; v_plan_code text := coalesce(nullif(p->>'planCode', ''), 'cantera');
  v_slug text := lower(trim(coalesce(p->>'slug', '')));
  v_name text := trim(coalesce(p->>'name', ''));
  v_email text := lower(trim(coalesce(p->'owner'->>'email', '')));
  v_charge int := coalesce(nullif(p->>'chargeDay', '')::int, 1);
  v_due int := coalesce(nullif(p->>'dueDay', '')::int, 5);
  v_late numeric := coalesce(nullif(p->>'lateFee', '')::numeric, 0);
  v_plantilla uuid; v_inv uuid; v_n int := 0; r record; v_colors jsonb;
  v_hex text := '^#[0-9A-Fa-f]{6}$';
begin
  if length(v_name) < 2 then raise exception 'El club necesita un nombre'; end if;
  if v_slug !~ '^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$' then
    raise exception 'El identificador lleva entre 3 y 50 caracteres: minúsculas, números y guiones';
  end if;
  if exists (select 1 from public.organizations where lower(slug) = v_slug) then
    raise exception 'Ya hay un club con el identificador %', v_slug;
  end if;
  if v_charge not between 1 and 28 or v_due not between 1 and 28 then raise exception 'El día de cobro y el de vencimiento van entre 1 y 28'; end if;
  if v_late < 0 then raise exception 'El recargo no puede ser negativo'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Escribe el correo del dueño del club'; end if;
  select id into v_plan from public.plans where code = v_plan_code and active;
  if v_plan is null then raise exception 'No existe el plan %', v_plan_code; end if;

  v_colors := jsonb_build_object(
    'primary',    case when p->'colors'->>'primary'   ~ v_hex then p->'colors'->>'primary'   else '#012A3A' end,
    'secondary',  case when p->'colors'->>'secondary' ~ v_hex then p->'colors'->>'secondary' else '#087D8E' end,
    'accent',     case when p->'colors'->>'accent'    ~ v_hex then p->'colors'->>'accent'    else '#C6AC5C' end,
    'background', '#F5F3EB');

  insert into public.organizations (slug, name, legal_name, status, public_key, timezone, locale, currency, branding, settings)
  values (v_slug, v_name, nullif(trim(coalesce(p->>'legalName', '')), ''), 'active', encode(gen_random_bytes(16), 'hex'),
          'America/Mexico_City', 'es-MX', 'MXN',
          jsonb_build_object('brand', v_name, 'colors', v_colors, 'assets', '{}'::jsonb),
          jsonb_build_object('city', nullif(trim(coalesce(p->>'city', '')), ''), 'founder', coalesce((p->>'founder')::boolean, false),
                             'whatsappNumber', nullif(regexp_replace(coalesce(p->'owner'->>'phone', ''), '\D', '', 'g'), ''),
                             'provisionedAt', now(), 'provisionedBy', (select auth.uid())))
  returning id into v_org;

  insert into app.consent_documents (organization_id, code, title, body, version, required, active, effective_date)
  select v_org, t.code, t.title, t.body, 1, t.required, true, current_date
  from private.plantillas_de_documentos(v_name, p->>'city', p->'owner'->>'phone') t
  on conflict (organization_id, code) do nothing;

  insert into public.subscriptions (organization_id, plan_id, status, starts_at, metadata)
  values (v_org, v_plan, 'active', now(), jsonb_build_object('founder', coalesce((p->>'founder')::boolean, false)));

  insert into app.billing_policies (organization_id, charge_day, due_day, late_fee_amount, currency)
  values (v_org, v_charge, v_due, v_late, 'MXN');

  select id into v_plantilla from public.organizations where id <> v_org order by created_at limit 1;
  insert into public.role_module_permissions (organization_id, role, module_code, can_read, can_write)
  select v_org, rmp.role, rmp.module_code, rmp.can_read, rmp.can_write
  from private.role_module_template rmp join public.modules md on md.code = rmp.module_code;

  for r in select c from jsonb_array_elements(coalesce(p->'categories', '[]'::jsonb)) c loop
    if length(trim(coalesce(r.c->>'name', ''))) > 0 then
      v_n := v_n + 1;
      insert into app.categories (organization_id, code, name, sort_order, status, monthly_fee, monthly_fee_set_at)
      values (v_org, regexp_replace(lower(trim(r.c->>'name')), '[^a-z0-9]+', '_', 'g'), trim(r.c->>'name'), v_n * 10, 'active',
              nullif(r.c->>'monthlyFee', '')::numeric, case when nullif(r.c->>'monthlyFee', '') is not null then now() end)
      on conflict (organization_id, name) do nothing;
    end if;
  end loop;

  insert into app.organization_invitations (organization_id, email, role_code, invited_by, token_hash, status, expires_at)
  values (v_org, v_email, 'owner', (select auth.uid()), encode(digest(gen_random_uuid()::text, 'sha256'), 'hex'), 'pending', now() + interval '30 days')
  returning id into v_inv;

  insert into app.domain_events (organization_id, event_type, aggregate_type, aggregate_id, payload, actor_user_id)
  values (v_org, 'OrganizationProvisioned', 'organization', v_org,
          jsonb_build_object('slug', v_slug, 'plan', v_plan_code, 'categories', v_n, 'ownerEmail', v_email,
                             'founder', coalesce((p->>'founder')::boolean, false)),
          (select auth.uid()));

  return jsonb_build_object('organizationId', v_org, 'slug', v_slug, 'name', v_name, 'plan', v_plan_code,
    'categories', v_n, 'ownerEmail', v_email, 'ownerName', nullif(trim(coalesce(p->'owner'->>'name', '')), ''),
    'ownerPhone', nullif(regexp_replace(coalesce(p->'owner'->>'phone', ''), '\D', '', 'g'), ''));
end $function$;

create or replace function private.provision_club(p jsonb)
returns jsonb language plpgsql security definer
set search_path to 'pg_catalog', 'public', 'app', 'private', 'extensions'
as $$
begin
  if not private.is_platform_admin() then raise exception 'Not authorized'; end if;
  return private.provision_club_base(p);
end $$;

-- El registro: quien ya confirmó su correo crea su club en Semilla y queda
-- como dueño en ese momento.
create or replace function private.self_create_club(p jsonb)
returns jsonb language plpgsql security definer
set search_path to 'pg_catalog', 'public', 'app', 'private', 'extensions'
as $$
declare
  v_uid uuid := auth.uid(); v_email text; v_conf timestamptz; v_cfg jsonb; v_libre jsonb; v_res jsonb; v_org uuid;
  v_slug text := lower(btrim(coalesce(p->>'slug', ''))); v_name text := btrim(coalesce(p->>'name', ''));
  v_cats jsonb := '[]'::jsonb; r record; v_fee numeric;
begin
  if v_uid is null then raise exception 'Inicia sesión para crear tu club'; end if;
  v_cfg := coalesce((select value from public.platform_settings where key = 'selfSignup'), '{}'::jsonb);
  if not coalesce((v_cfg->>'enabled')::boolean, false) then raise exception 'El registro de clubes no está abierto aquí'; end if;
  select u.email, u.email_confirmed_at into v_email, v_conf from auth.users u where u.id = v_uid;
  if v_email is null or v_conf is null then raise exception 'Confirma tu correo antes de crear tu club'; end if;
  if exists (select 1 from public.organizations where settings->>'selfSignupBy' = v_uid::text) then
    raise exception 'Ya creaste un club con esta cuenta. Para otra sede, escríbenos.';
  end if;
  if (select count(*) from public.organizations where coalesce((settings->>'selfSignup')::boolean, false)
        and created_at > now() - interval '1 hour') >= coalesce(nullif(v_cfg->>'maxPerHour', '')::int, 20) then
    raise exception 'Estamos recibiendo muchos registros. Intenta en unos minutos.';
  end if;
  if length(v_name) not between 2 and 80 then raise exception 'El nombre del club lleva de 2 a 80 letras'; end if;
  v_libre := private.club_slug_available(v_slug);
  if not (v_libre->>'available')::boolean then raise exception '%', v_libre->>'reason'; end if;
  for r in select c, ord from jsonb_array_elements(coalesce(p->'categories', '[]'::jsonb)) with ordinality x(c, ord) where ord <= 12 loop
    v_fee := case when coalesce(r.c->>'monthlyFee', '') ~ '^\d{1,6}(\.\d{1,2})?$' then (r.c->>'monthlyFee')::numeric end;
    if length(btrim(coalesce(r.c->>'name', ''))) between 1 and 40 then
      v_cats := v_cats || jsonb_build_object('name', btrim(r.c->>'name'), 'monthlyFee', v_fee);
    end if;
  end loop;
  v_res := private.provision_club_base(jsonb_build_object(
    'name', v_name, 'slug', v_slug, 'city', left(btrim(coalesce(p->>'city', '')), 80), 'planCode', 'semilla', 'founder', false,
    'colors', coalesce(p->'colors', '{}'::jsonb), 'categories', v_cats, 'chargeDay', 1, 'dueDay', 5, 'lateFee', 0,
    'owner', jsonb_build_object('email', v_email, 'name', left(btrim(coalesce(p->'owner'->>'name', '')), 80),
                                'phone', left(regexp_replace(coalesce(p->'owner'->>'phone', ''), '\D', '', 'g'), 15))));
  v_org := (v_res->>'organizationId')::uuid;
  update public.organizations
     set settings = settings || jsonb_build_object('selfSignup', true, 'selfSignupBy', v_uid::text, 'selfSignupAt', now(),
                                                   'ownerName', nullif(left(btrim(coalesce(p->'owner'->>'name', '')), 80), ''))
   where id = v_org;
  -- Ya confirmó su correo: la invitación de dueño se acepta en este momento.
  perform private.accept_pending_invites(v_uid, v_email);
  insert into app.domain_events (organization_id, event_type, aggregate_type, aggregate_id, payload, actor_user_id)
  values (v_org, 'ClubSelfSignup', 'organization', v_org, jsonb_build_object('slug', v_slug), v_uid);
  return v_res;
end $$;

-- ===== 2. Mejorar plan =====

create table if not exists public.club_plan_requests (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  plan_code text not null,
  extras text[] not null default '{}',
  extra_branches int not null default 0 check (extra_branches between 0 and 50),
  total_mxn numeric not null check (total_mxn >= 0),
  reference text not null unique,
  status text not null default 'pending' check (status in ('pending', 'paid', 'confirmed', 'rejected', 'cancelled')),
  proof_path text,
  payment_note text,
  requested_by uuid,
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  decided_by uuid,
  decided_at timestamptz,
  decision_note text
);
create index if not exists club_plan_requests_org_idx on public.club_plan_requests (organization_id, created_at desc);
create index if not exists club_plan_requests_abiertas_idx on public.club_plan_requests (status) where status in ('pending', 'paid');
alter table public.club_plan_requests enable row level security;
-- Sin políticas: sólo se lee y se escribe por las funciones de abajo.
revoke all on table public.club_plan_requests from anon, authenticated;

-- Cuánto cuesta un plan con extras y sedes, con los precios fijos de h216.
-- Un extra que el plan ya trae, o que viene incluido con otro, no suma.
create or replace function private.plan_quote(p_plan text, p_extras text[], p_branches int)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare pl public.plans; v_precios jsonb := private.extra_prices(); v_bundles jsonb := private.extra_bundles();
        v_ext jsonb := '[]'::jsonb; v_sum numeric := 0; v_code text; v_sede numeric; v_b int := coalesce(p_branches, 0);
begin
  select * into pl from public.plans where code = p_plan and active and coalesce((metadata->>'forSale')::boolean, false);
  if pl.id is null then raise exception 'Ese plan no está a la venta'; end if;
  if coalesce((pl.metadata->>'cotizar')::boolean, false) or nullif(pl.metadata->>'priceMxn', '') is null then
    raise exception 'Ese plan se cotiza por WhatsApp';
  end if;
  if v_b not between 0 and 50 then raise exception 'Sedes extra: de 0 a 50'; end if;
  for v_code in select distinct unnest(coalesce(p_extras, '{}')) loop
    if v_code = 'sede' or not (v_precios ? v_code) then raise exception 'El extra % no existe', v_code; end if;
    continue when v_bundles ? v_code;
    continue when exists (select 1 from public.plan_modules pm where pm.plan_id = pl.id and pm.module_code = v_code and pm.enabled);
    v_ext := v_ext || jsonb_build_object('code', v_code, 'name', coalesce((select m.name from public.modules m where m.code = v_code), v_code),
                                         'priceMxn', (v_precios->>v_code)::numeric);
    v_sum := v_sum + (v_precios->>v_code)::numeric;
  end loop;
  v_sede := coalesce(nullif(v_precios->>'sede', '')::numeric, 0);
  return jsonb_build_object('planCode', pl.code, 'planName', pl.name, 'planMxn', (pl.metadata->>'priceMxn')::numeric,
    'maxPlayers', nullif(pl.metadata->>'maxPlayers', '')::int, 'extras', v_ext, 'extrasMxn', v_sum,
    'extraBranches', v_b, 'branchesMxn', v_b * v_sede,
    'totalMxn', (pl.metadata->>'priceMxn')::numeric + v_sum + v_b * v_sede);
end $$;

create or replace function private.plan_request_json(r public.club_plan_requests)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', r.id, 'planCode', r.plan_code,
    'planName', (select name from public.plans where code = r.plan_code), 'extras', to_jsonb(r.extras),
    'extraBranches', r.extra_branches, 'totalMxn', r.total_mxn, 'reference', r.reference, 'status', r.status,
    'hasProof', r.proof_path is not null, 'paymentNote', r.payment_note, 'createdAt', r.created_at, 'paidAt', r.paid_at,
    'decidedAt', r.decided_at, 'decisionNote', r.decision_note)
$$;

-- Lo que ve el club en "Mejorar plan": su plan, lo que puede contratar y su
-- solicitud abierta.
create or replace function private.my_plan_options(p_org uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_cfg jsonb := coalesce((select value from public.platform_settings where key = 'billing'), '{}'::jsonb);
        v_precios jsonb := private.extra_prices(); v_bundles jsonb := private.extra_bundles(); v_req public.club_plan_requests;
begin
  if not private.has_module_access(p_org, 'admin', false) then raise exception 'Not authorized'; end if;
  select * into v_req from public.club_plan_requests where organization_id = p_org and status in ('pending', 'paid', 'rejected')
   order by created_at desc limit 1;
  return jsonb_build_object(
    'current', private.club_monthly_price(p_org),
    'activePlayers', (select count(*) from app.players x where x.organization_id = p_org and x.status = 'active' and x.archived_at is null),
    'plans', coalesce((select jsonb_agg(jsonb_build_object('code', pl.code, 'name', pl.name,
        'priceMxn', nullif(pl.metadata->>'priceMxn', '')::numeric, 'maxPlayers', nullif(pl.metadata->>'maxPlayers', '')::int,
        'cotizar', coalesce((pl.metadata->>'cotizar')::boolean, false),
        'modules', coalesce((select jsonb_agg(pm.module_code order by pm.module_code) from public.plan_modules pm where pm.plan_id = pl.id and pm.enabled), '[]'::jsonb))
        order by coalesce(nullif(pl.metadata->>'order', '')::int, 99))
      from public.plans pl where pl.active and coalesce((pl.metadata->>'forSale')::boolean, false)), '[]'::jsonb),
    'extras', coalesce((select jsonb_agg(jsonb_build_object('code', k, 'name', coalesce(m.name, k), 'priceMxn', v::numeric) order by v::numeric desc, k)
      from jsonb_each_text(v_precios) e(k, v) left join public.modules m on m.code = k
      where k <> 'sede' and not (v_bundles ? k) and v::numeric > 0), '[]'::jsonb),
    'sedeMxn', coalesce(nullif(v_precios->>'sede', '')::numeric, 0),
    'request', case when v_req.id is null then null else private.plan_request_json(v_req) end,
    'payTo', jsonb_build_object('bank', v_cfg->>'bank', 'clabe', v_cfg->>'clabe', 'holder', v_cfg->>'holder',
      'cashCode', v_cfg->>'cashCode', 'payUrl', v_cfg->>'payUrl'));
end $$;

create or replace function private.request_plan_change(p_org uuid, p_plan text, p_extras text[], p_branches int)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_q jsonb; v_slug text; v_ref text; v_req public.club_plan_requests; v_i int := 0;
begin
  if not private.has_module_access(p_org, 'admin', true) then raise exception 'Not authorized'; end if;
  if exists (select 1 from public.club_plan_requests where organization_id = p_org and status = 'paid') then
    raise exception 'Ya tienes un pago en revisión. Te avisamos en cuanto lo confirmemos.';
  end if;
  v_q := private.plan_quote(p_plan, p_extras, p_branches);
  update public.club_plan_requests set status = 'cancelled', decided_at = now()
   where organization_id = p_org and status = 'pending';
  select upper(left(regexp_replace(slug, '[^a-z0-9]', '', 'g'), 10)) into v_slug from public.organizations where id = p_org;
  loop
    v_ref := 'MCFC-' || coalesce(nullif(v_slug, ''), 'CLUB') || '-' || lpad((floor(random() * 10000))::int::text, 4, '0');
    exit when not exists (select 1 from public.club_plan_requests where reference = v_ref);
    v_i := v_i + 1; if v_i > 20 then raise exception 'No pude crear la referencia, intenta de nuevo'; end if;
  end loop;
  insert into public.club_plan_requests (organization_id, plan_code, extras, extra_branches, total_mxn, reference, requested_by)
  values (p_org, v_q->>'planCode',
          coalesce((select array_agg(x->>'code') from jsonb_array_elements(v_q->'extras') x), '{}'),
          (v_q->>'extraBranches')::int, (v_q->>'totalMxn')::numeric, v_ref, auth.uid())
  returning * into v_req;
  return private.plan_request_json(v_req);
end $$;

create or replace function private.mark_plan_request_paid(p_org uuid, p_request uuid, p_proof_path text, p_note text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_req public.club_plan_requests;
begin
  if not private.has_module_access(p_org, 'admin', true) then raise exception 'Not authorized'; end if;
  if p_proof_path is not null and p_proof_path !~ ('^organizations/' || p_org::text || '/admin/comprobantes-plan/[A-Za-z0-9._-]{1,120}$') then
    raise exception 'Ese comprobante no es de tu club';
  end if;
  update public.club_plan_requests
     set status = 'paid', paid_at = now(), proof_path = coalesce(p_proof_path, proof_path),
         payment_note = nullif(left(btrim(coalesce(p_note, '')), 200), '')
   where id = p_request and organization_id = p_org and status = 'pending'
  returning * into v_req;
  if v_req.id is null then raise exception 'Esa solicitud ya no está abierta'; end if;
  return private.plan_request_json(v_req);
end $$;

create or replace function private.cancel_plan_request(p_org uuid, p_request uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_req public.club_plan_requests;
begin
  if not private.has_module_access(p_org, 'admin', true) then raise exception 'Not authorized'; end if;
  update public.club_plan_requests set status = 'cancelled', decided_at = now()
   where id = p_request and organization_id = p_org and status in ('pending', 'rejected')
  returning * into v_req;
  if v_req.id is null then raise exception 'Esa solicitud ya no se puede cancelar'; end if;
  return private.plan_request_json(v_req);
end $$;

-- El comprobante lo ve el club (por su permiso de Administración) y quien
-- administra la plataforma (esta función, porque is_platform_admin no se
-- expone a authenticated).
create or replace function private.puede_ver_comprobante_plan(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select split_part(p_name, '/', 3) = 'admin' and split_part(p_name, '/', 4) = 'comprobantes-plan' and private.is_platform_admin()
$$;
revoke all on function private.puede_ver_comprobante_plan(text) from public, anon;
grant execute on function private.puede_ver_comprobante_plan(text) to authenticated;
drop policy if exists tanneros_plan_proof_platform_read on storage.objects;
create policy tanneros_plan_proof_platform_read on storage.objects for select to authenticated
  using (bucket_id = 'tanneros-private' and private.puede_ver_comprobante_plan(name));

-- ===== 3. La bandeja del panel =====

create or replace function private.platform_inbox()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_platform_admin() then raise exception 'Not authorized'; end if;
  return jsonb_build_object(
    'newClubs', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'slug', o.slug, 'name', o.name,
        'city', o.settings->>'city', 'createdAt', o.created_at, 'ownerName', o.settings->>'ownerName',
        'ownerEmail', (select u.email from auth.users u where u.id::text = o.settings->>'selfSignupBy'),
        'whatsapp', o.settings->>'whatsappNumber', 'plan', pl.name, 'planCode', pl.code,
        'players', (select count(*) from app.players x where x.organization_id = o.id and x.status = 'active' and x.archived_at is null))
        order by o.created_at desc)
      from public.organizations o
      left join lateral (select s.plan_id from public.subscriptions s where s.organization_id = o.id order by s.created_at desc limit 1) s on true
      left join public.plans pl on pl.id = s.plan_id
      where coalesce((o.settings->>'selfSignup')::boolean, false) and o.created_at > now() - interval '30 days'), '[]'::jsonb),
    'payments', coalesce((select jsonb_agg(private.plan_request_json(r) || jsonb_build_object('organizationId', o.id,
        'club', o.name, 'slug', o.slug, 'proofPath', r.proof_path, 'whatsapp', o.settings->>'whatsappNumber',
        'currentPlan', (select pl.name from public.subscriptions s join public.plans pl on pl.id = s.plan_id
                        where s.organization_id = o.id order by s.created_at desc limit 1))
        order by (r.status = 'paid') desc, coalesce(r.paid_at, r.created_at) desc)
      from public.club_plan_requests r join public.organizations o on o.id = r.organization_id
      where r.status in ('pending', 'paid')), '[]'::jsonb));
end $$;

-- Confirmar: cambia el plan, prende los extras y guarda las sedes (respetando
-- el descuento que ya tuviera). Rechazar: queda con su motivo y el club lo ve.
create or replace function private.platform_decide_plan_request(p_request uuid, p_approve boolean, p_note text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_req public.club_plan_requests; v_deal jsonb; v_code text;
begin
  if not private.is_platform_admin() then raise exception 'Not authorized'; end if;
  select * into v_req from public.club_plan_requests where id = p_request and status in ('pending', 'paid') for update;
  if v_req.id is null then raise exception 'Esa solicitud ya no está abierta'; end if;
  if p_approve then
    perform private.platform_set_club_plan(v_req.organization_id, v_req.plan_code);
    foreach v_code in array v_req.extras loop
      perform private.platform_set_club_module(v_req.organization_id, v_code, true, null);
    end loop;
    select coalesce(settings->'deal', '{}'::jsonb) into v_deal from public.organizations where id = v_req.organization_id;
    perform private.platform_set_club_deal(v_req.organization_id, greatest(v_req.extra_branches, coalesce(nullif(v_deal->>'extraBranches', '')::int, 0)),
      nullif(v_deal->>'discountMxn', '')::numeric, v_deal->>'reason',
      nullif((select settings->>'billedWith' from public.organizations where id = v_req.organization_id), '')::uuid);
  end if;
  update public.club_plan_requests
     set status = case when p_approve then 'confirmed' else 'rejected' end, decided_by = auth.uid(), decided_at = now(),
         decision_note = nullif(left(btrim(coalesce(p_note, '')), 200), '')
   where id = v_req.id returning * into v_req;
  insert into app.domain_events (organization_id, event_type, aggregate_type, aggregate_id, payload, actor_user_id)
  values (v_req.organization_id, case when p_approve then 'PlanRequestConfirmed' else 'PlanRequestRejected' end, 'club_plan_request', v_req.id,
          jsonb_build_object('plan', v_req.plan_code, 'totalMxn', v_req.total_mxn, 'reference', v_req.reference), auth.uid());
  return private.plan_request_json(v_req);
end $$;

-- ===== Permisos =====
revoke all on function private.slug_reservado(text) from public, anon, authenticated;
revoke all on function private.club_slug_available(text) from public, anon, authenticated;
revoke all on function private.provision_club_base(jsonb) from public, anon, authenticated;
revoke all on function private.provision_club(jsonb) from public, anon, authenticated;
revoke all on function private.self_create_club(jsonb) from public, anon, authenticated;
revoke all on function private.plan_quote(text, text[], int) from public, anon, authenticated;
revoke all on function private.plan_request_json(public.club_plan_requests) from public, anon, authenticated;
revoke all on function private.my_plan_options(uuid) from public, anon, authenticated;
revoke all on function private.request_plan_change(uuid, text, text[], int) from public, anon, authenticated;
revoke all on function private.mark_plan_request_paid(uuid, uuid, text, text) from public, anon, authenticated;
revoke all on function private.cancel_plan_request(uuid, uuid) from public, anon, authenticated;
revoke all on function private.platform_inbox() from public, anon, authenticated;
revoke all on function private.platform_decide_plan_request(uuid, boolean, text) from public, anon, authenticated;

create or replace function public.v2_club_slug_available(slug text) returns jsonb language sql stable security definer set search_path = ''
as $$ select private.club_slug_available(slug) $$;
create or replace function public.v2_self_create_club(club jsonb) returns jsonb language sql security definer set search_path = ''
as $$ select private.self_create_club(club) $$;
create or replace function public.v2_my_plan_options(organization_id uuid) returns jsonb language sql stable security definer set search_path = ''
as $$ select private.my_plan_options(organization_id) $$;
create or replace function public.v2_request_plan_change(organization_id uuid, plan_code text, extras text[] default '{}', extra_branches int default 0)
returns jsonb language sql security definer set search_path = ''
as $$ select private.request_plan_change(organization_id, plan_code, extras, extra_branches) $$;
create or replace function public.v2_mark_plan_request_paid(organization_id uuid, request_id uuid, proof_path text default null, note text default null)
returns jsonb language sql security definer set search_path = ''
as $$ select private.mark_plan_request_paid(organization_id, request_id, proof_path, note) $$;
create or replace function public.v2_cancel_plan_request(organization_id uuid, request_id uuid) returns jsonb language sql security definer set search_path = ''
as $$ select private.cancel_plan_request(organization_id, request_id) $$;
create or replace function public.v2_platform_inbox() returns jsonb language sql stable security definer set search_path = ''
as $$ select private.platform_inbox() $$;
create or replace function public.v2_platform_decide_plan_request(request_id uuid, approve boolean, note text default null)
returns jsonb language sql security definer set search_path = ''
as $$ select private.platform_decide_plan_request(request_id, approve, note) $$;

revoke all on function public.v2_club_slug_available(text) from public, anon;
grant execute on function public.v2_club_slug_available(text) to anon, authenticated;
revoke all on function public.v2_self_create_club(jsonb) from public, anon;
grant execute on function public.v2_self_create_club(jsonb) to authenticated;
revoke all on function public.v2_my_plan_options(uuid) from public, anon;
grant execute on function public.v2_my_plan_options(uuid) to authenticated;
revoke all on function public.v2_request_plan_change(uuid, text, text[], int) from public, anon;
grant execute on function public.v2_request_plan_change(uuid, text, text[], int) to authenticated;
revoke all on function public.v2_mark_plan_request_paid(uuid, uuid, text, text) from public, anon;
grant execute on function public.v2_mark_plan_request_paid(uuid, uuid, text, text) to authenticated;
revoke all on function public.v2_cancel_plan_request(uuid, uuid) from public, anon;
grant execute on function public.v2_cancel_plan_request(uuid, uuid) to authenticated;
revoke all on function public.v2_platform_inbox() from public, anon;
grant execute on function public.v2_platform_inbox() to authenticated;
revoke all on function public.v2_platform_decide_plan_request(uuid, boolean, text) from public, anon;
grant execute on function public.v2_platform_decide_plan_request(uuid, boolean, text) to authenticated;
