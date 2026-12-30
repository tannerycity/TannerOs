-- r5c · Publica los eventos 2027 de Tannery que se cargaron ocultos en r2 (30/12/2026).
-- solo-tannery
-- Presidencia: "todo lo que ya habíamos decidido ya lo publiques". Sólo los
-- eventos del roadmap (series_key) que no son borrador. Idempotente; el
-- trigger de auditoría deja el antes y el después.
update app.club_events e set visibility = 'families', published_at = coalesce(e.published_at, now())
  from public.organizations o
 where o.id = e.organization_id and o.slug = 'tannery-city-fc'
   and e.plan_year = 2027 and e.series_key is not null and e.archived_at is null
   and e.visibility = 'staff' and coalesce((e.metadata->>'borrador')::boolean, false) = false;
