-- h162 · Convocatorias de becas: arreglos de la auditoría (23/12/2026)
--
-- Mich: "arregla todos los problemas que encontraste". Hallazgos de la
-- auditoría de h148–h152:
--   1. Los eventos del calendario se guardaban a las 00:00 UTC: en México
--      salían el día anterior a las 6 pm. Ahora: 9:00 am hora del club.
--   2. Cancelar una convocatoria dejaba sus 3 eventos en el calendario.
--      Ahora se archivan (no se borran: queda la historia).
--   3. El estado (próxima/abierta/en revisión) usaba la fecha UTC: el último
--      día cerraba a las 6 pm. Ahora usa la fecha de México.
--   7. Las convocatorias de cada temporada se crean solas en borrador (con la
--      regla: primer lunes hábil, cierra el miércoles siguiente, resuelve
--      antes del 20) y se le avisa a Presidencia para revisar y publicar.
--   8. Indicadores: monto mensual aprobado y el Fondo Interno.
--   + Centro Tanner (público) puede mostrar "Becas abiertas" con sólo la
--     temporada y las fechas: nada de solicitudes ni datos de familias.
-- No se toca ninguna solicitud, beca ni convocatoria existente.

-- 3) Estado con la fecha de México.
create or replace function private.scholarship_campaign_status(p_campaign app.scholarship_campaigns, p_today date default null)
returns text
language sql stable
set search_path to ''
as $$
  select case
    when p_campaign.lifecycle in ('cancelada','resuelta') then p_campaign.lifecycle
    when p_campaign.lifecycle = 'borrador' then 'borrador'
    when coalesce(p_today, private.hoy_mx()) < p_campaign.application_open_at then 'proxima'
    when coalesce(p_today, private.hoy_mx()) <= p_campaign.application_close_at then 'abierta'
    when coalesce(p_today, private.hoy_mx()) <= p_campaign.resolution_due_at then 'en_revision'
    else 'cerrada'
  end
$$;
revoke all on function private.scholarship_campaign_status(app.scholarship_campaigns, date) from public, anon, authenticated;

create or replace function private.portal_scholarship_campaign()
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog','app','private'
as $function$
declare g app.guardians; c app.scholarship_campaigns; v_estado text; v_hoy date := private.hoy_mx();
begin
  select * into g from private.portal_guardian();
  if g.id is null then return jsonb_build_object('campaign', null); end if;

  select * into c from app.scholarship_campaigns
   where organization_id = g.organization_id and lifecycle = 'publicada' and family_portal_visible
     and v_hoy <= resolution_due_at
   order by application_open_at limit 1;

  if c.id is null then return jsonb_build_object('campaign', null); end if;

  v_estado := private.scholarship_campaign_status(c, v_hoy);
  return jsonb_build_object('campaign', jsonb_build_object(
    'code', c.code, 'season', c.season, 'year', c.year, 'kind', c.kind, 'status', v_estado,
    'applicationOpenAt', c.application_open_at, 'applicationCloseAt', c.application_close_at,
    'resolutionDueAt', c.resolution_due_at, 'extraordinaryRequestsEnabled', c.extraordinary_requests_enabled));
end
$function$;
revoke all on function private.portal_scholarship_campaign() from public, anon, authenticated;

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
       and private.scholarship_campaign_status(sc, private.hoy_mx()) = 'abierta'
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
revoke all on function private.portal_scholarship_apply(uuid, text, text, text) from public, anon, authenticated;

-- 1) Calendario: 9:00 am en la zona del club (antes 00:00 UTC = día anterior en México).
create or replace function private.scholarship_campaign_event_at(p_organization_id uuid, p_day date)
returns timestamptz
language sql stable
set search_path to ''
as $$
  select make_timestamptz(extract(year from p_day)::int, extract(month from p_day)::int, extract(day from p_day)::int, 9, 0, 0,
    coalesce((select nullif(o.timezone, '') from public.organizations o where o.id = p_organization_id), 'America/Mexico_City'))
$$;
revoke all on function private.scholarship_campaign_event_at(uuid, date) from public, anon, authenticated;

create or replace function private.scholarship_campaign_sync_calendar(p_campaign_id uuid)
returns void
language plpgsql
security definer
set search_path to 'pg_catalog','app','private'
as $$
declare c app.scholarship_campaigns; v_nombre text; v_open uuid; v_close uuid; v_res uuid;
  v_a timestamptz; v_c timestamptz; v_r timestamptz;
