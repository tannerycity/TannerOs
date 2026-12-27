-- h182 · Crecer: a quién escribirle hoy (27/12/2026).
--
-- Presidencia: "esa pantallita de crecer... yo la pondría en marketing, para
-- que el encargado del marketing se encargue de eso" y "¿cómo le vamos a hacer
-- para que los profes le escriban?".
--   1. Registros sin contestar: los escribe el encargado (3 mensajes, como en Fichajes).
--   2. Tanners que están faltando: 2 faltas seguidas, o nuevos que bajaron el
--      ritmo. Primero le sale al profe al guardar su lista; si en 24 horas no
--      escribió, pasa al encargado.
--   3. Quién recomendó, para darle las gracias.
-- El encargado es un dato de cada club, no un nombre en el código. Sólo se
-- escribe a mamá, papá o tutor; la app nunca manda sola: abre WhatsApp.

create table app.growth_owners (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  user_id uuid not null,
  updated_by uuid,
  updated_at timestamptz not null default now()
);
create table app.growth_contacts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  kind text not null check (kind in ('registro', 'tanner', 'gracias')),
  prospect_id uuid references app.prospects(id) on delete cascade,
  player_id uuid references app.players(id) on delete cascade,
  reference text check (length(reference) <= 160),
  reason text check (reason in ('faltas', 'ritmo')),
  by_coach boolean not null default false,
  sent_by uuid,
  sent_at timestamptz not null default now(),
  check ((kind = 'registro' and prospect_id is not null) or (kind = 'tanner' and player_id is not null) or (kind = 'gracias' and reference is not null))
);
create index on app.growth_contacts (organization_id, sent_at desc);
create index on app.growth_contacts (player_id, sent_at desc) where player_id is not null;
create index on app.growth_contacts (prospect_id) where prospect_id is not null;
alter table app.growth_owners enable row level security;
alter table app.growth_contacts enable row level security;
revoke all on app.growth_owners, app.growth_contacts from public, anon, authenticated;

-- Aquí salen teléfonos de familias: no basta con ver Patrocinadores.
create or replace function private.puede_crecer(p_org uuid, p_user uuid)
returns boolean language sql stable security definer set search_path to '' as $$
  select exists (select 1 from public.organization_memberships m where m.organization_id = p_org and m.user_id = p_user and m.active
           and m.role in ('Presidencia', 'Marketing'))
     and private.user_module(p_org, p_user, 'patrocinadores', true)
$$;
create or replace function private.ve_crecer(p_org uuid)
returns boolean language sql stable security definer set search_path to '' as $$
  select private.is_active_member(p_org) and private.puede_crecer(p_org, (select auth.uid()))
$$;
create or replace function private.tel10(p text)
returns text language sql immutable set search_path to '' as $$
  select case when length(regexp_replace(coalesce(p, ''), '\D', '', 'g')) >= 10 then right(regexp_replace(p, '\D', '', 'g'), 10) end
$$;
create or replace function private.clave_nombre(p text)
returns text language sql stable set search_path to '' as $$
  select btrim(regexp_replace(lower(public.unaccent(coalesce(p, ''))), '[^a-z0-9]+', ' ', 'g'))
$$;

-- El tutor al que se le escribe: el principal con teléfono.
create or replace function private.tutor_para_escribir(p_org uuid, p_player uuid)
returns jsonb language sql stable security definer set search_path to '' as $$
  select jsonb_build_object('name', btrim(coalesce(g.first_name, '')), 'phone', g.phone)
    from app.player_guardians pg join app.guardians g on g.id = pg.guardian_id and g.organization_id = pg.organization_id
   where pg.organization_id = p_org and pg.player_id = p_player and private.tel10(g.phone) is not null and coalesce(g.status, 'active') = 'active'
   order by pg.is_primary desc nulls last, g.created_at limit 1
$$;

