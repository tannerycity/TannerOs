-- Actualización de FAQ/reglamento de becas (documento "Nito", 04/12/2026) +
-- aviso de marca registrada (Mich, 04/12/2026). Solo contenido de Centro
-- Tanner: sin cambios de funcionalidad, base de datos estructural, módulos,
-- calculadoras, validaciones automáticas, precios ni mensualidades. No se
-- incorporan importes monetarios nuevos al FAQ.
--
-- De paso se corrigen 3 FAQ que quedaron desactualizadas por el cambio del
-- 02/12/2026 (Beca Deportiva/Beca Tanner ya se pueden solicitar directo,
-- con el campo de quién nominó) — no vienen del documento de Nito, pero
-- ya no eran ciertas y hay que mantener el FAQ consistente con el sistema.

do $$
declare v_org uuid; v_tc010 uuid := '72894161-5fc8-4643-8c64-a788bfa16ce3';
  v_tc091 uuid := '59a79080-9dfc-4a44-86ea-104457074cbf';
begin
  select id into v_org from public.organizations where slug='tannery-city-fc' limit 1;
  if v_org is null then return; end if;

  -- TC-010 · Becas Tannery City: se agregan los límites ordinarios por
  -- porcentaje, vigencia y la facultad amplia de Presidencia. Nada de lo
  -- que ya decía se borra. Guardado contra doble aplicación.
  if exists (select 1 from app.policies where id = v_tc010 and official_content like '%LÍMITES ORDINARIOS POR PORCENTAJE%') then
    return;
  end if;

  update app.policies set
    version = version + 1,
    official_content = official_content || '

LÍMITES ORDINARIOS POR PORCENTAJE
Programa de dos entrenamientos semanales: beca ordinaria hasta 25%. Programa de cuatro entrenamientos semanales: beca ordinaria hasta 50%. Las becas superiores al 25% están destinadas, ordinariamente, al programa de cuatro entrenamientos. Las becas superiores al 50%, incluidas las becas integrales, requieren autorización extraordinaria de Presidencia. Estos porcentajes son referencias y límites ordinarios, no beneficios garantizados.

Las becas son personales e intransferibles, y no se acumulan con otros beneficios salvo autorización expresa.

CONDICIONES PARA CONSERVAR UNA BECA
Asistencia mínima del 90% a los entrenamientos comprometidos, con justificación oportuna de inasistencias; compromiso, esfuerzo, disciplina y respeto a compañeros, entrenadores y personal; cumplir las obligaciones administrativas; respetar los valores y el reglamento de Tannery City. La evaluación es integral, no depende solo de resultados deportivos.

VIGENCIA
Las becas tienen una vigencia ordinaria de 6 meses. La renovación no es automática: está sujeta a evaluación, y el apoyo puede mantenerse, incrementarse, reducirse o no renovarse. El club notifica oportunamente cualquier modificación, y evalúa cada incumplimiento individualmente antes de decidir.

