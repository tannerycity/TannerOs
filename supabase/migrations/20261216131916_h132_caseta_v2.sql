-- h132 (16/12/2026): Caseta v2.
--
-- Mich, como tester: «ese link lo pueden tener 2, 3 o más personas… ¿qué tal
-- si una no trae placa? ¿o está multada? ¿se puede escanear el QR de cada papá?»
--
-- 1. LINKS POR PERSONA. Cada persona de la caseta tiene su propio link con su
--    nombre. Se apaga uno sin tumbar a los demás, y la bitácora dice quién
--    revisó cada auto. Máximo 10 links activos por club.
-- 2. PLACA O FOLIO en el mismo campo. Si el auto no trae placa (o no se lee),
--    se busca por el folio del gafete físico: «TC012» o sólo «12».
-- 3. ESCANEAR EL QR del gafete del papá desde la misma caseta. El QR lleva el
--    verify_token del gafete (h117); sólo cuenta si es del mismo club.
-- 4. BLOQUEADO con motivo (multa, veto). Lo pone el staff desde la ficha del
--    auto; en la caseta sale en rojo con el motivo, aunque el gafete esté
--    pagado. El QR del papá (/gafete/) deja de decir «Puede entrar».
--
-- Igual que h131: una consulta a la vez, nunca una lista ni nombres de niños,
-- 30 consultas por minuto por link, todo en bitácora.
--
-- Compatibilidad: v2_caseta_link / _nuevo / _apagar (h131) siguen vivas para
-- la pantalla anterior mientras se publica la nueva.
--
-- REVERSIBLE: drop de las funciones nuevas, de las 3 columnas blocked_* y de
-- la columna nombre; recrear el índice único parking_gate_keys_una_activa
-- (antes, dejar un solo link activo por club).

-- 1. Links por persona ------------------------------------------------------
alter table app.parking_gate_keys add column if not exists nombre text;
drop index if exists app.parking_gate_keys_una_activa;
create index if not exists parking_gate_keys_activas
  on app.parking_gate_keys(organization_id) where revoked_at is null;

-- 4. Bloqueado --------------------------------------------------------------
alter table app.parking_passes
  add column if not exists blocked_at timestamptz,
  add column if not exists blocked_reason text,
  add column if not exists blocked_by_user_id uuid;

-- La consulta de la caseta (placa, folio o QR) ------------------------------
create or replace function private.caseta_consulta(p_token text, p_texto text, p_gafete text)
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog', 'app', 'public', 'private', 'extensions'
as $function$
declare
  k app.parking_gate_keys; o public.organizations; pp app.parking_passes;
  v_hoy date := (now() at time zone 'America/Mexico_City')::date;
  v_norm text; v_num text; v_por text; v_debe numeric; v_estado text; v_info jsonb;
