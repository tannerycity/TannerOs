-- =========================================================== 4. Lo publico (con la liga, sin sesion)
create function private.voz_edicion_publica(p_club text, p_edicion text) returns app.voz_ediciones language plpgsql stable security definer set search_path to '' as $$
declare v_org uuid := private.public_organization(p_club); e app.voz_ediciones;
begin
  if v_org is null then raise exception 'Club unavailable'; end if;
  select x.* into e from app.voz_ediciones x where x.organization_id = v_org and x.estado not in ('borrador', 'revision', 'archivada')
     and (coalesce(p_edicion, '') = '' or x.slug = p_edicion)
   order by (private.voz_estado(x) = 'publicada') desc, x.created_at desc limit 1;
  return e;
end $$;

create function private.voz_familia_del_token(p_edicion uuid, p_token text) returns app.voz_familias language sql stable security definer set search_path to '' as $$
  select f from app.voz_familias f where f.edicion_id = p_edicion and f.token = p_token
$$;

create function public.v2_public_voz(club_key text, edicion text default null, token text default null)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare e app.voz_ediciones; f app.voz_familias; s text; v_pase text;
begin
  e := private.voz_edicion_publica(club_key, edicion);
  if e.id is null then return jsonb_build_object('found', false); end if;
  s := private.voz_estado(e);
  if token is not null then f := private.voz_familia_del_token(e.id, token); end if;
  v_pase := case when e.acceso = 'abierta' and s <> 'piloto' then 'abierta' when f.id is null then 'falta' when f.participo then 'usado' else 'listo' end;
  return jsonb_build_object('found', true, 'slug', e.slug, 'nombre', e.nombre, 'estado', s, 'pase', v_pase,
    'version', e.version, 'colonias', exists (select 1 from app.voz_colonias),
    'llave', (select n::text from private.voz_llaves where edicion_id = e.id),
    'cuestionario', case when s in ('publicada', 'piloto') and v_pase in ('listo', 'abierta', 'usado') then e.cuestionario end,
    'resumen', case when e.resumen_publico then e.resumen end);
end $$;

create function public.v2_public_voz_colonias(busca text) returns jsonb language sql stable security definer set search_path to '' as $$
  with b as (select btrim(regexp_replace(translate(lower(left(busca, 60)), 'áéíóúüñ', 'aeiouun'), '[^a-z0-9 ]+', ' ', 'g')) t)
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nombre', nombre, 'municipio', municipio, 'cp', cp) order by o, municipio <> 'León', nombre, cp), '[]')
    from (select c.*, case when c.busca like b.t || '%' then 0 when c.busca like '% ' || b.t || '%' then 1 else 2 end o
            from app.voz_colonias c, b where length(b.t) >= 2 and (c.busca like '%' || b.t || '%' or c.cp = b.t)
           order by o, c.municipio <> 'León', c.nombre, c.cp limit 12) z
$$;

create function public.v2_public_voz_inicio(club_key text, edicion text) returns void language plpgsql security definer set search_path to '' as $$
declare e app.voz_ediciones := private.voz_edicion_publica(club_key, edicion); s text := private.voz_estado(e);
begin if s in ('publicada', 'piloto') then perform private.voz_cuenta(e.id, s = 'piloto', 'inicio'); end if; end $$;

