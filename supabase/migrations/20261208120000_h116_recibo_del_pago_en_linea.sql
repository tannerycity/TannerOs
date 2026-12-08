-- h116 (08/12/2026): el recibo en la pantalla de "¡Pago recibido!".
--
-- Tras la primera prueba de la liga de pago, Mich: "que se vea más estilo
-- Tannery City ... y que salga un botón de enviar al club por WhatsApp". La
-- pantalla necesita QUÉ se pagó. pago_en_linea_vistazo (h115) ya responde sólo
-- a quien prueba que es suyo (sesión de la familia, folio o token de la liga);
-- cuando el pago está aplicado, ahora también regresa el recibo: folio (el del
-- recibo de Caja, h111), fecha, nombre de pila del Tanner, conceptos, total,
-- operación de Mercado Pago, y el nombre y WhatsApp del club (el mismo que ya
-- es público en v2_public_payment_info).

create or replace function private.pago_en_linea_vistazo(p_id uuid, p_marca boolean)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare r app.online_payments%rowtype; v_consulta boolean; v_recibo jsonb; v_datos jsonb; v_nombre text; v_folio text; v_conceptos jsonb; v_wa text;
begin
  select * into r from app.online_payments where id = p_id;
  if not found then return null; end if;
  v_consulta := p_marca and r.status in ('creado', 'pendiente') and r.preference_id like 'ORD%'
                and (r.checked_at is null or r.checked_at < now() - interval '15 seconds');
  if v_consulta then update app.online_payments set checked_at = now() where id = p_id; end if;

  if r.status = 'aprobado' and r.payment_id is not null then
    v_datos := private.datos_recibo(r.payment_id);
    select split_part(btrim(coalesce(first_name, '')), ' ', 1) into v_nombre from app.players where id = r.player_id;
    if r.order_id is not null then select folio into v_folio from app.orders where id = r.order_id; end if;
    v_conceptos := case when r.lines is not null and jsonb_array_length(r.lines) > 0 then
        (select jsonb_agg(jsonb_build_object('label', x.l->>'label', 'amount', (x.l->>'amount')::numeric) order by x.i)
           from jsonb_array_elements(r.lines) with ordinality x(l, i))
      else jsonb_build_array(jsonb_build_object('label', coalesce('Pedido ' || v_folio, 'Pago en línea'), 'amount', r.amount)) end;
    select nullif(regexp_replace(coalesce(settings->>'whatsappNumber', ''), '\D', '', 'g'), '') into v_wa
      from public.organizations where id = r.organization_id;
    v_recibo := jsonb_build_object('folio', v_datos->>'folio', 'fecha', coalesce(v_datos->>'fecha', to_char((r.updated_at at time zone 'America/Mexico_City')::date, 'YYYY-MM-DD')),
      'tanner', nullif(v_nombre, ''), 'pedido', v_folio, 'conceptos', v_conceptos, 'total', r.amount,
      'operacion', r.provider_payment_id, 'club', private.pago_en_linea_club(r.organization_id), 'whatsapp', v_wa);
  end if;

  return jsonb_build_object('estado', case when r.status = 'aprobado' and r.payment_id is null then 'revision' else r.status end,
    'amount', r.amount, 'kind', r.kind, 'consultar', v_consulta, 'orden', case when v_consulta then r.preference_id end,
    'recibo', v_recibo);
end $$;
revoke all on function private.pago_en_linea_vistazo(uuid, boolean) from public, anon, authenticated;
