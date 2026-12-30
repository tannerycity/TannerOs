-- r4 · Planificación anual en la analítica de uso (29/12/2026).
-- La pantalla /marketing/planificacion/ se cuenta con su nombre. Mismo
-- catálogo que v2/analitica-uso.js; sólo agrega 'planificacion'.
create or replace function private.usage_modulos()
returns text[] language sql immutable set search_path to '' as $$
  select array['inicio','mensajes','club','direccion','taquilla','dinero','contabilidad','finanzas','jugadores','asistencia','becas','partidos',
    'calendario','centro_tanner','academias','formacion','prospectos','candidatos','staff','cumpleanos','encuestas','scouting','visorias',
    'cursosVerano','tienda','catalogo','preventas','utileria','estacionamiento','marketing','crecer','planificacion','beneficios','patrocinadores','metricas','ideas','usuarios','invitaciones','admin','cambios','qa','convocatoria','live']
$$;
