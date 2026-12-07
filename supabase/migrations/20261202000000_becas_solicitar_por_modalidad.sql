-- Solicitar beca por modalidad (02/12/2026). Mich: "ya los papás están
-- solicitando... me gustaría que en todas las becas, la deportiva, la
-- académica, pues todo, puedan tener el botón... aunque a veces en la
-- deportiva se tenga que nominar, pues ellos pueden ahí escribir el por qué
-- y quién se acercó contigo del área deportiva a nominarte".
--
-- Antes: una sola solicitud genérica de "beca" (sin decir cuál), y el
-- sistema bloqueaba una segunda mientras la primera seguía pendiente — sin
-- importar que fuera un tipo distinto. Ahora:
--   - La familia elige una de las 7 modalidades (mismas de Centro Tanner:
--     BECAS_MODALIDADES) al solicitar.
--   - Beca Deportiva y Beca Tanner piden además quién la nominó (son "por
--     nominación interna" según la propia política pública).
--   - El candado contra solicitudes duplicadas ahora es por modalidad, no
--     por jugador: puede tener una Beca Académica Y una Curtibrother
--     pendientes a la vez, pero no dos Académicas pendientes al mismo tiempo.

alter table app.benefit_requests add column if not exists program_slug text;
alter table app.benefit_requests add column if not exists nomination_detail text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'benefit_requests_program_slug_ck') then
    alter table app.benefit_requests add constraint benefit_requests_program_slug_ck
      check (program_slug is null or program_slug in (
        'apoyo-de-ingreso', 'beca-de-apoyo-familiar', 'beca-academica',
        'beca-deportiva', 'beca-tanner', 'beca-lealtad-tanner', 'curtibrother'
      ));
  end if;
end $$;

comment on column app.benefit_requests.program_slug is
  'Una de las 7 modalidades de BECAS_MODALIDADES (centro-tanner/app.js). NULL = solicitud genérica anterior al 02/12/2026.';
comment on column app.benefit_requests.nomination_detail is
  'Solo beca-deportiva/beca-tanner: quién del club se acercó a nominar y cuándo. Lo escribe la familia, no se inventa.';

-- "Una sola solicitud abierta a la vez" ahora es por modalidad, no por
-- jugador: evita que Presidencia reciba 5 veces lo mismo, sin impedir pedir
-- dos apoyos distintos al mismo tiempo (igual que ya se pueden combinar
-- beneficios activos en app.player_benefits, por prioridad).
drop function if exists public.v2_portal_request_benefit(uuid, text);
drop function if exists private.portal_request_benefit(uuid, text);

create or replace function private.portal_request_benefit(
  p_player_id uuid, p_program_slug text, p_reason text, p_nomination_detail text default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog', 'app', 'private'
as $function$
declare g app.guardians; v_motivo text; v_nominacion text; v_abierta uuid;
  v_programas text[] := array['apoyo-de-ingreso', 'beca-de-apoyo-familiar', 'beca-academica',
    'beca-deportiva', 'beca-tanner', 'beca-lealtad-tanner', 'curtibrother'];
begin
  if not private.portal_owns_player(p_player_id) then raise exception 'Not authorized'; end if;
  select * into g from private.portal_guardian();

  if p_program_slug is null or not (p_program_slug = any(v_programas)) then
    raise exception 'Elige una de las modalidades de beca válidas';
  end if;

  v_motivo := btrim(coalesce(p_reason, ''));
  if length(v_motivo) < 20 then
    raise exception 'Cuéntanos un poco más: el motivo necesita al menos 20 caracteres';
  end if;
  if length(v_motivo) > 2000 then
    raise exception 'El motivo es muy largo, resúmelo en 2000 caracteres';
  end if;

  v_nominacion := nullif(btrim(coalesce(p_nomination_detail, '')), '');
  if p_program_slug in ('beca-deportiva', 'beca-tanner') then
    if v_nominacion is null or length(v_nominacion) < 10 then
      raise exception 'Cuéntanos quién del club se acercó a nominarte y cuándo (al menos 10 caracteres)';
    end if;
  else
    v_nominacion := null;
  end if;

  select id into v_abierta from app.benefit_requests
   where player_id = p_player_id and status = 'pending'
     and coalesce(program_slug, '') = p_program_slug limit 1;
  if v_abierta is not null then
    raise exception 'Ya tienes una solicitud de esa beca en revisión. El club te va a contestar.';
  end if;

  insert into app.benefit_requests(organization_id, player_id, guardian_id, requested_by_user_id, reason, program_slug, nomination_detail)
  values (g.organization_id, p_player_id, g.id, auth.uid(), v_motivo, p_program_slug, v_nominacion);

  insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload, actor_user_id)
  values (g.organization_id, 'BenefitRequested', 'player', p_player_id,
          jsonb_build_object('reason', v_motivo, 'programSlug', p_program_slug, 'nominationDetail', v_nominacion), auth.uid());

  return jsonb_build_object('ok', true);
end $function$;