begin
  if coalesce(p_token, '') !~ '^[A-Za-z0-9_-]{16,64}$' then return jsonb_build_object('estado', 'link_no_valido'); end if;
  select * into k from app.parking_gate_keys
   where token = p_token and revoked_at is null and expires_on >= v_hoy;
  if not found then return jsonb_build_object('estado', 'link_no_valido'); end if;
  select * into o from public.organizations where id = k.organization_id;
  v_info := jsonb_build_object('club', o.name, 'marca', private.normalized_branding(o.id), 'quien', k.nombre);

  if nullif(btrim(coalesce(p_texto, '')), '') is null and nullif(btrim(coalesce(p_gafete, '')), '') is null then
    return v_info || jsonb_build_object('estado', 'listo');
  end if;

  if (select count(*) from app.parking_gate_lookups
       where key_id = k.id and at > now() - interval '1 minute') >= 30 then
    return v_info || jsonb_build_object('estado', 'espera');
  end if;

  if nullif(btrim(coalesce(p_gafete, '')), '') is not null then
    -- QR del gafete: sólo el token, y sólo del mismo club.
    v_por := 'qr';
    if p_gafete !~ '^[A-Za-z0-9_-]{16,64}$' then
      v_estado := 'qr_no_valido';
    else
      select * into pp from app.parking_passes
       where verify_token = p_gafete and organization_id = k.organization_id;
      if pp.id is null then v_estado := 'qr_no_valido'; end if;
    end if;
    v_norm := coalesce(app.normalize_plate(pp.vehicle_plate), 'QR');
  else
    v_norm := app.normalize_plate(left(p_texto, 20));
    if v_norm ~ '^[0-9]{1,5}$' then
      -- Sólo números: es el folio («12» = TC012).
      v_por := 'folio';
      v_num := coalesce(nullif(ltrim(v_norm, '0'), ''), '0');
    elsif length(coalesce(v_norm, '')) < 4 then
      return v_info || jsonb_build_object('estado', 'placa_corta');
    else
      v_por := 'placa';
    end if;

    -- El mejor gafete: primero un bloqueo, luego el vigente, luego el pendiente.
    select p.* into pp
      from app.parking_passes p
      left join app.charge_balances cb on cb.id = p.charge_id
     where p.organization_id = k.organization_id
       and p.status in ('requested', 'approved', 'issued')
       and (p.expires_on is null or p.expires_on >= v_hoy)
       and case when v_por = 'folio'
                then coalesce(nullif(ltrim(regexp_replace(coalesce(p.folio, ''), '[^0-9]', '', 'g'), '0'), ''), '0') = v_num
                     and coalesce(p.folio, '') <> ''
                else app.normalize_plate(p.vehicle_plate) = v_norm end
     order by (p.blocked_at is not null) desc,
              (p.status in ('approved', 'issued') and (p.is_courtesy or coalesce(cb.balance_due, 0) <= 0.004)) desc,
              p.issued_at desc nulls last, p.requested_at desc
     limit 1;

    -- Placa que no aparece: puede ser el folio escrito con letras («TC012»).
    if pp.id is null and v_por = 'placa' then
      select p.* into pp from app.parking_passes p
       where p.organization_id = k.organization_id
         and p.status in ('requested', 'approved', 'issued')
         and (p.expires_on is null or p.expires_on >= v_hoy)
         and app.normalize_plate(p.folio) = v_norm
       limit 1;
      if pp.id is not null then v_por := 'folio'; end if;
    end if;
  end if;

  if v_estado is null then
    if pp.id is null then
      v_estado := 'sin_gafete';
    elsif pp.blocked_at is not null then
      v_estado := 'bloqueado';
    elsif pp.status in ('revoked', 'lost', 'rejected', 'expired')
       or (pp.expires_on is not null and pp.expires_on < v_hoy) then
      v_estado := 'sin_gafete';
    else
      v_debe := coalesce((select cb.balance_due from app.charge_balances cb where cb.id = pp.charge_id), 0);
      v_estado := case when pp.status in ('approved', 'issued') and (pp.is_courtesy or v_debe <= 0.004)
                       then 'puede_entrar'
                       when pp.status = 'requested' or v_debe > 0.004 then 'falta_pagar'
                       else 'sin_gafete' end;
    end if;
  end if;

  insert into app.parking_gate_lookups(key_id, organization_id, plate_norm, result)
  values (k.id, k.organization_id, left(coalesce(v_norm, '?'), 20), v_estado);

  v_info := v_info || jsonb_build_object('por', v_por);
  if v_estado = 'puede_entrar' then
    return v_info || jsonb_build_object('estado', v_estado, 'placas', pp.vehicle_plate,
      'vehiculo', pp.vehicle_desc, 'folio', pp.folio, 'tipo', pp.pass_type, 'vence', pp.expires_on);
  elsif v_estado = 'bloqueado' then
    return v_info || jsonb_build_object('estado', v_estado, 'placas', pp.vehicle_plate,
      'folio', pp.folio, 'motivo', coalesce(nullif(btrim(pp.blocked_reason), ''), 'Bloqueado por el club'));
  elsif v_estado = 'falta_pagar' then
    return v_info || jsonb_build_object('estado', v_estado, 'placas', pp.vehicle_plate);
  elsif v_estado = 'qr_no_valido' then
    return v_info || jsonb_build_object('estado', v_estado);
  end if;
  return v_info || jsonb_build_object('estado', v_estado,
    'placas', case when v_por = 'qr' then null else upper(btrim(left(p_texto, 20))) end);
