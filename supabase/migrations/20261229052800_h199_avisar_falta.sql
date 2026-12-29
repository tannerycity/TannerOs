-- h199 · Avisar falta desde el portal (28/12/2026)
--
-- Presidencia: "que los papás se metan a la aplicación y avisen la falta, y
-- que eso no les merme la beca". Decisiones (28/12/2026):
--   · Sólo se avisa la falta (no se confirma que sí va).
--   · Hasta 2 horas antes de que empiece el entrenamiento.
--   · Enfermedad, lesión, escuela o familiar: falta justificada (no baja la
--     beca). "Otro": falta normal.
--
-- Cómo queda:
--   · app.absence_notices: un aviso por niño y entrenamiento (se puede cambiar
--     o quitar hasta 2 horas antes).
--   · El portal lista los entrenamientos de los próximos 7 días de cada hijo
--     (sólo los de su lista: private.session_roster_ids).
--   · Al pasar lista, el profe ve quién avisó y por qué; la lista llega ya
--     marcada (justificada o falta). Él decide al guardar.
--   · Becas: una falta justificada ya no cuenta en contra de la meta del 90%
--     (sale de las listas marcadas y no rompe la racha).

-- ---------------------------------------------------------------------------
-- 1. Tabla
-- ---------------------------------------------------------------------------
create table if not exists app.absence_notices (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  session_id uuid not null references app.sessions(id) on delete cascade,
  player_id uuid not null references app.players(id) on delete cascade,
  guardian_id uuid,
  user_id uuid,
  motivo text not null check (motivo in ('enfermedad','lesion','escuela','familiar','otro')),
  nota text check (nota is null or length(nota) <= 200),
  justifica boolean not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  cancelled_at timestamptz
);
create unique index if not exists absence_notices_uno_vigente
  on app.absence_notices(session_id, player_id) where cancelled_at is null;
create index if not exists absence_notices_player_idx on app.absence_notices(player_id, created_at desc);
alter table app.absence_notices enable row level security;
revoke all on app.absence_notices from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Reglas
-- ---------------------------------------------------------------------------
create or replace function private.aviso_justifica(p_motivo text)
returns boolean language sql immutable set search_path to '' as $$
  select p_motivo in ('enfermedad','lesion','escuela','familiar')
$$;
revoke all on function private.aviso_justifica(text) from public, anon, authenticated;

-- Hasta cuándo se puede avisar: 2 horas antes de que empiece.
create or replace function private.aviso_limite(p_starts_at timestamptz)
returns timestamptz language sql immutable set search_path to '' as $$
  select p_starts_at - interval '2 hours'
$$;
revoke all on function private.aviso_limite(timestamptz) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Portal
-- ---------------------------------------------------------------------------
-- Los entrenamientos de los próximos 7 días de un hijo, con su aviso si lo hay.
create or replace function private.portal_proximos_entrenamientos(p_player_id uuid)
returns jsonb language plpgsql stable security definer
set search_path to 'pg_catalog', 'app', 'private'
as $$
declare pl app.players;
begin
  if not private.portal_owns_player(p_player_id) then raise exception 'Not authorized'; end if;
  select * into pl from app.players where id = p_player_id;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
        'sessionId', s.id, 'inicia', s.starts_at, 'termina', s.ends_at,
        'titulo', coalesce(nullif(btrim(s.title), ''), 'Entrenamiento'),
        'categoria', c.name, 'lugar', coalesce(v.name, nullif(btrim(s.location), '')),
        'limite', private.aviso_limite(s.starts_at),
        'puedeAvisar', now() < private.aviso_limite(s.starts_at),
        'aviso', (select jsonb_build_object('id', a.id, 'motivo', a.motivo, 'nota', a.nota, 'justifica', a.justifica, 'at', a.updated_at)
                    from app.absence_notices a where a.session_id = s.id and a.player_id = p_player_id and a.cancelled_at is null))
      order by s.starts_at)
    from app.sessions s
    left join app.categories c on c.id = s.category_id
    left join app.venues v on v.id = s.venue_id
    where s.organization_id = pl.organization_id
      and s.status = 'scheduled'
      and s.starts_at > now() and s.starts_at < now() + interval '7 days'
      and exists (select 1 from private.session_roster_ids(s.organization_id, s.id) r where r.player_id = p_player_id)
  ), '[]'::jsonb);
end $$;
revoke all on function private.portal_proximos_entrenamientos(uuid) from public, anon, authenticated;

