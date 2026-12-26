-- h124 · Pendientes de tus profes (13/12/2026)
--
-- Presidencia: "que me aparezca en el inicio... esto falta que hagan tus
-- profes... con un botoncito". Lo ven Presidencia y quien dirige Formación
-- (Brandon). Una tarjeta arriba de "Hoy te toca" con las caras de los profes
-- y una hoja con un semáforo por profe (las valoraciones sólo pintan la cara
-- en las últimas 3 semanas del trimestre; eso lo decide el navegador):
--   lista         sesiones de los últimos 7 días que ya terminaron sin lista.
--   funciono      sesiones con lista, con Reto publicado esa semana, sin el
--                 "¿Apareció lo que buscábamos?" (alimenta el ciclo y lo que
--                 ven los papás en "Cómo nos fue").
--   valoraciones  Tanners de sus categorías sin valoración en 3 meses (la
--                 misma regla de Jugadores y de Mi semana, h89).
--   semana        de miércoles a viernes, categorías sin Semana Tanner
--                 publicada para el lunes que viene (sólo para Dirección).
--   hoy           los entrenamientos de hoy y si ya tienen lista
--                 (lista / pendiente / en_curso / por_empezar).
--   racha         semanas seguidas (hasta 12) en que todas las sesiones de
--                 sus categorías tuvieron lista. Una semana sin sesiones
--                 (vacaciones) no suma ni rompe la racha.
-- El profe de una sesión es quien está asignado a la categoría. Quien dirige
-- Formación y Presidencia no cuentan como profes aunque estén asignados o
-- salgan como responsables; si una categoría no tiene profe, sus pendientes
-- salen en "Sin profe asignado".
--
-- "Recordarle" manda un aviso a la campana (y push) del profe, uno por tipo
-- por día (app.formation_notices). El WhatsApp lo arma el navegador.
-- Nada de esto llega a familias ni a anon.

