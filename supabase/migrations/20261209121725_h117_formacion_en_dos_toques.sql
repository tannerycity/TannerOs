-- h117 · Formación en dos toques (09/12/2026)
--
-- Presidencia, después de planear con Dirección Deportiva y los Formadores:
-- "esa pantalla tiene un chingo de botones... necesitamos que en 2 clics la
-- gente sepa cómo hacerlo". Se decidió: la app PROPONE y la persona CONFIRMA.
--
--   1. Conducta sugerida por Reto (y por mundo Baby): "qué queremos ver en la
--      cancha" ya viene escrito. Dirección la acepta o la cambia; cada cambio
--      queda en el historial como siempre (v2_training_week_history).
--      El piloto automático de la Semana Tanner (h90) la usa cuando publica solo.
--   2. Recordatorio un día antes: a Dirección antes de publicar y al Formador
--      antes del corte ("profe, dale clic aquí"). Se suma al aviso de
--      avisoHorasAntes que ya existía.
--   3. Piloto automático de las sesiones: pasado el corte del domingo, cada
--      sesión que viene y que el Formador no confirmó queda LISTA con las
--      jugadas recomendadas del Reto (mismo criterio que /v2/formacion/motor.js),
--      para que ninguna familia vea una semana vacía. Si el Formador ya había
--      elegido algo, se respeta lo suyo.
--
-- No cambia el Bono TannerOS: la foto del corte se toma ANTES del piloto y
-- sólo cuenta lo listo a tiempo (ready_at <= corte). Una sesión armada en
-- automático queda marcada (session_plans.auto_planned) y no cuenta como
-- cumplida.

-- ===== 1. Conducta sugerida =====
-- La misma lista vive en /v2/formacion/guia-retos.js (CONDUCTA_SUGERIDA);
-- scripts/qa-guia-retos.mjs revisa que digan lo mismo.
update app.formation_concepts fc
   set attrs = fc.attrs || jsonb_build_object('conducta', x.conducta), updated_at = now()
  from (values
    ('reto', 'balon', 'Que lleven, paren y pasen la pelota con control'),
    ('reto', '1v1', 'Que se atrevan a encarar'),
    ('reto', 'jugar_juntos', 'Que ofrezcan ayuda y busquen al compañero libre'),
    ('reto', 'cancha', 'Que encuentren espacios y se muevan para participar'),
    ('reto', 'ventaja', 'Que vean y aprovechen cuando la jugada está a su favor'),
    ('reto', 'avanzar', 'Que superen rivales o líneas y se acerquen al gol'),
    ('reto', 'gol', 'Que busquen el remate y sigan los rebotes'),
    ('reto', 'defender', 'Que dificulten el avance y recuperen la pelota'),
    ('reto', 'reaccionar', 'Que cambien de atacar a defender sin quedarse parados'),
    ('mundo_baby', 'movimiento', 'Que corran, frenen y cambien de dirección jugando'),
    ('mundo_baby', 'balon', 'Que lleven su pelota cerca y la hagan ir donde quieren'),
    ('mundo_baby', 'juego', 'Que jueguen y se diviertan compartiendo la pelota'),
    ('mundo_baby', 'convivencia', 'Que esperen su turno y animen a sus compañeros')
  ) as x(kind, code, conducta)
 where fc.kind = x.kind and fc.code = x.code and not (fc.attrs ? 'conducta');

-- La Semana publicada sola (h90) ahora lleva su conducta sugerida.
create or replace function private.formation_autopilot(p_organization_id uuid, p_week_start date)
returns integer
language plpgsql security definer set search_path to ''
as $$
declare c record; v_kind text; v_ult text; v_sig text; v_n integer := 0; v_txt text := ''; v_new app.training_weeks%rowtype; u uuid;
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
    if c.week_id is not null and c.primary_challenge is not null then
      -- Borrador de Dirección: se publica tal cual (si no dijo qué quiere ver, va la sugerida).
      update app.training_weeks t set status = 'published', published_at = coalesce(t.published_at, now()), updated_at = now(),
             behavior = coalesce(nullif(btrim(t.behavior), ''), (select x.attrs->>'conducta' from app.formation_concepts x
                          where x.organization_id = p_organization_id and x.kind = v_kind and x.code = t.primary_challenge))
       where t.id = c.week_id returning * into v_new;
    else
      select t.primary_challenge into v_ult from app.training_weeks t
       where t.organization_id = p_organization_id and t.category_id = c.id and t.status = 'published'
         and t.removed_at is null and t.week_start < p_week_start
       order by t.week_start desc limit 1;
      select x.code into v_sig from app.formation_concepts x
       where x.organization_id = p_organization_id and x.kind = v_kind and coalesce(x.active, true)
         and x.sort_order > coalesce((select y.sort_order from app.formation_concepts y
               where y.organization_id = p_organization_id and y.kind = v_kind and y.code = v_ult), -1)
       order by x.sort_order limit 1;
      if v_sig is null then
        select x.code into v_sig from app.formation_concepts x
         where x.organization_id = p_organization_id and x.kind = v_kind and coalesce(x.active, true)
         order by x.sort_order limit 1;
      end if;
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
revoke all on function private.formation_autopilot(uuid, date) from public, anon, authenticated;

