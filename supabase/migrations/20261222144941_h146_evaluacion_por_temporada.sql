-- h146 · Evaluación inicial y final por temporada (22/12/2026)
--
-- Presidencia: "sí, la 3, sí": las evaluaciones pasan de cada 3 meses a 2
-- por temporada (4 al año). Misión Fútbol Curtido §8.
--
--   · Inicial: semanas 4–5 de la temporada (Clausura 2027: 25 ene – 7 feb).
--     Cuenta lo evaluado desde el arranque. Si no se hizo a tiempo, sigue
--     pendiente (atrasada) hasta que empieza la final.
--   · Final: las 2 semanas del cierre (Copa / Festival Baby).
--   · Fuera de la ventana NO hay pendientes (antes el cierre del 31 dic
--     encendía la alerta): ni en Jugadores, ni en Mi semana, ni en Tus profes.
--   · El Centro de Control cuenta Tanners distintos por momento.
--   · Mismos permisos que antes; nada nuevo para anon ni familias.

-- La ventana de evaluación de una fecha: la de su temporada o, si aún no
-- empieza ninguna, la inicial de la siguiente.
create or replace function private.evaluation_window(p_organization_id uuid, p_date date)
returns jsonb
language plpgsql stable security definer set search_path to ''
as $$
declare v_t app.seasons; v_fin date;
begin
  v_t := private.season_at(p_organization_id, p_date);
  if v_t.id is null then
    select * into v_t from app.seasons s where s.organization_id = p_organization_id and s.metadata ? 'tipo'
       and s.status <> 'archived' and s.starts_on > p_date order by s.starts_on limit 1;
  end if;
  if v_t.id is null then return null; end if;
  v_fin := v_t.ends_on - 13;
  if p_date < v_fin then
    return jsonb_build_object('seasonId', v_t.id, 'season', v_t.name, 'momento', 'inicial', 'nombre', 'Evaluación inicial',
      'desde', v_t.starts_on + 21, 'hasta', v_t.starts_on + 34, 'cuentaDesde', v_t.starts_on,
      'abierta', p_date >= v_t.starts_on + 21, 'atrasada', p_date > v_t.starts_on + 34, 'final', v_fin);
  end if;
  return jsonb_build_object('seasonId', v_t.id, 'season', v_t.name, 'momento', 'final', 'nombre', 'Evaluación final',
    'desde', v_fin, 'hasta', v_t.ends_on, 'cuentaDesde', v_fin, 'abierta', true, 'atrasada', false, 'final', v_fin);
end $$;
revoke all on function private.evaluation_window(uuid, date) from public, anon, authenticated;

-- Jugadores → Evaluación: quién falta en la evaluación de la temporada.
-- Se conserva la firma (months se ignora) para no romper la pantalla vieja.
create or replace function private.query_evaluation_coverage(p_organization_id uuid, p_months integer default 4)
returns jsonb
language plpgsql stable security definer set search_path to 'pg_catalog', 'app', 'private'
as $$
declare v_out jsonb; v_hoy date := private.hoy_mx(); v_w jsonb; v_corte date; v_abierta boolean;
begin
  if not private.has_module_access(p_organization_id,'players',false)
     and not private.has_module_access(p_organization_id,'attendance',false) then
    raise exception 'Not authorized';
  end if;
  v_w := private.evaluation_window(p_organization_id, v_hoy);
  -- Sin temporada dada de alta: como antes, 3 meses.
  v_corte := coalesce((v_w->>'cuentaDesde')::date, (v_hoy - interval '3 months')::date);
  v_abierta := coalesce((v_w->>'abierta')::boolean, v_w is null);

  select coalesce(jsonb_agg(x order by x->>'sortKey'),'[]'::jsonb) into v_out
  from (
    select jsonb_build_object(
      'categoryId', c.id, 'categoryName', c.name,
      'sortKey', lpad(coalesce(c.sort_order,9999)::text,5,'0'),
      'responsables', coalesce((select jsonb_agg(pr.display_name order by pr.display_name)
        from app.category_staff_assignments cs join public.profiles pr on pr.user_id = cs.user_id and pr.active
        where cs.organization_id = c.organization_id and cs.category_id = c.id), '[]'::jsonb),
      'players', t.total,
      'upToDate', case when v_abierta then t.al_dia else t.total end,
      'overdue', case when v_abierta then t.total - t.al_dia else 0 end,
      'neverEvaluated', t.nunca, 'lastEvaluation', t.ultima,
      'pending', case when v_abierta then t.pendientes else '[]'::jsonb end) x
    from app.categories c
    cross join lateral (
      select count(*)::int as total,
        count(*) filter (where u.ultima >= v_corte)::int as al_dia,
        count(*) filter (where u.ultima is null)::int as nunca,
        max(u.ultima) as ultima,
        coalesce(jsonb_agg(jsonb_build_object('playerId', u.id, 'name', u.nombre, 'lastEvaluatedOn', u.ultima,
          'daysSince', case when u.ultima is null then null else (v_hoy - u.ultima) end) order by u.ultima nulls first, u.nombre)
          filter (where u.ultima is null or u.ultima < v_corte), '[]'::jsonb) as pendientes
      from (select pl.id, trim(concat_ws(' ', pl.first_name, pl.last_name)) as nombre,
                   (select max(e.evaluated_on) from app.player_evaluations e where e.player_id = pl.id and e.archived_at is null) as ultima
              from app.players pl
              join app.player_enrollments pe on pe.player_id = pl.id and pe.organization_id = pl.organization_id and pe.status='active'
             where pe.category_id = c.id and pl.status = 'active' and pl.archived_at is null) u) t
    where c.organization_id = p_organization_id and c.status = 'active') z;

  return jsonb_build_object('months', 3, 'cutoff', v_corte, 'window', v_w, 'categories', v_out);
