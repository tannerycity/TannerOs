-- h167 · Ideas para cualquier equipo: módulo por persona, asignar con aviso, foto y link (24/12/2026).
--
-- Presidencia: "que sea más genérico, para que podamos escoger a quién le toca"
-- y "que se le pueda agregar foto, eliminar, cambiar... o un link de un video".
--   1. Módulo 'ideas': quién está en el equipo se decide en Usuarios, por rol o
--      por persona, en cada club. Un club nuevo copia la matriz de roles.
--   2. v2_assign_idea: a quién le toca y para cuándo, a cualquiera del staff. El
--      aviso le llega sólo a esa persona (campana y celular).
--   3. El día que vence, un recordatorio a quien la tiene.
--   4. Una foto y un link por idea. La foto la ve quien ve la idea.

insert into public.modules(code, name, category, description, is_core, active, sort_order)
values ('ideas', 'Ideas', 'commercial', 'Banco de ideas: proponer, repartir y dar seguimiento.', false, true, 29)
on conflict (code) do nothing;
insert into public.plan_modules(plan_id, module_code, enabled)
select plan_id, 'ideas', enabled from public.plan_modules where module_code = 'patrocinadores'
on conflict do nothing;
insert into public.role_module_permissions(organization_id, role, module_code, can_read, can_write)
select organization_id, role, 'ideas', can_read, can_write from public.role_module_permissions where module_code = 'patrocinadores'
on conflict do nothing;

create or replace function private.ve_banco_ideas(p_organization_id uuid)
returns boolean language sql stable security definer set search_path to '' as $$
  select private.puede_ideas(p_organization_id)
     and (private.is_presidency(p_organization_id) or private.has_module_access(p_organization_id, 'ideas', false))
$$;
create or replace function private.edita_banco_ideas(p_organization_id uuid)
returns boolean language sql stable security definer set search_path to '' as $$
  select private.puede_ideas(p_organization_id)
     and (private.is_presidency(p_organization_id) or private.has_module_access(p_organization_id, 'ideas', true))
$$;
revoke all on function private.ve_banco_ideas(uuid), private.edita_banco_ideas(uuid) from public, anon, authenticated;

alter table app.ideas
  add column link_url text check (link_url is null or (length(link_url) <= 1000 and link_url ~* '^https?://[^\s]+$')),
  add column photo_path text,
  add column photo_thumb_path text;

create or replace function private.idea_json(i app.ideas)
returns jsonb language sql stable security definer set search_path to 'pg_catalog','private' as $$
  select jsonb_build_object('id', i.id, 'title', i.title, 'notes', i.notes, 'status', i.status, 'area', i.area,
    'priority', i.priority, 'ownerId', i.owner_user_id, 'ownerName', case when i.owner_user_id is not null then private.chat_name(i.owner_user_id) end,
    'dueDate', i.due_date, 'checklist', i.checklist, 'position', i.position, 'createdBy', i.created_by, 'createdByName', i.created_by_name,
    'createdAt', i.created_at, 'updatedAt', i.updated_at, 'doneAt', i.done_at,
    'linkUrl', i.link_url, 'photoPath', i.photo_path, 'photoThumbPath', i.photo_thumb_path,
    'votes', (select count(*) from app.idea_votes v where v.idea_id = i.id),
    'voted', exists (select 1 from app.idea_votes v where v.idea_id = i.id and v.user_id = (select auth.uid())))
$$;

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
    'canWrite', private.edita_banco_ideas(organization_id),
    -- team: quien tiene el módulo Ideas. Sale primero al repartir; los demás, con "Alguien más".
    'people', coalesce((select jsonb_agg(jsonb_build_object('id', m.user_id, 'name', private.chat_name(m.user_id), 'role', m.role,
        'team', private.user_module(m.organization_id, m.user_id, 'ideas')) order by private.chat_name(m.user_id))
      from public.organization_memberships m where m.organization_id = v2_ideas.organization_id and m.active and m.role <> 'Tanner'), '[]'::jsonb),
    'ideas', coalesce((select jsonb_agg(private.idea_json(i) order by i.status, i.position, i.created_at)
      from app.ideas i where i.organization_id = v2_ideas.organization_id and (include_archived or i.status <> 'archived')
        and (v_todo or i.owner_user_id = v_yo or i.created_by = v_yo)), '[]'::jsonb));
end $$;

