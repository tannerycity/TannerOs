-- Pruebas de Tanner LIVE por YouTube (h111). Mismo arnés que pruebas.sql.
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

select 'Tanner LIVE por YouTube · ' || n || ' pruebas pasaron' as resultado from pr.ok;
rollback;
