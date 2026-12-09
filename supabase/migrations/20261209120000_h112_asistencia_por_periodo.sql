-- h112 · Radiografía: la asistencia sigue el periodo elegido (09/12/2026)
--
-- Presidencia: "la asistencia no se cambia ni por trimestre ni nada". Al elegir
-- Semana, Mes, Trimestre o Año sólo cambiaban las columnas: el círculo era
-- siempre de los últimos 30 días y las barras por categoría también. Se agrega
-- la asistencia por categoría por semana (8) y por mes (24); lo demás es igual
-- a h108. Sólo lectura, sólo conteos.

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
               group by 1) t), '[]'::jsonb),
      -- h112: por categoría y por semana (8) y por mes (24), para que el círculo
      -- y las barras de categoría sigan la semana, el mes, el trimestre o el año
      -- que se eligió, igual que las columnas.
      'asistenciaCategoriaSemanas', coalesce((select jsonb_agg(jsonb_build_object('semana', to_char(sem, 'YYYY-MM-DD'), 'categoria', c,
          'presentes', presentes, 'total', total) order by sem, c)
        from (select date_trunc('week', s.starts_at) sem, coalesce(p.category, 'Sin categoría') c,
                     count(*) filter (where ar.status in ('present', 'late')) presentes, count(*) total
                from app.attendance_records ar join app.sessions s on s.id = ar.session_id and s.organization_id = ar.organization_id
                join app.players p on p.id = ar.player_id
               where ar.organization_id = p_organization_id and s.starts_at >= date_trunc('week', current_date) - interval '7 weeks' and s.starts_at <= now()
               group by 1, 2) t), '[]'::jsonb),
      'asistenciaCategoriaMeses', coalesce((select jsonb_agg(jsonb_build_object('mes', to_char(mes, 'YYYY-MM'), 'categoria', c,
          'presentes', presentes, 'total', total) order by mes, c)
        from (select date_trunc('month', s.starts_at) mes, coalesce(p.category, 'Sin categoría') c,
                     count(*) filter (where ar.status in ('present', 'late')) presentes, count(*) total
                from app.attendance_records ar join app.sessions s on s.id = ar.session_id and s.organization_id = ar.organization_id
                join app.players p on p.id = ar.player_id
               where ar.organization_id = p_organization_id and s.starts_at >= date_trunc('month', current_date) - interval '23 months' and s.starts_at <= now()
               group by 1, 2) t), '[]'::jsonb));
  end if;
  return v_out;
end $function$;