-- ===== 3. Piloto automático de las sesiones =====
alter table app.session_plans add column if not exists auto_planned boolean not null default false;
comment on column app.session_plans.auto_planned is
  'h117: la dejó lista TannerOS después del corte porque el Formador no la confirmó. No cuenta para el Bono.';

-- El nivel de la escalera que toca (igual que nivelObjetivo en motor.js):
-- las primeras sesiones de la semana empiezan abajo y las últimas suben.
create or replace function private.formation_target_level(p_index int, p_total int, p_escalon int)
returns text language sql immutable set search_path = '' as $$
  select (array['sin_rival','con_rival','con_decision','en_juego'])[1 + least(3,
    case when greatest(p_total, 1) = 1 then 1
         else round(least(p_index, p_total - 1)::numeric / (p_total - 1) * 2)::int end + p_escalon)]
$$;
revoke all on function private.formation_target_level(int, int, int) from public, anon, authenticated;

create or replace function private.formation_session_autopilot(p_organization_id uuid, p_week_start date)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_hoy date := (now() at time zone (private.formation_settings(p_organization_id)->>'tz'))::date;
  s record; w app.training_weeks%rowtype; v_plan app.session_plans%rowtype; v_baby boolean; v_min int;
  v_blocks jsonb; b jsonb; v_pos int; v_task uuid; v_used uuid[]; v_n int := 0; r record;
