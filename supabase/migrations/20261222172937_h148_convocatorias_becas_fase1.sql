-- h147 · Convocatorias de becas: fuente única (fase 1 del encargo
-- "Convocatorias de Becas Tannery City", 22/12/2026).
--
-- Decisiones ya tomadas por Presidencia:
--   · Temporadas: Clausura ene-jun, Apertura jul-dic (app.seasons, h145/h146).
--   · Ordinaria: una por temporada. Abre el primer lunes hábil del mes de
--     convocatoria (diciembre para Clausura, junio para Apertura), cierra el
--     miércoles de la semana siguiente, resuelve antes del día 20 (o el
--     hábil anterior si el 20 cae fin de semana).
--   · Clausura 2027 ya va tarde (la ordinaria de diciembre ya pasó) → se crea
--     como EXTRAORDINARIA, en BORRADOR, fechas fijas: abre lunes 4 de enero
--     2027, cierra miércoles 13, resuelve miércoles 20. NO se publica aquí.
--   · Apertura 2027: ordinaria, en BORRADOR, fechas propuestas por la regla
--     automática. Tampoco se publica aquí — lo hace Presidencia desde
--     Administración (fase 3, todavía no construida).
--   · Tanner por Tanner sigue su propio cambio (20261222200000) — no se
--     toca aquí.
--
-- Probado en una transacción que se deshizo antes de aplicar (dates y
-- estados verificados con Mich). "Cerrada" y "En revisión" se fusionan en
-- un solo estado automático ('en_revision') entre el cierre y la
-- resolución — decisión confirmada con Mich (22/12/2026): más simple para
-- la familia que dos etapas separadas.

create table if not exists app.scholarship_campaigns (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  code text not null,
  season_id uuid references app.seasons(id),
  season text not null check (season in ('clausura','apertura')),
  year int not null,
  kind text not null default 'ordinaria' check (kind in ('ordinaria','extraordinaria')),
  -- Estados manuales. Los automáticos (proxima/abierta/en_revision/cerrada)
  -- se calculan por fecha sobre 'publicada' — ver scholarship_campaign_status().
  lifecycle text not null default 'borrador' check (lifecycle in ('borrador','publicada','cancelada','resuelta')),
  application_open_at date not null,
  application_close_at date not null,
  resolution_due_at date not null,
  family_portal_visible boolean not null default true,
  extraordinary_requests_enabled boolean not null default true,
  published_at timestamptz,
  resolved_at timestamptz,
  cancelled_at timestamptz,
  calendar_event_open_id uuid references app.club_events(id),
  calendar_event_close_id uuid references app.club_events(id),
  calendar_event_resolution_id uuid references app.club_events(id),
  created_by_user_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint scholarship_campaigns_fechas check (application_open_at < application_close_at and application_close_at <= resolution_due_at),
  unique (organization_id, code)
);
revoke all on app.scholarship_campaigns from public, anon, authenticated;

alter table app.scholarship_applications add column if not exists campaign_id uuid references app.scholarship_campaigns(id);

-- Estado mostrable: capa automática de fechas sobre el lifecycle manual.
create or replace function private.scholarship_campaign_status(p_campaign app.scholarship_campaigns, p_today date default null)
returns text
language sql immutable
set search_path to ''
as $$
  select case
    when p_campaign.lifecycle in ('cancelada','resuelta') then p_campaign.lifecycle
    when p_campaign.lifecycle = 'borrador' then 'borrador'
    when coalesce(p_today, current_date) < p_campaign.application_open_at then 'proxima'
    when coalesce(p_today, current_date) <= p_campaign.application_close_at then 'abierta'
    when coalesce(p_today, current_date) <= p_campaign.resolution_due_at then 'en_revision'
    else 'cerrada'
  end
$$;

-- Primer lunes hábil de un mes/año (de lunes a viernes; sin feriados
-- cargados todavía — si luego hay un calendario de días inhábiles, se
-- ajusta aquí).
create or replace function private.first_business_monday(p_year int, p_month int)
returns date
language sql immutable
set search_path to ''
as $$
  select d from generate_series(make_date(p_year,p_month,1), make_date(p_year,p_month,1) + 6, interval '1 day') g(d)
  where extract(isodow from d) = 1
  limit 1
$$;

-- Propone la convocatoria ordinaria de una temporada/año: abre el primer
-- lunes hábil del mes de convocatoria, cierra el miércoles de la semana
-- siguiente, resuelve antes del día 20 (o el hábil anterior).
create or replace function private.propose_scholarship_campaign(p_organization_id uuid, p_season text, p_year int)
returns jsonb
language plpgsql stable
set search_path to 'pg_catalog','app','private'
as $$
declare v_mes int; v_abre date; v_cierra date; v_resuelve date; v_season_id uuid;
begin
  if p_season not in ('clausura','apertura') then raise exception 'season inválida'; end if;
  v_mes := case p_season when 'clausura' then 12 else 6 end; -- Clausura: dic del año anterior. Apertura: jun del mismo año.
  v_abre := private.first_business_monday(case when p_season='clausura' then p_year-1 else p_year end, v_mes);
  v_cierra := v_abre + 9; -- miércoles de la semana siguiente.
  v_resuelve := make_date(extract(year from v_cierra)::int, extract(month from v_cierra)::int, 20);
  while extract(isodow from v_resuelve) in (6,7) loop v_resuelve := v_resuelve - 1; end loop;
  if v_resuelve < v_cierra then v_resuelve := v_cierra + 2; end if;
  select id into v_season_id from app.seasons where organization_id=p_organization_id and code = p_season||'-'||p_year;
  return jsonb_build_object('code', p_season||'-'||p_year, 'season', p_season, 'year', p_year, 'seasonId', v_season_id,
    'applicationOpenAt', v_abre, 'applicationCloseAt', v_cierra, 'resolutionDueAt', v_resuelve);
