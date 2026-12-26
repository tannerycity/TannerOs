-- h111 · El recibo con UN solo folio y al número de la familia (03/12/2026).
--
-- Presidencia: "el folio sí debería de ser el mismo... si no nos metemos en
-- un pedo, imagínate que lo quiera yo buscar; debería de llevar
-- trazabilidad" y "el recibo de un pago anterior sigue sin número; también
-- ese deberíamos de arreglar".
--
-- Hoy hay dos folios para el mismo dinero: Taquilla da C-0071 (el número del
-- cobro, app.collection_tickets.numero) y el portal / la reimpresión inventan
-- P-xxxxxx con el inicio del pago. Aquí el recibo se arma en UN solo lugar, en
-- el servidor, con la misma regla para todos:
--   · si el pago salió de un cobro de Taquilla: folio C-0071, con TODO el
--     cobro (conceptos, Tanners, métodos), igual que el recibo del día;
--   · si no (pagos viejos, de otro origen): folio P-xxxxxx, con ese pago.
--
-- Dos puertas, cada una con su permiso:
--   · v2_portal_receipt(payment_id): la familia, sólo pagos de SUS Tanners
--     (portal_owns_player). Sin quién cobró ni notas internas.
--   · v2_payment_receipt(organization_id, payment_id): staff con Taquilla,
--     Contabilidad o Cobranza (el mismo permiso que Conciliación). Trae además
--     el teléfono y el nombre del tutor que paga, para mandarle el recibo a SU
--     número.
-- Sólo lee. No cambia datos ni tablas.

create or replace function private.datos_recibo(p_payment_id uuid)
returns jsonb language plpgsql stable security definer
set search_path to 'pg_catalog', 'app', 'private'
as $$
declare pm app.payments%rowtype; t app.collection_tickets%rowtype;
  v_nombres jsonb; v_lineas jsonb; v_jugadores uuid[];
begin
  select * into pm from app.payments where id = p_payment_id and voided_at is null;
  if pm.id is null then return null; end if;
  if pm.ticket_id is not null then select * into t from app.collection_tickets where id = pm.ticket_id; end if;

  if t.id is not null then
    -- Todo el cobro: cada concepto con su Tanner (un cobro puede llevar hermanos).
    select coalesce(array_agg(distinct (it->>'player_id')::uuid) filter (where it ? 'player_id'), '{}')
      into v_jugadores from jsonb_array_elements(t.items) it;
    if array_length(v_jugadores, 1) is null then v_jugadores := array[t.player_id]; end if;
    select coalesce(jsonb_agg(trim(concat_ws(' ', p.first_name, p.last_name)) order by p.first_name), '[]'::jsonb)
      into v_nombres from app.players p where p.id = any(v_jugadores) and p.organization_id = t.organization_id;
    select coalesce(jsonb_agg(jsonb_build_object('label', it->>'label', 'amount', (it->>'amount')::numeric) order by (it->>'i')::int), '[]'::jsonb)
      into v_lineas from jsonb_array_elements(t.items) it;
    return jsonb_build_object(
      'organizationId', t.organization_id, 'playerIds', to_jsonb(v_jugadores),
      'folio', 'C-' || lpad(t.numero::text, 4, '0'), 'fecha', t.payment_date,
      'tanners', v_nombres, 'lineas', v_lineas,
      'metodos', (select coalesce(jsonb_agg(jsonb_build_object('method', m->>'method', 'amount', (m->>'amount')::numeric)), '[]'::jsonb) from jsonb_array_elements(t.methods) m),
      'total', t.total, 'cobro', t.collected_by_name,
      'referencia', (select string_agg(m->>'reference', ' · ') from jsonb_array_elements(t.methods) m where nullif(btrim(m->>'reference'), '') is not null));
  end if;

  -- Un pago suelto: su propio folio, con el inicio de su id (el que ya usaba Taquilla).
  return jsonb_build_object(
    'organizationId', pm.organization_id, 'playerIds', to_jsonb(array[pm.player_id]),
    'folio', 'P-' || upper(substr(replace(pm.id::text, '-', ''), 1, 6)), 'fecha', pm.payment_date,
    'tanners', (select coalesce(jsonb_agg(trim(concat_ws(' ', p.first_name, p.last_name))), '[]'::jsonb) from app.players p where p.id = pm.player_id),
    'lineas', jsonb_build_array(jsonb_build_object('label', coalesce(nullif(btrim(pm.concept), ''), 'Pago'), 'amount', pm.amount)),
    'metodos', jsonb_build_array(jsonb_build_object('method', pm.method, 'amount', pm.amount)),
    'total', pm.amount, 'cobro', pm.collected_by_name, 'referencia', nullif(btrim(pm.reference), ''));
