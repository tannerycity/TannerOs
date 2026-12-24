-- Prueba 26 · PERMISOS + FLUJO · ESCRIBE Y SE REVIERTE
--
-- h167: el equipo de Ideas se da por persona (módulo 'ideas'). Al asignar una
-- idea se le avisa sólo a quien le toca; el día que vence, una vez. La foto y el
-- link los pone quien puede editar la idea, con ruta de esa idea.

do $$
declare
  v_org uuid := '3776f3a6-8c3d-4f46-bd03-5f1e59deb6f8';
  v_pres uuid; v_profe uuid; v_mem uuid; v_r jsonb; v_id uuid; v_b text; v_n int; v_ok int := 0; v_fallas text[] := '{}';
begin
  select m.user_id into v_pres from public.organization_memberships m where m.organization_id = v_org and m.active and m.role = 'Presidencia' order by m.user_id limit 1;
  select m.user_id, m.id into v_profe, v_mem from public.organization_memberships m where m.organization_id = v_org and m.active and m.role = 'Formadores'
    and not private.user_module(v_org, m.user_id, 'ideas') order by m.user_id limit 1;
  if v_pres is null or v_profe is null then raise notice 'PRUEBA OMITIDA · faltan Presidencia y un formador sin Ideas'; return; end if;
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_pres, 'role', 'authenticated')::text, true);
    perform set_config('role', 'authenticated', true);
    v_id := (public.v2_save_idea(v_org, '{"title":"Prueba con link","linkUrl":"https://ejemplo.mx/v"}')->>'id')::uuid;
    -- 1. Guardar desde una pantalla vieja (sin linkUrl) no borra el link; uno raro se rechaza.
    v_r := public.v2_save_idea(v_org, jsonb_build_object('id', v_id, 'title', 'Prueba con link'));
    if v_r->>'linkUrl' = 'https://ejemplo.mx/v' then v_ok := v_ok + 1; else v_fallas := v_fallas || 'se perdió el link'::text; end if;
    begin perform public.v2_save_idea(v_org, '{"title":"x","linkUrl":"javascript:alert(1)"}'); v_fallas := v_fallas || 'aceptó un link raro'::text; exception when others then v_ok := v_ok + 1; end;
    -- 2. La foto sólo con ruta de esta idea.
    v_b := 'organizations/' || v_org || '/ideas/' || v_id || '/foto-1766600000000';
    v_r := public.v2_set_idea_photo(v_org, v_id, v_b || '.webp', v_b || '-thumb.webp');
    if v_r->>'photoPath' = v_b || '.webp' then v_ok := v_ok + 1; else v_fallas := v_fallas || 'no guardó la foto'::text; end if;
    begin perform public.v2_set_idea_photo(v_org, v_id, replace(v_b, v_id::text, v_org::text) || '.webp', v_b || '-thumb.webp'); v_fallas := v_fallas || 'aceptó foto de otra ruta'::text; exception when others then v_ok := v_ok + 1; end;
    if private.puede_foto_de_idea(v_b || '.webp', true) and private.foto_de_idea_en_uso(v_b || '.webp') then v_ok := v_ok + 1; else v_fallas := v_fallas || 'permiso de foto'::text; end if;
    -- 3. Asignar avisa una vez a esa persona; cambiar sólo la fecha no repite.
    perform set_config('request.jwt.claims', json_build_object('sub', v_profe, 'role', 'authenticated')::text, true);
    if not private.puede_foto_de_idea(v_b || '.webp', false) then v_ok := v_ok + 1; else v_fallas := v_fallas || 'vio la foto sin tenerla'::text; end if;
    perform set_config('request.jwt.claims', json_build_object('sub', v_pres, 'role', 'authenticated')::text, true);
    v_r := public.v2_assign_idea(v_org, v_id, v_profe, (now() at time zone 'America/Mexico_City')::date);
    perform public.v2_assign_idea(v_org, v_id, v_profe, (now() at time zone 'America/Mexico_City')::date);
    perform set_config('role', 'postgres', true);
    select count(*) into v_n from app.announcements where source = 'idea_asignada' and source_id = v_id and audience_type = 'user' and audience_value = v_profe::text;
    if v_n = 1 and v_r->>'status' = 'doing' then v_ok := v_ok + 1; else v_fallas := v_fallas || ('avisos al asignar: ' || v_n); end if;
    -- 4. El recordatorio del día sale a lo mucho una vez.
    perform private.avisa_ideas_que_vencen(); perform private.avisa_ideas_que_vencen();
    select count(*) into v_n from app.announcements where source = 'idea_vence' and source_id = v_id;
    if v_n = (case when extract(hour from now() at time zone 'America/Mexico_City') between 9 and 20 then 1 else 0 end) then v_ok := v_ok + 1; else v_fallas := v_fallas || ('recordatorios: ' || v_n); end if;
    -- 5. Quien la tiene la ve, ve su foto y la termina; no propone ni ve las demás.
    perform set_config('request.jwt.claims', json_build_object('sub', v_profe, 'role', 'authenticated')::text, true);
    perform set_config('role', 'authenticated', true);
    v_r := public.v2_ideas(v_org);
    if not (v_r->>'seesAll')::boolean and not (v_r->>'canWrite')::boolean and private.puede_foto_de_idea(v_b || '.webp', false)
      and public.v2_move_idea(v_org, v_id, 'done', 0)->>'status' = 'done' then v_ok := v_ok + 1; else v_fallas := v_fallas || 'quien la tiene no pudo'::text; end if;
    -- 6. Con el módulo dado a esa persona, ya es del equipo.
    perform set_config('role', 'postgres', true);
    insert into private.membership_module_overrides(organization_id, membership_id, module_code, can_read, can_write) values (v_org, v_mem, 'ideas', true, true)
      on conflict (organization_id, membership_id, module_code) do update set can_read = true, can_write = true;
    perform set_config('role', 'authenticated', true);
    v_r := public.v2_ideas(v_org);
    if (v_r->>'seesAll')::boolean and (v_r->>'canWrite')::boolean and exists (select 1 from jsonb_array_elements(v_r->'people') p where p->>'id' = v_profe::text and (p->>'team')::boolean)
      then v_ok := v_ok + 1; else v_fallas := v_fallas || 'el módulo por persona no abrió Ideas'::text; end if;
    perform set_config('role', 'postgres', true);
    raise exception 'revierte';
  exception when others then
    perform set_config('role', 'postgres', true);
    if sqlerrm <> 'revierte' then v_fallas := v_fallas || sqlerrm; end if;
  end;
  if cardinality(v_fallas) > 0 or v_ok <> 10 then raise exception 'PRUEBA 26 FALLÓ (% de 10): %', v_ok, v_fallas; end if;
  raise notice 'PRUEBA 26 OK · 10 revisiones';
end $$;