create or replace function private.portal_avisar_falta(p_player_id uuid, p_session_id uuid, p_motivo text, p_nota text)
returns jsonb language plpgsql security definer
set search_path to 'pg_catalog', 'app', 'private'
as $$
declare g app.guardians; s app.sessions; v_nota text := nullif(btrim(coalesce(p_nota, '')), ''); v_id uuid;
begin
  if not private.portal_owns_player(p_player_id) then raise exception 'Not authorized'; end if;
  g := private.portal_guardian();
  select * into s from app.sessions where id = p_session_id and organization_id = g.organization_id;
  if s.id is null or s.status <> 'scheduled' then raise exception 'Ese entrenamiento ya no está programado'; end if;
  if not exists (select 1 from private.session_roster_ids(s.organization_id, s.id) r where r.player_id = p_player_id) then
    raise exception 'Not authorized';
  end if;
  if now() >= private.aviso_limite(s.starts_at) then
    raise exception 'Ya pasó la hora para avisar (2 horas antes). Escríbele a su profe.';
  end if;
  if p_motivo is null or p_motivo not in ('enfermedad','lesion','escuela','familiar','otro') then raise exception 'Elige el motivo'; end if;
  if length(coalesce(v_nota, '')) > 200 then raise exception 'Máximo 200 letras'; end if;

  update app.absence_notices set motivo = p_motivo, nota = v_nota, justifica = private.aviso_justifica(p_motivo),
         guardian_id = g.id, user_id = auth.uid(), updated_at = now()
   where session_id = s.id and player_id = p_player_id and cancelled_at is null
  returning id into v_id;
  if v_id is null then
    insert into app.absence_notices(organization_id, session_id, player_id, guardian_id, user_id, motivo, nota, justifica)
    values (s.organization_id, s.id, p_player_id, g.id, auth.uid(), p_motivo, v_nota, private.aviso_justifica(p_motivo))
    returning id into v_id;
  end if;
  insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload, actor_user_id)
  values (s.organization_id, 'AbsenceNoticed', 'session', s.id,
          jsonb_build_object('playerId', p_player_id, 'motivo', p_motivo, 'justifica', private.aviso_justifica(p_motivo)), auth.uid());
  return private.portal_proximos_entrenamientos(p_player_id);
end $$;
revoke all on function private.portal_avisar_falta(uuid, uuid, text, text) from public, anon, authenticated;

create or replace function private.portal_quitar_aviso(p_player_id uuid, p_session_id uuid)
returns jsonb language plpgsql security definer
set search_path to 'pg_catalog', 'app', 'private'
as $$
declare s app.sessions;
begin
  if not private.portal_owns_player(p_player_id) then raise exception 'Not authorized'; end if;
  select * into s from app.sessions where id = p_session_id;
  if s.id is null then raise exception 'Not authorized'; end if;
  if now() >= private.aviso_limite(s.starts_at) then
    raise exception 'Ya pasó la hora para cambiar el aviso. Escríbele a su profe.';
  end if;
  update app.absence_notices set cancelled_at = now(), updated_at = now()
   where session_id = s.id and player_id = p_player_id and cancelled_at is null;
  return private.portal_proximos_entrenamientos(p_player_id);
end $$;
revoke all on function private.portal_quitar_aviso(uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. Club: los avisos de una lista (mismos permisos que la lista)
-- ---------------------------------------------------------------------------
create or replace function private.query_session_avisos(p_organization_id uuid, p_session_id uuid)
returns jsonb language plpgsql stable security definer
set search_path to 'pg_catalog', 'app', 'private'
as $$
begin
  if not private.has_module_access(p_organization_id, 'attendance', false) then raise exception 'Not authorized'; end if;
  if not exists (select 1 from app.sessions s where s.id = p_session_id and s.organization_id = p_organization_id) then
    raise exception 'Session not found';
  end if;
  if not private.can_touch_session(p_organization_id, p_session_id) then raise exception 'Not authorized'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('playerId', a.player_id, 'motivo', a.motivo, 'nota', a.nota,
      'justifica', a.justifica, 'at', a.updated_at) order by a.updated_at)
    from app.absence_notices a
    where a.organization_id = p_organization_id and a.session_id = p_session_id and a.cancelled_at is null), '[]'::jsonb);