create or replace function public.v2_save_idea(organization_id uuid, idea jsonb)
returns jsonb language plpgsql security definer set search_path to 'pg_catalog','app','public','private' as $$
declare v_id uuid := nullif(idea->>'id', '')::uuid; v_row app.ideas; v_status text := coalesce(nullif(idea->>'status', ''), 'idea');
  v_owner uuid := nullif(idea->>'ownerId', '')::uuid; v_check jsonb := coalesce(idea->'checklist', '[]'::jsonb);
  v_link text := nullif(btrim(idea->>'linkUrl'), ''); v_yo uuid := (select auth.uid()); v_todo boolean;
begin
  if not private.puede_ideas(organization_id) then raise exception 'Not authorized'; end if;
  v_todo := private.edita_banco_ideas(organization_id);
  if v_id is null and not v_todo then raise exception 'Not authorized'; end if;
  if coalesce(length(btrim(idea->>'title')), 0) = 0 then raise exception 'Ponle un título a la idea'; end if;
  if v_status not in ('idea', 'todo', 'doing', 'done') then raise exception 'Columna no válida'; end if;
  if jsonb_typeof(v_check) <> 'array' or jsonb_array_length(v_check) > 50 then raise exception 'La lista de pendientes no es válida'; end if;
  if v_link is not null and (length(v_link) > 1000 or v_link !~* '^https?://[^\s]+$') then raise exception 'Ese link no es válido'; end if;
  if v_owner is not null and not exists (select 1 from public.organization_memberships m where m.organization_id = v2_save_idea.organization_id
       and m.user_id = v_owner and m.active and m.role <> 'Tanner') then raise exception 'El responsable no es del staff'; end if;
  if v_id is null then
    insert into app.ideas(organization_id, title, notes, status, area, priority, owner_user_id, due_date, checklist, position, created_by, created_by_name, done_at, link_url)
    values (v2_save_idea.organization_id, btrim(idea->>'title'), nullif(btrim(idea->>'notes'), ''), v_status, nullif(btrim(idea->>'area'), ''),
      coalesce(nullif(idea->>'priority', ''), 'media'), v_owner, nullif(idea->>'dueDate', '')::date, v_check,
      coalesce((select min(x.position) - 1 from app.ideas x where x.organization_id = v2_save_idea.organization_id and x.status = v_status), 0),
      v_yo, private.nombre_actor(), case when v_status = 'done' then now() end, v_link)
    returning * into v_row;
  else
    update app.ideas i set title = btrim(idea->>'title'), notes = nullif(btrim(idea->>'notes'), ''), status = v_status,
      area = nullif(btrim(idea->>'area'), ''), priority = coalesce(nullif(idea->>'priority', ''), 'media'), owner_user_id = v_owner,
      due_date = nullif(idea->>'dueDate', '')::date, checklist = v_check, updated_at = now(),
      -- Una pantalla vieja no manda linkUrl: no se borra.
      link_url = case when idea ? 'linkUrl' then v_link else i.link_url end,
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
  v_todo := private.edita_banco_ideas(organization_id);
  update app.ideas i set status = v2_move_idea.status, position = coalesce(v2_move_idea.pos, i.position), updated_at = now(),
    done_at = case when v2_move_idea.status = 'done' then coalesce(i.done_at, now()) end
   where i.id = idea_id and i.organization_id = v2_move_idea.organization_id and i.status <> 'archived'
     and (v_todo or i.owner_user_id = v_yo or i.created_by = v_yo)
  returning * into v_row;
  if v_row.id is null then raise exception 'Esa idea ya no existe'; end if;
  return private.idea_json(v_row);
end $$;

-- A quién le toca y para cuándo. Sin persona, la idea vuelve a quedar libre.
create function public.v2_assign_idea(organization_id uuid, idea_id uuid, owner_id uuid, due_date date default null)
returns jsonb language plpgsql security definer set search_path to 'pg_catalog','app','public','private' as $$
declare v_row app.ideas; v_yo uuid := (select auth.uid()); v_todo boolean;
begin
  if not private.puede_ideas(organization_id) then raise exception 'Not authorized'; end if;
  v_todo := private.edita_banco_ideas(organization_id);
  if owner_id is not null and not exists (select 1 from public.organization_memberships m where m.organization_id = v2_assign_idea.organization_id
       and m.user_id = owner_id and m.active and m.role <> 'Tanner') then raise exception 'Esa persona no es del staff'; end if;
  update app.ideas i set owner_user_id = v2_assign_idea.owner_id, due_date = case when v2_assign_idea.owner_id is null then null else v2_assign_idea.due_date end,
    status = case when v2_assign_idea.owner_id is null then 'idea' else 'doing' end, done_at = null, updated_at = now()
   where i.id = v2_assign_idea.idea_id and i.organization_id = v2_assign_idea.organization_id and i.status <> 'archived'
     and (v_todo or i.owner_user_id = v_yo or i.created_by = v_yo)
  returning * into v_row;
  if v_row.id is null then raise exception 'Esa idea ya no existe'; end if;
  return private.idea_json(v_row);
