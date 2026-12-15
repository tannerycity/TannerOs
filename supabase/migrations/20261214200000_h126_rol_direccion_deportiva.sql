-- h126 (14/12/2026): rol "Dirección deportiva".
-- Presidencia: "no sé si ese rol sea como operaciones... ayúdame a definirlo".
-- No es Operaciones (caja, tienda, utilería) ni Formador (sólo ve sus
-- categorías): dirige lo deportivo de todo el club. Ve todas las categorías,
-- publica la Semana Tanner, el banco de tareas y los planes; no ve dinero ni
-- administra usuarios. Código 'sports_director'; nombre 'Dirección deportiva'.
-- Sólo agrega: no cambia el rol de nadie ni toca datos de jugadores.

create or replace function private.role_code_to_legacy(p_role_code text)
returns text language sql immutable set search_path to '' as $$
  select case p_role_code
    when 'president' then 'Presidencia'
    when 'operations' then 'Operaciones'
    when 'sports_director' then 'Dirección deportiva'
    when 'coach' then 'Formadores'
    when 'academy' then 'Academia'
    when 'cashier' then 'Taquilla'
    when 'accounting' then 'Contabilidad'
    when 'commercial' then 'Marketing'
    when 'scouting' then 'Scouting'
    when 'player' then 'Tanner'
    else null end
$$;

create or replace function private.legacy_role_to_code(p_role text)
returns text language sql immutable set search_path to '' as $$
  select case p_role
    when 'Presidencia' then 'president'
    when 'Operaciones' then 'operations'
    when 'Dirección deportiva' then 'sports_director'
    when 'Formadores' then 'coach'
    when 'Academia' then 'academy'
    when 'Taquilla' then 'cashier'
    when 'Contabilidad' then 'accounting'
    when 'Marketing' then 'commercial'
    when 'La Quinta Fuerza' then 'commercial'
    when 'Scouting' then 'scouting'
    when 'Tanner' then 'player'
    else null end
$$;

alter table app.organization_invitations drop constraint if exists organization_invitations_role_code_check;
alter table app.organization_invitations add constraint organization_invitations_role_code_check
  check (role_code = any (array['owner','president','operations','sports_director','coach','academy','cashier','accounting','commercial','scouting','player']));

create or replace function private.accept_pending_invites(p_user_id uuid, p_email text)
returns integer language plpgsql security definer set search_path to 'pg_catalog', 'public', 'app' as $function$
declare r record;v_count integer:=0;v_legacy_role text;
begin
  for r in
    select * from app.organization_invitations
    where lower(email)=lower(p_email) and status='pending' and expires_at>=now()
    for update
  loop
    v_legacy_role:=case r.role_code when 'owner' then 'Presidencia' else private.role_code_to_legacy(r.role_code) end;
    if v_legacy_role is null then raise exception 'Unknown role code %',r.role_code;end if;
    insert into public.organization_memberships(organization_id,user_id,role,active,is_owner,created_at,updated_at)
    values(r.organization_id,p_user_id,v_legacy_role,true,r.role_code='owner',now(),now())
    on conflict(organization_id,user_id) do update set role=excluded.role,active=true,is_owner=excluded.is_owner,updated_at=now();
    update app.organization_invitations set status='accepted',accepted_by=p_user_id,accepted_at=now(),updated_at=now() where id=r.id;
    v_count:=v_count+1;
  end loop;
  return v_count;
end
$function$;

create or replace function private.command_create_invitation(p_organization_id uuid, p_email text, p_role_code text)
returns uuid language plpgsql security definer set search_path to 'pg_catalog', 'public', 'app', 'private', 'extensions' as $function$
declare v_id uuid; v_actor uuid:=(select auth.uid()); v_email text:=lower(trim(p_email));
begin
  if not private.can_manage_users(p_organization_id) then raise exception 'Not authorized'; end if;
  if v_email is null or position('@' in v_email)<2 then raise exception 'Valid email required'; end if;
  if p_role_code not in ('owner','president','operations','sports_director','coach','academy','cashier','accounting','commercial','scouting','player') then raise exception 'Invalid role'; end if;
  update app.organization_invitations set status='revoked',updated_at=now()
    where organization_id=p_organization_id and lower(email)=v_email and status='pending';
  insert into app.organization_invitations(organization_id,email,role_code,invited_by,token_hash,status,expires_at)
  values(p_organization_id,v_email,p_role_code,v_actor,encode(digest(gen_random_uuid()::text,'sha256'),'hex'),'pending',now()+interval '7 days')
  returning id into v_id;
  insert into app.domain_events(organization_id,event_type,aggregate_type,aggregate_id,payload,actor_user_id)
  values(p_organization_id,'OrganizationInvitationCreated','invitation',v_id,jsonb_build_object('email',v_email,'role_code',p_role_code),v_actor);
  return v_id;
