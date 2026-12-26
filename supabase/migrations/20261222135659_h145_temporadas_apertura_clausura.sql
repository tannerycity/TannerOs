-- h145 · Temporadas Apertura y Clausura (22/12/2026)
--
-- Presidencia: "vamos a planificar temporadas... apertura y clausura... la
-- temporada es de 6 meses... jugamos una liga y la idea es jugar dos copas
-- al año, junio y diciembre". Misión Fútbol Curtido, §4–§8 y §10.
--
--   · Como en el fútbol mexicano: enero–junio es el CLAUSURA y julio–
--     diciembre el APERTURA (Presidencia, 22/12/2026).
--   · app.seasons (ya existía, vacía) guarda Apertura y Clausura con fechas
--     reales. metadata: tipo, base (24 Retos y 24 mundos: vuelta 1 + vuelta
--     2) y pausas (lunes sin entreno). Las 2 últimas semanas son la Copa
--     (Tanner) o el Festival Baby: sin Reto, cierre de temporada.
--   · El ciclo de 12 semanas cuenta DENTRO de la temporada: Apertura arranca
--     en el ciclo 1, semana 1. Sin temporada, igual que antes (h118).
--   · "Publicar la base": llena con la base las semanas que vienen, saltando
--     pausas y semanas sin horario. Lo que Dirección cambió a propósito se
--     respeta. Se puede volver a correr ("se recorre"): si se agrega una
--     pausa, lo que sigue se recorre una semana. Nunca toca semanas pasadas.
--   · Cambiar el Reto de la base pide motivo (training_weeks.change_reason).
--   · v2_season_board: el tablero (categoría × semana), las copas y el
--     Centro de Control (semanas con Reto, Retos cubiertos, sesiones con
--     lista, evaluaciones). Lo ve todo el staff de Formación; nunca anon ni
--     familias.

alter table app.training_weeks add column if not exists base_challenge text;
alter table app.training_weeks add column if not exists change_reason text;

-- La temporada que contiene una fecha (la más reciente si se enciman).
create or replace function private.season_at(p_organization_id uuid, p_date date)
returns app.seasons
language sql stable security definer set search_path to ''
as $$
  select s.* from app.seasons s
   where s.organization_id = p_organization_id and s.status <> 'archived'
     and s.metadata ? 'tipo' and s.starts_on <= p_date and s.ends_on >= p_date
   order by s.starts_on desc limit 1 $$;
revoke all on function private.season_at(uuid, date) from public, anon, authenticated;

-- Clausura 2027 (ene–jun) y Apertura 2027 (jul–dic) para cada club. Bases de la misión (§5 y §7);
-- las cuatro cumplen la regla del ciclo.
insert into app.seasons(organization_id, code, name, starts_on, ends_on, status, is_default, metadata)
select o.organization_id, x.code, x.name, x.desde, x.hasta, 'planned', false, jsonb_build_object(
  'tipo', x.tipo, 'semanas', 26, 'pausas', '[]'::jsonb,
  'base', jsonb_build_object(
    'reto', jsonb_build_array('gol','balon','1v1','jugar_juntos','gol','cancha','avanzar','1v1','defender','ventaja','reaccionar','gol',
                              'defender','reaccionar','jugar_juntos','avanzar','defender','cancha','balon','ventaja','1v1','gol','reaccionar','gol'),
    'mundo_baby', jsonb_build_array('movimiento','balon','juego','convivencia','movimiento','balon','convivencia','juego','movimiento','balon','convivencia','juego',
                                    'juego','convivencia','balon','movimiento','convivencia','juego','balon','movimiento','convivencia','movimiento','balon','juego')))
from (select distinct c.organization_id from app.categories c) o
cross join (values ('clausura-2027', 'Clausura 2027', 'clausura', date '2027-01-04', date '2027-07-04'),
                   ('apertura-2027', 'Apertura 2027', 'apertura', date '2027-07-05', date '2028-01-02')) x(code, name, tipo, desde, hasta)
on conflict (organization_id, code) do nothing;

-- El ciclo (h118) ahora cuenta dentro de la temporada de la semana.
create or replace function private.formation_ciclo(p_organization_id uuid, p_category_id uuid, p_week date,
  out lista text[], out pos integer)
