-- h108 · Radiografía: las altas con la fecha real de ingreso (30/11/2026)
--
-- Presidencia: "siguen estando mal las bajas y altas". La alta se fechaba con
-- registered_at (cuando el jugador se capturó en el sistema) antes que con
-- joined_at (cuando de verdad entró al club). 36 activos tienen su fecha de
-- ingreso desde feb-2025 y todos salían como altas de julio de 2026, el mes
-- en que se capturaron. Ahora manda joined_at; si no la tiene, la de captura.
-- Mismo cálculo de h107 en lo demás. Sólo lectura, sólo conteos.

create or replace function private.query_club_radiografia(p_organization_id uuid)
returns jsonb language plpgsql stable security definer set search_path to 'pg_catalog', 'app', 'private' as $function$
declare v_asist boolean; v_out jsonb;
begin
  if not private.has_module_access(p_organization_id, 'players', false) then raise exception 'Not authorized'; end if;
  v_asist := private.has_module_access(p_organization_id, 'attendance', false);
  v_out := jsonb_build_object(
    -- Altas y bajas de los últimos 36 meses (mes en curso incluido).
    'altasBajas', coalesce((select jsonb_agg(jsonb_build_object('mes', to_char(m, 'YYYY-MM'),
        'altas', (select count(*) from app.players p where p.organization_id = p_organization_id
                   and date_trunc('month', coalesce(p.joined_at, p.registered_at, p.created_at::date)) = m
                   and (p.status <> 'inactive' or exists (select 1 from app.attendance_records ar where ar.player_id = p.id))),
        'sinEmpezar', (select count(*) from app.players p where p.organization_id = p_organization_id
                   and date_trunc('month', coalesce(p.joined_at, p.registered_at, p.created_at::date)) = m
                   and p.status = 'inactive' and not exists (select 1 from app.attendance_records ar where ar.player_id = p.id)),
        'bajas', (select count(*) from app.players p where p.organization_id = p_organization_id
                   and p.withdrawn_at is not null and date_trunc('month', p.withdrawn_at) = m)) order by m)
      from generate_series(date_trunc('month', current_date) - interval '35 months', date_trunc('month', current_date), interval '1 month') m), '[]'::jsonb),
    'staff', (select count(*) from app.staff_members s where s.organization_id = p_organization_id and s.active),
    'fichajes', jsonb_build_object(
      'enProceso', (select count(*) from app.prospects r where r.organization_id = p_organization_id and r.archived_at is null
                     and coalesce(r.status, '') not in ('converted', 'not_continuing', 'archived', 'lost')),
      'nuevos30d', (select count(*) from app.prospects r where r.organization_id = p_organization_id and r.created_at >= now() - interval '30 days'),
      'convertidos30d', (select count(*) from app.prospects r where r.organization_id = p_organization_id and r.status = 'converted'
                          and r.updated_at >= now() - interval '30 days'))
  );
  if v_asist then
    v_out := v_out || jsonb_build_object(
      -- Las últimas 8 semanas (lunes a domingo): cuántos llegaron de los que se pasó lista.
      'asistenciaSemanas', coalesce((select jsonb_agg(jsonb_build_object('semana', to_char(w, 'YYYY-MM-DD'),
          'presentes', coalesce(x.presentes, 0), 'total', coalesce(x.total, 0)) order by w)
        from generate_series(date_trunc('week', current_date) - interval '7 weeks', date_trunc('week', current_date), interval '1 week') w
        left join (select date_trunc('week', s.starts_at) sem, count(*) filter (where ar.status in ('present', 'late')) presentes, count(*) total
                     from app.attendance_records ar join app.sessions s on s.id = ar.session_id and s.organization_id = ar.organization_id
                    where ar.organization_id = p_organization_id and s.starts_at >= date_trunc('week', current_date) - interval '7 weeks' and s.starts_at <= now()
                    group by 1) x on x.sem = w), '[]'::jsonb),
      -- h107: los últimos 24 meses, por mes, para agrupar por mes, trimestre o año.
      'asistenciaMeses', coalesce((select jsonb_agg(jsonb_build_object('mes', to_char(m, 'YYYY-MM'),
          'presentes', coalesce(x.presentes, 0), 'total', coalesce(x.total, 0)) order by m)
        from generate_series(date_trunc('month', current_date) - interval '23 months', date_trunc('month', current_date), interval '1 month') m
        left join (select date_trunc('month', s.starts_at) mes, count(*) filter (where ar.status in ('present', 'late')) presentes, count(*) total
                     from app.attendance_records ar join app.sessions s on s.id = ar.session_id and s.organization_id = ar.organization_id
                    where ar.organization_id = p_organization_id and s.starts_at >= date_trunc('month', current_date) - interval '23 months' and s.starts_at <= now()
                    group by 1) x on x.mes = m), '[]'::jsonb),
      -- Últimos 30 días por categoría del jugador.
      'asistenciaCategoria', coalesce((select jsonb_agg(jsonb_build_object('categoria', c, 'presentes', presentes, 'total', total) order by c)
        from (select coalesce(p.category, 'Sin categoría') c, count(*) filter (where ar.status in ('present', 'late')) presentes, count(*) total
                from app.attendance_records ar join app.sessions s on s.id = ar.session_id and s.organization_id = ar.organization_id
                join app.players p on p.id = ar.player_id
               where ar.organization_id = p_organization_id and s.starts_at >= now() - interval '30 days' and s.starts_at <= now()
               group by 1) t), '[]'::jsonb));
  end if;
  return v_out;
end $function$;