end $$;
revoke all on function private.query_session_avisos(uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. Becas: la falta justificada no cuenta en contra
-- ---------------------------------------------------------------------------
do $$
declare v_def text := pg_get_functiondef('private.query_scholarship_portal(uuid,date,date)'::regprocedure);
  v_a constant text := 'count(*) filter (where m.d between p_from and p_to and m.st is not null) as marcadas';
  v_b constant text := 'from marcas m where m.st is not null and m.d between v_corte - 60 and v_corte';
begin
  if position(v_a in v_def) = 0 or position(v_b in v_def) = 0 then
    raise exception 'query_scholarship_portal cambió: revisa h199 antes de aplicarla';
  end if;
  v_def := replace(v_def, v_a, 'count(*) filter (where m.d between p_from and p_to and m.st is not null and m.st <> ''excused'') as marcadas');
  v_def := replace(v_def, v_b, 'from marcas m where m.st is not null and m.st <> ''excused'' and m.d between v_corte - 60 and v_corte');
  execute v_def;
end $$;

-- ---------------------------------------------------------------------------
-- 6. Envoltorios
-- ---------------------------------------------------------------------------
create or replace function public.v2_portal_proximos_entrenamientos(player_id uuid)
returns jsonb language sql stable security definer set search_path to 'pg_catalog', 'private'
as $$ select private.portal_proximos_entrenamientos(player_id) $$;
revoke all on function public.v2_portal_proximos_entrenamientos(uuid) from public, anon;
grant execute on function public.v2_portal_proximos_entrenamientos(uuid) to authenticated;

create or replace function public.v2_portal_avisar_falta(player_id uuid, session_id uuid, motivo text, nota text)
returns jsonb language sql security definer set search_path to 'pg_catalog', 'private'
as $$ select private.portal_avisar_falta(player_id, session_id, motivo, nota) $$;
revoke all on function public.v2_portal_avisar_falta(uuid, uuid, text, text) from public, anon;
grant execute on function public.v2_portal_avisar_falta(uuid, uuid, text, text) to authenticated;

create or replace function public.v2_portal_quitar_aviso(player_id uuid, session_id uuid)
returns jsonb language sql security definer set search_path to 'pg_catalog', 'private'
as $$ select private.portal_quitar_aviso(player_id, session_id) $$;
revoke all on function public.v2_portal_quitar_aviso(uuid, uuid) from public, anon;
grant execute on function public.v2_portal_quitar_aviso(uuid, uuid) to authenticated;

create or replace function public.v2_attendance_avisos(organization_id uuid, session_id uuid)
returns jsonb language sql stable security definer set search_path to 'pg_catalog', 'private'
as $$ select private.query_session_avisos(organization_id, session_id) $$;
revoke all on function public.v2_attendance_avisos(uuid, uuid) from public, anon;
grant execute on function public.v2_attendance_avisos(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 7. Centro Tanner: la regla de Asistencia dice lo mismo que el sistema
-- ---------------------------------------------------------------------------
-- Presidencia (29/12/2026): "que tienen que avisar por medio de la aplicación
-- la falta, para que sea válida".
update app.policies set
    short_answer = 'Objetivo mínimo jugador ordinario: 80%. Jugador con beca: 90%. Si tu Tanner no puede ir, avisa la falta en el Portal de Familias hasta 2 horas antes del entrenamiento: sólo así cuenta como justificada.',
    official_content = 'Objetivo mínimo jugador ordinario: 80%. Jugador con beca: 90%.

¿Cómo aviso una falta? En el Portal de Familias, en Inicio: toca "Avisar falta" en el entrenamiento y elige el motivo. Se puede avisar, cambiar o quitar hasta 2 horas antes de que empiece. Su entrenador lo ve al pasar lista.

¿Cuándo es justificada? Cuando se avisa en el Portal a tiempo y el motivo es enfermedad, lesión, compromiso escolar o asunto familiar. Una falta justificada no cuenta en contra del porcentaje de asistencia de la beca.

¿Y si no aviso en el Portal? Un aviso por WhatsApp, por llamada o después de la hora límite no se registra como justificado: cuenta como falta. Si fue una emergencia, escríbele a su entrenador y él puede revisarlo al pasar lista.

Los avisos con motivo "Otro" cuentan como falta normal.',
    keywords = array(select distinct unnest(keywords || array['avisar falta','no va a ir','no puede ir','falta justificada','faltar','enfermo','portal','aviso']::text[])),
    version = version + 1,
    effective_date = current_date,
    published_at = now(),
    updated_at = now()
 where organization_id = '3776f3a6-8c3d-4f46-bd03-5f1e59deb6f8' and slug = 'asistencia';
notify pgrst, 'reload schema';