-- Reverso de Tanner LIVE (h101a…f, h111, h121 y h136). Deja la base como estaba antes. Probado en
-- local; en producción sólo con decisión de Presidencia.
-- Borra las tablas live_* y sus datos (cámaras, horarios, tickets, bitácora
-- técnica). La bitácora general (app.audit_events, eventos 'live.%') se queda:
-- nada se borra de auditoría.
begin;

do $$
declare f text;
begin
  for f in select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where (n.nspname = 'public' and p.proname like 'v2\_live\_%')
               or (n.nspname = 'private' and p.proname like 'live\_%')
  loop
    execute format('drop function %s', f);
  end loop;
end $$;

drop table if exists app.live_marcadores, app.live_youtube, app.live_agentes, app.live_diagnostics, app.live_tickets, app.live_broadcasts, app.live_viewer_terms, app.live_access_blocks,
  app.live_camera_windows, app.live_camera_audience, app.live_cameras, app.live_recorders, app.live_settings;

-- h136 agregó la carpeta 'live' al almacén: se deja como estaba.
create or replace function private.storage_module_code(p_name text)
returns text language sql immutable set search_path = pg_catalog as $$
  select case (string_to_array(p_name,'/'))[3]
    when 'players' then 'players' when 'guardians' then 'players' when 'billing' then 'billing'
    when 'accounting' then 'accounting' when 'academies' then 'academies' when 'attendance' then 'attendance'
    when 'programs' then 'programs' when 'commerce' then 'commerce' when 'prospects' then 'prospects'
    when 'scouting' then 'scouting' when 'sponsors' then 'sponsors' when 'equipment' then 'equipment'
    when 'admin' then 'admin' else null end
$$;

delete from public.role_module_permissions where module_code = 'live';
delete from private.membership_module_overrides where module_code = 'live';
delete from public.organization_module_overrides where module_code = 'live';
delete from public.plan_modules where module_code = 'live';
delete from public.modules where code = 'live';

create or replace function private.usage_modulos()
returns text[] language sql immutable set search_path to '' as $$
  select array['inicio','mensajes','club','direccion','taquilla','contabilidad','finanzas','jugadores','asistencia','becas','partidos',
    'calendario','centro_tanner','academias','formacion','prospectos','candidatos','staff','cumpleanos','encuestas','scouting','visorias',
    'cursosVerano','tienda','catalogo','utileria','estacionamiento','patrocinadores','metricas','ideas','usuarios','invitaciones','admin','cambios','qa','convocatoria']
$$;
revoke all on function private.usage_modulos() from public, anon, authenticated;

commit;