end
$function$;

-- La firma de h131 sigue igual (la usa v2_public_caseta).
create or replace function private.query_caseta(p_token text, p_plate text)
returns jsonb
language sql
security definer
set search_path to 'pg_catalog', 'private'
as $function$ select private.caseta_consulta(p_token, p_plate, null) $function$;

create or replace function public.v2_public_caseta_qr(token text, gafete text)
returns jsonb
language sql
security definer
set search_path to 'pg_catalog', 'private'
as $function$ select private.caseta_consulta(token, null, gafete) $function$;

-- Los links por persona (staff) ---------------------------------------------
create or replace function private.caseta_links(p_organization_id uuid)
returns jsonb
language sql
stable security definer
set search_path to 'pg_catalog', 'app', 'private', 'public'
as $function$
  select jsonb_build_object(
    'links', coalesce((select jsonb_agg(jsonb_build_object(
        'id', k.id, 'nombre', coalesce(nullif(btrim(k.nombre), ''), 'Caseta'),
        'token', k.token, 'created_at', k.created_at, 'expires_on', k.expires_on,
        'consultas_hoy', (select count(*) from app.parking_gate_lookups l where l.key_id = k.id
                            and (l.at at time zone 'America/Mexico_City')::date = (now() at time zone 'America/Mexico_City')::date),
        'ultima_consulta', (select max(l.at) from app.parking_gate_lookups l where l.key_id = k.id))
        order by k.created_at)
      from app.parking_gate_keys k
     where k.organization_id = p_organization_id and k.revoked_at is null
       and k.expires_on >= (now() at time zone 'America/Mexico_City')::date), '[]'::jsonb),
    'consultas', coalesce((select jsonb_agg(x order by (x->>'at') desc) from (
        select jsonb_build_object('at', l.at, 'placa', l.plate_norm, 'resultado', l.result,
               'quien', coalesce(nullif(btrim(k.nombre), ''), 'Caseta')) x
          from app.parking_gate_lookups l join app.parking_gate_keys k on k.id = l.key_id
         where l.organization_id = p_organization_id
         order by l.at desc limit 20) t), '[]'::jsonb))
$function$;

create or replace function public.v2_caseta_links(organization_id uuid)
returns jsonb
language plpgsql
stable security definer
set search_path to 'pg_catalog', 'private'
as $function$
begin
  if not private.has_any_module_access(organization_id, array['estacionamiento','billing','accounting'], false)
    then raise exception 'Not authorized'; end if;
  return private.caseta_links(organization_id);
end
$function$;

create or replace function public.v2_caseta_link_crear(organization_id uuid, nombre text)
returns jsonb
language plpgsql
volatile security definer
set search_path to 'pg_catalog', 'app', 'private'
as $function$
declare v_org uuid := organization_id; v_nombre text := left(btrim(coalesce(nombre, '')), 40);
begin
  if not private.has_any_module_access(v_org, array['estacionamiento','billing','accounting'], true)
    then raise exception 'Not authorized'; end if;
  if v_nombre = '' then raise exception 'Escribe el nombre de quien va a usar el link'; end if;
  if (select count(*) from app.parking_gate_keys k where k.organization_id = v_org and k.revoked_at is null
        and k.expires_on >= (now() at time zone 'America/Mexico_City')::date) >= 10 then
    raise exception 'Ya hay 10 links activos; apaga uno antes de crear otro';
  end if;
  insert into app.parking_gate_keys(organization_id, expires_on, nombre)
  values (v_org, make_date(app.parking_season(), 12, 31), v_nombre);
  return private.caseta_links(v_org);
end
$function$;

