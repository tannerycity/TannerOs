-- h154 · Las familias ven la temporada (23/12/2026)
--
-- Temporadas, parte 3 (misión Fútbol Curtido §9): en "Esta semana
-- aprendemos" la familia ve en qué temporada va su Tanner (Clausura 2027 ·
-- semana 3 de 24), cuándo es la Copa / Festival Baby, y cada valoración dice
-- si fue la inicial o la final de la temporada.
--
--   · private.portal_season: sólo nombre, fechas y en qué semana va. Nada de
--     la base, motivos de cambio ni datos de otras familias.
--   · v2_portal_week agrega 'season' a lo que ya devolvía; lo demás, igual.

-- "Siempre la siguiente" (Presidencia, 23/12/2026): la temporada vigente o,
-- si cae en un hueco entre temporadas, la que sigue. Para Tanner por Tanner,
-- portal y quien necesite "¿en qué temporada cuenta esto?".
create or replace function private.season_current_or_next(p_organization_id uuid, p_date date)
returns app.seasons
language sql stable security definer set search_path to ''
as $$
  select s.* from app.seasons s
   where s.organization_id = p_organization_id and s.status <> 'archived' and s.metadata ? 'tipo' and s.ends_on >= p_date
   order by (s.starts_on <= p_date) desc, s.starts_on limit 1 $$;
revoke all on function private.season_current_or_next(uuid, date) from public, anon, authenticated;

create or replace function private.portal_season(p_organization_id uuid, p_date date, p_baby boolean)
returns jsonb
language plpgsql stable security definer set search_path to ''
as $$
declare v_t app.seasons; v_lunes date := p_date - (extract(isodow from p_date)::int - 1); v_sem int; v_tot int; v_fase text; v_copa jsonb;
begin
  v_t := private.season_current_or_next(p_organization_id, p_date);
  if v_t.id is null then return null; end if;
  select count(*) filter (where d <= v_lunes), count(*) into v_sem, v_tot from private.season_training_weeks(v_t) d;
  v_fase := case when p_date < v_t.starts_on then 'proxima'
                 when v_lunes >= v_t.ends_on - 13 then 'cierre'
                 when coalesce(v_t.metadata->'pausas', '[]'::jsonb) ? to_char(v_lunes, 'YYYY-MM-DD') then 'pausa'
                 when v_sem <= 12 then 'vuelta1' else 'vuelta2' end;
  select jsonb_build_object('name', co.name, 'startsOn', co.starts_on) into v_copa
    from app.competitions co where co.organization_id = p_organization_id and co.status not in ('cancelled', 'archived')
     and co.starts_on between v_t.starts_on and v_t.ends_on and (co.season_id is null or co.season_id = v_t.id)
   order by co.starts_on desc limit 1;
  return jsonb_build_object('name', v_t.name, 'tipo', v_t.metadata->>'tipo', 'startsOn', v_t.starts_on, 'endsOn', v_t.ends_on,
    'cierreDesde', v_t.ends_on - 13, 'cierre', case when p_baby then 'Festival Baby' else 'Copa' end, 'copa', v_copa,
    'semana', case when v_fase in ('vuelta1', 'vuelta2', 'pausa') then v_sem end, 'semanas', v_tot, 'fase', v_fase,
    -- Para ponerle nombre a cada valoración (inicial / final).
    'list', coalesce((select jsonb_agg(jsonb_build_object('name', s.name, 'startsOn', s.starts_on, 'endsOn', s.ends_on) order by s.starts_on)
                        from app.seasons s where s.organization_id = p_organization_id and s.metadata ? 'tipo' and s.status <> 'archived'
                         and s.starts_on <= p_date + 200), '[]'::jsonb));
end $$;
revoke all on function private.portal_season(uuid, date, boolean) from public, anon, authenticated;

