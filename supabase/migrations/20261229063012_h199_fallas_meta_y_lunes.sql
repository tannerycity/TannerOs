-- h199 · Métricas: motivo de cada falla, meta de Tanners y resumen de los lunes
-- (29/12/2026, pedido por Presidencia: "la meta es llegar a 100").
--
-- 1. usage_errors: qué falló, en qué pantalla y en qué archivo. Sin quién. El
--    texto llega limpio del navegador y aquí se vuelve a limpiar: fuera lo que
--    va entre comillas, correos, ligas y números largos.
-- 2. growth_goals: cuántos Tanners activos quiere el club y, si quiere, para
--    cuándo. La ve quien ve Métricas; la cambia sólo Presidencia.
-- 3. avisa_lunes: tres números y lo que toca. La tarea se programa al publicar.
create table app.usage_errors (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  day date not null,
  module text not null,
  kind text not null check (kind in ('js', 'promesa', 'red')),
  reason text not null check (length(reason) between 1 and 160),
  place text not null default '' check (length(place) <= 80),
  times integer not null default 1,
  last_at timestamptz not null default now(),
  constraint usage_errors_pkey primary key (organization_id, day, module, kind, reason, place)
);
create table app.growth_goals (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  target integer not null check (target between 1 and 100000),
  due date,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table app.usage_errors enable row level security;
alter table app.growth_goals enable row level security;
revoke all on app.usage_errors, app.growth_goals from public, anon, authenticated;
create index growth_goals_updated_by_idx on app.growth_goals(updated_by);

create function private.limpia_motivo(p text) returns text language sql immutable set search_path to '' as $$
  select left(btrim(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(coalesce(p, ''),
    '"[^"]*"|''[^'']*''|`[^`]*`|“[^”]*”|«[^»]*»', '…', 'g'), '[^[:space:]]+@[^[:space:]]+', '…', 'g'), 'https?://[^[:space:]]+', '…', 'g'),
    '[0-9a-f]{8}-[0-9a-f-]{20,}|[0-9][0-9 .-]{4,}[0-9]', '…', 'gi'), '[[:space:]]+', ' ', 'g')), 160)
$$;

create function public.v2_usage_error(organization_id uuid, module text, kind text, reason text, place text default '')
returns void language plpgsql security definer set search_path to '' as $$
declare v_org uuid := v2_usage_error.organization_id; v_mod text := v2_usage_error.module; v_r text := private.limpia_motivo(v2_usage_error.reason);
  v_p text := case when v2_usage_error.place ~ '^/[a-zA-Z0-9_/.-]{1,70}(:[0-9]{1,6})?$' then v2_usage_error.place else '' end;
begin
  if (select auth.uid()) is null or not (v_mod = any(private.usage_modulos())) or v2_usage_error.kind is null or v2_usage_error.kind not in ('js', 'promesa', 'red') or v_r = '' then return; end if;
  if not exists (select 1 from public.organization_memberships m where m.organization_id = v_org and m.user_id = (select auth.uid()) and m.active and m.role <> 'Tanner') then return; end if;
  if (select count(*) from app.usage_errors e where e.organization_id = v_org and e.day = private.hoy_mx()) >= 200 then return; end if;
  insert into app.usage_errors as e (organization_id, day, module, kind, reason, place) values (v_org, private.hoy_mx(), v_mod, v2_usage_error.kind, v_r, v_p)
  on conflict on constraint usage_errors_pkey do update set times = e.times + 1, last_at = now() where e.times < 5000;
end $$;

create function public.v2_usage_errors(organization_id uuid, days integer default 28)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare v_org uuid := v2_usage_errors.organization_id; v_d int := greatest(1, least(coalesce(days, 28), 365));
begin
  if not private.has_module_access(v_org, 'admin', false) then raise exception 'Not authorized'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('module', x.module, 'kind', x.kind, 'reason', x.reason, 'place', x.place, 'times', x.n, 'last', x.ultima) order by x.ultima desc)
    from (select e.module, e.kind, e.reason, e.place, sum(e.times) n, max(e.last_at) ultima from app.usage_errors e
           where e.organization_id = v_org and e.day > private.hoy_mx() - v_d group by 1, 2, 3, 4 order by max(e.last_at) desc limit 100) x), '[]'::jsonb);
end $$;

-- Una sola cuenta para la pantalla y el aviso. "Entraron" usa la misma fecha que v2_bi_serie.
create function private.meta_del_club(p_org uuid, p_desde date, p_hasta date)
returns table(activos integer, entraron integer, se_fueron integer) language sql stable security definer set search_path to '' as $$
  select count(*) filter (where p.status = 'active' and p.archived_at is null)::int,
    count(*) filter (where p.archived_at is null and coalesce(p.registered_at::date, p.joined_at::date, (p.created_at at time zone 'America/Mexico_City')::date) between p_desde and p_hasta)::int,
    count(*) filter (where p.status = 'withdrawn' and p.withdrawn_at::date between p_desde and p_hasta)::int
  from app.players p where p.organization_id = p_org
$$;