-- Cambiar el link de UNA persona (se le filtró, cambió de celular).
create or replace function public.v2_caseta_link_renovar(organization_id uuid, link_id uuid)
returns jsonb
language plpgsql
volatile security definer
set search_path to 'pg_catalog', 'app', 'private'
as $function$
declare v_org uuid := organization_id; v_nombre text;
begin
  if not private.has_any_module_access(v_org, array['estacionamiento','billing','accounting'], true)
    then raise exception 'Not authorized'; end if;
  update app.parking_gate_keys k set revoked_at = now(), revoked_by_user_id = auth.uid()
   where k.id = link_id and k.organization_id = v_org and k.revoked_at is null
  returning k.nombre into v_nombre;
  if not found then raise exception 'Ese link ya no está activo'; end if;
  insert into app.parking_gate_keys(organization_id, expires_on, nombre)
  values (v_org, make_date(app.parking_season(), 12, 31), v_nombre);
  return private.caseta_links(v_org);
end
$function$;

create or replace function public.v2_caseta_link_quitar(organization_id uuid, link_id uuid)
returns jsonb
language plpgsql
volatile security definer
set search_path to 'pg_catalog', 'app', 'private'
as $function$
declare v_org uuid := organization_id;
begin
  if not private.has_any_module_access(v_org, array['estacionamiento','billing','accounting'], true)
    then raise exception 'Not authorized'; end if;
  update app.parking_gate_keys k set revoked_at = now(), revoked_by_user_id = auth.uid()
   where k.id = link_id and k.organization_id = v_org and k.revoked_at is null;
  return private.caseta_links(v_org);
end
$function$;

-- Bloquear / desbloquear un gafete (staff) ----------------------------------
create or replace function public.v2_parking_bloquear(organization_id uuid, pass_id uuid, motivo text)
returns void
language plpgsql
volatile security definer
set search_path to 'pg_catalog', 'app', 'private'
as $function$
declare v_org uuid := organization_id; v_motivo text := left(btrim(coalesce(motivo, '')), 120);
begin
  if not private.has_any_module_access(v_org, array['estacionamiento','billing','accounting'], true)
    then raise exception 'Not authorized'; end if;
  if v_motivo = '' then raise exception 'Escribe el motivo del bloqueo'; end if;
  update app.parking_passes p set blocked_at = now(), blocked_reason = v_motivo, blocked_by_user_id = auth.uid()
   where p.id = pass_id and p.organization_id = v_org;
  if not found then raise exception 'Gafete no encontrado'; end if;
  perform app.log_parking_event(pass_id, 'bloqueado', 'staff', v_motivo, '{}'::jsonb);
end
$function$;

create or replace function public.v2_parking_desbloquear(organization_id uuid, pass_id uuid)
returns void
language plpgsql
volatile security definer
set search_path to 'pg_catalog', 'app', 'private'
as $function$
declare v_org uuid := organization_id; v_antes text;
begin
  if not private.has_any_module_access(v_org, array['estacionamiento','billing','accounting'], true)
    then raise exception 'Not authorized'; end if;
  select p.blocked_reason into v_antes from app.parking_passes p
   where p.id = pass_id and p.organization_id = v_org and p.blocked_at is not null;
  if not found then return; end if;
  update app.parking_passes p set blocked_at = null, blocked_reason = null, blocked_by_user_id = null
   where p.id = pass_id and p.organization_id = v_org;
  perform app.log_parking_event(pass_id, 'desbloqueado', 'staff', null, jsonb_build_object('motivo_anterior', v_antes));
end
$function$;

