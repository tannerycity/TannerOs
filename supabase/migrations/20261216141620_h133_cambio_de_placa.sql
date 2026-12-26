-- h133 (16/12/2026): cambio de placa o de auto, fácil y seguro.
--
-- Mich: «que sea bien fácil para el papá avisar en su portal "cambié de coche o
-- de placa"… y para mí editarlo súper fácil… y que haya una regla: que lo
-- tengan que cambiar mínimo 2 horas antes, porque si no entran y a los 15
-- minutos lo cambian».
--
-- REGLAS:
--   · Papá (portal): la placa nueva se ACTIVA 2 HORAS después de guardarla.
--     Mientras, sigue valiendo la anterior y la nueva sale en la caseta como
--     «todavía no · se activa a las …». Así un gafete no sirve para dos autos
--     el mismo rato.
--   · Un cambio de placa por semana desde el portal (el club puede hacer más).
--   · Si el gafete está «en revisión» (requested) no da acceso todavía: el
--     cambio aplica al momento. Cambiar sólo la descripción del auto también.
--   · Staff: edita placa y auto AL MOMENTO (bitácora con su nombre). También
--     puede aplicar ya o cancelar el cambio que pidió una familia.
--   · Una placa no puede estar en dos gafetes vivos (ni pendiente en otro).
--   · pg_cron aplica los cambios vencidos cada 5 min; la caseta, además, los
--     aplica en cada consulta (nunca llega tarde a la puerta).
--
-- REVERSIBLE: cron.unschedule('tanneros-cambios-de-placa'); drop de las
-- funciones nuevas y de las 4 columnas pending_*; recrear caseta_consulta,
-- query_parking_passes, query_parking_pass_detail (h132) y portal_parking.

alter table app.parking_passes
  add column if not exists pending_plate text,
  add column if not exists pending_vehicle text,
  add column if not exists pending_at timestamptz,
  add column if not exists pending_requested_at timestamptz;

-- Una placa ocupada: en otro gafete vivo de la temporada, o pendiente en otro.
create or replace function private.placa_ocupada(p_org uuid, p_norm text, p_except uuid)
returns boolean
language sql
stable security definer
set search_path to 'pg_catalog', 'app'
as $function$
  select exists(select 1 from app.parking_passes p
     where p.organization_id = p_org and p.id <> p_except
       and p.status in ('requested', 'approved', 'issued')
       and p.season = app.parking_season()
       and (app.normalize_plate(p.vehicle_plate) = p_norm
            or (p.pending_at is not null and app.normalize_plate(p.pending_plate) = p_norm)))
$function$;

create or replace function private.aplica_cambios_de_placa(p_org uuid default null)
returns integer
language plpgsql
volatile security definer
set search_path to 'pg_catalog', 'app', 'private'
as $function$
declare r record; n integer := 0;
begin
  for r in select p.id, p.vehicle_plate, p.vehicle_desc, p.pending_plate, p.pending_vehicle
             from app.parking_passes p
            where p.pending_at is not null and p.pending_at <= now()
              and (p_org is null or p.organization_id = p_org)
            for update skip locked
  loop
    update app.parking_passes
       set vehicle_plate = r.pending_plate,
           vehicle_desc = coalesce(r.pending_vehicle, r.vehicle_desc),
           pending_plate = null, pending_vehicle = null, pending_at = null, pending_requested_at = null
     where id = r.id;
    perform app.log_parking_event(r.id, 'placa_cambiada', 'sistema', null,
      jsonb_build_object('antes', r.vehicle_plate, 'nueva', r.pending_plate,
                         'auto_antes', r.vehicle_desc, 'auto_nuevo', coalesce(r.pending_vehicle, r.vehicle_desc)));
    n := n + 1;
  end loop;
  return n;
end
$function$;

-- Portal: «Cambié de auto o de placa» -----------------------------------------
create or replace function private.portal_cambiar_placa(p_pass_id uuid, p_plate text, p_vehicle text)
returns jsonb
language plpgsql
volatile security definer
set search_path to 'pg_catalog', 'app', 'private'
as $function$
declare g app.guardians; pp app.parking_passes; v_plate text; v_norm text; v_vehicle text;
  v_hoy date := (now() at time zone 'America/Mexico_City')::date; v_at timestamptz;
