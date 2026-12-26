create or replace function private.jerseys_del_tanner(p_organization_id uuid, p_player_id uuid)
returns jsonb language sql stable security definer set search_path = 'pg_catalog', 'app', 'private' as $$
  with piezas as (
    select private.order_stage(o.organization_id, o.id)->>'stage' as stage, i.quantity
      from app.orders o
      join app.order_items i on i.order_id = o.id
      left join app.products p on p.id = i.product_id
     where o.organization_id = p_organization_id and o.player_id = p_player_id
       and o.archived_at is null
       and coalesce(o.status, '') not in ('cancelled', 'canceled', 'cancelado', 'refunded', 'draft')
       and coalesce(p.personalizable, coalesce(p.name, i.description, '') ~* '(jersey|uniforme|playera)')
  )
  select jsonb_build_object(
    'meta', 2,
    'entregados', coalesce(sum(quantity) filter (where stage = 'entregado'), 0),
    'enCamino', coalesce(sum(quantity) filter (where stage in ('para_proveedor', 'con_proveedor', 'para_entregar')), 0),
    'porPagar', coalesce(sum(quantity) filter (where stage in ('por_validar', 'por_cobrar')), 0))
  from piezas
$$;
revoke all on function private.jerseys_del_tanner(uuid, uuid) from public, anon, authenticated;

create or replace function private.portal_uniforme(p_player_id uuid)
returns jsonb language plpgsql stable security definer set search_path = 'pg_catalog', 'app', 'private' as $$
declare g app.guardians;
begin
  select * into g from private.portal_guardian();
  if g.id is null then raise exception 'Portal access required'; end if;
  if not private.portal_owns_player(p_player_id) then raise exception 'Not authorized'; end if;
  return private.jerseys_del_tanner(g.organization_id, p_player_id);
end $$;
revoke all on function private.portal_uniforme(uuid) from public, anon, authenticated;

create or replace function public.v2_portal_uniforme(player_id uuid)
returns jsonb language sql stable security definer set search_path = 'pg_catalog', 'private' as $$
  select private.portal_uniforme(player_id)
$$;
revoke all on function public.v2_portal_uniforme(uuid) from public, anon;
grant execute on function public.v2_portal_uniforme(uuid) to authenticated;;