language plpgsql stable security definer set search_path = '' as $$
declare v_antes text[]; v_despues text[]; v_t app.seasons;
begin
  v_t := private.season_at(p_organization_id, p_week);
  select coalesce(array_agg(t.primary_challenge order by t.week_start) filter (where t.week_start < p_week), '{}'),
         coalesce(array_agg(t.primary_challenge order by t.week_start) filter (where t.week_start > p_week), '{}')
    into v_antes, v_despues
  from app.training_weeks t
  where t.organization_id = p_organization_id and t.category_id = p_category_id
    and t.removed_at is null and t.primary_challenge is not null and t.week_start <> p_week
    and (v_t.id is null or t.week_start between v_t.starts_on and v_t.ends_on);
  pos := coalesce(cardinality(v_antes), 0);
  lista := v_antes || array['§'] || v_despues;
end $$;
revoke all on function private.formation_ciclo(uuid, uuid, date) from public, anon, authenticated;

-- La regla del ciclo se puede pausar SÓLO dentro de "publicar la base"
-- (se reescriben varias semanas y se revisan todas al final).
create or replace function private.training_weeks_ciclo()
returns trigger language plpgsql security definer set search_path = '' as $$
declare m text;
begin
  if coalesce(current_setting('tanneros.base_temporada', true), '') = 'on' then return new; end if;
  if new.removed_at is null and new.primary_challenge is not null
     and (tg_op = 'INSERT' or new.primary_challenge is distinct from old.primary_challenge or old.removed_at is not null
          or new.week_start is distinct from old.week_start) then
    m := private.formation_reto_motivo(new.organization_id, new.category_id, new.week_start, new.primary_challenge);
    if m <> '' then
      raise exception 'Ciclo de 12 semanas: %', m using errcode = 'P0001',
        hint = 'Máximo 2 semanas seguidas y 3 veces por ciclo; los Retos deben verse todos en las 12 semanas.';
    end if;
  end if;
  return new;
end $$;
revoke all on function private.training_weeks_ciclo() from public, anon, authenticated;

-- Para la pantalla: el ciclo de cada categoría, sólo con las semanas de la
-- temporada de esa semana, y la base que le toca.
create or replace function private.query_reto_cycle(p_organization_id uuid, p_week_start date)
returns jsonb
language plpgsql stable security definer set search_path to ''
as $$
declare v_t app.seasons;
begin
  if not private.has_module_access(p_organization_id, 'formacion_direccion', false) then raise exception 'Not authorized'; end if;
  v_t := private.season_at(p_organization_id, p_week_start);
  return jsonb_build_object('weekStart', p_week_start,
    'season', case when v_t.id is null then null else jsonb_build_object('id', v_t.id, 'name', v_t.name, 'tipo', v_t.metadata->>'tipo',
               'startsOn', v_t.starts_on, 'endsOn', v_t.ends_on, 'base', v_t.metadata->'base', 'pausas', coalesce(v_t.metadata->'pausas', '[]'::jsonb)) end,
    'categories', coalesce((select jsonb_agg(jsonb_build_object(
      'categoryId', cat.id,
      'repetir', private.formation_repetir(p_organization_id, cat.id, p_week_start),
      'weeks', coalesce((select jsonb_agg(jsonb_build_object('weekStart', t.week_start, 'primary', t.primary_challenge, 'status', t.status,
                   'base', t.base_challenge, 'reason', t.change_reason) order by t.week_start)
                 from app.training_weeks t where t.organization_id = p_organization_id and t.category_id = cat.id
                   and t.removed_at is null and t.primary_challenge is not null
                   and (v_t.id is null or t.week_start between v_t.starts_on and v_t.ends_on)), '[]'::jsonb)) order by cat.sort_order)
    from app.categories cat where cat.organization_id = p_organization_id and cat.status = 'active'), '[]'::jsonb));
end $$;
revoke all on function private.query_reto_cycle(uuid, date) from public, anon, authenticated;

