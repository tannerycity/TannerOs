-- C4 · Plan del mes (fase 4 del Tanner Calendar, 30/11/2026)
--
-- Presidencia: "ese es el trabajo del director deportivo, que lo tenga que
-- llenar. La planeación la tiene que hacer una semana antes de que termine el
-- mes: voy a jugar este partido este día, amistosos, estos entrenamientos sí y
-- estos no porque se cruza una festividad."
--
-- Decisiones (30/11/2026):
--   - Fecha límite: el día 24 del mes anterior (settings.calendar.planDeadlineDay).
--   - Lo planean y publican el director deportivo (formacion_direccion) y
--     Presidencia.
--   - Si no se publica a tiempo NO se publica solo: se queda "en preparación"
--     y se le avisa a Presidencia. Un mes publicado sin revisar festivos puede
--     mandar niños a entrenar el 25 de diciembre.
--
-- Cómo se arma, reusando lo que ya existe en Formación:
--   - El borrador = el horario base de cada categoría (expected_sessions),
--     proyectado para TODO el mes, sin escribir nada.
--   - Quitar un entrenamiento, cambiar hora, cerrar un día para todo el club o
--     poner un partido en lugar del entrenamiento = schedule_exceptions (con
--     motivo obligatorio y permiso de Dirección), como ya funcionaba.
--   - Publicar = materializar las sesiones del mes completo
--     (sync_sessions_from_schedule) y marcar el mes como publicado.
--   - La agenda pública de un club con settings.calendar.requirePlan solo
--     enseña los meses publicados; los demás dicen "en preparación" y nada
--     más llevan las fechas fijas (pago, reinscripción).

create table if not exists app.calendar_month_plans (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  status text not null default 'draft' check (status in ('draft','published')),
  published_at timestamptz,
  published_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, month)
);
alter table app.calendar_month_plans enable row level security;
revoke all on app.calendar_month_plans from anon, authenticated;

create or replace function private.can_plan_month(p_organization_id uuid)
returns boolean language sql stable security definer set search_path to 'pg_catalog','private'
as $$ select private.is_presidency(p_organization_id) or private.has_module_access(p_organization_id, 'formacion_direccion', true) $$;
revoke all on function private.can_plan_month(uuid) from public, anon, authenticated;