create or replace function private.registros_por_escribir(p_org uuid)
returns table(id uuid, paso int, desde timestamptz) language sql stable security definer set search_path to '' as $$
  select p.id, x.n + 1, t.toque
    from app.prospects p
    cross join lateral (select case when jsonb_typeof(p.metadata->'followupMessages') = 'array' then jsonb_array_length(p.metadata->'followupMessages') else 0 end n) x
    cross join lateral (select greatest(p.created_at, (select max(e.occurred_at) from app.domain_events e where e.organization_id = p.organization_id
        and e.aggregate_type = 'prospect' and e.aggregate_id = p.id and e.event_type = 'ProspectFollowupUpdated')) toque) t
   where p.organization_id = p_org and p.archived_at is null and p.converted_player_id is null
     and p.status in ('new', 'contacted', 'trial_scheduled', 'trial_completed')
     and coalesce(p.source, '') <> 'legacy_import' and p.created_at > now() - interval '180 days'
     and private.tel10(p.phone) is not null and x.n < 3
     and case when p.next_action_at is not null then p.next_action_at <= now()
              when p.status = 'new' then true else t.toque < now() - interval '7 days' end
     -- Si ese niño ya es Tanner activo, no se le invita otra vez.
     and not exists (select 1 from app.players pl join app.player_guardians pg on pg.player_id = pl.id join app.guardians g on g.id = pg.guardian_id
        where pl.organization_id = p_org and pl.status = 'active' and private.tel10(g.phone) = private.tel10(p.phone)
          and split_part(private.clave_nombre(pl.first_name), ' ', 1) = split_part(private.clave_nombre(p.first_name), ' ', 1))
$$;

-- Una falta justificada no cuenta ni corta la racha. Después de escribirle,
-- vuelve a salir sólo si falta otras 2 veces.
create or replace function private.tanners_que_faltan(p_org uuid)
returns table(player_id uuid, motivo text, faltas int, ultima timestamptz, session_id uuid, category_id uuid, registrada timestamptz, vinieron int, de int)
language sql stable security definer set search_path to '' as $$
  with marcas as (
    select a.player_id, a.status in ('present', 'late') vino, s.starts_at, s.id sid, s.category_id, a.recorded_at, p.joined_at,
           row_number() over (partition by a.player_id order by s.starts_at desc, s.id) k
      from app.attendance_records a
      join app.sessions s on s.id = a.session_id and s.organization_id = a.organization_id
      join app.players p on p.id = a.player_id and p.organization_id = a.organization_id
     where a.organization_id = p_org and p.status = 'active' and p.archived_at is null and (p.pause_until is null or p.pause_until < private.hoy_mx())
       and s.academy_id is null and s.program_id is null and s.status <> 'cancelled' and s.starts_at <= now() and a.status in ('present', 'late', 'absent')
  ), toque as (
    select c.player_id, max(c.sent_at) at from app.growth_contacts c where c.organization_id = p_org and c.kind = 'tanner' group by 1
  ), r as (
    select m.player_id, max(m.joined_at) joined_at, max(m.starts_at) filter (where m.vino) vino_at, max(t.at) toque,
           max(m.starts_at) ultima, max(m.recorded_at) filter (where m.k = 1) registrada,
           (array_agg(m.sid order by m.k))[1] sid, (array_agg(m.category_id order by m.k))[1] cat,
           count(*) filter (where m.starts_at > now() - interval '35 days')::int de,
           count(*) filter (where m.vino and m.starts_at > now() - interval '35 days')::int vinieron
      from marcas m left join toque t on t.player_id = m.player_id group by m.player_id
  ), f as (
    select r.*, (select count(*) from marcas m where m.player_id = r.player_id and m.starts_at > coalesce(r.vino_at, '-infinity'))::int racha,
           (select count(*) from marcas m where m.player_id = r.player_id and m.starts_at > greatest(coalesce(r.vino_at, '-infinity'), coalesce(r.toque, '-infinity')))::int nuevas
      from r
  )
  select f.player_id, case when f.racha >= 2 then 'faltas' else 'ritmo' end, f.racha, f.ultima, f.sid, f.cat, f.registrada, f.vinieron, f.de
    from f
   where f.ultima > now() - interval '45 days'
     and ((f.racha >= 2 and f.nuevas >= 2)
       or (f.racha < 2 and f.joined_at > private.hoy_mx() - 90 and f.de >= 4 and f.vinieron * 2 <= f.de and (f.toque is null or f.toque < now() - interval '21 days')))
$$;

-- Los formadores de la categoría; si no hay, quien la tenga asignada.
create or replace function private.profes_de(p_org uuid, p_category uuid)
returns text[] language sql stable security definer set search_path to '' as $$
  with s as (select private.chat_name(a.user_id) n, m.role = 'Formadores' f from app.category_staff_assignments a
      join public.organization_memberships m on m.organization_id = a.organization_id and m.user_id = a.user_id and m.active
     where a.organization_id = p_org and a.category_id = p_category)
  select coalesce(array_agg(n order by n) filter (where f), array_agg(n order by n), '{}') from s