-- Las semanas de entreno de la temporada (lunes), sin pausas ni cierre.
create or replace function private.season_training_weeks(p_season app.seasons)
returns setof date
language sql stable security definer set search_path to ''
as $$
  select d::date from generate_series(p_season.starts_on, p_season.ends_on - 14, interval '7 days') d
   where not coalesce(p_season.metadata->'pausas', '[]'::jsonb) ? to_char(d, 'YYYY-MM-DD')
   order by 1 $$;
revoke all on function private.season_training_weeks(app.seasons) from public, anon, authenticated;

-- Publicar (o recorrer) la base de la temporada desde la semana que viene.
create or replace function private.command_publish_season_base(p_organization_id uuid, p_season_id uuid)
returns jsonb
language plpgsql security definer set search_path to ''
as $$
declare
  v_uid uuid := (select auth.uid()); v_t app.seasons; v_desde date; c record; w date; v_kind text; v_base jsonb;
  v_slot int; v_code text; v_row app.training_weeks%rowtype; v_n int := 0; v_m text; v_cats int := 0;
begin
  if not private.can_plan_month(p_organization_id) then raise exception 'Not authorized'; end if;
  select * into v_t from app.seasons s where s.id = p_season_id and s.organization_id = p_organization_id;
  if v_t.id is null or not (v_t.metadata ? 'tipo') then raise exception 'Temporada no encontrada'; end if;
  -- Lo pasado no se toca: desde el lunes que viene (o el inicio, si aún no arranca).
  v_desde := greatest(v_t.starts_on, private.hoy_mx() + (8 - extract(isodow from private.hoy_mx())::int));
  perform set_config('tanneros.base_temporada', 'on', true);
  for c in select cat.id, cat.name, case when coalesce((fc.attrs->>'usesChallenges')::boolean, true) then 'reto' else 'mundo_baby' end as kind
             from app.categories cat
             left join app.formation_concepts fc on fc.organization_id = cat.organization_id and fc.kind = 'etapa' and fc.code = cat.stage
            where cat.organization_id = p_organization_id and cat.status = 'active'
            order by cat.sort_order loop
    v_base := v_t.metadata->'base'->c.kind;
    if v_base is null or jsonb_array_length(v_base) = 0 then continue; end if;
    v_cats := v_cats + 1;
    -- Cuántos lugares de la base ya se usaron antes de v_desde.
    select count(*) into v_slot from app.training_weeks t
     where t.organization_id = p_organization_id and t.category_id = c.id and t.removed_at is null
       and t.primary_challenge is not null and t.week_start >= v_t.starts_on and t.week_start < v_desde;
    for w in select d from private.season_training_weeks(v_t) d where d >= v_desde loop
      if private.category_schedule_at(p_organization_id, c.id, w) is null then continue; end if;
      exit when v_slot >= jsonb_array_length(v_base);
      v_code := v_base->>v_slot;
      select * into v_row from app.training_weeks t where t.organization_id = p_organization_id and t.category_id = c.id and t.week_start = w;
      if v_row.id is not null and v_row.removed_at is null and v_row.primary_challenge is not null
         and (v_row.change_reason is not null or v_row.base_challenge is null or v_row.primary_challenge <> v_row.base_challenge) then
        -- Dirección lo decidió a propósito: se respeta y ocupa su lugar.
        update app.training_weeks set base_challenge = v_code where id = v_row.id and base_challenge is distinct from v_code;
        v_slot := v_slot + 1; continue;
      end if;
      -- Ya está igual que la base y publicada: no se toca.
      if v_row.id is not null and v_row.removed_at is null and v_row.primary_challenge = v_code and v_row.status = 'published' then
        v_slot := v_slot + 1; continue;
      end if;
      -- La quitaron a mano (con su motivo): se respeta y no ocupa lugar; lo que sigue se recorre.
      if v_row.id is not null and v_row.removed_at is not null and coalesce(v_row.removed_reason, '') <> 'Pausa de temporada' then continue; end if;
      insert into app.training_weeks(organization_id, category_id, week_start, primary_challenge, behavior, status,
                                     created_by, published_by, published_at, base_challenge)
      values (p_organization_id, c.id, w, v_code,
              (select fc.attrs->>'conducta' from app.formation_concepts fc where fc.organization_id = p_organization_id and fc.kind = c.kind and fc.code = v_code),
              'published', v_uid, v_uid, now(), v_code)
      on conflict (organization_id, category_id, week_start) do update set
        primary_challenge = excluded.primary_challenge, secondary_challenge = null, behavior = excluded.behavior,
        status = 'published', published_by = v_uid, published_at = coalesce(app.training_weeks.published_at, now()),
        removed_at = null, removed_by = null, removed_reason = null, base_challenge = excluded.base_challenge, updated_at = now();
      v_slot := v_slot + 1; v_n := v_n + 1;
    end loop;
    -- Semanas de la base que quedaron en pausa o en el cierre: se retiran.
    update app.training_weeks t set removed_at = now(), removed_by = v_uid, removed_reason = 'Pausa de temporada', status = 'draft', updated_at = now()
     where t.organization_id = p_organization_id and t.category_id = c.id and t.removed_at is null and t.change_reason is null
       and t.base_challenge is not null and t.primary_challenge = t.base_challenge
       and t.week_start >= v_desde and t.week_start between v_t.starts_on and v_t.ends_on
       and not exists (select 1 from private.season_training_weeks(v_t) d where d = t.week_start);
  end loop;
  perform set_config('tanneros.base_temporada', 'off', true);
  -- Revisión final: ninguna semana de la temporada rompe el ciclo.
  for v_row in select * from app.training_weeks t
                where t.organization_id = p_organization_id and t.removed_at is null and t.primary_challenge is not null
                  and t.week_start between v_t.starts_on and v_t.ends_on and t.week_start >= v_desde
                order by t.category_id, t.week_start loop
    v_m := private.formation_reto_motivo(p_organization_id, v_row.category_id, v_row.week_start, v_row.primary_challenge);
    if v_m <> '' then
      raise exception 'La base no cabe en el ciclo (% · %): %', (select name from app.categories where id = v_row.category_id), v_row.week_start, v_m
        using errcode = 'P0001';
    end if;
  end loop;
  insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload, actor_user_id)
  values (p_organization_id, 'SeasonBasePublished', 'season', v_t.id,
          jsonb_build_object('season', v_t.code, 'from', v_desde, 'weeks', v_n, 'categories', v_cats), v_uid);
  return jsonb_build_object('weeks', v_n, 'categories', v_cats, 'from', v_desde);
