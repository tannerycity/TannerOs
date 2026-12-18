-- Dinero en la analítica de uso (18/12/2026)
-- Dinero (/dinero/) es una pantalla nueva del menú. Para que la analítica
-- de uso la cuente, el catálogo cerrado private.usage_modulos() incluye
-- 'dinero' (la lista de h101a más 'dinero', 38 módulos). Va junto con
-- MODULOS en v2/analitica-uso.js.
-- Reverso: restaurar la lista de h101a (37 módulos).
create or replace function private.usage_modulos()
returns text[] language sql immutable set search_path to '' as $$
  select array['inicio','mensajes','club','direccion','taquilla','dinero','contabilidad','finanzas','jugadores','asistencia','becas','partidos',
    'calendario','centro_tanner','academias','formacion','prospectos','candidatos','staff','cumpleanos','encuestas','scouting','visorias',
    'cursosVerano','tienda','catalogo','utileria','estacionamiento','patrocinadores','metricas','ideas','usuarios','invitaciones','admin','cambios','qa','convocatoria','live']
$$;
revoke all on function private.usage_modulos() from public, anon, authenticated;
