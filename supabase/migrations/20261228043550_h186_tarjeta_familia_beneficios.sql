-- h186 · Tarjeta Familia: beneficios de las marcas y su historial (28/12/2026).
--
-- Presidencia: "a esa tarjeta le vamos a ir metiendo beneficios... dónde estará
-- toda su trazabilidad". Cada tutor de un jugador activo tiene una tarjeta. Los
-- beneficios los pone el club por marca; el negocio confirma con su clave y cada
-- uso queda anotado con fecha, folio, beneficio y quién lo registró.
--
-- Privacidad: la tarjeta es del tutor. Ni la familia ni el negocio reciben aquí
-- nombre, foto o categoría de un menor. El negocio sólo ve nombre de pila y folio.

create table app.card_benefits (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  sponsor_id uuid not null references app.sponsors(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 3 and 80),
  conditions text check (char_length(conditions) <= 300),
  place text check (char_length(place) <= 160),
  starts_on date not null default private.hoy_mx(),
  ends_on date,
  monthly_limit int check (monthly_limit between 1 and 99),
  active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_on is null or ends_on >= starts_on)
);
create index on app.card_benefits (organization_id, sponsor_id);

create table app.card_partner_keys (
  sponsor_id uuid primary key references app.sponsors(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  pin text not null check (pin ~ '^[0-9]{6}$'),
  created_at timestamptz not null default now(),
  unique (organization_id, pin)
);

create table app.family_cards (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  guardian_id uuid not null unique references app.guardians(id) on delete cascade,
  folio int not null,
  token text not null unique default translate(encode(extensions.gen_random_bytes(18), 'base64'), '+/=', '-_'),
  code text not null unique default translate(encode(extensions.gen_random_bytes(15), 'base64'), '+/=', '-_'),
  sent_at timestamptz, sent_by uuid references auth.users(id) on delete set null,
  opened_at timestamptz,
  fails int not null default 0, fails_at timestamptz,
  created_at timestamptz not null default now(),
  unique (organization_id, folio)
);

create table app.card_uses (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  card_id uuid not null references app.family_cards(id) on delete cascade,
  benefit_id uuid not null references app.card_benefits(id) on delete cascade,
  sponsor_id uuid not null references app.sponsors(id) on delete cascade,
  benefit_title text not null,
  used_at timestamptz not null default now(),
  voided_at timestamptz, voided_by uuid references auth.users(id) on delete set null, void_reason text
);
create index on app.card_uses (organization_id, used_at desc);
create index on app.card_uses (card_id, benefit_id, used_at desc);
create index on app.card_uses (sponsor_id, used_at desc);

alter table app.card_benefits enable row level security;
alter table app.card_partner_keys enable row level security;
alter table app.family_cards enable row level security;
alter table app.card_uses enable row level security;
create trigger zz_club_read_only before insert or update or delete on app.card_benefits for each row execute function private.guard_club_read_only();
create trigger zz_club_read_only before insert or update or delete on app.card_uses for each row execute function private.guard_club_read_only();
revoke all on app.card_benefits, app.card_partner_keys, app.family_cards, app.card_uses from public, anon, authenticated;

create or replace function private.tarjeta_folio(p int) returns text language sql immutable set search_path to '' as $$ select 'FAM-' || lpad(p::text, greatest(4, length(p::text)), '0') $$;

-- Vigente = el tutor sigue activo y tiene al menos un jugador activo. Se calcula
-- al momento: si el jugador se da de baja, la tarjeta deja de servir sola.
create or replace function private.tarjeta_vigente(p_guardian uuid) returns boolean language sql stable security definer set search_path to '' as $$
  select exists (select 1 from app.guardians g join app.player_guardians pg on pg.guardian_id = g.id join app.players p on p.id = pg.player_id and p.organization_id = g.organization_id
    where g.id = p_guardian and coalesce(g.status, 'active') = 'active' and p.status = 'active')
$$;

create or replace function private.beneficio_vigente(b app.card_benefits) returns boolean language sql stable security definer set search_path to '' as $$
  select b.active and b.starts_on <= private.hoy_mx() and (b.ends_on is null or b.ends_on >= private.hoy_mx())
    and exists (select 1 from app.sponsors s where s.id = b.sponsor_id and s.removed_at is null and s.archived_at is null)
$$;

create or replace function private.usos_del_mes(p_card uuid, p_benefit uuid) returns int language sql stable security definer set search_path to '' as $$
  select count(*)::int from app.card_uses u where u.card_id = p_card and u.benefit_id = p_benefit and u.voided_at is null
    and u.used_at >= date_trunc('month', now() at time zone 'America/Mexico_City') at time zone 'America/Mexico_City'
$$;

create or replace function private.clave_de_marca(p_org uuid, p_sponsor uuid) returns void language plpgsql security definer set search_path to '' as $$
declare v_pin text;
begin
  loop
    v_pin := lpad(((('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint) % 1000000)::text, 6, '0');
    exit when not exists (select 1 from app.card_partner_keys k where k.organization_id = p_org and k.pin = v_pin);
  end loop;
  insert into app.card_partner_keys(sponsor_id, organization_id, pin) values (p_sponsor, p_org, v_pin)
    on conflict (sponsor_id) do update set pin = excluded.pin, created_at = now();
end $$;

create or replace function private.anota_tarjeta(p_org uuid, p_tipo text, p_agg text, p_id uuid, p_datos jsonb) returns void language sql security definer set search_path to '' as $$
  insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload, actor_user_id, actor)
  values (p_org, p_tipo, p_agg, p_id, p_datos, (select auth.uid()), private.chat_name((select auth.uid())))
$$;

-- ── Club ────────────────────────────────────────────────────────────────────
create or replace function public.v2_tarjetas(organization_id uuid) returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_org uuid := v2_tarjetas.organization_id;
begin
  if not private.ve_crecer(v_org) then raise exception 'Not authorized'; end if;
  -- La tarjeta existe antes de mandarla: así el toque abre WhatsApp sin esperar.
  if exists (select 1 from app.guardians g where g.organization_id = v_org and private.tarjeta_vigente(g.id) and not exists (select 1 from app.family_cards c where c.guardian_id = g.id)) then
    perform pg_advisory_xact_lock(hashtext('family_cards' || v_org::text));
    insert into app.family_cards(organization_id, guardian_id, folio)
      select v_org, g.id, (select coalesce(max(c.folio), 0) from app.family_cards c where c.organization_id = v_org) + (row_number() over (order by g.created_at, g.id))::int
        from app.guardians g where g.organization_id = v_org and private.tarjeta_vigente(g.id) and not exists (select 1 from app.family_cards c where c.guardian_id = g.id)
      on conflict do nothing;
  end if;
  return jsonb_build_object(
    'brands', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'contact', s.contact_name, 'phone', s.phone, 'pin', k.pin) order by s.name)
      from app.sponsors s left join app.card_partner_keys k on k.sponsor_id = s.id where s.organization_id = v_org and s.removed_at is null and s.archived_at is null), '[]'::jsonb),
    'benefits', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'sponsorId', b.sponsor_id, 'title', b.title, 'conditions', b.conditions, 'place', b.place, 'startsOn', b.starts_on, 'endsOn', b.ends_on,
        'monthlyLimit', b.monthly_limit, 'active', b.active, 'live', private.beneficio_vigente(b),
        'uses', (select count(*) from app.card_uses u where u.benefit_id = b.id and u.voided_at is null)) order by b.created_at desc)
      from app.card_benefits b where b.organization_id = v_org), '[]'::jsonb),
    'cards', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', btrim(g.first_name || ' ' || coalesce(g.last_name, '')), 'phone', g.phone, 'folio', private.tarjeta_folio(c.folio), 'token', c.token, 'code', c.code,
        'valid', private.tarjeta_vigente(g.id), 'sentAt', c.sent_at, 'openedAt', c.opened_at,
        'uses', (select count(*) from app.card_uses u where u.card_id = c.id and u.voided_at is null)) order by g.first_name)
      from app.family_cards c join app.guardians g on g.id = c.guardian_id where c.organization_id = v_org), '[]'::jsonb),
    'uses', coalesce((select jsonb_agg(x order by x->>'at' desc) from (select jsonb_build_object('id', u.id, 'at', u.used_at, 'sponsorId', u.sponsor_id, 'benefitId', u.benefit_id, 'brand', s.name, 'benefit', u.benefit_title,
        'folio', private.tarjeta_folio(c.folio), 'name', g.first_name, 'voidedAt', u.voided_at, 'voidReason', u.void_reason, 'voidedBy', private.chat_name(u.voided_by)) x
      from app.card_uses u join app.family_cards c on c.id = u.card_id join app.guardians g on g.id = c.guardian_id join app.sponsors s on s.id = u.sponsor_id
      where u.organization_id = v_org order by u.used_at desc limit 500) q), '[]'::jsonb),
    'log', coalesce((select jsonb_agg(x order by x->>'at' desc) from (select jsonb_build_object('at', e.occurred_at, 'type', e.event_type, 'actor', e.actor, 'data', e.payload) x
      from app.domain_events e where e.organization_id = v_org and e.aggregate_type in ('card_benefit', 'family_card', 'card_partner') order by e.occurred_at desc limit 200) q), '[]'::jsonb));