begin
  select * into c from app.scholarship_campaigns where id = p_campaign_id;
  if not found then raise exception 'Convocatoria no encontrada'; end if;
  v_nombre := initcap(c.season) || ' ' || c.year;
  v_a := private.scholarship_campaign_event_at(c.organization_id, c.application_open_at);
  v_c := private.scholarship_campaign_event_at(c.organization_id, c.application_close_at);
  v_r := private.scholarship_campaign_event_at(c.organization_id, c.resolution_due_at);

  if c.calendar_event_open_id is null then
    insert into app.club_events(organization_id,title,starts_at,event_type,status,metadata,created_at,updated_at)
    values (c.organization_id, 'Abre Convocatoria de Becas '||v_nombre, v_a, 'administrative', 'scheduled',
      jsonb_build_object('scholarshipCampaignId', c.id), now(), now()) returning id into v_open;
  else
    update app.club_events set title='Abre Convocatoria de Becas '||v_nombre, starts_at=v_a, status='scheduled', archived_at=null, updated_at=now()
      where id = c.calendar_event_open_id returning id into v_open;
  end if;

  if c.calendar_event_close_id is null then
    insert into app.club_events(organization_id,title,starts_at,event_type,status,metadata,created_at,updated_at)
    values (c.organization_id, 'Cierra Convocatoria de Becas '||v_nombre, v_c, 'administrative', 'scheduled',
      jsonb_build_object('scholarshipCampaignId', c.id), now(), now()) returning id into v_close;
  else
    update app.club_events set title='Cierra Convocatoria de Becas '||v_nombre, starts_at=v_c, status='scheduled', archived_at=null, updated_at=now()
      where id = c.calendar_event_close_id returning id into v_close;
  end if;

  if c.calendar_event_resolution_id is null then
    insert into app.club_events(organization_id,title,starts_at,event_type,status,metadata,created_at,updated_at)
    values (c.organization_id, 'Fecha límite de resolución de Becas '||v_nombre, v_r, 'administrative', 'scheduled',
      jsonb_build_object('scholarshipCampaignId', c.id), now(), now()) returning id into v_res;
  else
    update app.club_events set title='Fecha límite de resolución de Becas '||v_nombre, starts_at=v_r, status='scheduled', archived_at=null, updated_at=now()
      where id = c.calendar_event_resolution_id returning id into v_res;
  end if;

  update app.scholarship_campaigns
     set calendar_event_open_id = v_open, calendar_event_close_id = v_close, calendar_event_resolution_id = v_res, updated_at = now()
   where id = c.id;
end $$;
revoke all on function private.scholarship_campaign_sync_calendar(uuid) from public, anon, authenticated;

-- Por si algún evento ya se hubiera guardado a medianoche UTC (hoy no hay ninguno).
update app.club_events e
   set starts_at = private.scholarship_campaign_event_at(e.organization_id, (e.starts_at at time zone 'UTC')::date), updated_at = now()
 where e.metadata ? 'scholarshipCampaignId' and (e.starts_at at time zone 'UTC')::time = '00:00';

