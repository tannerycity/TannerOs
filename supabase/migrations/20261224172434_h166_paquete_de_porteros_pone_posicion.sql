-- h166 · Presidencia (24/12/2026): hacer portero a alguien eran dos pasos, la
-- posición y el paquete. Ahora basta el paquete: pone la posición Portero, venga
-- de la ficha o de Fichajes. Salir del paquete no la quita: puede seguir siéndolo.
create or replace function private.trg_portero_por_paquete() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_antes text;
begin
  if new.package_id is null or not exists (select 1 from app.club_packages k where k.id = new.package_id and k.organization_id = new.organization_id and k.audience = 'porteros') then return new; end if;
  select p.position into v_antes from app.players p where p.id = new.player_id and p.organization_id = new.organization_id;
  if coalesce(v_antes, '') ilike 'porter%' then return new; end if;
  update app.players set position = 'Portero', updated_at = now() where id = new.player_id and organization_id = new.organization_id;
  insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload, actor_user_id)
  values (new.organization_id, 'PlayerPositionSet', 'player', new.player_id, jsonb_build_object('before', v_antes, 'position', 'Portero', 'reason', 'Paquete de porteros'), (select auth.uid()));
  return new;
end $$;
revoke all on function private.trg_portero_por_paquete() from public, anon, authenticated;
drop trigger if exists trg_portero_por_paquete on app.billing_profiles;
create trigger trg_portero_por_paquete after insert or update of package_id on app.billing_profiles
  for each row execute function private.trg_portero_por_paquete();;