end $$;
revoke all on function private.datos_recibo(uuid) from public, anon, authenticated;

-- La familia: sólo si el pago es de uno de SUS Tanners.
create or replace function private.portal_receipt(p_payment_id uuid)
returns jsonb language plpgsql stable security definer
set search_path to 'pg_catalog', 'app', 'private'
as $$
declare v jsonb; v_player uuid;
begin
  select player_id into v_player from app.payments where id = p_payment_id;
  if v_player is null or not private.portal_owns_player(v_player) then raise exception 'Not authorized'; end if;
  v := private.datos_recibo(p_payment_id);
  if v is null then raise exception 'Recibo no disponible'; end if;
  -- A la familia no le hace falta saber quién del club lo capturó.
  return v - 'cobro' - 'organizationId' - 'playerIds';
end $$;
revoke all on function private.portal_receipt(uuid) from public, anon, authenticated;

-- Staff: el mismo permiso que Conciliación. Con el tutor que paga y su teléfono.
create or replace function private.query_payment_receipt(p_organization_id uuid, p_payment_id uuid)
returns jsonb language plpgsql stable security definer
set search_path to 'pg_catalog', 'app', 'private'
as $$
declare v jsonb; g record;
begin
  if not (private.has_module_access(p_organization_id, 'taquilla', false)
       or private.has_module_access(p_organization_id, 'accounting', false)
       or private.has_module_access(p_organization_id, 'cobranza', false)) then
    raise exception 'Not authorized';
  end if;
  v := private.datos_recibo(p_payment_id);
  if v is null or (v->>'organizationId')::uuid <> p_organization_id then raise exception 'Recibo no disponible'; end if;
  select trim(concat_ws(' ', gu.first_name, gu.last_name)) as nombre, gu.phone into g
    from app.player_guardians pg join app.guardians gu on gu.id = pg.guardian_id
   where pg.player_id = (v->'playerIds'->>0)::uuid and nullif(btrim(coalesce(gu.phone, '')), '') is not null
   order by pg.receives_billing desc nulls last, pg.is_primary desc nulls last, pg.created_at
   limit 1;
  return (v - 'organizationId' - 'playerIds') || jsonb_build_object('tutor', g.nombre, 'telefono', g.phone);
end $$;
revoke all on function private.query_payment_receipt(uuid, uuid) from public, anon, authenticated;

create or replace function public.v2_portal_receipt(payment_id uuid)
returns jsonb language sql stable security definer set search_path to 'pg_catalog', 'private'
as $$ select private.portal_receipt(payment_id) $$;
create or replace function public.v2_payment_receipt(organization_id uuid, payment_id uuid)
returns jsonb language sql stable security definer set search_path to 'pg_catalog', 'private'
as $$ select private.query_payment_receipt(organization_id, payment_id) $$;
revoke all on function public.v2_portal_receipt(uuid), public.v2_payment_receipt(uuid, uuid) from public, anon;
grant execute on function public.v2_portal_receipt(uuid), public.v2_payment_receipt(uuid, uuid) to authenticated;
