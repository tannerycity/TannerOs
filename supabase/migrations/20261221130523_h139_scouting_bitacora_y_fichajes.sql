-- h139 · Scouting: la bitácora del jugador y "Pasar a Fichajes" (21/12/2026).
-- Presidencia aprobó el rediseño de Scouting ("parece sistema, no un programa
-- de scouting deportivo"). Dos piezas nuevas:
--   1. Bitácora: cada vez que alguien ve al jugador queda una nota con fecha y
--      autor. Antes había una sola nota que se sobreescribía.
--   2. Pasar a Fichajes: el reporte crea su prospecto en Fichajes (o regresa el
--      que ya tenía) sin pedir todavía los datos de ficha completa.

create table if not exists app.scouting_notes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  report_id uuid not null references app.scouting_reports(id) on delete cascade,
  kind text not null default 'nota' check (kind in ('nota', 'seguimiento')),
  body text not null check (length(btrim(body)) between 1 and 2000),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists scouting_notes_report_idx on app.scouting_notes (report_id, created_at desc);
alter table app.scouting_notes enable row level security;
revoke all on app.scouting_notes from public, anon, authenticated;

create or replace function public.v2_scouting_notes(organization_id uuid, report_id uuid)
returns jsonb language plpgsql stable security definer set search_path to ''
as $$
begin
  if not private.has_module_access($1, 'scouting', false) then raise exception 'Not authorized'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', n.id, 'kind', n.kind, 'body', n.body, 'at', n.created_at, 'by', pr.display_name)
                     order by n.created_at desc)
    from app.scouting_notes n
    left join public.profiles pr on pr.user_id = n.created_by
    where n.organization_id = $1 and n.report_id = $2), '[]'::jsonb);
end $$;

create or replace function public.v2_scouting_add_note(organization_id uuid, report_id uuid, body text, kind text default 'nota')
returns jsonb language plpgsql security definer set search_path to ''
as $$
declare v_id uuid;
begin
  if not private.has_module_access($1, 'scouting', true) then raise exception 'Not authorized'; end if;
  if not exists (select 1 from app.scouting_reports s where s.id = $2 and s.organization_id = $1) then raise exception 'Scouting report not found'; end if;
  if length(btrim(coalesce($3, ''))) = 0 then raise exception 'Note required'; end if;
  insert into app.scouting_notes (organization_id, report_id, kind, body)
  values ($1, $2, coalesce(nullif($4, ''), 'nota'), btrim($3))
  returning id into v_id;
  return jsonb_build_object('id', v_id);
end $$;

create or replace function public.v2_scouting_to_fichajes(organization_id uuid, report_id uuid)
returns jsonb language plpgsql security definer set search_path to ''
as $$
declare
  v app.scouting_reports%rowtype;
  v_prospect uuid;
  v_parts text[];
  v_first text;
  v_last text;
  v_nuevo boolean := false;
begin
  if not private.has_module_access($1, 'scouting', true) then raise exception 'Not authorized'; end if;
  select * into v from app.scouting_reports s where s.id = $2 and s.organization_id = $1 for update;
  if not found then raise exception 'Scouting report not found'; end if;
  v_prospect := v.prospect_id;
  if v_prospect is null then
    v_parts := regexp_split_to_array(btrim(coalesce(v.observed_name, '')), '\s+');
    v_first := nullif(v_parts[1], '');
    v_last := case when coalesce(array_length(v_parts, 1), 0) > 1 then array_to_string(v_parts[2:array_length(v_parts, 1)], ' ') end;
    if coalesce(length(v_first), 0) < 2 then raise exception 'Player name too short'; end if;
    insert into app.prospects (organization_id, first_name, last_name, birth_date, phone, guardian_name, category_interest, source,
                               registration_type, status, dominant_foot, notes, metadata)
    values ($1, v_first, v_last, v.birth_date, v.contact_phone, nullif(btrim(coalesce(v.guardian_name, '')), ''), v.category, 'scouting',
            case when v.position ilike '%porter%' then 'goalkeeper' else 'player' end, 'new', v.dominant_foot,
            nullif(btrim(concat_ws(' · ', v.observed_location, v.verdict)), ''),
            jsonb_build_object('scouting', jsonb_build_object('reportId', v.id, 'at', now())))
    returning id into v_prospect;
    update app.scouting_reports s set prospect_id = v_prospect, updated_at = now() where s.id = $2 and s.organization_id = $1;
    v_nuevo := true;
  end if;
  insert into app.domain_events (organization_id, event_type, aggregate_type, aggregate_id, payload, actor)
  values ($1, 'ScoutingReportSentToProspects', 'scouting_report', $2, jsonb_build_object('prospectId', v_prospect, 'created', v_nuevo),
          coalesce((select auth.uid())::text, 'system'));
  return jsonb_build_object('prospectId', v_prospect, 'created', v_nuevo);
end $$;

revoke all on function public.v2_scouting_notes(uuid, uuid) from public, anon;
revoke all on function public.v2_scouting_add_note(uuid, uuid, text, text) from public, anon;
revoke all on function public.v2_scouting_to_fichajes(uuid, uuid) from public, anon;
grant execute on function public.v2_scouting_notes(uuid, uuid) to authenticated;
grant execute on function public.v2_scouting_add_note(uuid, uuid, text, text) to authenticated;
grant execute on function public.v2_scouting_to_fichajes(uuid, uuid) to authenticated;
