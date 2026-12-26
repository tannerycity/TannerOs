-- h150 · Convocatorias de becas, fase 3: Administración (publicar, editar,
-- cancelar) + indicadores. Sólo Presidencia.

create or replace function private.command_publish_scholarship_campaign(p_organization_id uuid, p_campaign_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog','app','private'
as $function$
declare c app.scholarship_campaigns;
begin
  if not private.is_presidency(p_organization_id) then raise exception 'Not authorized'; end if;
  select * into c from app.scholarship_campaigns where id = p_campaign_id and organization_id = p_organization_id for update;
  if not found then raise exception 'Convocatoria no encontrada'; end if;
  if c.lifecycle <> 'borrador' then raise exception 'Sólo se puede publicar una convocatoria en borrador.'; end if;

  update app.scholarship_campaigns set lifecycle='publicada', published_at=now(), updated_at=now() where id = c.id;
  perform private.scholarship_campaign_sync_calendar(c.id);

  insert into app.domain_events(organization_id,event_type,aggregate_type,aggregate_id,payload,actor_user_id)
  values (p_organization_id,'ScholarshipCampaignPublished','scholarship_campaign',c.id,
    jsonb_build_object('code',c.code,'applicationOpenAt',c.application_open_at,'applicationCloseAt',c.application_close_at), auth.uid());

  return jsonb_build_object('ok', true);
end $function$;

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

  insert into app.domain_events(organization_id,event_type,aggregate_type,aggregate_id,payload,actor_user_id)
  values (p_organization_id,'ScholarshipCampaignCancelled','scholarship_campaign',c.id, jsonb_build_object('code',c.code,'reason',v_motivo), auth.uid());

  return jsonb_build_object('ok', true);
end $function$;

-- Edita fechas y visibilidad. Si ya hay solicitudes ligadas y las fechas
-- cambian, exige p_confirm=true (si no, avisa cuántas hay para que la
-- pantalla muestre la advertencia antes de reintentar).
create or replace function private.command_update_scholarship_campaign(
  p_organization_id uuid, p_campaign_id uuid,
  p_application_open_at date, p_application_close_at date, p_resolution_due_at date,
  p_family_portal_visible boolean, p_extraordinary_requests_enabled boolean,
  p_confirm boolean default false)
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog','app','private'
as $function$
declare c app.scholarship_campaigns; v_n int; v_fechas_cambian boolean;
begin
  if not private.is_presidency(p_organization_id) then raise exception 'Not authorized'; end if;
  select * into c from app.scholarship_campaigns where id = p_campaign_id and organization_id = p_organization_id for update;
  if not found then raise exception 'Convocatoria no encontrada'; end if;
  if c.lifecycle in ('cancelada','resuelta') then raise exception 'Esa convocatoria ya no se puede editar.'; end if;
  if p_application_open_at >= p_application_close_at or p_application_close_at > p_resolution_due_at then
    raise exception 'Revisa las fechas: abre antes de cerrar, y cierra antes o el mismo día que resuelve.';
  end if;

  v_fechas_cambian := p_application_open_at <> c.application_open_at or p_application_close_at <> c.application_close_at
    or p_resolution_due_at <> c.resolution_due_at;

  if v_fechas_cambian and not p_confirm then
    select count(*) into v_n from app.scholarship_applications where campaign_id = c.id;
    if v_n > 0 then
      raise exception 'Esta convocatoria ya tiene % solicitud(es) registrada(s). Cambiar las fechas puede afectar la comunicación con las familias. Confirma para continuar.', v_n;
    end if;
  end if;

  update app.scholarship_campaigns set
    application_open_at = p_application_open_at, application_close_at = p_application_close_at, resolution_due_at = p_resolution_due_at,
    family_portal_visible = p_family_portal_visible, extraordinary_requests_enabled = p_extraordinary_requests_enabled, updated_at = now()
  where id = c.id;

  if c.lifecycle = 'publicada' then perform private.scholarship_campaign_sync_calendar(c.id); end if;

  insert into app.domain_events(organization_id,event_type,aggregate_type,aggregate_id,payload,actor_user_id)
  values (p_organization_id,'ScholarshipCampaignUpdated','scholarship_campaign',c.id,
    jsonb_build_object('code',c.code,'applicationOpenAt',p_application_open_at,'applicationCloseAt',p_application_close_at,'resolutionDueAt',p_resolution_due_at), auth.uid());

  return jsonb_build_object('ok', true);
end $function$;

-- Lista admin con indicadores básicos (point 26 del encargo — montos en
-- pesos quedan fuera de esta primera versión: hoy ninguna solicitud trae
-- campaign_id, así que esos conteos saldrían en 0 de cualquier forma).
create or replace function private.query_scholarship_campaigns_admin(p_organization_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog','app','private'
as $function$
declare v_data jsonb;
begin
  if not private.puede_ver_becas(p_organization_id) then raise exception 'Not authorized'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id, 'code', c.code, 'season', c.season, 'year', c.year, 'kind', c.kind,
    'lifecycle', c.lifecycle, 'status', private.scholarship_campaign_status(c.*, current_date),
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
      'noAprobadas', (select count(*) from app.scholarship_applications a where a.campaign_id = c.id and a.status = 'no_aprobada'))
  ) order by c.application_open_at), '[]'::jsonb) into v_data
  from app.scholarship_campaigns c where c.organization_id = p_organization_id;
  return v_data;
