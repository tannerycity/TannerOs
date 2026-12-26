-- h166 · Marketing: Ideas sólo para Marketing, votos y aviso a quien propuso (24/12/2026).
--
-- Presidencia: "arma todo menos lo de las ideas para todos". El banco de ideas
-- lo ve completo quien entra a Marketing (permiso de Patrocinadores) y
-- Presidencia. A quien no, sólo le salen las ideas que tiene a su cargo o que
-- él mismo propuso: así le siguen llegando los pendientes que le asignan.
--   1. private.ve_banco_ideas decide quién ve todo; proponer también es de ahí.
--   2. Votos ("Me late"): uno por persona e idea.
--   3. Cuando una idea pasa a En proceso o a Hecho se le avisa a quien la
--      propuso, una sola vez por etapa y nunca de lo que movió él mismo.
--   4. /marketing/ es pantalla nueva: la analítica de uso la cuenta.

create or replace function private.ve_banco_ideas(p_organization_id uuid)
returns boolean language sql stable security definer set search_path to '' as $$
  select private.puede_ideas(p_organization_id)
     and (private.is_presidency(p_organization_id) or private.has_module_access(p_organization_id, 'sponsors', false))
$$;
revoke all on function private.ve_banco_ideas(uuid) from public, anon, authenticated;

create table app.idea_votes (
  idea_id uuid not null references app.ideas(id) on delete cascade,
  user_id uuid not null,
  organization_id uuid not null references public.organizations(id),
  created_at timestamptz not null default now(),
  primary key (idea_id, user_id)
);
create index idea_votes_org on app.idea_votes(organization_id);
alter table app.idea_votes enable row level security;
revoke all on table app.idea_votes from public, anon, authenticated;
create trigger zz_club_read_only before insert or update or delete on app.idea_votes
  for each row execute function private.guard_club_read_only();

create or replace function private.idea_json(i app.ideas)
returns jsonb language sql stable security definer set search_path to 'pg_catalog','private' as $$
  select jsonb_build_object('id', i.id, 'title', i.title, 'notes', i.notes, 'status', i.status, 'area', i.area,
    'priority', i.priority, 'ownerId', i.owner_user_id, 'ownerName', case when i.owner_user_id is not null then private.chat_name(i.owner_user_id) end,
    'dueDate', i.due_date, 'checklist', i.checklist, 'position', i.position, 'createdBy', i.created_by, 'createdByName', i.created_by_name,
    'createdAt', i.created_at, 'updatedAt', i.updated_at, 'doneAt', i.done_at,
    'votes', (select count(*) from app.idea_votes v where v.idea_id = i.id),
    'voted', exists (select 1 from app.idea_votes v where v.idea_id = i.id and v.user_id = (select auth.uid())))
$$;
revoke all on function private.idea_json(app.ideas) from public, anon, authenticated;

create or replace function public.v2_ideas(organization_id uuid, include_archived boolean default false)
returns jsonb language plpgsql stable security definer set search_path to 'pg_catalog','app','public','private' as $$
declare v_yo uuid := (select auth.uid()); v_todo boolean;
begin
  if not private.puede_ideas(organization_id) then raise exception 'Not authorized'; end if;
  v_todo := private.ve_banco_ideas(organization_id);
  return jsonb_build_object(
    'me', v_yo,
    'isPresidency', private.is_presidency(organization_id),
    'seesAll', v_todo,
    'people', coalesce((select jsonb_agg(jsonb_build_object('id', m.user_id, 'name', private.chat_name(m.user_id), 'role', m.role) order by private.chat_name(m.user_id))
      from public.organization_memberships m where m.organization_id = v2_ideas.organization_id and m.active and m.role <> 'Tanner'), '[]'::jsonb),
    'ideas', coalesce((select jsonb_agg(private.idea_json(i) order by i.status, i.position, i.created_at)
      from app.ideas i where i.organization_id = v2_ideas.organization_id and (include_archived or i.status <> 'archived')
        and (v_todo or i.owner_user_id = v_yo or i.created_by = v_yo)), '[]'::jsonb));