end $$;
revoke all on function private.command_publish_season_base(uuid, uuid) from public, anon, authenticated;

-- Fechas y pausas de la temporada (Dirección). Al cambiar las pausas, lo
-- que viene se recorre con la base.
create or replace function private.command_save_season(p_organization_id uuid, p_season_id uuid, p_starts date, p_ends date, p_pausas jsonb)
returns jsonb
language plpgsql security definer set search_path to ''
as $$
declare v_t app.seasons; v_p jsonb;
begin
  if not private.can_plan_month(p_organization_id) then raise exception 'Not authorized'; end if;
  select * into v_t from app.seasons s where s.id = p_season_id and s.organization_id = p_organization_id for update;
  if v_t.id is null then raise exception 'Temporada no encontrada'; end if;
  if p_starts is not null and extract(isodow from p_starts) <> 1 then raise exception 'La temporada arranca en lunes'; end if;
  if p_ends is not null and extract(isodow from p_ends) <> 7 then raise exception 'La temporada termina en domingo'; end if;
  if coalesce(p_ends, v_t.ends_on) - coalesce(p_starts, v_t.starts_on) < 7 * 8 then raise exception 'Una temporada dura al menos 8 semanas'; end if;
  v_p := coalesce((select jsonb_agg(distinct x order by x) from jsonb_array_elements_text(coalesce(p_pausas, v_t.metadata->'pausas', '[]'::jsonb)) x
                    where extract(isodow from x::date) = 1), '[]'::jsonb);
  update app.seasons set starts_on = coalesce(p_starts, starts_on), ends_on = coalesce(p_ends, ends_on),
         metadata = metadata || jsonb_build_object('pausas', v_p), updated_at = now()
   where id = v_t.id;
  insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload, actor_user_id)
  values (p_organization_id, 'SeasonChanged', 'season', v_t.id,
          jsonb_build_object('before', jsonb_build_object('startsOn', v_t.starts_on, 'endsOn', v_t.ends_on, 'pausas', v_t.metadata->'pausas'),
                             'after', jsonb_build_object('startsOn', coalesce(p_starts, v_t.starts_on), 'endsOn', coalesce(p_ends, v_t.ends_on), 'pausas', v_p)),
          (select auth.uid()));
  return jsonb_build_object('id', v_t.id, 'pausas', v_p);
