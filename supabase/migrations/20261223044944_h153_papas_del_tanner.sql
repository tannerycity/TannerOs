-- h153 · Papás del Tanner: agregar, editar y quitar (22/12/2026)
--
-- Presidencia: "que tuviera como un botón de agregar papá" y "una sola versión
-- de la verdad". El expediente sólo sabía guardar al tutor principal; aquí cada
-- contacto se guarda por separado. Mismo candado que los datos de familia
-- (jugadores_familia con escritura) y todo queda en domain_events.
--
--   · Un teléfono es una persona: si ya es de alguien del club (la mamá de un
--     hermano), se liga a esa persona y NO se le cambian sus datos.
--   · Siempre hay un solo principal. El primero que se agrega lo es.
--   · Quitar sólo rompe el vínculo con este Tanner; la persona no se borra. Al
--     principal no se le quita mientras haya otro: primero se elige al nuevo.
create or replace function private.command_save_player_guardian(
  p_organization_id uuid, p_player_id uuid, p_guardian_id uuid, p_name text, p_phone text, p_email text,
  p_relationship text, p_is_primary boolean, p_can_pickup boolean, p_receives_billing boolean)
returns jsonb language plpgsql security definer set search_path to 'pg_catalog', 'app', 'private' as $function$
declare
  v_name text := nullif(regexp_replace(trim(coalesce(p_name,'')),'[[:space:]]+',' ','g'),'');
  v_email text := nullif(lower(trim(coalesce(p_email,''))),'');
  v_rel text := coalesce(nullif(trim(coalesce(p_relationship,'')),''),'Tutor');
  v_phone text; v_id uuid; v_otro uuid; v_ya boolean; v_principal boolean; v_ligado boolean := false;
begin
  if not private.has_module_access(p_organization_id,'jugadores_familia',true) then raise exception 'Not authorized'; end if;
  -- El candado del Tanner ordena dos guardados a la vez.
  perform 1 from app.players where id=p_player_id and organization_id=p_organization_id and archived_at is null for update;
  if not found then raise exception 'Player not found'; end if;
  if v_name is null or length(v_name)<2 or length(v_name)>120 then raise exception 'Guardian name required'; end if;
  v_phone := private.normalize_public_phone(p_phone);
  if v_phone is null then raise exception 'Guardian phone required'; end if;
  if v_email is not null and v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then raise exception 'Invalid guardian email'; end if;

  select g.id into v_otro from app.guardians g
   where g.organization_id=p_organization_id and g.status='active' and g.phone=v_phone and g.id is distinct from p_guardian_id
   order by (exists(select 1 from app.player_guardians x where x.guardian_id=g.id and x.player_id=p_player_id)) desc, g.created_at limit 1;

  if p_guardian_id is not null then
    perform 1 from app.player_guardians where organization_id=p_organization_id and player_id=p_player_id and guardian_id=p_guardian_id;
    if not found then raise exception 'Guardian not found'; end if;
    -- Si no se tocó el teléfono, dos registros viejos con el mismo no estorban.
    if v_otro is not null and not exists(select 1 from app.guardians where id=p_guardian_id and phone=v_phone) then
      raise exception 'Guardian phone in use';
    end if;
    v_id := p_guardian_id;
    -- El nombre sólo se reescribe si cambió: así no se pierde el apellido aparte.
    update app.guardians g set
      first_name = case when v_name=trim(concat_ws(' ',g.first_name,g.last_name)) then g.first_name else v_name end,
      last_name  = case when v_name=trim(concat_ws(' ',g.first_name,g.last_name)) then g.last_name else null end,
      phone=v_phone, email=v_email, updated_at=now()
     where g.id=v_id and g.organization_id=p_organization_id;
  elsif v_otro is not null then
    if exists(select 1 from app.player_guardians where player_id=p_player_id and guardian_id=v_otro) then raise exception 'Guardian already linked'; end if;
    v_id := v_otro; v_ligado := true;
  else
    insert into app.guardians(organization_id,first_name,last_name,phone,email,relationship_default,status,created_at,updated_at)
    values(p_organization_id,v_name,null,v_phone,v_email,v_rel,'active',now(),now()) returning id into v_id;
  end if;

  select exists(select 1 from app.player_guardians where organization_id=p_organization_id and player_id=p_player_id and is_primary),
         coalesce((select is_primary from app.player_guardians where player_id=p_player_id and guardian_id=v_id),false)
    into v_ya, v_principal;
  -- Quitarle lo principal a uno sin nombrar a otro dejaría al Tanner sin contacto.
  v_principal := v_principal or coalesce(p_is_primary,false) or not v_ya;
  if v_principal then
    update app.player_guardians set is_primary=false
     where organization_id=p_organization_id and player_id=p_player_id and is_primary and guardian_id<>v_id;
  end if;
  insert into app.player_guardians(player_id,guardian_id,relationship,is_primary,can_pickup,receives_billing,organization_id,created_at)
  values(p_player_id,v_id,v_rel,v_principal,coalesce(p_can_pickup,true),coalesce(p_receives_billing,false),p_organization_id,now())
  on conflict(player_id,guardian_id) do update set relationship=excluded.relationship,is_primary=excluded.is_primary,
    can_pickup=excluded.can_pickup,receives_billing=excluded.receives_billing;

  insert into app.domain_events(organization_id,event_type,aggregate_type,aggregate_id,payload,actor_user_id)
  values(p_organization_id,case when p_guardian_id is null then 'PlayerGuardianAdded' else 'PlayerGuardianUpdated' end,'player',p_player_id,
    jsonb_build_object('guardianId',v_id,'relationship',v_rel,'isPrimary',v_principal,'linkedExisting',v_ligado),(select auth.uid()));
  return private.query_player_profile(p_organization_id,p_player_id)
    || jsonb_build_object('savedGuardianId',v_id,'linkedExisting',v_ligado);