end $$;

create or replace function public.v2_save_idea(organization_id uuid, idea jsonb)
returns jsonb language plpgsql security definer set search_path to 'pg_catalog','app','public','private' as $$
declare v_id uuid := nullif(idea->>'id', '')::uuid; v_row app.ideas; v_status text := coalesce(nullif(idea->>'status', ''), 'idea');
  v_owner uuid := nullif(idea->>'ownerId', '')::uuid; v_check jsonb := coalesce(idea->'checklist', '[]'::jsonb);
  v_yo uuid := (select auth.uid()); v_todo boolean;
begin
  if not private.puede_ideas(organization_id) then raise exception 'Not authorized'; end if;
  v_todo := private.ve_banco_ideas(organization_id);
  if v_id is null and not v_todo then raise exception 'Not authorized'; end if;
  if coalesce(length(btrim(idea->>'title')), 0) = 0 then raise exception 'Ponle un título a la idea'; end if;
  if v_status not in ('idea', 'todo', 'doing', 'done') then raise exception 'Columna no válida'; end if;
  if jsonb_typeof(v_check) <> 'array' or jsonb_array_length(v_check) > 50 then raise exception 'La lista de pendientes no es válida'; end if;
  if v_owner is not null and not exists (select 1 from public.organization_memberships m where m.organization_id = v2_save_idea.organization_id
       and m.user_id = v_owner and m.active and m.role <> 'Tanner') then raise exception 'El responsable no es del staff'; end if;
  if v_id is null then
    insert into app.ideas(organization_id, title, notes, status, area, priority, owner_user_id, due_date, checklist, position, created_by, created_by_name, done_at)
    values (v2_save_idea.organization_id, btrim(idea->>'title'), nullif(btrim(idea->>'notes'), ''), v_status, nullif(btrim(idea->>'area'), ''),
      coalesce(nullif(idea->>'priority', ''), 'media'), v_owner, nullif(idea->>'dueDate', '')::date, v_check,
      coalesce((select min(x.position) - 1 from app.ideas x where x.organization_id = v2_save_idea.organization_id and x.status = v_status), 0),
      v_yo, private.nombre_actor(), case when v_status = 'done' then now() end)
    returning * into v_row;
  else
    update app.ideas i set title = btrim(idea->>'title'), notes = nullif(btrim(idea->>'notes'), ''), status = v_status,
      area = nullif(btrim(idea->>'area'), ''), priority = coalesce(nullif(idea->>'priority', ''), 'media'), owner_user_id = v_owner,
      due_date = nullif(idea->>'dueDate', '')::date, checklist = v_check, updated_at = now(),
      done_at = case when v_status = 'done' then coalesce(i.done_at, now()) end
     where i.id = v_id and i.organization_id = v2_save_idea.organization_id and i.status <> 'archived'
       and (v_todo or i.owner_user_id = v_yo or i.created_by = v_yo)
    returning * into v_row;
    if v_row.id is null then raise exception 'Esa idea ya no existe'; end if;
  end if;
  return private.idea_json(v_row);
end $$;

create or replace function public.v2_move_idea(organization_id uuid, idea_id uuid, status text, pos double precision)
returns jsonb language plpgsql security definer set search_path to 'pg_catalog','app','public','private' as $$
declare v_row app.ideas; v_yo uuid := (select auth.uid()); v_todo boolean;
begin
  if not private.puede_ideas(organization_id) then raise exception 'Not authorized'; end if;
  if v2_move_idea.status not in ('idea', 'todo', 'doing', 'done') then raise exception 'Columna no válida'; end if;
  v_todo := private.ve_banco_ideas(organization_id);
  update app.ideas i set status = v2_move_idea.status, position = coalesce(v2_move_idea.pos, i.position), updated_at = now(),
    done_at = case when v2_move_idea.status = 'done' then coalesce(i.done_at, now()) end
   where i.id = idea_id and i.organization_id = v2_move_idea.organization_id and i.status <> 'archived'
     and (v_todo or i.owner_user_id = v_yo or i.created_by = v_yo)
  returning * into v_row;
  if v_row.id is null then raise exception 'Esa idea ya no existe'; end if;
  return private.idea_json(v_row);
