-- h187 · Tarjeta Familia: una sola vez por familia, cupo total y tipo (28/12/2026).
--
-- Presidencia: "voy a estar regalando limpiezas dentales a los papás. ¿Cómo puedo
-- llevar ese orden?". Un regalo no es "1 al mes": es una vez por familia y hay un
-- número fijo. Mamá y papá del mismo jugador cuentan como una familia. El staff
-- también puede apuntar un uso, por si el negocio no leyó el código.

alter table app.card_benefits
  add column kind text not null default 'otro' check (kind in ('descuento', 'regalo', 'salud', 'comida', 'deporte', 'otro')),
  add column limit_period text not null default 'mes' check (limit_period in ('mes', 'siempre')),
  add column total_limit int check (total_limit between 1 and 9999);
alter table app.card_uses add column registered_by uuid references auth.users(id) on delete set null;

-- La tarjeta y las de quienes comparten jugador con ella.
create or replace function private.tarjetas_de_familia(p_card uuid) returns setof uuid language sql stable security definer set search_path to '' as $$
  select p_card union
  select c2.id from app.family_cards c1 join app.player_guardians a on a.guardian_id = c1.guardian_id join app.player_guardians b on b.player_id = a.player_id
    join app.family_cards c2 on c2.guardian_id = b.guardian_id and c2.organization_id = c1.organization_id where c1.id = p_card
$$;

create or replace function private.usos_para_limite(p_card uuid, b app.card_benefits) returns int language sql stable security definer set search_path to '' as $$
  select count(*)::int from app.card_uses u where u.benefit_id = b.id and u.voided_at is null and u.card_id in (select private.tarjetas_de_familia(p_card))
    and (b.limit_period = 'siempre' or u.used_at >= date_trunc('month', now() at time zone 'America/Mexico_City') at time zone 'America/Mexico_City')
$$;

-- Nulo = sin cupo.
create or replace function private.beneficio_quedan(b app.card_benefits) returns int language sql stable security definer set search_path to '' as $$
  select case when b.total_limit is not null then greatest(0, b.total_limit - (select count(*)::int from app.card_uses u where u.benefit_id = b.id and u.voided_at is null)) end
$$;

drop function public.v2_tarjeta_beneficio(uuid,uuid,uuid,text,text,text,date,date,int,boolean);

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
        'monthlyLimit', b.monthly_limit, 'limitPeriod', b.limit_period, 'total', b.total_limit, 'kind', b.kind, 'active', b.active, 'live', private.beneficio_vigente(b),
        'uses', (select count(*) from app.card_uses u where u.benefit_id = b.id and u.voided_at is null)) order by b.created_at desc)
      from app.card_benefits b where b.organization_id = v_org), '[]'::jsonb),
    'cards', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', btrim(g.first_name || ' ' || coalesce(g.last_name, '')), 'phone', g.phone, 'folio', private.tarjeta_folio(c.folio), 'token', c.token, 'code', c.code,
        'valid', private.tarjeta_vigente(g.id), 'sentAt', c.sent_at, 'openedAt', c.opened_at,
        'family', (select jsonb_agg(f) from private.tarjetas_de_familia(c.id) f),
        'uses', (select count(*) from app.card_uses u where u.card_id = c.id and u.voided_at is null)) order by g.first_name)
      from app.family_cards c join app.guardians g on g.id = c.guardian_id where c.organization_id = v_org), '[]'::jsonb),
    'uses', coalesce((select jsonb_agg(x order by x->>'at' desc) from (select jsonb_build_object('id', u.id, 'at', u.used_at, 'sponsorId', u.sponsor_id, 'benefitId', u.benefit_id, 'cardId', u.card_id, 'by', private.chat_name(u.registered_by), 'brand', s.name, 'benefit', u.benefit_title,
        'folio', private.tarjeta_folio(c.folio), 'name', g.first_name, 'voidedAt', u.voided_at, 'voidReason', u.void_reason, 'voidedBy', private.chat_name(u.voided_by)) x
      from app.card_uses u join app.family_cards c on c.id = u.card_id join app.guardians g on g.id = c.guardian_id join app.sponsors s on s.id = u.sponsor_id
      where u.organization_id = v_org order by u.used_at desc limit 2000) q), '[]'::jsonb),
    'log', coalesce((select jsonb_agg(x order by x->>'at' desc) from (select jsonb_build_object('at', e.occurred_at, 'type', e.event_type, 'actor', e.actor, 'data', e.payload) x
      from app.domain_events e where e.organization_id = v_org and e.aggregate_type in ('card_benefit', 'family_card', 'card_partner') order by e.occurred_at desc limit 200) q), '[]'::jsonb));
