-- h168 · Presidencia (24/12/2026): que Alexis pase lista sin agendar nada. Su
-- pantalla recibe el horario que ya estaba guardado; con él sabe si hoy toca.
create or replace function public.v2_coach_home(organization_id uuid, academy_id uuid default null)
returns jsonb language sql security definer set search_path to 'pg_catalog', 'private' as $$
  with h as materialized (select private.query_coach_home(v2_coach_home.organization_id, v2_coach_home.academy_id) as j)
  select h.j || jsonb_build_object('schedule', (select a.schedule from app.academies a
    where a.id = (h.j->'academy'->>'id')::uuid and a.organization_id = v2_coach_home.organization_id)) from h
$$;;