-- Paso 1: la familia pide que le firmen su boleta TAPADA. Aqui se sabe quien
-- es, pero no que numero trae.
create function public.v2_public_voz_boleta(club_key text, edicion text, token text, tapado text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare e app.voz_ediciones := private.voz_edicion_publica(club_key, edicion); s text; f app.voz_familias; h text; fid uuid;
begin
  s := private.voz_estado(e);
  if e.id is null or s not in ('publicada', 'piloto') then raise exception 'Esta edición no está recibiendo respuestas.'; end if;
  if (tapado ~ '^[0-9]+$' and length(tapado) <= 470) is not true then raise exception 'Boleta no valida'; end if;
  if e.acceso = 'abierta' and s <> 'piloto' then
    perform private.enforce_public_rate_limit('voz_boleta', 40, interval '1 hour');
  else
    perform pg_advisory_xact_lock(hashtext('voz:' || e.id));
    f := private.voz_familia_del_token(e.id, v2_public_voz_boleta.token);
    if f.id is null then raise exception 'Esta liga no es válida. Pide la tuya al club.'; end if;
    h := encode(sha256(convert_to(tapado, 'UTF8')), 'hex'); fid := f.id;
    if f.participo and f.sobre is distinct from h then raise exception 'Tu familia ya participó en esta edición. Gracias.'; end if;
    -- Se tocan todas las filas, para que ninguna quede como "la ultima que cambio".
    if not f.participo then update app.voz_familias x set participo = x.participo or x.id = fid, sobre = case when x.id = fid then h else x.sobre end where x.edicion_id = e.id; end if;
  end if;
  return jsonb_build_object('firma', private.voz_firma(e.id, tapado::numeric)::text);
end $$;

-- Paso 2: la boleta destapada entra a la urna. Aqui se ven las respuestas,
-- pero no hay forma de saber a quien se le firmo.
create function public.v2_public_voz_enviar(club_key text, edicion text, boleta text, firma text, respuestas jsonb, extra jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare e app.voz_ediciones := private.voz_edicion_publica(club_key, edicion); s text; v_n numeric; h text; l jsonb; r jsonb; est jsonb; col text; q text; o text; seg int; txt text; pend int;
begin
  s := private.voz_estado(e);
  if e.id is null or s not in ('publicada', 'piloto') then raise exception 'Esta edición no está recibiendo respuestas.'; end if;
  if (boleta ~ '^[0-9a-f]{64}$') is not true or (firma ~ '^[0-9]+$' and length(firma) <= 470) is not true or pg_column_size(respuestas) > 20000 then raise exception 'Boleta no valida'; end if;
  select n into v_n from private.voz_llaves where edicion_id = e.id;
  if firma::numeric >= v_n or private.voz_pow(firma::numeric, 65537, v_n) <> private.voz_h(boleta) then raise exception 'Boleta no valida'; end if;
  perform pg_advisory_xact_lock(hashtext('voz:' || e.id));
  h := encode(sha256(convert_to(boleta, 'UTF8')), 'hex');
  -- Si se fue la senal despues de guardar, el telefono reintenta: no se cuenta dos veces.
  if exists (select 1 from app.voz_boletas b where b.edicion_id = e.id and b.huella = h) then return jsonb_build_object('ok', true, 'repetida', true); end if;
  insert into app.voz_boletas values (e.id, h);

  l := private.voz_limpia(e.cuestionario, coalesce(respuestas, '{}'), coalesce((extra->>'profundizo')::boolean, false));
  r := l->'respuestas'; est := l->'estados';
  seg := least(greatest(coalesce((extra->>'segundos')::numeric, 0), 0), 7200)::int;
  perform private.voz_cuenta(e.id, s = 'piloto', 'completa');
  if seg > 0 then perform private.voz_cuenta(e.id, s = 'piloto', 'seg:' || (seg / 30) * 30); end if;
  txt := nullif(btrim(left(coalesce(extra->>'comentario', ''), 1500)), '');

  if s = 'publicada' then
    -- La colonia se cuenta aparte y se quita de la boleta.
    for q in select x->>'codigo' from jsonb_array_elements(e.cuestionario->'preguntas') x where x->>'tipo' = 'colonia' loop
      if est->>q = 'respondida' then
        col := r->>q;
        insert into app.voz_geo values (e.id, col, '', '', 1) on conflict (edicion_id, colonia_id, pregunta, opcion) do update set n = app.voz_geo.n + 1;
        foreach h in array array['CORE-01', 'CORE-03', 'CORE-20', 'CORE-21'] loop
          for o in select jsonb_array_elements_text(case when jsonb_typeof(r->h) = 'array' then r->h else jsonb_build_array(r->h) end) where r ? h loop
            insert into app.voz_geo values (e.id, col, h, o, 1) on conflict (edicion_id, colonia_id, pregunta, opcion) do update set n = app.voz_geo.n + 1;
          end loop;
        end loop;
      end if;
      r := r - q;
    end loop;
    insert into app.voz_respuestas values (e.id, e.version, r, est, false);
    if txt is not null then insert into app.voz_comentarios values (e.id, txt); end if;
    -- Se abren 5 al azar cuando hay 10 cerradas: siempre quedan 5 o mas sin
    -- abrir, y nadie puede ver que cambio con el voto de una familia.
    select count(*) into pend from app.voz_respuestas x where x.edicion_id = e.id and not x.abierta;
    if pend >= 10 then update app.voz_respuestas x set abierta = true where x.ctid in (select y.ctid from app.voz_respuestas y where y.edicion_id = e.id and not y.abierta order by random() limit 5); end if;
    -- Revolver la urna.
    with d as (delete from app.voz_respuestas x where x.edicion_id = e.id returning x.*) insert into app.voz_respuestas select * from d order by random();
    with d as (delete from app.voz_comentarios x where x.edicion_id = e.id returning x.*) insert into app.voz_comentarios select * from d order by random();
  end if;
  with d as (delete from app.voz_boletas x where x.edicion_id = e.id returning x.*) insert into app.voz_boletas select * from d order by random();
  return jsonb_build_object('ok', true);
end $$;

-- El portal: avisa si su familia puede participar y le da su liga.
create function public.v2_portal_voz() returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare g app.guardians := private.portal_guardian(); e app.voz_ediciones; f app.voz_familias; s text;
begin
  if g.id is null then return null; end if;
  select x.* into e from app.voz_ediciones x where x.organization_id = g.organization_id and (private.voz_estado(x) = 'publicada' or x.resumen_publico)
   order by (private.voz_estado(x) = 'publicada') desc, x.created_at desc limit 1;
  if e.id is null then return null; end if;
  s := private.voz_estado(e);
  select x.* into f from app.voz_familias x where x.edicion_id = e.id and g.id = any(x.guardian_ids);
  return jsonb_build_object('nombre', e.nombre, 'slug', e.slug, 'abierta', s = 'publicada' and (f.id is not null or e.acceso = 'abierta'),
    'participo', coalesce(f.participo, false), 'token', case when s = 'publicada' and not coalesce(f.participo, true) then f.token end,
    'resumen', case when e.resumen_publico then e.resumen end);
end $$;

-- =========================================================== 5. Administracion
create function private.voz_mia(p_org uuid, p_edicion uuid, p_escribe boolean) returns app.voz_ediciones language plpgsql stable security definer set search_path to '' as $$
declare e app.voz_ediciones;
begin
  if not private.voz_ve(p_org, p_escribe) then raise exception 'No tienes permiso para La Voz Tanner'; end if;
  select * into e from app.voz_ediciones where id = p_edicion and organization_id = p_org;
  if e.id is null then raise exception 'No existe esa edición'; end if;
  return e;
end $$;

create function private.voz_participacion(p_edicion uuid) returns jsonb language sql stable security definer set search_path to '' as $$
  select jsonb_build_object(
    'elegibles', (select count(*) from app.voz_familias where edicion_id = p_edicion),
    'participaron', (select count(*) from app.voz_familias where edicion_id = p_edicion and participo),
    'iniciadas', coalesce((select n from app.voz_contadores where edicion_id = p_edicion and not piloto and clave = 'inicio'), 0),
    'completas', coalesce((select n from app.voz_contadores where edicion_id = p_edicion and not piloto and clave = 'completa'), 0),
    'duracion', coalesce((select jsonb_object_agg(substr(clave, 5), n) from app.voz_contadores where edicion_id = p_edicion and not piloto and clave like 'seg:%'), '{}'),
    'piloto', jsonb_build_object(
      'iniciadas', coalesce((select n from app.voz_contadores where edicion_id = p_edicion and piloto and clave = 'inicio'), 0),
      'completas', coalesce((select n from app.voz_contadores where edicion_id = p_edicion and piloto and clave = 'completa'), 0),
      'duracion', coalesce((select jsonb_object_agg(substr(clave, 5), n) from app.voz_contadores where edicion_id = p_edicion and piloto and clave like 'seg:%'), '{}')))
$$;

create function public.v2_voz_panel(organization_id uuid) returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare v_org uuid := organization_id;
begin
  if not private.voz_ve(v_org, false) then raise exception 'No tienes permiso para La Voz Tanner'; end if;
  return jsonb_build_object('escribe', private.voz_ve(v_org, true), 'publica', private.is_presidency(v_org),
    'colonias', (select count(*) from app.voz_colonias), 'coloniasUbicadas', (select count(*) from app.voz_colonias where lat is not null),
    'ediciones', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'slug', e.slug, 'nombre', e.nombre, 'desde', e.desde, 'hasta', e.hasta, 'abre', e.abre_at, 'cierra', e.cierra_at,
        'acceso', e.acceso, 'estado', private.voz_estado(e), 'version', e.version, 'resumen', e.resumen, 'resumenPublico', e.resumen_publico, 'participacion', private.voz_participacion(e.id)) order by e.created_at desc), '[]')
      from app.voz_ediciones e where e.organization_id = v_org));