end;
$function$;

create or replace function private.command_delete_staff_member(p_organization_id uuid, p_member_id uuid)
returns jsonb language plpgsql security definer set search_path to 'pg_catalog', 'app', 'public', 'private' as $function$
declare m app.staff_members; v_mem public.organization_memberships; v_code text; v_acceso boolean := false;
begin
  if not private.is_presidency(p_organization_id) then raise exception 'Sólo Presidencia puede eliminar a alguien del staff'; end if;
  select * into m from app.staff_members where id = p_member_id and organization_id = p_organization_id for update;
  if m.id is null then raise exception 'Ficha no encontrada'; end if;
  if m.active then raise exception 'Primero dale de baja; después se puede eliminar'; end if;
  if m.user_id is not null then
    if m.user_id = (select auth.uid()) then raise exception 'No puedes eliminar tu propia ficha'; end if;
    select * into v_mem from public.organization_memberships where organization_id = p_organization_id and user_id = m.user_id;
    if v_mem.id is not null and v_mem.active then
      if v_mem.is_owner then raise exception 'La cuenta del dueño del club no se puede quitar'; end if;
      if v_mem.role = 'Presidencia' then raise exception 'A alguien de Presidencia se le quita el acceso desde Usuarios'; end if;
      v_code := case v_mem.role when 'Operaciones' then 'operations' when 'Dirección deportiva' then 'sports_director' when 'Formadores' then 'coach' when 'Academia' then 'academy'
        when 'Taquilla' then 'cashier' when 'Contabilidad' then 'accounting' when 'Marketing' then 'commercial'
        when 'Scouting' then 'scouting' when 'Tanner' then 'player' end;
      if v_code is null then raise exception 'Ese rol se maneja desde Usuarios'; end if;
      perform private.command_update_membership_admin(p_organization_id, v_mem.id, v_code, false);
      v_acceso := true;
    end if;
    delete from app.category_staff_assignments where organization_id = p_organization_id and user_id = m.user_id;
    delete from app.academy_staff_assignments where organization_id = p_organization_id and user_id = m.user_id;
  end if;
  delete from app.staff_members where id = m.id;
  insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload, actor_user_id)
  values (p_organization_id, 'StaffMemberDeleted', 'staff_member', m.id,
          jsonb_build_object('fullName', m.full_name, 'userId', m.user_id, 'accessRemoved', v_acceso), (select auth.uid()));
  return jsonb_build_object('accessRemoved', v_acceso, 'files', to_jsonb(array_remove(array[m.photo_path, m.photo_thumb_path], null)));
end $function$;

-- Permisos del rol en cada club. Lee y opera lo deportivo de todo el club;
-- consulta fichajes, utilería y academias; nada de dinero ni usuarios.
-- jugadores_estado en lectura = ve todas las categorías (is_player_admin).
insert into public.role_module_permissions (organization_id, role, module_code, can_read, can_write)
select o.id, 'Dirección deportiva', x.code, true, x.w
from public.organizations o
cross join (values
  ('inicio', false), ('centro_tanner', false), ('calendario', true), ('asistencia', true),
  ('callups', true), ('convocatoria', true), ('club', true), ('formacion', true),
  ('formacion_direccion', true), ('jugadores', true), ('jugadores_estado', false),
  ('scouting', true), ('prospectos', false), ('utileria', false), ('academias', false)
) as x(code, w)
where exists (select 1 from public.role_module_permissions r where r.organization_id = o.id)
on conflict do nothing;
