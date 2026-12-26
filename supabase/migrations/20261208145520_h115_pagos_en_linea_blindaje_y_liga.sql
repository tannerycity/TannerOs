alter table app.online_payments add column if not exists checkout_url text;
alter table app.online_payments add column if not exists link_id uuid;
alter table app.online_payments add column if not exists checked_at timestamptz;

create table if not exists app.payment_links (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  player_id uuid not null references app.players(id) on delete cascade,
  token_hash text not null unique,
  created_by_user_id uuid,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 days',
  revoked_at timestamptz,
  last_opened_at timestamptz,
  opens integer not null default 0
);
create index if not exists payment_links_player on app.payment_links(player_id, created_at desc);
alter table app.payment_links enable row level security;
revoke all on app.payment_links from public, anon, authenticated;

create or replace function private.pago_en_linea_lineas(p_player_id uuid, p_org uuid, p_charge_ids uuid[])
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare v_todas jsonb; v_lineas jsonb; v_credito numeric; v_quita numeric; v_n int;
begin
  v_todas := private.pago_en_linea_cargos(p_player_id, p_org);
  if p_charge_ids is null or cardinality(p_charge_ids) = 0 then
    v_lineas := v_todas;
    v_credito := private.pago_en_linea_credito(p_player_id, p_org);
    if v_credito > 0 then
      for v_n in reverse jsonb_array_length(v_lineas) - 1 .. 0 loop
        exit when v_credito <= 0;
        v_quita := least(v_credito, (v_lineas->v_n->>'amount')::numeric);
        v_lineas := jsonb_set(v_lineas, array[v_n::text, 'amount'], to_jsonb(round((v_lineas->v_n->>'amount')::numeric - v_quita, 2)));
        v_credito := v_credito - v_quita;
      end loop;
      select coalesce(jsonb_agg(x.l order by x.i), '[]'::jsonb) into v_lineas
        from jsonb_array_elements(v_lineas) with ordinality x(l, i) where (x.l->>'amount')::numeric > 0.004;
    end if;
  else
    if cardinality(p_charge_ids) > 40 then raise exception 'Conceptos no válidos'; end if;
    select coalesce(jsonb_agg(t.l order by t.i), '[]'::jsonb) into v_lineas
      from jsonb_array_elements(v_todas) with ordinality t(l, i)
     where (t.l->>'chargeId')::uuid = any(p_charge_ids);
    if jsonb_array_length(v_lineas) <> (select count(distinct x) from unnest(p_charge_ids) x) then
      raise exception 'Uno de los conceptos ya está pagado. Recarga la página.';
    end if;
  end if;
  return v_lineas;
end $$;
revoke all on function private.pago_en_linea_lineas(uuid, uuid, uuid[]) from public, anon, authenticated;

create or replace function private.pago_en_linea_freno(p_order_id uuid, p_player_id uuid)
returns void language plpgsql security definer set search_path to '' as $$
declare v_n int;
begin
  if p_order_id is not null then
    select count(*) into v_n from app.online_payments where order_id = p_order_id and created_at > now() - interval '1 hour';
    if v_n >= 8 then raise exception 'Demasiados intentos seguidos. Espera unos minutos o paga por transferencia.'; end if;
  elsif p_player_id is not null then
    select count(*) into v_n from app.online_payments where player_id = p_player_id and order_id is null and created_at > now() - interval '1 hour';
    if v_n >= 12 then raise exception 'Demasiados intentos seguidos. Espera unos minutos o paga por transferencia.'; end if;
  end if;
end $$;
revoke all on function private.pago_en_linea_freno(uuid, uuid) from public, anon, authenticated;

create or replace function private.pago_en_linea_gemelo(p_id uuid)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare r app.online_payments%rowtype; g app.online_payments%rowtype;
begin
  select * into r from app.online_payments where id = p_id;
  if not found or r.preference_id is not null then return null; end if;
  select * into g from app.online_payments x
   where x.id <> r.id and x.organization_id = r.organization_id and x.kind = r.kind
     and x.player_id is not distinct from r.player_id and x.order_id is not distinct from r.order_id
     and x.link_id is not distinct from r.link_id
     and x.amount = r.amount and x.lines is not distinct from r.lines
     and x.status = 'creado' and x.payment_id is null and x.checkout_url is not null
     and x.created_at > now() - interval '20 minutes'
   order by x.created_at desc limit 1;
  if not found then return null; end if;
  delete from app.online_payments where id = r.id and preference_id is null;
  return jsonb_build_object('id', g.id, 'url', g.checkout_url, 'amount', g.amount);
end $$;
revoke all on function private.pago_en_linea_gemelo(uuid) from public, anon, authenticated;

