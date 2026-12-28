-- h193 · Mis jugadores: capitán, subcapitán y nota rápida; ¿se entrenó? (28/12/2026)
--
-- Presidencia (28/12/2026), después de la auditoría para capacitar a los
-- formadores:
--   "me gustaría que los profes pudieran ver, estos son tus jugadores
--    registrados, así como asignar a tu capitán y a tu subcapitán"
--   "No hay una nota rápida por niño. Pues pongámosela."
--   "sesión impartida, no existe como registro propio... lo que tú me digas
--    que es lo mejor"
--
-- 1) Capitán y subcapitán por categoría y temporada. Uno de cada uno; si se
--    nombra a otro, el anterior deja el cargo. Si el capitán pasa a
--    subcapitán, deja de ser capitán.
-- 2) Nota rápida por niño: observación continua entre evaluaciones. Sólo la
--    ve el staff que trabaja con el niño (sus profes y Dirección), nunca la
--    familia. Se puede anular (no se borra), igual que las observaciones de
--    sesión.
-- 3) ¿Se entrenó? Guardar la lista ya marca la sesión como impartida
--    (status 'completed'), y "No se entrenó" usa la cancelación con motivo
--    que ya existía (v2_cancel_attendance_session). Aquí sólo se suma el
--    conteo de la temporada: impartidas, no se entrenó (por motivo) y sin
--    registro. Sin registro NO es "no se entrenó": es que falta la lista.

-- ── 1) Capitanes ────────────────────────────────────────────────────────
create table if not exists app.category_captains (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  category_id uuid not null references app.categories(id) on delete cascade,
  season_id uuid not null references app.seasons(id) on delete cascade,
  role text not null check (role in ('capitan', 'subcapitan')),
  player_id uuid not null references app.players(id) on delete cascade,
  assigned_by uuid references auth.users(id) on delete set null,
  assigned_at timestamptz not null default now(),
  unique (category_id, season_id, role)
);
create index if not exists category_captains_player_idx on app.category_captains(player_id);
alter table app.category_captains enable row level security;
revoke all on app.category_captains from anon, authenticated;

-- ── 2) Notas rápidas ────────────────────────────────────────────────────
create table if not exists app.player_quick_notes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  player_id uuid not null references app.players(id) on delete cascade,
  category_id uuid references app.categories(id) on delete set null,
  body text not null check (char_length(btrim(body)) between 1 and 280),
  author_user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  voided_at timestamptz,
  voided_by uuid references auth.users(id) on delete set null
);
create index if not exists player_quick_notes_player_idx on app.player_quick_notes(player_id, created_at desc);
alter table app.player_quick_notes enable row level security;
revoke all on app.player_quick_notes from anon, authenticated;

-- Quién trabaja con una categoría: sus profes asignados, Dirección y Presidencia.
create or replace function private.coaches_category(p_organization_id uuid, p_category_id uuid)
returns boolean
language sql stable security definer set search_path to ''
as $$
  select private.is_presidency(p_organization_id)
      or private.has_module_access(p_organization_id, 'formacion_direccion', false)
      or p_category_id in (select x from private.my_category_ids(p_organization_id) x)
$$;
revoke all on function private.coaches_category(uuid, uuid) from public, anon, authenticated;

-- La categoría activa en la que hoy está inscrito un jugador.
create or replace function private.player_active_category(p_organization_id uuid, p_player_id uuid)
returns uuid
language sql stable security definer set search_path to ''
as $$
  select pe.category_id from app.player_enrollments pe
    join app.categories c on c.id = pe.category_id and c.status = 'active'
   where pe.organization_id = p_organization_id and pe.player_id = p_player_id and pe.status = 'active'
     and (pe.ends_on is null or pe.ends_on >= private.hoy_mx())
   order by pe.starts_on desc nulls last limit 1
$$;
revoke all on function private.player_active_category(uuid, uuid) from public, anon, authenticated;

