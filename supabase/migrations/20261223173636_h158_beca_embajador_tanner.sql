-- h158 · "Ganaste una beca" + compromiso de Embajador Tanner.
--
-- Mich (23/12/2026): "si entra la animación, ganas una beca estilo premio
-- más el compromiso de embajador... se vería increíble." La verificación de
-- referidos contra clase muestra queda descartada ("no, eso déjalo").
--
-- Cuando se aprueba una beca (app.player_benefits), la familia ve una
-- revelación de 2 pasos en el portal: 1) la beca que ganó, 2) el
-- compromiso de Embajador Tanner (asistencia, Tanner por Tanner, que el
-- club puede revisar la beca si no se cumple — nada nuevo, ya existe
-- scholarship_warning_add / scholarship_benefit_suspend). No se bloquea
-- nada si no aceptan: sólo vuelve a aparecer la próxima vez que entren.

alter table app.player_benefits
  add column if not exists ambassador_accepted_at timestamptz,
  add column if not exists ambassador_accepted_by_user_id uuid;

-- Agrega resultingBenefitId y ambassadorAcceptedAt a lo que ya devuelve el
-- portal, para que Familias sepa si hay un compromiso pendiente de aceptar.
create or replace function private.portal_scholarship_my_applications()
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'pg_catalog', 'app', 'public', 'private'
as $function$
declare g app.guardians; v_data jsonb;
begin
  select * into g from private.portal_guardian();
  if g.id is null then return '[]'::jsonb; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id, 'playerId', a.player_id, 'playerName', p.first_name || ' ' || p.last_name, 'modality', a.modality,
    'status', a.status, 'feeRequired', a.fee_required, 'feeAmount', a.fee_amount, 'feeStatus', a.fee_status,
    'reason', a.reason, 'nominationDetail', a.nomination_detail, 'infoRequestedNote', a.info_requested_note,
    'decidedPercentage', a.decided_percentage, 'decidedStartsOn', a.decided_starts_on, 'decidedEndsOn', a.decided_ends_on,
    'decisionNote', a.decision_note, 'createdAt', a.created_at, 'updatedAt', a.updated_at,
    'resultingBenefitId', a.resulting_benefit_id, 'ambassadorAcceptedAt', pb.ambassador_accepted_at
  ) order by a.created_at desc), '[]'::jsonb) into v_data
  from app.scholarship_applications a
  join app.players p on p.id = a.player_id
  left join app.player_benefits pb on pb.id = a.resulting_benefit_id
  where a.player_id in (select player_id from app.player_guardians where guardian_id = g.id);
  return v_data;
end $function$;

create or replace function private.portal_scholarship_accept_ambassador(p_benefit_id uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'pg_catalog', 'app', 'public', 'private'
as $function$
declare b app.player_benefits;
begin
  select * into b from app.player_benefits where id = p_benefit_id for update;
  if not found then raise exception 'Beca no encontrada'; end if;
  if not private.portal_owns_player(b.player_id) then raise exception 'Not authorized'; end if;
  if b.ambassador_accepted_at is null then
    update app.player_benefits set ambassador_accepted_at = now(), ambassador_accepted_by_user_id = auth.uid()
    where id = p_benefit_id;
    insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload, actor_user_id)
    values (b.organization_id, 'ScholarshipAmbassadorAccepted', 'player_benefit', p_benefit_id, jsonb_build_object('playerId', b.player_id), auth.uid());
  end if;
  return jsonb_build_object('id', p_benefit_id, 'ambassadorAcceptedAt', now());
end $function$;
revoke all on function private.portal_scholarship_accept_ambassador(uuid) from public, anon, authenticated;

create or replace function public.v2_portal_scholarship_accept_ambassador(benefit_id uuid)
returns jsonb language sql security definer set search_path to '' as
$$ select private.portal_scholarship_accept_ambassador(v2_portal_scholarship_accept_ambassador.benefit_id) $$;
revoke all on function public.v2_portal_scholarship_accept_ambassador(uuid) from public, anon;
grant execute on function public.v2_portal_scholarship_accept_ambassador(uuid) to authenticated;
;
