-- h142 (24/12/2026): "Mis pedidos" en el portal de la familia.
-- Presidencia: "si los papás ya tienen un pedido... que en su portal vea
-- este es tu pedido... el seguimiento... cuando le pongamos entregado, ya le
-- aparezca... y tenga un historial de mis pedidos".
--
-- Antes (portal_orders) sólo salían los pedidos ligados a un Tanner, cinco y
-- los entregados se iban a los 30 días. Ahora, de toda la familia:
--   · los de sus Tanners,
--   · los que hizo el tutor (guardian_id),
--   · los que se pidieron en la tienda con SU celular (el mismo con el que
--     entra al portal), aunque no se haya elegido Tanner.
-- Con su historial completo (hasta 60), lo más nuevo primero. Sólo lee.
create or replace function private.portal_my_orders()
returns jsonb
language plpgsql stable security definer
set search_path to 'pg_catalog', 'app', 'private'
as $$
declare g app.guardians; tel text;
begin
  select * into g from private.portal_guardian();
  if g.id is null then raise exception 'Portal access required'; end if;
  tel := right(regexp_replace(coalesce(g.phone, ''), '\D', '', 'g'), 10);
  return coalesce((
    select jsonb_agg(x.j order by x.creado desc) from (
      select o.created_at creado, jsonb_build_object(
        'id', o.id, 'folio', o.folio, 'createdAt', o.created_at, 'total', o.total,
        'paid', private.order_paid_amount(o.organization_id, o.id),
        'stage', private.order_stage(o.organization_id, o.id)->>'stage',
        'deliveredAt', o.delivered_at,
        'playerId', o.player_id,
        'playerName', (select nullif(split_part(trim(pl.first_name), ' ', 1), '') from app.players pl where pl.id = o.player_id),
        'items', (select coalesce(jsonb_agg(jsonb_build_object(
            'description', i.description, 'quantity', i.quantity,
            'talla', nullif(coalesce(i.attributes->>'talla', i.attributes->>'size'), ''),
            'nombre', nullif(coalesce(i.attributes->>'nombrePers', i.attributes->>'personalizationName'), ''),
            'numero', nullif(coalesce(i.attributes->>'numero', i.attributes->>'number'), ''),
            'manga', i.attributes->>'manga') order by i.created_at), '[]'::jsonb)
          from app.order_items i where i.order_id = o.id)) j
      from app.orders o
      where o.organization_id = g.organization_id and o.archived_at is null
        and o.status not in ('cancelled', 'refunded', 'draft')
        and (o.guardian_id = g.id
          or o.player_id in (select player_id from private.portal_player_ids())
          or (length(tel) = 10 and right(regexp_replace(coalesce(o.customer_phone, ''), '\D', '', 'g'), 10) = tel))
      order by o.created_at desc limit 60) x), '[]'::jsonb);
end $$;
revoke all on function private.portal_my_orders() from public, anon, authenticated;

create or replace function public.v2_portal_my_orders()
returns jsonb language sql stable security definer
set search_path to 'pg_catalog', 'private'
as $$ select private.portal_my_orders() $$;
revoke all on function public.v2_portal_my_orders() from public, anon;
grant execute on function public.v2_portal_my_orders() to authenticated;;
