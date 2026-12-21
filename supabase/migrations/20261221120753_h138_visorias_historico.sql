-- h138 · Visorías: el histórico (21/12/2026).
-- Presidencia: "todos los jugadores que no se queden, los podamos ver en un
-- histórico". Todos los niños de todas las visorías que no son Tanners:
-- qué visoría, si llegó, qué se decidió, su calificación y el contacto del
-- papá para volver a invitarlos. Lo ven Presidencia, Dirección deportiva y
-- quien tiene Fichajes. Sólo lectura: nada se mueve.
create or replace function public.v2_visoria_historico(organization_id uuid)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare v_org uuid := v2_visoria_historico.organization_id;
begin
  if not (private.visoria_es_mando(v_org) or private.has_module_access(v_org, 'prospects', false)) then raise exception 'Not authorized'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', p.id, 'firstName', p.first_name, 'lastName', p.last_name, 'birthDate', p.birth_date,
      'position', p.metadata->'visoria'->>'posicion', 'photoThumbPath', p.photo_thumb_path, 'photoPath', p.photo_path,
      'campaign', c.title, 'campaignSlug', c.slug, 'campaignDate', c.starts_on, 'campaignOpen', c.is_open,
      'arrived', (p.metadata->'visoria'->>'llegoAt') is not null, 'decision', p.metadata->'visoria'->'decision'->>'k',
      'guardian', p.guardian_name, 'phone', p.phone,
      'score', (select round(avg((coalesce(r.technical_score, 0) + coalesce(r.physical_score, 0) + coalesce(r.tactical_score, 0) + coalesce(r.mental_score, 0))
                  / nullif((r.technical_score is not null)::int + (r.physical_score is not null)::int + (r.tactical_score is not null)::int + (r.mental_score is not null)::int, 0)), 1)
                from app.scouting_reports r where r.prospect_id = p.id))
      order by c.starts_on desc nulls last, p.first_name)
    from app.prospects p join app.visoria_campaigns c on c.organization_id = p.organization_id and c.slug = p.source_campaign
   where p.organization_id = v_org and p.archived_at is null and p.converted_player_id is null), '[]'::jsonb);
end $$;
revoke all on function public.v2_visoria_historico(uuid) from public, anon;
grant execute on function public.v2_visoria_historico(uuid) to authenticated;
;
