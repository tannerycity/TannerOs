-- h173 · Home: toques contados, próximo entrenamiento y patrocinadores (26/12/2026)
--
-- Presidencia: "las métricas, sí o sí", "si podemos ver los entrenamientos" y
-- los patrocinadores "déjalo todo creado, todavía no los he subido".
--
-- 1. app.home_daily: un número por día, botón, aparato y tipo de visita. Nada
--    más: sin nombre, teléfono, IP, huella ni cookie. Por eso cuenta visitas,
--    no personas, y NO usa private.enforce_public_rate_limit (guarda una huella
--    por solicitud). Contra el abuso: catálogo cerrado y un tope diario por
--    renglón, así nadie puede llenar la base ni inflar sin límite.
-- 2. v2_public_home_toque: lo manda la página, sin sesión.
-- 3. v2_public_home: el próximo día con entrenamiento y los patrocinadores.
--      · Entrenamientos: sólo de meses publicados en el Plan del mes, igual que
--        la agenda pública. Un mes en borrador no enseña nada.
--      · Patrocinadores: convenio activo y vigente, y logo. Sin logo, no sale.
-- 4. v2_home_resumen: los números, para quien ya ve Métricas.

create table if not exists app.home_daily (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  day date not null,
  evento text not null,
  aparato text not null check (aparato in ('celular','web')),
  quien text not null check (quien in ('sin_sesion','familia','staff')),
  total integer not null default 0,
  primary key (organization_id, day, evento, aparato, quien)
);
alter table app.home_daily enable row level security;
revoke all on table app.home_daily from public, anon, authenticated;

create or replace function private.home_eventos()
returns text[] language sql immutable set search_path to '' as $$
  select array['visita','familias','inscribir','calendario','tienda','reglamento','whatsapp','entreno','staff','trabaja','redes','patrocinadores']
$$;
revoke all on function private.home_eventos() from public, anon, authenticated;

create or replace function public.v2_public_home_toque(club_key text, evento text, aparato text, quien text)
returns void language plpgsql security definer set search_path to '' as $$
declare v_org uuid;
begin
  if evento is null or not (evento = any(private.home_eventos())) or coalesce(aparato, '') not in ('celular','web')
     or coalesce(quien, '') not in ('sin_sesion','familia','staff') then return; end if;
  v_org := private.public_organization(club_key);
  if v_org is null then return; end if;
  insert into app.home_daily as h (organization_id, day, evento, aparato, quien, total)
  values (v_org, (now() at time zone 'America/Mexico_City')::date, v2_public_home_toque.evento, v2_public_home_toque.aparato, v2_public_home_toque.quien, 1)
  on conflict on constraint home_daily_pkey do update set total = h.total + 1 where h.total < 5000;
end $$;

create or replace function private.sponsor_en_home(p_org uuid, p_sponsor uuid)
returns boolean language sql stable security definer set search_path to '' as $$
  select exists (select 1 from app.sponsors s
      join app.sponsor_agreements a on a.sponsor_id = s.id and a.organization_id = s.organization_id
     where s.id = p_sponsor and s.organization_id = p_org and s.archived_at is null and s.removed_at is null
       and s.logo_path is not null and a.status = 'active'
       and (a.starts_on is null or a.starts_on <= (now() at time zone 'America/Mexico_City')::date)
       and (a.ends_on is null or a.ends_on >= (now() at time zone 'America/Mexico_City')::date))
$$;
revoke all on function private.sponsor_en_home(uuid, uuid) from public, anon, authenticated;

