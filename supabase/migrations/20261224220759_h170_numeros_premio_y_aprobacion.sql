-- h170 · Presidencia (24/12/2026): "el 7 y el 10 no quiero que salgan; si yo se
-- lo quiero poner, se lo pongamos. Es como un premio". Cada club define sus
-- números premio; sólo Presidencia los da, sea cual sea la pantalla. Y el
-- número que alguien más escoge al inscribir queda "por aprobar".
create table app.club_reserved_numbers (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  number text not null check (number ~ '^[1-9][0-9]{0,2}$'),
  created_at timestamptz not null default now(),
  primary key (organization_id, number)
);
alter table app.club_reserved_numbers enable row level security;
revoke all on app.club_reserved_numbers from public, anon, authenticated;
insert into app.club_reserved_numbers(organization_id, number)
select o.id, n from public.organizations o cross join unnest(array['7','10']) n where o.id = '3776f3a6-8c3d-4f46-bd03-5f1e59deb6f8';

alter table app.players add column jersey_pending boolean not null default false;

create function private.numero_premio() returns trigger language plpgsql security definer set search_path to '' as $$
declare v_new text := nullif(ltrim(btrim(coalesce(new.jersey_number, '')), '0'), ''); v_presi boolean;
begin
  -- Sólo cuando el número cambia: quien ya trae el 7 lo conserva.
  if tg_op = 'UPDATE' then
    if v_new is not distinct from nullif(ltrim(btrim(coalesce(old.jersey_number, '')), '0'), '') then return new; end if;
  end if;
  if v_new is null then new.jersey_pending := false; return new; end if;
  if (select auth.uid()) is null then return new; end if;
  v_presi := coalesce(private.is_presidency(new.organization_id), false);
  if not v_presi and exists (select 1 from app.club_reserved_numbers r where r.organization_id = new.organization_id and r.number = v_new) then
    raise exception 'El % es número premio: sólo lo da Presidencia.', v_new;
  end if;
  new.jersey_pending := case when v_presi then false when tg_op = 'INSERT' then true else new.jersey_pending end;
  return new;
end $$;
revoke all on function private.numero_premio() from public, anon, authenticated;
create trigger trg_numero_premio before insert or update of jersey_number on app.players
  for each row execute function private.numero_premio();

create or replace function public.v2_jersey_board(organization_id uuid, category text)
returns jsonb language sql security definer set search_path to 'pg_catalog', 'private' as $$
  select private.query_jersey_board(organization_id, category) || jsonb_build_object(
    'reserved', coalesce((select jsonb_agg(r.number order by r.number::int) from app.club_reserved_numbers r where r.organization_id = v2_jersey_board.organization_id), '[]'::jsonb),
    'canReserved', coalesce(private.is_presidency(organization_id), false))
$$;

create function public.v2_jersey_pending(organization_id uuid)
returns jsonb language sql stable security definer set search_path to '' as $$
  select case when private.is_presidency(v2_jersey_pending.organization_id) then coalesce((
    select jsonb_agg(jsonb_build_object('playerId', p.id, 'number', p.jersey_number, 'category', p.category,
             'name', btrim(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, ''))) order by p.created_at)
      from app.players p where p.organization_id = v2_jersey_pending.organization_id and p.jersey_pending
       and p.status = 'active' and p.archived_at is null), '[]'::jsonb) else '[]'::jsonb end
$$;

-- Aprueba el número que se está viendo: si alguien lo cambió, no aprueba otro.
create function public.v2_approve_jersey(organization_id uuid, player_id uuid, number text)
returns void language plpgsql security definer set search_path to '' as $$
begin
  if not coalesce(private.is_presidency(v2_approve_jersey.organization_id), false) then raise exception 'Los números los aprueba Presidencia.'; end if;
  update app.players p set jersey_pending = false, updated_at = now()
   where p.id = v2_approve_jersey.player_id and p.organization_id = v2_approve_jersey.organization_id
     and p.archived_at is null and p.jersey_pending and p.jersey_number = v2_approve_jersey.number;
  if not found then raise exception 'Ese número ya cambió. Vuelve a abrir Fichajes.'; end if;
  insert into app.audit_events(organization_id, actor_user_id, actor_label, event_type, aggregate_type, aggregate_id, payload, occurred_at)
  values (v2_approve_jersey.organization_id, (select auth.uid()), private.current_actor_label(v2_approve_jersey.organization_id),
    'jerseyApproved', 'players', v2_approve_jersey.player_id::text, jsonb_build_object('numero', v2_approve_jersey.number), now());
end $$;
revoke all on function public.v2_jersey_pending(uuid), public.v2_approve_jersey(uuid, uuid, text) from public, anon;
grant execute on function public.v2_jersey_pending(uuid), public.v2_approve_jersey(uuid, uuid, text) to authenticated, service_role;;