drop function if exists public.v2_online_payment_twin(uuid);
create function public.v2_online_payment_twin(attempt_id uuid)
returns jsonb language sql security definer set search_path to '' as $$ select private.pago_en_linea_gemelo(attempt_id) $$;
revoke all on function public.v2_online_payment_twin(uuid) from public, anon, authenticated;
grant execute on function public.v2_online_payment_twin(uuid) to service_role;

create or replace function private.pago_en_linea_preferencia(p_id uuid, p_preference text, p_url text default null)
returns void language sql security definer set search_path to '' as $$
  update app.online_payments set preference_id = p_preference,
    checkout_url = case when p_url ~ '^https://([a-z0-9-]+\.)*mercadopago\.com(\.mx)?/' then p_url else checkout_url end,
    updated_at = now() where id = p_id
$$;
revoke all on function private.pago_en_linea_preferencia(uuid, text, text) from public, anon, authenticated;

drop function if exists public.v2_online_payment_preference(uuid, text);
drop function if exists private.pago_en_linea_preferencia(uuid, text);
create function public.v2_online_payment_preference(attempt_id uuid, preference_id text, checkout_url text default null)
returns void language sql security definer set search_path to '' as $$ select private.pago_en_linea_preferencia(attempt_id, preference_id, checkout_url) $$;
revoke all on function public.v2_online_payment_preference(uuid, text, text) from public, anon, authenticated;
grant execute on function public.v2_online_payment_preference(uuid, text, text) to service_role;

create or replace function public.v2_online_payment_start(order_id uuid, folio text)
returns jsonb language plpgsql security definer set search_path to '' as $$
begin
  perform private.pago_en_linea_freno(order_id, null);
  return private.pago_en_linea_inicia(order_id, folio);
end $$;
revoke all on function public.v2_online_payment_start(uuid, text) from public, anon, authenticated;
grant execute on function public.v2_online_payment_start(uuid, text) to service_role;

create or replace function public.v2_online_payment_portal_start(player_id uuid, folio text default null, charge_ids uuid[] default null)
returns jsonb language plpgsql security definer set search_path to '' as $$
begin
  if private.portal_owns_player($1) then
    perform private.pago_en_linea_freno(
      case when nullif(btrim(coalesce($2, '')), '') is null then null
           else (select o.id from app.orders o where o.player_id = $1 and o.folio = btrim($2) limit 1) end,
      $1);
  end if;
  return private.pago_en_linea_portal_inicia($1, $2, $3);
end $$;
revoke all on function public.v2_online_payment_portal_start(uuid, text, uuid[]) from public, anon;
grant execute on function public.v2_online_payment_portal_start(uuid, text, uuid[]) to authenticated, service_role;

create or replace function private.pago_en_linea_aviso_seguro(p_id uuid, p_provider_payment_id text, p_status text, p_amount numeric, p_method text, p_detail text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare r app.online_payments%rowtype; v_nota text;
begin
  select * into r from app.online_payments where id = p_id for update;
  if not found then raise exception 'Intento de pago no encontrado'; end if;

  if p_status = 'approved' then
    if r.preference_id like 'ORD%' and coalesce(p_provider_payment_id, '') <> r.preference_id then
      v_nota := 'Llegó un pago de otra orden (' || left(coalesce(p_provider_payment_id, ''), 40) || '): revísalo en Mercado Pago antes de aplicarlo';
    elsif r.payment_id is not null and r.provider_payment_id is distinct from p_provider_payment_id then
      v_nota := 'Segundo cobro del mismo intento (' || left(coalesce(p_provider_payment_id, ''), 40) || '): devuélvelo en Mercado Pago';
    elsif r.payment_id is null and abs(coalesce(p_amount, 0) - r.amount) > 0.01 then
      v_nota := 'Mercado Pago cobró $' || to_char(coalesce(p_amount, 0), 'FM999,999,990.00') || ' y el pago era de $'
                || to_char(r.amount, 'FM999,999,990.00') || ': no se aplicó solo. Regístralo a mano o devuélvelo';
    end if;
    if v_nota is not null then
      if r.note is distinct from v_nota then
        update app.online_payments set note = v_nota, method_detail = coalesce(p_detail, method_detail),
          status = case when payment_id is null then 'aprobado' else status end,
          provider_payment_id = coalesce(provider_payment_id, p_provider_payment_id), updated_at = now()
         where id = p_id;
        insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload)
        values (r.organization_id, 'OnlinePaymentNeedsReview', 'online_payment', r.id,
                jsonb_build_object('providerPaymentId', p_provider_payment_id, 'amount', p_amount, 'expected', r.amount, 'note', v_nota));
      end if;
      return jsonb_build_object('ok', true, 'estado', 'revisar');
    end if;
  end if;

  if p_status = 'in_mediation' then
    v_nota := 'Quien pagó abrió una disputa en su banco: no entregues nada pendiente hasta que se resuelva';
    if r.note is distinct from v_nota then
      update app.online_payments set note = v_nota, updated_at = now() where id = p_id;
      insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload)
      values (r.organization_id, 'OnlinePaymentDisputed', 'online_payment', r.id, jsonb_build_object('providerPaymentId', p_provider_payment_id));
    end if;
    return jsonb_build_object('ok', true, 'estado', 'disputa');
  end if;

  return private.pago_en_linea_aviso(p_id, p_provider_payment_id, p_status, p_amount, p_method, p_detail);
