-- h149 · Convocatorias de becas, fase 2 (parte backend): el estado de la
-- convocatoria vigente para el Panel de Familias. Puramente informativo por
-- ahora — no bloquea ninguna solicitud todavía (eso espera a que exista un
-- botón de Administración para publicar una convocatoria real).
create or replace function private.portal_scholarship_campaign()
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog','app','private'
as $function$
declare g app.guardians; c app.scholarship_campaigns; v_estado text;
begin
  select * into g from private.portal_guardian();
  if g.id is null then return jsonb_build_object('campaign', null); end if;

  select * into c from app.scholarship_campaigns
   where organization_id = g.organization_id and lifecycle = 'publicada' and family_portal_visible
     and current_date <= resolution_due_at
   order by application_open_at limit 1;

  if c.id is null then
    select * into c from app.scholarship_campaigns
     where organization_id = g.organization_id and lifecycle = 'publicada' and family_portal_visible
       and application_open_at > current_date
     order by application_open_at limit 1;
  end if;

  if c.id is null then return jsonb_build_object('campaign', null); end if;

  v_estado := private.scholarship_campaign_status(c.*, current_date);
  return jsonb_build_object('campaign', jsonb_build_object(
    'code', c.code, 'season', c.season, 'year', c.year, 'kind', c.kind, 'status', v_estado,
    'applicationOpenAt', c.application_open_at, 'applicationCloseAt', c.application_close_at,
    'resolutionDueAt', c.resolution_due_at, 'extraordinaryRequestsEnabled', c.extraordinary_requests_enabled));
end
$function$;
revoke all on function private.portal_scholarship_campaign() from public, anon, authenticated;

create or replace function public.v2_portal_scholarship_campaign()
returns jsonb language sql security definer set search_path to 'pg_catalog','private' as $$ select private.portal_scholarship_campaign() $$;
revoke all on function public.v2_portal_scholarship_campaign() from public, anon;
grant execute on function public.v2_portal_scholarship_campaign() to authenticated;
;