FACULTADES DE PRESIDENCIA
Presidencia tiene la máxima autoridad sobre el programa de becas: determina el beneficio de cada caso, autoriza porcentajes superiores a los límites ordinarios, otorga becas extraordinarias e integrales, establece condiciones particulares, autoriza excepciones de asistencia, y puede revisar, renovar, reducir, suspender o cancelar cualquier beca.'
  where id = v_tc010;

  insert into app.centro_tanner_changes(organization_id, version_label, title, description, effective_date, status, related_policy_id, published_at)
  select v_org, 'TC-010 v' || version || ' · 6 dic 2026', 'Becas: límites ordinarios, vigencia y facultades de Presidencia',
    'Se agregan al reglamento de becas los límites ordinarios de porcentaje según frecuencia de entrenamiento (hasta 25% en el programa de dos días, hasta 50% en el de cuatro), la vigencia ordinaria de 6 meses, y el detalle de las facultades de Presidencia sobre el programa.',
    current_date, 'published', v_tc010, now()
  from app.policies where id = v_tc010;

  -- TC-091 · Uso de marca: se agrega que es marca registrada ante el IMPI.
  update app.policies set
    version = version + 1,
    official_content = 'Tannery City es una marca registrada y protegida ante el Instituto Mexicano de la Propiedad Industrial (IMPI). Queda prohibido reproducir, copiar o usar el nombre Tannery City, Tannery City Park, el escudo, logos, diseños, identidad, jerseys o cualquier elemento gráfico de la marca sin autorización expresa del club — para eventos, productos, negocios, patrocinios, campañas, torneos o ventas.',
    short_answer = 'Tannery City es una marca registrada y protegida ante el IMPI. No se puede reproducir ni usar sin autorización del club.'
  where id = v_tc091;

  insert into app.centro_tanner_changes(organization_id, version_label, title, description, effective_date, status, related_policy_id, published_at)
  select v_org, 'TC-091 v' || version || ' · 6 dic 2026', 'Uso de marca: se aclara el registro ante el IMPI',
    'Se agrega que Tannery City es una marca registrada y protegida ante el Instituto Mexicano de la Propiedad Industrial, y que su reproducción sin autorización está prohibida.',
    current_date, 'published', v_tc091, now()
  from app.policies where id = v_tc091;

  -- Nuevas FAQ (sin duplicar lo que ya existía). Sin constraint única en
  -- faqs, así que el candado es manual: no insertar si la pregunta ya existe.
  insert into app.faqs(organization_id, policy_id, question, answer, category, keywords)
  select v_org, v_tc010, '¿Cuál es el porcentaje máximo ordinario de una beca?',
    'Depende del programa: hasta 25% en el de dos entrenamientos semanales, hasta 50% en el de cuatro. Más del 50%, o una beca integral, requiere autorización extraordinaria de Presidencia. Son límites de referencia, no beneficios garantizados.',
    'becas', array['porcentaje maximo','limite','25%','50%','entrenamientos semanales']
  where not exists (select 1 from app.faqs where organization_id=v_org and question='¿Cuál es el porcentaje máximo ordinario de una beca?');

  insert into app.faqs(organization_id, policy_id, question, answer, category, keywords)
  select v_org, v_tc010, '¿Puedo transferir mi beca a otro jugador o hermano?',
    'No. Las becas son personales e intransferibles.',
    'becas', array['transferir','intransferible','personal','hermano']
  where not exists (select 1 from app.faqs where organization_id=v_org and question='¿Puedo transferir mi beca a otro jugador o hermano?');

  insert into app.faqs(organization_id, policy_id, question, answer, category, keywords)
  select v_org, v_tc091, '¿Puedo usar el nombre o el escudo de Tannery City?',
    'No sin autorización. Tannery City es una marca registrada y protegida ante el IMPI; reproducir el nombre, escudo, logos o identidad del club para eventos, productos, negocios o campañas requiere permiso expreso.',
    'privacidad', array['marca','impi','propiedad intelectual','escudo','logo','autorizacion']
  where not exists (select 1 from app.faqs where organization_id=v_org and question='¿Puedo usar el nombre o el escudo de Tannery City?');

  -- Se amplía (no se duplica) la respuesta de quién decide una beca.
  update app.faqs set answer =
    'Presidencia tiene la máxima autoridad sobre el programa de becas: decide el porcentaje, duración y condiciones de cada caso, autoriza excepciones y porcentajes superiores a los límites ordinarios, y puede revisar, renovar, reducir, suspender o cancelar cualquier beca. Se apoya en la evaluación y recomendación del Comité de Becas.'
  where organization_id = v_org and category = 'becas' and question = '¿Quién decide?';

  -- Corrección (no es del documento de Nito, pero ya no era cierto desde
  -- el 02/12/2026): Beca Deportiva y Beca Tanner ya se pueden pedir directo.
  update app.faqs set answer =
    'Se puede solicitar directamente desde el Portal de familias, contando quién del área deportiva se acercó a nominarte y cuándo. También puede surgir por nominación del entrenador, Dirección Deportiva o Presidencia.'
  where organization_id = v_org and category = 'becas' and question = '¿Cómo consigo Beca Deportiva?';

  update app.faqs set answer =
    'Se puede solicitar directamente desde el Portal de familias, contando quién se acercó a nominarte y cuándo. También puede surgir por nominación del entrenador, Dirección Deportiva o Presidencia.'
  where organization_id = v_org and category = 'becas' and question = '¿Cómo consigo Beca Tanner?';

  update app.faqs set
    question = '¿Beca Deportiva y Beca Tanner también las puedo pedir yo?',
    answer = 'Sí. Antes solo se otorgaban por nominación del club; ahora también las puedes solicitar directamente, contando quién del club se acercó a nominarte y cuándo.'
  where organization_id = v_org and category = 'becas' and question = '¿Qué becas no puedo pedir directamente?';

  update app.faqs set answer =
    'La familia puede solicitar directamente las 7 modalidades: Apoyo de Ingreso, Beca de Apoyo Familiar, Beca Académica, Beca Deportiva, Beca Tanner, Beca Lealtad Tanner y Curtibrother (presentando al padrino). En Beca Deportiva y Beca Tanner, al solicitarla cuentas quién te nominó.'
  where organization_id = v_org and category = 'becas' and question = '¿Quién puede pedir una beca?';
end $$;