create or replace function public.v2_portal_week(player_id uuid)
returns jsonb
language plpgsql stable security definer set search_path to ''
as $function$
declare v_org uuid; v_cat app.categories%rowtype; v_hoy date := private.hoy_mx(); v_lunes date; w record; v_obj text;
        v_baby boolean; v_kind text; v_next jsonb; v_last jsonb; v_prev record; v_si int; v_av int; v_tn int; v_res text; v_season jsonb;
begin
  if not private.portal_owns_player(v2_portal_week.player_id) then raise exception 'Not authorized'; end if;
  select p.organization_id into v_org from app.players p where p.id = v2_portal_week.player_id;
  select c.* into v_cat from app.player_enrollments e join app.categories c on c.id = e.category_id
   where e.player_id = v2_portal_week.player_id and e.status = 'active' and e.starts_on <= v_hoy and (e.ends_on is null or e.ends_on >= v_hoy)
   order by e.starts_on desc limit 1;
  if v_cat.id is null then return null; end if;
  v_lunes := v_hoy - (extract(isodow from v_hoy)::int - 1);
  v_baby := coalesce(v_cat.stage, '') like 'baby%';
  v_kind := case when v_baby then 'mundo_baby' else 'reto' end;
  v_season := private.portal_season(v_org, v_hoy, v_baby);

  -- Lo que viene: sólo semanas publicadas.
  select coalesce(jsonb_agg(jsonb_build_object('weekStart', x.week_start, 'code', x.primary_challenge, 'name', x.name) order by x.week_start), '[]'::jsonb)
    into v_next
    from (select tw.week_start, tw.primary_challenge,
                 (select fc.name from app.formation_concepts fc
                   where fc.organization_id = v_org and fc.code = tw.primary_challenge and fc.kind in ('reto', 'mundo_baby')
                   order by (fc.kind = v_kind) desc limit 1) as name
            from app.training_weeks tw
           where tw.organization_id = v_org and tw.category_id = v_cat.id and tw.week_start > v_lunes
             and tw.status = 'published' and tw.removed_at is null and tw.primary_challenge is not null
           order by tw.week_start limit 3) x
   where x.name is not null;

  -- Cómo nos fue: la semana publicada anterior a ésta y sus cierres.
  select tw.week_start, tw.primary_challenge into v_prev from app.training_weeks tw
   where tw.organization_id = v_org and tw.category_id = v_cat.id and tw.week_start < v_lunes
     and tw.status = 'published' and tw.removed_at is null and tw.primary_challenge is not null
   order by tw.week_start desc limit 1;
  if v_prev.week_start is not null and v_prev.week_start >= v_lunes - 7 then
    select count(*) filter (where s.closure = 'si'), count(*) filter (where s.closure = 'a_veces'), count(*) filter (where s.closure = 'todavia_no')
      into v_si, v_av, v_tn
      from app.sessions s
     where s.organization_id = v_org and s.category_id = v_cat.id and s.closure is not null and s.status <> 'cancelled'
       and (s.starts_at at time zone (private.formation_settings(v_org)->>'tz'))::date >= v_prev.week_start
       and (s.starts_at at time zone (private.formation_settings(v_org)->>'tz'))::date < v_prev.week_start + 7;
    if v_si + v_av + v_tn > 0 then
      -- Misma regla que formation_repetir: "todavía no" sólo si es mayoría.
      v_res := case when v_tn * 2 > v_si + v_av + v_tn then 'todavia_no'
                    when v_si * 2 > v_si + v_av + v_tn then 'si'
                    else 'a_veces' end;
      v_last := jsonb_build_object('weekStart', v_prev.week_start, 'code', v_prev.primary_challenge,
        'name', (select fc.name from app.formation_concepts fc
                  where fc.organization_id = v_org and fc.code = v_prev.primary_challenge and fc.kind in ('reto', 'mundo_baby')
                  order by (fc.kind = v_kind) desc limit 1),
        'result', v_res);
    end if;
  end if;

  select tw.primary_challenge, tw.secondary_challenge, tw.behavior into w from app.training_weeks tw
   where tw.organization_id = v_org and tw.category_id = v_cat.id and tw.week_start = v_lunes and tw.status = 'published' and tw.removed_at is null;
  if v_last is not null then
    v_last := v_last || jsonb_build_object('repeats', w.primary_challenge is not null and w.primary_challenge = v_last->>'code');
  end if;

  if w.primary_challenge is null then
    -- h90 · D: el objetivo que el Formador confirmó en una sesión de esta semana.
    select nullif(btrim(sp.objective), '') into v_obj
      from app.sessions s join app.session_plans sp on sp.session_id = s.id
     where s.organization_id = v_org and s.category_id = v_cat.id and s.status <> 'cancelled'
       and s.planned_date between v_lunes and v_lunes + 6
       and sp.status = 'ready' and nullif(btrim(sp.objective), '') is not null
     order by s.planned_date, s.starts_at limit 1;
    if v_obj is null and jsonb_array_length(v_next) = 0 and v_last is null then return null; end if;
    return jsonb_build_object('category', v_cat.name, 'baby', v_baby, 'weekStart', v_lunes,
      'primary', null, 'behavior', null, 'objective', v_obj, 'next', v_next, 'lastWeek', v_last, 'season', v_season);
  end if;
  return jsonb_build_object('category', v_cat.name, 'baby', v_baby, 'weekStart', v_lunes,
    'primary', (select jsonb_build_object('code', fc.code, 'name', fc.name, 'question', fc.question, 'phrase', fc.phrase) from app.formation_concepts fc
                 where fc.organization_id = v_org and fc.code = w.primary_challenge and fc.kind in ('reto', 'mundo_baby')
                 order by (fc.kind = v_kind) desc limit 1),
    'behavior', w.behavior, 'next', v_next, 'lastWeek', v_last, 'season', v_season);
