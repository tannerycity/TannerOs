-- h119 (09/12/2026): la verificación pública del gafete con el nombre de la
-- casa para lo abierto sin sesión (v2_public_*), como los formularios
-- públicos. La de h117 (v2_gafete_publico) se cierra a public y anon y se
-- borra: la página /gafete/ ya llama a la nueva.

create or replace function public.v2_public_gafete(token text)
returns jsonb
language sql
stable security definer
set search_path to 'pg_catalog', 'private'
as $function$ select private.query_gafete_publico(token) $function$;

revoke all on function public.v2_public_gafete(text) from public;
grant execute on function public.v2_public_gafete(text) to anon, authenticated;

revoke all on function public.v2_gafete_publico(text) from public, anon;
drop function if exists public.v2_gafete_publico(text);
;
