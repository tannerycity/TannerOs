-- h144 · Formación: motivo al quitar y señales de "a lo güey" (22/12/2026)
--
-- Presidencia: "eliminé una... no sé si deba de poner un motivo... si ponen
-- errores que no le están entendiendo, o lo están haciendo a lo güey, o sí le
-- pensaron".
--
-- 1. Quitar el Reto/Mundo de una semana pide motivo (removed_reason). Queda en
--    el historial ("Mich lo quitó · Vacaciones") y la semana de Dirección
--    devuelve 'removed' {at, by, reason}: la pantalla la enseña como quitada y
--    no la vuelve a proponer. v2_remove_training_week acepta reason (opcional
--    para que un teléfono con la versión vieja no truene).
-- 2. Señales por categoría en "Tus profes" (sólo Presidencia y quien dirige
--    Formación), últimos 14 días; no regañan, son para platicarlo:
--      tarde       listas pasadas más de 24 h después del entrenamiento.
--      lote        3 o más listas de días distintos pasadas en 15 minutos.
--      siempre_si  4 o más "¿les funcionó?" en 28 días, todos "¡Lo logramos!".
--    Cada una dice quién lo hizo (quien más registros puso).

alter table app.training_weeks add column if not exists removed_reason text;

drop function if exists public.v2_remove_training_week(uuid, uuid, date);
drop function if exists private.command_remove_training_week(uuid, uuid, date);

create or replace function private.command_remove_training_week(p_organization_id uuid, p_category_id uuid, p_week_start date, p_reason text default null)
returns jsonb
language plpgsql security definer set search_path to ''
as $$
declare v_uid uuid := (select auth.uid()); v_old app.training_weeks%rowtype; v_cat text;
  v_reason text := nullif(left(btrim(coalesce(p_reason, '')), 160), '');
begin
  if not private.has_module_access(p_organization_id, 'formacion_direccion', true) then raise exception 'Not authorized'; end if;
  select * into v_old from app.training_weeks t
    where t.organization_id = p_organization_id and t.category_id = p_category_id and t.week_start = p_week_start and t.removed_at is null
    for update;
  if v_old.id is null then raise exception 'Esa categoría no tiene Reto esa semana'; end if;
  select name into v_cat from app.categories where id = p_category_id;
  update app.training_weeks set status = 'draft', removed_at = now(), removed_by = v_uid, removed_reason = v_reason, updated_at = now() where id = v_old.id;
  insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload, actor_user_id)
  values (p_organization_id, 'TrainingWeekChanged', 'training_week', v_old.id, jsonb_build_object(
    'action', 'quitada', 'categoryId', p_category_id, 'category', v_cat, 'weekStart', p_week_start, 'reason', v_reason,
    'before', jsonb_build_object('primary', v_old.primary_challenge, 'secondary', v_old.secondary_challenge,
      'behavior', v_old.behavior, 'status', v_old.status), 'after', null), v_uid);
  return jsonb_build_object('id', v_old.id, 'removed', true);
end $$;
revoke all on function private.command_remove_training_week(uuid, uuid, date, text) from public, anon, authenticated;

create or replace function public.v2_remove_training_week(organization_id uuid, category_id uuid, week_start date, reason text default null)
returns jsonb language sql security definer set search_path to 'pg_catalog', 'private' as $$
  select private.command_remove_training_week(organization_id, category_id, week_start, reason) $$;
revoke all on function public.v2_remove_training_week(uuid, uuid, date, text) from public, anon;
grant execute on function public.v2_remove_training_week(uuid, uuid, date, text) to authenticated;

-- Historial: ahora trae el motivo.
create or replace function private.training_week_history(p_organization_id uuid, p_category_id uuid, p_week_start date)
returns jsonb
language plpgsql stable security definer set search_path to ''
as $$
begin
  if not (private.is_presidency(p_organization_id) or private.has_module_access(p_organization_id, 'formacion_direccion', false)) then
    raise exception 'Not authorized';
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'at', e.occurred_at, 'action', e.payload->>'action', 'reason', e.payload->>'reason',
      'by', coalesce((select nullif(btrim(pf.display_name), '') from public.profiles pf where pf.user_id = e.actor_user_id), 'Alguien del staff'),
      'before', e.payload->'before', 'after', e.payload->'after') order by e.occurred_at desc)
    from app.domain_events e
    where e.organization_id = p_organization_id and e.event_type = 'TrainingWeekChanged'
      and e.payload->>'categoryId' = p_category_id::text and (e.payload->>'weekStart')::date = p_week_start), '[]'::jsonb);
end $$;
revoke all on function private.training_week_history(uuid, uuid, date) from public, anon, authenticated;

-- La semana de Dirección: si se quitó, 'removed' dice cuándo, quién y por qué.
create or replace function private.query_direction_week(p_organization_id uuid, p_week_start date default null)
returns jsonb
language plpgsql stable security definer set search_path to ''
as $$
declare
  v_hoy date := (now() at time zone (private.formation_settings(p_organization_id)->>'tz'))::date;
  v_week date;
