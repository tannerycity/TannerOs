-- h117 (09/12/2026): el correo "Pago recibido" de Tannery City.
--
-- Mich: "se les tiene que mandar un correo con el pago ... un correo bien
-- verga de Tannery City". Hasta hoy sólo llegaba el comprobante genérico de
-- Mercado Pago. Ahora, cuando el pago queda APLICADO (no antes), la función
-- del servidor manda el recibo del club: escudo, folio, qué se pagó, total.
--
-- Una sola vez por intento: receipt_emailed_at se aparta ANTES de mandar
-- (v2_online_payment_receipt_claim). Si el envío falla se suelta
-- (v2_online_payment_receipt_result) y el siguiente aviso lo reintenta.
-- Avisos repetidos de Mercado Pago no mandan correos repetidos.
--
-- A quién: el correo con el que se pagó en Mercado Pago; si no viene, el del
-- tutor que recibe la cobranza (o el principal). Sólo service_role.
--
-- De paso: la liga y el recibo dicen el nombre de pila completo ("Ana Sofía",
-- no "Ana"). Los apellidos siguen sin salir.

-- Nombre de pila completo en el recibo y en la liga.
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
    select btrim(coalesce(first_name, '')) into v_nombre from app.players where id = r.player_id;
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

create or replace function public.v2_public_payment_link(token text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare l app.payment_links%rowtype; v_cargos jsonb; v_total numeric; v_nombre text;
begin
  perform private.enforce_public_rate_limit('payment_link', 60, interval '1 hour');
  l := private.liga_de_pago(token);
  if l.id is null then return jsonb_build_object('ok', false, 'motivo', 'vencida'); end if;
  update app.payment_links set last_opened_at = now(), opens = opens + 1 where id = l.id;
  if not private.cobra_en_linea(l.organization_id) then
    return jsonb_build_object('ok', false, 'motivo', 'apagado', 'club', private.pago_en_linea_club(l.organization_id));
  end if;
  select btrim(coalesce(first_name, '')) into v_nombre from app.players where id = l.player_id;
  v_cargos := private.pago_en_linea_cargos(l.player_id, l.organization_id);
  select round(coalesce(sum((c->>'amount')::numeric), 0) - private.pago_en_linea_credito(l.player_id, l.organization_id), 2)
    into v_total from jsonb_array_elements(v_cargos) c;
  return jsonb_build_object('ok', true, 'club', private.pago_en_linea_club(l.organization_id), 'tanner', nullif(v_nombre, ''),
    'total', greatest(v_total, 0),
    'cargos', (select coalesce(jsonb_agg(jsonb_build_object('chargeId', c->>'chargeId', 'label', c->>'label', 'amount', (c->>'amount')::numeric)), '[]'::jsonb)
                 from jsonb_array_elements(v_cargos) c));
end $$;
revoke all on function public.v2_public_payment_link(text) from public;
grant execute on function public.v2_public_payment_link(text) to anon, authenticated;

alter table app.online_payments add column if not exists receipt_emailed_at timestamptz;
alter table app.online_payments add column if not exists receipt_email text;
-- Los pagos de antes de hoy no reciben correo tarde (si llega un aviso repetido).
update app.online_payments set receipt_emailed_at = updated_at where status = 'aprobado' and receipt_emailed_at is null;

create or replace function public.v2_online_payment_receipt_claim(attempt_id uuid, payer_email text default null)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare r app.online_payments%rowtype; v jsonb; v_correo text; v_tutor text; v_gmail text;
begin
  update app.online_payments set receipt_emailed_at = now()
   where id = $1 and status = 'aprobado' and payment_id is not null and receipt_emailed_at is null
  returning * into r;
  if not found then return null; end if;
  v := private.pago_en_linea_vistazo(r.id, false);
  select gu.first_name, nullif(btrim(coalesce(gu.email, '')), '') into v_tutor, v_gmail
    from app.player_guardians pg join app.guardians gu on gu.id = pg.guardian_id
   where pg.player_id = r.player_id order by pg.receives_billing desc nulls last, pg.is_primary desc nulls last limit 1;
  v_correo := lower(btrim(coalesce($2, '')));
  if v_correo !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then v_correo := lower(v_gmail); end if;
  if v_correo is null or v_correo !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    update app.online_payments set receipt_emailed_at = null where id = r.id;
    return jsonb_build_object('sinCorreo', true);
  end if;
  return jsonb_build_object('para', v_correo, 'tutor', nullif(split_part(btrim(coalesce(v_tutor, '')), ' ', 1), ''),
    'recibo', v->'recibo');
end $$;
revoke all on function public.v2_online_payment_receipt_claim(uuid, text) from public, anon, authenticated;
grant execute on function public.v2_online_payment_receipt_claim(uuid, text) to service_role;

create or replace function public.v2_online_payment_receipt_result(attempt_id uuid, sent_to text default null)
returns void language sql security definer set search_path to '' as $$
  update app.online_payments
     set receipt_emailed_at = case when $2 is null then null else receipt_emailed_at end,
         receipt_email = coalesce($2, receipt_email)
   where id = $1
$$;
revoke all on function public.v2_online_payment_receipt_result(uuid, text) from public, anon, authenticated;
grant execute on function public.v2_online_payment_receipt_result(uuid, text) to service_role;
