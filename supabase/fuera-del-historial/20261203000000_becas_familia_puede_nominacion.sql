-- Mich (02/12/2026): "ya los papás están solicitando becas... me gustaría
-- que en todas las becas, la deportiva, la académica, pues todo, puedan
-- tener el botón... aunque a veces en la deportiva se tenga que nominar,
-- pues ellos pueden ahí escribir el por qué y quién se acercó contigo del
-- área deportiva a nominarte".
--
-- Hallazgo antes de construir nada: ya existe un sistema completo de Becas
-- Tannery City (app.scholarship_applications, 03/11/2026) con las 7
-- modalidades, cuota de $200 en 3 de ellas, y un panel de revisión en
-- /v2/becas/ ("Solicitudes de beca") — pero el Portal de Familias nunca se
-- conectó a private.portal_scholarship_apply: la familia solo tenía el
-- botón genérico viejo (app.benefit_requests, sin decir de cuál beca).
--
-- Esta migración NO construye un sistema paralelo: conecta el que ya existe
-- y le agrega justo lo que faltaba para lo que pide Mich — que Beca
-- Deportiva y Beca Tanner, antes bloqueadas para la familia
-- (familyCanApply=false, "se solicita por nominación interna, no
-- directamente"), ahora SÍ se puedan pedir directo, con un campo obligatorio
-- de "quién te nominó". Nada se inventa de las etapas de revisión, cuotas o
-- candados que ya existían — se usan tal cual.

alter table app.scholarship_applications add column if not exists nomination_detail text;
comment on column app.scholarship_applications.nomination_detail is
  'Solo deportiva/tanner cuando origin=family_request: quién del club se acercó a nominar, según lo escribe la familia.';

-- Antes: deportiva y tanner solo se creaban por private.scholarship_nominate
-- (staff). Ahora la familia también puede, documentando la nominación.
create or replace function private.scholarship_modality_meta(p_modality text)
returns jsonb
language sql immutable
as $$
  select case p_modality
    when 'ingreso' then jsonb_build_object('feeRequired', false, 'familyCanApply', true)
    when 'apoyo_familiar' then jsonb_build_object('feeRequired', true, 'familyCanApply', true)
    when 'academica' then jsonb_build_object('feeRequired', true, 'familyCanApply', true)
    when 'lealtad' then jsonb_build_object('feeRequired', true, 'familyCanApply', true)
    when 'curtibrother' then jsonb_build_object('feeRequired', false, 'familyCanApply', true)
    when 'deportiva' then jsonb_build_object('feeRequired', false, 'familyCanApply', true)
    when 'tanner' then jsonb_build_object('feeRequired', false, 'familyCanApply', true)
    else jsonb_build_object('feeRequired', false, 'familyCanApply', false)
  end
$$;

create or replace function private.portal_scholarship_apply(
  p_player_id uuid, p_modality text, p_reason text, p_nomination_detail text default null
)
returns jsonb
language plpgsql security definer
set search_path to 'pg_catalog', 'app', 'public', 'private'
as $$
declare g app.guardians; v_meta jsonb; v_motivo text; v_nominacion text; v_abierta uuid;
  v_fee numeric; v_id uuid; v_status text; v_fee_status text;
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

  if coalesce((v_meta->>'feeRequired')::boolean, false) then
    select coalesce(application_fee, 200) into v_fee from app.scholarship_settings where organization_id = g.organization_id;
    v_status := 'pendiente_pago'; v_fee_status := 'pending';
  else
    v_fee := null; v_status := 'enviada'; v_fee_status := 'not_required';
  end if;

  insert into app.scholarship_applications(organization_id, player_id, guardian_id, modality, origin, status, reason,
    nomination_detail, fee_required, fee_amount, fee_status, created_by_user_id)
  values (g.organization_id, p_player_id, g.id, p_modality, 'family_request', v_status, v_motivo,
    v_nominacion, coalesce((v_meta->>'feeRequired')::boolean, false), v_fee, v_fee_status, auth.uid())
  returning id into v_id;

  insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload, actor_user_id)
  values (g.organization_id, 'ScholarshipApplicationCreated', 'scholarship_application', v_id,
    jsonb_build_object('modality', p_modality, 'playerId', p_player_id, 'status', v_status, 'nominationDetail', v_nominacion), auth.uid());

  return jsonb_build_object('id', v_id, 'status', v_status, 'feeRequired', coalesce((v_meta->>'feeRequired')::boolean, false), 'feeAmount', v_fee);
end $$;

