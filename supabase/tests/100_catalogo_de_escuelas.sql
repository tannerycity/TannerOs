-- h173 · Catálogo de escuelas. Se corre completo y se revierte.
begin;
do $$
declare v_org uuid; v_p uuid; v_r jsonb;
begin
  select organization_id, id into v_org, v_p from app.players where status = 'active' limit 1;
  update app.players set school = 'EsCuela prueba  Zz' where id = v_p;
  v_r := private.save_school(v_org, array['escuela prueba zz'], 'Colegio Prueba Zz', 'prueba');
  if (select school from app.players where id = v_p) is distinct from 'Colegio Prueba Zz' then raise exception 'no corrigió la ficha'; end if;
  if (v_r->>'players')::int <> 1 then raise exception 'contó mal: %', v_r; end if;
  if not exists (select 1 from app.domain_events where aggregate_id::text = v_r->>'id' and payload->'players'->0->>'antes' = 'EsCuela prueba  Zz') then raise exception 'no guardó lo anterior'; end if;
  perform private.save_school(v_org, array['escuela prueba zz'], 'Otra Prueba Zz', 'prueba');
  if exists (select 1 from app.schools where name = 'Colegio Prueba Zz' and private.norm_texto('escuela prueba zz') = any (keys)) then raise exception 'una forma quedó en dos escuelas'; end if;
  if has_table_privilege('anon', 'app.schools', 'select') or has_function_privilege('anon', 'public.v2_save_school(uuid,text[],text)', 'execute') or has_function_privilege('anon', 'public.v2_schools(uuid)', 'execute') then raise exception 'el público alcanza de más'; end if;
  begin perform public.v2_save_school(v_org, array['x'], 'Sin permiso'); raise exception 'dejó guardar sin sesión';
  exception when others then if sqlerrm <> 'Not authorized' then raise; end if; end;
end $$;
rollback;