end $$;

create or replace function public.v2_tarjeta_beneficio(organization_id uuid, benefit_id uuid, sponsor_id uuid, title text, conditions text, place text, starts_on date, ends_on date, monthly_limit int, active boolean)
returns uuid language plpgsql security definer set search_path to '' as $$
declare v_org uuid := v2_tarjeta_beneficio.organization_id; v_s uuid := v2_tarjeta_beneficio.sponsor_id; v_old app.card_benefits; b app.card_benefits; v_marca text;
begin
  if not private.ve_crecer(v_org) then raise exception 'Not authorized'; end if;
  select s.name into v_marca from app.sponsors s where s.id = v_s and s.organization_id = v_org and s.removed_at is null;
  if v_marca is null then raise exception 'Elige una marca'; end if;
  if v2_tarjeta_beneficio.benefit_id is null then
    insert into app.card_benefits(organization_id, sponsor_id, title, conditions, place, starts_on, ends_on, monthly_limit, active, created_by)
    values (v_org, v_s, btrim(v2_tarjeta_beneficio.title), nullif(btrim(v2_tarjeta_beneficio.conditions), ''), nullif(btrim(v2_tarjeta_beneficio.place), ''), coalesce(v2_tarjeta_beneficio.starts_on, private.hoy_mx()),
      v2_tarjeta_beneficio.ends_on, v2_tarjeta_beneficio.monthly_limit, coalesce(v2_tarjeta_beneficio.active, true), (select auth.uid())) returning * into b;
  else
    select * into v_old from app.card_benefits x where x.id = v2_tarjeta_beneficio.benefit_id and x.organization_id = v_org for update;
    if v_old.id is null then raise exception 'Benefit not found'; end if;
    -- La marca no se cambia: sus usos ya son de ella.
    if v_old.sponsor_id <> v_s then raise exception 'La marca no se cambia. Crea otro beneficio.'; end if;
    update app.card_benefits x set title = btrim(v2_tarjeta_beneficio.title), conditions = nullif(btrim(v2_tarjeta_beneficio.conditions), ''), place = nullif(btrim(v2_tarjeta_beneficio.place), ''),
      starts_on = coalesce(v2_tarjeta_beneficio.starts_on, x.starts_on), ends_on = v2_tarjeta_beneficio.ends_on, monthly_limit = v2_tarjeta_beneficio.monthly_limit,
      active = coalesce(v2_tarjeta_beneficio.active, x.active), updated_at = now() where x.id = v_old.id returning * into b;
  end if;
  if not exists (select 1 from app.card_partner_keys k where k.sponsor_id = v_s) then perform private.clave_de_marca(v_org, v_s); end if;
  perform private.anota_tarjeta(v_org, case when v_old.id is null then 'card_benefit.created' when v_old.active and not b.active then 'card_benefit.paused' when b.active and not v_old.active then 'card_benefit.resumed' else 'card_benefit.updated' end,
    'card_benefit', b.id, jsonb_build_object('brand', v_marca, 'title', b.title, 'before', case when v_old.id is not null then to_jsonb(v_old) - 'organization_id' - 'created_by' end, 'after', to_jsonb(b) - 'organization_id' - 'created_by'));
  return b.id;