end $$;
revoke all on function private.command_save_season(uuid, uuid, date, date, jsonb) from public, anon, authenticated;

-- Por qué se cambió el Reto de la base esa semana (Dirección).
create or replace function private.command_week_change_reason(p_organization_id uuid, p_category_id uuid, p_week_start date, p_reason text)
returns jsonb
language plpgsql security definer set search_path to ''
as $$
declare v_id uuid; v_reason text := nullif(left(btrim(coalesce(p_reason, '')), 160), '');
begin
  if not private.has_module_access(p_organization_id, 'formacion_direccion', true) then raise exception 'Not authorized'; end if;
  update app.training_weeks set change_reason = v_reason, updated_at = now()
   where organization_id = p_organization_id and category_id = p_category_id and week_start = p_week_start and removed_at is null
  returning id into v_id;
  if v_id is null then raise exception 'Esa semana no tiene Reto'; end if;
  insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload, actor_user_id)
  values (p_organization_id, 'TrainingWeekChanged', 'training_week', v_id, jsonb_build_object('action', 'motivo_cambio',
          'categoryId', p_category_id, 'weekStart', p_week_start, 'reason', v_reason), (select auth.uid()));
  return jsonb_build_object('id', v_id);
end $$;
revoke all on function private.command_week_change_reason(uuid, uuid, date, text) from public, anon, authenticated;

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
        'hechas', (select count(*) from app.player_evaluations e where e.organization_id = p_organization_id and e.archived_at is null
                    and e.evaluated_on between v_t.starts_on and v_t.ends_on),
        'tanners', (select count(distinct pl.id) from app.players pl
                      join app.player_enrollments pe on pe.player_id = pl.id and pe.organization_id = pl.organization_id and pe.status = 'active'
                     where pl.organization_id = p_organization_id and pl.status = 'active' and pl.archived_at is null))
    ) end);
end $$;
revoke all on function private.query_season_board(uuid, uuid) from public, anon, authenticated;

create or replace function public.v2_season_board(organization_id uuid, season_id uuid default null)
returns jsonb language sql stable security definer set search_path to '' as $$
  select private.query_season_board(organization_id, season_id) $$;
revoke all on function public.v2_season_board(uuid, uuid) from public, anon;
grant execute on function public.v2_season_board(uuid, uuid) to authenticated;

create or replace function public.v2_publish_season_base(organization_id uuid, season_id uuid)
returns jsonb language sql security definer set search_path to '' as $$
  select private.command_publish_season_base(organization_id, season_id) $$;
revoke all on function public.v2_publish_season_base(uuid, uuid) from public, anon;
grant execute on function public.v2_publish_season_base(uuid, uuid) to authenticated;

create or replace function public.v2_save_season(organization_id uuid, season_id uuid, starts_on date default null, ends_on date default null, pausas jsonb default null)
returns jsonb language sql security definer set search_path to '' as $$
  select private.command_save_season(organization_id, season_id, starts_on, ends_on, pausas) $$;
revoke all on function public.v2_save_season(uuid, uuid, date, date, jsonb) from public, anon;
grant execute on function public.v2_save_season(uuid, uuid, date, date, jsonb) to authenticated;

create or replace function public.v2_week_change_reason(organization_id uuid, category_id uuid, week_start date, reason text)
returns jsonb language sql security definer set search_path to '' as $$
  select private.command_week_change_reason(organization_id, category_id, week_start, reason) $$;
revoke all on function public.v2_week_change_reason(uuid, uuid, date, text) from public, anon;
grant execute on function public.v2_week_change_reason(uuid, uuid, date, text) to authenticated;;