end $$;
revoke all on function private.query_evaluation_coverage(uuid, integer) from public, anon, authenticated;

-- Mi semana del profe: sólo cuando la ventana está abierta.
create or replace function private.week_evaluaciones(p_organization_id uuid, p_user_id uuid)
returns jsonb
language plpgsql stable security definer set search_path to ''
as $$
declare v_cats uuid[]; v_total integer; v_al_dia integer; v_items jsonb;
  v_hoy date := private.hoy_mx(); v_w jsonb := private.evaluation_window(p_organization_id, private.hoy_mx()); v_corte date;
begin
  if v_w is not null and not coalesce((v_w->>'abierta')::boolean, false) then return null; end if;
  v_corte := coalesce((v_w->>'cuentaDesde')::date, (v_hoy - interval '3 months')::date);
  select coalesce(array_agg(a.category_id), '{}') into v_cats
    from app.category_staff_assignments a where a.organization_id = p_organization_id and a.user_id = p_user_id;
  if cardinality(v_cats) = 0 then return null; end if;
  with u as (select trim(concat_ws(' ', pl.first_name, pl.last_name)) as nombre,
                    (select max(e.evaluated_on) from app.player_evaluations e where e.player_id = pl.id and e.archived_at is null) as ultima
               from app.players pl
               join app.player_enrollments pe on pe.player_id = pl.id and pe.organization_id = pl.organization_id and pe.status = 'active'
              where pl.organization_id = p_organization_id and pe.category_id = any(v_cats) and pl.status = 'active' and pl.archived_at is null)
  select count(*)::int, count(*) filter (where u.ultima >= v_corte)::int,
         coalesce((select jsonb_agg(jsonb_build_object('text', 'Evalúa a ' || z.nombre, 'href', '/jugadores/?ver=evaluacion'))
                     from (select y.nombre from u y where y.ultima is null or y.ultima < v_corte order by y.ultima nulls first, y.nombre limit 5) z), '[]'::jsonb)
    into v_total, v_al_dia, v_items from u;
  if coalesce(v_total, 0) = 0 then return null; end if;
  return jsonb_build_object('key', 'evaluaciones',
    'title', case when v_w is null then 'Evaluaciones al día (cada 3 meses)' else (v_w->>'nombre') || ' · ' || (v_w->>'season') end,
    'done', v_al_dia, 'total', v_total, 'href', '/jugadores/?ver=evaluacion', 'informativa', true, 'items', v_items);
end $$;
revoke all on function private.week_evaluaciones(uuid, uuid) from public, anon, authenticated;

-- Tus profes: las valoraciones sólo cuentan con la ventana abierta.
create or replace function private.sports_teams(p_organization_id uuid)
returns jsonb
language plpgsql stable security definer set search_path to ''
as $$
declare
  v_hoy date := private.hoy_mx();
  -- h146: las valoraciones cuentan por temporada (inicial / final), no cada 3 meses.
  v_w jsonb := private.evaluation_window(p_organization_id, v_hoy);
  v_corte date := case when coalesce((v_w->>'abierta')::boolean, false) then (v_w->>'cuentaDesde')::date end;
  v_out jsonb;
