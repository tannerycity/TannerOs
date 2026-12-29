-- BASE LOCAL DESECHABLE para probar supabase/pendientes/voz_tanner_v1.sql sin
-- tocar produccion. Sólo lo que el archivo necesita. Los datos son inventados.
\set ON_ERROR_STOP 1
do $$ begin if current_database() <> 'voz_local' then raise exception 'Sólo se corre en voz_local (estas en %)', current_database(); end if; end $$;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
end $$;
create schema app; create schema private; create schema auth; create schema extensions;
create extension pgcrypto schema extensions;
grant usage on schema public, auth to anon, authenticated;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create table public.organizations (id uuid primary key, slug text unique, name text, public_key text, status text default 'active');
create table public.organization_memberships (organization_id uuid, user_id uuid, role text, active boolean default true, encuestas text default '');
create table app.categories (id uuid default gen_random_uuid(), organization_id uuid, name text, sort_order int, status text default 'active');
create table app.guardians (id uuid primary key default gen_random_uuid(), organization_id uuid, first_name text, last_name text, phone text, status text default 'active', user_id uuid);
create table app.players (id uuid primary key default gen_random_uuid(), organization_id uuid, first_name text, category text, status text default 'active', archived_at timestamptz);
create table app.player_guardians (player_id uuid, guardian_id uuid, is_primary boolean, organization_id uuid);
create function private.public_organization(p text) returns uuid language sql stable security definer as $$ select id from public.organizations where slug = p or public_key = p $$;
create function private.is_presidency(p uuid) returns boolean language sql stable security definer as $$ select exists (select 1 from public.organization_memberships where organization_id = p and user_id = auth.uid() and active and role = 'Presidencia') $$;
create function private.can_use_surveys(p uuid, w boolean) returns boolean language sql stable security definer as $$ select private.is_presidency(p) or exists (select 1 from public.organization_memberships where organization_id = p and user_id = auth.uid() and active and (encuestas = 'rw' or (encuestas = 'r' and not w))) $$;
create function private.enforce_public_rate_limit(a text, n int, w interval) returns void language sql as $$ select $$;
create function private.portal_guardian() returns app.guardians language sql stable security definer as $$ select g.* from app.guardians g where g.user_id = auth.uid() limit 1 $$;

insert into public.organizations values ('00000000-0000-0000-0000-0000000000a1', 'tannery-city-fc', 'Club de prueba', 'llave', 'active'), ('00000000-0000-0000-0000-0000000000b1', 'otro-club', 'Otro', 'llave2', 'active');
insert into public.organization_memberships values
 ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000001', 'Presidencia', true, ''),
 ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000002', 'Operaciones', true, 'rw'),
 ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000003', 'Formadores', true, 'rw'),
 ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000004', 'Taquilla', true, ''),
 ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000005', 'Presidencia', true, '');
insert into app.categories(organization_id, name, sort_order) select '00000000-0000-0000-0000-0000000000a1', n, o from (values ('Baby Tanner', 1), ('T6', 2), ('T10', 3), ('T12', 4)) x(n, o);
-- 40 familias. La 1 tiene mama y papa y dos hijos; la 2 y la 3 comparten WhatsApp (son una).
do $$ declare g uuid; g2 uuid; p uuid; o uuid := '00000000-0000-0000-0000-0000000000a1'; begin
  for i in 1..41 loop
    insert into app.guardians(organization_id, first_name, last_name, phone, user_id) values (o, 'Tutor' || i, 'Prueba', '477000' || lpad((case when i = 3 then 2 else i end)::text, 4, '0'), case when i = 1 then '00000000-0000-0000-0000-0000000000f1'::uuid end) returning id into g;
    insert into app.players(organization_id, first_name, category) values (o, 'Hijo' || i, 'T10') returning id into p;
    insert into app.player_guardians values (p, g, true, o);
    if i = 1 then
      insert into app.guardians(organization_id, first_name, phone) values (o, 'Papa1', '4771110000') returning id into g2; insert into app.player_guardians values (p, g2, false, o);
      insert into app.players(organization_id, first_name, category) values (o, 'Hijo1b', 'T6') returning id into p; insert into app.player_guardians values (p, g2, true, o);
    end if;
  end loop;
end $$;