-- El día límite para publicar `p_month`: el día N (24) del mes anterior.
create or replace function private.month_plan_deadline(p_organization_id uuid, p_month date)
returns date language sql stable security definer set search_path to 'pg_catalog','public'
as $$
  select ((date_trunc('month', p_month) - interval '1 month')::date
          + (least(greatest(coalesce(nullif(o.settings#>>'{calendar,planDeadlineDay}','')::int, 24), 1), 28) - 1))
  from public.organizations o where o.id = p_organization_id
$$;
revoke all on function private.month_plan_deadline(uuid,date) from public, anon, authenticated;

create or replace function private.month_plan_published(p_organization_id uuid, p_month date)
returns boolean language sql stable security definer set search_path to 'pg_catalog','app'
as $$ select exists (select 1 from app.calendar_month_plans p where p.organization_id = p_organization_id
                      and p.month = date_trunc('month', p_month)::date and p.status = 'published') $$;
revoke all on function private.month_plan_published(uuid,date) from public, anon, authenticated;

-- Todo lo que necesita la pantalla "Plan del mes".
create or replace function private.query_month_plan(p_organization_id uuid, p_month date)
returns jsonb language plpgsql stable security definer
set search_path to 'pg_catalog','public','app','private'
as $function$
declare v_m date := date_trunc('month', p_month)::date; v_fin date; v_tz text; v jsonb;
begin
  if not private.has_module_access(p_organization_id, 'calendar', false) then raise exception 'Not authorized'; end if;
  v_fin := (v_m + interval '1 month - 1 day')::date;
  select coalesce(nullif(o.timezone,''),'America/Mexico_City') into v_tz from public.organizations o where o.id = p_organization_id;
  select jsonb_build_object(
    'month', v_m,
    'status', coalesce((select p.status from app.calendar_month_plans p where p.organization_id = p_organization_id and p.month = v_m), 'draft'),
    'publishedAt', (select p.published_at from app.calendar_month_plans p where p.organization_id = p_organization_id and p.month = v_m and p.status = 'published'),
    'publishedBy', (select coalesce(nullif(pr.display_name,''), 'Dirección') from app.calendar_month_plans p left join public.profiles pr on pr.user_id = p.published_by
                    where p.organization_id = p_organization_id and p.month = v_m and p.status = 'published'),
    'deadline', private.month_plan_deadline(p_organization_id, v_m),
    'canPlan', private.can_plan_month(p_organization_id),
    'categories', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) order by c.sort_order nulls last, c.name)
                            from app.categories c where c.organization_id = p_organization_id and c.status = 'active'), '[]'::jsonb),
    'sessions', coalesce((select jsonb_agg(jsonb_build_object('categoryId', e.category_id, 'date', e.session_date,
                            'start', to_char(e.starts_at at time zone v_tz, 'HH24:MI'), 'end', to_char(e.ends_at at time zone v_tz, 'HH24:MI'),
                            'slotId', e.slot_id, 'exceptionId', e.exception_id, 'origin', e.origin, 'venue', v.name)
                            order by e.session_date, e.starts_at)
                          from private.expected_sessions(p_organization_id, v_m, v_fin) e
                          left join app.venues v on v.id = e.venue_id), '[]'::jsonb),
    'exceptions', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'date', x.date, 'kind', x.kind, 'categoryId', x.category_id,
                            'slotId', x.slot_id, 'reason', x.reason, 'replacesSession', x.replaces_session,
                            'newStart', to_char(x.new_start, 'HH24:MI'), 'newEnd', to_char(x.new_end, 'HH24:MI'),
                            'matchId', x.match_id, 'clubEventId', x.club_event_id) order by x.date, x.created_at)
                          from app.schedule_exceptions x where x.organization_id = p_organization_id and x.voided_at is null
                            and x.date between v_m and v_fin), '[]'::jsonb),
    'matches', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'date', m.match_date, 'category', m.category, 'opponent', m.opponent,
                            'tournament', m.tournament, 'phase', m.phase, 'location', m.location, 'status', m.status) order by m.match_date)
                          from app.matches m where m.organization_id = p_organization_id and m.archived_at is null
                            and m.match_date between v_m and v_fin), '[]'::jsonb),
    'events', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'date', (e.starts_at at time zone v_tz)::date,
                            'time', to_char(e.starts_at at time zone v_tz, 'HH24:MI'), 'title', e.title, 'kind', e.event_type,
                            'family', private.calendar_event_family(coalesce(e.event_type,'event')), 'location', e.location) order by e.starts_at)
                          from app.club_events e where e.organization_id = p_organization_id and e.archived_at is null
                            and coalesce(e.status,'scheduled') <> 'cancelled'
                            and (e.starts_at at time zone v_tz)::date between v_m and v_fin), '[]'::jsonb)
  ) into v;
  return v;
end $function$;
revoke all on function private.query_month_plan(uuid,date) from public, anon, authenticated;

create or replace function private.command_publish_month_plan(p_organization_id uuid, p_month date)
returns jsonb language plpgsql security definer
set search_path to 'pg_catalog','public','app','private'
as $function$
declare v_m date := date_trunc('month', p_month)::date; v_uid uuid := (select auth.uid()); v_n int; v_id uuid; v_tz text;
begin
  if not private.can_plan_month(p_organization_id) then raise exception 'Not authorized'; end if;
  select coalesce(nullif(o.timezone,''),'America/Mexico_City') into v_tz from public.organizations o where o.id = p_organization_id;
  if v_m < date_trunc('month', (now() at time zone v_tz))::date then raise exception 'Past month'; end if;
  -- El mes completo queda materializado con sus excepciones (idempotente).
  v_n := private.sync_sessions_from_schedule(p_organization_id, v_m, (v_m + interval '1 month - 1 day')::date);
  insert into app.calendar_month_plans(organization_id, month, status, published_at, published_by)
  values (p_organization_id, v_m, 'published', now(), v_uid)
  on conflict (organization_id, month) do update set status = 'published', published_at = now(), published_by = v_uid, updated_at = now()
  returning id into v_id;
  insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload, actor_user_id)
  values (p_organization_id, 'MonthPlanPublished', 'calendar_month_plan', v_id, jsonb_build_object('month', v_m, 'sessionsCreated', v_n), v_uid);
  return private.query_month_plan(p_organization_id, v_m);
end $function$;
revoke all on function private.command_publish_month_plan(uuid,date) from public, anon, authenticated;

create or replace function public.v2_month_plan(organization_id uuid, month date)
returns jsonb language sql stable security definer set search_path to 'pg_catalog','private'
as $$ select private.query_month_plan(organization_id, month) $$;
create or replace function public.v2_publish_month_plan(organization_id uuid, month date)
returns jsonb language sql security definer set search_path to 'pg_catalog','private'
as $$ select private.command_publish_month_plan(organization_id, month) $$;
revoke all on function public.v2_month_plan(uuid,date) from public, anon;
revoke all on function public.v2_publish_month_plan(uuid,date) from public, anon;
grant execute on function public.v2_month_plan(uuid,date) to authenticated;
grant execute on function public.v2_publish_month_plan(uuid,date) to authenticated;