-- Mis jugadores: las categorías que entreno (Dirección: todas las activas con
-- etapa), con sus jugadores, capitán, subcapitán y su última nota.
create or replace function private.query_my_players(p_organization_id uuid)
returns jsonb
language plpgsql stable security definer set search_path to ''
as $$
declare v_t app.seasons; v_dir boolean;
begin
  if not (private.is_presidency(p_organization_id) or private.has_module_access(p_organization_id, 'formacion', false)
          or private.has_module_access(p_organization_id, 'formacion_direccion', false)) then
    raise exception 'Not authorized';
  end if;
  v_dir := private.is_presidency(p_organization_id) or private.has_module_access(p_organization_id, 'formacion_direccion', false);
  v_t := private.season_current_or_next(p_organization_id, private.hoy_mx());
  return jsonb_build_object(
    'season', case when v_t.id is null then null else jsonb_build_object('id', v_t.id, 'name', v_t.name) end,
    'categories', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name,
        'players', coalesce((
          select jsonb_agg(jsonb_build_object('id', p.id, 'firstName', p.first_name, 'lastName', p.last_name,
                   'jersey', p.jersey_number,
                   'role', (select cc.role from app.category_captains cc where cc.category_id = c.id and cc.season_id = v_t.id and cc.player_id = p.id),
                   'notes', (select count(*) from app.player_quick_notes n where n.player_id = p.id and n.voided_at is null),
                   'lastNote', (select jsonb_build_object('body', n.body, 'at', n.created_at) from app.player_quick_notes n
                                 where n.player_id = p.id and n.voided_at is null order by n.created_at desc limit 1))
                 order by p.first_name, p.last_name)
            from app.player_enrollments pe join app.players p on p.id = pe.player_id
           where pe.organization_id = p_organization_id and pe.category_id = c.id and pe.status = 'active'
             and (pe.ends_on is null or pe.ends_on >= private.hoy_mx())
             and p.archived_at is null and p.withdrawn_at is null), '[]'::jsonb))
        order by c.sort_order, c.name)
        from app.categories c
       where c.organization_id = p_organization_id and c.status = 'active' and c.stage is not null
         and (v_dir or c.id in (select x from private.my_category_ids(p_organization_id) x))), '[]'::jsonb));
end $$;
revoke all on function private.query_my_players(uuid) from public, anon, authenticated;

-- Nombrar capitán o subcapitán (player null = quitar ese cargo).
create or replace function private.command_set_captain(p_organization_id uuid, p_category_id uuid, p_role text, p_player_id uuid)
returns jsonb
language plpgsql security definer set search_path to ''
as $$
declare v_t app.seasons;
begin
  if p_role not in ('capitan', 'subcapitan') then raise exception 'Cargo inválido'; end if;
  if not (private.has_module_access(p_organization_id, 'formacion', false) or private.has_module_access(p_organization_id, 'formacion_direccion', false)
          or private.is_presidency(p_organization_id))
     or not private.coaches_category(p_organization_id, p_category_id) then
    raise exception 'Sólo el staff de esa categoría nombra a su capitán';
  end if;
  v_t := private.season_current_or_next(p_organization_id, private.hoy_mx());
  if v_t.id is null then raise exception 'No hay temporada configurada'; end if;

  if p_player_id is null then
    delete from app.category_captains where category_id = p_category_id and season_id = v_t.id and role = p_role;
  else
    if private.player_active_category(p_organization_id, p_player_id) is distinct from p_category_id then
      raise exception 'Ese jugador no está en esta categoría';
    end if;
    -- Un niño tiene un solo cargo: si era el otro, lo deja.
    delete from app.category_captains where category_id = p_category_id and season_id = v_t.id and player_id = p_player_id;
    insert into app.category_captains(organization_id, category_id, season_id, role, player_id, assigned_by)
    values (p_organization_id, p_category_id, v_t.id, p_role, p_player_id, (select auth.uid()))
    on conflict (category_id, season_id, role) do update
      set player_id = excluded.player_id, assigned_by = excluded.assigned_by, assigned_at = now();
  end if;
  insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload, actor_user_id)
  values (p_organization_id, 'CategoryCaptainSet', 'category', p_category_id,
          jsonb_build_object('seasonId', v_t.id, 'role', p_role, 'playerId', p_player_id), (select auth.uid()));
  return jsonb_build_object('categoryId', p_category_id, 'role', p_role, 'playerId', p_player_id, 'season', v_t.name);
end $$;
revoke all on function private.command_set_captain(uuid, uuid, text, uuid) from public, anon, authenticated;

create or replace function private.command_add_player_note(p_organization_id uuid, p_player_id uuid, p_body text)
returns jsonb
language plpgsql security definer set search_path to ''
as $$
declare v_cat uuid := private.player_active_category(p_organization_id, p_player_id); v_id uuid;
  v_body text := nullif(left(btrim(coalesce(p_body, '')), 280), '');
