-- h118 · El ciclo de 12 semanas (09/12/2026)
-- Presidencia: "los nueve Retos en 12 semanas; no repetir más de 2 semanas
-- seguidas el mismo Reto, y 3 veces máximo en las 12". Baby, igual con sus
-- 4 mundos. Espejo exacto de cicloDe / revisaReto / sugiereReto de
-- v2/formacion/motor.js.
--   · El ciclo cuenta SEMANAS CON RETO de la categoría (no de calendario):
--     las vacaciones no se comen el ciclo. Semanas 1–12 con Reto = ciclo 1.
--   · Un trigger no deja guardar una Semana que rompa la regla, venga de
--     donde venga (Dirección, plan del mes o piloto automático).
--   · El piloto automático propone con la regla, y repite el Reto cuando la
--     mayoría de las sesiones de la semana pasada cerró "Todavía no".
--   · v2_reto_cycle: la historia por categoría para que la pantalla avise
--     ANTES de tocar ("Ya va 3 veces en este ciclo").
--   · v2_calendar_retos: qué entrena cada categoría, semana por semana, para
--     el calendario interno. Sólo personal con acceso al calendario; nunca anon.

-- Reto (9) o mundo Baby (4), según la etapa de la categoría.
create or replace function private.formation_kind_of(p_organization_id uuid, p_category_id uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case when coalesce((et.attrs->>'usesChallenges')::boolean, true) then 'reto' else 'mundo_baby' end
  from app.categories c
  left join app.formation_concepts et on et.organization_id = c.organization_id and et.kind = 'etapa' and et.code = c.stage
  where c.id = p_category_id and c.organization_id = p_organization_id $$;

-- La fila de semanas con Reto de la categoría, con '§' en el lugar de p_week.
create or replace function private.formation_ciclo(p_organization_id uuid, p_category_id uuid, p_week date,
  out lista text[], out pos integer)
language plpgsql stable security definer set search_path = '' as $$
declare v_antes text[]; v_despues text[];
begin
  select coalesce(array_agg(t.primary_challenge order by t.week_start) filter (where t.week_start < p_week), '{}'),
         coalesce(array_agg(t.primary_challenge order by t.week_start) filter (where t.week_start > p_week), '{}')
    into v_antes, v_despues
  from app.training_weeks t
  where t.organization_id = p_organization_id and t.category_id = p_category_id
    and t.removed_at is null and t.primary_challenge is not null and t.week_start <> p_week;
  pos := coalesce(cardinality(v_antes), 0);
  lista := v_antes || array['§'] || v_despues;
end $$;

-- '' si se puede; si no, por qué no. Mismos textos que revisaReto.
create or replace function private.formation_reto_motivo(p_organization_id uuid, p_category_id uuid, p_week date, p_code text)
returns text language plpgsql stable security definer set search_path = '' as $$
declare
  v_kind text := private.formation_kind_of(p_organization_id, p_category_id);
  v_codes text[]; v_lista text[]; v_pos integer; v_k integer; v_miembros text[]; v_veces integer;
  v_seg integer := 1; i integer; v_faltan integer; v_quedan integer;
begin
  if p_code is null then return ''; end if;
  select coalesce(array_agg(x.code order by x.sort_order), '{}') into v_codes from app.formation_concepts x
   where x.organization_id = p_organization_id and x.kind = v_kind and coalesce(x.active, true);
  if coalesce(cardinality(v_codes), 0) < 2 then return ''; end if;
  select c.lista, c.pos into v_lista, v_pos from private.formation_ciclo(p_organization_id, p_category_id, p_week) c;
  v_k := v_pos / 12;
  v_miembros := array_remove(v_lista[v_k * 12 + 1 : v_k * 12 + 12], '§');
  v_veces := coalesce(cardinality(array_positions(v_miembros, p_code)), 0);
  -- Con menos Retos activos, el tope sube lo justo para llenar las 12.
  if v_veces >= greatest(3, ceil(12.0 / cardinality(v_codes))::int) then return format('Ya va %s veces en este ciclo de 12 semanas', v_veces); end if;
  i := v_pos;                       -- '§' está en v_pos + 1
  while i >= 1 and v_lista[i] = p_code loop v_seg := v_seg + 1; i := i - 1; end loop;
  i := v_pos + 2;
  while i <= cardinality(v_lista) and v_lista[i] = p_code loop v_seg := v_seg + 1; i := i + 1; end loop;
  if v_seg > 2 then return format('Serían %s semanas seguidas (máximo 2)', v_seg); end if;
  select count(*) into v_faltan from unnest(v_codes) c where c <> p_code and not (c = any(v_miembros));
  v_quedan := 12 - coalesce(cardinality(v_miembros), 0) - 1;
  if v_faltan > v_quedan then return format('Faltan %s por ver y sólo quedan %s semanas del ciclo', v_faltan, v_quedan); end if;
  return '';
end $$;

-- ¿La mayoría de las sesiones cerradas de la semana con Reto anterior dijo
-- "Todavía no"? Entonces se propone repetir (si el ciclo lo deja).
create or replace function private.formation_repetir(p_organization_id uuid, p_category_id uuid, p_week date)
returns boolean language sql stable security definer set search_path = '' as $$
  with prev as (
    select t.week_start from app.training_weeks t
     where t.organization_id = p_organization_id and t.category_id = p_category_id and t.removed_at is null
       and t.primary_challenge is not null and t.week_start < p_week
     order by t.week_start desc limit 1)
  select coalesce((select count(*) filter (where s.closure = 'todavia_no') * 2 > count(*)
    from app.sessions s, prev
    where s.organization_id = p_organization_id and s.category_id = p_category_id and s.closure is not null
      and (s.starts_at at time zone (private.formation_settings(p_organization_id)->>'tz'))::date >= prev.week_start
      and (s.starts_at at time zone (private.formation_settings(p_organization_id)->>'tz'))::date < prev.week_start + 7), false) $$;

-- El Reto que sigue, cumpliendo el ciclo. Espejo de sugiereReto.
create or replace function private.formation_sugiere_reto(p_organization_id uuid, p_category_id uuid, p_week date)
returns text language plpgsql stable security definer set search_path = '' as $$
declare
  v_kind text := private.formation_kind_of(p_organization_id, p_category_id);
  v_codes text[]; v_n integer; v_lista text[]; v_pos integer; v_miembros text[]; v_prev text; v_i integer; c text; k integer;
begin
  select coalesce(array_agg(x.code order by x.sort_order), '{}') into v_codes from app.formation_concepts x
   where x.organization_id = p_organization_id and x.kind = v_kind and coalesce(x.active, true);
  v_n := cardinality(v_codes);
  if coalesce(v_n, 0) = 0 then return null; end if;
  select cc.lista, cc.pos into v_lista, v_pos from private.formation_ciclo(p_organization_id, p_category_id, p_week) cc;
  v_miembros := array_remove(v_lista[(v_pos / 12) * 12 + 1 : (v_pos / 12) * 12 + 12], '§');
  v_prev := case when v_pos > 0 then v_lista[v_pos] end;
  if v_prev = any(v_codes) and private.formation_repetir(p_organization_id, p_category_id, p_week)
     and private.formation_reto_motivo(p_organization_id, p_category_id, p_week, v_prev) = '' then
    return v_prev;
  end if;
  v_i := coalesce(array_position(v_codes, v_prev), 0);
  for k in 1..v_n loop
    c := v_codes[((v_i + k - 1) % v_n) + 1];
    if not (c = any(v_miembros)) and private.formation_reto_motivo(p_organization_id, p_category_id, p_week, c) = '' then return c; end if;
  end loop;
  for k in 1..v_n loop
    c := v_codes[((v_i + k - 1) % v_n) + 1];
    if private.formation_reto_motivo(p_organization_id, p_category_id, p_week, c) = '' then return c; end if;
  end loop;
  return null;
end $$;

-- Nadie guarda una Semana que rompa el ciclo.
create or replace function private.training_weeks_ciclo()
returns trigger language plpgsql security definer set search_path = '' as $$
declare m text;
begin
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
drop trigger if exists training_weeks_ciclo on app.training_weeks;
create trigger training_weeks_ciclo before insert or update on app.training_weeks
  for each row execute function private.training_weeks_ciclo();

-- El piloto automático del viernes ya propone con el ciclo (y repite si
-- la semana pasada no apareció). Lo demás, igual que en h117.
create or replace function private.formation_autopilot(p_organization_id uuid, p_week_start date)
returns integer
language plpgsql security definer set search_path to ''
as $$
declare c record; v_kind text; v_sig text; v_n integer := 0; v_txt text := ''; v_new app.training_weeks%rowtype; u uuid;
begin
  for c in
    select cat.id, cat.name, cat.sort_order,
           coalesce((et.attrs->>'usesChallenges')::boolean, true) as uses,
           tw.id as week_id, tw.status as week_status, tw.removed_at, tw.primary_challenge
    from app.categories cat
    left join app.formation_concepts et on et.organization_id = cat.organization_id and et.kind = 'etapa' and et.code = cat.stage
    left join app.training_weeks tw on tw.organization_id = cat.organization_id and tw.category_id = cat.id and tw.week_start = p_week_start
    where cat.organization_id = p_organization_id and cat.status = 'active'
      and private.category_schedule_at(p_organization_id, cat.id, p_week_start) is not null
      and (tw.id is null or (tw.status <> 'published' and tw.removed_at is null))
    order by cat.sort_order
  loop
    v_kind := case when c.uses then 'reto' else 'mundo_baby' end;
    v_new := null;
    if c.week_id is not null and c.primary_challenge is not null then
      update app.training_weeks t set status = 'published', published_at = coalesce(t.published_at, now()), updated_at = now(),
             behavior = coalesce(nullif(btrim(t.behavior), ''), (select x.attrs->>'conducta' from app.formation_concepts x
                          where x.organization_id = p_organization_id and x.kind = v_kind and x.code = t.primary_challenge))
       where t.id = c.week_id returning * into v_new;
    else
      v_sig := private.formation_sugiere_reto(p_organization_id, c.id, p_week_start);
      continue when v_sig is null;
      insert into app.training_weeks(organization_id, category_id, week_start, primary_challenge, behavior, status, published_at)
      values (p_organization_id, c.id, p_week_start, v_sig,
              (select x.attrs->>'conducta' from app.formation_concepts x
                where x.organization_id = p_organization_id and x.kind = v_kind and x.code = v_sig),
              'published', now())
      on conflict (organization_id, category_id, week_start) do nothing
      returning * into v_new;
      continue when v_new.id is null;
    end if;
    insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload, actor_user_id)
    values (p_organization_id, 'TrainingWeekChanged', 'training_week', v_new.id, jsonb_build_object(
      'action', 'automatica', 'categoryId', c.id, 'category', c.name, 'weekStart', v_new.week_start, 'before', null,
      'after', jsonb_build_object('primary', v_new.primary_challenge, 'secondary', v_new.secondary_challenge,
        'behavior', v_new.behavior, 'status', v_new.status)), null);
    v_n := v_n + 1;
    v_txt := v_txt || case when v_txt = '' then '' else ', ' end || c.name || ': '
      || coalesce((select x.name from app.formation_concepts x where x.organization_id = p_organization_id
                    and x.kind = v_kind and x.code = v_new.primary_challenge), v_new.primary_challenge);
  end loop;
  if v_n > 0 then
    for u in select * from private.formation_directors(p_organization_id) loop
      perform private.formation_notify(p_organization_id, 'publicar_auto', p_week_start, u, 'Semana Tanner publicada en automático',
        'No se publicó a tiempo y TannerOS puso el Reto que sigue. ' || v_txt || '. Puedes cambiarlo en Formación.', '/formacion/');
    end loop;
  end if;
  return v_n;