-- 2) Cancelar archiva los 3 eventos del calendario.
create or replace function private.command_cancel_scholarship_campaign(p_organization_id uuid, p_campaign_id uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog','app','private'
as $function$
declare c app.scholarship_campaigns; v_motivo text := nullif(btrim(coalesce(p_reason,'')),'');
begin
  if not private.is_presidency(p_organization_id) then raise exception 'Not authorized'; end if;
  if v_motivo is null or length(v_motivo) < 5 then raise exception 'Escribe el motivo (al menos 5 letras): queda en el registro.'; end if;
  select * into c from app.scholarship_campaigns where id = p_campaign_id and organization_id = p_organization_id for update;
  if not found then raise exception 'Convocatoria no encontrada'; end if;
  if c.lifecycle in ('cancelada','resuelta') then raise exception 'Esa convocatoria ya no se puede cancelar.'; end if;

  update app.scholarship_campaigns set lifecycle='cancelada', cancelled_at=now(), updated_at=now() where id = c.id;

  update app.club_events set status='cancelled', archived_at=now(), updated_at=now()
   where organization_id = p_organization_id and archived_at is null
     and id in (c.calendar_event_open_id, c.calendar_event_close_id, c.calendar_event_resolution_id);

  insert into app.domain_events(organization_id,event_type,aggregate_type,aggregate_id,payload,actor_user_id)
  values (p_organization_id,'ScholarshipCampaignCancelled','scholarship_campaign',c.id, jsonb_build_object('code',c.code,'reason',v_motivo), auth.uid());

  return jsonb_build_object('ok', true);
end $function$;
revoke all on function private.command_cancel_scholarship_campaign(uuid, uuid, text) from public, anon, authenticated;

-- 8) Indicadores: monto mensual aprobado (cuota de lista × %) y Fondo Interno.
create or replace function private.query_scholarship_campaigns_admin(p_organization_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog','app','private'
as $function$
declare v_data jsonb; v_hoy date := private.hoy_mx(); v_fondo jsonb;
begin
  if not private.puede_ver_becas(p_organization_id) then raise exception 'Not authorized'; end if;
  v_fondo := private.scholarship_internal_fund(p_organization_id);
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id, 'code', c.code, 'season', c.season, 'year', c.year, 'kind', c.kind,
    'lifecycle', c.lifecycle, 'status', private.scholarship_campaign_status(c, v_hoy),
    'applicationOpenAt', c.application_open_at, 'applicationCloseAt', c.application_close_at, 'resolutionDueAt', c.resolution_due_at,
    'familyPortalVisible', c.family_portal_visible, 'extraordinaryRequestsEnabled', c.extraordinary_requests_enabled,
    'publishedAt', c.published_at,
    'indicadores', jsonb_build_object(
      'recibidas', (select count(*) from app.scholarship_applications a where a.campaign_id = c.id and a.status <> 'borrador'),
      'pendientesDocumentos', (select count(*) from app.scholarship_applications a where a.campaign_id = c.id and a.status = 'info_pendiente'),
      'pagadas', (select count(*) from app.scholarship_applications a where a.campaign_id = c.id and a.fee_status = 'paid'),
      'exentas', (select count(*) from app.scholarship_applications a where a.campaign_id = c.id and a.fee_status = 'waived'),
      'enRevision', (select count(*) from app.scholarship_applications a where a.campaign_id = c.id and a.status = 'en_revision_administrativa'),
      'comite', (select count(*) from app.scholarship_applications a where a.campaign_id = c.id and a.status = 'comite'),
      'aprobadas', (select count(*) from app.scholarship_applications a where a.campaign_id = c.id and a.status = 'aprobada'),
      'noAprobadas', (select count(*) from app.scholarship_applications a where a.campaign_id = c.id and a.status = 'no_aprobada'),
      'montoMensual', (select coalesce(round(sum(coalesce(cu.cuota, 0) * a.decided_percentage / 100), 2), 0)
                         from app.scholarship_applications a
                         left join lateral (select ct.monthly_fee cuota from app.player_enrollments pe join app.categories ct on ct.id = pe.category_id
                                             where pe.player_id = a.player_id and pe.organization_id = p_organization_id and pe.status = 'active'
                                             order by pe.starts_on desc nulls last limit 1) cu on true
                        where a.campaign_id = c.id and a.status = 'aprobada'),
      'montoMensualFondoInterno', (select coalesce(round(sum(coalesce(cu.cuota, 0) * a.decided_percentage / 100), 2), 0)
                         from app.scholarship_applications a
                         left join lateral (select ct.monthly_fee cuota from app.player_enrollments pe join app.categories ct on ct.id = pe.category_id
                                             where pe.player_id = a.player_id and pe.organization_id = p_organization_id and pe.status = 'active'
                                             order by pe.starts_on desc nulls last limit 1) cu on true
                        where a.campaign_id = c.id and a.status = 'aprobada' and a.modality <> 'curtibrother'),
      'fondoInterno', v_fondo)
  ) order by c.application_open_at), '[]'::jsonb) into v_data
  from app.scholarship_campaigns c where c.organization_id = p_organization_id;
  return v_data;
end $function$;
revoke all on function private.query_scholarship_campaigns_admin(uuid) from public, anon, authenticated;

