-- R2 · Planificación anual · Fase B: la carga 2027 (29/12/2026)
--
-- Presidencia (roadmap institucional): temporadas, evaluaciones, eventos,
-- suspensiones, campañas, fechas límite y pendientes del año 2027, cargados UNA
-- vez sobre lo que ya existe:
--   · Temporadas: las mismas filas de app.seasons, con las fechas oficiales
--     (Clausura 4 ene–30 jun, Apertura 1 jul–31 dic) y sus evaluaciones.
--   · Eventos, evaluaciones y campañas: app.club_events con series_key, así
--     que repetir esta carga no duplica nada. Entran OCULTOS para familias:
--     Presidencia los revisa y los publica.
--   · Suspensiones: app.schedule_exceptions (la misma cancelación del
--     calendario), sólo si no existe ya una igual.
--   · Pendientes y checklists: app.ideas con source_key (tablero de Marketing).
--   · Becas Apertura: la convocatoria que ya existe en Becas (no un evento
--     aparte), sólo si sigue en borrador.
-- Sólo para el club 'tannery-city-fc'; en otra instalación no hace nada.
--
-- De paso, dos ajustes para que las fechas oficiales no descuadren nada:
--   · Las semanas de Reto cuentan desde el primer LUNES de la temporada
--     (Apertura arranca jueves 1 de julio). Con las fechas de hoy da lo mismo.
--   · La ventana de evaluación usa las fechas cargadas en la temporada; si una
--     temporada no las tiene, sigue el cálculo de siempre.

-- 1) Semanas de entreno: siempre lunes ------------------------------------------
create or replace function private.season_training_weeks(p_season app.seasons)
returns setof date
language sql stable security definer set search_path to ''
as $$
  select d::date from generate_series(
           p_season.starts_on + ((8 - extract(isodow from p_season.starts_on)::int) % 7),
           p_season.ends_on - 14, interval '7 days') d
   where not coalesce(p_season.metadata->'pausas', '[]'::jsonb) ? to_char(d, 'YYYY-MM-DD')
   order by 1 $$;
revoke all on function private.season_training_weeks(app.seasons) from public, anon, authenticated;