end $$;

create or replace function public.v2_tarjeta_beneficio(organization_id uuid, benefit_id uuid, sponsor_id uuid, title text, conditions text, place text, starts_on date, ends_on date, monthly_limit int, active boolean, kind text default 'otro', limit_period text default 'mes', total_limit int default null)
returns uuid language plpgsql security definer set search_path to '' as $$
declare v_org uuid := v2_tarjeta_beneficio.organization_id; v_s uuid := v2_tarjeta_beneficio.sponsor_id; v_old app.card_benefits; b app.card_benefits; v_marca text;
begin
  if not private.ve_crecer(v_org) then raise exception 'Not authorized'; end if;
  select s.name into v_marca from app.sponsors s where s.id = v_s and s.organization_id = v_org and s.removed_at is null;
  if v_marca is null then raise exception 'Elige una marca'; end if;
  if v2_tarjeta_beneficio.benefit_id is null then
    insert into app.card_benefits(organization_id, sponsor_id, title, conditions, place, starts_on, ends_on, monthly_limit, active, kind, limit_period, total_limit, created_by)
    values (v_org, v_s, btrim(v2_tarjeta_beneficio.title), nullif(btrim(v2_tarjeta_beneficio.conditions), ''), nullif(btrim(v2_tarjeta_beneficio.place), ''), coalesce(v2_tarjeta_beneficio.starts_on, private.hoy_mx()),
      v2_tarjeta_beneficio.ends_on, v2_tarjeta_beneficio.monthly_limit, coalesce(v2_tarjeta_beneficio.active, true), coalesce(v2_tarjeta_beneficio.kind, 'otro'), coalesce(v2_tarjeta_beneficio.limit_period, 'mes'), v2_tarjeta_beneficio.total_limit, (select auth.uid())) returning * into b;
  else
    select * into v_old from app.card_benefits x where x.id = v2_tarjeta_beneficio.benefit_id and x.organization_id = v_org for update;
    if v_old.id is null then raise exception 'Benefit not found'; end if;
    -- La marca no se cambia: sus usos ya son de ella.
    if v_old.sponsor_id <> v_s then raise exception 'La marca no se cambia. Crea otro beneficio.'; end if;
    update app.card_benefits x set title = btrim(v2_tarjeta_beneficio.title), conditions = nullif(btrim(v2_tarjeta_beneficio.conditions), ''), place = nullif(btrim(v2_tarjeta_beneficio.place), ''),
      starts_on = coalesce(v2_tarjeta_beneficio.starts_on, x.starts_on), ends_on = v2_tarjeta_beneficio.ends_on, monthly_limit = v2_tarjeta_beneficio.monthly_limit, kind = coalesce(v2_tarjeta_beneficio.kind, x.kind), limit_period = coalesce(v2_tarjeta_beneficio.limit_period, x.limit_period), total_limit = v2_tarjeta_beneficio.total_limit,
      active = coalesce(v2_tarjeta_beneficio.active, x.active), updated_at = now() where x.id = v_old.id returning * into b;
  end if;
  if not exists (select 1 from app.card_partner_keys k where k.sponsor_id = v_s) then perform private.clave_de_marca(v_org, v_s); end if;
  perform private.anota_tarjeta(v_org, case when v_old.id is null then 'card_benefit.created' when v_old.active and not b.active then 'card_benefit.paused' when b.active and not v_old.active then 'card_benefit.resumed' else 'card_benefit.updated' end,
    'card_benefit', b.id, jsonb_build_object('brand', v_marca, 'title', b.title, 'before', case when v_old.id is not null then to_jsonb(v_old) - 'organization_id' - 'created_by' end, 'after', to_jsonb(b) - 'organization_id' - 'created_by'));
  return b.id;