begin
  for s in
    select ss.*, cat.stage,
           row_number() over (partition by ss.category_id order by ss.starts_at) - 1 as idx,
           count(*) over (partition by ss.category_id) as total
      from app.sessions ss join app.categories cat on cat.id = ss.category_id
     where ss.organization_id = p_organization_id and ss.origin in ('horario','sesion_extra') and ss.status = 'scheduled'
       and ss.planned_date between p_week_start and p_week_start + 6
     order by ss.category_id, ss.starts_at
  loop
    continue when s.planned_date < v_hoy or s.starts_at is null or s.ends_at is null;
    select * into v_plan from app.session_plans where session_id = s.id;
    continue when v_plan.id is not null and v_plan.status = 'ready';
    select * into w from app.training_weeks t where t.organization_id = p_organization_id and t.category_id = s.category_id
       and t.week_start = p_week_start and t.status = 'published' and t.removed_at is null;
    -- Sin Reto publicado y sin objetivo del Formador no hay qué proponer.
    continue when w.primary_challenge is null and nullif(btrim(v_plan.objective), '') is null;

    if v_plan.id is null then
      insert into app.session_plans(organization_id, session_id, challenge, objective)
      values (p_organization_id, s.id, w.primary_challenge, null) returning * into v_plan;
    end if;

    -- Lo que el Formador ya eligió se respeta; si no eligió nada, van las recomendadas.
    if not exists (select 1 from app.session_plan_items i where i.plan_id = v_plan.id) then
      v_baby := coalesce(s.stage, '') like 'baby%';
      v_min := extract(epoch from (s.ends_at - s.starts_at))::int / 60;
      v_blocks := case
        when v_baby then '[{"k":"llegada","t":"Llegada activa con balón"},{"k":"tarea","e":0},{"k":"jugar","t":"Partiditos 1v1, 2v2 o 3v3"}]'
        when v_min >= 75 then '[{"k":"calentar","t":"Calentamiento con balón"},{"k":"tarea1","e":0},{"k":"tarea2","e":1},{"k":"jugar","t":"Juego libre"}]'
        else '[{"k":"calentar","t":"Calentamiento con balón"},{"k":"tarea","e":0},{"k":"jugar","t":"Juego libre"}]' end::jsonb;
      -- Lo ya usado esa semana en la categoría baja (como "usos" en el motor).
      select coalesce(array_agg(i.task_id) filter (where i.task_id is not null), '{}') into v_used
        from app.session_plan_items i join app.session_plans sp on sp.id = i.plan_id join app.sessions x on x.id = sp.session_id
       where x.organization_id = p_organization_id and x.category_id = s.category_id
         and x.planned_date between p_week_start and p_week_start + 6;
      v_pos := 0;
      for b in select * from jsonb_array_elements(v_blocks) loop
        v_pos := v_pos + 1;
        if b ? 't' then
          insert into app.session_plan_items(organization_id, plan_id, position, block, custom_text)
          values (p_organization_id, v_plan.id, v_pos, b->>'k', b->>'t');
          continue;
        end if;
        select t.id into v_task from app.training_tasks t
         where t.organization_id = p_organization_id and t.status = 'oficial'
           and t.bank = case when v_baby then 'baby' else 'tanner' end
           and (w.primary_challenge is null or t.primary_concept = w.primary_challenge)
           and (cardinality(t.stages) = 0 or s.stage is null or s.stage = any(t.stages))
         order by (not v_baby and t.level = private.formation_target_level(s.idx::int, s.total::int, (b->>'e')::int)) desc,
                  (select count(*) from unnest(v_used) u where u = t.id), t.code
         limit 1;
        if v_task is null then
          insert into app.session_plan_items(organization_id, plan_id, position, block, custom_text)
          values (p_organization_id, v_plan.id, v_pos, b->>'k', coalesce(nullif(btrim(w.behavior), ''), 'Juego del Reto de la semana'));
        else
          insert into app.session_plan_items(organization_id, plan_id, position, block, task_id)
          values (p_organization_id, v_plan.id, v_pos, b->>'k', v_task);
          v_used := v_used || v_task;
        end if;
      end loop;
    end if;

    update app.session_plans set status = 'ready', ready_at = now(), ready_by = null, auto_planned = true,
           challenge = coalesce(challenge, w.primary_challenge), updated_at = now()
     where id = v_plan.id;
    insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload, actor_user_id)
    values (p_organization_id, 'SessionPlanSaved', 'session', s.id, jsonb_build_object('status', 'ready', 'auto', true), null);
    v_n := v_n + 1;
  end loop;

  -- A cada Formador, un aviso: qué se armó solo y que lo puede cambiar.
  for r in select ss.responsible_user_id uid, count(*) n
             from app.sessions ss join app.session_plans sp on sp.session_id = ss.id
            where ss.organization_id = p_organization_id and sp.auto_planned and ss.responsible_user_id is not null
              and ss.planned_date between p_week_start and p_week_start + 6
            group by 1 loop
    perform private.formation_notify(p_organization_id, 'planeada_auto', p_week_start, r.uid, 'Tu semana se armó sola',
      r.n || case when r.n = 1 then ' sesión quedó' else ' sesiones quedaron' end
      || ' con las jugadas recomendadas del Reto. Si quieres, cámbialas en Formación.', '/formacion/');
  end loop;
  return v_n;
end $$;
revoke all on function private.formation_session_autopilot(uuid, date) from public, anon, authenticated;

-- ===== 2. Recordatorios y el ciclo =====
-- Igual que h90, más: aviso un día antes (Dirección y Formador) y, después de
-- tomar la foto del corte, el piloto de sesiones.
create or replace function private.run_formation_cycle()
returns void language plpgsql security definer set search_path = '' as $$
declare
  o record; s jsonb; v_now timestamptz := now(); v_next date; v_pub timestamptz; v_cut timestamptz;
  v_horas int; v_faltan text; v_hoy date; u uuid; r record;