end $$;

-- Sincroniza los 3 eventos del calendario con la convocatoria (crea o
-- actualiza; nunca duplica). Acción de sistema: no pasa por el permiso de
-- calendario de un usuario, porque corre desde migraciones/automatización.
create or replace function private.scholarship_campaign_sync_calendar(p_campaign_id uuid)
returns void
language plpgsql
security definer
set search_path to 'pg_catalog','app','private'
as $$
declare c app.scholarship_campaigns; v_nombre text; v_open uuid; v_close uuid; v_res uuid;
begin
  select * into c from app.scholarship_campaigns where id = p_campaign_id;
  if not found then raise exception 'Convocatoria no encontrada'; end if;
  v_nombre := initcap(c.season) || ' ' || c.year;

  if c.calendar_event_open_id is null then
    insert into app.club_events(organization_id,title,starts_at,event_type,status,metadata,created_at,updated_at)
    values (c.organization_id, 'Abre Convocatoria de Becas '||v_nombre, c.application_open_at::timestamptz, 'administrative', 'scheduled',
      jsonb_build_object('scholarshipCampaignId', c.id), now(), now()) returning id into v_open;
  else
    update app.club_events set title='Abre Convocatoria de Becas '||v_nombre, starts_at=c.application_open_at::timestamptz, updated_at=now()
      where id = c.calendar_event_open_id returning id into v_open;
  end if;

  if c.calendar_event_close_id is null then
    insert into app.club_events(organization_id,title,starts_at,event_type,status,metadata,created_at,updated_at)
    values (c.organization_id, 'Cierra Convocatoria de Becas '||v_nombre, c.application_close_at::timestamptz, 'administrative', 'scheduled',
      jsonb_build_object('scholarshipCampaignId', c.id), now(), now()) returning id into v_close;
  else
    update app.club_events set title='Cierra Convocatoria de Becas '||v_nombre, starts_at=c.application_close_at::timestamptz, updated_at=now()
      where id = c.calendar_event_close_id returning id into v_close;
  end if;

  if c.calendar_event_resolution_id is null then
    insert into app.club_events(organization_id,title,starts_at,event_type,status,metadata,created_at,updated_at)
    values (c.organization_id, 'Fecha límite de resolución de Becas '||v_nombre, c.resolution_due_at::timestamptz, 'administrative', 'scheduled',
      jsonb_build_object('scholarshipCampaignId', c.id), now(), now()) returning id into v_res;
  else
    update app.club_events set title='Fecha límite de resolución de Becas '||v_nombre, starts_at=c.resolution_due_at::timestamptz, updated_at=now()
      where id = c.calendar_event_resolution_id returning id into v_res;
  end if;

  update app.scholarship_campaigns
     set calendar_event_open_id = v_open, calendar_event_close_id = v_close, calendar_event_resolution_id = v_res, updated_at = now()
   where id = c.id;
end $$;
revoke all on function private.scholarship_campaign_sync_calendar(uuid) from public, anon, authenticated;

-- Semilla: Clausura 2027 (extraordinaria, borrador, fechas fijas por ir
-- tarde) y Apertura 2027 (ordinaria, borrador, fechas propuestas). Ninguna
-- se publica aquí ni genera eventos de calendario todavía — eso lo hace
-- Presidencia desde Administración (fase 3).
do $$
declare v_org uuid; v_c jsonb;
begin
  select id into v_org from public.organizations where slug='tannery-city-fc' limit 1;
  if v_org is null then return; end if;

  if not exists (select 1 from app.scholarship_campaigns where organization_id=v_org and code='clausura-2027') then
    insert into app.scholarship_campaigns(organization_id,code,season_id,season,year,kind,lifecycle,
      application_open_at,application_close_at,resolution_due_at)
    select v_org,'clausura-2027', s.id, 'clausura', 2027, 'extraordinaria', 'borrador',
      '2027-01-04','2027-01-13','2027-01-20'
    from app.seasons s where s.organization_id=v_org and s.code='clausura-2027';
  end if;

  if not exists (select 1 from app.scholarship_campaigns where organization_id=v_org and code='apertura-2027') then
    v_c := private.propose_scholarship_campaign(v_org,'apertura',2027);
    insert into app.scholarship_campaigns(organization_id,code,season_id,season,year,kind,lifecycle,
      application_open_at,application_close_at,resolution_due_at)
    values (v_org,'apertura-2027', (v_c->>'seasonId')::uuid, 'apertura', 2027, 'ordinaria', 'borrador',
      (v_c->>'applicationOpenAt')::date, (v_c->>'applicationCloseAt')::date, (v_c->>'resolutionDueAt')::date);
  end if;
end $$;