begin
  if v_body is null then raise exception 'Escribe la nota'; end if;
  if v_cat is null or not private.coaches_category(p_organization_id, v_cat) then
    raise exception 'Sólo el staff de su categoría escribe notas';
  end if;
  insert into app.player_quick_notes(organization_id, player_id, category_id, body, author_user_id)
  values (p_organization_id, p_player_id, v_cat, v_body, (select auth.uid())) returning id into v_id;
  insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload, actor_user_id)
  values (p_organization_id, 'PlayerNoteAdded', 'player', p_player_id, jsonb_build_object('noteId', v_id), (select auth.uid()));
  return jsonb_build_object('id', v_id);
end $$;
revoke all on function private.command_add_player_note(uuid, uuid, text) from public, anon, authenticated;

-- Anula su autor o Dirección. No se borra.
create or replace function private.command_void_player_note(p_organization_id uuid, p_note_id uuid)
returns boolean
language plpgsql security definer set search_path to ''
as $$
declare v_n app.player_quick_notes;
begin
  select * into v_n from app.player_quick_notes where id = p_note_id and organization_id = p_organization_id;
  if v_n.id is null then raise exception 'Esa nota ya no está'; end if;
  if not (v_n.author_user_id = (select auth.uid()) or private.is_presidency(p_organization_id)
          or private.has_module_access(p_organization_id, 'formacion_direccion', true)) then
    raise exception 'Sólo quien la escribió la puede quitar';
  end if;
  update app.player_quick_notes set voided_at = now(), voided_by = (select auth.uid()) where id = p_note_id and voided_at is null;
  return true;
end $$;
revoke all on function private.command_void_player_note(uuid, uuid) from public, anon, authenticated;

create or replace function private.query_player_notes(p_organization_id uuid, p_player_id uuid)
returns jsonb
language plpgsql stable security definer set search_path to ''
as $$
declare v_cat uuid := private.player_active_category(p_organization_id, p_player_id);
begin
  if not (private.is_presidency(p_organization_id) or private.has_module_access(p_organization_id, 'formacion_direccion', false)
          or (v_cat is not null and v_cat in (select x from private.my_category_ids(p_organization_id) x))) then
    raise exception 'Not authorized';
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'body', n.body, 'at', n.created_at,
            'by', coalesce(nullif(btrim(pr.display_name), ''), 'Staff'), 'mine', n.author_user_id = (select auth.uid())) order by n.created_at desc)
      from app.player_quick_notes n left join public.profiles pr on pr.user_id = n.author_user_id
     where n.organization_id = p_organization_id and n.player_id = p_player_id and n.voided_at is null), '[]'::jsonb);
end $$;
revoke all on function private.query_player_notes(uuid, uuid) from public, anon, authenticated;

-- ── 3) ¿Se entrenó? (temporada) ────────────────────────────────────────
create or replace function private.query_season_sessions(p_organization_id uuid, p_season_id uuid default null)
returns jsonb
language plpgsql stable security definer set search_path to ''
as $$
declare v_t app.seasons; v_tz text := coalesce(private.formation_settings(p_organization_id)->>'tz', 'America/Mexico_City');
begin
  if not (private.is_presidency(p_organization_id) or private.has_module_access(p_organization_id, 'formacion', false)
          or private.has_module_access(p_organization_id, 'formacion_direccion', false)) then
    raise exception 'Not authorized';
  end if;
  if p_season_id is not null then
    select * into v_t from app.seasons s where s.id = p_season_id and s.organization_id = p_organization_id and s.metadata ? 'tipo';
  else
    v_t := private.season_current_or_next(p_organization_id, private.hoy_mx());
  end if;
  if v_t.id is null then return null; end if;
  return (
    with ses as (
      select s.status, nullif(btrim(s.metadata->>'cancelReason'), '') as motivo
        from app.sessions s join app.categories c on c.id = s.category_id and c.status = 'active'
       where s.organization_id = p_organization_id and s.session_type = 'training'
         and (s.starts_at at time zone v_tz)::date between v_t.starts_on and least(v_t.ends_on, private.hoy_mx())
         and s.starts_at < now())
    select jsonb_build_object(
      'season', jsonb_build_object('id', v_t.id, 'name', v_t.name),
      'total', (select count(*) from ses),
      'impartidas', (select count(*) from ses where status = 'completed'),
      'noSeEntreno', (select count(*) from ses where status = 'cancelled'),
      'sinRegistro', (select count(*) from ses where status not in ('completed', 'cancelled')),
      'motivos', coalesce((select jsonb_agg(jsonb_build_object('motivo', m, 'n', n) order by n desc, m)
          from (select coalesce(motivo, 'Sin motivo') m, count(*) n from ses where status = 'cancelled' group by 1) x), '[]'::jsonb)));