end $$;

create or replace function public.v2_tarjeta_enviada(organization_id uuid, card_id uuid) returns void language plpgsql security definer set search_path to '' as $$
declare v_folio int;
begin
  if not private.ve_crecer(v2_tarjeta_enviada.organization_id) then raise exception 'Not authorized'; end if;
  update app.family_cards c set sent_at = now(), sent_by = (select auth.uid()) where c.id = v2_tarjeta_enviada.card_id and c.organization_id = v2_tarjeta_enviada.organization_id returning c.folio into v_folio;
  if v_folio is null then raise exception 'Card not found'; end if;
  perform private.anota_tarjeta(v2_tarjeta_enviada.organization_id, 'family_card.sent', 'family_card', v2_tarjeta_enviada.card_id, jsonb_build_object('folio', private.tarjeta_folio(v_folio)));
end $$;

-- Liga y código nuevos: los anteriores dejan de servir (se compartió o se perdió).
create or replace function public.v2_tarjeta_renueva(organization_id uuid, card_id uuid) returns void language plpgsql security definer set search_path to '' as $$
declare v_folio int;
begin
  if not private.ve_crecer(v2_tarjeta_renueva.organization_id) then raise exception 'Not authorized'; end if;
  update app.family_cards c set token = translate(encode(extensions.gen_random_bytes(18), 'base64'), '+/=', '-_'), code = translate(encode(extensions.gen_random_bytes(15), 'base64'), '+/=', '-_'),
    sent_at = null, sent_by = null, opened_at = null, fails = 0 where c.id = v2_tarjeta_renueva.card_id and c.organization_id = v2_tarjeta_renueva.organization_id returning c.folio into v_folio;
  if v_folio is null then raise exception 'Card not found'; end if;
  perform private.anota_tarjeta(v2_tarjeta_renueva.organization_id, 'family_card.renewed', 'family_card', v2_tarjeta_renueva.card_id, jsonb_build_object('folio', private.tarjeta_folio(v_folio)));