end $$;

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
        'limite', b.monthly_limit, 'usados', private.usos_para_limite(c.id, b), 'periodo', b.limit_period, 'tipo', b.kind, 'quedan', private.beneficio_quedan(b)) order by s.name, b.created_at)
      from app.card_benefits b join app.sponsors s on s.id = b.sponsor_id where b.organization_id = c.organization_id and private.beneficio_vigente(b)), '[]'::jsonb) end,
    'usos', coalesce((select jsonb_agg(jsonb_build_object('fecha', u.used_at, 'marca', s.name, 'titulo', u.benefit_title) order by u.used_at desc)
      from (select * from app.card_uses y where y.card_id = c.id and y.voided_at is null order by y.used_at desc limit 20) u join app.sponsors s on s.id = u.sponsor_id), '[]'::jsonb));
end $$;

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
    select * into b from app.card_benefits x where x.id = v2_public_tarjeta_negocio.benefit_id and x.sponsor_id = v_s for update;
    if b.id is null or not private.beneficio_vigente(b) then r := r || jsonb_build_object('registro', 'no_disponible');
    else
      -- Dos toques seguidos o mala señal: no se cuenta doble.
      if exists (select 1 from app.card_uses u where u.card_id = c.id and u.benefit_id = b.id and u.voided_at is null and u.used_at > now() - interval '2 minutes') then r := r || jsonb_build_object('registro', 'ok', 'registrado', b.title);
      elsif private.beneficio_quedan(b) <= 0 then r := r || jsonb_build_object('registro', 'agotado');
      elsif b.monthly_limit is not null and private.usos_para_limite(c.id, b) >= b.monthly_limit then r := r || jsonb_build_object('registro', 'limite');
      else
        insert into app.card_uses(organization_id, card_id, benefit_id, sponsor_id, benefit_title) values (c.organization_id, c.id, b.id, v_s, b.title);
        r := r || jsonb_build_object('registro', 'ok', 'registrado', b.title);
      end if;
    end if;
  end if;
  return r || jsonb_build_object('clave', 'ok', 'negocio', (select s.name from app.sponsors s where s.id = v_s),
    'beneficios', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'titulo', x.title, 'condiciones', x.conditions, 'limite', x.monthly_limit, 'usados', private.usos_para_limite(c.id, x), 'periodo', x.limit_period, 'tipo', x.kind, 'quedan', private.beneficio_quedan(x)) order by x.created_at)
      from app.card_benefits x where x.sponsor_id = v_s and private.beneficio_vigente(x)), '[]'::jsonb));
end $$;

drop function private.usos_del_mes(uuid,uuid);

-- El staff apunta un uso. Mismas reglas que el negocio; queda con su nombre.
create or replace function public.v2_tarjeta_registra(organization_id uuid, card_id uuid, benefit_id uuid) returns text language plpgsql security definer set search_path to '' as $$
declare v_org uuid := v2_tarjeta_registra.organization_id; c app.family_cards; b app.card_benefits;
begin
  if not private.ve_crecer(v_org) then raise exception 'Not authorized'; end if;
  select * into c from app.family_cards x where x.id = v2_tarjeta_registra.card_id and x.organization_id = v_org for update;
  select * into b from app.card_benefits x where x.id = v2_tarjeta_registra.benefit_id and x.organization_id = v_org for update;
  if c.id is null or b.id is null then raise exception 'Not found'; end if;
  if not private.tarjeta_vigente(c.guardian_id) or not private.beneficio_vigente(b) then return 'no_disponible'; end if;
  if private.beneficio_quedan(b) <= 0 then return 'agotado'; end if;
  if b.monthly_limit is not null and private.usos_para_limite(c.id, b) >= b.monthly_limit then return 'limite'; end if;
  insert into app.card_uses(organization_id, card_id, benefit_id, sponsor_id, benefit_title, registered_by) values (v_org, c.id, b.id, b.sponsor_id, b.title, (select auth.uid()));
  return 'ok';
end $$;

revoke all on function private.tarjetas_de_familia(uuid), private.usos_para_limite(uuid,app.card_benefits), private.beneficio_quedan(app.card_benefits) from public, anon, authenticated;
revoke all on function public.v2_tarjeta_beneficio(uuid,uuid,uuid,text,text,text,date,date,int,boolean,text,text,int), public.v2_tarjeta_registra(uuid,uuid,uuid) from public, anon;
grant execute on function public.v2_tarjeta_beneficio(uuid,uuid,uuid,text,text,text,date,date,int,boolean,text,text,int), public.v2_tarjeta_registra(uuid,uuid,uuid) to authenticated;
