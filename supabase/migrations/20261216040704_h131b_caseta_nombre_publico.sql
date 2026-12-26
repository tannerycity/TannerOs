-- h131b (16/12/2026): la consulta de la caseta sigue la convención del repo.
-- Toda función de public que pueda llamar un visitante sin sesión se llama
-- v2_public_* (scripts/barreras/funcion-interna-cerrada-a-anon.mjs). h131 la
-- creó como v2_caseta; aquí se cierra ese nombre y queda v2_public_caseta,
-- abierta sólo a anon y authenticated. Nada más cambia.
revoke all on function public.v2_caseta(text, text) from public, anon;
alter function public.v2_caseta(text, text) rename to v2_public_caseta;
revoke all on function public.v2_public_caseta(text, text) from public;
grant execute on function public.v2_public_caseta(text, text) to anon, authenticated;;