begin
  for o in select org.id from public.organizations org where coalesce(org.settings->'formacion'->>'inicio', '') <> '' loop
    begin
      s := private.formation_settings(o.id);
      v_hoy := (v_now at time zone (s->>'tz'))::date;
      v_horas := coalesce((s->>'avisoHorasAntes')::int, 4);
      -- La semana que se está planeando: el próximo lunes.
      v_next := v_hoy + (8 - extract(isodow from v_hoy)::int);
      perform private.sync_sessions_from_schedule(o.id, v_hoy, v_hoy + 14);

      if v_next >= (s->>'inicio')::date then
        -- Dirección: Semana sin publicar.
        v_pub := private.formation_deadline(o.id, v_next, 'publicacion');
        if v_now >= v_pub then perform private.formation_autopilot(o.id, v_next); end if;
        select string_agg(c.name, ', ' order by c.sort_order) into v_faltan
        from app.categories c
        where c.organization_id = o.id and c.status = 'active'
          and private.category_schedule_at(o.id, c.id, v_next) is not null
          and not exists (select 1 from app.training_weeks w where w.category_id = c.id and w.week_start = v_next and w.status = 'published');
        if v_faltan is not null then
          for u in select * from private.formation_directors(o.id) loop
            if v_now >= v_pub - interval '24 hours' and v_now < v_pub - make_interval(hours => v_horas) then
              perform private.formation_notify(o.id, 'publicar_manana', v_next, u, 'Tu Semana Tanner ya viene armada',
                'Falta publicar: ' || v_faltan || '. Ábrela y dale Publicar: un toque. Límite: '
                || to_char(v_pub at time zone (s->>'tz'), 'HH24:MI') || '.', '/formacion/');
            elsif v_now >= v_pub - make_interval(hours => v_horas) and v_now < v_pub then
              perform private.formation_notify(o.id, 'publicar_pronto', v_next, u, 'Semana Tanner por publicar',
                'Falta publicar: ' || v_faltan || '. Límite: viernes ' || to_char(v_pub at time zone (s->>'tz'), 'HH24:MI') || '.', '/formacion/');
            elsif v_now >= v_pub then
              perform private.formation_notify(o.id, 'publicar_vencido', v_next, u, 'No has publicado la Semana Tanner',
                'Siguen sin publicar: ' || v_faltan || '. Los Formadores planean con su propio objetivo.', '/formacion/');
            end if;
          end loop;
        end if;

        -- Formadores: sesiones pendientes antes del corte.
        v_cut := private.formation_deadline(o.id, v_next, 'corte');
        if v_now >= v_cut - interval '24 hours' and v_now < v_cut then
          for r in select ss.responsible_user_id uid, count(*) pendientes
                   from app.sessions ss left join app.session_plans sp on sp.session_id = ss.id
                   where ss.organization_id = o.id and ss.origin in ('horario','sesion_extra') and ss.status = 'scheduled'
                     and ss.planned_date between v_next and v_next + 6 and ss.responsible_user_id is not null
                     and coalesce(sp.status, 'draft') <> 'ready'
                   group by 1 loop
            if v_now < v_cut - make_interval(hours => v_horas) then
              perform private.formation_notify(o.id, 'planear_manana', v_next, r.uid, 'Profe, tu semana ya viene armada',
                r.pendientes || case when r.pendientes = 1 then ' sesión' else ' sesiones' end
                || ' con su jugada recomendada. Ábrela y dale Confirmar: un toque. Corte: '
                || to_char(v_cut at time zone (s->>'tz'), 'DD/MM HH24:MI') || '.', '/formacion/');
            else
              perform private.formation_notify(o.id, 'planear_pronto', v_next, r.uid, 'Próxima semana sin terminar',
                r.pendientes || case when r.pendientes = 1 then ' sesión pendiente' else ' sesiones pendientes' end
                || '. El corte es hoy a las ' || to_char(v_cut at time zone (s->>'tz'), 'HH24:MI') || '.', '/formacion/');
            end if;
          end loop;
        end if;
      end if;

      -- Cortes vencidos que aún no tienen foto (incluye el de esta semana si ya pasó).
      for r in select w::date wk from generate_series(v_next - 14, v_next, interval '7 days') w loop
        if v_now >= private.formation_deadline(o.id, r.wk, 'corte')
           and not exists (select 1 from app.planning_cutoffs c where c.organization_id = o.id and c.week_start = r.wk) then
          perform private.take_planning_cutoff(o.id, r.wk);
        end if;
      end loop;

      -- h117 · Ya con la foto tomada: lo que nadie confirmó queda con la propuesta.
      -- La semana en curso y la que viene (si su corte ya pasó).
      for r in select w::date wk from generate_series(v_next - 7, v_next, interval '7 days') w loop
        if r.wk >= (s->>'inicio')::date and v_now >= private.formation_deadline(o.id, r.wk, 'corte') then
          perform private.formation_session_autopilot(o.id, r.wk);
        end if;
      end loop;
    exception when others then
      raise warning 'run_formation_cycle %: %', o.id, sqlerrm;
    end;
  end loop;
end $$;
revoke all on function private.run_formation_cycle() from public, anon, authenticated;
;