end $$;

create or replace function public.v2_vote_idea(organization_id uuid, idea_id uuid, voted boolean)
returns jsonb language plpgsql security definer set search_path to 'pg_catalog','app','public','private' as $$
declare v_row app.ideas; v_yo uuid := (select auth.uid());
begin
  if not private.ve_banco_ideas(organization_id) then raise exception 'Not authorized'; end if;
  select * into v_row from app.ideas i where i.id = v2_vote_idea.idea_id and i.organization_id = v2_vote_idea.organization_id and i.status <> 'archived';
  if v_row.id is null then raise exception 'Esa idea ya no existe'; end if;
  if v2_vote_idea.voted then
    insert into app.idea_votes(idea_id, user_id, organization_id) values (v_row.id, v_yo, v_row.organization_id) on conflict do nothing;
  else
    delete from app.idea_votes v where v.idea_id = v_row.id and v.user_id = v_yo;
  end if;
  return private.idea_json(v_row);
end $$;
revoke all on function public.v2_vote_idea(uuid, uuid, boolean) from public, anon;
grant execute on function public.v2_vote_idea(uuid, uuid, boolean) to authenticated;

-- El aviso le llega sólo a esa persona (campana y, si lo activó, al celular).
create or replace function private.avisa_avance_de_idea()
returns trigger language plpgsql security definer set search_path to '' as $$
declare v_source text := 'idea_' || new.status; v_titulo text;
begin
  if new.created_by is null or new.created_by is not distinct from (select auth.uid()) then return new; end if;
  if not exists (select 1 from public.organization_memberships m where m.organization_id = new.organization_id and m.user_id = new.created_by and m.active) then return new; end if;
  if exists (select 1 from app.announcements a where a.organization_id = new.organization_id and a.source = v_source and a.source_id = new.id) then return new; end if;
  v_titulo := case new.status when 'done' then 'Tu idea ya se hizo' else 'Tu idea ya está en proceso' end;
  insert into app.announcements(organization_id, title, body, source, source_id, audience_type, audience_value, published_by)
  values (new.organization_id, v_titulo, new.title, v_source, new.id, 'user', new.created_by::text, null);
  perform private.notify_push(new.organization_id, v_titulo, new.title, 'user', new.created_by::text, '/ideas/?idea=' || new.id);
  return new;
end $$;
revoke all on function private.avisa_avance_de_idea() from public, anon, authenticated;
create trigger ideas_avisa_avance after update of status on app.ideas
  for each row when (new.status in ('doing', 'done') and old.status is distinct from new.status)
  execute function private.avisa_avance_de_idea();

-- La lista de h151 más 'marketing' (40). Va junto con MODULOS en v2/analitica-uso.js.
create or replace function private.usage_modulos()
returns text[] language sql immutable set search_path to '' as $$
  select array['inicio','mensajes','club','direccion','taquilla','dinero','contabilidad','finanzas','jugadores','asistencia','becas','partidos',
    'calendario','centro_tanner','academias','formacion','prospectos','candidatos','staff','cumpleanos','encuestas','scouting','visorias',
    'cursosVerano','tienda','catalogo','preventas','utileria','estacionamiento','marketing','patrocinadores','metricas','ideas','usuarios','invitaciones','admin','cambios','qa','convocatoria','live']
$$;
revoke all on function private.usage_modulos() from public, anon, authenticated;
;
