-- h173 · Catálogo de escuelas por club.
-- Presidencia: "que a los papás se les sugieran en el registro las escuelas que
-- ya están... y cuando no hay una, que la registren; nosotros la escribimos bien".
-- El registro público sólo recibe nombres ya revisados: lo que escribe una
-- familia no se le enseña a otra hasta que el club lo guarda en el catálogo.
create table app.schools (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (length(name) between 2 and 120),
  keys text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index schools_org_name on app.schools (organization_id, private.norm_texto(name));
alter table app.schools enable row level security;
revoke all on app.schools from public, anon, authenticated;

-- Guarda el nombre bueno y lo escribe en todas las fichas que lo traían de otra
-- forma. Lo que decía cada ficha queda en el evento, para poder regresarlo.
create or replace function private.save_school(p_organization_id uuid, p_written text[], p_name text, p_actor text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_name text := regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g'); v_keys text[]; v_row app.schools%rowtype; v_players jsonb; v_prospects jsonb;
begin
  if length(v_name) not between 2 and 120 or length(private.norm_texto(v_name)) < 2 then raise exception 'Escribe el nombre de la escuela'; end if;
  if coalesce(array_length(p_written, 1), 0) > 30 then raise exception 'Demasiados nombres'; end if;
  select array_agg(distinct k) into v_keys from (select private.norm_texto(x) k from unnest(coalesce(p_written, '{}') || v_name) x) s where length(k) >= 2;

  insert into app.schools as s (organization_id, name, keys) values (p_organization_id, v_name, v_keys)
  on conflict (organization_id, private.norm_texto(name)) do update
    set name = excluded.name, keys = (select array_agg(distinct k) from unnest(s.keys || excluded.keys) k), updated_at = now()
  returning * into v_row;
  -- Una forma de escribirla es de una sola escuela: la última que se eligió.
  update app.schools set keys = array(select k from unnest(keys) k where k <> all (v_keys) or k = private.norm_texto(name)), updated_at = now()
   where organization_id = p_organization_id and id <> v_row.id and keys && v_keys;

  with antes as (select id, school from app.players where organization_id = p_organization_id and private.norm_texto(school) = any (v_keys) and school is distinct from v_name),
       ya as (update app.players p set school = v_name from antes a where p.id = a.id returning p.id)
  select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'antes', a.school)), '[]') into v_players from antes a join ya on ya.id = a.id;
  with antes as (select id, school_name from app.prospects where organization_id = p_organization_id and private.norm_texto(school_name) = any (v_keys) and school_name is distinct from v_name),
       ya as (update app.prospects p set school_name = v_name from antes a where p.id = a.id returning p.id)
  select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'antes', a.school_name)), '[]') into v_prospects from antes a join ya on ya.id = a.id;

  insert into app.domain_events (organization_id, event_type, aggregate_type, aggregate_id, payload, actor)
  values (p_organization_id, 'SchoolSaved', 'school', v_row.id, jsonb_build_object('name', v_name, 'players', v_players, 'prospects', v_prospects), p_actor);
  return jsonb_build_object('id', v_row.id, 'name', v_name, 'players', jsonb_array_length(v_players), 'prospects', jsonb_array_length(v_prospects));
end $$;

create or replace function public.v2_save_school(organization_id uuid, written text[], name text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not (private.has_module_access(v2_save_school.organization_id, 'players', true)
    and private.has_module_access(v2_save_school.organization_id, 'jugadores_familia', true)) then raise exception 'Not authorized'; end if;
  return private.save_school(v2_save_school.organization_id, written, v2_save_school.name, coalesce((select auth.uid())::text, 'system'));
end $$;

create or replace function public.v2_schools(organization_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.has_module_access(v2_schools.organization_id, 'players', false) then raise exception 'Not authorized'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('name', s.name, 'keys', s.keys) order by s.name) from app.schools s where s.organization_id = v2_schools.organization_id), '[]'::jsonb);
end $$;

create or replace function public.v2_public_schools(club_key text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(s.name order by s.name), '[]'::jsonb) from app.schools s where s.organization_id = private.public_organization(club_key)
$$;

revoke all on function private.save_school(uuid, text[], text, text) from public, anon, authenticated;
revoke all on function public.v2_save_school(uuid, text[], text) from public, anon;
revoke all on function public.v2_schools(uuid) from public, anon;
revoke all on function public.v2_public_schools(text) from public;
grant execute on function public.v2_save_school(uuid, text[], text) to authenticated;
grant execute on function public.v2_schools(uuid) to authenticated;
grant execute on function public.v2_public_schools(text) to anon, authenticated;
;
