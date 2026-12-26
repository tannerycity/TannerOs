-- h133b (16/12/2026): un cambio de placa que el papá CANCELA no le gasta el
-- cambio de la semana. Antes, si se equivocaba y cancelaba, quedaba sin poder
-- pedir otro 7 días. (h133 ya estaba aplicada; no se edita.)
--
-- REVERSIBLE: recrear private.portal_cambiar_placa de h133.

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

  -- Un cambio cancelado no cuenta: sólo los que siguieron adelante.
  if (select count(*) filter (where e.event = 'cambio_de_placa_pedido')
           - count(*) filter (where e.event = 'cambio_de_placa_cancelado')
        from app.parking_pass_events e
       where e.pass_id = pp.id and e.actor_kind = 'familia'
         and e.created_at > now() - interval '7 days') > 0 then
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
;