end $$;

-- La historia por categoría, para que Dirección vea el ciclo antes de tocar.
create or replace function private.query_reto_cycle(p_organization_id uuid, p_week_start date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.has_module_access(p_organization_id, 'formacion_direccion', false) then raise exception 'Not authorized'; end if;
  return jsonb_build_object('weekStart', p_week_start, 'categories', coalesce((select jsonb_agg(jsonb_build_object(
      'categoryId', cat.id,
      'repetir', private.formation_repetir(p_organization_id, cat.id, p_week_start),
      'weeks', coalesce((select jsonb_agg(jsonb_build_object('weekStart', t.week_start, 'primary', t.primary_challenge, 'status', t.status) order by t.week_start)
                 from app.training_weeks t where t.organization_id = p_organization_id and t.category_id = cat.id
                   and t.removed_at is null and t.primary_challenge is not null), '[]'::jsonb)) order by cat.sort_order)
    from app.categories cat where cat.organization_id = p_organization_id and cat.status = 'active'), '[]'::jsonb));
end $$;
create or replace function public.v2_reto_cycle(organization_id uuid, week_start date)
returns jsonb language sql stable security definer set search_path = ''
as $$ select private.query_reto_cycle(organization_id, week_start) $$;

-- Calendario interno: qué entrena cada categoría, semana por semana. Sólo lo
-- publicado, sólo personal con acceso al calendario.
create or replace function private.query_calendar_retos(p_organization_id uuid, p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.has_module_access(p_organization_id, 'calendar', false) then raise exception 'Not authorized'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'weekStart', r.week_start, 'categoryId', r.category_id, 'category', r.category, 'code', r.primary_challenge,
      'name', coalesce(x.name, r.primary_challenge), 'baby', r.kind = 'mundo_baby', 'behavior', r.behavior,
      'ciclo', (r.n - 1) / 12 + 1, 'semana', (r.n - 1) % 12 + 1) order by r.week_start, r.sort_order)
    from (select t.week_start, t.category_id, cat.name as category, cat.sort_order, t.primary_challenge, t.behavior, t.status,
                 private.formation_kind_of(p_organization_id, cat.id) as kind,
                 row_number() over (partition by t.category_id order by t.week_start) as n
          from app.training_weeks t join app.categories cat on cat.id = t.category_id and cat.status = 'active'
          where t.organization_id = p_organization_id and t.removed_at is null and t.primary_challenge is not null) r
    left join app.formation_concepts x on x.organization_id = p_organization_id and x.kind = r.kind and x.code = r.primary_challenge
    where r.status = 'published' and r.week_start between p_from - 6 and p_to), '[]'::jsonb);
