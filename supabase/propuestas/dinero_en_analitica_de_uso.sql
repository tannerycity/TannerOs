-- PROPUESTA · NO APLICADA (18/12/2026)
-- Dinero (/dinero/) es una pantalla nueva del menú: todo el dinero del club
-- en un solo lugar (marcador del mes, quién nos debe, cómo entra el dinero y
-- el análisis). Para que la analítica de uso la cuente como módulo, el
-- catálogo cerrado de private.usage_modulos() debe incluir 'dinero'.
-- Es la misma lista de h101a más 'dinero'. Al aplicarla: agregar 'dinero' a
-- MODULOS en v2/analitica-uso.js en el mismo cambio.
create or replace function private.usage_modulos()
returns text[] language sql immutable set search_path to '' as $$
  select array['inicio','mensajes','club','direccion','taquilla','dinero','contabilidad','finanzas','jugadores','asistencia','becas','partidos',
    'calendario','centro_tanner','academias','formacion','prospectos','candidatos','staff','cumpleanos','encuestas','scouting','visorias',
    'cursosVerano','tienda','catalogo','utileria','estacionamiento','patrocinadores','metricas','ideas','usuarios','invitaciones','admin','cambios','qa','convocatoria','live']
$$;
revoke all on function private.usage_modulos() from public, anon, authenticated;
