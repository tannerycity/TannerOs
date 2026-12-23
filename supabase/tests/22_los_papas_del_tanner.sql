-- Prueba 22 · LOS PAPÁS DEL TANNER · SE DESHACE SOLA
--
-- h153: agregar, editar y quitar contactos. Todo pasa dentro de un bloque que
-- termina en error a propósito, así que no queda nada en la base.
do $$
declare
  v_org uuid := '3776f3a6-8c3d-4f46-bd03-5f1e59deb6f8'; v_pres uuid; v_profe uuid; v_mal text[] := '{}'; v_ok int := 0;
  v_p uuid; v_h uuid; v_orig uuid; v_a uuid; v_b uuid; v_antes text; v_n int; j jsonb; v_caso text; v_esperado text; v_id uuid; v_tel text; v_mail text; v_nom text;
begin
  select m.user_id into v_pres from public.organization_memberships m join public.profiles pf on pf.user_id=m.user_id and pf.active
   where m.organization_id=v_org and m.active and m.role='Presidencia' limit 1;
  select m.user_id into v_profe from public.organization_memberships m where m.organization_id=v_org and m.active and m.role='Formadores' limit 1;
  -- Dos activos con un solo tutor cada quien, y tutores distintos.
  select pg.player_id, pg.guardian_id into v_p, v_orig from app.player_guardians pg join app.players p on p.id=pg.player_id and p.status='active' and p.archived_at is null
   where pg.organization_id=v_org and pg.is_primary and (select count(*) from app.player_guardians x where x.player_id=pg.player_id)=1 order by p.created_at, p.id limit 1;
  select pg.player_id into v_h from app.player_guardians pg join app.players p on p.id=pg.player_id and p.status='active' and p.archived_at is null
   where pg.organization_id=v_org and pg.is_primary and pg.guardian_id<>v_orig and (select count(*) from app.player_guardians x where x.player_id=pg.player_id)=1 order by p.created_at, p.id limit 1;
  begin
    perform set_config('request.jwt.claims', json_build_object('sub',v_pres,'role','authenticated')::text, true);
    -- 1. Agregar: no le quita lo principal al que ya estaba.
    j := public.v2_save_player_guardian(v_org,v_p,null,'  Prueba   Papá QA ','4770000001','QA@Correo.mx','Papá',false,true,false); v_a := (j->>'savedGuardianId')::uuid;
    if jsonb_array_length(j->'guardians')=2 and j->'guardians'->0->>'id'=v_orig::text and exists(select 1 from app.guardians where id=v_a and first_name='Prueba Papá QA' and phone='+524770000001' and email='qa@correo.mx') then v_ok:=v_ok+1; else v_mal:=v_mal||('agregar: '||(j->'guardians')::text); end if;
    -- 2. Hacerlo principal: queda uno solo.
    j := public.v2_save_player_guardian(v_org,v_p,v_a,'Prueba Papá QA','4770000001','','Papá',true,true,true);
    select count(*) into v_n from app.player_guardians where player_id=v_p and is_primary;
    if v_n=1 and j->'guardians'->0->>'id'=v_a::text then v_ok:=v_ok+1; else v_mal:=v_mal||format('principales: %s',v_n); end if;
    -- 3. Quitarle lo principal sin nombrar a otro no deja al Tanner sin contacto.
    perform public.v2_save_player_guardian(v_org,v_p,v_a,'Prueba Papá QA','4770000001','','Papá',false,true,true);
    if (select is_primary from app.player_guardians where player_id=v_p and guardian_id=v_a) then v_ok:=v_ok+1; else v_mal:=v_mal||'se quedó sin principal'::text; end if;
    -- 4. El mismo teléfono en un hermano es la misma persona, y no se renombra.
    j := public.v2_save_player_guardian(v_org,v_h,null,'Otro Nombre','477 000 0001','otro@x.mx','Tutor',false,true,false);
    if (j->>'linkedExisting')::boolean and j->>'savedGuardianId'=v_a::text and (select first_name from app.guardians where id=v_a)='Prueba Papá QA' then v_ok:=v_ok+1; else v_mal:=v_mal||('hermano: '||j::text); end if;
    -- 5. Editar sin cambiar el nombre conserva nombre y apellido por separado.
    update app.guardians set first_name='Ana', last_name='Ruiz' where id=v_a;
    perform public.v2_save_player_guardian(v_org,v_p,v_a,'Ana Ruiz','4770000001','','Mamá',true,true,true);
    if (select last_name from app.guardians where id=v_a)='Ruiz' then v_ok:=v_ok+1; else v_mal:=v_mal||'perdió el apellido'::text; end if;
    -- 6. Lo que no se puede, con su razón.
    v_b := (public.v2_save_player_guardian(v_org,v_p,null,'Abuela QA','4770000002','','Abuela',false,true,false)->>'savedGuardianId')::uuid;
    for v_caso, v_id, v_nom, v_tel, v_mail, v_esperado in values
      ('repetido',null::uuid,'Ana Ruiz','4770000001','','Guardian already linked'), ('teléfono ajeno',v_b,'Abuela QA','4770000001','','Guardian phone in use'),
      ('sin nombre',null,' ','4770000003','','Guardian name required'), ('sin teléfono',null,'Tío QA','','','Guardian phone required'),
      ('9 dígitos',null,'Tío QA','477000000','','Invalid phone number'), ('correo',null,'Tío QA','4770000003','no-es','Invalid guardian email'),
      ('de otro',gen_random_uuid(),'Tío QA','4770000003','','Guardian not found') loop
      begin perform public.v2_save_player_guardian(v_org,v_p,v_id,v_nom,v_tel,v_mail,'Tutor',false,true,false); v_mal:=v_mal||(v_caso||': lo aceptó');
      exception when others then if sqlerrm=v_esperado then v_ok:=v_ok+1; else v_mal:=v_mal||(v_caso||': '||sqlerrm); end if; end;
    end loop;
    -- 7. Quitar: al principal no; a los demás sí, sin borrar a la persona.
    begin perform public.v2_remove_player_guardian(v_org,v_p,v_a); v_mal:=v_mal||'quitó al principal'::text;
    exception when others then if sqlerrm='Choose another primary first' then v_ok:=v_ok+1; else v_mal:=v_mal||sqlerrm; end if; end;
    perform public.v2_remove_player_guardian(v_org,v_p,v_b); perform public.v2_remove_player_guardian(v_org,v_p,v_orig);
    if exists(select 1 from app.guardians where id=v_b) and (select count(*) from app.player_guardians where player_id=v_p)=1 then v_ok:=v_ok+1; else v_mal:=v_mal||'quitar'::text; end if;
    begin perform public.v2_remove_player_guardian(v_org,v_p,v_a); v_mal:=v_mal||'quitó al último'::text;
    exception when others then if sqlerrm='Last guardian cannot be removed' then v_ok:=v_ok+1; else v_mal:=v_mal||sqlerrm; end if; end;
    -- 8. Queda anotado quién lo hizo.
    if (select count(*) from app.domain_events where aggregate_id=v_p and event_type like 'PlayerGuardian%' and actor_user_id=v_pres and occurred_at>=now())>=7 then v_ok:=v_ok+1; else v_mal:=v_mal||'eventos'::text; end if;
    -- 9. Un formador y un extraño no tocan a la familia; anon ni la llama.
    foreach v_id in array array[v_profe, gen_random_uuid()] loop
      perform set_config('request.jwt.claims', json_build_object('sub',v_id,'role','authenticated')::text, true);
      begin perform public.v2_save_player_guardian(v_org,v_p,null,'X QA','4770000009','','Tutor',false,true,false); v_mal:=v_mal||'sin permiso agregó'::text;
      exception when others then if sqlerrm='Not authorized' then v_ok:=v_ok+1; else v_mal:=v_mal||sqlerrm; end if; end;
      begin perform public.v2_remove_player_guardian(v_org,v_p,v_a); v_mal:=v_mal||'sin permiso quitó'::text;
      exception when others then if sqlerrm='Not authorized' then v_ok:=v_ok+1; else v_mal:=v_mal||sqlerrm; end if; end;
    end loop;
    if not has_function_privilege('anon','public.v2_save_player_guardian(uuid,uuid,uuid,text,text,text,text,boolean,boolean,boolean)','execute')
       and not has_function_privilege('anon','public.v2_remove_player_guardian(uuid,uuid,uuid)','execute')
       and not has_function_privilege('authenticated','private.command_save_player_guardian(uuid,uuid,uuid,text,text,text,text,boolean,boolean,boolean)','execute') then v_ok:=v_ok+1; else v_mal:=v_mal||'permisos de la función'::text; end if;
    raise exception 'deshacer' using errcode='TQA22';
  exception when sqlstate 'TQA22' then null; end;
  if exists(select 1 from app.guardians where phone in ('+524770000001','+524770000002')) then v_mal:=v_mal||'quedaron datos de prueba'::text; end if;
  if array_length(v_mal,1)>0 then raise exception 'PRUEBA FALLÓ: % (pasaron %)', array_to_string(v_mal,' | '), v_ok; end if;
  raise notice 'PRUEBA OK · 22 · % comprobaciones: agregar, editar y quitar papás', v_ok;
end $$;