create or replace function public.v2_public_home(club_key text)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare v_org uuid := private.public_organization(club_key); v_tz text; v_cal jsonb; v_hoy date; v_dia date; v_entreno jsonb;
begin
  if v_org is null then raise exception 'Club unavailable'; end if;
  select coalesce(nullif(o.timezone, ''), 'America/Mexico_City'), coalesce(o.settings->'calendar', '{}'::jsonb) into v_tz, v_cal
    from public.organizations o where o.id = v_org and o.status = 'active';
  if v_tz is null then raise exception 'Club unavailable'; end if;
  v_hoy := (now() at time zone v_tz)::date;
  if coalesce((v_cal->>'public')::boolean, false) then
    select min((s.starts_at at time zone v_tz)::date) into v_dia from app.sessions s
     where s.organization_id = v_org and s.session_type = 'training' and s.status = 'scheduled' and s.category_id is not null
       and s.starts_at > now() and s.starts_at < now() + interval '8 days'
       and (not coalesce((v_cal->>'requirePlan')::boolean, false) or private.month_plan_published(v_org, (s.starts_at at time zone v_tz)::date));
  end if;
  if v_dia is not null then
    select jsonb_build_object('dia', v_dia, 'hoy', v_hoy, 'bloques', jsonb_agg(jsonb_build_object('hora', b.hora, 'categorias', b.cats) order by b.hora)) into v_entreno
      from (select x.hora, jsonb_agg(x.name order by x.orden nulls last, x.name) cats
              from (select distinct to_char(s.starts_at at time zone v_tz, 'HH24:MI') hora, c.name, c.sort_order orden
                      from app.sessions s join app.categories c on c.id = s.category_id and c.organization_id = s.organization_id
                     where s.organization_id = v_org and s.session_type = 'training' and s.status = 'scheduled'
                       and s.starts_at > now() and (s.starts_at at time zone v_tz)::date = v_dia) x group by x.hora) b;
  end if;
  return jsonb_build_object('entreno', v_entreno,
    'patrocinadores', coalesce((select jsonb_agg(jsonb_build_object('nombre', s.name, 'logo', s.logo_path) order by s.name)
      from (select x.name, x.logo_path from app.sponsors x where x.organization_id = v_org and private.sponsor_en_home(v_org, x.id) order by x.name limit 12) s), '[]'::jsonb));
end $$;

-- El logo vive en el espacio privado: sin sesión sólo se lee el que sale en Home.
create or replace function private.es_logo_de_home(p_name text)
returns boolean language sql stable security definer set search_path to '' as $$
  select exists (select 1 from app.sponsors s where s.logo_path = p_name and private.sponsor_en_home(s.organization_id, s.id))
$$;
create policy tanneros_home_sponsor_logo_read on storage.objects for select to anon, authenticated
  using (bucket_id = 'tanneros-private' and split_part(name, '/', 3) = 'sponsors' and split_part(name, '/', 4) = 'logos' and private.es_logo_de_home(name));

create or replace function public.v2_home_resumen(organization_id uuid, days integer default 28)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare v_org uuid := v2_home_resumen.organization_id; v_d int := greatest(1, least(coalesce(days, 28), 365));
        v_hoy date := (now() at time zone 'America/Mexico_City')::date; v_desde date := v_hoy - (v_d - 1); v_antes date := v_desde - v_d;
begin
  if not private.bi_puede_ver(v_org) then raise exception 'Not authorized'; end if;
  return jsonb_build_object('desde', v_desde, 'hasta', v_hoy, 'dias', v_d,
    'midiendoDesde', (select min(h.day) from app.home_daily h where h.organization_id = v_org),
    'visitas', coalesce((select jsonb_agg(jsonb_build_object('dia', x.day, 'valor', x.n) order by x.day)
       from (select h.day, sum(h.total) n from app.home_daily h where h.organization_id = v_org and h.evento = 'visita' and h.day between v_desde and v_hoy group by h.day) x), '[]'::jsonb),
    'toques', coalesce((select jsonb_agg(jsonb_build_object('evento', x.evento, 'aparato', x.aparato, 'quien', x.quien, 'total', x.n))
       from (select h.evento, h.aparato, h.quien, sum(h.total) n from app.home_daily h where h.organization_id = v_org and h.day between v_desde and v_hoy group by 1, 2, 3) x), '[]'::jsonb),
    'antes', coalesce((select jsonb_object_agg(x.evento, x.n)
       from (select h.evento, sum(h.total) n from app.home_daily h where h.organization_id = v_org and h.day >= v_antes and h.day < v_desde group by 1) x), '{}'::jsonb),
    'registros', (select count(*) from app.prospects p where p.organization_id = v_org and p.source = 'public_form'
       and (p.created_at at time zone 'America/Mexico_City')::date between v_desde and v_hoy));
end $$;

revoke all on function public.v2_public_home_toque(text, text, text, text), public.v2_public_home(text),
  public.v2_home_resumen(uuid, integer), private.es_logo_de_home(text) from public, anon, authenticated;
grant execute on function public.v2_public_home_toque(text, text, text, text), public.v2_public_home(text), private.es_logo_de_home(text) to anon, authenticated;
grant execute on function public.v2_home_resumen(uuid, integer) to authenticated;
notify pgrst, 'reload schema';
;