begin
  select * into g from private.portal_guardian();
  if g.id is null then raise exception 'Portal access required'; end if;
  select * into pp from app.parking_passes p
   where p.id = p_pass_id and p.holder_kind = 'familia'
     and (p.guardian_id = g.id or p.player_id in (select player_id from private.portal_player_ids()))
   for update;
  if pp.id is null then raise exception 'Not authorized'; end if;
  if pp.status not in ('requested', 'approved', 'issued') or (pp.expires_on is not null and pp.expires_on < v_hoy)
    then raise exception 'Este gafete ya no está vigente'; end if;
  if pp.blocked_at is not null then raise exception 'Este gafete está bloqueado. Habla con el club.'; end if;

  v_plate := upper(nullif(btrim(coalesce(p_plate, '')), ''));
  v_norm := app.normalize_plate(v_plate);
  v_vehicle := nullif(btrim(coalesce(p_vehicle, '')), '');
  if v_norm is null or length(v_norm) < 5 then raise exception 'Escribe las placas completas del vehículo'; end if;
  if length(v_norm) > 12 then raise exception 'Esas placas no parecen válidas'; end if;

  -- Misma placa: sólo cambia cómo se ve el auto. Sin riesgo, al momento.
  if v_norm = app.normalize_plate(pp.vehicle_plate) then
    update app.parking_passes set vehicle_desc = coalesce(v_vehicle, vehicle_desc),
           pending_plate = null, pending_vehicle = null, pending_at = null, pending_requested_at = null
     where id = pp.id;
    perform app.log_parking_event(pp.id, 'auto_editado', 'familia', null,
      jsonb_build_object('auto_antes', pp.vehicle_desc, 'auto_nuevo', v_vehicle));
    return jsonb_build_object('aplicado', true);
  end if;

  if private.placa_ocupada(pp.organization_id, v_norm, pp.id) then
    raise exception 'Esas placas ya tienen un gafete. Si es un error, habla con el club.'; end if;

  -- Todavía en revisión: no da acceso, el cambio va al momento.
  if pp.status = 'requested' then
    update app.parking_passes set vehicle_plate = v_plate, vehicle_desc = coalesce(v_vehicle, vehicle_desc)
     where id = pp.id;
    perform app.log_parking_event(pp.id, 'placa_cambiada', 'familia', null,
      jsonb_build_object('antes', pp.vehicle_plate, 'nueva', v_plate, 'auto_nuevo', v_vehicle));
    return jsonb_build_object('aplicado', true);
  end if;

  if exists(select 1 from app.parking_pass_events e
             where e.pass_id = pp.id and e.event = 'cambio_de_placa_pedido' and e.actor_kind = 'familia'
               and e.created_at > now() - interval '7 days') then
    raise exception 'Ya cambiaste la placa esta semana. Si necesitas otro cambio, avísale al club.';
  end if;

  v_at := now() + interval '2 hours';
  update app.parking_passes set pending_plate = v_plate, pending_vehicle = v_vehicle,
         pending_at = v_at, pending_requested_at = now()
   where id = pp.id;
  perform app.log_parking_event(pp.id, 'cambio_de_placa_pedido', 'familia', null,
    jsonb_build_object('antes', pp.vehicle_plate, 'nueva', v_plate, 'auto_nuevo', v_vehicle, 'activa', v_at));
  return jsonb_build_object('aplicado', false, 'pending_plate', v_plate, 'pending_at', v_at);
end
$function$;

create or replace function private.portal_cancelar_cambio_placa(p_pass_id uuid)
returns void
language plpgsql
volatile security definer
set search_path to 'pg_catalog', 'app', 'private'
as $function$
declare g app.guardians; pp app.parking_passes;
begin
  select * into g from private.portal_guardian();
  if g.id is null then raise exception 'Portal access required'; end if;
  select * into pp from app.parking_passes p
   where p.id = p_pass_id and p.holder_kind = 'familia'
     and (p.guardian_id = g.id or p.player_id in (select player_id from private.portal_player_ids()));
  if pp.id is null then raise exception 'Not authorized'; end if;
  if pp.pending_at is null or pp.pending_at <= now() then return; end if;
  update app.parking_passes set pending_plate = null, pending_vehicle = null, pending_at = null, pending_requested_at = null
   where id = pp.id;
  perform app.log_parking_event(pp.id, 'cambio_de_placa_cancelado', 'familia', null,
    jsonb_build_object('nueva', pp.pending_plate));