end $$;

create function public.v2_voz_cuestionario(organization_id uuid, edicion uuid) returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare e app.voz_ediciones := private.voz_mia(organization_id, edicion, false);
begin
  return jsonb_build_object('cuestionario', e.cuestionario, 'problema', private.voz_revisa(e.cuestionario),
    'categorias', (select coalesce(jsonb_agg(c.name order by c.sort_order nulls last, c.name), '[]') from app.categories c where c.organization_id = e.organization_id and c.status = 'active'));
end $$;

create function public.v2_voz_guardar(organization_id uuid, datos jsonb) returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_org uuid := organization_id; e app.voz_ediciones; v_id uuid := nullif(datos->>'id', '')::uuid; c jsonb; base text; v_slug text; i int := 1;
begin
  if not private.voz_ve(v_org, true) then raise exception 'No tienes permiso para editar La Voz Tanner'; end if;
  if v_id is null then
    if nullif(datos->>'copiaDe', '') is not null then c := (private.voz_mia(v_org, (datos->>'copiaDe')::uuid, true)).cuestionario;
    else
      select jsonb_build_object('maxExtras', 8, 'bloques', (select b.pregunta->'bloques' from app.voz_banco b where b.organization_id = v_org and b.codigo = 'META-00'),
             'preguntas', jsonb_agg(b.pregunta order by b.orden)) into c from app.voz_banco b where b.organization_id = v_org and b.codigo <> 'META-00';
      if c->'preguntas' is null or jsonb_typeof(c->'preguntas') <> 'array' then raise exception 'Este club todavía no tiene banco de preguntas'; end if;
    end if;
    base := left(btrim(regexp_replace(translate(lower(coalesce(datos->>'nombre', '')), 'áéíóúüñ', 'aeiouun'), '[^a-z0-9]+', '-', 'g'), '-'), 50);
    if base = '' then raise exception 'Ponle nombre a la edición'; end if;
    v_slug := base; while exists (select 1 from app.voz_ediciones x where x.organization_id = v_org and x.slug = v_slug) loop i := i + 1; v_slug := base || '-' || i; end loop;
    insert into app.voz_ediciones(organization_id, slug, nombre, cuestionario, created_by) values (v_org, v_slug, btrim(datos->>'nombre'), c, (select auth.uid())) returning id into v_id;
  end if;
  e := private.voz_mia(v_org, v_id, true);
  -- Abierta al publico sólo se le puede mover la hora de cierre.
  if e.estado not in ('borrador', 'revision') then
    if private.voz_estado(e) in ('cerrada', 'archivada') or datos ?| array['nombre', 'cuestionario', 'acceso', 'abre', 'desde', 'hasta'] then raise exception 'Esta edición ya salió: su cuestionario y sus datos no se cambian. Duplícala para hacer otra.'; end if;
    if datos ? 'cierra' then update app.voz_ediciones set cierra_at = nullif(datos->>'cierra', '')::timestamptz where id = v_id; end if;
  else
    if datos ? 'cuestionario' and private.voz_revisa(datos->'cuestionario') is not null then raise exception '%', private.voz_revisa(datos->'cuestionario'); end if;
    update app.voz_ediciones set
      nombre = coalesce(nullif(btrim(datos->>'nombre'), ''), nombre), acceso = coalesce(datos->>'acceso', acceso),
      cuestionario = coalesce(datos->'cuestionario', cuestionario),
      desde = case when datos ? 'desde' then nullif(datos->>'desde', '')::date else desde end, hasta = case when datos ? 'hasta' then nullif(datos->>'hasta', '')::date else hasta end,
      abre_at = case when datos ? 'abre' then nullif(datos->>'abre', '')::timestamptz else abre_at end, cierra_at = case when datos ? 'cierra' then nullif(datos->>'cierra', '')::timestamptz else cierra_at end
    where id = v_id;
  end if;
  return jsonb_build_object('id', v_id);