$$;
create or replace function private.le_toca_al_profe(p_org uuid, p_category uuid, p_registrada timestamptz, p_motivo text)
returns boolean language sql stable security definer set search_path to '' as $$
  select p_motivo = 'faltas' and p_registrada > now() - interval '24 hours' and cardinality(private.profes_de(p_org, p_category)) > 0
$$;

create or replace function public.v2_crecer(organization_id uuid)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare o uuid := organization_id;
begin
  if not private.ve_crecer(o) then raise exception 'Not authorized'; end if;
  return jsonb_build_object(
    'me', (select auth.uid()),
    'canAssign', private.is_presidency(o),
    'owner', (select jsonb_build_object('id', w.user_id, 'name', private.chat_name(w.user_id)) from app.growth_owners w
        where w.organization_id = o and private.puede_crecer(o, w.user_id)),
    'people', coalesce((select jsonb_agg(jsonb_build_object('id', m.user_id, 'name', private.chat_name(m.user_id)) order by private.chat_name(m.user_id))
        from public.organization_memberships m where m.organization_id = o and m.active and private.puede_crecer(o, m.user_id)), '[]'::jsonb),
    'sentToday', (select count(*) from app.growth_contacts c where c.organization_id = o and not c.by_coach and c.kind <> 'gracias'
        and (c.sent_at at time zone 'America/Mexico_City')::date = private.hoy_mx()),
    'registros', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', btrim(concat_ws(' ', p.first_name, p.last_name)), 'firstName', p.first_name,
          'guardian', p.guardian_name, 'phone', p.phone, 'purpose', p.purpose, 'category', p.category_interest, 'status', p.status,
          'createdAt', p.created_at, 'step', r.paso, 'since', r.desde) order by p.created_at desc)
        from private.registros_por_escribir(o) r join app.prospects p on p.id = r.id), '[]'::jsonb),
    'tanners', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', btrim(concat_ws(' ', p.first_name, p.last_name)), 'firstName', p.first_name,
          'category', coalesce(c.name, p.category), 'guardian', private.tutor_para_escribir(o, p.id), 'reason', f.motivo, 'missed', f.faltas,
          'attended', f.vinieron, 'of', f.de, 'last', f.ultima, 'joinedAt', p.joined_at, 'coaches', to_jsonb(private.profes_de(o, f.category_id)),
          'coachTurn', private.le_toca_al_profe(o, f.category_id, f.registrada, f.motivo)) order by f.faltas, f.ultima desc)
        from private.tanners_que_faltan(o) f join app.players p on p.id = f.player_id left join app.categories c on c.id = f.category_id), '[]'::jsonb),
    'recomendados', coalesce((select jsonb_agg(jsonb_build_object('referral_name', p.referral_name, 'source_channel', p.source_channel, 'status', p.status))
        from app.prospects p where p.organization_id = o and p.archived_at is null and nullif(btrim(p.referral_name), '') is not null
          and p.created_at > now() - interval '365 days'), '[]'::jsonb),
    -- Teléfono sólo si el nombre es el de UN tutor del club: mejor sin dato que escribirle a otra persona.
    'quienes', coalesce((select jsonb_agg(jsonb_build_object('key', k.clave, 'phone', k.tel,
          'thankedAt', (select max(c.sent_at) from app.growth_contacts c where c.organization_id = o and c.kind = 'gracias' and c.reference = k.clave)))
        from (select n.clave, case when count(distinct private.tel10(g.phone)) = 1 then min(g.phone) end tel
                from (select distinct private.clave_nombre(p.referral_name) clave from app.prospects p where p.organization_id = o and p.archived_at is null
                       and nullif(btrim(p.referral_name), '') is not null and p.created_at > now() - interval '365 days') n
                left join app.guardians g on g.organization_id = o and n.clave like '% %' and private.clave_nombre(concat_ws(' ', g.first_name, g.last_name)) = n.clave
               group by n.clave) k), '[]'::jsonb),
    -- Últimos 30 días: a cuántos se les escribió por faltar y cuántos volvieron a venir.
    'resultado', (select jsonb_build_object('written', count(*), 'back', count(*) filter (where vino),
          'byCoach', count(*) filter (where coach)) from (
        select c.player_id, bool_or(c.by_coach) coach, bool_or(exists (select 1 from app.attendance_records a join app.sessions s on s.id = a.session_id
            where a.organization_id = o and a.player_id = c.player_id and a.status in ('present', 'late') and s.starts_at > c.sent_at)) vino
          from app.growth_contacts c where c.organization_id = o and c.kind = 'tanner' and c.sent_at > now() - interval '30 days' group by c.player_id) z));
end $$;

