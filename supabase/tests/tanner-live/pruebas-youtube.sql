-- Pruebas de Tanner LIVE por YouTube (h111) y el modo un botón (h120). Mismo arnés que pruebas.sql.
-- ESCRIBEN DATOS: sólo en la réplica local o en una rama de Supabase, NUNCA en
-- producción (al revés que el resto de supabase/tests/, que es de sólo lectura).
-- Todo corre en una transacción que se revierte.
--
--   psql "$DB" -v ON_ERROR_STOP=1 -f supabase/tests/tanner-live/replica_local.sql   (sólo local)
--   for f in supabase/migrations/*_h101?_*.sql; do psql "$DB" -v ON_ERROR_STOP=1 -1 -f "$f"; done
--   psql "$DB" -v ON_ERROR_STOP=1 -f supabase/tests/tanner-live/pruebas-youtube.sql  (h111)
--   psql "$DB" -v ON_ERROR_STOP=1 -f supabase/tests/tanner-live/reverso.sql          (deshace todo)
--
-- Una prueba que falla levanta 'PRUEBA FALLÓ: …'. Al final imprime cuántas pasaron.
\set ON_ERROR_STOP 1
begin;

create schema pr;
create table pr.ok(n int); insert into pr.ok values (0);
create function pr.como(p_uid uuid) returns void language plpgsql as $$
begin
  if p_uid is null then
    perform set_config('request.jwt.claims', '', true); perform set_config('request.jwt.claim.sub', '', true);
    perform set_config('role', 'none', true);
  else
    perform set_config('request.jwt.claims', jsonb_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
    perform set_config('request.jwt.claim.sub', p_uid::text, true);
    perform set_config('role', 'authenticated', true);
  end if;
end $$;
create function pr.rol(p_rol text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '', true); perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('role', p_rol, true);
end $$;
create function pr.es(p_cond boolean, p_que text) returns void language plpgsql as $$
begin
  if not coalesce(p_cond, false) then raise exception 'PRUEBA FALLÓ: %', p_que; end if;
  update pr.ok set n = n + 1;
end $$;
create function pr.cam(p uuid) returns app.live_cameras language sql security definer as $$ select * from app.live_cameras where id = p $$;
create function pr.diag(p uuid) returns app.live_diagnostics language sql security definer as $$ select * from app.live_diagnostics where id = p $$;
create function pr.token_en_claro(p text) returns boolean language sql security definer as $$ select exists (select 1 from app.live_tickets where token_hash = convert_to(p, 'UTF8')) $$;
grant usage on schema pr to anon, authenticated, service_role;
grant execute on all functions in schema pr to anon, authenticated, service_role;
grant select, update on pr.ok to anon, authenticated, service_role;

-- Datos: club A (Tannery) y club B (otro club del SaaS).
insert into public.organizations(id, slug, name) values
  ('a0000000-0000-0000-0000-00000000000a', 'tannery-city-fc-prueba', 'Club A'),
  ('b0000000-0000-0000-0000-00000000000b', 'club-b-prueba', 'Club B');
insert into public.organization_module_overrides(organization_id, module_code, enabled) values
  ('a0000000-0000-0000-0000-00000000000a', 'live', true), ('b0000000-0000-0000-0000-00000000000b', 'live', true)
on conflict (organization_id, module_code) do update set enabled = true;
insert into public.role_module_permissions(organization_id, role, module_code, can_read, can_write) values
  ('a0000000-0000-0000-0000-00000000000a', 'Presidencia', 'live', true, true),
  ('b0000000-0000-0000-0000-00000000000b', 'Presidencia', 'live', true, true)
on conflict do nothing;
insert into public.organization_memberships(id, organization_id, user_id, role) values
  ('aaaa0000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-00000000000a', '11111111-0000-0000-0000-000000000001', 'Presidencia'),
  ('aaaa0000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-00000000000a', '11111111-0000-0000-0000-000000000002', 'Formadores'),
  ('bbbb0000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-00000000000b', '22222222-0000-0000-0000-000000000001', 'Presidencia');
insert into private.membership_module_overrides(organization_id, membership_id, module_code, can_read, can_write)
values ('a0000000-0000-0000-0000-00000000000a', 'aaaa0000-0000-0000-0000-000000000002', 'live', true, false);

create function pr.auditado(p_tipo text, p_id uuid) returns boolean language sql security definer as
  $f$ select exists (select 1 from app.audit_events where event_type = p_tipo and aggregate_id = p_id::text) $f$;
grant execute on function pr.auditado(text, uuid) to authenticated;

do $$
declare
  A uuid := 'a0000000-0000-0000-0000-00000000000a'; B uuid := 'b0000000-0000-0000-0000-00000000000b';
  r jsonb; v_id uuid; v_enl text; v_enl2 text; v_err text;
  v_can jsonb := '[{"nombre":"Cámara 1","video":"https://www.youtube.com/live/AAAAAAAAAA1?si=x"},
                   {"nombre":"","video":"https://youtu.be/BBBBBBBBBB2"},
                   {"nombre":"Cámara 3","video":"CCCCCCCCCC3"},
                   {"nombre":"Cámara 4","video":"https://www.youtube.com/watch?v=DDDDDDDDDD4&t=1"}]';
begin
  -- Lector del id.
  perform pr.es(private.live_youtube_video('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=3') = 'dQw4w9WgXcQ', 'id desde watch?v=');
  perform pr.es(private.live_youtube_video('https://youtu.be/dQw4w9WgXcQ?si=abc') = 'dQw4w9WgXcQ', 'id desde youtu.be');
  perform pr.es(private.live_youtube_video('https://www.youtube.com/live/dQw4w9WgXcQ?feature=share') = 'dQw4w9WgXcQ', 'id desde /live/');
  perform pr.es(private.live_youtube_video('dQw4w9WgXcQ') = 'dQw4w9WgXcQ', 'el id solo');
  perform pr.es(private.live_youtube_video('https://studio.youtube.com/video/dQw4w9WgXcQ/livestreaming') = 'dQw4w9WgXcQ', 'id desde YouTube Studio');
  perform pr.es(private.live_youtube_video('https://evil.com/watch?v=dQw4w9WgXcQ') is null, 'un sitio que no es YouTube no pasa');
  perform pr.es(private.live_youtube_video('https://www.youtube.com/watch?v=corto') is null, 'un id incompleto no pasa');
  perform pr.es(private.live_youtube_video('javascript:alert(1)') is null, 'basura no pasa');

  -- Quién puede transmitir.
  perform pr.como('11111111-0000-0000-0000-000000000002');
  begin perform public.v2_live_youtube_transmitir(A, v_can, null, 60); v_err := null; exception when others then v_err := sqlerrm; end;
  perform pr.es(v_err ~ 'Not authorized', 'un formador con sólo lectura no transmite');
  perform pr.como('22222222-0000-0000-0000-000000000001');
  begin perform public.v2_live_youtube_transmitir(A, v_can, null, 60); v_err := null; exception when others then v_err := sqlerrm; end;
  perform pr.es(v_err ~ 'Not authorized', 'otro club no transmite en el nuestro');

  -- Presidencia transmite las 4 cámaras.
  perform pr.como('11111111-0000-0000-0000-000000000001');
  r := public.v2_live_youtube_transmitir(A, v_can, 'Final Copa TCP', 120);
  perform pr.es((r->>'ok')::boolean and r->>'enlace' ~ '^[0-9a-f]{32}$', 'transmitir por YouTube da un enlace');
  perform pr.es(jsonb_array_length(r->'canales') = 4, 'guarda las 4 cámaras');
  perform pr.es(r->'canales'->0->>'video' = 'AAAAAAAAAA1' and r->'canales'->3->>'video' = 'DDDDDDDDDD4', 'guarda sólo el id de cada directo');
  perform pr.es(r->'canales'->1->>'nombre' = 'Cámara 2', 'sin nombre, se llama Cámara N');
  perform pr.es((r->>'termina')::timestamptz between now() + interval '119 minutes' and now() + interval '121 minutes', 'dura lo que se pidió');
  v_id := (r->>'id')::uuid; v_enl := r->>'enlace';
  r := public.v2_live_youtube_transmitir(A, '[{"video":"https://www.youtube.com/watch?v=OK000000001"},{"video":"https://vimeo.com/123"}]', null, 60);
  perform pr.es(r->>'motivo' = 'youtube_invalido' and (r->>'canal')::int = 2, 'un enlace que no es de YouTube se rechaza y dice cuál');
  perform pr.es(public.v2_live_youtube_transmitir(A, '[]', null, 60)->>'motivo' = 'youtube_sin_canales', 'sin cámaras no transmite');
  begin perform public.v2_live_youtube_transmitir(A, v_can, null, 400); v_err := null; exception when others then v_err := sqlerrm; end;
  perform pr.es(v_err ~ 'Duration', 'más de 6 horas no');
  perform pr.es(jsonb_array_length(public.v2_live_youtube_activas(A)) = 1, 'aparece en las activas del staff');

  -- Quien abre el enlace, sin cuenta.
  perform pr.rol('anon');
  r := public.v2_live_youtube_publico(v_enl);
  perform pr.es((r->>'ok')::boolean and r->>'titulo' = 'Final Copa TCP' and jsonb_array_length(r->'canales') = 4, 'el enlace abre sin cuenta con las 4 cámaras');
  perform pr.es(r::text !~ 'organization|created_by|link_token', 'el enlace no enseña datos internos');
  perform pr.es(public.v2_live_youtube_publico(repeat('f', 32))->>'motivo' = 'no_existe', 'un enlace inventado no abre');
  perform pr.es(public.v2_live_youtube_publico('x')->>'motivo' = 'no_existe', 'basura en el enlace no revienta');
  begin perform public.v2_live_youtube_activas(A); v_err := null; exception when others then v_err := sqlerrm; end;
  perform pr.es(v_err ~ 'permission denied', 'anon no ve las activas');
  begin perform public.v2_live_youtube_transmitir(A, v_can, null, 60); v_err := null; exception when others then v_err := sqlerrm; end;
  perform pr.es(v_err ~ 'permission denied', 'anon no transmite');
  begin perform count(*) from app.live_youtube; v_err := null; exception when others then v_err := sqlerrm; end;
  perform pr.es(v_err is not null, 'anon no lee la tabla');

  -- Pausar todo la oculta; reanudar la regresa.
  perform pr.como('11111111-0000-0000-0000-000000000001');
  perform public.v2_live_pausa(A, true, 'Prueba');
  perform pr.es(public.v2_live_youtube_publico(v_enl)->>'motivo' = 'pausado', 'en pausa el enlace no enseña video');
  perform pr.es(jsonb_array_length(public.v2_live_youtube_publico(v_enl)->'canales') = 0, 'en pausa no salen los ids de YouTube');
  perform pr.es(public.v2_live_youtube_transmitir(A, v_can, null, 60)->>'motivo' = 'pausado', 'en pausa no se empieza otra');
  perform public.v2_live_pausa(A, false, 'Reanudado');
  perform pr.es((public.v2_live_youtube_publico(v_enl)->>'ok')::boolean, 'al reanudar vuelve');

  -- Cambiar el enlace y detener.
  r := public.v2_live_youtube_nuevo_enlace(A, v_id); v_enl2 := r->>'enlace';
  perform pr.es(v_enl2 <> v_enl and public.v2_live_youtube_publico(v_enl)->>'motivo' = 'no_existe', 'el enlace viejo ya no abre');
  perform pr.es((public.v2_live_youtube_publico(v_enl2)->>'ok')::boolean, 'el enlace nuevo sí');
  perform pr.como('22222222-0000-0000-0000-000000000001');
  begin perform public.v2_live_youtube_detener(A, v_id); v_err := null; exception when others then v_err := sqlerrm; end;
  perform pr.es(v_err ~ 'Not authorized', 'otro club no la detiene');
  perform pr.como('11111111-0000-0000-0000-000000000001');
  perform public.v2_live_youtube_detener(A, v_id);
  r := public.v2_live_youtube_publico(v_enl2);
  perform pr.es(r->>'motivo' = 'terminada' and jsonb_array_length(r->'canales') = 0, 'tras Detener: terminó y ya no salen los ids');
  perform pr.es(jsonb_array_length(public.v2_live_youtube_activas(A)) = 0, 'ya no aparece en las activas');
  begin perform public.v2_live_youtube_detener(A, v_id); v_err := null; exception when others then v_err := sqlerrm; end;
  perform pr.es(v_err ~ 'not found', 'detener dos veces avisa');
  perform pr.es(pr.auditado('live.youtube_iniciada', v_id) and pr.auditado('live.youtube_detenida', v_id), 'queda en la bitácora');

  -- Módulo apagado: el enlace no abre.
  r := public.v2_live_youtube_transmitir(A, v_can, null, 60); v_enl := r->>'enlace';
  perform pr.como(null);
  update public.organization_module_overrides set enabled = false where organization_id = A and module_code = 'live';
  perform pr.es(public.v2_live_youtube_publico(v_enl)->>'motivo' = 'modulo_apagado', 'con Tanner LIVE apagado, el enlace no abre');
end $$;


-- ===================================================== h120 · un botón ====
create function pr.agente(p uuid) returns app.live_agentes language sql security definer as $f$ select * from app.live_agentes where id = p $f$;
grant execute on function pr.agente(uuid) to authenticated, anon;
update public.organization_module_overrides set enabled = true where module_code = 'live';
-- Lo que dejó abierto el bloque anterior (h111) no cuenta aquí.
update app.live_youtube set stopped_at = now() where stopped_at is null;

do $$
declare
  A uuid := 'a0000000-0000-0000-0000-00000000000a'; B uuid := 'b0000000-0000-0000-0000-00000000000b';
  r jsonb; v_cod text; v_cod_b text; v_ag uuid; v_id uuid; v_enl text; v_err text;
  v_cams jsonb := '[{"n":1,"nombre":"Cancha 1"},{"n":2,"nombre":"Cancha 2"},{"n":3,"nombre":"Cancha 3"},{"n":4,"nombre":"Cancha 4"},{"n":9,"nombre":"x"},{"nombre":"sin n"}]';
begin
  -- Conectar la laptop.
  perform pr.como('11111111-0000-0000-0000-000000000002');
  begin perform public.v2_live_agente_crear(A, 'Laptop'); v_err := null; exception when others then v_err := sqlerrm; end;
  perform pr.es(v_err ~ 'Not authorized', 'un formador no conecta laptops');
  perform pr.como('22222222-0000-0000-0000-000000000001');
  begin perform public.v2_live_agente_crear(A, 'Laptop'); v_err := null; exception when others then v_err := sqlerrm; end;
  perform pr.es(v_err ~ 'Not authorized', 'otro club no conecta laptops en el nuestro');
  v_cod_b := public.v2_live_agente_crear(B, 'Laptop B')->>'codigo';
  perform pr.como('11111111-0000-0000-0000-000000000001');
  r := public.v2_live_agente_crear(A, 'Laptop del parque');
  v_cod := r->>'codigo'; v_ag := (r->>'id')::uuid;
  perform pr.es((r->>'ok')::boolean and v_cod ~ '^[0-9a-f]{64}$', 'conectar una laptop da un código de 64');
  perform pr.es((pr.agente(v_ag)).token_hash <> convert_to(v_cod, 'UTF8') and (pr.agente(v_ag)).token_hash = extensions.digest(v_cod, 'sha256'), 'sólo se guarda la huella del código');
  perform pr.es(public.v2_live_youtube_automatico(A, '[1,2]', null, 60)->>'motivo' = 'sin_laptop', 'sin latido reciente: no hay laptop');
  perform pr.es(not (public.v2_live_agentes(A)->0->>'en_linea')::boolean, 'la laptop aparece desconectada antes de su primer latido');

  -- La laptop late (anon, con su código).
  perform pr.rol('anon');
  perform pr.es(public.v2_live_agente_latido(repeat('a', 64), '[]', '1')->>'motivo' = 'codigo_invalido', 'un código inventado no entra');
  perform pr.es(public.v2_live_agente_latido('basura', '[]', '1')->>'motivo' = 'codigo_invalido', 'basura no revienta');
  r := public.v2_live_agente_latido(v_cod, v_cams, '1.0');
  perform pr.es((r->>'ok')::boolean and jsonb_array_length(r->'transmitir') = 0, 'latido: sin trabajo por ahora');
  perform pr.es(r::text !~ 'organization|guardian|player', 'el latido no enseña datos del club');
  begin perform public.v2_live_agentes(A); v_err := null; exception when others then v_err := sqlerrm; end;
  perform pr.es(v_err ~ 'permission denied', 'anon no lista laptops');
  begin perform public.v2_live_youtube_automatico(A, '[1]', null, 60); v_err := null; exception when others then v_err := sqlerrm; end;
  perform pr.es(v_err ~ 'permission denied', 'anon no transmite en automático');
  begin perform count(*) from app.live_agentes; v_err := null; exception when others then v_err := sqlerrm; end;
  perform pr.es(v_err is not null, 'anon no lee la tabla de laptops');

  -- Un botón.
  perform pr.como('11111111-0000-0000-0000-000000000001');
  r := public.v2_live_agentes(A);
  perform pr.es((r->0->>'en_linea')::boolean and jsonb_array_length(r->0->'camaras') = 4, 'la laptop en línea con sus 4 cámaras (las inválidas se ignoran)');
  perform pr.es(public.v2_live_youtube_automatico(A, '[1,5]', null, 60)->>'motivo' = 'camara_no_en_laptop', 'una cámara que la laptop no tiene se rechaza');
  perform pr.es(public.v2_live_youtube_automatico(A, '[]', null, 60)->>'motivo' = 'youtube_sin_canales', 'sin cámaras no transmite');
  r := public.v2_live_youtube_automatico(A, '[1,2,2]', 'Entrenamiento T10', 90);
  perform pr.es((r->>'ok')::boolean and r->>'estado' = 'pidiendo' and r->>'enlace' ~ '^[0-9a-f]{32}$', 'un botón: se crea pidiendo y con enlace');
  v_id := (r->>'id')::uuid; v_enl := r->>'enlace';
  perform pr.es((public.v2_live_youtube_automatico(A, '[3]', null, 60)->>'ya_estaba')::boolean, 'una laptop, una transmisión a la vez');
  r := public.v2_live_youtube_activas(A)->0;
  perform pr.es(r->>'estado' = 'pidiendo' and (r->>'automatico')::boolean and jsonb_array_length(r->'camaras') = 2, 'el staff la ve preparándose con 2 cámaras (sin repetir)');

  perform pr.rol('anon');
  r := public.v2_live_youtube_publico(v_enl);
  perform pr.es(r->>'motivo' = 'preparando' and jsonb_array_length(r->'canales') = 0, 'el enlace dice que se está preparando');
  r := public.v2_live_agente_latido(v_cod, v_cams, '1.0');
  perform pr.es(jsonb_array_length(r->'transmitir') = 1 and r->'transmitir'->0->>'id' = v_id::text and r->'transmitir'->0->'camaras'->1->>'nombre' = 'Cancha 2', 'la laptop recibe qué prender');
  perform pr.es(public.v2_live_agente_latido(v_cod_b, '[]', '1')->'transmitir' = '[]'::jsonb, 'la laptop de otro club no la ve');
  perform pr.es(public.v2_live_agente_reporta(v_cod_b, v_id, 'al_aire', '[{"video":"AAAAAAAAAA1"}]', null)->>'motivo' = 'no_existe', 'la laptop de otro club no la reporta');
  perform pr.es(public.v2_live_agente_reporta(v_cod, v_id, 'al_aire', '[{"video":"https://evil.com/x"}]', null)->>'motivo' = 'youtube_invalido', 'un id que no es de YouTube no pasa');
  begin perform public.v2_live_agente_reporta(v_cod, v_id, 'otro', null, null); v_err := null; exception when others then v_err := sqlerrm; end;
  perform pr.es(v_err ~ 'Invalid state', 'un estado inventado no pasa');
  r := public.v2_live_agente_reporta(v_cod, v_id, 'al_aire', '[{"nombre":"Cancha 1","video":"AAAAAAAAAA1"},{"nombre":"Cancha 2","video":"https://youtu.be/BBBBBBBBBB2"}]', null);
  perform pr.es((r->>'ok')::boolean, 'la laptop reporta al aire');
  r := public.v2_live_youtube_publico(v_enl);
  perform pr.es((r->>'ok')::boolean and r->'canales'->1->>'video' = 'BBBBBBBBBB2', 'el enlace ya enseña las 2 cámaras');

  -- Pausar todo: la laptop se entera y apaga.
  perform pr.como('11111111-0000-0000-0000-000000000001');
  perform public.v2_live_pausa(A, true, 'Prueba');
  perform pr.rol('anon');
  r := public.v2_live_agente_latido(v_cod, v_cams, '1.0');
  perform pr.es((r->>'pausado')::boolean and jsonb_array_length(r->'transmitir') = 0, 'en pausa la laptop no debe transmitir nada');
  perform pr.como('11111111-0000-0000-0000-000000000001');
  perform public.v2_live_pausa(A, false, 'Reanudado');
  perform pr.rol('anon');
  perform pr.es(jsonb_array_length(public.v2_live_agente_latido(v_cod, v_cams, '1.0')->'transmitir') = 1, 'al reanudar vuelve');

  -- Detener.
  perform pr.como('11111111-0000-0000-0000-000000000001');
  perform public.v2_live_youtube_detener(A, v_id);
  perform pr.rol('anon');
  perform pr.es(jsonb_array_length(public.v2_live_agente_latido(v_cod, v_cams, '1.0')->'transmitir') = 0, 'tras Detener, la laptop apaga');
  perform pr.es(public.v2_live_agente_reporta(v_cod, v_id, 'al_aire', '[{"video":"AAAAAAAAAA1"}]', null)->>'motivo' = 'terminada', 'tras Detener no se puede revivir');

  -- Falla de la laptop: se dice con palabras y sin secretos.
  perform pr.como('11111111-0000-0000-0000-000000000001');
  v_id := (public.v2_live_youtube_automatico(A, '[1]', null, 60)->>'id')::uuid;
  v_enl := public.v2_live_youtube_activas(A)->0->>'enlace';
  perform pr.rol('anon');
  perform public.v2_live_agente_reporta(v_cod, v_id, 'error', null, 'YouTube: falta activar directos. token=abc123 password=xyz');
  perform pr.como('11111111-0000-0000-0000-000000000001');
  r := public.v2_live_youtube_activas(A)->0;
  perform pr.es(r->>'estado' = 'error' and r->>'error' ~ 'activar directos' and r->>'error' !~ 'abc123|xyz', 'el error llega al staff sin secretos');
  perform pr.rol('anon');
  perform pr.es(public.v2_live_youtube_publico(v_enl)->>'motivo' = 'fallo_transmision', 'el enlace dice que falló');
  perform pr.es(jsonb_array_length(public.v2_live_agente_latido(v_cod, v_cams, '1.0')->'transmitir') = 0, 'con error, la laptop no reintenta sola');

  -- Desconectar la laptop.
  perform pr.como('11111111-0000-0000-0000-000000000001');
  v_id := (public.v2_live_youtube_automatico(A, '[1]', null, 60)->>'id')::uuid;
  perform pr.es(v_id is not null, 'tras un error se puede volver a transmitir');
  perform public.v2_live_agente_revocar(A, v_ag);
  perform pr.es(jsonb_array_length(public.v2_live_youtube_activas(A)) = 0, 'desconectar la laptop detiene lo suyo');
  perform pr.es(jsonb_array_length(public.v2_live_agentes(A)) = 0, 'ya no aparece');
  perform pr.rol('anon');
  perform pr.es(public.v2_live_agente_latido(v_cod, v_cams, '1.0')->>'motivo' = 'codigo_invalido', 'su código ya no sirve');
  perform pr.como(null);
  perform pr.es(pr.auditado('live.laptop_conectada', v_ag) and pr.auditado('live.laptop_desconectada', v_ag), 'conectar y desconectar queda en la bitácora');
end $$;

select 'Tanner LIVE por YouTube · ' || n || ' pruebas pasaron' as resultado from pr.ok;
rollback;