end $function$;

create or replace function public.v2_scholarship_campaigns_admin(organization_id uuid)
returns jsonb language sql security definer set search_path to 'pg_catalog','private' as
  $$ select private.query_scholarship_campaigns_admin(v2_scholarship_campaigns_admin.organization_id) $$;
revoke all on function public.v2_scholarship_campaigns_admin(uuid) from public, anon;
grant execute on function public.v2_scholarship_campaigns_admin(uuid) to authenticated;

create or replace function public.v2_scholarship_campaign_publish(organization_id uuid, campaign_id uuid)
returns jsonb language sql security definer set search_path to 'pg_catalog','private' as
  $$ select private.command_publish_scholarship_campaign(v2_scholarship_campaign_publish.organization_id, v2_scholarship_campaign_publish.campaign_id) $$;
revoke all on function public.v2_scholarship_campaign_publish(uuid,uuid) from public, anon;
grant execute on function public.v2_scholarship_campaign_publish(uuid,uuid) to authenticated;

create or replace function public.v2_scholarship_campaign_cancel(organization_id uuid, campaign_id uuid, reason text)
returns jsonb language sql security definer set search_path to 'pg_catalog','private' as
  $$ select private.command_cancel_scholarship_campaign(v2_scholarship_campaign_cancel.organization_id, v2_scholarship_campaign_cancel.campaign_id, v2_scholarship_campaign_cancel.reason) $$;
revoke all on function public.v2_scholarship_campaign_cancel(uuid,uuid,text) from public, anon;
grant execute on function public.v2_scholarship_campaign_cancel(uuid,uuid,text) to authenticated;

create or replace function public.v2_scholarship_campaign_update(organization_id uuid, campaign_id uuid,
  application_open_at date, application_close_at date, resolution_due_at date,
  family_portal_visible boolean, extraordinary_requests_enabled boolean, confirm boolean default false)
returns jsonb language sql security definer set search_path to 'pg_catalog','private' as
  $$ select private.command_update_scholarship_campaign(v2_scholarship_campaign_update.organization_id, v2_scholarship_campaign_update.campaign_id,
    v2_scholarship_campaign_update.application_open_at, v2_scholarship_campaign_update.application_close_at, v2_scholarship_campaign_update.resolution_due_at,
    v2_scholarship_campaign_update.family_portal_visible, v2_scholarship_campaign_update.extraordinary_requests_enabled, v2_scholarship_campaign_update.confirm) $$;
revoke all on function public.v2_scholarship_campaign_update(uuid,uuid,date,date,date,boolean,boolean,boolean) from public, anon;
grant execute on function public.v2_scholarship_campaign_update(uuid,uuid,date,date,date,boolean,boolean,boolean) to authenticated;
;