end $$;

create or replace function public.v2_tarjeta_clave(organization_id uuid, sponsor_id uuid) returns text language plpgsql security definer set search_path to '' as $$
declare v_marca text;
begin
  if not private.ve_crecer(v2_tarjeta_clave.organization_id) then raise exception 'Not authorized'; end if;
  select s.name into v_marca from app.sponsors s where s.id = v2_tarjeta_clave.sponsor_id and s.organization_id = v2_tarjeta_clave.organization_id;
  if v_marca is null then raise exception 'Brand not found'; end if;
  perform private.clave_de_marca(v2_tarjeta_clave.organization_id, v2_tarjeta_clave.sponsor_id);
  perform private.anota_tarjeta(v2_tarjeta_clave.organization_id, 'card_partner.key_changed', 'card_partner', v2_tarjeta_clave.sponsor_id, jsonb_build_object('brand', v_marca));
  return (select k.pin from app.card_partner_keys k where k.sponsor_id = v2_tarjeta_clave.sponsor_id);
end $$;

-- Un uso no se borra: se anula con motivo y sigue en el historial.
create or replace function public.v2_tarjeta_anula(organization_id uuid, use_id uuid, reason text) returns void language plpgsql security definer set search_path to '' as $$
begin
  if not private.ve_crecer(v2_tarjeta_anula.organization_id) then raise exception 'Not authorized'; end if;
  if char_length(btrim(coalesce(v2_tarjeta_anula.reason, ''))) < 3 then raise exception 'Escribe el motivo'; end if;
  update app.card_uses u set voided_at = now(), voided_by = (select auth.uid()), void_reason = left(btrim(v2_tarjeta_anula.reason), 200)
    where u.id = v2_tarjeta_anula.use_id and u.organization_id = v2_tarjeta_anula.organization_id and u.voided_at is null;
  if not found then raise exception 'Use not found'; end if;
end $$;

