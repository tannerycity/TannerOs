-- h140 · Fichajes: la fecha en que cada prospecto se volvió Tanner (21/12/2026).
-- Presidencia: "deberían de venir primero los fichajes... a quién ficharon, de
-- dónde viene". La pantalla abre con los nuevos Tanners, del más reciente al más
-- viejo; v2_prospects no trae esa fecha, así que sale del jugador que se creó al
-- fichar (fecha de alta, si no la de registro o creación), con su categoría.
create or replace function public.v2_prospect_signings(organization_id uuid)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, app, private as $$
begin
  if not private.has_any_module_access(v2_prospect_signings.organization_id, array['prospects','scouting'], false) then raise exception 'Not authorized'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'at', coalesce(pl.joined_at::timestamptz, pl.registered_at, pl.created_at), 'category', pl.category, 'position', pl.position) order by coalesce(pl.joined_at::timestamptz, pl.registered_at, pl.created_at) desc)
    from app.prospects p join app.players pl on pl.id = p.converted_player_id and pl.organization_id = p.organization_id
   where p.organization_id = v2_prospect_signings.organization_id and p.status = 'converted' and p.archived_at is null), '[]'::jsonb);
end $$;
revoke all on function public.v2_prospect_signings(uuid) from public, anon;
grant execute on function public.v2_prospect_signings(uuid) to authenticated;
