-- h105 · Inicio: radiografía del club (29/11/2026).
-- Presidencia: "una radiografía de tu club... imagínate que viene un club de
-- fútbol y dice: a ver, yo necesito ver tu acá... cosas generales, no de
-- dinero". Una función de solo lectura con lo que la lista de jugadores no
-- trae: asistencia por semana y por categoría, altas y bajas por mes, staff
-- y fichajes. Sólo conteos: ningún nombre ni dato de personas.
-- Permiso: quien ve Jugadores; la asistencia, además, quien ve Asistencia.

create or replace function private.query_club_radiografia(p_organization_id uuid)
returns jsonb language plpgsql stable security definer set search_path to 'pg_catalog', 'app', 'private' as $function$
declare v_asist boolean; v_out jsonb;
begin
  if not private.has_module_access(p_organization_id, 'players', false) then raise exception 'Not authorized'; end if;
  v_asist := private.has_module_access(p_organization_id, 'attendance', false);
  v_out := jsonb_build_object(
    -- Altas y bajas de los últimos 12 meses (mes en curso incluido).
    'altasBajas', coalesce((select jsonb_agg(jsonb_build_object('mes', to_char(m, 'YYYY-MM'),
        'altas', (select count(*) from app.players p where p.organization_id = p_organization_id
                   and date_trunc('month', coalesce(p.registered_at, p.joined_at, p.created_at::date)) = m),
        'bajas', (select count(*) from app.players p where p.organization_id = p_organization_id
                   and p.withdrawn_at is not null and date_trunc('month', p.withdrawn_at) = m)) order by m)
      from generate_series(date_trunc('month', current_date) - interval '11 months', date_trunc('month', current_date), interval '1 month') m), '[]'::jsonb),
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

create or replace function public.v2_club_radiografia(organization_id uuid) returns jsonb
language sql stable security definer set search_path to 'pg_catalog', 'private' as $function$
  select private.query_club_radiografia(organization_id) $function$;
revoke all on function private.query_club_radiografia(uuid) from public, anon, authenticated;
revoke all on function public.v2_club_radiografia(uuid) from public, anon;
grant execute on function public.v2_club_radiografia(uuid) to authenticated;