begin
  if not private.has_module_access(p_organization_id, 'formacion_direccion', false) then raise exception 'Not authorized'; end if;
  v_week := coalesce(p_week_start, v_hoy + (8 - extract(isodow from v_hoy)::int));
  return jsonb_build_object(
    'weekStart', v_week,
    'publishBy', private.formation_deadline(p_organization_id, v_week, 'publicacion'),
    'deadline', private.formation_deadline(p_organization_id, v_week, 'corte'),
    'categories', coalesce((select jsonb_agg(jsonb_build_object(
        'categoryId', c.id, 'category', c.name, 'stage', c.stage,
        'usesChallenges', coalesce((fc.attrs->>'usesChallenges')::boolean, true),
        'coachId', private.category_coach(p_organization_id, c.id),
        'week', (select jsonb_build_object('primary', w.primary_challenge, 'secondary', w.secondary_challenge,
                   'behavior', w.behavior, 'status', w.status, 'publishedAt', w.published_at, 'updatedAt', w.updated_at,
                   'lastBy', (select nullif(btrim(pf.display_name), '') from app.domain_events e join public.profiles pf on pf.user_id = e.actor_user_id
                              where e.organization_id = p_organization_id and e.event_type = 'TrainingWeekChanged' and e.aggregate_id = w.id
                              order by e.occurred_at desc limit 1))
                 from app.training_weeks w where w.category_id = c.id and w.week_start = v_week and w.removed_at is null),
        'removed', (select jsonb_build_object('at', w.removed_at, 'reason', w.removed_reason,
                   'by', coalesce((select nullif(btrim(pf.display_name), '') from public.profiles pf where pf.user_id = w.removed_by), 'Alguien del staff'),
                   'primary', w.primary_challenge)
                 from app.training_weeks w where w.category_id = c.id and w.week_start = v_week and w.removed_at is not null),
        'sessions', (select count(*) from app.sessions ss where ss.category_id = c.id and ss.origin in ('horario','sesion_extra')
                     and ss.status <> 'cancelled' and ss.planned_date between v_week and v_week + 6),
        'ready', (select count(*) from app.sessions ss join app.session_plans sp on sp.session_id = ss.id
                  where ss.category_id = c.id and ss.origin in ('horario','sesion_extra') and ss.status <> 'cancelled'
                    and ss.planned_date between v_week and v_week + 6 and sp.status = 'ready'))
        order by c.sort_order)
      from app.categories c
      left join app.formation_concepts fc on fc.organization_id = c.organization_id and fc.kind = 'etapa' and fc.code = c.stage
      where c.organization_id = p_organization_id and c.status = 'active'
        and private.category_schedule_at(p_organization_id, c.id, v_week) is not null), '[]'::jsonb));
end $$;
revoke all on function private.query_direction_week(uuid, date) from public, anon, authenticated;

-- Señales de "a lo güey" por categoría (últimos 14 días).
create or replace function private.sports_team_signals(p_organization_id uuid, p_category_id uuid)
returns jsonb
language sql stable security definer set search_path to ''
as $$
  with listas as (
    select s.id as session_id,
           coalesce(s.planned_date, (s.starts_at at time zone 'America/Mexico_City')::date) as dia,
           coalesce(s.ends_at, s.starts_at + interval '90 minutes') as fin,
           (select min(r.recorded_at) from app.attendance_records r where r.session_id = s.id) as primera,
           (select r.recorded_by_user_id from app.attendance_records r where r.session_id = s.id and r.recorded_by_user_id is not null
             group by r.recorded_by_user_id order by count(*) desc limit 1) as quien
      from app.sessions s
     where s.organization_id = p_organization_id and s.category_id = p_category_id and s.status <> 'cancelled'
       and s.session_type = 'training'
       and coalesce(s.planned_date, (s.starts_at at time zone 'America/Mexico_City')::date) between private.hoy_mx() - 13 and private.hoy_mx()
       and exists (select 1 from app.attendance_records r where r.session_id = s.id)),
  tarde as (select count(*) as n, mode() within group (order by quien) as quien from listas where primera > fin + interval '24 hours'),
  lote as (select count(*) as n, mode() within group (order by a.quien) as quien from listas a
            where (select count(*) from listas b where b.session_id <> a.session_id and b.dia <> a.dia
                     and abs(extract(epoch from b.primera - a.primera)) <= 900) >= 2),
  cierres as (select count(*) as n, bool_and(s.closure = 'si') as todos_si, mode() within group (order by s.closed_by) as quien
                from app.sessions s
               where s.organization_id = p_organization_id and s.category_id = p_category_id and s.closure is not null
                 and coalesce(s.planned_date, (s.starts_at at time zone 'America/Mexico_City')::date) between private.hoy_mx() - 27 and private.hoy_mx())
  select coalesce(jsonb_agg(x.o order by x.k), '[]'::jsonb) from (
    select 1 as k, jsonb_build_object('code', 'tarde', 'n', t.n, 'by', private.sports_user_name(p_organization_id, t.quien)) as o from tarde t where t.n > 0
    union all
    select 2, jsonb_build_object('code', 'lote', 'n', l.n, 'by', private.sports_user_name(p_organization_id, l.quien)) from lote l where l.n >= 3
    union all
    select 3, jsonb_build_object('code', 'siempre_si', 'n', c.n, 'by', private.sports_user_name(p_organization_id, c.quien)) from cierres c where c.n >= 4 and c.todos_si
  ) x $$;
revoke all on function private.sports_team_signals(uuid, uuid) from public, anon, authenticated;

create or replace function private.sports_teams(p_organization_id uuid)
returns jsonb
language plpgsql stable security definer set search_path to ''
as $$
declare
  v_hoy date := private.hoy_mx();
  v_corte date := (v_hoy - interval '3 months')::date;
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
               and not exists (select 1 from app.player_evaluations e where e.player_id = pl.id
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
;
