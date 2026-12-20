-- Pruebas del marcador en vivo de Tanner LIVE (h136). Mismo arnés que pruebas.sql.
-- ESCRIBEN DATOS: sólo en la réplica local o en una rama de Supabase, NUNCA en
-- producción (al revés que el resto de supabase/tests/, que es de sólo lectura).
-- Todo corre en una transacción que se revierte.
--
--   psql "$DB" -v ON_ERROR_STOP=1 -f supabase/tests/tanner-live/replica_local.sql   (sólo local)
--   for f in supabase/migrations/*_h101?_*.sql; do psql "$DB" -v ON_ERROR_STOP=1 -1 -f "$f"; done
--   psql "$DB" -v ON_ERROR_STOP=1 -f supabase/tests/tanner-live/pruebas-marcador.sql  (h136)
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
create function pr.auditado(p_tipo text, p_id uuid) returns boolean language sql security definer as
  $f$ select exists (select 1 from app.audit_events where event_type = p_tipo and aggregate_id = p_id::text) $f$;
grant execute on function pr.auditado(text, uuid) to authenticated;
insert into public.organization_memberships(id, organization_id, user_id, role) values
  ('aaaa0000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-00000000000a', '11111111-0000-0000-0000-000000000001', 'Presidencia'),
  ('aaaa0000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-00000000000a', '11111111-0000-0000-0000-000000000002', 'Formadores'),
  ('bbbb0000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-00000000000b', '22222222-0000-0000-0000-000000000001', 'Presidencia');
insert into private.membership_module_overrides(organization_id, membership_id, module_code, can_read, can_write)
values ('a0000000-0000-0000-0000-00000000000a', 'aaaa0000-0000-0000-0000-000000000002', 'live', true, false);
create function pr.reloj_a(p_control text, p_hace interval) returns void language sql security definer as
  $f$ update app.live_marcadores set reloj_desde = reloj_desde - p_hace where control_token = p_control $f$;
grant execute on function pr.reloj_a(text, interval) to anon, authenticated;

do $$
declare
  A uuid := 'a0000000-0000-0000-0000-00000000000a'; B uuid := 'b0000000-0000-0000-0000-00000000000b';
  r jsonb; v_id uuid; v_ctl text; v_vis text; v_err text; v_yt uuid; v_enl text;
  v_logo text := 'https://pacnegivzgxpanphrnwp.supabase.co/storage/v1/object/sign/tanneros-private/organizations/a/live/marcador/x.png?token=abc.DEF-123_x';
begin
  -- Quién crea.
  perform pr.como('11111111-0000-0000-0000-000000000002');
  begin perform public.v2_live_marcador_crear(A, '{"local":{"nombre":"Tannery","color":"#0b2a33"},"visita":{"nombre":"Rayos","color":"#ff3b30"}}'); v_err := null; exception when others then v_err := sqlerrm; end;
  perform pr.es(v_err ~ 'Not authorized', 'un formador con sólo lectura no crea marcadores');
  perform pr.como('22222222-0000-0000-0000-000000000001');
  begin perform public.v2_live_marcador_crear(A, '{"local":{"nombre":"X","color":"#000000"},"visita":{"nombre":"Y","color":"#ffffff"}}'); v_err := null; exception when others then v_err := sqlerrm; end;
  perform pr.es(v_err ~ 'Not authorized', 'otro club no crea marcadores en el nuestro');

  perform pr.como('11111111-0000-0000-0000-000000000001');
  perform pr.es(public.v2_live_marcador_crear(A, '{"local":{"nombre":"A","color":"rojo"},"visita":{"nombre":"B","color":"#ffffff"}}')->>'motivo' = 'marcador_color', 'un color que no es #rrggbb se rechaza');
  r := public.v2_live_youtube_transmitir(A, '[{"nombre":"Cancha 1","video":"AAAAAAAAAA1"}]', 'Final', 60);
  v_yt := (r->>'id')::uuid; v_enl := r->>'enlace';
  r := public.v2_live_marcador_crear(A, jsonb_build_object('titulo', 'Final Copa TCP', 'youtube_id', v_yt,
         'local', jsonb_build_object('nombre', 'Tannery City', 'color', '#0B2A33'), 'visita', jsonb_build_object('nombre', 'Real Rayos', 'corto', 'ray', 'color', '#ff3b30')));
  perform pr.es((r->>'ok')::boolean and r->>'control' ~ '^[0-9a-f]{32}$' and r->>'vista' ~ '^[0-9a-f]{32}$' and r->>'control' <> r->>'vista', 'crear da enlace de control y de vista distintos');
  v_id := (r->>'id')::uuid; v_ctl := r->>'control'; v_vis := r->>'vista';
  perform pr.es(r->'estado'->'local'->>'corto' = 'TAN' and r->'estado'->'visita'->>'corto' = 'RAY' and r->'estado'->'local'->>'color' = '#0b2a33', 'abreviaturas y colores se normalizan');
  perform pr.es((r->>'termina')::timestamptz between now() + interval '3 hours 59 minutes' and now() + interval '4 hours 1 minute', 'por omisión dura 4 horas');
  begin perform public.v2_live_marcador_crear(A, '{"horas":13,"local":{"nombre":"A","color":"#000000"},"visita":{"nombre":"B","color":"#ffffff"}}'); v_err := null; exception when others then v_err := sqlerrm; end;
  perform pr.es(v_err ~ 'Duration', 'más de 12 horas no');
  perform pr.es(jsonb_array_length(public.v2_live_marcadores(A)) = 1, 'aparece en los marcadores del staff');

  -- El enlace de control, sin cuenta.
  perform pr.rol('anon');
  perform pr.es(public.v2_live_marcador_control(repeat('f', 32), 'ver', '{}')->>'motivo' = 'no_existe', 'un control inventado no entra');
  perform pr.es(public.v2_live_marcador_control(v_vis, 'gol', '{"lado":"local"}')->>'motivo' = 'no_existe', 'el enlace de vista no sirve para controlar');
  r := public.v2_live_marcador_control(v_ctl, 'gol', '{"lado":"local"}');
  r := public.v2_live_marcador_control(v_ctl, 'gol', '{"lado":"local"}');
  r := public.v2_live_marcador_control(v_ctl, 'gol', '{"lado":"visita"}');
  perform pr.es((r->'local'->>'goles')::int = 2 and (r->'visita'->>'goles')::int = 1, 'gol suma al lado correcto');
  perform pr.es(r->>'vista' = v_vis and r::text !~ v_ctl, 'el control recibe la vista (para OBS) pero no se repite el control');
  r := public.v2_live_marcador_control(v_ctl, 'gol', '{"lado":"visita","delta":-1}');
  r := public.v2_live_marcador_control(v_ctl, 'gol', '{"lado":"visita","delta":-1}');
  perform pr.es((r->'visita'->>'goles')::int = 0, 'quitar un gol no baja de cero');
  begin perform public.v2_live_marcador_control(v_ctl, 'gol', '{"lado":"arbitro"}'); v_err := null; exception when others then v_err := sqlerrm; end;
  perform pr.es(v_err ~ 'Invalid side', 'un lado inventado no pasa');
  begin perform public.v2_live_marcador_control(v_ctl, 'borrar_todo', '{}'); v_err := null; exception when others then v_err := sqlerrm; end;
  perform pr.es(v_err ~ 'Invalid action', 'una acción inventada no pasa');

  -- Reloj.
  r := public.v2_live_marcador_control(v_ctl, 'periodo', '{"periodo":"1t"}');
  r := public.v2_live_marcador_control(v_ctl, 'reloj', '{"cmd":"iniciar"}');
  perform pr.es((r->'reloj'->>'corriendo')::boolean and r->'reloj'->>'desde' is not null and r->>'periodo' = '1t', 'iniciar pone a correr el reloj');
  perform pr.reloj_a(v_ctl, interval '125 seconds');
  r := public.v2_live_marcador_control(v_ctl, 'reloj', '{"cmd":"pausar"}');
  perform pr.es(not (r->'reloj'->>'corriendo')::boolean and (r->'reloj'->>'base')::int between 125 and 126, 'pausar guarda los segundos corridos');
  r := public.v2_live_marcador_control(v_ctl, 'reloj', '{"cmd":"sumar","segundos":60}');
  perform pr.es((r->'reloj'->>'base')::int between 185 and 186, 'sumar un minuto');
  r := public.v2_live_marcador_control(v_ctl, 'reloj', '{"cmd":"sumar","segundos":-600}');
  perform pr.es((r->'reloj'->>'base')::int = 0, 'restar no baja de cero');
  r := public.v2_live_marcador_control(v_ctl, 'reloj', '{"cmd":"poner","segundos":2700}');
  perform pr.es((r->'reloj'->>'base')::int = 2700 and not (r->'reloj'->>'corriendo')::boolean, 'poner el reloj en 45:00');
  r := public.v2_live_marcador_control(v_ctl, 'reloj', '{"cmd":"iniciar"}');
  perform pr.reloj_a(v_ctl, interval '30 seconds');
  r := public.v2_live_marcador_control(v_ctl, 'periodo', '{"periodo":"mt"}');
  perform pr.es(r->>'periodo' = 'mt' and not (r->'reloj'->>'corriendo')::boolean and (r->'reloj'->>'base')::int between 2730 and 2731, 'medio tiempo para el reloj solo');
  begin perform public.v2_live_marcador_control(v_ctl, 'periodo', '{"periodo":"3t"}'); v_err := null; exception when others then v_err := sqlerrm; end;
  perform pr.es(v_err ~ 'Invalid period', 'un periodo inventado no pasa');
  begin perform public.v2_live_marcador_control(v_ctl, 'reloj', '{"cmd":"poner","segundos":99999}'); v_err := null; exception when others then v_err := sqlerrm; end;
  perform pr.es(v_err ~ 'Invalid seconds', 'un reloj absurdo no pasa');

  -- Equipos, visibilidad.
  r := public.v2_live_marcador_control(v_ctl, 'equipos', '{"local":{"nombre":"Tannery City FC","corto":"tcfc","color":"#c6ac5c"},"visita":{"nombre":"Real Rayos","color":"#1c1c1e"}}');
  perform pr.es(r->'local'->>'corto' = 'TCFC' and r->'local'->>'color' = '#c6ac5c' and r->'visita'->>'corto' = 'RAY', 'cambiar nombres y colores desde el control');
  r := public.v2_live_marcador_control(v_ctl, 'equipos', '{"visita":{"nombre":"Deportivo Sol"}}');
  perform pr.es(r->'visita'->>'corto' = 'DEP' and r->'visita'->>'color' = '#1c1c1e' and r->'local'->>'corto' = 'TCFC', 'cambiar sólo un nombre: su abreviatura se recalcula, lo demás se queda');
  perform pr.es(public.v2_live_marcador_control(v_ctl, 'equipos', '{"local":{"nombre":"X","color":"javascript:"},"visita":{"nombre":"Y","color":"#000000"}}')->>'motivo' = 'marcador_color', 'un color malicioso no pasa');
  r := public.v2_live_marcador_control(v_ctl, 'visible', '{"visible":false}');
  perform pr.es(not (r->>'visible')::boolean, 'esconder el marcador');
  r := public.v2_live_marcador_control(v_ctl, 'visible', '{"visible":true}');

  -- Patrocinadores: sólo admin, sólo logos firmados del almacén.
  begin perform public.v2_live_marcador_patrocinios(A, v_id, '[]'); v_err := null; exception when others then v_err := sqlerrm; end;
  perform pr.es(v_err ~ 'permission denied', 'el enlace de control (anon) no cambia patrocinadores');

  -- Vista (OBS y /ver/).
  r := public.v2_live_marcador_ver(v_vis);
  perform pr.es((r->>'ok')::boolean and (r->'local'->>'goles')::int = 2 and r->>'ahora' is not null, 'la vista lee el marcador con la hora del servidor');
  perform pr.es(r::text !~ v_ctl and r::text !~ 'organization|created_by|control', 'la vista no enseña el enlace de control ni datos internos');
  perform pr.es(public.v2_live_marcador_ver(v_ctl)->>'motivo' = 'no_existe', 'el enlace de control no sirve como vista');
  perform pr.es(public.v2_live_youtube_publico(v_enl)->>'marcador' = v_vis, 'el enlace de YouTube dice qué marcador va encima');
  begin perform public.v2_live_marcadores(A); v_err := null; exception when others then v_err := sqlerrm; end;
  perform pr.es(v_err ~ 'permission denied', 'anon no lista marcadores');
  begin perform count(*) from app.live_marcadores; v_err := null; exception when others then v_err := sqlerrm; end;
  perform pr.es(v_err is not null, 'anon no lee la tabla');

  perform pr.como('11111111-0000-0000-0000-000000000001');
  perform pr.es(public.v2_live_marcador_patrocinios(A, v_id, jsonb_build_array(jsonb_build_object('nombre', 'Mala', 'logo', 'https://evil.com/x.png')))->>'motivo' = 'logo_invalido', 'un logo de otro sitio no pasa');
  perform pr.es(public.v2_live_marcador_patrocinios(A, v_id, jsonb_build_array(jsonb_build_object('nombre', 'Mala', 'logo', 'javascript:alert(1)')))->>'motivo' = 'logo_invalido', 'basura como logo no pasa');
  r := public.v2_live_marcador_patrocinios(A, v_id, jsonb_build_array(jsonb_build_object('nombre', 'Red Bull', 'logo', v_logo), jsonb_build_object('nombre', 'Tienda TCP'), jsonb_build_object('nombre', '')));
  perform pr.es(jsonb_array_length(r->'patrocinios') = 2 and r->'patrocinios'->0->>'logo' = v_logo and r->'patrocinios'->1->>'logo' is null, 'patrocinadores con logo firmado o sólo nombre');
  perform pr.como('22222222-0000-0000-0000-000000000001');
  begin perform public.v2_live_marcador_patrocinios(A, v_id, '[]'); v_err := null; exception when others then v_err := sqlerrm; end;
  perform pr.es(v_err ~ 'Not authorized', 'otro club no cambia nuestros patrocinadores');
  begin perform public.v2_live_marcador_cerrar(A, v_id); v_err := null; exception when others then v_err := sqlerrm; end;
  perform pr.es(v_err ~ 'Not authorized', 'otro club no cierra nuestro marcador');

  -- Cerrar.
  perform pr.como('11111111-0000-0000-0000-000000000001');
  perform public.v2_live_marcador_cerrar(A, v_id);
  perform pr.rol('anon');
  perform pr.es(public.v2_live_marcador_ver(v_vis)->>'motivo' = 'terminada', 'cerrado: la vista dice que terminó');
  perform pr.es(public.v2_live_marcador_control(v_ctl, 'gol', '{"lado":"local"}')->>'motivo' = 'terminada', 'cerrado: el control ya no sirve');
  perform pr.es(public.v2_live_youtube_publico(v_enl)->>'marcador' is null, 'cerrado: ya no va encima del video');
  perform pr.como(null);
  perform pr.es(pr.auditado('live.marcador_creado', v_id) and pr.auditado('live.marcador_cerrado', v_id), 'crear y cerrar queda en la bitácora');

  -- Almacén: la carpeta live es de Tanner LIVE.
  perform pr.es(private.storage_module_code('organizations/' || A || '/live/marcador/x.png') = 'live'
            and private.storage_module_code('organizations/' || A || '/sponsors/x.png') = 'sponsors'
            and private.storage_module_code('organizations/' || A || '/otra/x.png') is null, 'el almacén reconoce la carpeta live');
end $$;

select 'Tanner LIVE marcador · ' || n || ' pruebas pasaron' as resultado from pr.ok;
rollback;