-- 2) Evaluación: las fechas de la temporada mandan ------------------------------
create or replace function private.evaluation_window(p_organization_id uuid, p_date date)
returns jsonb
language plpgsql stable security definer set search_path to ''
as $$
declare v_t app.seasons; v_ini_d date; v_ini_h date; v_fin date; v_fin_h date;
begin
  v_t := private.season_at(p_organization_id, p_date);
  if v_t.id is null then
    select * into v_t from app.seasons s where s.organization_id = p_organization_id and s.metadata ? 'tipo'
       and s.status <> 'archived' and s.starts_on > p_date order by s.starts_on limit 1;
  end if;
  if v_t.id is null then return null; end if;
  v_ini_d := coalesce((v_t.metadata #>> '{evaluaciones,inicial,desde}')::date, v_t.starts_on + 21);
  v_ini_h := coalesce((v_t.metadata #>> '{evaluaciones,inicial,hasta}')::date, v_t.starts_on + 34);
  v_fin   := coalesce((v_t.metadata #>> '{evaluaciones,final,desde}')::date, v_t.ends_on - 13);
  v_fin_h := coalesce((v_t.metadata #>> '{evaluaciones,final,hasta}')::date, v_t.ends_on);
  if p_date < v_fin then
    return jsonb_build_object('seasonId', v_t.id, 'season', v_t.name, 'momento', 'inicial', 'nombre', 'Evaluación inicial',
      'desde', v_ini_d, 'hasta', v_ini_h, 'cuentaDesde', v_t.starts_on,
      'abierta', p_date >= v_ini_d, 'atrasada', p_date > v_ini_h, 'final', v_fin);
  end if;
  return jsonb_build_object('seasonId', v_t.id, 'season', v_t.name, 'momento', 'final', 'nombre', 'Evaluación final',
    'desde', v_fin, 'hasta', v_fin_h, 'cuentaDesde', v_fin, 'abierta', true, 'atrasada', p_date > v_fin_h, 'final', v_fin);
end $$;
revoke all on function private.evaluation_window(uuid, date) from public, anon, authenticated;

-- El tablero de temporada enseña las mismas fechas (mismo cambio, en su lugar).
do $$
declare v_def text; v_new text;
begin
  v_def := pg_get_functiondef('private.query_season_board'::regproc);
  v_new := replace(v_def,
    $a$'inicial', jsonb_build_object('desde', v_t.starts_on + 21, 'hasta', v_t.starts_on + 34)$a$,
    $b$'inicial', jsonb_build_object('desde', coalesce((v_t.metadata #>> '{evaluaciones,inicial,desde}')::date, v_t.starts_on + 21), 'hasta', coalesce((v_t.metadata #>> '{evaluaciones,inicial,hasta}')::date, v_t.starts_on + 34))$b$);
  v_new := replace(v_new,
    $a$'final', jsonb_build_object('desde', v_t.ends_on - 13, 'hasta', v_t.ends_on)$a$,
    $b$'final', jsonb_build_object('desde', coalesce((v_t.metadata #>> '{evaluaciones,final,desde}')::date, v_t.ends_on - 13), 'hasta', coalesce((v_t.metadata #>> '{evaluaciones,final,hasta}')::date, v_t.ends_on))$b$);
  if v_new = v_def and position('evaluaciones,inicial' in v_def) = 0 then
    raise exception 'query_season_board cambió: revisar el reemplazo de fechas de evaluación';
  end if;
  if v_new <> v_def then execute v_new; end if;
end $$;

-- 3) La carga 2027 ----------------------------------------------------------------
do $$
declare
  v_org uuid; v_tz text; r record; v_ev uuid; v_cl app.seasons; v_ap app.seasons;
  v_check jsonb := (select jsonb_agg(jsonb_build_object('text', t, 'done', false) order by n) from unnest(array[
    'Actividad y objetivo definidos', 'Fecha, horario y ubicación confirmados', 'Responsable asignado',
    'Presupuesto aprobado (si aplica)', 'Materiales y proveedores identificados', 'Diseños y comunicación preparados',
    'Distribución de tareas del staff', 'Logística confirmada', 'Evento ejecutado', 'Evidencia y resultados registrados'])
    with ordinality x(t, n));
begin
  select id, coalesce(timezone, 'America/Mexico_City') into v_org, v_tz from public.organizations where slug = 'tannery-city-fc';
  if v_org is null then return; end if;

  -- Temporadas: fechas oficiales + evaluaciones (sólo si siguen como las dejó h145).
  select * into v_cl from app.seasons where organization_id = v_org and code = 'clausura-2027';
  select * into v_ap from app.seasons where organization_id = v_org and code = 'apertura-2027';
  if v_cl.id is not null and not (v_cl.metadata ? 'evaluaciones') then
    update app.seasons set ends_on = date '2027-06-30', updated_at = now(),
           metadata = metadata || jsonb_build_object('evaluaciones', jsonb_build_object(
             'inicial', jsonb_build_object('desde', '2027-02-02', 'hasta', '2027-02-04'),
             'final', jsonb_build_object('desde', '2027-06-21', 'hasta', '2027-06-24')))
     where id = v_cl.id;
    insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload)
    values (v_org, 'SeasonSaved', 'season', v_cl.id, jsonb_build_object('origen', 'roadmap-2027',
      'before', jsonb_build_object('startsOn', v_cl.starts_on, 'endsOn', v_cl.ends_on), 'after', jsonb_build_object('startsOn', '2027-01-04', 'endsOn', '2027-06-30')));
  end if;
  if v_ap.id is not null and not (v_ap.metadata ? 'evaluaciones') then
    update app.seasons set starts_on = date '2027-07-01', ends_on = date '2027-12-31', updated_at = now(),
           metadata = metadata || jsonb_build_object('evaluaciones', jsonb_build_object(
             'inicial', jsonb_build_object('desde', '2027-08-02', 'hasta', '2027-08-05'),
             'final', jsonb_build_object('desde', '2027-12-06', 'hasta', '2027-12-09')))
     where id = v_ap.id;
    insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload)
    values (v_org, 'SeasonSaved', 'season', v_ap.id, jsonb_build_object('origen', 'roadmap-2027',
      'before', jsonb_build_object('startsOn', v_ap.starts_on, 'endsOn', v_ap.ends_on), 'after', jsonb_build_object('startsOn', '2027-07-01', 'endsOn', '2027-12-31')));
  end if;

  -- Eventos, evaluaciones y campañas (ocultos hasta que Presidencia publique).
  for r in select * from (values
    -- serie, título, tipo, inicio, fin, hora por confirmar, todo el día, impacto, nota de impacto, fecha límite, descripción
    ('eval-inicial-clausura', 'Evaluación inicial Clausura', 'evaluation', date '2027-02-02', date '2027-02-04', false, true, 'modified',
       'Se evalúa dentro del entrenamiento habitual de cada categoría.', date '2027-01-04', null),
    ('eval-final-clausura', 'Evaluación final Clausura', 'evaluation', date '2027-06-21', date '2027-06-24', false, true, 'modified',
       'Se evalúa dentro del entrenamiento habitual de cada categoría.', date '2027-05-19', null),
    ('eval-inicial-apertura', 'Evaluación inicial Apertura', 'evaluation', date '2027-08-02', date '2027-08-05', false, true, 'modified',
       'Se evalúa dentro del entrenamiento habitual de cada categoría.', date '2027-06-30', null),
    ('eval-final-apertura', 'Evaluación final Apertura', 'evaluation', date '2027-12-06', date '2027-12-09', false, true, 'modified',
       'Se evalúa dentro del entrenamiento habitual de cada categoría.', date '2027-11-03', null),
    ('dia-del-nino', 'Día del Niño', 'institutional', date '2027-04-28', null::date, true, false, 'modified',
       'Evento general: puede modificar el entrenamiento de ese día.', date '2027-03-17', null),
    ('dia-de-la-madre', 'Día de la Madre', 'institutional', date '2027-05-11', null, true, false, 'modified',
       'Evento general: puede modificar el entrenamiento de ese día.', date '2027-04-07', null),
    ('dia-del-padre', 'Día del Padre', 'institutional', date '2027-06-16', null, true, false, 'modified',
       'Evento general: puede modificar el entrenamiento de ese día.', date '2027-05-12', null),
    ('lanzamiento-uniformes', 'Lanzamiento de uniformes', 'launch', date '2027-08-18', null, true, false, 'modified',
       'Evento general: puede modificar el entrenamiento de ese día.', date '2027-07-14', null),
    ('copa-ciudad-tenerias', 'Copa La Ciudad de las Tenerías', 'anniversary', date '2027-10-13', null, true, false, 'modified',
       'Evento general: puede modificar el entrenamiento de ese día.', date '2027-09-08',
       'La celebración principal del aniversario de Tannery City, con la participación de un equipo invitado. Octubre es el Mes Tanner.'),
    ('halloween-tanner', 'Halloween Tanner', 'institutional', date '2027-10-27', null, true, false, 'modified',
       'Evento general: puede modificar el entrenamiento de ese día.', date '2027-09-22', null),
    ('tanner-christmas', 'Tanner Christmas', 'institutional', date '2027-12-15', null, true, false, 'modified',
       'Evento general: puede modificar el entrenamiento de ese día.', date '2027-11-10',
       'La celebración de diciembre de Tannery City. No es el cierre de entrenamientos.'),
    ('inscripciones-clausura', 'Campaña de inscripciones Clausura', 'registration', date '2027-01-04', date '2027-02-05', false, true, 'none',
       null, null, null),
    ('curso-de-verano', 'Curso de verano', 'summer_camp', date '2027-07-12', date '2027-08-06', false, true, 'none',
       null, date '2027-06-09', 'Al dar de alta el programa en Cursos de verano, usar estas fechas.'),
    ('mes-tanner', 'Mes Tanner', 'campaign', date '2027-10-01', date '2027-10-31', false, true, 'none',
       null, null, 'Octubre: el mes del aniversario del club.'),
    ('becas-clausura-siguiente', 'Convocatoria de becas Clausura 2028', 'campaign', date '2027-12-01', date '2027-12-15', false, true, 'none',
       null, null, 'Al crear la convocatoria en Becas, usar estas fechas.')
  ) x(serie, titulo, tipo, inicio, fin, tbd, todo_dia, impacto, nota, limite, descripcion)
  loop
    insert into app.club_events(organization_id, title, description, event_type, starts_at, ends_on, time_tbd, all_day, status,
      visibility, published_at, prep_status, plan_deadline, training_impact, impact_note, series_key, plan_year, recurring,
      metadata, created_at, updated_at)
    values (v_org, r.titulo, r.descripcion, r.tipo,
      make_timestamptz(extract(year from r.inicio)::int, extract(month from r.inicio)::int, extract(day from r.inicio)::int, 12, 0, 0, v_tz),
      r.fin, r.tbd, r.todo_dia, 'scheduled', 'staff', null, 'sin_iniciar', r.limite, r.impacto, r.nota, r.serie, 2027, true,
      jsonb_build_object('origen', 'roadmap-2027'), now(), now())
    on conflict (organization_id, series_key, plan_year) where series_key is not null and archived_at is null do nothing;
  end loop;

  -- Suspensiones: la cancelación de todo el club que ya usa el calendario.
  insert into app.schedule_exceptions(organization_id, category_id, date, kind, replaces_session, reason, created_at)
  select v_org, null, s.d, 'cancelacion', false, s.motivo, now()
    from (values (date '2027-02-01', 'Día de la Constitución'), (date '2027-03-15', 'Natalicio de Benito Juárez'),
                 (date '2027-03-22', 'Semana Santa'), (date '2027-03-23', 'Semana Santa'), (date '2027-03-24', 'Semana Santa'),
                 (date '2027-03-25', 'Semana Santa'), (date '2027-09-16', 'Independencia de México'),
                 (date '2027-11-15', 'Revolución Mexicana')) s(d, motivo)
   where not exists (select 1 from app.schedule_exceptions e where e.organization_id = v_org and e.date = s.d
                       and e.kind = 'cancelacion' and e.category_id is null and e.slot_id is null and e.voided_at is null);

  -- Política de descanso (24, 25 y 31 de diciembre y 1 de enero): se registra,
  -- no se inventan suspensiones de días que no tienen entreno.
  update public.organizations
     set settings = jsonb_set(coalesce(settings, '{}'::jsonb), '{calendar,descansoFijo}',
           jsonb_build_object('dias', jsonb_build_array('12-24', '12-25', '12-31', '01-01'),
             'regla', 'No se entrena esos días cuando caen en día de entreno; el resto de diciembre y enero se entrena normal.')),
         updated_at = now()
   where id = v_org and not (coalesce(settings, '{}'::jsonb) #> '{calendar}' ? 'descansoFijo');

  -- Becas Apertura: la convocatoria que ya existe, si nadie la ha tocado.
  update app.scholarship_campaigns
     set application_open_at = date '2027-07-01', application_close_at = date '2027-07-15',
         resolution_due_at = date '2027-07-15' + (resolution_due_at - application_close_at), updated_at = now()
   where organization_id = v_org and code = 'apertura-2027' and lifecycle = 'borrador'
     and application_open_at = date '2027-06-07' and application_close_at = date '2027-06-16';

  -- Preparación de cada evento: un pendiente con el checklist, ligado al evento.
  for r in select e.id, e.series_key, e.title, e.plan_deadline from app.club_events e
            where e.organization_id = v_org and e.plan_year = 2027 and e.archived_at is null
              and e.series_key in ('dia-del-nino','dia-de-la-madre','dia-del-padre','lanzamiento-uniformes','copa-ciudad-tenerias',
                                   'halloween-tanner','tanner-christmas','curso-de-verano')
  loop
    insert into app.ideas(organization_id, title, notes, status, area, priority, due_date, checklist, club_event_id, source_key, created_by_name)
    values (v_org, 'Preparar ' || r.title, 'Aprobar la planeación antes de la fecha límite. Quita del checklist lo que no aplique.',
            'todo', 'Eventos', 'media', r.plan_deadline, v_check, r.id, 'roadmap-2027:evento:' || r.series_key, 'Roadmap 2027')
    on conflict (organization_id, source_key) where source_key is not null do nothing;
  end loop;

  -- Roadmap mensual interno: un pendiente por mes, editable.
  insert into app.ideas(organization_id, title, status, area, priority, due_date, checklist, source_key, created_by_name)
  select v_org, 'Roadmap ' || m.nombre || ' 2027', 'todo', 'Club', 'media',
         (make_date(2027, m.n, 1) + interval '1 month - 1 day')::date,
         (select jsonb_agg(jsonb_build_object('text', t, 'done', false) order by k) from unnest(m.items) with ordinality y(t, k)),
         'roadmap-2027:mes:' || lpad(m.n::text, 2, '0'), 'Roadmap 2027'
    from (values
      (1, 'enero', array['Preparar evaluaciones', 'Preparar inscripciones', 'Conceptos de uniformes', 'Preparar curso de verano']),
      (2, 'febrero', array['Definir operación del curso de verano', 'Definir campaña de verano', 'Avanzar diseños de uniformes']),
      (3, 'marzo', array['Aprobar Día del Niño', 'Solicitar muestras de uniformes', 'Preparar propuestas de patrocinio']),
      (4, 'abril', array['Aprobar Día de la Madre', 'Vender curso de verano', 'Validar muestras de uniformes']),
      (5, 'mayo', array['Aprobar Día del Padre', 'Preparar evaluaciones finales', 'Cerrar patrocinios', 'Aprobar diseños definitivos de uniformes']),
      (6, 'junio', array['Preparar Apertura', 'Preparar curso de verano', 'Preparar evaluaciones de agosto', 'Producción de uniformes']),
      (7, 'julio', array['Preparar lanzamiento de uniformes', 'Comenzar planeación de la Copa La Ciudad de las Tenerías']),
      (8, 'agosto', array['Definir formato de la Copa', 'Definir presupuesto de la Copa', 'Definir invitados de la Copa', 'Preparar Mes Tanner']),
      (9, 'septiembre', array['Aprobar Copa', 'Confirmar invitados y proveedores', 'Aprobar Halloween Tanner']),
      (10, 'octubre', array['Preparar Tanner Christmas', 'Iniciar roadmap 2028']),
      (11, 'noviembre', array['Aprobar Tanner Christmas', 'Preparar evaluaciones finales', 'Preparar becas', 'Preparar inscripciones', 'Preparar calendario 2028']),
      (12, 'diciembre', array['Cerrar evaluación anual', 'Preparar inscripciones', 'Publicar el calendario 2028 cuando esté aprobado'])
    ) m(n, nombre, items)
  on conflict (organization_id, source_key) where source_key is not null do nothing;

  -- Fechas externas de referencia: ideas de Marketing, no eventos.
  insert into app.ideas(organization_id, title, notes, status, area, priority, source_key, created_by_name)
  values (v_org, 'Aniversario de León (20 de enero)', 'Referencia para una posible activación. No es evento del club.', 'idea', 'Marketing', 'media',
          'roadmap-2027:ref:aniversario-leon', 'Roadmap 2027'),
         (v_org, 'Mundial Femenil FIFA (24 de junio al 25 de julio)', 'Referencia para una posible activación. No es evento del club.', 'idea', 'Marketing', 'media',
          'roadmap-2027:ref:mundial-femenil', 'Roadmap 2027')
  on conflict (organization_id, source_key) where source_key is not null do nothing;
end $$;
