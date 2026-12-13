-- h121 (13/12/2026): el correo "Pago recibido" sí llega.
--
-- Primer pago real (11/12/2026, $10 de Ana Sofia): el pago se registró, pero el
-- correo del club no salió. Causa: al consultar la order, Mercado Pago no
-- regresa el correo de quien pagó, y el tutor no tenía correo en su ficha;
-- v2_online_payment_receipt_claim respondía {sinCorreo:true} y no se mandaba.
--
-- Ahora se guarda el correo con el que se abrió el pago (el que el papá escribe
-- en la liga, o el de su ficha) en el momento de crear la order, y el recibo
-- lo usa: 1) el que diga Mercado Pago, 2) el guardado, 3) el del tutor.

alter table app.online_payments add column if not exists payer_email text;

create or replace function public.v2_online_payment_payer_email(attempt_id uuid, email text)
returns void language sql security definer set search_path to '' as $$
  update app.online_payments set payer_email = lower(btrim($2))
   where id = $1 and btrim($2) ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(btrim($2)) <= 128
$$;
revoke all on function public.v2_online_payment_payer_email(uuid, text) from public, anon, authenticated;
grant execute on function public.v2_online_payment_payer_email(uuid, text) to service_role;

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
  if v_correo !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then v_correo := lower(btrim(coalesce(r.payer_email, ''))); end if;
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