end $$;

create function public.v2_voz_estado(organization_id uuid, edicion uuid, estado text) returns jsonb language plpgsql security definer set search_path to '' as $$
declare e app.voz_ediciones := private.voz_mia(organization_id, edicion, true); hoy text; nuevo text := estado; p text; c jsonb; cats jsonb;
begin
  hoy := private.voz_estado(e);
  if not (nuevo = any(case hoy when 'borrador' then array['revision','piloto'] when 'revision' then array['borrador','piloto','programada','publicada']
      when 'piloto' then array['borrador','revision','programada','publicada'] when 'programada' then array['borrador','publicada']
      when 'publicada' then array['pausada','cerrada'] when 'pausada' then array['publicada','cerrada'] when 'cerrada' then array['archivada'] else array[]::text[] end))
    then raise exception 'No se puede pasar de % a %', hoy, nuevo; end if;
  if nuevo in ('piloto', 'programada', 'publicada') and not private.is_presidency(e.organization_id) then raise exception 'Sólo Presidencia autoriza que La Voz Tanner salga'; end if;
  if nuevo = 'programada' and (e.abre_at is null or e.abre_at <= now()) then raise exception 'Ponle una fecha de apertura futura'; end if;
  if nuevo in ('programada', 'publicada') and e.cierra_at <= now() then raise exception 'La fecha de cierre ya pasó'; end if;
  -- Al salir se congela lo que se pregunta y se guarda como version.
  if nuevo in ('piloto', 'programada', 'publicada') and hoy <> 'pausada' and not (hoy = 'programada' and nuevo = 'publicada') then
    p := private.voz_revisa(e.cuestionario); if p is not null then raise exception '%', p; end if;
    select jsonb_agg(jsonb_build_object('v', k.name, 't', k.name) order by k.sort_order nulls last, k.name) into cats from app.categories k where k.organization_id = e.organization_id and k.status = 'active';
    select jsonb_set(e.cuestionario, '{preguntas}', jsonb_agg(case when x->>'tipo' = 'categoria' then x || jsonb_build_object('opciones', coalesce(cats, '[]')) else x end order by o)) into c
      from jsonb_array_elements(e.cuestionario->'preguntas') with ordinality z(x, o);
    perform private.voz_haz_llave(e.id);
    insert into app.voz_versiones values (e.id, e.version + 1, nuevo = 'piloto', c);
    update app.voz_ediciones x set cuestionario = c, version = x.version + 1 where x.id = e.id;
    -- Las del piloto no cuentan: esas familias vuelven a poder participar.
    update app.voz_familias x set participo = false, sobre = null where x.edicion_id = e.id;
    perform private.voz_sincroniza(e.id);
  end if;
  update app.voz_ediciones x set estado = nuevo, cierra_at = case when nuevo = 'cerrada' then least(coalesce(x.cierra_at, now()), now()) else x.cierra_at end where x.id = e.id;
  return jsonb_build_object('estado', nuevo);
