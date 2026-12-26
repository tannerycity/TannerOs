-- h135 · Tus profes por categoría (18/12/2026)
--
-- Presidencia: "hay unos que son auxiliares y entrenador de una categoría...
-- si el auxiliar llenó la de la Baby Tanner, sería incorrecto decir que el
-- entrenador no la llenó... es un equipo... que se pueda ver por categoría,
-- y primero quién la llenó... si la llenó Brandon, que diga la llenó tal
-- persona".
--
-- La hoja de "Tus profes" ahora va por equipo (categoría), no por persona:
--   staff      los profes asignados a la categoría (sin Dirección ni
--              Presidencia), con su teléfono y si ya se les recordó hoy.
--   sesiones   cada entrenamiento de los últimos 7 días que ya terminó:
--              si tiene lista, quién la pasó (quien más registros puso, sea
--              profe, auxiliar o Brandon), y quién contestó "¿les funcionó?"
--              cuando esa semana había Reto publicado.
--   listas / funciono / valoraciones  lo que le falta al equipo, una vez.
--   racha      semanas seguidas (hasta 12) con todas las listas del equipo.
-- v2_sports_pending devuelve lo de h124 más 'equipos'. Mismos permisos:
-- Presidencia y quien dirige Formación. Nada llega a familias ni a anon.

create or replace function private.sports_user_name(p_organization_id uuid, p_user_id uuid)
returns text language sql stable security definer set search_path to '' as $$
  select coalesce(
    (select nullif(btrim(s.full_name), '') from app.staff_members s
      where s.organization_id = p_organization_id and s.user_id = p_user_id
      order by s.active desc nulls last, s.updated_at desc limit 1),
    (select nullif(btrim(p.display_name), '') from public.profiles p where p.user_id = p_user_id),
    'Alguien del club') $$;
revoke all on function private.sports_user_name(uuid, uuid) from public, anon, authenticated;

create or replace function private.sports_team_streak(p_organization_id uuid, p_category_id uuid)
returns integer
language plpgsql stable security definer set search_path to ''
as $$
declare
  v_hoy date := private.hoy_mx();
  v_lunes date := v_hoy - (extract(isodow from v_hoy)::int - 1);
  v_racha integer := 0; v_w date; v_hubo boolean; v_falta boolean;
begin
  for k in 1..12 loop
    v_w := v_lunes - 7 * k;
    select count(*) > 0, coalesce(bool_or(not exists (select 1 from app.attendance_records r where r.session_id = s.id)), false)
      into v_hubo, v_falta
      from app.sessions s
     where s.organization_id = p_organization_id and s.status <> 'cancelled' and s.session_type = 'training'
       and s.category_id = p_category_id
       and coalesce(s.planned_date, (s.starts_at at time zone 'America/Mexico_City')::date) between v_w and v_w + 6;
    exit when v_falta;
    if v_hubo then v_racha := v_racha + 1; end if;
  end loop;
  return v_racha;
end $$;
revoke all on function private.sports_team_streak(uuid, uuid) from public, anon, authenticated;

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
           'racha', private.sports_team_streak(p_organization_id, eq.id))
         order by (eq.listas + eq.funciono + eq.valoraciones) = 0, eq.sort_order, eq.name), '[]'::jsonb)
    into v_out
    from eq
   where jsonb_array_length(eq.staff) > 0 or jsonb_array_length(eq.sesiones) > 0;
  return v_out;
end $$;
revoke all on function private.sports_teams(uuid) from public, anon, authenticated;

create or replace function public.v2_sports_pending(organization_id uuid)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
  if not private.can_see_sports_pending(v2_sports_pending.organization_id) then raise exception 'Not authorized'; end if;
  return private.sports_pending(v2_sports_pending.organization_id)
      || jsonb_build_object('equipos', private.sports_teams(v2_sports_pending.organization_id));
end $$;
revoke all on function public.v2_sports_pending(uuid) from public, anon;
grant execute on function public.v2_sports_pending(uuid) to authenticated;
;
