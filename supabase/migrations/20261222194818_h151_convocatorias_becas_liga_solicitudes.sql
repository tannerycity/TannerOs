-- h151 · Convocatorias de becas: liga cada solicitud nueva a la convocatoria
-- vigente cuando aplica (punto 1 del encargo: "scholarship_applications.campaign_id
-- liga cada solicitud a su convocatoria; las de fuera de ventana quedan como
-- extraordinarias"). Mich, 22/12/2026: "que yo pueda abrir el botón cuando
-- quiera y cerrarlo... ya nomás si alguien quiere solicitarlo, ya lo puede
-- ver ahí" — no se bloquea a nadie; sólo se etiqueta como extraordinaria
-- cuando no hay convocatoria abierta. Apoyo de Ingreso y las nominaciones
-- (deportiva, tanner) quedan exentas de la ventana, como ya decía el encargo.
create or replace function private.portal_scholarship_apply(p_player_id uuid, p_modality text, p_reason text, p_nomination_detail text default null::text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'pg_catalog', 'app', 'public', 'private'
as $function$
declare g app.guardians; v_meta jsonb; v_motivo text; v_nominacion text; v_abierta uuid;
  v_fee numeric; v_id uuid; v_status text; v_fee_status text; v_campaign_id uuid;
begin
  if not private.portal_owns_player(p_player_id) then raise exception 'Not authorized'; end if;
  select * into g from private.portal_guardian();

  v_meta := private.scholarship_modality_meta(p_modality);
  if not coalesce((v_meta->>'familyCanApply')::boolean, false) then
    raise exception 'Esta modalidad es por nominación interna, no se solicita directamente.';
  end if;

  v_motivo := btrim(coalesce(p_reason, ''));
  if length(v_motivo) < 20 then raise exception 'Cuéntanos un poco más: el motivo necesita al menos 20 caracteres'; end if;
  if length(v_motivo) > 2000 then raise exception 'El motivo es muy largo, resúmelo en 2000 caracteres'; end if;

  v_nominacion := nullif(btrim(coalesce(p_nomination_detail, '')), '');
  if p_modality in ('deportiva', 'tanner') then
    if v_nominacion is null or length(v_nominacion) < 10 then
      raise exception 'Cuéntanos quién del club se acercó a nominarte y cuándo (al menos 10 caracteres)';
    end if;
  else
    v_nominacion := null;
  end if;

  select id into v_abierta from app.scholarship_applications
   where player_id = p_player_id and status not in ('aprobada', 'no_aprobada', 'retirada') limit 1;
  if v_abierta is not null then raise exception 'Ya tienes una solicitud en curso. El club te va a contestar.'; end if;

  -- Sólo las 4 modalidades "de ventana" se ligan a una convocatoria; Apoyo de
  -- Ingreso y las nominaciones son siempre disponibles (quedan sin campaign_id).
  if p_modality in ('apoyo_familiar', 'academica', 'lealtad', 'curtibrother') then
    select sc.id into v_campaign_id from app.scholarship_campaigns sc
     where sc.organization_id = g.organization_id
       and private.scholarship_campaign_status(sc.*, current_date) = 'abierta'
     order by sc.application_open_at desc limit 1;
  end if;

  if coalesce((v_meta->>'feeRequired')::boolean, false) then
    select coalesce(application_fee, 200) into v_fee from app.scholarship_settings where organization_id = g.organization_id;
    v_status := 'pendiente_pago'; v_fee_status := 'pending';
  else
    v_fee := null; v_status := 'enviada'; v_fee_status := 'not_required';
  end if;

  insert into app.scholarship_applications(organization_id, player_id, guardian_id, modality, origin, status, reason,
    nomination_detail, fee_required, fee_amount, fee_status, created_by_user_id, campaign_id)
  values (g.organization_id, p_player_id, g.id, p_modality, 'family_request', v_status, v_motivo,
    v_nominacion, coalesce((v_meta->>'feeRequired')::boolean, false), v_fee, v_fee_status, auth.uid(), v_campaign_id)
  returning id into v_id;

  insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload, actor_user_id)
  values (g.organization_id, 'ScholarshipApplicationCreated', 'scholarship_application', v_id,
    jsonb_build_object('modality', p_modality, 'playerId', p_player_id, 'status', v_status, 'nominationDetail', v_nominacion, 'campaignId', v_campaign_id), auth.uid());

  return jsonb_build_object('id', v_id, 'status', v_status, 'feeRequired', coalesce((v_meta->>'feeRequired')::boolean, false), 'feeAmount', v_fee, 'extraordinary', v_campaign_id is null and p_modality in ('apoyo_familiar','academica','lealtad','curtibrother'));
end $function$;
;