end $$;
revoke all on function private.query_season_sessions(uuid, uuid) from public, anon, authenticated;

-- ── Envolturas ──────────────────────────────────────────────────────────
create or replace function public.v2_my_players(organization_id uuid)
returns jsonb language sql stable security definer set search_path to '' as $$
  select private.query_my_players(organization_id) $$;
revoke all on function public.v2_my_players(uuid) from public, anon;
grant execute on function public.v2_my_players(uuid) to authenticated;

create or replace function public.v2_set_captain(organization_id uuid, category_id uuid, role text, player_id uuid)
returns jsonb language sql security definer set search_path to '' as $$
  select private.command_set_captain(organization_id, category_id, role, player_id) $$;
revoke all on function public.v2_set_captain(uuid, uuid, text, uuid) from public, anon;
grant execute on function public.v2_set_captain(uuid, uuid, text, uuid) to authenticated;

create or replace function public.v2_add_player_note(organization_id uuid, player_id uuid, body text)
returns jsonb language sql security definer set search_path to '' as $$
  select private.command_add_player_note(organization_id, player_id, body) $$;
revoke all on function public.v2_add_player_note(uuid, uuid, text) from public, anon;
grant execute on function public.v2_add_player_note(uuid, uuid, text) to authenticated;

create or replace function public.v2_void_player_note(organization_id uuid, note_id uuid)
returns boolean language sql security definer set search_path to '' as $$
  select private.command_void_player_note(organization_id, note_id) $$;
revoke all on function public.v2_void_player_note(uuid, uuid) from public, anon;
grant execute on function public.v2_void_player_note(uuid, uuid) to authenticated;

create or replace function public.v2_player_notes(organization_id uuid, player_id uuid)
returns jsonb language sql stable security definer set search_path to '' as $$
  select private.query_player_notes(organization_id, player_id) $$;
revoke all on function public.v2_player_notes(uuid, uuid) from public, anon;
grant execute on function public.v2_player_notes(uuid, uuid) to authenticated;

create or replace function public.v2_season_sessions(organization_id uuid, season_id uuid default null)
returns jsonb language sql stable security definer set search_path to '' as $$
  select private.query_season_sessions(organization_id, season_id) $$;
revoke all on function public.v2_season_sessions(uuid, uuid) from public, anon;
grant execute on function public.v2_season_sessions(uuid, uuid) to authenticated;

-- "No se entrenó" no puede borrar una lista que sí se tomó.
create or replace function private.command_cancel_attendance_session(p_organization_id uuid, p_session_id uuid, p_reason text)
returns boolean
language plpgsql security definer set search_path to ''
as $$
declare v_status text;
begin
  if not private.has_module_access(p_organization_id,'attendance',true) then
    raise exception 'Not authorized';
  end if;
  if not private.can_touch_session(p_organization_id, p_session_id) then
    raise exception 'Not authorized';
  end if;
  if nullif(trim(coalesce(p_reason,'')),'') is null then
    raise exception 'Cancellation reason required';
  end if;

  select s.status into v_status from app.sessions s
  where s.id = p_session_id and s.organization_id = p_organization_id;
  if not found then raise exception 'Session not found'; end if;
  if v_status = 'cancelled' then return true; end if;
  if exists (select 1 from app.attendance_records a where a.session_id = p_session_id) then
    raise exception 'Esta sesión ya tiene lista: sí se entrenó';
  end if;

  update app.sessions
     set status = 'cancelled',
         notes = trim(both E'\n' from coalesce(notes,'') || E'\n' || 'Cancelada: ' || trim(p_reason)),
         metadata = coalesce(metadata,'{}'::jsonb) || jsonb_build_object(
           'cancelledAt', now(),
           'cancelledBy', (select auth.uid()),
           'cancelReason', trim(p_reason)),
         updated_at = now()
   where id = p_session_id and organization_id = p_organization_id;

  insert into app.domain_events(organization_id,event_type,aggregate_type,aggregate_id,payload,actor)
  values(p_organization_id,'AttendanceSessionCancelled','session',p_session_id,
         jsonb_build_object('reason',trim(p_reason)),(select auth.uid())::text);
  return true;
end
$$;
revoke all on function private.command_cancel_attendance_session(uuid, uuid, text) from public, anon, authenticated;