end
$function$;

create or replace function public.v2_portal_cambiar_placa(pass_id uuid, plate text, vehicle text default null)
returns jsonb
language sql
volatile security definer
set search_path to 'pg_catalog', 'private'
as $function$ select private.portal_cambiar_placa(pass_id, plate, vehicle) $function$;

create or replace function public.v2_portal_cancelar_cambio_placa(pass_id uuid)
returns void
language sql
volatile security definer
set search_path to 'pg_catalog', 'private'
as $function$ select private.portal_cancelar_cambio_placa(pass_id) $function$;

-- Staff: editar al momento, aplicar ya o cancelar ------------------------------
create or replace function public.v2_parking_editar(organization_id uuid, pass_id uuid, plate text, vehicle text default null)
returns void
language plpgsql
volatile security definer
set search_path to 'pg_catalog', 'app', 'private'
as $function$
declare v_org uuid := organization_id; pp app.parking_passes; v_plate text; v_norm text; v_vehicle text;
begin
  if not private.has_any_module_access(v_org, array['estacionamiento','billing','accounting'], true)
    then raise exception 'Not authorized'; end if;
  select * into pp from app.parking_passes p where p.id = pass_id and p.organization_id = v_org for update;
  if pp.id is null then raise exception 'Gafete no encontrado'; end if;
  v_plate := upper(nullif(btrim(coalesce(plate, '')), ''));
  v_norm := app.normalize_plate(v_plate);
  v_vehicle := nullif(btrim(coalesce(vehicle, '')), '');
  if v_norm is null or length(v_norm) < 4 then raise exception 'Escribe las placas completas'; end if;
  if length(v_norm) > 12 then raise exception 'Esas placas no parecen válidas'; end if;
  if v_norm <> coalesce(app.normalize_plate(pp.vehicle_plate), '')
     and private.placa_ocupada(v_org, v_norm, pp.id) then
    raise exception 'Esas placas ya tienen otro gafete vivo'; end if;
  update app.parking_passes p set vehicle_plate = v_plate, vehicle_desc = v_vehicle,
         pending_plate = null, pending_vehicle = null, pending_at = null, pending_requested_at = null
   where p.id = pp.id;
  perform app.log_parking_event(pp.id, 'editado', 'staff', null,
    jsonb_build_object('antes', pp.vehicle_plate, 'nueva', v_plate, 'auto_antes', pp.vehicle_desc, 'auto_nuevo', v_vehicle));
end
$function$;

create or replace function public.v2_parking_cambio_pendiente(organization_id uuid, pass_id uuid, aplicar boolean)
returns void
language plpgsql
volatile security definer
set search_path to 'pg_catalog', 'app', 'private'
as $function$
declare v_org uuid := organization_id; pp app.parking_passes;
begin
  if not private.has_any_module_access(v_org, array['estacionamiento','billing','accounting'], true)
    then raise exception 'Not authorized'; end if;
  select * into pp from app.parking_passes p where p.id = pass_id and p.organization_id = v_org for update;
  if pp.id is null or pp.pending_at is null then return; end if;
  if aplicar then
    update app.parking_passes p set pending_at = now() where p.id = pp.id;
    perform private.aplica_cambios_de_placa(v_org);
  else
    update app.parking_passes p set pending_plate = null, pending_vehicle = null, pending_at = null, pending_requested_at = null
     where p.id = pp.id;
    perform app.log_parking_event(pp.id, 'cambio_de_placa_cancelado', 'staff', null, jsonb_build_object('nueva', pp.pending_plate));
  end if;
end
$function$;