drop function if exists public.v2_portal_scholarship_apply(uuid, text, text);
create or replace function public.v2_portal_scholarship_apply(player_id uuid, modality text, reason text, nomination_detail text default null)
returns jsonb language sql security definer set search_path to 'pg_catalog', 'private'
as $$ select private.portal_scholarship_apply(player_id, modality, reason, nomination_detail) $$;
revoke all on function private.portal_scholarship_apply(uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.v2_portal_scholarship_apply(uuid, text, text, text) from public, anon;
grant execute on function public.v2_portal_scholarship_apply(uuid, text, text, text) to authenticated;

create or replace function private.portal_scholarship_my_applications()
returns jsonb
language plpgsql security definer
set search_path to 'pg_catalog', 'app', 'public', 'private'
as $$
declare g app.guardians; v_data jsonb;
begin
  select * into g from private.portal_guardian();
  if g.id is null then return '[]'::jsonb; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id, 'playerId', a.player_id, 'playerName', p.first_name || ' ' || p.last_name, 'modality', a.modality,
    'status', a.status, 'feeRequired', a.fee_required, 'feeAmount', a.fee_amount, 'feeStatus', a.fee_status,
    'reason', a.reason, 'nominationDetail', a.nomination_detail, 'infoRequestedNote', a.info_requested_note,
    'decidedPercentage', a.decided_percentage, 'decidedStartsOn', a.decided_starts_on, 'decidedEndsOn', a.decided_ends_on,
    'decisionNote', a.decision_note, 'createdAt', a.created_at, 'updatedAt', a.updated_at
  ) order by a.created_at desc), '[]'::jsonb) into v_data
  from app.scholarship_applications a
  join app.players p on p.id = a.player_id
  where a.player_id in (select player_id from app.player_guardians where guardian_id = g.id);
  return v_data;
end $$;

-- El lado de Presidencia/Comité también necesita ver quién nominó.
create or replace function private.scholarship_applications_list(p_organization_id uuid, p_status_filter text default null)
returns jsonb
language plpgsql security definer
set search_path to 'pg_catalog', 'app', 'public', 'private'
as $$
declare v_data jsonb;
begin
  if not private.puede_ver_becas(p_organization_id) then raise exception 'Not authorized'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id, 'playerId', a.player_id, 'playerName', p.first_name || ' ' || p.last_name, 'category', p.category,
    'modality', a.modality, 'origin', a.origin, 'status', a.status, 'feeRequired', a.fee_required, 'feeAmount', a.fee_amount,
    'feeStatus', a.fee_status, 'reason', a.reason, 'nominationDetail', a.nomination_detail, 'createdAt', a.created_at, 'updatedAt', a.updated_at
  ) order by a.created_at desc), '[]'::jsonb) into v_data
  from app.scholarship_applications a join app.players p on p.id = a.player_id
  where a.organization_id = p_organization_id and (p_status_filter is null or a.status = p_status_filter);
  return v_data;
end $$;

create or replace function private.scholarship_application_detail(p_organization_id uuid, p_id uuid)
returns jsonb
language plpgsql security definer
set search_path to 'pg_catalog', 'app', 'public', 'private'
as $$
declare a app.scholarship_applications; p app.players; g app.guardians; v_data jsonb; v_events jsonb;
begin
  if not private.puede_ver_becas(p_organization_id) then raise exception 'Not authorized'; end if;
  select * into a from app.scholarship_applications where id = p_id and organization_id = p_organization_id;
  if not found then raise exception 'Solicitud no encontrada'; end if;
  select * into p from app.players where id = a.player_id;
  if a.guardian_id is not null then select * into g from app.guardians where id = a.guardian_id; end if;
  select coalesce(jsonb_agg(jsonb_build_object('type', event_type, 'payload', payload, 'occurredAt', occurred_at) order by occurred_at), '[]'::jsonb)
    into v_events from app.domain_events where aggregate_type = 'scholarship_application' and aggregate_id = p_id;
  select jsonb_build_object(
    'id', a.id, 'playerId', a.player_id, 'playerName', p.first_name || ' ' || p.last_name, 'category', p.category,
    'guardianName', case when g.id is not null then g.first_name || ' ' || g.last_name else null end,
    'guardianPhone', g.phone,
    'modality', a.modality, 'origin', a.origin, 'status', a.status, 'reason', a.reason, 'nominationDetail', a.nomination_detail,
    'evidenceNote', a.evidence_note,
    'feeRequired', a.fee_required, 'feeAmount', a.fee_amount, 'feeStatus', a.fee_status, 'feeWaivedReason', a.fee_waived_reason,
    'committeeNote', a.committee_note, 'infoRequestedNote', a.info_requested_note,
    'decidedPercentage', a.decided_percentage, 'decidedDurationMonths', a.decided_duration_months,
    'decidedStartsOn', a.decided_starts_on, 'decidedEndsOn', a.decided_ends_on, 'decidedCovers', a.decided_covers,
    'decisionNote', a.decision_note, 'resultingBenefitId', a.resulting_benefit_id,
    'createdAt', a.created_at, 'updatedAt', a.updated_at, 'events', v_events
  ) into v_data;
  return v_data;
end $$;