end $function$;

create or replace function private.command_remove_player_guardian(p_organization_id uuid, p_player_id uuid, p_guardian_id uuid)
returns jsonb language plpgsql security definer set search_path to 'pg_catalog', 'app', 'private' as $function$
declare v_principal boolean;
begin
  if not private.has_module_access(p_organization_id,'jugadores_familia',true) then raise exception 'Not authorized'; end if;
  perform 1 from app.players where id=p_player_id and organization_id=p_organization_id and archived_at is null for update;
  if not found then raise exception 'Player not found'; end if;
  select is_primary into v_principal from app.player_guardians
   where organization_id=p_organization_id and player_id=p_player_id and guardian_id=p_guardian_id;
  if not found then raise exception 'Guardian not found'; end if;
  if v_principal then
    if exists(select 1 from app.player_guardians where organization_id=p_organization_id and player_id=p_player_id and guardian_id<>p_guardian_id)
      then raise exception 'Choose another primary first'; end if;
    raise exception 'Last guardian cannot be removed';
  end if;
  delete from app.player_guardians where organization_id=p_organization_id and player_id=p_player_id and guardian_id=p_guardian_id;
  insert into app.domain_events(organization_id,event_type,aggregate_type,aggregate_id,payload,actor_user_id)
  values(p_organization_id,'PlayerGuardianRemoved','player',p_player_id,jsonb_build_object('guardianId',p_guardian_id),(select auth.uid()));
  return private.query_player_profile(p_organization_id,p_player_id);
end $function$;

create or replace function public.v2_save_player_guardian(
  organization_id uuid, player_id uuid, guardian_id uuid, name text, phone text, email text,
  relationship text, is_primary boolean, can_pickup boolean, receives_billing boolean)
returns jsonb language sql security definer set search_path to 'pg_catalog', 'private' as $function$
  select private.command_save_player_guardian(organization_id,player_id,guardian_id,name,phone,email,relationship,is_primary,can_pickup,receives_billing) $function$;
create or replace function public.v2_remove_player_guardian(organization_id uuid, player_id uuid, guardian_id uuid)
returns jsonb language sql security definer set search_path to 'pg_catalog', 'private' as $function$
  select private.command_remove_player_guardian(organization_id,player_id,guardian_id) $function$;

revoke all on function private.command_save_player_guardian(uuid,uuid,uuid,text,text,text,text,boolean,boolean,boolean) from public, anon, authenticated;
revoke all on function private.command_remove_player_guardian(uuid,uuid,uuid) from public, anon, authenticated;
revoke all on function public.v2_save_player_guardian(uuid,uuid,uuid,text,text,text,text,boolean,boolean,boolean) from public, anon;
revoke all on function public.v2_remove_player_guardian(uuid,uuid,uuid) from public, anon;
grant execute on function public.v2_save_player_guardian(uuid,uuid,uuid,text,text,text,text,boolean,boolean,boolean) to authenticated, service_role;
grant execute on function public.v2_remove_player_guardian(uuid,uuid,uuid) to authenticated, service_role;
;