end $$;

-- Pendientes, con su liga para mandarsela por WhatsApp. No dice nada de respuestas.
create function public.v2_voz_familias(organization_id uuid, edicion uuid) returns jsonb language plpgsql security definer set search_path to '' as $$
declare e app.voz_ediciones := private.voz_mia(organization_id, edicion, true);
begin
  if private.voz_estado(e) not in ('piloto', 'publicada', 'pausada', 'programada') then return '[]'; end if;
  perform private.voz_sincroniza(e.id);
  return (select coalesce(jsonb_agg(z.j order by z.nombre), '[]') from (
    select btrim(concat_ws(' ', g.first_name, g.last_name)) nombre, jsonb_build_object('id', f.id, 'token', f.token, 'invitada', f.invitada, 'nombre', btrim(concat_ws(' ', g.first_name, g.last_name)), 'telefono', g.phone,
       'hijos', (select string_agg(distinct p.first_name, ', ') from app.player_guardians pg join app.players p on p.id = pg.player_id where pg.guardian_id = any(f.guardian_ids) and p.status = 'active' and p.archived_at is null)) j
      from app.voz_familias f
      join lateral (select x.* from app.guardians x where x.id = any(f.guardian_ids)
        order by (nullif(x.phone, '') is null), (select bool_or(pg.is_primary) from app.player_guardians pg where pg.guardian_id = x.id) desc nulls last, x.id limit 1) g on true
     where f.edicion_id = e.id and not f.participo) z);
