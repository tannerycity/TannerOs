-- 08/12/2026, Mich: quiere que las familias sepan, dentro de Becas, el
-- flujo completo de su solicitud — cuánto tarda, de quién depende la
-- resolución y desde cuándo aplica si se aprueba. TC-142 ya es la política
-- del proceso de evaluación (cuota, reembolso, a qué aplica); aquí se le
-- agregan los dos datos que faltaban, sin tocar nada de lo ya publicado.
do $$
declare v_org uuid; v_tc142 uuid := '52e3cebc-8c0f-4239-b769-3cf5e7da1ea6';
begin
  select id into v_org from public.organizations where slug='tannery-city-fc' limit 1;
  if v_org is null then return; end if;

  if exists (select 1 from app.policies where id = v_tc142 and official_content like '%¿Cuánto tarda la resolución?%') then
    return;
  end if;

  update app.policies set
    version = version + 1,
    official_content = official_content || '

¿Cuánto tarda la resolución? Entre 7 y 10 días hábiles a partir de que se recibe tu solicitud completa (y, si aplica, el pago de la cuota). La resolución final depende de la evaluación del Comité de Becas; Presidencia tiene la última palabra sobre cada caso.

¿Cuándo aplica mi beca si se aprueba? Hasta tu siguiente mensualidad — no es retroactiva al mes en curso. Por eso te recomendamos solicitarla antes del día 15 de cada mes: así la resolución llega a tiempo y tu beca ya aplica desde el siguiente ciclo.'
  where id = v_tc142;

  insert into app.centro_tanner_changes(organization_id, version_label, title, description, effective_date, status, related_policy_id, published_at)
  select v_org, 'TC-142 v' || version || ' · 8 dic 2026', 'Cuota de evaluación de beca: tiempos de resolución',
    'Se agrega cuánto tarda la resolución de una solicitud de beca (7 a 10 días hábiles), que depende del Comité de Becas, y que el beneficio aprobado aplica hasta la siguiente mensualidad — con la recomendación de solicitarla antes del día 15 de cada mes.',
    current_date, 'published', v_tc142, now()
  from app.policies where id = v_tc142;
end $$;
;