create or replace function public.v2_crecer_encargado(organization_id uuid, user_id uuid)
returns void language plpgsql security definer set search_path to '' as $$
begin
  if not private.is_presidency(organization_id) then raise exception 'Not authorized'; end if;
  if not private.puede_crecer(organization_id, user_id) then raise exception 'Esa persona no tiene acceso a Marketing'; end if;
  insert into app.growth_owners as w (organization_id, user_id, updated_by)
  values (v2_crecer_encargado.organization_id, v2_crecer_encargado.user_id, (select auth.uid()))
  on conflict on constraint growth_owners_pkey do update set user_id = excluded.user_id, updated_by = excluded.updated_by, updated_at = now();
end $$;

-- "Sí, lo envié". Varios ids = hermanos en un solo mensaje.
create or replace function public.v2_crecer_registro(organization_id uuid, prospect_ids uuid[])
returns integer language plpgsql security definer set search_path to '' as $$
declare v app.prospects; v_n int := 0; v_msgs jsonb; v_paso int; v_yo uuid := (select auth.uid());
begin
  if not private.ve_crecer(organization_id) then raise exception 'Not authorized'; end if;
  if coalesce(cardinality(prospect_ids), 0) not between 1 and 10 then raise exception 'Registro no válido'; end if;
  for v in select p.* from app.prospects p join private.registros_por_escribir(v2_crecer_registro.organization_id) r on r.id = p.id
            where p.id = any(prospect_ids) for update of p loop
    v_msgs := case when jsonb_typeof(v.metadata->'followupMessages') = 'array' then v.metadata->'followupMessages' else '[]'::jsonb end;
    v_paso := jsonb_array_length(v_msgs) + 1;
    update app.prospects p set
      metadata = coalesce(p.metadata, '{}'::jsonb) || jsonb_build_object('followupMessages', v_msgs || jsonb_build_array(jsonb_build_object('step', v_paso, 'at', now(), 'by', v_yo))),
      status = case when p.status = 'new' then 'contacted' else p.status end,
      next_action_at = case when v_paso < 3 then now() + interval '3 days' end, assigned_user_id = v_yo, updated_at = now()
     where p.id = v.id;
    insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload, actor_user_id, actor)
    values (v.organization_id, 'ProspectFollowupUpdated', 'prospect', v.id, jsonb_build_object('status', case when v.status = 'new' then 'contacted' else v.status end,
      'message', v_paso, 'channel', 'whatsapp', 'from', 'crecer'), v_yo, coalesce(v_yo::text, 'system'));
    insert into app.growth_contacts(organization_id, kind, prospect_id, sent_by) values (v.organization_id, 'registro', v.id, v_yo);
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

-- Lo marca el encargado, o el profe desde su lista (con session_id).
create or replace function public.v2_crecer_tanner(organization_id uuid, player_id uuid, session_id uuid default null)
returns boolean language plpgsql security definer set search_path to '' as $$
declare o uuid := organization_id; v_player uuid := player_id; v_ses uuid := session_id; v_motivo text;
begin
  if v_ses is null then
    if not private.ve_crecer(o) then raise exception 'Not authorized'; end if;
  elsif not (private.has_module_access(o, 'attendance', true) and private.has_module_access(o, 'players', false) and private.can_touch_session(o, v_ses)
      and exists (select 1 from app.attendance_records a where a.organization_id = o and a.session_id = v_ses and a.player_id = v_player)) then
    raise exception 'Not authorized';
  end if;
  select f.motivo into v_motivo from private.tanners_que_faltan(o) f where f.player_id = v_player;
  if v_motivo is null then return false; end if;
  insert into app.growth_contacts(organization_id, kind, player_id, reason, by_coach, sent_by) values (o, 'tanner', v_player, v_motivo, v_ses is not null, (select auth.uid()));
  return true;
end $$;

create or replace function public.v2_crecer_gracias(organization_id uuid, nombre text)
returns void language plpgsql security definer set search_path to '' as $$
begin
  if not private.ve_crecer(organization_id) then raise exception 'Not authorized'; end if;
  if private.clave_nombre(nombre) = '' then raise exception 'Falta el nombre'; end if;
  insert into app.growth_contacts(organization_id, kind, reference, sent_by) values (v2_crecer_gracias.organization_id, 'gracias', left(private.clave_nombre(nombre), 160), (select auth.uid()));
end $$;