create or replace function private.sports_pending(p_organization_id uuid)
returns jsonb
language plpgsql stable security definer set search_path to ''
as $$
declare
  v_hoy date := private.hoy_mx();
  v_corte date := (v_hoy - interval '3 months')::date;
  v_next date := v_hoy - (extract(isodow from v_hoy)::int - 1) + 7;
  v_profes jsonb; v_semana jsonb := null; v_faltan text; v_hoyjs jsonb;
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
  ses as (select s.id, s.category_id, coalesce(s.planned_date, (s.starts_at at time zone 'America/Mexico_City')::date) as dia,
                 s.closure,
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
  por_cat as (select cats.id as category_id, cats.name, cats.sort_order,
                (select count(*) from ses2 where ses2.category_id = cats.id and not ses2.con_lista)::int as listas,
                (select coalesce(jsonb_agg(ses2.dia order by ses2.dia), '[]'::jsonb) from ses2 where ses2.category_id = cats.id and not ses2.con_lista) as lista_dias,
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
              from cats),
  quien as (select a.user_id, a.category_id from asig a
            union all
            select null::uuid, pc.category_id from por_cat pc
             where not exists (select 1 from asig a where a.category_id = pc.category_id)
               and (pc.listas + pc.funciono) > 0),
  filas as (select q.user_id,
              coalesce(nullif(btrim(sm.full_name), ''), nullif(btrim(pr.display_name), ''), case when q.user_id is null then 'Sin profe asignado' else 'Profe' end) as nombre,
              coalesce(nullif(btrim(sm.phone), ''), nullif(btrim(pr.phone), '')) as telefono,
              jsonb_agg(pc.name order by pc.sort_order, pc.name) as categorias,
              sum(pc.listas)::int as listas,
              (select coalesce(jsonb_agg(jsonb_build_object('date', d.dia, 'category', d.name) order by d.dia, d.name), '[]'::jsonb)
                 from (select x.value #>> '{}' as dia, pc2.name from por_cat pc2
                         join quien q2 on q2.category_id = pc2.category_id and q2.user_id is not distinct from q.user_id,
                              jsonb_array_elements(pc2.lista_dias) x) d) as lista_dias,
              sum(pc.funciono)::int as funciono,
              case when q.user_id is null then 0 else sum(pc.valoraciones)::int end as valoraciones,
              sum(pc.tanners)::int as tanners
            from quien q join por_cat pc on pc.category_id = q.category_id
            left join lateral (select s.full_name, s.phone from app.staff_members s
                                where s.organization_id = p_organization_id and s.user_id = q.user_id
                                order by s.active desc nulls last, s.updated_at desc limit 1) sm on true
            left join public.profiles pr on pr.user_id = q.user_id
            group by q.user_id, sm.full_name, pr.display_name, sm.phone, pr.phone)
  select coalesce(jsonb_agg(jsonb_build_object(
           'userId', f.user_id, 'name', f.nombre, 'phone', f.telefono, 'categories', f.categorias,
           'listas', f.listas, 'listaDias', f.lista_dias, 'funciono', f.funciono,
           'valoraciones', f.valoraciones, 'tanners', f.tanners,
           'racha', private.sports_streak(p_organization_id, f.user_id),
           'recordado', (select coalesce(jsonb_object_agg(substr(n.kind, 10), true), '{}'::jsonb) from app.formation_notices n
                          where n.organization_id = p_organization_id and n.user_id = f.user_id
                            and n.week_start = v_hoy and n.kind like 'recuerda_%'))
         order by (f.listas + f.funciono + f.valoraciones) = 0, f.user_id is null, f.nombre), '[]'::jsonb)
    into v_profes from filas f;

  if extract(isodow from v_hoy) between 3 and 5 then
    select string_agg(c.name, ', ' order by c.sort_order) into v_faltan
      from app.categories c
     where c.organization_id = p_organization_id and c.status = 'active'
       and private.category_schedule_at(p_organization_id, c.id, v_next) is not null
       and not exists (select 1 from app.training_weeks w where w.organization_id = p_organization_id and w.category_id = c.id
                         and w.week_start = v_next and w.status = 'published' and w.removed_at is null);
    if v_faltan is not null then v_semana := jsonb_build_object('weekStart', v_next, 'faltan', v_faltan); end if;
  end if;

  -- Hoy: los entrenamientos del día y si ya tienen lista.
  select coalesce(jsonb_agg(jsonb_build_object('category', c.name, 'startsAt', s.starts_at,
           'estado', case when exists (select 1 from app.attendance_records r where r.session_id = s.id) then 'lista'
                          when coalesce(s.ends_at, s.starts_at + interval '90 minutes') < now() then 'pendiente'
                          when s.starts_at <= now() then 'en_curso'
                          else 'por_empezar' end)
         order by s.starts_at, c.sort_order), '[]'::jsonb)
    into v_hoyjs
    from app.sessions s join app.categories c on c.id = s.category_id and c.status = 'active'
   where s.organization_id = p_organization_id and s.status <> 'cancelled' and s.session_type = 'training'
     and coalesce(s.planned_date, (s.starts_at at time zone 'America/Mexico_City')::date) = v_hoy;

  return jsonb_build_object('today', v_hoy, 'profes', v_profes, 'semana', v_semana, 'hoy', v_hoyjs);
end $$;

revoke all on function private.sports_pending(uuid) from public, anon, authenticated;

create or replace function private.sports_streak(p_organization_id uuid, p_user_id uuid)
returns integer
language plpgsql stable security definer set search_path to ''
as $$
declare
  v_hoy date := private.hoy_mx();
  v_lunes date := v_hoy - (extract(isodow from v_hoy)::int - 1);
  v_racha integer := 0; v_w date; v_hubo boolean; v_falta boolean;
begin
  if p_user_id is null then return 0; end if;
  for k in 1..12 loop
    v_w := v_lunes - 7 * k;
    select count(*) > 0, coalesce(bool_or(not exists (select 1 from app.attendance_records r where r.session_id = s.id)), false)
      into v_hubo, v_falta
      from app.sessions s
     where s.organization_id = p_organization_id and s.status <> 'cancelled' and s.session_type = 'training'
       and s.category_id in (select a.category_id from app.category_staff_assignments a
                              where a.organization_id = p_organization_id and a.user_id = p_user_id)
       and coalesce(s.planned_date, (s.starts_at at time zone 'America/Mexico_City')::date) between v_w and v_w + 6;
    exit when v_falta;
    if v_hubo then v_racha := v_racha + 1; end if;
  end loop;
  return v_racha;
end $$;
revoke all on function private.sports_streak(uuid, uuid) from public, anon, authenticated;

create or replace function private.can_see_sports_pending(p_organization_id uuid)
returns boolean language sql stable security definer set search_path to '' as $$
  select private.is_presidency(p_organization_id)
      or private.has_module_access(p_organization_id, 'formacion_direccion', true) $$;
revoke all on function private.can_see_sports_pending(uuid) from public, anon, authenticated;

create or replace function public.v2_sports_pending(organization_id uuid)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
  if not private.can_see_sports_pending(v2_sports_pending.organization_id) then raise exception 'Not authorized'; end if;
  return private.sports_pending(v2_sports_pending.organization_id);
end $$;
revoke all on function public.v2_sports_pending(uuid) from public, anon;
grant execute on function public.v2_sports_pending(uuid) to authenticated;

-- Recordarle: aviso a la campana del profe (y push). Uno por tipo por día.
create or replace function public.v2_remind_coach(organization_id uuid, coach_id uuid, kind text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_org uuid := v2_remind_coach.organization_id; v_hoy date := private.hoy_mx();
  v_quien text := coalesce(private.nombre_actor(), 'Dirección');
  v_titulo text; v_cuerpo text; v_url text;
begin
  if not private.can_see_sports_pending(v_org) then raise exception 'Not authorized'; end if;
  if v2_remind_coach.kind not in ('lista', 'funciono', 'valoraciones') then raise exception 'Recordatorio inválido'; end if;
  if not exists (select 1 from public.organization_memberships m
                  where m.organization_id = v_org and m.user_id = v2_remind_coach.coach_id and m.active) then
    raise exception 'Ese profe no está en el club';
  end if;
  if exists (select 1 from app.formation_notices n where n.organization_id = v_org and n.user_id = v2_remind_coach.coach_id
               and n.kind = 'recuerda_' || v2_remind_coach.kind and n.week_start = v_hoy) then
    return jsonb_build_object('sent', false, 'already', true);
  end if;
  if v2_remind_coach.kind = 'lista' then
    v_titulo := 'Te falta pasar lista';
    v_cuerpo := 'Tienes sesiones de esta semana sin lista. Ábrela y pásala: un minuto. Te lo recuerda ' || v_quien || '.';
    v_url := '/asistencia/';
  elsif v2_remind_coach.kind = 'funciono' then
    v_titulo := 'Contesta: ¿les funcionó?';
    v_cuerpo := 'Al pasar lista, contesta "¿Apareció lo que buscábamos?". Con eso el ciclo decide y los papás ven cómo les fue. Te lo recuerda ' || v_quien || '.';
    v_url := '/asistencia/';
  else
    v_titulo := 'Tienes valoraciones pendientes';
    v_cuerpo := 'Hay Tanners de tu categoría sin valoración en 3 meses. Te lo recuerda ' || v_quien || '.';
    v_url := '/jugadores/?ver=evaluacion';
  end if;
  perform private.formation_notify(v_org, 'recuerda_' || v2_remind_coach.kind, v_hoy, v2_remind_coach.coach_id, v_titulo, v_cuerpo, v_url);
  return jsonb_build_object('sent', true);
end $$;
revoke all on function public.v2_remind_coach(uuid, uuid, text) from public, anon;
grant execute on function public.v2_remind_coach(uuid, uuid, text) to authenticated;
;
