-- h220 · Inscripción según el mes (31/12/2026, Presidencia): la inscripción de
-- ingreso nuevo de octubre a diciembre ($500) es sólo de ese año; en enero se
-- reinscribe con $800. En Inscripciones del año sólo cuenta como pagado al
-- entrar quien pagó al menos la reinscripción.
create or replace function public.v2_inscripciones(p_organization_id uuid, p_anio integer default null)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare v_anio int := coalesce(p_anio, extract(year from (now() at time zone 'America/Mexico_City'))::int + case when extract(month from (now() at time zone 'America/Mexico_City')) >= 10 then 1 else 0 end);
  v_desde date; v_hasta date; v_ent date; v_rows jsonb;
begin
  if not (private.is_presidency(p_organization_id) or private.has_module_access(p_organization_id, 'accounting', false)) then raise exception 'No tienes permiso'; end if;
  v_desde := make_date(v_anio, 1, 1); v_hasta := make_date(v_anio, 12, 31); v_ent := make_date(v_anio - 1, 10, 1);
  with act as (
    select pl.id, trim(concat_ws(' ', pl.first_name, pl.last_name)) nombre, coalesce(nullif(pl.category, ''), 'Sin categoría') categoria
      from app.players pl where pl.organization_id = p_organization_id and pl.status = 'active'
  ), cargo as (
    select cb.player_id, sum(cb.net_amount) neto, sum(cb.allocated_amount) pagado, sum(cb.balance_due) debe
      from app.charge_balances cb where cb.organization_id = p_organization_id and cb.charge_type = 'registration'
       and cb.billing_period between v_desde and v_hasta and cb.computed_status <> 'void'
     group by 1
  ), alentrar as (
    select p.player_id, sum(p.amount) monto from app.payments p
     where p.organization_id = p_organization_id and p.status = 'posted' and p.player_id is not null
       and p.category ilike 'inscrip%' and p.payment_date >= v_ent and p.payment_date < v_desde
     group by 1
    -- Sólo cubre el año siguiente quien pagó al entrar al menos la reinscripción
    -- ($800). La de octubre-diciembre ($500) es sólo de ese año (h220).
    having sum(p.amount) >= 800
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', a.id, 'nombre', a.nombre, 'categoria', a.categoria,
      -- Lo pagado al entrar cuenta para el año.
      'cargo', coalesce(c.neto, 0) + coalesce(e.monto, 0), 'pagado', coalesce(c.pagado, 0) + coalesce(e.monto, 0),
      'debe', coalesce(c.debe, 0),
      'estado', case when c.player_id is not null then case when c.debe <= 0 then 'pagado' when coalesce(c.pagado, 0) + coalesce(e.monto, 0) > 0 then 'parcial' else 'falta' end
                     when e.monto > 0 then 'pagado' else 'sin_cargo' end,
      'via', case when c.player_id is null and e.monto > 0 then 'al_entrar' when c.player_id is not null then 'cargo' else null end)
    order by a.nombre), '[]'::jsonb) into v_rows
  from act a left join cargo c on c.player_id = a.id left join alentrar e on e.player_id = a.id;
  return jsonb_build_object('anio', v_anio, 'tanners', v_rows);
end $$;
revoke all on function public.v2_inscripciones(uuid, integer) from public, anon;
grant execute on function public.v2_inscripciones(uuid, integer) to authenticated;
