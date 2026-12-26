create or replace function public.v2_pause_player(organization_id uuid, player_id uuid, withdrawn_at date, reason text)
returns void language sql security definer set search_path = pg_catalog, private
as $$ select private.command_pause_player(organization_id, player_id, withdrawn_at, reason) $$;

revoke all on function public.v2_pause_player(uuid, uuid, date, text) from public, anon;
grant execute on function public.v2_pause_player(uuid, uuid, date, text) to authenticated;;