begin
  with dirs as (select d as uid from private.formation_directors(p_organization_id) d),
  cats as (select c.id, c.name, c.sort_order from app.categories c
            where c.organization_id = p_organization_id and c.status = 'active'),
  asig as (select distinct a.category_id, a.user_id from app.category_staff_assignments a
             join cats on cats.id = a.category_id
             join public.organization_memberships m on m.organization_id = p_organization_id and m.user_id = a.user_id
                  and m.active and m.role <> 'Presidencia'
            where a.organization_id = p_organization_id
              and not exists (select 1 from dirs where dirs.uid = a.user_id)),
  ses as (select s.id, s.category_id, s.starts_at, s.closure, s.closed_by,
                 coalesce(s.planned_date, (s.starts_at at time zone 'America/Mexico_City')::date) as dia,
                 (select r.recorded_by_user_id from app.attendance_records r
                   where r.session_id = s.id and r.recorded_by_user_id is not null
                   group by r.recorded_by_user_id order by count(*) desc, min(r.recorded_at) limit 1) as quien,
                 exists (select 1 from app.attendance_records r where r.session_id = s.id) as con_lista
            from app.sessions s join cats on cats.id = s.category_id
           where s.organization_id = p_organization_id and s.status <> 'cancelled' and s.session_type = 'training'
             and coalesce(s.planned_date, (s.starts_at at time zone 'America/Mexico_City')::date) between v_hoy - 6 and v_hoy
             and coalesce(s.ends_at, s.starts_at + interval '90 minutes') < now()),
  ses2 as (select ses.*, exists (select 1 from app.training_weeks tw
                    where tw.organization_id = p_organization_id and tw.category_id = ses.category_id
                      and tw.week_start = ses.dia - (extract(isodow from ses.dia)::int - 1)
                      and tw.status = 'published' and tw.removed_at is null and tw.primary_challenge is not null) as con_reto
             from ses),
  eq as (select cats.id, cats.name, cats.sort_order,
           (select coalesce(jsonb_agg(jsonb_build_object(
                     'userId', a.user_id,
                     'name', private.sports_user_name(p_organization_id, a.user_id),
                     'phone', coalesce((select nullif(btrim(s.phone), '') from app.staff_members s
                                         where s.organization_id = p_organization_id and s.user_id = a.user_id
                                         order by s.active desc nulls last, s.updated_at desc limit 1),
                                       (select nullif(btrim(p.phone), '') from public.profiles p where p.user_id = a.user_id)),
                     'recordado', (select coalesce(jsonb_object_agg(substr(n.kind, 10), true), '{}'::jsonb) from app.formation_notices n
                                    where n.organization_id = p_organization_id and n.user_id = a.user_id
                                      and n.week_start = v_hoy and n.kind like 'recuerda_%'))
                   order by private.sports_user_name(p_organization_id, a.user_id)), '[]'::jsonb)
              from asig a where a.category_id = cats.id) as staff,
           (select coalesce(jsonb_agg(jsonb_build_object(
                     'date', s2.dia, 'startsAt', s2.starts_at, 'lista', s2.con_lista,
                     'by', case when s2.quien is not null then private.sports_user_name(p_organization_id, s2.quien) end,
                     'reto', s2.con_reto, 'closure', s2.closure,
                     'closureBy', case when s2.closed_by is not null and s2.closure is not null then private.sports_user_name(p_organization_id, s2.closed_by) end)
                   order by s2.dia, s2.starts_at), '[]'::jsonb)
              from ses2 s2 where s2.category_id = cats.id) as sesiones,
           private.sports_team_signals(p_organization_id, cats.id) as senales,
           (select count(*) from ses2 where ses2.category_id = cats.id and not ses2.con_lista)::int as listas,
           (select count(*) from ses2 where ses2.category_id = cats.id and ses2.con_lista and ses2.closure is null and ses2.con_reto)::int as funciono,
           (select count(*) from app.players pl
              join app.player_enrollments pe on pe.player_id = pl.id and pe.organization_id = pl.organization_id
                   and pe.status = 'active' and pe.category_id = cats.id
             where pl.organization_id = p_organization_id and pl.status = 'active' and pl.archived_at is null
               and v_corte is not null and not exists (select 1 from app.player_evaluations e where e.player_id = pl.id
                                 and e.archived_at is null and e.evaluated_on >= v_corte))::int as valoraciones,
           (select count(*) from app.players pl
              join app.player_enrollments pe on pe.player_id = pl.id and pe.organization_id = pl.organization_id
                   and pe.status = 'active' and pe.category_id = cats.id
             where pl.organization_id = p_organization_id and pl.status = 'active' and pl.archived_at is null)::int as tanners
         from cats)
  select coalesce(jsonb_agg(jsonb_build_object(
           'categoryId', eq.id, 'name', eq.name, 'staff', eq.staff, 'sesiones', eq.sesiones,
           'listas', eq.listas, 'funciono', eq.funciono, 'valoraciones', eq.valoraciones, 'tanners', eq.tanners,
           'racha', private.sports_team_streak(p_organization_id, eq.id), 'senales', eq.senales)
         order by (eq.listas + eq.funciono + eq.valoraciones) = 0, eq.sort_order, eq.name), '[]'::jsonb)
    into v_out
    from eq
   where jsonb_array_length(eq.staff) > 0 or jsonb_array_length(eq.sesiones) > 0;
  return v_out;
