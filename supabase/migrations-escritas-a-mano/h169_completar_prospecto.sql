-- PENDIENTE de aplicar en la base: se mueve a supabase/migrations al publicar.
-- h169 · Presidencia (24/12/2026): "terminar de definir sus datos, y ya es un
-- Tanner". A quien se registró sin fecha de nacimiento la base no lo dejaba
-- inscribir y no había dónde ponerla. Sólo llena lo que está vacío: lo que la
-- familia escribió no se toca aquí.
create or replace function private.command_complete_prospect(p_organization_id uuid, p_prospect_id uuid, p_birth_date date, p_dominant_foot text)
returns void language plpgsql security definer set search_path to '' as $$
declare p app.prospects%rowtype; v_hoy date := (now() at time zone 'America/Mexico_City')::date;
begin
  if not private.has_module_access(p_organization_id, 'prospects', true) then raise exception 'Not authorized'; end if;
  if p_birth_date is not null and (p_birth_date > v_hoy or p_birth_date < v_hoy - interval '100 years') then raise exception 'Revisa la fecha de nacimiento.'; end if;
  if p_dominant_foot is not null and p_dominant_foot not in ('right', 'left', 'both') then raise exception 'Revisa la pierna.'; end if;
  select * into p from app.prospects where id = p_prospect_id and organization_id = p_organization_id and archived_at is null for update;
  if not found then raise exception 'Prospect not found'; end if;
  update app.prospects set birth_date = coalesce(p.birth_date, p_birth_date),
         dominant_foot = coalesce(nullif(btrim(p.dominant_foot), ''), p_dominant_foot), updated_at = now()
   where id = p.id;
  insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload, actor_user_id)
  values (p_organization_id, 'ProspectCompleted', 'prospect', p.id,
    jsonb_build_object('birthDate', p.birth_date is null and p_birth_date is not null, 'foot', nullif(btrim(p.dominant_foot), '') is null and p_dominant_foot is not null), (select auth.uid()));
end $$;
revoke all on function private.command_complete_prospect(uuid, uuid, date, text) from public, anon, authenticated;
create or replace function public.v2_complete_prospect(organization_id uuid, prospect_id uuid, birth_date date default null, dominant_foot text default null)
returns void language sql security definer set search_path to '' as $$ select private.command_complete_prospect(organization_id, prospect_id, birth_date, dominant_foot) $$;
revoke all on function public.v2_complete_prospect(uuid, uuid, date, text) from public, anon;
grant execute on function public.v2_complete_prospect(uuid, uuid, date, text) to authenticated, service_role;
-- De un fichado, a qué Tanner corresponde: la ficha lleva directo a él.
create or replace function public.v2_prospect_signings(organization_id uuid)
returns jsonb language plpgsql stable security definer set search_path to 'pg_catalog', 'app', 'private' as $$
begin
  if not private.has_any_module_access(v2_prospect_signings.organization_id, array['prospects','scouting'], false) then raise exception 'Not authorized'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'playerId', pl.id, 'at', coalesce(pl.joined_at::timestamptz, pl.registered_at, pl.created_at), 'category', pl.category, 'position', pl.position) order by coalesce(pl.joined_at::timestamptz, pl.registered_at, pl.created_at) desc)
    from app.prospects p join app.players pl on pl.id = p.converted_player_id and pl.organization_id = p.organization_id
   where p.organization_id = v2_prospect_signings.organization_id and p.status = 'converted' and p.archived_at is null), '[]'::jsonb);
end $$;