end $$;

create function public.v2_voz_invitada(organization_id uuid, edicion uuid, familia uuid) returns void language plpgsql security definer set search_path to '' as $$
declare e app.voz_ediciones := private.voz_mia(organization_id, edicion, true);
begin update app.voz_familias x set invitada = true where x.edicion_id = e.id and x.id = familia; end $$;

-- =========================================================== 6. Resultados: siempre sumados
create function public.v2_voz_resultados(organization_id uuid, edicion uuid, categoria text default null) returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare e app.voz_ediciones := private.voz_mia(organization_id, edicion, false); cerrada boolean; v_total int; v jsonb; minimo constant int := 5;
begin
  cerrada := private.voz_estado(e) in ('cerrada', 'archivada');
  -- Por categoria sólo al cerrar: abierta, un voto nuevo se notaria en un grupo chico.
  if categoria is not null and not cerrada then raise exception 'Los resultados por categoría se abren al cerrar la edición'; end if;
  select count(*) into v_total from app.voz_respuestas r where r.edicion_id = e.id and (r.abierta or cerrada);
  if v_total >= minimo then
    with base as (
      select r.respuestas, coalesce(r.respuestas->>'CORE-01', '') cat, d.key c, d.value est
        from app.voz_respuestas r, jsonb_each_text(r.estados) d where r.edicion_id = e.id and (r.abierta or cerrada)
    ), porcat as (select c, cat, count(*) filter (where est = 'respondida') n from base group by 1, 2),
    -- Si un grupo tiene de 1 a 4 y se podria sacar restando, la pregunta no se separa por categoria.
    segura as (select c from porcat group by c having coalesce(sum(n) filter (where n < minimo), 0) = 0 or (sum(n) filter (where n < minimo) >= minimo and count(*) filter (where n between 1 and minimo - 1) >= 2)),
    f as (select * from base b where categoria is null or (b.cat = categoria and b.c in (select c from segura))),
    tot as (select c, count(*) filter (where est = 'respondida') n, count(*) filter (where est = 'no_aplica') na, count(*) filter (where est = 'sin_respuesta') sin, count(*) filter (where est = 'omitida') om from f group by c),
    dist as (select c, x, count(*) k from f, jsonb_array_elements_text(case when jsonb_typeof(respuestas->c) = 'array' then respuestas->c when respuestas ? c then jsonb_build_array(respuestas->c) else '[]' end) x where est = 'respondida' group by 1, 2)
    select jsonb_object_agg(t.c, case when t.n < minimo then jsonb_build_object('n', null) else
        jsonb_build_object('n', t.n, 'na', t.na, 'sin', t.sin, 'omitidas', t.om, 'dist', coalesce((select jsonb_object_agg(d.x, d.k) from dist d where d.c = t.c), '{}')) end) into v from tot t;
  end if;
  return jsonb_build_object('minimo', minimo, 'cerrada', cerrada, 'total', case when v_total >= minimo then v_total else 0 end, 'estado', private.voz_estado(e),
    'participacion', private.voz_participacion(e.id), 'cuestionario', e.cuestionario, 'preguntas', coalesce(v, '{}'),
    'categorias', case when cerrada then (select coalesce(jsonb_agg(c order by c), '[]') from (select r.respuestas->>'CORE-01' c from app.voz_respuestas r where r.edicion_id = e.id and r.respuestas ? 'CORE-01' group by 1 having count(*) >= minimo) z) else '[]' end,
    -- Los comentarios salen al cerrar, revueltos y sin ninguna otra respuesta al lado.
    'comentarios', case when cerrada and categoria is null and v_total >= minimo then (select coalesce(jsonb_agg(texto order by md5(texto)), '[]') from app.voz_comentarios c where c.edicion_id = e.id) else '[]' end);