-- Al guardar la lista: quién de los que hoy faltaron ya lleva 2 o más.
-- El teléfono es el que el profe ya puede ver en la ficha del Tanner.
create or replace function public.v2_lista_faltan(organization_id uuid, session_id uuid)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare o uuid := organization_id; v_ses uuid := session_id;
begin
  if not (private.has_module_access(o, 'attendance', true) and private.can_touch_session(o, v_ses)) then raise exception 'Not authorized'; end if;
  if not private.has_module_access(o, 'players', false) then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', btrim(concat_ws(' ', p.first_name, p.last_name)), 'firstName', p.first_name,
      'missed', f.faltas, 'guardian', private.tutor_para_escribir(o, p.id)) order by f.faltas desc, p.first_name)
    from private.tanners_que_faltan(o) f join app.players p on p.id = f.player_id
    where f.motivo = 'faltas' and f.session_id = v_ses and private.tutor_para_escribir(o, p.id) is not null), '[]'::jsonb);
end $$;

-- Un aviso al día (lunes a viernes, desde las 10) al encargado, si hay a quién escribirle.
create or replace function private.avisa_crecer()
returns integer language plpgsql security definer set search_path to '' as $$
declare r record; v_n int; v_total int := 0; v_titulo text;
begin
  for r in select w.organization_id, w.user_id, z.tz from app.growth_owners w
      join (select id, coalesce(nullif(timezone, ''), 'America/Mexico_City') tz from public.organizations where status = 'active') z on z.id = w.organization_id
     where extract(isodow from now() at time zone z.tz) <= 5 and extract(hour from now() at time zone z.tz) between 10 and 18
       and private.puede_crecer(w.organization_id, w.user_id)
       and not exists (select 1 from app.announcements a where a.organization_id = w.organization_id and a.source = 'crecer_dia'
             and (a.published_at at time zone z.tz)::date = (now() at time zone z.tz)::date)
  loop
    v_n := least(8, (select count(distinct private.tel10(p.phone)) from private.registros_por_escribir(r.organization_id) q join app.prospects p on p.id = q.id)
      + (select count(*) from private.tanners_que_faltan(r.organization_id) f where not private.le_toca_al_profe(r.organization_id, f.category_id, f.registrada, f.motivo)
           and private.tutor_para_escribir(r.organization_id, f.player_id) is not null));
    continue when v_n = 0;
    v_titulo := case when v_n = 1 then 'Hoy te toca 1 mensaje' else 'Hoy te tocan ' || v_n || ' mensajes' end;
    insert into app.announcements(organization_id, title, body, source, audience_type, audience_value, published_by)
    values (r.organization_id, v_titulo, 'Ya están escritos. Ábrelos en Marketing, Crecer.', 'crecer_dia', 'user', r.user_id::text, null);
    perform private.notify_push(r.organization_id, v_titulo, 'Ya están escritos. Sólo falta enviarlos.', 'user', r.user_id::text, '/marketing/crecer/');
    v_total := v_total + 1;
  end loop;
  return v_total;
end $$;

revoke all on function private.puede_crecer(uuid,uuid), private.ve_crecer(uuid), private.tel10(text), private.clave_nombre(text), private.tutor_para_escribir(uuid,uuid),
  private.registros_por_escribir(uuid), private.tanners_que_faltan(uuid), private.profes_de(uuid,uuid), private.le_toca_al_profe(uuid,uuid,timestamptz,text), private.avisa_crecer() from public, anon, authenticated;
revoke all on function public.v2_crecer(uuid), public.v2_crecer_encargado(uuid,uuid), public.v2_crecer_registro(uuid,uuid[]), public.v2_crecer_tanner(uuid,uuid,uuid),
  public.v2_crecer_gracias(uuid,text), public.v2_lista_faltan(uuid,uuid) from public, anon;
grant execute on function public.v2_crecer(uuid), public.v2_crecer_encargado(uuid,uuid), public.v2_crecer_registro(uuid,uuid[]), public.v2_crecer_tanner(uuid,uuid,uuid),
  public.v2_crecer_gracias(uuid,text), public.v2_lista_faltan(uuid,uuid) to authenticated;

create or replace function private.usage_modulos()
returns text[] language sql immutable set search_path to '' as $$
  select array['inicio','mensajes','club','direccion','taquilla','dinero','contabilidad','finanzas','jugadores','asistencia','becas','partidos',
    'calendario','centro_tanner','academias','formacion','prospectos','candidatos','staff','cumpleanos','encuestas','scouting','visorias',
    'cursosVerano','tienda','catalogo','preventas','utileria','estacionamiento','marketing','crecer','patrocinadores','metricas','ideas','usuarios','invitaciones','admin','cambios','qa','convocatoria','live']
$$;