create function public.v2_metas(organization_id uuid)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare v_org uuid := v2_metas.organization_id; v_hoy date := private.hoy_mx();
begin
  if not private.bi_puede_ver(v_org) then raise exception 'Not authorized'; end if;
  return jsonb_build_object('activos', (select m.activos from private.meta_del_club(v_org, v_hoy, v_hoy) m),
    'meta', (select g.target from app.growth_goals g where g.organization_id = v_org),
    'para', (select g.due from app.growth_goals g where g.organization_id = v_org),
    'edita', private.is_presidency(v_org),
    'meses', (select jsonb_agg(jsonb_build_object('mes', d.mes, 'entraron', m.entraron, 'seFueron', m.se_fueron) order by d.mes desc)
      from (select (date_trunc('month', v_hoy) - make_interval(months => n))::date mes from generate_series(0, 5) n) d
      cross join lateral private.meta_del_club(v_org, d.mes, (d.mes + interval '1 month - 1 day')::date) m));
end $$;

create function public.v2_set_meta(organization_id uuid, target integer, due date default null)
returns void language plpgsql security definer set search_path to '' as $$
declare v_org uuid := v2_set_meta.organization_id;
begin
  if not private.is_presidency(v_org) then raise exception 'Not authorized'; end if;
  if v2_set_meta.target is null or v2_set_meta.target not between 1 and 100000 then raise exception 'Invalid target'; end if;
  if v2_set_meta.due is not null and v2_set_meta.due <= private.hoy_mx() then raise exception 'Invalid date'; end if;
  insert into app.growth_goals as g (organization_id, target, due, updated_by) values (v_org, v2_set_meta.target, v2_set_meta.due, (select auth.uid()))
  on conflict on constraint growth_goals_pkey do update set target = excluded.target, due = excluded.due, updated_by = excluded.updated_by, updated_at = now();
end $$;

-- Lunes, desde las 9 am y una sola vez. Sólo clubes con meta puesta.
create function private.avisa_lunes(p_ahora timestamptz default now())
returns integer language plpgsql security definer set search_path to '' as $$
declare r record; m record; v_hoy date; v_pr int; v_esperan int; v_total int := 0; v_titulo text; v_body text; v_toca text; v_url text;
begin
  for r in select g.organization_id, g.target, coalesce(nullif(o.timezone, ''), 'America/Mexico_City') tz
      from app.growth_goals g join public.organizations o on o.id = g.organization_id and o.status = 'active'
  loop
    v_hoy := (p_ahora at time zone r.tz)::date;
    continue when extract(isodow from v_hoy) <> 1 or extract(hour from p_ahora at time zone r.tz) not between 9 and 18;
    continue when exists (select 1 from app.announcements a where a.organization_id = r.organization_id and a.source = 'resumen_lunes' and (a.published_at at time zone r.tz)::date = v_hoy);
    select * into m from private.meta_del_club(r.organization_id, v_hoy - 7, v_hoy - 1);
    select count(*) into v_pr from app.prospects p where p.organization_id = r.organization_id and (p.created_at at time zone r.tz)::date between v_hoy - 7 and v_hoy - 1;
    select count(distinct private.tel10(p.phone)) into v_esperan from private.registros_por_escribir(r.organization_id) q join app.prospects p on p.id = q.id;
    v_titulo := 'Van ' || m.activos || ' de ' || r.target || ' Tanners';
    if v_esperan > 0 then
      v_toca := 'Toca: escribirle a ' || v_esperan || case when v_esperan = 1 then ' familia que se registró.' else ' familias que se registraron.' end; v_url := '/marketing/crecer/';
    elsif m.se_fueron > m.entraron then v_toca := 'Toca: ver por qué se están yendo.'; v_url := '/metricas/';
    elsif v_pr = 0 then v_toca := 'Toca: compartir la liga de registro, nadie nuevo preguntó.'; v_url := '/metricas/#registro';
    else v_toca := 'Todo al día. Dale una vuelta a Métricas.'; v_url := '/metricas/'; end if;
    v_body := 'La semana pasada: ' || case when m.entraron = 1 then 'entró 1' else 'entraron ' || m.entraron end || ', ' || case when m.se_fueron = 1 then 'se fue 1' else 'se fueron ' || m.se_fueron end
      || ' y ' || case when v_pr = 1 then 'preguntó 1 familia' else 'preguntaron ' || v_pr || ' familias' end || '. ' || v_toca;
    insert into app.announcements(organization_id, title, body, source, audience_type, audience_value, published_by) values (r.organization_id, v_titulo, v_body, 'resumen_lunes', 'role', 'Presidencia', null);
    perform private.notify_push(r.organization_id, v_titulo, v_body, 'role', 'Presidencia', v_url);
    v_total := v_total + 1;
  end loop;
  return v_total;
end $$;

revoke all on function private.limpia_motivo(text), private.meta_del_club(uuid, date, date), private.avisa_lunes(timestamptz),
  public.v2_usage_error(uuid, text, text, text, text), public.v2_usage_errors(uuid, integer), public.v2_metas(uuid), public.v2_set_meta(uuid, integer, date) from public, anon, authenticated;
grant execute on function public.v2_usage_error(uuid, text, text, text, text), public.v2_usage_errors(uuid, integer), public.v2_metas(uuid), public.v2_set_meta(uuid, integer, date) to authenticated;

-- La meta que dio Presidencia el 29/12/2026.
insert into app.growth_goals(organization_id, target) select id, 100 from public.organizations where id = '3776f3a6-8c3d-4f46-bd03-5f1e59deb6f8' on conflict do nothing;