end $$;
create or replace function public.v2_calendar_retos(organization_id uuid, from_date date, to_date date)
returns jsonb language sql stable security definer set search_path = ''
as $$ select private.query_calendar_retos(organization_id, from_date, to_date) $$;

revoke all on function private.formation_kind_of(uuid, uuid) from public, anon, authenticated;
revoke all on function private.formation_ciclo(uuid, uuid, date) from public, anon, authenticated;
revoke all on function private.formation_reto_motivo(uuid, uuid, date, text) from public, anon, authenticated;
revoke all on function private.formation_repetir(uuid, uuid, date) from public, anon, authenticated;
revoke all on function private.formation_sugiere_reto(uuid, uuid, date) from public, anon, authenticated;
revoke all on function private.training_weeks_ciclo() from public, anon, authenticated;
revoke all on function private.query_reto_cycle(uuid, date) from public, anon, authenticated;
revoke all on function private.query_calendar_retos(uuid, date, date) from public, anon, authenticated;
revoke all on function public.v2_reto_cycle(uuid, date) from public, anon;
revoke all on function public.v2_calendar_retos(uuid, date, date) from public, anon;
grant execute on function public.v2_reto_cycle(uuid, date) to authenticated;
grant execute on function public.v2_calendar_retos(uuid, date, date) to authenticated;
;