-- Portal: el gafete enseña el cambio pendiente --------------------------------
create or replace function private.portal_parking()
returns jsonb
language plpgsql
stable security definer
set search_path to 'pg_catalog', 'app', 'private'
as $function$
declare g app.guardians;
begin
  select * into g from private.portal_guardian();
  if g.id is null then raise exception 'Portal access required'; end if;
  return jsonb_build_object(
    'price', app.parking_pass_price(),
    'season', app.parking_season(),
    'passes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', pp.id, 'folio', pp.folio, 'status', pp.status, 'season', pp.season,
        'plate', case when pp.pending_at <= now() then pp.pending_plate else pp.vehicle_plate end,
        'vehicle', case when pp.pending_at <= now() then coalesce(pp.pending_vehicle, pp.vehicle_desc) else pp.vehicle_desc end,
        'pending_plate', case when pp.pending_at > now() then pp.pending_plate end,
        'pending_vehicle', case when pp.pending_at > now() then pp.pending_vehicle end,
        'pending_at', case when pp.pending_at > now() then pp.pending_at end,
        'blocked', pp.blocked_at is not null,
        'price', pp.price, 'expires_on', pp.expires_on, 'is_courtesy', pp.is_courtesy,
        'requested_at', pp.requested_at, 'issued_at', pp.issued_at,
        'close_reason', pp.close_reason,
        'player', concat_ws(' ', pl.first_name, pl.last_name),
        'balance', coalesce((select cb.balance_due from app.charge_balances cb where cb.id = pp.charge_id), 0),
        'verify_token', case when pp.status in ('approved', 'issued') then pp.verify_token end)
        order by pp.season desc, pp.requested_at desc)
      from app.parking_passes pp
      join app.players pl on pl.id = pp.player_id
      where pp.holder_kind = 'familia'
        and (pp.guardian_id = g.id
             or pp.player_id in (select player_id from private.portal_player_ids()))), '[]'::jsonb));
end
$function$;

-- La caseta: aplica cambios vencidos y avisa de la placa en espera -------------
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
  -- h133: los cambios de placa cuya hora ya llegó se aplican antes de revisar.
  perform private.aplica_cambios_de_placa(k.organization_id);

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

    -- h133: placa nueva que todavía no se activa (cambio pedido hace < 2 h).
    if pp.id is null and v_por = 'placa' then
      select p.* into pp from app.parking_passes p
       where p.organization_id = k.organization_id
         and p.status in ('approved', 'issued')
         and (p.expires_on is null or p.expires_on >= v_hoy)
         and p.pending_at > now()
         and app.normalize_plate(p.pending_plate) = v_norm
       limit 1;
      if pp.id is not null then v_estado := 'placa_en_espera'; end if;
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
  elsif v_estado = 'placa_en_espera' then
    return v_info || jsonb_build_object('estado', v_estado, 'placas', pp.pending_plate, 'activa', pp.pending_at);
  elsif v_estado = 'qr_no_valido' then
    return v_info || jsonb_build_object('estado', v_estado);
  end if;
  return v_info || jsonb_build_object('estado', v_estado,
    'placas', case when v_por = 'qr' then null else upper(btrim(left(p_texto, 20))) end);
end
$function$;

-- Padrón y ficha: el cambio pendiente ------------------------------------------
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
        'pending_plate', pp.pending_plate, 'pending_vehicle', pp.pending_vehicle, 'pending_at', pp.pending_at,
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
        'pending_plate', pp.pending_plate, 'pending_vehicle', pp.pending_vehicle, 'pending_at', pp.pending_at,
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

-- Permisos y reloj -------------------------------------------------------------
revoke all on function private.placa_ocupada(uuid, text, uuid), private.aplica_cambios_de_placa(uuid),
  private.portal_cambiar_placa(uuid, text, text), private.portal_cancelar_cambio_placa(uuid) from public, anon, authenticated;
revoke all on function public.v2_portal_cambiar_placa(uuid, text, text), public.v2_portal_cancelar_cambio_placa(uuid),
  public.v2_parking_editar(uuid, uuid, text, text), public.v2_parking_cambio_pendiente(uuid, uuid, boolean) from public, anon;
grant execute on function public.v2_portal_cambiar_placa(uuid, text, text), public.v2_portal_cancelar_cambio_placa(uuid),
  public.v2_parking_editar(uuid, uuid, text, text), public.v2_parking_cambio_pendiente(uuid, uuid, boolean) to authenticated;

select cron.schedule('tanneros-cambios-de-placa', '*/5 * * * *', 'select private.aplica_cambios_de_placa();');
;