-- Para el reporte de la marca, por mes.
create or replace function public.v2_tarjeta_usos_marca(organization_id uuid, sponsor_id uuid) returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
  if not private.has_module_access(v2_tarjeta_usos_marca.organization_id, 'sponsors', false) then raise exception 'Not authorized'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('mes', x.mes, 'usos', x.n, 'familias', x.f) order by x.mes desc) from (
    select to_char(u.used_at at time zone 'America/Mexico_City', 'YYYY-MM') mes, count(*) n, count(distinct u.card_id) f from app.card_uses u
     where u.organization_id = v2_tarjeta_usos_marca.organization_id and u.sponsor_id = v2_tarjeta_usos_marca.sponsor_id and u.voided_at is null group by 1) x), '[]'::jsonb);
end $$;

-- ── Sin cuenta ──────────────────────────────────────────────────────────────
create or replace function public.v2_public_tarjeta(token text) returns jsonb language plpgsql security definer set search_path to '' as $$
declare c app.family_cards; g app.guardians; v_vig boolean; v_marca jsonb;
begin
  if coalesce(v2_public_tarjeta.token, '') !~ '^[A-Za-z0-9_-]{20,40}$' then return jsonb_build_object('estado', 'no_valida'); end if;
  select * into c from app.family_cards x where x.token = v2_public_tarjeta.token;
  v_marca := private.normalized_branding(c.organization_id);
  if c.id is null or v_marca is null then return jsonb_build_object('estado', 'no_valida'); end if;
  if c.opened_at is null then update app.family_cards x set opened_at = now() where x.id = c.id; end if;
  select * into g from app.guardians x where x.id = c.guardian_id;
  v_vig := private.tarjeta_vigente(g.id);
  return jsonb_build_object('estado', case when v_vig then 'vigente' else 'vencida' end, 'marca', v_marca, 'club', v_marca->>'organizationName', 'nombre', btrim(g.first_name || ' ' || coalesce(g.last_name, '')),
    'folio', private.tarjeta_folio(c.folio), 'codigo', case when v_vig then c.code end,
    'beneficios', case when not v_vig then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object('marca', s.name, 'titulo', b.title, 'condiciones', b.conditions, 'lugar', b.place, 'hasta', b.ends_on,
        'limite', b.monthly_limit, 'usados', private.usos_del_mes(c.id, b.id)) order by s.name, b.created_at)
      from app.card_benefits b join app.sponsors s on s.id = b.sponsor_id where b.organization_id = c.organization_id and private.beneficio_vigente(b)), '[]'::jsonb) end,
    'usos', coalesce((select jsonb_agg(jsonb_build_object('fecha', u.used_at, 'marca', s.name, 'titulo', u.benefit_title) order by u.used_at desc)
      from (select * from app.card_uses y where y.card_id = c.id and y.voided_at is null order by y.used_at desc limit 20) u join app.sponsors s on s.id = u.sponsor_id), '[]'::jsonb));
end $$;

