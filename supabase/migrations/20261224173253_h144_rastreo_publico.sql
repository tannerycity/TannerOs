-- h144 (24/12/2026): rastreo público del pedido, sin cuenta.
-- Presidencia: "si alguien entra, que es un aficionado y no tiene portal...
-- ¿cómo le daría su seguimiento?... espero que de todo el mundo compren
-- playeras". El aficionado sigue su pedido con:
--   1) la liga de rastreo: /tienda#/rastreo/<id del pedido>. El id es un
--      uuid imposible de adivinar (el mismo que ya abre su pago en línea);
--   2) "Rastrear mi pedido": folio + los últimos 4 dígitos del celular con
--      que pidió. Freno doble: por dispositivo (20 por hora) y por folio
--      (8 intentos fallidos por hora, de donde sea), para que nadie adivine.
-- Sólo enseña lo del pedido: folio, piezas, total, lo pagado y en qué paso
-- va. De la persona, sólo su primer nombre. Nada de celular ni correo.
create or replace function private.rastreo_publico(p_order_id uuid)
returns jsonb language plpgsql stable security definer
set search_path to 'pg_catalog', 'app', 'private'
as $$
declare o app.orders;
begin
  select * into o from app.orders where id = p_order_id and archived_at is null and status <> 'draft';
  if not found then raise exception 'Pedido no encontrado'; end if;
  return jsonb_build_object(
    'id', o.id, 'folio', o.folio, 'createdAt', o.created_at, 'total', o.total,
    'paid', private.order_paid_amount(o.organization_id, o.id),
    'falta', private.pago_en_linea_falta_pedido(o),
    'stage', case when o.status in ('cancelled', 'refunded') then 'cancelado' else private.order_stage(o.organization_id, o.id)->>'stage' end,
    'deliveredAt', o.delivered_at,
    'nombre', nullif(split_part(btrim(coalesce(o.customer_name, '')), ' ', 1), ''),
    'items', (select coalesce(jsonb_agg(jsonb_build_object(
        'description', i.description, 'quantity', i.quantity,
        'talla', nullif(coalesce(i.attributes->>'talla', i.attributes->>'size'), ''),
        'nombre', nullif(coalesce(i.attributes->>'nombrePers', i.attributes->>'personalizationName'), ''),
        'numero', nullif(coalesce(i.attributes->>'numero', i.attributes->>'number'), ''),
        'manga', i.attributes->>'manga') order by i.created_at), '[]'::jsonb)
      from app.order_items i where i.order_id = o.id));
end $$;
revoke all on function private.rastreo_publico(uuid) from public, anon, authenticated;

create or replace function public.v2_public_order_track(order_id uuid)
returns jsonb language plpgsql security definer
set search_path to 'pg_catalog', 'private'
as $$
begin
  perform private.enforce_public_rate_limit('rastreo', 240, interval '1 hour');
  return private.rastreo_publico(order_id);
end $$;
revoke all on function public.v2_public_order_track(uuid) from public;
grant execute on function public.v2_public_order_track(uuid) to anon, authenticated;

create or replace function public.v2_public_order_find(club_key text, folio text, ultimos4 text)
returns uuid language plpgsql security definer
set search_path to 'pg_catalog', 'app', 'private'
as $$
declare v_org uuid; v_folio text := upper(btrim(coalesce(folio, ''))); v_tel text := regexp_replace(coalesce(ultimos4, ''), '\D', '', 'g');
  v_id uuid; v_fallos int; v_llave text;
begin
  perform private.enforce_public_rate_limit('rastreo_busca', 20, interval '1 hour');
  v_org := private.public_organization(club_key);
  if v_org is null then raise exception 'Tienda no encontrada'; end if;
  if v_folio = '' or length(v_tel) <> 4 then raise exception 'Escribe tu folio y los últimos 4 dígitos de tu celular'; end if;
  v_llave := 'rastreo_fallo:' || v_org || ':' || v_folio;
  select count(*) into v_fallos from private.public_request_log where action = v_llave and occurred_at >= now() - interval '1 hour';
  if v_fallos >= 8 then raise exception 'Demasiados intentos con ese folio. Intenta en una hora o escríbenos por WhatsApp.'; end if;
  select o.id into v_id from app.orders o
   where o.organization_id = v_org and upper(o.folio) = v_folio and o.archived_at is null and o.status <> 'draft'
     and right(regexp_replace(coalesce(o.customer_phone, ''), '\D', '', 'g'), 4) = v_tel
   limit 1;
  if v_id is null then
    -- Sin excepción: el intento fallido tiene que quedar contado (una
    -- excepción desharía el insert). La pantalla dice "no lo encontramos".
    insert into private.public_request_log(action, fingerprint) values (v_llave, private.request_fingerprint());
    return null;
  end if;
  return v_id;
end $$;
revoke all on function public.v2_public_order_find(text, text, text) from public;
grant execute on function public.v2_public_order_find(text, text, text) to anon, authenticated;;