end $$;
revoke all on function private.sports_teams(uuid) from public, anon, authenticated;

-- Tus profes también recibe la ventana, para decir "Inicial: 25 ene – 7 feb".
create or replace function public.v2_sports_pending(organization_id uuid)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
  if not private.can_see_sports_pending(v2_sports_pending.organization_id) then raise exception 'Not authorized'; end if;
  return private.sports_pending(v2_sports_pending.organization_id)
      || jsonb_build_object('equipos', private.sports_teams(v2_sports_pending.organization_id),
                            'evaluacion', private.evaluation_window(v2_sports_pending.organization_id, private.hoy_mx()));
end $$;
revoke all on function public.v2_sports_pending(uuid) from public, anon;
grant execute on function public.v2_sports_pending(uuid) to authenticated;

-- El tablero de la temporada y el Centro de Control.
create or replace function private.query_season_board(p_organization_id uuid, p_season_id uuid)
returns jsonb
language plpgsql stable security definer set search_path to ''
as $$
declare v_t app.seasons; v_hoy date := private.hoy_mx(); v_lunes date;
begin
  if not (private.is_presidency(p_organization_id) or private.has_module_access(p_organization_id, 'formacion', false)
          or private.has_module_access(p_organization_id, 'formacion_direccion', false)) then
    raise exception 'Not authorized';
  end if;
  if p_season_id is not null then
    select * into v_t from app.seasons s where s.id = p_season_id and s.organization_id = p_organization_id and s.metadata ? 'tipo';
  else
    v_t := private.season_at(p_organization_id, v_hoy);
    if v_t.id is null then
      select * into v_t from app.seasons s where s.organization_id = p_organization_id and s.metadata ? 'tipo' and s.status <> 'archived'
         and s.starts_on > v_hoy order by s.starts_on limit 1;
    end if;
  end if;
  v_lunes := v_hoy - (extract(isodow from v_hoy)::int - 1);
  return jsonb_build_object(
    'canPlan', private.can_plan_month(p_organization_id),
    'today', v_hoy,
    'seasons', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'tipo', s.metadata->>'tipo',
                   'startsOn', s.starts_on, 'endsOn', s.ends_on) order by s.starts_on)
                 from app.seasons s where s.organization_id = p_organization_id and s.metadata ? 'tipo' and s.status <> 'archived'), '[]'::jsonb),
    'season', case when v_t.id is null then null else jsonb_build_object('id', v_t.id, 'name', v_t.name, 'tipo', v_t.metadata->>'tipo',
                'startsOn', v_t.starts_on, 'endsOn', v_t.ends_on, 'base', v_t.metadata->'base',
                'pausas', coalesce(v_t.metadata->'pausas', '[]'::jsonb),
                'entreno', (select count(*) from private.season_training_weeks(v_t))) end,
    'copas', case when v_t.id is null then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object('name', co.name, 'startsOn', co.starts_on,
                'endsOn', co.ends_on, 'type', co.competition_type) order by co.starts_on)
               from app.competitions co where co.organization_id = p_organization_id and co.status not in ('cancelled', 'archived')
                 and (co.season_id = v_t.id or co.starts_on between v_t.starts_on and v_t.ends_on)), '[]'::jsonb) end,
    'categories', case when v_t.id is null then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object(
        'categoryId', c.id, 'name', c.name, 'stage', c.stage,
        'usesChallenges', coalesce((fc.attrs->>'usesChallenges')::boolean, true),
        'weeks', coalesce((select jsonb_agg(jsonb_build_object('weekStart', t.week_start, 'primary', t.primary_challenge, 'status', t.status,
                     'base', t.base_challenge, 'reason', t.change_reason, 'removed', t.removed_at is not null, 'removedReason', t.removed_reason)
                     order by t.week_start)
                   from app.training_weeks t where t.organization_id = p_organization_id and t.category_id = c.id
                     and t.week_start between v_t.starts_on and v_t.ends_on), '[]'::jsonb)) order by c.sort_order)
      from app.categories c
      left join app.formation_concepts fc on fc.organization_id = c.organization_id and fc.kind = 'etapa' and fc.code = c.stage
      where c.organization_id = p_organization_id and c.status = 'active'), '[]'::jsonb) end,
    'control', case when v_t.id is null then null else jsonb_build_object(
      -- Semanas con Reto publicado / semanas de entreno × categorías con horario.
      'semanas', jsonb_build_object(
        'hechas', (select count(*) from app.training_weeks t join app.categories c on c.id = t.category_id and c.status = 'active'
                    where t.organization_id = p_organization_id and t.status = 'published' and t.removed_at is null
                      and t.primary_challenge is not null and t.week_start between v_t.starts_on and v_t.ends_on),
        'total', (select count(*) from app.categories c, private.season_training_weeks(v_t) d
                   where c.organization_id = p_organization_id and c.status = 'active'
                     and private.category_schedule_at(p_organization_id, c.id, d) is not null)),
      -- Retos y mundos distintos ya entrenados (semanas que ya empezaron).
      'retos', jsonb_build_object(
        'vistos', (select count(distinct t.primary_challenge) from app.training_weeks t join app.categories c on c.id = t.category_id
                     left join app.formation_concepts fc on fc.organization_id = c.organization_id and fc.kind = 'etapa' and fc.code = c.stage
                    where t.organization_id = p_organization_id and t.status = 'published' and t.removed_at is null
                      and coalesce((fc.attrs->>'usesChallenges')::boolean, true)
                      and t.week_start between v_t.starts_on and least(v_t.ends_on, v_lunes)),
        'total', (select count(*) from app.formation_concepts x where x.organization_id = p_organization_id and x.kind = 'reto' and coalesce(x.active, true)),
        'mundosVistos', (select count(distinct t.primary_challenge) from app.training_weeks t join app.categories c on c.id = t.category_id
                     left join app.formation_concepts fc on fc.organization_id = c.organization_id and fc.kind = 'etapa' and fc.code = c.stage
                    where t.organization_id = p_organization_id and t.status = 'published' and t.removed_at is null
                      and not coalesce((fc.attrs->>'usesChallenges')::boolean, true)
                      and t.week_start between v_t.starts_on and least(v_t.ends_on, v_lunes)),
        'mundosTotal', (select count(*) from app.formation_concepts x where x.organization_id = p_organization_id and x.kind = 'mundo_baby' and coalesce(x.active, true))),
      -- Entrenamientos que ya pasaron: con lista / programados (no cancelados).
      'sesiones', (select jsonb_build_object('conLista', count(*) filter (where exists (select 1 from app.attendance_records r where r.session_id = s.id)),
                                            'total', count(*))
                     from app.sessions s
                    where s.organization_id = p_organization_id and s.session_type = 'training' and s.status <> 'cancelled'
                      and coalesce(s.planned_date, (s.starts_at at time zone 'America/Mexico_City')::date) between v_t.starts_on and v_t.ends_on
                      and coalesce(s.ends_at, s.starts_at + interval '90 minutes') < now()),
      -- Evaluación inicial: semanas 4–5; final: las 2 del cierre.
      'evaluaciones', jsonb_build_object(
        'inicial', jsonb_build_object('desde', v_t.starts_on + 21, 'hasta', v_t.starts_on + 34),
        'final', jsonb_build_object('desde', v_t.ends_on - 13, 'hasta', v_t.ends_on),
        -- h146: Tanners distintos evaluados en cada momento de la temporada.
        'hechas', (select count(distinct e.player_id) from app.player_evaluations e where e.organization_id = p_organization_id and e.archived_at is null
                    and e.evaluated_on between v_t.starts_on and v_t.ends_on - 14),
        'hechasFinal', (select count(distinct e.player_id) from app.player_evaluations e where e.organization_id = p_organization_id and e.archived_at is null
                    and e.evaluated_on between v_t.ends_on - 13 and v_t.ends_on),
        'tanners', (select count(distinct pl.id) from app.players pl
                      join app.player_enrollments pe on pe.player_id = pl.id and pe.organization_id = pl.organization_id and pe.status = 'active'
                     where pl.organization_id = p_organization_id and pl.status = 'active' and pl.archived_at is null))
    ) end);
end $$;
revoke all on function private.query_season_board(uuid, uuid) from public, anon, authenticated;;