-- El padrón y la ficha exponen el bloqueo -----------------------------------
create or replace function private.query_parking_passes(p_organization_id uuid, p_status text DEFAULT NULL::text)
returns jsonb
language plpgsql
stable security definer
set search_path to 'pg_catalog', 'app', 'private'
as $function$
begin
  if not private.has_any_module_access(p_organization_id, array['estacionamiento', 'players','billing','accounting'], false)
    then raise exception 'Not authorized'; end if;
  return jsonb_build_object(
    'price', app.parking_pass_price(),
    'prices', jsonb_build_object('tanner', app.parking_pass_price('tanner'), 'vip', app.parking_pass_price('vip')),
    'season', app.parking_season(),
    'summary', (select jsonb_build_object(
        'requested', count(*) filter (where status='requested'),
        'approved',  count(*) filter (where status='approved'),
        'issued',    count(*) filter (where status='issued'),
        'bloqueados', count(*) filter (where blocked_at is not null and status in ('requested','approved','issued')),
        'cortesias', count(*) filter (where is_courtesy and status in ('approved','issued')),
        -- Ingreso que el club decidió no cobrar. Se mide, no se esconde.
        'cortesia_valor', coalesce(count(*) filter (where is_courtesy and status in ('approved','issued')),0)
                          * app.parking_pass_price(),
        'por_cobrar', coalesce(sum(coalesce((select cb.balance_due from app.charge_balances cb where cb.id=pp.charge_id),0))
                      filter (where status in ('approved','issued')),0))
      from app.parking_passes pp
      where pp.organization_id=p_organization_id and pp.season=app.parking_season()),
    'passes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', pp.id, 'folio', pp.folio, 'status', pp.status, 'season', pp.season,
        'plate', pp.vehicle_plate, 'vehicle', pp.vehicle_desc, 'price', pp.price,
        'expires_on', pp.expires_on, 'requested_at', pp.requested_at, 'issued_at', pp.issued_at,
        'close_reason', pp.close_reason, 'notes', pp.notes,
        'holder_kind', pp.holder_kind, 'pass_type', pp.pass_type, 'is_courtesy', pp.is_courtesy, 'courtesy_reason', pp.courtesy_reason,
        'blocked_at', pp.blocked_at, 'blocked_reason', pp.blocked_reason,
        'player_id', pp.player_id,
        'holder', coalesce(concat_ws(' ', pl.first_name, pl.last_name), pp.holder_name),
        'category', pl.category,
        'guardian', concat_ws(' ', nullif(btrim(g.first_name),''), nullif(btrim(g.last_name),'')),
        'guardian_phone', coalesce(g.phone, pp.holder_phone),
        'balance', coalesce((select cb.balance_due from app.charge_balances cb where cb.id=pp.charge_id),0))
        order by case pp.status when 'requested' then 0 when 'approved' then 1 else 2 end,
                 pp.requested_at desc)
      from app.parking_passes pp
      left join app.players pl on pl.id=pp.player_id
      left join app.guardians g on g.id=pp.guardian_id
      where pp.organization_id=p_organization_id
        and (p_status is null or pp.status=p_status)), '[]'::jsonb));
end $function$;

create or replace function private.query_parking_pass_detail(p_organization_id uuid, p_pass_id uuid)
returns jsonb
language plpgsql
stable security definer
set search_path to 'pg_catalog', 'app', 'private'
as $function$
begin
  if not private.has_any_module_access(p_organization_id, array['estacionamiento', 'players','billing','accounting'], false)
    then raise exception 'Not authorized'; end if;
  return (select jsonb_build_object(
    'id', pp.id, 'folio', pp.folio, 'status', pp.status, 'season', pp.season,
    'plate', pp.vehicle_plate, 'vehicle', pp.vehicle_desc, 'price', pp.price,
    'expires_on', pp.expires_on, 'close_reason', pp.close_reason, 'notes', pp.notes,
    'holder_kind', pp.holder_kind, 'pass_type', pp.pass_type, 'is_courtesy', pp.is_courtesy, 'courtesy_reason', pp.courtesy_reason,
    'blocked_at', pp.blocked_at, 'blocked_reason', pp.blocked_reason,
    'blocked_by', coalesce((select pr.display_name from public.profiles pr where pr.user_id=pp.blocked_by_user_id),''),
    'player_id', pp.player_id,
    'holder', coalesce(concat_ws(' ', pl.first_name, pl.last_name), pp.holder_name),
    'holder_phone', coalesce(g.phone, pp.holder_phone),
    'guardian', concat_ws(' ', nullif(btrim(g.first_name),''), nullif(btrim(g.last_name),'')),
    'granted_by', coalesce((select pr.display_name from public.profiles pr where pr.user_id=pp.granted_by_user_id),''),
    'balance', coalesce((select cb.balance_due from app.charge_balances cb where cb.id=pp.charge_id),0),
    'events', coalesce((select jsonb_agg(jsonb_build_object(
        'event', e.event, 'actor_kind', e.actor_kind, 'note', e.note,
        'payload', e.payload, 'at', e.created_at,
        'actor', coalesce((select pr.display_name from public.profiles pr where pr.user_id=e.actor_user_id),''))
        order by e.created_at desc)
      from app.parking_pass_events e where e.pass_id=pp.id), '[]'::jsonb))
    from app.parking_passes pp
    left join app.players pl on pl.id=pp.player_id
    left join app.guardians g on g.id=pp.guardian_id
    where pp.id=p_pass_id and pp.organization_id=p_organization_id);
