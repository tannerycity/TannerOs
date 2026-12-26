-- h131 (15/12/2026): la Caseta en vivo, un link sin cuenta para la entrada.
--
-- Mich: "el link que enviamos, todo el mundo lo puede ver… ¿qué tendría que
-- hacer para eso?". La lista por WhatsApp es una foto fija: si alguien paga a
-- las 10, hay que mandarla otra vez. Ahora el de la caseta abre un link, escribe
-- la placa y ve un color, siempre al día.
--
-- REGLAS DE SEGURIDAD:
--   · La llave es aleatoria (16 bytes) y va después de # en /caseta/#<llave>:
--     nunca viaja en la URL que ve un servidor web.
--   · Sólo consulta UNA placa a la vez. Nunca regresa la lista, ni nombres, ni
--     teléfonos, ni cuánto se debe. Si el link se filtra, lo peor que pueden
--     hacer es preguntar placas una por una.
--   · Máximo 30 consultas por minuto por llave (la caseta real hace pocas).
--   · Hay UNA llave activa por club. «Cambiar link» apaga la anterior al
--     instante; también vence sola al fin de la temporada.
--   · Cada consulta queda en bitácora (placa normalizada, resultado y hora).
--   · Las tablas no tienen políticas: sólo se tocan por estas funciones.
--
-- Vigente = la misma regla del gafete con QR (h117): autorizado o entregado,
-- pagado o de cortesía (incluye «Incluido en su inscripción») y sin vencer.
--
-- REVERSIBLE: drop de las 4 funciones públicas, las 2 privadas y las 2 tablas.

create table if not exists app.parking_gate_keys (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  token text not null unique
    default rtrim(translate(encode(extensions.gen_random_bytes(16), 'base64'), '+/', '-_'), '='),
  expires_on date not null,
  created_by_user_id uuid default auth.uid(),
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  revoked_by_user_id uuid
);
create unique index if not exists parking_gate_keys_una_activa
  on app.parking_gate_keys(organization_id) where revoked_at is null;
alter table app.parking_gate_keys enable row level security;

create table if not exists app.parking_gate_lookups (
  id bigserial primary key,
  key_id uuid not null references app.parking_gate_keys(id) on delete cascade,
  organization_id uuid not null,
  plate_norm text,
  result text not null,
  at timestamptz not null default now()
);
create index if not exists parking_gate_lookups_por_llave on app.parking_gate_lookups(key_id, at desc);
alter table app.parking_gate_lookups enable row level security;

revoke all on app.parking_gate_keys, app.parking_gate_lookups from public, anon, authenticated;

-- La consulta de la caseta.
create or replace function private.query_caseta(p_token text, p_plate text)
returns jsonb
language plpgsql
volatile security definer
set search_path to 'pg_catalog', 'app', 'public', 'private', 'extensions'
as $function$
declare
  k app.parking_gate_keys; o public.organizations; pp app.parking_passes;
  v_hoy date := (now() at time zone 'America/Mexico_City')::date;
  v_norm text; v_debe numeric; v_estado text; v_info jsonb;
begin
  if coalesce(p_token, '') !~ '^[A-Za-z0-9_-]{16,64}$' then return jsonb_build_object('estado', 'link_no_valido'); end if;
  select * into k from app.parking_gate_keys
   where token = p_token and revoked_at is null and expires_on >= v_hoy;
  if not found then return jsonb_build_object('estado', 'link_no_valido'); end if;
  select * into o from public.organizations where id = k.organization_id;
  v_info := jsonb_build_object('club', o.name, 'marca', private.normalized_branding(o.id));

  -- Sin placa: sólo abre la pantalla (nombre y colores del club).
  if nullif(btrim(coalesce(p_plate, '')), '') is null then
    return v_info || jsonb_build_object('estado', 'listo');
  end if;

  if (select count(*) from app.parking_gate_lookups
       where key_id = k.id and at > now() - interval '1 minute') >= 30 then
    return v_info || jsonb_build_object('estado', 'espera');
  end if;

  v_norm := app.normalize_plate(left(p_plate, 20));
  if length(coalesce(v_norm, '')) < 4 then
    return v_info || jsonb_build_object('estado', 'placa_corta');
  end if;

  -- El mejor gafete de esa placa: primero el vigente, luego el pendiente.
  select p.* into pp
    from app.parking_passes p
    left join app.charge_balances cb on cb.id = p.charge_id
   where p.organization_id = k.organization_id
     and app.normalize_plate(p.vehicle_plate) = v_norm
     and p.status in ('requested', 'approved', 'issued')
     and (p.expires_on is null or p.expires_on >= v_hoy)
   order by (p.status in ('approved', 'issued') and (p.is_courtesy or coalesce(cb.balance_due, 0) <= 0.004)) desc,
            p.issued_at desc nulls last, p.requested_at desc
   limit 1;

  if pp.id is null then
    v_estado := 'sin_gafete';
  else
    v_debe := coalesce((select cb.balance_due from app.charge_balances cb where cb.id = pp.charge_id), 0);
    v_estado := case when pp.status in ('approved', 'issued') and (pp.is_courtesy or v_debe <= 0.004)
                     then 'puede_entrar' else 'falta_pagar' end;
  end if;

  insert into app.parking_gate_lookups(key_id, organization_id, plate_norm, result)
  values (k.id, k.organization_id, v_norm, v_estado);

  if v_estado = 'puede_entrar' then
    return v_info || jsonb_build_object('estado', v_estado, 'placas', pp.vehicle_plate,
      'vehiculo', pp.vehicle_desc, 'folio', pp.folio, 'tipo', pp.pass_type, 'vence', pp.expires_on);
  elsif v_estado = 'falta_pagar' then
    return v_info || jsonb_build_object('estado', v_estado, 'placas', pp.vehicle_plate);
  end if;
  return v_info || jsonb_build_object('estado', v_estado, 'placas', upper(btrim(left(p_plate, 20))));