end $function$;

-- Siempre hay temporada (Presidencia, 23/12/2026: "todo que regrese siempre a
-- temporada... pero que sí mande un mensaje, un recordatorio para
-- Presidencia y para el director deportivo").
--
--   · Cada día se revisa que exista la temporada que sigue. ~7 meses antes de
--     que arranque, se crea sola: Clausura del primer lunes de enero al
--     domingo antes del Apertura; Apertura del primer lunes de julio al
--     domingo antes del Clausura siguiente. Misma base que la última de su
--     tipo, sin pausas. Nunca se duplica (organización + código).
--   · Al crearse, aviso a Presidencia y a Dirección Deportiva.
--   · Si faltan 14 días para que arranque y no tiene ni una semana
--     publicada: "Falta publicar la base" (una sola vez por temporada).

create or replace function private.first_monday(p_year int, p_month int)
returns date language sql immutable set search_path to '' as $$
  select d from (select make_date(p_year, p_month, 1) + i as d from generate_series(0, 6) i) x where extract(isodow from d) = 1 $$;
revoke all on function private.first_monday(int, int) from public, anon, authenticated;

-- Presidencia y Dirección Deportiva (sin repetir).
create or replace function private.season_owners(p_organization_id uuid)
returns setof uuid language sql stable security definer set search_path to '' as $$
  select d from private.formation_directors(p_organization_id) d
  union
  select m.user_id from public.organization_memberships m
   where m.organization_id = p_organization_id and m.active and m.role = 'Presidencia' $$;
revoke all on function private.season_owners(uuid) from public, anon, authenticated;

create or replace function private.run_season_upkeep()
returns jsonb
language plpgsql security definer set search_path to ''
as $$
declare v_hoy date := private.hoy_mx(); o record; v_last app.seasons; v_tipo text; v_year int; v_desde date; v_hasta date;
  v_code text; v_name text; v_base jsonb; v_new app.seasons; u uuid; v_n int := 0; v_av int := 0; v_s record;
begin
  -- Sólo clubes que ya trabajan por temporada (publicaron una base); los demos no reciben avisos.
  for o in select distinct s.organization_id from app.seasons s where s.metadata ? 'tipo' and s.status <> 'archived'
             and exists (select 1 from app.domain_events e where e.organization_id = s.organization_id and e.event_type = 'SeasonBasePublished') loop
    -- 1) La que sigue: tras la última temporada del club.
    select * into v_last from app.seasons s where s.organization_id = o.organization_id and s.metadata ? 'tipo' and s.status <> 'archived'
     order by s.starts_on desc limit 1;
    v_desde := v_last.ends_on + 1;
    if v_desde <= v_hoy + 210 then
      v_tipo := case when v_last.metadata->>'tipo' = 'clausura' then 'apertura' else 'clausura' end;
      v_year := extract(year from v_desde + 6)::int;
      v_hasta := case when v_tipo = 'clausura' then private.first_monday(v_year, 7) - 1 else private.first_monday(v_year + 1, 1) - 1 end;
      v_code := v_tipo || '-' || v_year;
      v_name := initcap(v_tipo) || ' ' || v_year;
      select s.metadata->'base' into v_base from app.seasons s where s.organization_id = o.organization_id and s.metadata->>'tipo' = v_tipo
       and s.metadata ? 'base' order by s.starts_on desc limit 1;
      v_base := coalesce(v_base, v_last.metadata->'base');
      insert into app.seasons(organization_id, code, name, starts_on, ends_on, status, is_default, metadata)
      values (o.organization_id, v_code, v_name, v_desde, v_hasta, 'planned', false,
              jsonb_build_object('tipo', v_tipo, 'semanas', ((v_hasta - v_desde + 1) / 7), 'pausas', '[]'::jsonb, 'base', v_base, 'auto', true))
      on conflict (organization_id, code) do nothing
      returning * into v_new;
      if v_new.id is not null then
        v_n := v_n + 1;
        for u in select x from private.season_owners(o.organization_id) x loop
          perform private.formation_notify(o.organization_id, 'temporada_nueva', v_new.starts_on, u,
            'Ya está el ' || v_new.name,
            'Se creó solo, del ' || to_char(v_new.starts_on, 'DD/MM/YYYY') || ' al ' || to_char(v_new.ends_on, 'DD/MM/YYYY') ||
            ', con la misma base del último ' || initcap(v_tipo) || '. Revisa fechas y publica la base.',
            '/formacion/?tab=temporada');
        end loop;
      end if;
    end if;
    -- 2) Arranca en 14 días o menos y no tiene ni una semana publicada.
    for v_s in select t.* from app.seasons t where t.organization_id = o.organization_id and t.metadata ? 'tipo' and t.status <> 'archived'
               and t.starts_on between v_hoy and v_hoy + 14
               and not exists (select 1 from app.training_weeks w where w.organization_id = t.organization_id and w.status = 'published'
                                 and w.removed_at is null and w.week_start between t.starts_on and t.ends_on) loop
      for u in select x from private.season_owners(o.organization_id) x loop
        perform private.formation_notify(o.organization_id, 'temporada_sin_base', v_s.starts_on, u,
          'Falta publicar la base del ' || v_s.name,
          'Arranca el ' || to_char(v_s.starts_on, 'DD/MM/YYYY') || ' y todavía no tiene Retos publicados. Es un toque en Formación → Temporada.',
          '/formacion/?tab=temporada');
        v_av := v_av + 1;
      end loop;
    end loop;
  end loop;
  return jsonb_build_object('creadas', v_n, 'avisos', v_av);
end $$;
revoke all on function private.run_season_upkeep() from public, anon, authenticated;

select cron.schedule('tanneros-temporadas', '19 14 * * *', 'select private.run_season_upkeep();')
 where not exists (select 1 from cron.job where jobname = 'tanneros-temporadas');
;