end $$;
revoke all on function private.pago_en_linea_aviso_seguro(uuid, text, text, numeric, text, text) from public, anon, authenticated;

create or replace function public.v2_online_payment_notice(attempt_id uuid, provider_payment_id text, status text, amount numeric, method text, detail text)
returns jsonb language sql security definer set search_path to '' as $$
  select private.pago_en_linea_aviso_seguro(attempt_id, provider_payment_id, status, amount, method, detail)
$$;
revoke all on function public.v2_online_payment_notice(uuid, text, text, numeric, text, text) from public, anon, authenticated;
grant execute on function public.v2_online_payment_notice(uuid, text, text, numeric, text, text) to service_role;

create or replace function private.pago_en_linea_vistazo(p_id uuid, p_marca boolean)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare r app.online_payments%rowtype; v_consulta boolean;
begin
  select * into r from app.online_payments where id = p_id;
  if not found then return null; end if;
  v_consulta := p_marca and r.status in ('creado', 'pendiente') and r.preference_id like 'ORD%'
                and (r.checked_at is null or r.checked_at < now() - interval '15 seconds');
  if v_consulta then update app.online_payments set checked_at = now() where id = p_id; end if;
  return jsonb_build_object('estado', case when r.status = 'aprobado' and r.payment_id is null then 'revision' else r.status end,
    'amount', r.amount, 'kind', r.kind, 'consultar', v_consulta, 'orden', case when v_consulta then r.preference_id end);
end $$;
revoke all on function private.pago_en_linea_vistazo(uuid, boolean) from public, anon, authenticated;

create or replace function public.v2_portal_online_payment_status(attempt_id uuid, check_provider boolean default false)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_player uuid;
begin
  select player_id into v_player from app.online_payments where id = attempt_id;
  if v_player is null or not private.portal_owns_player(v_player) then raise exception 'Not authorized'; end if;
  return private.pago_en_linea_vistazo(attempt_id, check_provider);
end $$;
revoke all on function public.v2_portal_online_payment_status(uuid, boolean) from public, anon;
grant execute on function public.v2_portal_online_payment_status(uuid, boolean) to authenticated, service_role;

