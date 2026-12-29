-- h198 · Métricas: al tocar una gráfica, quiénes son (29/12/2026).
--
-- Presidencia: "que le piques y puedas ver cuáles fueron los 3 usuarios que
-- entraron... eso es lo que hace dinámica e interactiva una página".
-- Dos consultas de sólo lectura:
--   v2_staff_dias: qué personas del staff entraron cada día. Sólo Presidencia,
--     igual que v2_staff_entradas (h177).
--   v2_metricas_quienes: nombres detrás de prospectos e inscritos. Sólo a quien
--     ya puede ver Fichajes o Jugadores; a los demás les llega null y siguen
--     viendo totales. Nombre, fecha, canal o categoría y estado: sin teléfono.
create or replace function public.v2_staff_dias(organization_id uuid, days integer default 28)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare v_org uuid := v2_staff_dias.organization_id; v_d int := greatest(1, least(coalesce(days, 28), 365));
begin
  if not private.is_presidency(v_org) then raise exception 'Not authorized'; end if;
  return jsonb_build_object('desde', (select min(x.day) from app.staff_visits x where x.organization_id = v_org),
    'filas', coalesce((select jsonb_agg(jsonb_build_object('dia', x.day, 'nombre', coalesce(nullif(btrim(p.display_name), ''), 'Sin nombre'), 'rol', m.role, 'entradas', x.visits, 'ultima', x.last_at) order by x.day desc, x.last_at desc)
      from app.staff_visits x
      left join public.profiles p on p.user_id = x.user_id
      left join public.organization_memberships m on m.user_id = x.user_id and m.organization_id = x.organization_id
      where x.organization_id = v_org and x.day > private.hoy_mx() - v_d), '[]'::jsonb));
end $$;

create or replace function public.v2_metricas_quienes(organization_id uuid, desde date)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare v_org uuid := v2_metricas_quienes.organization_id; v_f boolean; v_j boolean;
begin
  if not private.bi_puede_ver(v_org) then raise exception 'Not authorized'; end if;
  if desde is null or desde < private.hoy_mx() - 400 then raise exception 'Invalid range'; end if;
  v_f := private.is_presidency(v_org) or private.has_module_access(v_org, 'prospectos', false);
  v_j := private.is_presidency(v_org) or private.has_module_access(v_org, 'jugadores', false);
  return jsonb_build_object(
    -- Mismas reglas que v2_bi_serie y v2_registro_a_cancha, para que la lista cuadre con el número.
    'prospectos', case when v_f then coalesce((select jsonb_agg(jsonb_build_object('nombre', q.nombre, 'dia', q.dia, 'canal', q.canal, 'estado', q.status, 'formulario', q.formulario, 'vino', q.vino or q.inscrito, 'inscrito', q.inscrito) order by q.created_at desc)
      from (select btrim(concat_ws(' ', p.first_name, p.last_name)) nombre, (p.created_at at time zone 'America/Mexico_City')::date dia, p.created_at, p.status,
              coalesce(nullif(btrim(p.source_channel), ''), 'Sin dato') canal,
              p.source = 'public_form' and (p.archived_at is null or p.converted_player_id is not null) formulario,
              (p.converted_player_id is not null or p.status = 'converted') inscrito,
              (p.status = 'trial_completed' or p.metadata#>>'{visoria,llegoAt}' is not null
                or exists (select 1 from app.attendance_records a where a.player_id = p.converted_player_id and a.status in ('present','late'))) vino
            from app.prospects p where p.organization_id = v_org and (p.created_at at time zone 'America/Mexico_City')::date >= desde) q), '[]'::jsonb) end,
    'inscritos', case when v_j then coalesce((select jsonb_agg(jsonb_build_object('nombre', q.nombre, 'dia', q.dia, 'categoria', q.category) order by q.dia desc, q.nombre)
      from (select btrim(concat_ws(' ', p.first_name, p.last_name)) nombre, p.category, coalesce(p.registered_at, p.joined_at, (p.created_at at time zone 'America/Mexico_City')::date) dia
            from app.players p where p.organization_id = v_org and p.archived_at is null) q where q.dia >= desde), '[]'::jsonb) end);
end $$;

revoke all on function public.v2_staff_dias(uuid, integer), public.v2_metricas_quienes(uuid, date) from public, anon, authenticated;
grant execute on function public.v2_staff_dias(uuid, integer), public.v2_metricas_quienes(uuid, date) to authenticated;
