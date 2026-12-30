-- r5b · Quitar la última palomita regresa el pendiente a "por hacer" (30/12/2026).
-- Misma función que r5 con ese ajuste; r5 ya trae el texto corregido.
create or replace function private.command_check_plan_task(p_org uuid, p_idea uuid, p_index integer, p_done boolean)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_row app.ideas; v_n int; v_hechos int;
begin
  if not private.can_plan_year(p_org) then raise exception 'Not authorized'; end if;
  select * into v_row from app.ideas i
   where i.id = p_idea and i.organization_id = p_org and i.status <> 'archived'
     and (i.club_event_id is not null or i.source_key like 'roadmap-%')
   for update;
  if v_row.id is null then raise exception 'Ese pendiente ya no existe'; end if;
  v_n := coalesce(jsonb_array_length(v_row.checklist), 0);
  if p_index >= 0 then
    if p_index >= v_n then raise exception 'Ese punto ya no existe'; end if;
    v_row.checklist := jsonb_set(v_row.checklist, array[p_index::text, 'done'], to_jsonb(coalesce(p_done, false)));
    select count(*) filter (where coalesce((x->>'done')::boolean, false)) into v_hechos from jsonb_array_elements(v_row.checklist) x;
    v_row.status := case when v_hechos = v_n then 'done' when v_hechos > 0 then 'doing' when v_row.status in ('doing', 'done') then 'todo' else v_row.status end;
  else
    -- Sin checklist: la tarea entera se marca hecha o pendiente.
    v_row.status := case when p_done then 'done' else 'todo' end;
  end if;
  update app.ideas i set checklist = v_row.checklist, status = v_row.status, updated_at = now(),
         done_at = case when v_row.status = 'done' then coalesce(i.done_at, now()) end
   where i.id = v_row.id
  returning * into v_row;
  return private.idea_json(v_row);
end $$;
revoke all on function private.command_check_plan_task(uuid, uuid, integer, boolean) from public, anon, authenticated;