-- El negocio. Sin clave: sólo si está vigente. Con clave: sus beneficios. Con
-- beneficio: lo registra. 10 claves malas en una hora cierran esa tarjeta una hora.
create or replace function public.v2_public_tarjeta_negocio(code text, pin text default null, benefit_id uuid default null) returns jsonb language plpgsql security definer set search_path to '' as $$
declare c app.family_cards; r jsonb; v_marca jsonb; v_s uuid; b app.card_benefits;
begin
  if coalesce(v2_public_tarjeta_negocio.code, '') !~ '^[A-Za-z0-9_-]{16,40}$' then return jsonb_build_object('estado', 'no_valida'); end if;
  select * into c from app.family_cards x where x.code = v2_public_tarjeta_negocio.code for update;
  v_marca := private.normalized_branding(c.organization_id);
  if c.id is null or v_marca is null then return jsonb_build_object('estado', 'no_valida'); end if;
  r := jsonb_build_object('marca', v_marca, 'club', v_marca->>'organizationName', 'folio', private.tarjeta_folio(c.folio),
    'nombre', (select split_part(btrim(g.first_name), ' ', 1) from app.guardians g where g.id = c.guardian_id));
  if not private.tarjeta_vigente(c.guardian_id) then return r || jsonb_build_object('estado', 'vencida'); end if;
  r := r || jsonb_build_object('estado', 'vigente');
  if v2_public_tarjeta_negocio.pin is null then return r; end if;
  if c.fails >= 10 and c.fails_at > now() - interval '1 hour' then return r || jsonb_build_object('clave', 'espera'); end if;
  select k.sponsor_id into v_s from app.card_partner_keys k join app.sponsors s on s.id = k.sponsor_id and s.removed_at is null and s.archived_at is null
    where k.organization_id = c.organization_id and k.pin = v2_public_tarjeta_negocio.pin;
  if v_s is null then
    update app.family_cards x set fails = case when x.fails_at > now() - interval '1 hour' then x.fails + 1 else 1 end, fails_at = now() where x.id = c.id;
    return r || jsonb_build_object('clave', 'mal');
  end if;
  if v2_public_tarjeta_negocio.benefit_id is not null then
    select * into b from app.card_benefits x where x.id = v2_public_tarjeta_negocio.benefit_id and x.sponsor_id = v_s;
    if b.id is null or not private.beneficio_vigente(b) then r := r || jsonb_build_object('registro', 'no_disponible');
    else
      -- Dos toques seguidos o mala señal: no se cuenta doble.
      if exists (select 1 from app.card_uses u where u.card_id = c.id and u.benefit_id = b.id and u.voided_at is null and u.used_at > now() - interval '2 minutes') then r := r || jsonb_build_object('registro', 'ok', 'registrado', b.title);
      elsif b.monthly_limit is not null and private.usos_del_mes(c.id, b.id) >= b.monthly_limit then r := r || jsonb_build_object('registro', 'limite');
      else
        insert into app.card_uses(organization_id, card_id, benefit_id, sponsor_id, benefit_title) values (c.organization_id, c.id, b.id, v_s, b.title);
        r := r || jsonb_build_object('registro', 'ok', 'registrado', b.title);
      end if;
    end if;
  end if;
  return r || jsonb_build_object('clave', 'ok', 'negocio', (select s.name from app.sponsors s where s.id = v_s),
    'beneficios', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'titulo', x.title, 'condiciones', x.conditions, 'limite', x.monthly_limit, 'usados', private.usos_del_mes(c.id, x.id)) order by x.created_at)
      from app.card_benefits x where x.sponsor_id = v_s and private.beneficio_vigente(x)), '[]'::jsonb));
end $$;

revoke all on function private.tarjeta_folio(int), private.tarjeta_vigente(uuid), private.beneficio_vigente(app.card_benefits), private.usos_del_mes(uuid,uuid), private.clave_de_marca(uuid,uuid), private.anota_tarjeta(uuid,text,text,uuid,jsonb) from public, anon, authenticated;
revoke all on function public.v2_tarjetas(uuid), public.v2_tarjeta_beneficio(uuid,uuid,uuid,text,text,text,date,date,int,boolean), public.v2_tarjeta_enviada(uuid,uuid), public.v2_tarjeta_renueva(uuid,uuid),
  public.v2_tarjeta_clave(uuid,uuid), public.v2_tarjeta_anula(uuid,uuid,text), public.v2_tarjeta_usos_marca(uuid,uuid), public.v2_public_tarjeta(text), public.v2_public_tarjeta_negocio(text,text,uuid) from public, anon;
grant execute on function public.v2_tarjetas(uuid), public.v2_tarjeta_beneficio(uuid,uuid,uuid,text,text,text,date,date,int,boolean), public.v2_tarjeta_enviada(uuid,uuid), public.v2_tarjeta_renueva(uuid,uuid),
  public.v2_tarjeta_clave(uuid,uuid), public.v2_tarjeta_anula(uuid,uuid,text), public.v2_tarjeta_usos_marca(uuid,uuid) to authenticated;
grant execute on function public.v2_public_tarjeta(text), public.v2_public_tarjeta_negocio(text,text,uuid) to anon, authenticated;

create or replace function private.usage_modulos()
returns text[] language sql immutable set search_path to '' as $$
  select array['inicio','mensajes','club','direccion','taquilla','dinero','contabilidad','finanzas','jugadores','asistencia','becas','partidos',
    'calendario','centro_tanner','academias','formacion','prospectos','candidatos','staff','cumpleanos','encuestas','scouting','visorias',
    'cursosVerano','tienda','catalogo','preventas','utileria','estacionamiento','marketing','crecer','beneficios','patrocinadores','metricas','ideas','usuarios','invitaciones','admin','cambios','qa','convocatoria','live']
$$;
