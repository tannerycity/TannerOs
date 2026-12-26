-- h143 (24/12/2026): pagar en línea TODOS los pedidos de la familia.
-- h142 enseña en el portal los pedidos que el tutor hizo en la tienda con su
-- celular aunque no eligiera Tanner (player_id nulo). Mercado Pago desde el
-- portal sólo encontraba los ligados a un Tanner. Aquí se suma ese caso, y
-- sólo ese: lo que ya se cobraba se cobra igual (el pago se aplica por
-- order_id y guarda o.player_id tal cual, nulo incluido, como en la tienda).
create or replace function private.portal_es_pedido_familiar(p_order_id uuid)
returns boolean language plpgsql stable security definer
set search_path to 'pg_catalog', 'app', 'private'
as $$
declare g app.guardians; tel text;
begin
  select * into g from private.portal_guardian();
  if g.id is null then return false; end if;
  tel := right(regexp_replace(coalesce(g.phone, ''), '\D', '', 'g'), 10);
  return exists (select 1 from app.orders o
    where o.id = p_order_id and o.organization_id = g.organization_id and o.archived_at is null
      and (o.guardian_id = g.id
        or o.player_id in (select player_id from private.portal_player_ids())
        or (length(tel) = 10 and right(regexp_replace(coalesce(o.customer_phone, ''), '\D', '', 'g'), 10) = tel)));
end $$;
revoke all on function private.portal_es_pedido_familiar(uuid) from public, anon, authenticated;

-- Las tres funciones se ajustan en su texto exacto: si alguna cambió y el
-- texto ya no está, la migración falla en vez de dejar algo a medias.
do $$
declare d text; n text;
begin
  d := pg_get_functiondef('private.pago_en_linea_portal_info(uuid)'::regprocedure);
  n := replace(d, 'where o.player_id = p_player_id and o.organization_id = v_org and o.archived_at is null',
    'where o.organization_id = v_org and o.archived_at is null and (o.player_id = p_player_id or (o.player_id is null and private.portal_es_pedido_familiar(o.id)))');
  if n = d then raise exception 'h143: pago_en_linea_portal_info cambió'; end if;
  execute n;

  d := pg_get_functiondef('private.pago_en_linea_portal_inicia(uuid,text,uuid[])'::regprocedure);
  n := replace(d, 'select * into o from app.orders where player_id = p_player_id and organization_id = v_org',
    'select * into o from app.orders where organization_id = v_org and (player_id = p_player_id or (player_id is null and private.portal_es_pedido_familiar(id)))');
  if n = d then raise exception 'h143: pago_en_linea_portal_inicia cambió'; end if;
  execute n;

  d := pg_get_functiondef('public.v2_online_payment_portal_start(uuid,text,uuid[])'::regprocedure);
  n := replace(d, '(select o.id from app.orders o where o.player_id = $1 and o.folio = btrim($2) limit 1)',
    '(select o.id from app.orders o where (o.player_id = $1 or (o.player_id is null and private.portal_es_pedido_familiar(o.id))) and o.folio = btrim($2) limit 1)');
  if n = d then raise exception 'h143: v2_online_payment_portal_start cambió'; end if;
  execute n;
end $$;;
