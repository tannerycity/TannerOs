-- r6b · Un día sin nada es "sin afectación" (30/12/2026). Misma función que r6, ya corregida ahí.
create or replace function private.training_impact_for(p_org uuid, p_date date, p_category uuid)
returns jsonb language sql stable security definer set search_path to '' as $$
  with aplica as (
    select i from jsonb_array_elements(private.training_impacts(p_org, p_date, p_date)) i
     where jsonb_array_length(i->'categoryIds') = 0
        or (p_category is not null and i->'categoryIds' ? p_category::text)
  )
  select jsonb_build_object(
    'level', (select case when count(*) = 0 then 'none' when bool_or(i->>'level' = 'suspended') then 'suspended' else 'modified' end from aplica),
    'items', coalesce((select jsonb_agg(i) from aplica), '[]'::jsonb),
    'reason', (select string_agg(distinct i->>'title', ' · ') from aplica where i->>'level' = 'suspended'),
    'authorized', p_category is not null and exists (
      select 1 from app.schedule_exceptions s where s.organization_id = p_org and s.kind = 'sesion_extra'
         and s.voided_at is null and s.date = p_date and s.category_id = p_category))
$$;
revoke all on function private.training_impact_for(uuid, date, uuid) from public, anon, authenticated;