end $$;

create function public.v2_voz_mapa(organization_id uuid, edicion uuid) returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare e app.voz_ediciones := private.voz_mia(organization_id, edicion, false); minimo constant int := 5; r jsonb;
begin
  if private.voz_estado(e) not in ('cerrada', 'archivada') then return jsonb_build_object('cerrada', false, 'minimo', minimo, 'zonas', '[]'::jsonb); end if;
  with g as (select x.*, c.nombre, c.municipio, c.cp, c.lat, c.lng, t.n total from app.voz_geo x join app.voz_colonias c on c.id = x.colonia_id
               join app.voz_geo t on t.edicion_id = x.edicion_id and t.colonia_id = x.colonia_id and t.pregunta = '' where x.edicion_id = e.id),
  -- Con 5 o mas familias sale la colonia. Las demas se juntan por zona postal (4 digitos) y luego por municipio.
  z4 as (select left(cp, 4) k, sum(n) n from g where pregunta = '' and total < minimo group by 1),
  z as (select g.*, case when total >= minimo then 'c:' || colonia_id when z4.n >= minimo then 'z:' || left(cp, 4) else 'm:' || municipio end zona,
                    case when total >= minimo then nombre when z4.n >= minimo then 'Zona postal ' || left(cp, 4) || '0' else municipio || ', otras colonias' end titulo
          from g left join z4 on z4.k = left(g.cp, 4)),
  t as (select zona, min(titulo) titulo, min(municipio) municipio, sum(n) n, count(*) colonias, round(avg(lat), 4) lat, round(avg(lng), 4) lng from z where pregunta = '' group by zona),
  p as (select zona, pregunta, jsonb_object_agg(opcion, n) d from (select zona, pregunta, opcion, sum(n) n from z where pregunta <> '' group by 1, 2, 3) y group by 1, 2)
  select jsonb_build_object('cerrada', true, 'minimo', minimo, 'total', coalesce(sum(t.n), 0), 'ocultas', coalesce(sum(t.n) filter (where t.n < minimo), 0) > 0,
    'zonas', coalesce(jsonb_agg(jsonb_build_object('zona', t.zona, 'titulo', t.titulo, 'municipio', t.municipio, 'n', t.n, 'colonias', t.colonias, 'lat', t.lat, 'lng', t.lng,
      -- Con 5 a 9 familias sólo se dice cuantas son: el desglose casi las señalaria.
      'cruces', case when t.n >= minimo * 2 then (select jsonb_object_agg(p.pregunta, p.d) from p where p.zona = t.zona) end) order by t.n desc) filter (where t.n >= minimo), '[]')) into r from t;
  return r;
end $$;