create or replace function public.v2_portal_request_benefit(
  player_id uuid, program_slug text, reason text, nomination_detail text default null
)
returns jsonb language sql security definer set search_path to 'pg_catalog', 'private'
as $function$ select private.portal_request_benefit(player_id, program_slug, reason, nomination_detail); $function$;

revoke all on function private.portal_request_benefit(uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.v2_portal_request_benefit(uuid, text, text, text) from public, anon;
grant execute on function public.v2_portal_request_benefit(uuid, text, text, text) to authenticated;

-- El papeleo de la familia ahora trae TODAS sus solicitudes (puede haber más
-- de una pendiente, una por modalidad) en vez de solo la más reciente.
-- Reproduce el cuerpo completo tal como quedó el 26/11 (imagen, consents,
-- documents, benefit) y reemplaza únicamente benefit_request -> benefit_requests.
create or replace function private.portal_paperwork(p_player_id uuid)
returns jsonb
language plpgsql
stable security definer
set search_path to 'pg_catalog', 'app', 'private'
as $function$
declare g app.guardians; v jsonb; pl app.players;
begin
  if not private.portal_owns_player(p_player_id) then raise exception 'Not authorized'; end if;
  select * into g from private.portal_guardian();
  select * into pl from app.players where id = p_player_id;

  select jsonb_build_object(
    'consents', coalesce((
      select jsonb_agg(jsonb_build_object(
        'code', d.code, 'title', d.title, 'body', d.body,
        'version', d.version, 'required', d.required,
        'accepted_at', a.accepted_at,
        'decision', a.decision,
        'accepted_version', a.document_version,
        'outdated', (a.id is not null and a.document_version < d.version))
        order by d.required desc, d.title)
      from app.consent_documents d
      left join app.consent_acceptances a
        on a.document_id = d.id and a.player_id = p_player_id
       and a.document_version = d.version
      where d.organization_id = g.organization_id and d.active), '[]'::jsonb),
    'image_consent', jsonb_build_object(
      'status', private.estado_de_imagen(pl.image_consent, pl.data_consent, pl.privacy_notice_version),
      'authorized', coalesce(pl.image_consent, false),
      'decided_at', pl.image_consent_at,
      'notice_version', pl.privacy_notice_version),
    'documents', coalesce((
      select jsonb_agg(jsonb_build_object('type', s.document_type, 'received', s.received)
        order by s.document_type)
      from app.player_document_status s where s.player_id = p_player_id), '[]'::jsonb),
    'benefit', (
      select jsonb_build_object(
        'has', true, 'type', b.benefit_type,
        'percentage', b.percentage, 'amount', coalesce(b.override_amount, b.fixed_amount),
        'since', b.starts_on, 'until', b.ends_on)
      from app.player_benefits b
      where b.player_id = p_player_id and b.active
        and (b.ends_on is null or b.ends_on >= current_date)
      order by b.priority nulls last limit 1),
    'benefit_requests', coalesce((
      select jsonb_agg(jsonb_build_object(
        'programSlug', r.program_slug, 'status', r.status, 'reason', r.reason,
        'nominationDetail', r.nomination_detail,
        'requestedAt', r.requested_at, 'resolvedAt', r.resolved_at, 'note', r.resolution_note)
        order by r.requested_at desc)
      from app.benefit_requests r where r.player_id = p_player_id), '[]'::jsonb),
    'benefit_request', (
      select jsonb_build_object(
        'status', r.status, 'reason', r.reason,
        'requested_at', r.requested_at, 'resolved_at', r.resolved_at,
        'note', r.resolution_note)
      from app.benefit_requests r
      where r.player_id = p_player_id
      order by r.requested_at desc limit 1)
  ) into v;
  return v;
end $function$;

-- El lado de Presidencia también necesita ver la modalidad y el detalle de
-- nominación, no solo el motivo libre.
create or replace function private.query_benefit_requests(p_organization_id uuid, p_player_id uuid)
returns jsonb
language plpgsql
stable security definer
set search_path to 'pg_catalog', 'app', 'private'
as $function$
declare v jsonb;
begin
  if not private.has_module_access(p_organization_id, 'players', false) then raise exception 'Not authorized'; end if;
  if not private.can_see_player_money(p_organization_id) then raise exception 'Not authorized'; end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', r.id, 'status', r.status, 'reason', r.reason,
    'programSlug', r.program_slug, 'nominationDetail', r.nomination_detail,
    'requestedAt', r.requested_at,
    'guardian', concat_ws(' ', g.first_name, g.last_name),
    'resolvedAt', r.resolved_at, 'note', r.resolution_note,
    'resolvedBy', pr.display_name
  ) order by r.requested_at desc), '[]'::jsonb) into v
  from app.benefit_requests r
  left join app.guardians g on g.id = r.guardian_id
  left join public.profiles pr on pr.user_id = r.resolved_by_user_id
  where r.organization_id = p_organization_id and r.player_id = p_player_id;
  return v;
end $function$;
