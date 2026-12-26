-- h123 (14/12/2026): el recordatorio de pago ya no dice el monto.
--
-- Mi Carrera Tanner, P0-a: la notificación se ve en la pantalla bloqueada,
-- donde la puede leer cualquiera. Cuánto debe una familia es suyo: el monto se
-- ve al abrir el portal. Todo lo demás del recordatorio queda igual.

create or replace function private.recordatorios_de_pago_familias(p_hoy date DEFAULT ((now() AT TIME ZONE 'America/Mexico_City'::text))::date)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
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
      else format('%s de %s sigue pendiente', upper(left(v_concepto, 1)) || substr(v_concepto, 2), coalesce(nullif(r.nombre, ''), 'tu Tanner')) end;
    v_cuerpo := 'Ábrelo en el portal y págalo en un toque.';

    if private.push_a_tutor(r.organization_id, r.user_id, v_titulo, v_cuerpo,
                            '/familias/?ir=pagar&tanner=' || r.player_id::text) then
      v_enviados := v_enviados + 1;
    end if;
  end loop;
  return jsonb_build_object('ok', true, 'fecha', p_hoy, 'enviados', v_enviados);
end $function$;
;