end $$;
revoke all on function public.v2_assign_idea(uuid, uuid, uuid, date) from public, anon;
grant execute on function public.v2_assign_idea(uuid, uuid, uuid, date) to authenticated;

/* ---------- La foto ---------- */
-- organizations/<club>/ideas/<idea>/foto-<sello>[-thumb].webp
create function private.puede_foto_de_idea(p_name text, p_write boolean)
returns boolean language plpgsql stable security definer set search_path to '' as $$
declare v_org uuid; v_idea uuid; v_yo uuid := (select auth.uid());
begin
  if p_name !~ '^organizations/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/ideas/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/foto-[0-9]{10,16}(-thumb)?\.(jpg|jpeg|png|webp)$' then return false; end if;
  v_org := split_part(p_name, '/', 2)::uuid; v_idea := split_part(p_name, '/', 4)::uuid;
  if not private.puede_ideas(v_org) then return false; end if;
  return exists (select 1 from app.ideas i where i.id = v_idea and i.organization_id = v_org
    and (i.owner_user_id = v_yo or i.created_by = v_yo
      or case when p_write then private.edita_banco_ideas(v_org) else private.ve_banco_ideas(v_org) end));
end $$;
create function private.foto_de_idea_en_uso(p_name text)
returns boolean language sql stable security definer set search_path to '' as $$
  select exists (select 1 from app.ideas i where p_name in (i.photo_path, i.photo_thumb_path))
$$;
revoke all on function private.puede_foto_de_idea(text, boolean), private.foto_de_idea_en_uso(text) from public, anon;
grant execute on function private.puede_foto_de_idea(text, boolean), private.foto_de_idea_en_uso(text) to authenticated;

create policy tanneros_idea_photo_read on storage.objects for select to authenticated
  using (bucket_id = 'tanneros-private' and split_part(name, '/', 3) = 'ideas' and private.puede_foto_de_idea(name, false));
create policy tanneros_idea_photo_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'tanneros-private' and split_part(name, '/', 3) = 'ideas' and private.puede_foto_de_idea(name, true));
-- Se borra la que ya se cambió o se quitó, nunca la que está puesta.
create policy tanneros_idea_photo_delete on storage.objects for delete to authenticated
  using (bucket_id = 'tanneros-private' and split_part(name, '/', 3) = 'ideas' and private.puede_foto_de_idea(name, true) and not private.foto_de_idea_en_uso(name));

create function public.v2_set_idea_photo(organization_id uuid, idea_id uuid, photo_path text, photo_thumb_path text)
returns jsonb language plpgsql security definer set search_path to 'pg_catalog','app','public','private' as $$
declare v_row app.ideas; v_yo uuid := (select auth.uid()); v_base text := 'organizations/' || organization_id || '/ideas/' || idea_id || '/';
begin
  if not private.puede_ideas(organization_id) then raise exception 'Not authorized'; end if;
  if (v2_set_idea_photo.photo_path is null) <> (v2_set_idea_photo.photo_thumb_path is null) then raise exception 'Invalid photo path'; end if;
  if v2_set_idea_photo.photo_path is not null and not (
       starts_with(v2_set_idea_photo.photo_path, v_base) and substr(v2_set_idea_photo.photo_path, length(v_base) + 1) ~ '^foto-[0-9]{10,16}\.(jpg|jpeg|png|webp)$'
   and starts_with(v2_set_idea_photo.photo_thumb_path, v_base) and substr(v2_set_idea_photo.photo_thumb_path, length(v_base) + 1) ~ '^foto-[0-9]{10,16}-thumb\.(jpg|jpeg|png|webp)$')
    then raise exception 'Invalid photo path'; end if;
  update app.ideas i set photo_path = v2_set_idea_photo.photo_path, photo_thumb_path = v2_set_idea_photo.photo_thumb_path, updated_at = now()
   where i.id = v2_set_idea_photo.idea_id and i.organization_id = v2_set_idea_photo.organization_id and i.status <> 'archived'
     and (private.edita_banco_ideas(i.organization_id) or i.owner_user_id = v_yo or i.created_by = v_yo)
  returning * into v_row;
  if v_row.id is null then raise exception 'Esa idea ya no existe'; end if;
  return private.idea_json(v_row);