create or replace function public.v2_online_payment_status_by_key(attempt_id uuid, clave text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare r app.online_payments%rowtype; v_ok boolean := false;
begin
  select * into r from app.online_payments where id = attempt_id;
  if not found or coalesce(btrim(clave), '') = '' then raise exception 'Pago no encontrado'; end if;
  if r.order_id is not null then
    v_ok := exists (select 1 from app.orders o where o.id = r.order_id and o.folio = btrim(clave));
  end if;
  if not v_ok and r.link_id is not null then
    v_ok := exists (select 1 from app.payment_links l where l.id = r.link_id
                     and l.token_hash = encode(extensions.digest(btrim(clave), 'sha256'), 'hex'));
  end if;
  if not v_ok then raise exception 'Pago no encontrado'; end if;
  return private.pago_en_linea_vistazo(attempt_id, true);
end $$;
revoke all on function public.v2_online_payment_status_by_key(uuid, text) from public, anon, authenticated;
grant execute on function public.v2_online_payment_status_by_key(uuid, text) to service_role;

create or replace function private.liga_de_pago(p_token text)
returns app.payment_links language sql stable security definer set search_path to '' as $$
  select l.* from app.payment_links l
   where l.token_hash = encode(extensions.digest(btrim(coalesce(p_token, '')), 'sha256'), 'hex')
     and l.revoked_at is null and l.expires_at > now()
   limit 1
$$;
revoke all on function private.liga_de_pago(text) from public, anon, authenticated;

create or replace function public.v2_payment_link_create(player_id uuid)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_org uuid; v_token text;
begin
  select p.organization_id into v_org from app.players p where p.id = $1;
  if v_org is null or not private.has_any_module_access(v_org, array['billing', 'taquilla'], false) then raise exception 'Not authorized'; end if;
  if not private.cobra_en_linea(v_org) then return jsonb_build_object('enabled', false); end if;
  v_token := translate(encode(extensions.gen_random_bytes(18), 'base64'), '+/', '-_');
  insert into app.payment_links(organization_id, player_id, token_hash, created_by_user_id)
  values (v_org, $1, encode(extensions.digest(v_token, 'sha256'), 'hex'), (select auth.uid()));
  return jsonb_build_object('enabled', true, 'token', v_token, 'path', '/pagar/?t=' || v_token);
end $$;
revoke all on function public.v2_payment_link_create(uuid) from public, anon;
grant execute on function public.v2_payment_link_create(uuid) to authenticated;

create or replace function public.v2_public_payment_link(token text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare l app.payment_links%rowtype; v_cargos jsonb; v_total numeric; v_nombre text;
begin
  perform private.enforce_public_rate_limit('payment_link', 60, interval '1 hour');
  l := private.liga_de_pago(token);
  if l.id is null then return jsonb_build_object('ok', false, 'motivo', 'vencida'); end if;
  update app.payment_links set last_opened_at = now(), opens = opens + 1 where id = l.id;
  if not private.cobra_en_linea(l.organization_id) then
    return jsonb_build_object('ok', false, 'motivo', 'apagado', 'club', private.pago_en_linea_club(l.organization_id));
  end if;
  select split_part(btrim(coalesce(first_name, '')), ' ', 1) into v_nombre from app.players where id = l.player_id;
  v_cargos := private.pago_en_linea_cargos(l.player_id, l.organization_id);
  select round(coalesce(sum((c->>'amount')::numeric), 0) - private.pago_en_linea_credito(l.player_id, l.organization_id), 2)
    into v_total from jsonb_array_elements(v_cargos) c;
  return jsonb_build_object('ok', true, 'club', private.pago_en_linea_club(l.organization_id), 'tanner', nullif(v_nombre, ''),
    'total', greatest(v_total, 0),
    'cargos', (select coalesce(jsonb_agg(jsonb_build_object('chargeId', c->>'chargeId', 'label', c->>'label', 'amount', (c->>'amount')::numeric)), '[]'::jsonb)
                 from jsonb_array_elements(v_cargos) c));
end $$;
revoke all on function public.v2_public_payment_link(text) from public;
grant execute on function public.v2_public_payment_link(text) to anon, authenticated;

create or replace function public.v2_payment_link_start(token text, charge_ids uuid[] default null)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare l app.payment_links%rowtype; v_lineas jsonb; v_monto numeric; v_id uuid; v_nombre text; v_titulo text; g record;
begin
  l := private.liga_de_pago(token);
  if l.id is null then raise exception 'Esta liga ya venció. Pide una nueva al club.'; end if;
  if not private.cobra_en_linea(l.organization_id) then raise exception 'El club todavía no cobra en línea. Paga por transferencia.'; end if;
  perform pg_advisory_xact_lock(hashtext('pago_en_linea_cuenta:' || l.player_id::text));
  perform private.pago_en_linea_freno(null, l.player_id);
  v_lineas := private.pago_en_linea_lineas(l.player_id, l.organization_id, charge_ids);
  select round(coalesce(sum((x->>'amount')::numeric), 0), 2) into v_monto from jsonb_array_elements(v_lineas) x;
  if v_monto <= 0.004 then raise exception 'No hay saldo pendiente'; end if;
  insert into app.online_payments(organization_id, kind, player_id, amount, lines, link_id)
  values (l.organization_id, 'cuenta', l.player_id, v_monto, v_lineas, l.id) returning id into v_id;
  select split_part(btrim(coalesce(first_name, '')), ' ', 1) into v_nombre from app.players where id = l.player_id;
  v_titulo := case when jsonb_array_length(v_lineas) = 1 then (v_lineas->0->>'label') else jsonb_array_length(v_lineas) || ' conceptos' end
              || ' · ' || coalesce(nullif(v_nombre, ''), 'Tanner');
  select gu.first_name, gu.email into g from app.player_guardians pg join app.guardians gu on gu.id = pg.guardian_id
   where pg.player_id = l.player_id order by pg.receives_billing desc nulls last, pg.is_primary desc nulls last limit 1;
  return jsonb_build_object('id', v_id, 'organizationId', l.organization_id, 'kind', 'cuenta', 'title', v_titulo, 'amount', v_monto,
    'lines', v_lineas, 'club', private.pago_en_linea_club(l.organization_id),
    'customerName', nullif(btrim(coalesce(g.first_name, '')), ''), 'customerEmail', nullif(btrim(coalesce(g.email, '')), ''));
end $$;
revoke all on function public.v2_payment_link_start(text, uuid[]) from public, anon, authenticated;
grant execute on function public.v2_payment_link_start(text, uuid[]) to service_role;;
