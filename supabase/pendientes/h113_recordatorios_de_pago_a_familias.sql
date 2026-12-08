-- h113 · Recordatorios de pago al celular de las familias — BORRADOR, NO APLICADA
--
-- Presidencia (08/12/2026): "los avisos al celular con la liga del pendiente,
-- eso sí estaría bien". Hasta hoy a las familias sólo les llegaban los avisos
-- que publica el club, y abrían /familias/ a secas.
--
-- Qué hace: una vez al día (10:07, hora de León) revisa los cargos con saldo
-- de cada Tanner activo y, si su tutor activó los avisos en el portal, le
-- manda UN push por cargo y por momento:
--   · 'antes'  el cargo vence en 2 días   "El 10 vence la mensualidad de Ana"
--   · 'hoy'    vence hoy                  "Hoy es el último día para pagar…"
--   · 'tarde7' lleva 7 días vencido       "La mensualidad de Ana sigue pendiente"
-- Al tocarlo abre /familias/?ir=pagar&tanner=<id>: el portal cae directo en la
-- tarjeta de pago de Inicio (Pagar con tarjeta / Copiar CLABE / comprobante).
--
-- Reglas:
--   · Nunca dos veces lo mismo: private.familia_recordatorios guarda
--     (tutor, cargo, momento). Repetir la corrida no duplica.
--   · Sólo cargos de la familia (no los que paga un patrocinador) y no
--     anulados. Si ya pagó, no hay saldo y no sale nada.
--   · Un tutor con varios hijos recibe un aviso por cargo, con el nombre.
--   · El push es best-effort, igual que private.notify_push: si falla, la
--     corrida sigue con los demás.
--
-- Para aplicarla: revisar, aplicar como migración nueva (renombrar con su
-- fecha en supabase/migrations/ y actualizar el MANIFIESTO) y comprobar con
--   select private.recordatorios_de_pago_familias(current_date);
-- que regresa cuántos avisos mandó.

create table if not exists private.familia_recordatorios (
  user_id uuid not null,
  charge_id uuid not null,
  momento text not null check (momento in ('antes', 'hoy', 'tarde7')),
  sent_at timestamptz not null default now(),
  primary key (user_id, charge_id, momento)
);
revoke all on private.familia_recordatorios from public, anon, authenticated;

-- Push a un tutor: las familias no son miembros del club, así que no sirve la
-- audiencia 'user' de notify_push (esa exige membresía). Mismo envío que
-- notify_push, sobre las suscripciones de ese usuario en ese club.
create or replace function private.push_a_tutor(p_organization_id uuid, p_user_id uuid, p_title text, p_body text, p_url text)
returns boolean language plpgsql security definer set search_path to 'pg_catalog', 'app', 'private', 'net'
as $$
declare v_subs jsonb; v_pub text; v_priv text; v_token text;
begin
  select coalesce(jsonb_agg(jsonb_build_object('endpoint', ps.endpoint, 'keys', jsonb_build_object('p256dh', ps.p256dh, 'auth', ps.auth))), '[]'::jsonb)
    into v_subs from app.push_subscriptions ps
   where ps.organization_id = p_organization_id and ps.user_id = p_user_id;
  if coalesce(jsonb_array_length(v_subs), 0) = 0 then return false; end if;
  v_pub := private.get_app_secret('vapid_public_key');
  v_priv := private.get_app_secret('vapid_private_key');
  v_token := private.get_app_secret('push_internal_token');
  if v_pub is null or v_priv is null or v_token is null then return false; end if;
  perform net.http_post(
    url := 'https://pacnegivzgxpanphrnwp.supabase.co/functions/v1/send-push',
    body := jsonb_build_object('vapidPublicKey', v_pub, 'vapidPrivateKey', v_priv, 'subscriptions', v_subs,
                               'title', p_title, 'body', coalesce(p_body, ''), 'url', coalesce(p_url, '/familias/')),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-internal-token', v_token),
    timeout_milliseconds := 8000);
  return true;
exception when others then
  return false;
end $$;
revoke all on function private.push_a_tutor(uuid, uuid, text, text, text) from public, anon, authenticated;

create or replace function private.recordatorios_de_pago_familias(p_hoy date default (now() at time zone 'America/Mexico_City')::date)
returns jsonb language plpgsql security definer set search_path to ''
as $$
declare r record; v_enviados int := 0; v_titulo text; v_cuerpo text; v_concepto text; v_fecha text;
begin
  for r in
    select g.user_id, g.organization_id, p.id as player_id,
           split_part(btrim(coalesce(p.first_name, '')), ' ', 1) as nombre,
           cb.id as charge_id, cb.charge_type, cb.concept, cb.balance_due, cb.due_date,
           case when cb.due_date = p_hoy + 2 then 'antes'
                when cb.due_date = p_hoy then 'hoy'
                when cb.due_date = p_hoy - 7 then 'tarde7' end as momento
      from app.charge_balances cb
      join app.players p on p.id = cb.player_id and p.organization_id = cb.organization_id
      join app.player_guardians pg on pg.player_id = p.id
      join app.guardians g on g.id = pg.guardian_id and g.organization_id = cb.organization_id
     where cb.balance_due > 0.004
       and cb.computed_status in ('pending', 'partial')
       and coalesce(cb.payer_type, 'guardian') <> 'sponsor'
       and cb.due_date in (p_hoy + 2, p_hoy, p_hoy - 7)
       and p.status = 'active' and p.archived_at is null
       and g.user_id is not null and coalesce(g.status, 'active') <> 'inactive'
       and exists (select 1 from app.push_subscriptions ps where ps.user_id = g.user_id and ps.organization_id = g.organization_id)
  loop
    insert into private.familia_recordatorios(user_id, charge_id, momento)
    values (r.user_id, r.charge_id, r.momento) on conflict do nothing;
    if not found then continue; end if;

    v_concepto := case r.charge_type
      when 'monthly_fee' then 'la mensualidad'
      when 'late_fee' then 'el recargo'
      when 'registration' then 'la inscripción'
      when 'uniform' then 'el uniforme'
      when 'academy_fee' then 'la academia'
      else coalesce(nullif(btrim(r.concept), ''), 'el pago') end;
    v_fecha := extract(day from r.due_date)::int::text;
    v_titulo := case r.momento
      when 'antes' then format('El %s vence %s de %s', v_fecha, v_concepto, coalesce(nullif(r.nombre, ''), 'tu Tanner'))
      when 'hoy' then format('Hoy es el último día: %s de %s', v_concepto, coalesce(nullif(r.nombre, ''), 'tu Tanner'))
      else format('%s de %s sigue pendiente', initcap(v_concepto), coalesce(nullif(r.nombre, ''), 'tu Tanner')) end;
    v_cuerpo := format('Son %s. Págalo en un toque desde el portal.', to_char(r.balance_due, 'FM$999,999,990.00'));

    if private.push_a_tutor(r.organization_id, r.user_id, v_titulo, v_cuerpo,
                            '/familias/?ir=pagar&tanner=' || r.player_id::text) then
      v_enviados := v_enviados + 1;
    end if;
  end loop;
  return jsonb_build_object('ok', true, 'fecha', p_hoy, 'enviados', v_enviados);
end $$;
revoke all on function private.recordatorios_de_pago_familias(date) from public, anon, authenticated;

-- 10:07 en León (16:07 UTC): después de que la familia despierta y antes de
-- la hora de comida. Minuto 7 para no caer con los demás trabajos del :00.
select cron.schedule('tanneros-recordatorios-de-pago', '7 16 * * *', 'select private.recordatorios_de_pago_familias();');