-- 7) Convocatorias automáticas: una ordinaria en borrador por cada temporada
--    futura que todavía no tiene. Presidencia revisa y publica.
create or replace function private.run_scholarship_campaign_upkeep()
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare v_hoy date := private.hoy_mx(); s record; v_p jsonb; v_id uuid; u uuid; v_n int := 0; v_nombre text;
begin
  for s in
    select t.* from app.seasons t
     where t.metadata->>'tipo' in ('clausura','apertura') and t.status <> 'archived' and t.starts_on > v_hoy
       and exists (select 1 from app.scholarship_campaigns x where x.organization_id = t.organization_id)
       and not exists (select 1 from app.scholarship_campaigns x where x.organization_id = t.organization_id and x.code = t.code)
  loop
    v_p := private.propose_scholarship_campaign(s.organization_id, s.metadata->>'tipo', extract(year from s.starts_on + 6)::int);
    if v_p->>'code' <> s.code or (v_p->>'applicationOpenAt')::date < v_hoy then continue; end if;
    insert into app.scholarship_campaigns(organization_id, code, season_id, season, year, kind, lifecycle,
      application_open_at, application_close_at, resolution_due_at)
    values (s.organization_id, s.code, s.id, s.metadata->>'tipo', (v_p->>'year')::int, 'ordinaria', 'borrador',
      (v_p->>'applicationOpenAt')::date, (v_p->>'applicationCloseAt')::date, (v_p->>'resolutionDueAt')::date)
    on conflict (organization_id, code) do nothing
    returning id into v_id;
    if v_id is null then continue; end if;
    v_n := v_n + 1;
    v_nombre := initcap(s.metadata->>'tipo') || ' ' || (v_p->>'year');
    insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload, actor_user_id)
    values (s.organization_id, 'ScholarshipCampaignProposed', 'scholarship_campaign', v_id, v_p, null);
    for u in select m.user_id from public.organization_memberships m
              where m.organization_id = s.organization_id and m.active and m.role = 'Presidencia' loop
      perform private.publish_system_announcement(s.organization_id,
        'Revisa la convocatoria de becas ' || v_nombre,
        'Se preparó sola en borrador: abre el ' || to_char((v_p->>'applicationOpenAt')::date, 'DD/MM/YYYY') ||
        ' y cierra el ' || to_char((v_p->>'applicationCloseAt')::date, 'DD/MM/YYYY') || '. Revísala y publícala en Becas.',
        'user', u::text, 'scholarship_campaign', v_id);
    end loop;
    v_id := null;
  end loop;
  return jsonb_build_object('creadas', v_n);
end $$;
revoke all on function private.run_scholarship_campaign_upkeep() from public, anon, authenticated;

select cron.schedule('tanneros-convocatorias-becas', '23 14 * * *', 'select private.run_scholarship_campaign_upkeep();')
 where not exists (select 1 from cron.job where jobname = 'tanneros-convocatorias-becas');

-- Centro Tanner público: sólo temporada, estado y fechas de la convocatoria publicada.
create or replace function private.public_scholarship_campaign(p_public_key text)
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog','app','public','private'
as $$
declare v_org uuid; c app.scholarship_campaigns; v_hoy date := private.hoy_mx();
begin
  perform private.enforce_public_rate_limit('scholarship_campaign_public', 300, interval '1 hour');
  v_org := private.public_organization(p_public_key);
  if v_org is null then return jsonb_build_object('campaign', null); end if;
  select * into c from app.scholarship_campaigns
   where organization_id = v_org and lifecycle = 'publicada' and family_portal_visible and v_hoy <= application_close_at
   order by application_open_at limit 1;
  if c.id is null then return jsonb_build_object('campaign', null); end if;
  return jsonb_build_object('campaign', jsonb_build_object('season', c.season, 'year', c.year,
    'status', private.scholarship_campaign_status(c, v_hoy),
    'applicationOpenAt', c.application_open_at, 'applicationCloseAt', c.application_close_at));
end $$;
revoke all on function private.public_scholarship_campaign(text) from public, anon, authenticated;

create or replace function public.v2_public_scholarship_campaign(club_key text)
returns jsonb language sql security definer set search_path to 'pg_catalog','private' as
  $$ select private.public_scholarship_campaign(v2_public_scholarship_campaign.club_key) $$;
revoke all on function public.v2_public_scholarship_campaign(text) from public;
grant execute on function public.v2_public_scholarship_campaign(text) to anon, authenticated;
;
