-- Reverso de h150 · Preventas. Quita las funciones y las tablas.
-- Los cargos que ya se crearon desde una preventa NO se borran: son deuda real
-- de las familias y viven en app.charges (source = 'preventa').
drop function if exists public.v2_portal_presale_signup(uuid, uuid);
drop function if exists public.v2_portal_presales();
drop function if exists public.v2_close_presale(uuid, uuid);
drop function if exists public.v2_upsert_presale(uuid, uuid, jsonb);
drop function if exists public.v2_presales(uuid);
drop function if exists private.presale_json(app.presales);
drop function if exists private.presale_stats(app.presales);
drop function if exists private.presale_for_player(app.presales, app.players);
drop function if exists private.presale_price(app.presales, date);
drop function if exists private.presale_today();
drop table if exists app.presale_signups;
drop table if exists app.presales;
-- Y la analítica de uso regresa a 38 módulos (sin 'preventas').
create or replace function private.usage_modulos()
returns text[] language sql immutable set search_path to '' as $$
  select array['inicio','mensajes','club','direccion','taquilla','dinero','contabilidad','finanzas','jugadores','asistencia','becas','partidos',
    'calendario','centro_tanner','academias','formacion','prospectos','candidatos','staff','cumpleanos','encuestas','scouting','visorias',
    'cursosVerano','tienda','catalogo','utileria','estacionamiento','patrocinadores','metricas','ideas','usuarios','invitaciones','admin','cambios','qa','convocatoria','live']
$$;
revoke all on function private.usage_modulos() from public, anon, authenticated;