end $function$;

-- El QR del papá (/gafete/) ya no dice «vigente» si está bloqueado.
create or replace function private.query_gafete_publico(p_token text)
returns jsonb
language plpgsql
stable security definer
set search_path to 'pg_catalog', 'app', 'public', 'private'
as $function$
declare pp app.parking_passes; o public.organizations; v_debe numeric; v_estado text;
begin
  if coalesce(p_token, '') !~ '^[A-Za-z0-9_-]{16,64}$' then return jsonb_build_object('estado', 'no_valido'); end if;
  select * into pp from app.parking_passes where verify_token = p_token;
  if not found then return jsonb_build_object('estado', 'no_valido'); end if;
  select * into o from public.organizations where id = pp.organization_id;
  v_debe := coalesce((select cb.balance_due from app.charge_balances cb where cb.id = pp.charge_id), 0);
  v_estado := case
    when pp.status in ('revoked', 'lost', 'rejected', 'expired')
      or (pp.expires_on is not null and pp.expires_on < (now() at time zone 'America/Mexico_City')::date) then 'vencido'
    -- Bloqueado (multa, veto): no se dice por qué en la liga pública.
    when pp.blocked_at is not null then 'no_disponible'
    -- Autorizado o entregado y pagado (o de cortesía): el pase del celular ya
    -- sirve para entrar, aunque todavía no recoja el físico.
    when pp.status in ('approved', 'issued') and (pp.is_courtesy or v_debe <= 0.004) then 'vigente'
    else 'no_disponible'
  end;
  if v_estado = 'vencido' then
    return jsonb_build_object('estado', v_estado, 'club', o.name, 'marca', private.normalized_branding(o.id));
  end if;
  return jsonb_build_object(
    'estado', v_estado, 'club', o.name, 'marca', private.normalized_branding(o.id),
    'placas', pp.vehicle_plate, 'vehiculo', pp.vehicle_desc, 'folio', pp.folio,
    'temporada', pp.season, 'vence', pp.expires_on, 'cortesia', pp.is_courtesy);
end
$function$;

-- Permisos ------------------------------------------------------------------
revoke all on function private.caseta_consulta(text, text, text), private.caseta_links(uuid) from public, anon, authenticated;
revoke all on function private.query_caseta(text, text) from public, anon, authenticated;
revoke all on function public.v2_public_caseta_qr(text, text) from public;
grant execute on function public.v2_public_caseta_qr(text, text) to anon, authenticated;
revoke all on function public.v2_caseta_links(uuid), public.v2_caseta_link_crear(uuid, text),
  public.v2_caseta_link_renovar(uuid, uuid), public.v2_caseta_link_quitar(uuid, uuid),
  public.v2_parking_bloquear(uuid, uuid, text), public.v2_parking_desbloquear(uuid, uuid) from public, anon;
grant execute on function public.v2_caseta_links(uuid), public.v2_caseta_link_crear(uuid, text),
  public.v2_caseta_link_renovar(uuid, uuid), public.v2_caseta_link_quitar(uuid, uuid),
  public.v2_parking_bloquear(uuid, uuid, text), public.v2_parking_desbloquear(uuid, uuid) to authenticated;
;