-- =========================================================== 7. Mejora continua
create function public.v2_voz_acciones(organization_id uuid, edicion uuid) returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare e app.voz_ediciones := private.voz_mia(organization_id, edicion, false);
begin
  return (select coalesce(jsonb_agg(to_jsonb(a) - 'organization_id' - 'created_by' order by array_position(array['alta','media','baja'], a.prioridad), a.fecha_objetivo nulls last, a.created_at), '[]') from app.voz_acciones a where a.edicion_id = e.id);
end $$;

create function public.v2_voz_guarda_accion(organization_id uuid, edicion uuid, datos jsonb) returns jsonb language plpgsql security definer set search_path to '' as $$
declare e app.voz_ediciones := private.voz_mia(organization_id, edicion, true); v_id uuid := nullif(datos->>'id', '')::uuid; a app.voz_acciones;
begin
  a := jsonb_populate_record(null::app.voz_acciones, datos - 'id' - 'edicion_id' - 'organization_id' - 'created_at' - 'updated_at' - 'created_by');
  if v_id is null then
    insert into app.voz_acciones(organization_id, edicion_id, hallazgo, dimension, indicador, prioridad, accion, responsable, fecha_objetivo, estado, evidencia, created_by)
    values (e.organization_id, e.id, a.hallazgo, a.dimension, a.indicador, coalesce(a.prioridad, 'media'), a.accion, a.responsable, a.fecha_objetivo, coalesce(a.estado, 'pendiente'), a.evidencia, (select auth.uid())) returning id into v_id;
  else
    update app.voz_acciones x set hallazgo = coalesce(a.hallazgo, x.hallazgo), dimension = coalesce(a.dimension, x.dimension), indicador = coalesce(a.indicador, x.indicador), prioridad = coalesce(a.prioridad, x.prioridad),
      accion = coalesce(a.accion, x.accion), responsable = coalesce(a.responsable, x.responsable), fecha_objetivo = coalesce(a.fecha_objetivo, x.fecha_objetivo), estado = coalesce(a.estado, x.estado), evidencia = coalesce(a.evidencia, x.evidencia), updated_at = now()
     where x.id = v_id and x.edicion_id = e.id;
    if not found then raise exception 'No existe esa acción'; end if;
  end if;
  return jsonb_build_object('id', v_id);
end $$;

-- "Ustedes hablaron. Nosotros escuchamos.": lo escribe el club, lo publica Presidencia.
create function public.v2_voz_resumen(organization_id uuid, edicion uuid, puntos jsonb, publico boolean) returns void language plpgsql security definer set search_path to '' as $$
declare e app.voz_ediciones := private.voz_mia(organization_id, edicion, true);
begin
  if private.voz_estado(e) not in ('cerrada', 'archivada') then raise exception 'El resumen se escribe al cerrar la edición'; end if;
  if publico is distinct from e.resumen_publico and not private.is_presidency(e.organization_id) then raise exception 'Sólo Presidencia publica el resumen'; end if;
  if jsonb_typeof(puntos) <> 'array' or jsonb_array_length(puntos) > 8 or (publico and jsonb_array_length(puntos) = 0) then raise exception 'Escribe de 1 a 8 puntos'; end if;
  update app.voz_ediciones x set resumen = (select coalesce(jsonb_agg(jsonb_build_object('escuchamos', left(p->>'escuchamos', 300), 'haremos', left(p->>'haremos', 300))), '[]') from jsonb_array_elements(puntos) p), resumen_publico = publico where x.id = e.id;
end $$;

-- =========================================================== 8. Quien puede llamar que
do $$ declare f record; begin
  for f in select p.oid::regprocedure::text r, n.nspname s, p.proname k from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where (n.nspname = 'private' and p.proname like 'voz\_%') or (n.nspname = 'public' and p.proname ~ '^v2_(public_voz|portal_voz|voz_)') loop
    execute format('revoke all on function %s from public, anon, authenticated', f.r);
    if f.s = 'public' then execute format('grant execute on function %s to authenticated%s', f.r, case when f.k like 'v2\_public\_%' then ', anon' else '' end); end if;
  end loop;
end $$;