-- Agenda pública: con requirePlan, un mes sin publicar solo trae las fechas fijas.
create or replace function private.public_calendar(p_club_key text, p_from timestamptz, p_to timestamptz)
returns jsonb
language plpgsql stable security definer
set search_path to 'pg_catalog', 'public', 'app', 'private'
as $function$
declare v_org uuid; v_tz text; v_name text; v_slug text; v_public boolean; v_require boolean; v_brand jsonb; v_items jsonb; v_month date; v_published boolean;
begin
  if p_from is null or p_to is null or p_to <= p_from then raise exception 'Invalid range'; end if;
  if p_to - p_from > interval '45 days' then raise exception 'Range too long'; end if;
  v_org := private.public_organization(p_club_key);
  if v_org is null then raise exception 'Calendar unavailable'; end if;
  select coalesce(o.timezone,'America/Mexico_City'), o.name, o.slug,
         coalesce((o.settings->'calendar'->>'public')::boolean, false),
         coalesce((o.settings->'calendar'->>'requirePlan')::boolean, false)
    into v_tz, v_name, v_slug, v_public, v_require
    from public.organizations o where o.id = v_org and o.status = 'active';
  if v_name is null or not v_public then raise exception 'Calendar unavailable'; end if;
  v_brand := private.normalized_branding(v_org);
  -- El mes que se está viendo: el del punto medio del rango.
  v_month := date_trunc('month', ((p_from + (p_to - p_from) / 2) at time zone v_tz))::date;
  v_published := not v_require or private.month_plan_published(v_org, v_month);

  if not v_published then
    select coalesce(jsonb_agg(r.item - 'sourceId' order by r.sort_at), '[]'::jsonb) into v_items
    from private.calendar_rule_items(v_org, p_from, p_to) r;
  else
    with items as (
      select s.starts_at as sort_at, jsonb_build_object('source','session','title',coalesce(nullif(s.title,''),'Entrenamiento'),
          'startsAt',s.starts_at,'endsAt',s.ends_at,'allDay',false,'kind',s.session_type,'family','sport',
          'location',coalesce(s.location, v.name),'status',s.status,'detail',coalesce(c.name,a.name)) as item
      from app.sessions s
      left join app.categories c on c.id=s.category_id and c.organization_id=s.organization_id
      left join app.academies a on a.id=s.academy_id and a.organization_id=s.organization_id
      left join app.venues v on v.id=s.venue_id
      where s.organization_id=v_org and s.starts_at>=p_from and s.starts_at<p_to
        and coalesce(s.status,'') <> 'cancelled'
      union all
      select make_timestamptz(extract(year from m.match_date)::int,extract(month from m.match_date)::int,extract(day from m.match_date)::int,12,0,0,v_tz),
        jsonb_build_object('source','match','title',concat_ws(' · ',nullif(m.category,''),case when nullif(m.opponent,'') is not null then 'vs '||m.opponent end),
          'startsAt',make_timestamptz(extract(year from m.match_date)::int,extract(month from m.match_date)::int,extract(day from m.match_date)::int,12,0,0,v_tz),
          'endsAt',null,'allDay',true,'kind','match','family','sport','location',m.location,'status',m.status,
          'detail',concat_ws(' · ',m.tournament,m.phase,m.result))
      from app.matches m
      where m.organization_id=v_org and m.match_date is not null and m.archived_at is null
        and coalesce(m.status,'') <> 'cancelled'
        and m.match_date >= (p_from at time zone v_tz)::date and m.match_date < (p_to at time zone v_tz)::date
      union all
      select make_timestamptz(extract(year from p.starts_on)::int,extract(month from p.starts_on)::int,extract(day from p.starts_on)::int,12,0,0,v_tz),
        jsonb_build_object('source','program','title',p.name,
          'startsAt',make_timestamptz(extract(year from p.starts_on)::int,extract(month from p.starts_on)::int,extract(day from p.starts_on)::int,12,0,0,v_tz),
          'endsAt',null,'allDay',true,'kind',p.program_type,'family','community','location',p.location,'status',p.status,'detail',p.category_label)
      from app.programs p
      where p.organization_id=v_org and p.starts_on is not null and p.archived_at is null
        and coalesce(p.status,'') not in ('cancelled','draft','archived')
        and p.starts_on >= (p_from at time zone v_tz)::date and p.starts_on < (p_to at time zone v_tz)::date
      union all
      select e.starts_at, jsonb_build_object('source','event','title',e.title,'startsAt',e.starts_at,'endsAt',null,'allDay',false,
          'kind',coalesce(e.event_type,'event'),'family',private.calendar_event_family(coalesce(e.event_type,'event')),
          'location',e.location,'status',coalesce(e.status,'scheduled'),'detail',concat_ws(' · ',e.rival,e.jersey))
      from app.club_events e
      where e.organization_id=v_org and e.archived_at is null and e.starts_at is not null
        and e.starts_at>=p_from and e.starts_at<p_to
        and coalesce(e.status,'scheduled') <> 'cancelled'
        and private.calendar_event_family(coalesce(e.event_type,'event')) <> 'internal'
      union all
      select r.sort_at, r.item - 'sourceId' from private.calendar_rule_items(v_org,p_from,p_to) r
    )
    select coalesce(jsonb_agg(item order by sort_at),'[]'::jsonb) into v_items from items;
  end if;

  return jsonb_build_object(
    'club', jsonb_build_object('name', v_name, 'slug', v_slug,
       'brand', coalesce(nullif(v_brand->>'brand',''), v_name),
       'colors', coalesce(v_brand->'colors','{}'::jsonb),
       'mark', v_brand#>>'{assets,mark}'),
    'published', v_published,
    'items', v_items);
end $function$;
revoke all on function private.public_calendar(text,timestamptz,timestamptz) from public, anon, authenticated;

-- Recordatorios (una vez al día). Al director: 3 días antes y el día límite.
-- A Presidencia: el día después del límite si el mes sigue sin publicar.
create or replace function private.run_month_plan_reminders()
returns void language plpgsql security definer
set search_path to 'pg_catalog','public','app','private'
as $function$
declare o record; v_tz text; v_hoy date; v_m date; v_lim date; v_id uuid; v_mes text; u uuid;
  v_meses text[] := array['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
begin
  for o in select org.id, coalesce(nullif(org.timezone,''),'America/Mexico_City') tz from public.organizations org
           where org.status = 'active' and coalesce((org.settings->'calendar'->>'requirePlan')::boolean, false) loop
    begin
      v_hoy := (now() at time zone o.tz)::date;
      v_m := (date_trunc('month', v_hoy) + interval '1 month')::date;
      if private.month_plan_published(o.id, v_m) then continue; end if;
      v_lim := private.month_plan_deadline(o.id, v_m);
      if v_hoy not in (v_lim - 3, v_lim, v_lim + 1) then continue; end if;
      insert into app.calendar_month_plans(organization_id, month) values (o.id, v_m)
      on conflict (organization_id, month) do update set updated_at = app.calendar_month_plans.updated_at
      returning id into v_id;
      v_mes := v_meses[extract(month from v_m)::int];
      if v_hoy in (v_lim - 3, v_lim) then
        for u in select * from private.formation_directors(o.id) loop
          if not exists (select 1 from app.announcements a where a.source = 'month_plan' and a.source_id = v_id
                           and a.audience_value = u::text and a.published_at::date = v_hoy) then
            perform private.publish_system_announcement(o.id,
              case when v_hoy = v_lim then 'Hoy vence el plan de ' || v_mes else 'Faltan 3 días para el plan de ' || v_mes end,
              'Revisa entrenamientos, festivos, partidos y amistosos de ' || v_mes || ' y publícalo en Calendario · Plan del mes.',
              'user', u::text, 'month_plan', v_id);
          end if;
        end loop;
      else
        if not exists (select 1 from app.announcements a where a.source = 'month_plan' and a.source_id = v_id
                         and a.audience_type = 'role' and a.audience_value = 'Presidencia') then
          perform private.publish_system_announcement(o.id,
            'El plan de ' || v_mes || ' no se publicó',
            'Venció el día ' || extract(day from v_lim)::int || '. La agenda pública de ' || v_mes || ' dice "en preparación" hasta que Dirección deportiva lo publique.',
            'role', 'Presidencia', 'month_plan', v_id);
        end if;
      end if;
    exception when others then
      raise warning 'month plan reminders (%): %', o.id, sqlerrm;
    end;
  end loop;
end $function$;
revoke all on function private.run_month_plan_reminders() from public, anon, authenticated;

select cron.schedule('tanneros-plan-del-mes', '11 15 * * *', 'select private.run_month_plan_reminders();');

-- Tannery City: plan obligatorio, límite el 24.
update public.organizations
   set settings = coalesce(settings,'{}'::jsonb) || jsonb_build_object('calendar',
         coalesce(settings->'calendar','{}'::jsonb) || jsonb_build_object('requirePlan', true, 'planDeadlineDay', 24)),
       updated_at = now()
 where slug = 'tannery-city-fc';
;