end
$function$;

create or replace function public.v2_caseta(token text, placa text default null)
returns jsonb
language sql
volatile security definer
set search_path to 'pg_catalog', 'private'
as $function$ select private.query_caseta(token, placa) $function$;

revoke all on function private.query_caseta(text, text) from public, anon, authenticated;
revoke all on function public.v2_caseta(text, text) from public;
grant execute on function public.v2_caseta(text, text) to anon, authenticated;

-- Para el staff: ver, crear (cambiar) y apagar el link de la caseta.
create or replace function private.caseta_link_estado(p_organization_id uuid)
returns jsonb
language sql
stable security definer
set search_path to 'pg_catalog', 'app', 'private'
as $function$
  select case when k.id is null then null else jsonb_build_object(
    'token', k.token, 'created_at', k.created_at, 'expires_on', k.expires_on,
    'consultas_hoy', (select count(*) from app.parking_gate_lookups l where l.key_id = k.id
                        and (l.at at time zone 'America/Mexico_City')::date = (now() at time zone 'America/Mexico_City')::date),
    'ultima_consulta', (select max(l.at) from app.parking_gate_lookups l where l.key_id = k.id)) end
  from (select 1) x
  left join app.parking_gate_keys k on k.organization_id = p_organization_id and k.revoked_at is null
       and k.expires_on >= (now() at time zone 'America/Mexico_City')::date
$function$;

create or replace function public.v2_caseta_link(organization_id uuid)
returns jsonb
language plpgsql
stable security definer
set search_path to 'pg_catalog', 'private'
as $function$
begin
  if not private.has_any_module_access(organization_id, array['estacionamiento','billing','accounting'], false)
    then raise exception 'Not authorized'; end if;
  return private.caseta_link_estado(organization_id);
end
$function$;

create or replace function public.v2_caseta_link_nuevo(organization_id uuid)
returns jsonb
language plpgsql
volatile security definer
set search_path to 'pg_catalog', 'app', 'private'
as $function$
declare v_org uuid := organization_id;
begin
  if not private.has_any_module_access(v_org, array['estacionamiento','billing','accounting'], true)
    then raise exception 'Not authorized'; end if;
  update app.parking_gate_keys set revoked_at = now(), revoked_by_user_id = auth.uid()
   where parking_gate_keys.organization_id = v_org and revoked_at is null;
  insert into app.parking_gate_keys(organization_id, expires_on)
  values (v_org, make_date(app.parking_season(), 12, 31));
  return private.caseta_link_estado(v_org);
end
$function$;

create or replace function public.v2_caseta_link_apagar(organization_id uuid)
returns jsonb
language plpgsql
volatile security definer
set search_path to 'pg_catalog', 'app', 'private'
as $function$
declare v_org uuid := organization_id;
begin
  if not private.has_any_module_access(v_org, array['estacionamiento','billing','accounting'], true)
    then raise exception 'Not authorized'; end if;
  update app.parking_gate_keys set revoked_at = now(), revoked_by_user_id = auth.uid()
   where parking_gate_keys.organization_id = v_org and revoked_at is null;
  return null;
end
$function$;

revoke all on function private.caseta_link_estado(uuid) from public, anon, authenticated;
revoke all on function public.v2_caseta_link(uuid), public.v2_caseta_link_nuevo(uuid), public.v2_caseta_link_apagar(uuid) from public, anon;
grant execute on function public.v2_caseta_link(uuid), public.v2_caseta_link_nuevo(uuid), public.v2_caseta_link_apagar(uuid) to authenticated;;
