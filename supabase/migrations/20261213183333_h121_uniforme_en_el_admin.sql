-- El uniforme del Tanner en el admin (h121, Fase 2).
--
-- Mich: "y como admin pues ponerle así de ya tiene sus uniformes, o está en
-- pedido, o no ha pedido... eso estaría interesante saber". Fase 1 (h120)
-- dejó el conteo de jerseys por Tanner para el portal. Aquí:
--
--   · app.player_uniform_prior: los jerseys que el Tanner YA tenía antes de
--     que el club vendiera por el sistema ("lo compró en 2025"). Se suman a
--     los entregados: así esa familia no recibe alertas de más.
--   · jerseys_del_tanner devuelve también 'antes' y lo suma a 'entregados'.
--   · v2_uniformes(org): el conteo de todos los activos de un jalón, para la
--     lista de Jugadores (filtros y avance por categoría).
--   · v2_set_uniforme_antes(org, player, jerseys, nota): la marca a mano.
--
-- Leer pide Jugadores (lectura); marcar pide Jugadores (escritura).

create table if not exists app.player_uniform_prior (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  player_id uuid not null references app.players(id) on delete cascade,
  jerseys int not null check (jerseys between 0 and 10),
  note text,
  set_by uuid,
  set_at timestamptz not null default now(),
  primary key (organization_id, player_id)
);
alter table app.player_uniform_prior enable row level security;
revoke all on app.player_uniform_prior from public, anon, authenticated;
-- Un club demo o en solo lectura no marca nada (o4).
drop trigger if exists zz_club_read_only on app.player_uniform_prior;
create trigger zz_club_read_only before insert or delete or update on app.player_uniform_prior for each row execute function private.guard_club_read_only();

create or replace function private.jerseys_del_tanner(p_organization_id uuid, p_player_id uuid)
returns jsonb language sql stable security definer set search_path = 'pg_catalog', 'app', 'private' as $$
  with piezas as (
    select private.order_stage(o.organization_id, o.id)->>'stage' as stage, i.quantity
      from app.orders o
      join app.order_items i on i.order_id = o.id
      left join app.products p on p.id = i.product_id
     where o.organization_id = p_organization_id and o.player_id = p_player_id
       and o.archived_at is null
       and coalesce(o.status, '') not in ('cancelled', 'canceled', 'cancelado', 'refunded', 'draft')
       and coalesce(p.personalizable, coalesce(p.name, i.description, '') ~* '(jersey|uniforme|playera)')
  ), antes as (
    select coalesce((select u.jerseys from app.player_uniform_prior u
                      where u.organization_id = p_organization_id and u.player_id = p_player_id), 0) as n
  )
  select jsonb_build_object(
    'meta', 2,
    'antes', (select n from antes),
    'entregados', (select n from antes) + coalesce((select sum(quantity) from piezas where stage = 'entregado'), 0),
    'enCamino', coalesce((select sum(quantity) from piezas where stage in ('para_proveedor', 'con_proveedor', 'para_entregar')), 0),
    'porPagar', coalesce((select sum(quantity) from piezas where stage in ('por_validar', 'por_cobrar')), 0))
$$;
revoke all on function private.jerseys_del_tanner(uuid, uuid) from public, anon, authenticated;

create or replace function public.v2_uniformes(organization_id uuid)
returns jsonb language plpgsql stable security definer set search_path = 'pg_catalog', 'app', 'private' as $$
declare v_org uuid := organization_id;
begin
  if not private.has_module_access(v_org, 'players', false) then raise exception 'Not authorized'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('playerId', p.id) || private.jerseys_del_tanner(v_org, p.id) ||
             jsonb_build_object('nota', (select u.note from app.player_uniform_prior u where u.organization_id = v_org and u.player_id = p.id)))
      from app.players p
     where p.organization_id = v_org and p.archived_at is null and p.status = 'active'), '[]'::jsonb);
end $$;
revoke all on function public.v2_uniformes(uuid) from public, anon;
grant execute on function public.v2_uniformes(uuid) to authenticated;

create or replace function public.v2_set_uniforme_antes(organization_id uuid, player_id uuid, jerseys int, note text default null)
returns jsonb language plpgsql security definer set search_path = 'pg_catalog', 'app', 'private' as $$
declare v_org uuid := organization_id; v_player uuid := player_id;
begin
  if not private.has_module_access(v_org, 'players', true) then raise exception 'Not authorized'; end if;
  if not exists (select 1 from app.players p where p.id = v_player and p.organization_id = v_org) then raise exception 'Player not found'; end if;
  if jerseys is null or jerseys < 0 or jerseys > 10 then raise exception 'Jerseys must be between 0 and 10'; end if;
  if jerseys = 0 then
    delete from app.player_uniform_prior u where u.organization_id = v_org and u.player_id = v_player;
  else
    insert into app.player_uniform_prior as u (organization_id, player_id, jerseys, note, set_by, set_at)
    values (v_org, v_player, jerseys, nullif(trim(coalesce(note, '')), ''), auth.uid(), now())
    on conflict (organization_id, player_id) do update
      set jerseys = excluded.jerseys, note = excluded.note, set_by = excluded.set_by, set_at = now();
  end if;
  return private.jerseys_del_tanner(v_org, v_player);
end $$;
revoke all on function public.v2_set_uniforme_antes(uuid, uuid, int, text) from public, anon;
grant execute on function public.v2_set_uniforme_antes(uuid, uuid, int, text) to authenticated;