end $$;
revoke all on function public.v2_set_idea_photo(uuid, uuid, text, text) from public, anon;
grant execute on function public.v2_set_idea_photo(uuid, uuid, text, text) to authenticated;

/* ---------- Avisos ---------- */
create function private.avisa_de_idea(p_org uuid, p_user uuid, p_source text, p_idea uuid, p_titulo text, p_texto text)
returns void language plpgsql security definer set search_path to '' as $$
begin
  if not exists (select 1 from public.organization_memberships m where m.organization_id = p_org and m.user_id = p_user and m.active) then return; end if;
  insert into app.announcements(organization_id, title, body, source, source_id, audience_type, audience_value, published_by)
  values (p_org, p_titulo, p_texto, p_source, p_idea, 'user', p_user::text, null);
  perform private.notify_push(p_org, p_titulo, p_texto, 'user', p_user::text, '/ideas/?idea=' || p_idea);
end $$;

create or replace function private.avisa_avance_de_idea()
returns trigger language plpgsql security definer set search_path to '' as $$
declare v_source text := 'idea_' || new.status;
begin
  if new.created_by is null or new.created_by is not distinct from (select auth.uid()) then return new; end if;
  -- Si le tocó a quien la propuso, ya le llega "Te toca una idea".
  if new.status = 'doing' and new.owner_user_id = new.created_by then return new; end if;
  if exists (select 1 from app.announcements a where a.organization_id = new.organization_id and a.source = v_source and a.source_id = new.id) then return new; end if;
  perform private.avisa_de_idea(new.organization_id, new.created_by, v_source, new.id,
    case new.status when 'done' then 'Tu idea ya se hizo' else 'Tu idea ya está en proceso' end, new.title);
  return new;
end $$;

create function private.avisa_asignacion_de_idea()
returns trigger language plpgsql security definer set search_path to '' as $$
begin
  if new.owner_user_id is null or new.status in ('done', 'archived') or new.owner_user_id is not distinct from (select auth.uid()) then return new; end if;
  if tg_op = 'UPDATE' and new.owner_user_id is not distinct from old.owner_user_id then return new; end if;
  perform private.avisa_de_idea(new.organization_id, new.owner_user_id, 'idea_asignada', new.id, 'Te toca una idea',
    new.title || case when new.due_date is not null then ' · para el ' || to_char(new.due_date, 'DD/MM') else '' end);
  return new;
end $$;
create trigger ideas_avisa_asignacion after insert or update of owner_user_id on app.ideas
  for each row execute function private.avisa_asignacion_de_idea();

-- El día que vence, de 9 a 20 h del club, una vez.
create function private.avisa_ideas_que_vencen()
returns integer language plpgsql security definer set search_path to '' as $$
declare r record; v_n int := 0;
begin
  for r in
    select i.id, i.organization_id, i.owner_user_id, i.title, o.tz
      from app.ideas i
      join (select id, coalesce(nullif(timezone, ''), 'America/Mexico_City') tz from public.organizations where status = 'active') o on o.id = i.organization_id
     where i.owner_user_id is not null and i.status not in ('done', 'archived') and i.due_date = (now() at time zone o.tz)::date
       and extract(hour from now() at time zone o.tz) between 9 and 20
       and not exists (select 1 from app.announcements a where a.organization_id = i.organization_id and a.source = 'idea_vence' and a.source_id = i.id
             and a.audience_value = i.owner_user_id::text and (a.published_at at time zone o.tz)::date = i.due_date)
  loop
    perform private.avisa_de_idea(r.organization_id, r.owner_user_id, 'idea_vence', r.id, 'Tu idea es para hoy', r.title);
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;
revoke all on function private.avisa_de_idea(uuid, uuid, text, uuid, text, text), private.avisa_asignacion_de_idea(), private.avisa_ideas_que_vencen() from public, anon, authenticated;
select cron.schedule('tanneros-ideas-que-vencen', '37 * * * *', 'select private.avisa_ideas_que_vencen();');
;
