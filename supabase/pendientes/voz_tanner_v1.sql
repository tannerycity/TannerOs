-- LA VOZ TANNER V1 · BORRADOR, NO APLICADA (29/12/2026)
--
-- Presidencia: "vamos a armar otra encuesta... esta es la master. La vamos a
-- estar haciendo 2 veces al ano... que la gente nos conteste con un link".
-- Diseno, privacidad y despliegue: docs/voz-tanner/README.md.
-- Este archivo lo arma scripts/voz/genera-sql.mjs (la semilla sale de
-- scripts/voz/banco.mjs). No se edita a mano.
--
-- Solo agrega: ninguna tabla ni funcion existente se modifica.
--
-- COMO ES ANONIMA
--   1. voz_familias sabe QUE familia ya participo. Nunca que contesto.
--   2. El telefono inventa el numero de su boleta y lo manda TAPADO (firma
--      ciega RSA). La base lo firma sin poder verlo y marca a la familia.
--   3. El telefono destapa la firma y mete la boleta a la urna, sin sesion y
--      sin decir quien es. La base comprueba su propia firma; no puede saber
--      a que familia se la dio.
--   4. Ni familias ni respuestas guardan hora, IP, telefono ni dispositivo, y
--      en cada voto la urna se revuelve (se reescribe en orden al azar).
--   5. La colonia y el comentario se guardan aparte, sin liga con lo demas.
--   6. Los resultados se abren de 5 en 5 y nunca con menos de 5 respuestas.

-- =========================================================== 1. Tablas
create table app.voz_colonias (
  id text primary key,
  nombre text not null, tipo text, municipio text not null, estado text not null, cp text,
  lat numeric(8,5), lng numeric(8,5), fuente text not null,
  busca text not null
);

create table app.voz_banco (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  codigo text not null check (codigo ~ '^[A-Z]{1,4}-[0-9]{2,3}$'),
  orden int not null,
  pregunta jsonb not null,
  primary key (organization_id, codigo)
);

create table app.voz_ediciones (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9-]{1,60}$'),
  nombre text not null check (length(btrim(nombre)) between 1 and 80),
  desde date, hasta date,                       -- el semestre que evalua
  abre_at timestamptz, cierra_at timestamptz,   -- cuando se puede contestar
  acceso text not null default 'personal' check (acceso in ('personal', 'abierta')),
  estado text not null default 'borrador' check (estado in ('borrador','revision','piloto','programada','publicada','pausada','cerrada','archivada')),
  cuestionario jsonb not null check (jsonb_typeof(cuestionario->'preguntas') = 'array'),
  version int not null default 0,
  resumen jsonb not null default '[]'::jsonb,
  resumen_publico boolean not null default false,
  created_by uuid, created_at timestamptz not null default now(),
  unique (organization_id, slug),
  check (cierra_at is null or abre_at is null or cierra_at > abre_at)
);

-- Lo que de verdad se pregunto, tal cual. No se edita ni se borra.
create table app.voz_versiones (
  edicion_id uuid not null references app.voz_ediciones(id) on delete restrict,
  version int not null, piloto boolean not null, cuestionario jsonb not null,
  primary key (edicion_id, version)
);

create table private.voz_llaves (
  edicion_id uuid primary key references app.voz_ediciones(id) on delete cascade,
  n numeric not null, p numeric not null, q numeric not null, dp numeric not null, dq numeric not null, qinv numeric not null
);

create table app.voz_familias (
  id uuid primary key default gen_random_uuid(),
  edicion_id uuid not null references app.voz_ediciones(id) on delete cascade,
  guardian_ids uuid[] not null,
  token text not null unique,
  invitada boolean not null default false,
  participo boolean not null default false,
  sobre text                                    -- huella del numero TAPADO: deja repetir la misma peticion si se fue la senal
);
create index voz_familias_edicion on app.voz_familias (edicion_id);

create table app.voz_boletas (edicion_id uuid not null references app.voz_ediciones(id) on delete cascade, huella text not null, primary key (edicion_id, huella));
create table app.voz_respuestas (
  edicion_id uuid not null references app.voz_ediciones(id) on delete cascade,
  version int not null,
  respuestas jsonb not null, estados jsonb not null,
  abierta boolean not null default false
);
create index voz_respuestas_edicion on app.voz_respuestas (edicion_id);
create table app.voz_comentarios (edicion_id uuid not null references app.voz_ediciones(id) on delete cascade, texto text not null check (length(texto) <= 1500));
create table app.voz_geo (
  edicion_id uuid not null references app.voz_ediciones(id) on delete cascade,
  colonia_id text not null, pregunta text not null, opcion text not null, n int not null default 0,
  primary key (edicion_id, colonia_id, pregunta, opcion)
);
create table app.voz_contadores (
  edicion_id uuid not null references app.voz_ediciones(id) on delete cascade,
  piloto boolean not null, clave text not null, n int not null default 0, primary key (edicion_id, piloto, clave)
);

create table app.voz_acciones (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  edicion_id uuid not null references app.voz_ediciones(id) on delete cascade,
  hallazgo text not null check (length(btrim(hallazgo)) between 1 and 400),
  dimension text, indicador text,
  prioridad text not null default 'media' check (prioridad in ('alta','media','baja')),
  accion text not null check (length(btrim(accion)) between 1 and 600),
  responsable text, fecha_objetivo date,
  estado text not null default 'pendiente' check (estado in ('pendiente','en_curso','cumplida','descartada')),
  evidencia text,
  created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index voz_acciones_edicion on app.voz_acciones (edicion_id);

do $$ declare t text; begin
  foreach t in array array['app.voz_colonias','app.voz_banco','app.voz_ediciones','app.voz_versiones','private.voz_llaves','app.voz_familias','app.voz_boletas','app.voz_respuestas','app.voz_comentarios','app.voz_geo','app.voz_contadores','app.voz_acciones'] loop
    execute format('alter table %s enable row level security', t);
    execute format('revoke all on %s from public, anon, authenticated', t);
  end loop;
end $$;

create function private.voz_no_se_toca() returns trigger language plpgsql set search_path to '' as $$
begin raise exception 'Un cuestionario que ya se uso no se cambia ni se borra'; end $$;
create trigger voz_versiones_fijas before update or delete on app.voz_versiones for each row execute function private.voz_no_se_toca();

-- =========================================================== 2. Firma ciega (RSA-FDH, Chaum)
create function private.voz_pow(b numeric, e numeric, m numeric)
returns numeric language plpgsql immutable set search_path to '' as $$
declare r numeric := 1; x numeric := mod(b, m); k numeric := e; w int;
begin
  while k > 0 loop
    w := mod(k, 1073741824)::int; k := div(k, 1073741824);
    for i in 0..29 loop
      exit when k = 0 and w = 0;
      if (w & 1) = 1 then r := mod(r * x, m); end if;
      w := w >> 1;
      if k > 0 or w > 0 then x := mod(x * x, m); end if;
    end loop;
  end loop;
  return r;
end $$;

create function private.voz_num(b bytea) returns numeric language plpgsql immutable set search_path to '' as $$
declare r numeric := 0;
begin for i in 0..length(b) - 1 loop r := r * 256 + get_byte(b, i); end loop; return r; end $$;

-- Dominio completo: 191 bytes, siempre menor que una n de 1536 bits. Igual en voz/boleta.js.
create function private.voz_h(p_boleta text) returns numeric language plpgsql immutable set search_path to '' as $$
declare b bytea := ''::bytea;
begin
  for i in 0..5 loop b := b || sha256(convert_to('voz-tanner:' || i || ':' || p_boleta, 'UTF8')); end loop;
  return private.voz_num(substring(b from 1 for 191));
end $$;

create function private.voz_primo() returns numeric language plpgsql volatile set search_path to '' as $$
declare c numeric; chicos int[]; prod numeric := 1; resto numeric; d numeric; s int; x numeric; ok boolean;
begin
  select array_agg(g) into chicos from generate_series(3, 1999, 2) g where not exists (select 1 from generate_series(3, 43, 2) f where f < g and g % f = 0);
  loop
    -- 768 bits, con los dos de arriba prendidos (la n queda de 1536) e impar.
    c := private.voz_num(extensions.gen_random_bytes(96));
    c := mod(c, 2::numeric ^ 766) + 3 * 2::numeric ^ 766;
    if mod(c, 2) = 0 then c := c + 1; end if;
    <<cerca>> for i in 0..400 loop
      ok := true;
      foreach s in array chicos loop if mod(c, s) = 0 then ok := false; exit; end if; end loop;
      if ok and mod(c - 1, 65537) <> 0 and private.voz_pow(2, c - 1, c) = 1 then
        d := c - 1; s := 0; while mod(d, 2) = 0 loop d := div(d, 2); s := s + 1; end loop;
        for t in 1..8 loop  -- Miller-Rabin
          x := private.voz_pow(private.voz_num(extensions.gen_random_bytes(90)) + 2, d, c);
          continue when x = 1 or x = c - 1;
          ok := false;
          for j in 1..s - 1 loop x := mod(x * x, c); if x = c - 1 then ok := true; exit; end if; end loop;
          exit when not ok;
        end loop;
        if ok then return c; end if;
      end if;
      c := c + 2;
    end loop;
  end loop;
end $$;

create function private.voz_inverso(a numeric, m numeric) returns numeric language plpgsql immutable set search_path to '' as $$
declare r0 numeric := m; r1 numeric := mod(a, m); t0 numeric := 0; t1 numeric := 1; q numeric; x numeric;
begin
  while r1 > 0 loop q := div(r0, r1); x := r0 - q * r1; r0 := r1; r1 := x; x := t0 - q * t1; t0 := t1; t1 := x; end loop;
  if r0 <> 1 then raise exception 'sin inverso'; end if;
  return mod(t0 + m, m);
end $$;

create function private.voz_haz_llave(p_edicion uuid) returns void language plpgsql volatile set search_path to '' as $$
declare p numeric; q numeric; d numeric;
begin
  if exists (select 1 from private.voz_llaves where edicion_id = p_edicion) then return; end if;
  p := private.voz_primo(); loop q := private.voz_primo(); exit when q <> p; end loop;
  d := private.voz_inverso(65537, (p - 1) * (q - 1));
  insert into private.voz_llaves values (p_edicion, p * q, p, q, mod(d, p - 1), mod(d, q - 1), private.voz_inverso(q, p));
end $$;

create function private.voz_firma(p_edicion uuid, p_tapado numeric) returns numeric language plpgsql stable set search_path to '' as $$
declare k private.voz_llaves; a numeric; b numeric; r numeric;
begin
  select * into strict k from private.voz_llaves where edicion_id = p_edicion;
  if p_tapado <= 1 or p_tapado >= k.n - 1 then raise exception 'Boleta no valida'; end if;
  a := private.voz_pow(p_tapado, k.dp, k.p); b := private.voz_pow(p_tapado, k.dq, k.q);
  r := b + k.q * mod(k.qinv * (mod(a - b, k.p) + k.p), k.p);
  if private.voz_pow(r, 65537, k.n) <> p_tapado then raise exception 'Firma no valida'; end if;
  return r;
end $$;

-- =========================================================== 3. Reglas
create function private.voz_estado(e app.voz_ediciones) returns text language sql stable set search_path to '' as $$
  select case
    when e.estado in ('programada', 'publicada', 'pausada') and e.cierra_at <= now() then 'cerrada'
    when e.estado = 'programada' and e.abre_at <= now() then 'publicada'
    else e.estado end
$$;

create function private.voz_ve(p_org uuid, p_escribe boolean) returns boolean language sql stable security definer set search_path to '' as $$
  select private.can_use_surveys(p_org, p_escribe)
    -- Un formador nunca, ni con el permiso por persona: aqui se evalua a los formadores.
    and not exists (select 1 from public.organization_memberships m where m.organization_id = p_org and m.user_id = (select auth.uid()) and m.active and m.role = 'Formadores')
$$;

create function private.voz_cumple(p_si jsonb, p_resp jsonb) returns boolean language plpgsql immutable set search_path to '' as $$
declare c jsonb; v jsonb; toca boolean; ok boolean; modo text;
begin
  if p_si is null or jsonb_typeof(p_si) <> 'object' then return true; end if;
  modo := case when p_si ? 'alguna' then 'alguna' else 'todas' end;
  for c in select value from jsonb_array_elements(coalesce(p_si->modo, '[]'::jsonb)) loop
    v := p_resp->(c->>'q');
    v := case when v is null then '[]'::jsonb when jsonb_typeof(v) = 'array' then v else jsonb_build_array(v) end;
    toca := exists (select 1 from jsonb_array_elements_text(v) x where coalesce(c->'en', c->'no_en') ? x);
    ok := case when c ? 'en' then toca else not toca end;
    if modo = 'alguna' and ok then return true; end if;
    if modo = 'todas' and not ok then return false; end if;
  end loop;
  return modo = 'todas';
end $$;

-- Deja sólo respuestas que existen y que aplican. Lo mismo que limpia() en voz/motor.js.
create function private.voz_limpia(p_cuest jsonb, p_resp jsonb, p_profundizo boolean) returns jsonb language plpgsql stable set search_path to '' as $$
declare q jsonb; c text; v jsonb; r jsonb := '{}'; e jsonb := '{}'; ops jsonb; solas jsonb;
begin
  for q in select value from jsonb_array_elements(p_cuest->'preguntas') loop
    c := q->>'codigo'; v := p_resp->c;
    if q->>'nivel' = 'banco' then continue; end if;
    if not private.voz_cumple(q->'si', r) then e := e || jsonb_build_object(c, 'omitida'); continue; end if;
    if q->>'tipo' = 'colonia' then
      if jsonb_typeof(v) = 'string' and (exists (select 1 from app.voz_colonias where id = v #>> '{}') or exists (select 1 from jsonb_array_elements(q->'opciones') o where o->>'v' = v #>> '{}')) then
        r := r || jsonb_build_object(c, v);
        e := e || jsonb_build_object(c, case when coalesce(q->'na', '[]') ? (v #>> '{}') then 'no_aplica' else 'respondida' end);
      else e := e || jsonb_build_object(c, 'sin_respuesta'); end if;
      continue;
    end if;
    select coalesce(jsonb_agg(o->>'v'), '[]') into ops from jsonb_array_elements(q->'opciones') o;
    if q->>'tipo' = 'varias' then
      if jsonb_typeof(v) = 'array' then
        select coalesce(jsonb_agg(distinct x), '[]') into v from jsonb_array_elements_text(v) x where ops ? x;
        select coalesce(jsonb_agg(x order by o), '[]') into solas from jsonb_array_elements_text(coalesce(q->'solas', '[]')) with ordinality s(x, o) where v ? x;
        if jsonb_array_length(solas) > 0 and jsonb_array_length(v) > 1 then v := jsonb_build_array(solas->0); end if;
        if jsonb_array_length(v) = 0 then v := null; end if;
      else v := null; end if;
    elsif jsonb_typeof(v) is distinct from 'string' or not ops ? (v #>> '{}') then v := null; end if;
    if v is null then
      e := e || jsonb_build_object(c, case when q->>'nivel' = 'core' or p_profundizo then 'sin_respuesta' else 'no_mostrada' end);
    else
      r := r || jsonb_build_object(c, v);
      e := e || jsonb_build_object(c, case when exists (select 1 from jsonb_array_elements_text(case when jsonb_typeof(v) = 'array' then v else jsonb_build_array(v) end) x where coalesce(q->'na', '[]') ? x) then 'no_aplica' else 'respondida' end);
    end if;
  end loop;
  return jsonb_build_object('respuestas', r, 'estados', e);
end $$;

-- Un cuestionario que se puede usar: codigos unicos, opciones completas y
-- condiciones que sólo miran hacia atras. Regresa el primer problema, o null.
create function private.voz_revisa(p_cuest jsonb) returns text language plpgsql stable set search_path to '' as $$
declare q jsonb; c text; vistos text[] := '{}'; r jsonb; n int;
begin
  for q in select value from jsonb_array_elements(p_cuest->'preguntas') loop
    c := q->>'codigo';
    if c is null or c !~ '^[A-Z]{1,4}-[0-9]{2,3}$' then return 'Hay una pregunta sin código válido'; end if;
    if c = any(vistos) then return 'El código ' || c || ' está repetido'; end if;
    if length(btrim(coalesce(q->>'texto', ''))) not between 3 and 300 then return c || ': revisa el texto'; end if;
    if coalesce(q->>'nivel', '') not in ('core', 'extra', 'insight', 'banco') then return c || ': nivel no válido'; end if;
    if coalesce(q->>'tipo', '') not in ('una', 'varias', 'nps', 'categoria', 'colonia') then return c || ': tipo no válido'; end if;
    if q->>'tipo' in ('una', 'varias') then
      select count(distinct o->>'v') into n from jsonb_array_elements(q->'opciones') o where length(btrim(coalesce(o->>'t', ''))) > 0;
      if n < 2 or n <> jsonb_array_length(q->'opciones') then return c || ': necesita dos o más opciones distintas'; end if;
    end if;
    if q->>'nivel' = 'core' and q ? 'si' then return c || ': una esencial se le pregunta a todos, no lleva condición'; end if;
    for r in select value from jsonb_array_elements(coalesce(q->'si'->'todas', q->'si'->'alguna', '[]')) loop
      if not (r->>'q' = any(vistos)) then return c || ': su condición mira a ' || coalesce(r->>'q', '?') || ', que no está antes'; end if;
      if jsonb_array_length(coalesce(r->'en', r->'no_en', '[]')) = 0 then return c || ': su condición no tiene respuestas elegidas'; end if;
    end loop;
    vistos := vistos || c;
  end loop;
  if not exists (select 1 from jsonb_array_elements(p_cuest->'preguntas') x where x->>'nivel' = 'core') then return 'Falta al menos una pregunta esencial'; end if;
  return null;
end $$;

-- Una familia = tutores activos unidos por compartir hijo o WhatsApp.
create function private.voz_sincroniza(p_edicion uuid) returns void language plpgsql security definer set search_path to '' as $$
declare v_org uuid; g record; ids uuid[];
begin
  select organization_id into v_org from app.voz_ediciones where id = p_edicion;
  perform pg_advisory_xact_lock(hashtext('voz:' || p_edicion));
  for g in
    with recursive t as (
      select distinct pg.guardian_id g, pg.player_id p, nullif(right(regexp_replace(coalesce(gu.phone, ''), '\D', '', 'g'), 10), '') tel
        from app.player_guardians pg join app.players pl on pl.id = pg.player_id join app.guardians gu on gu.id = pg.guardian_id
       where pl.organization_id = v_org and pl.status = 'active' and pl.archived_at is null and coalesce(gu.status, 'active') <> 'inactive'
    ), par as (select distinct a.g a, b.g b from t a join t b on a.p = b.p or (a.tel = b.tel and length(a.tel) = 10)),
    r as (select a, b from par union select r.a, par.b from r join par on par.a = r.b)
    select array_agg(distinct b order by b) ids from r group by a
  loop
    ids := g.ids;
    if not exists (select 1 from app.voz_familias f where f.edicion_id = p_edicion and f.guardian_ids && ids) then
      insert into app.voz_familias(edicion_id, guardian_ids, token) values (p_edicion, ids, translate(encode(extensions.gen_random_bytes(18), 'base64'), '+/=', '-_'));
    end if;
  end loop;
end $$;

create function private.voz_cuenta(p_edicion uuid, p_piloto boolean, p_clave text) returns void language sql security definer set search_path to '' as $$
  insert into app.voz_contadores values (p_edicion, p_piloto, p_clave, 1) on conflict (edicion_id, piloto, clave) do update set n = app.voz_contadores.n + 1
$$;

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

-- =========================================================== 9. Banco institucional (90 preguntas)
insert into app.voz_banco(organization_id, codigo, orden, pregunta)
select o.id, x.codigo, x.orden, x.pregunta::jsonb from public.organizations o, (values
  ('META-00', 0, '{"bloques":[{"k":"A","t":"Nuestra familia"},{"k":"B","t":"Mi Tanner"},{"k":"C","t":"Calidad deportiva"},{"k":"D","t":"Nuestra casa y tu inversión"},{"k":"E","t":"Ubicación y horarios"},{"k":"F","t":"Comunicación, atención y cercanía"},{"k":"G","t":"Protección"},{"k":"H","t":"Tu experiencia general"},{"k":"S","t":"Para ti"},{"k":"X-ADQ","t":"Cómo nos elegiste"},{"k":"X-TAN","t":"La evolución de tu Tanner"},{"k":"X-COM","t":"Competencias"},{"k":"X-INS","t":"Instalaciones"},{"k":"X-PRE","t":"Precios y uniformes"},{"k":"X-UBI","t":"Ubicación y horarios"},{"k":"X-ATE","t":"Comunicación y atención"},{"k":"X-MKT","t":"Imagen y redes"},{"k":"X-CUL","t":"Cultura y comunidad"},{"k":"X-APP","t":"TannerOS"},{"k":"X-BEC","t":"Beneficios y becas"},{"k":"X-CRE","t":"Expectativas y crecimiento"}]}'),
  ('CORE-01', 1, '{"nivel":"core","codigo":"CORE-01","bloque":"A","tipo":"categoria","texto":"¿En qué categoría participa tu Tanner?","opciones":[],"nota":"Si tienes más de un hijo en el club, elige a uno y contesta pensando en él o ella. No te pedimos su nombre."}'),
  ('CORE-02', 2, '{"nivel":"core","codigo":"CORE-02","bloque":"A","tipo":"colonia","texto":"¿En qué colonia vives?","opciones":[{"v":"no_encontrada","t":"No encuentro mi colonia"},{"v":"pnr","t":"Prefiero no responder"}],"na":["no_encontrada","pnr"],"nota":"Sólo la colonia. No pedimos calle ni número."}'),
  ('CORE-03', 3, '{"nivel":"core","codigo":"CORE-03","bloque":"A","texto":"¿Cómo conociste Tannery City?","tipo":"una","opciones":[{"v":"instagram","t":"Instagram"},{"v":"facebook","t":"Facebook"},{"v":"tiktok","t":"TikTok"},{"v":"google","t":"Google"},{"v":"recomendacion","t":"Recomendación de familiares o amigos"},{"v":"escuela","t":"Recomendación escolar"},{"v":"instalaciones","t":"Conocí las instalaciones"},{"v":"evento","t":"Evento deportivo"},{"v":"otro","t":"Otro"}],"nota":"Elige el principal."}'),
  ('CORE-04', 4, '{"nivel":"core","codigo":"CORE-04","bloque":"B","texto":"¿Tu Tanner se emociona cuando sabe que tiene entrenamiento?","tipo":"una","opciones":[{"v":"siempre","t":"Siempre"},{"v":"casi_siempre","t":"Casi siempre"},{"v":"a_veces","t":"A veces"},{"v":"casi_nunca","t":"Casi nunca"},{"v":"nunca","t":"Nunca"}]}'),
  ('CORE-05', 5, '{"nivel":"core","codigo":"CORE-05","bloque":"B","texto":"¿Cómo suele regresar tu Tanner después de entrenar?","tipo":"una","opciones":[{"v":"5","t":"Muy feliz"},{"v":"4","t":"Contento"},{"v":"3","t":"Neutral"},{"v":"2","t":"Desanimado"},{"v":"1","t":"Muy desanimado"},{"v":"no_se","t":"No sé"}],"na":["no_se"]}'),
  ('CORE-06', 6, '{"nivel":"core","codigo":"CORE-06","bloque":"B","texto":"¿Qué cambios has observado en tu Tanner durante esta temporada?","tipo":"una","opciones":[{"v":"5","t":"Ha mejorado mucho"},{"v":"4","t":"Ha mejorado un poco"},{"v":"3","t":"Sigue igual"},{"v":"2","t":"Ha empeorado un poco"},{"v":"1","t":"Ha empeorado mucho"},{"v":"no_se","t":"No tengo información suficiente"}],"na":["no_se"]}'),
  ('CORE-07', 7, '{"nivel":"core","codigo":"CORE-07","bloque":"B","texto":"¿Tu Tanner ha hecho amigos dentro del club?","tipo":"una","opciones":[{"v":"buenas","t":"Ha formado buenas amistades"},{"v":"algunos","t":"Tiene algunos amigos"},{"v":"integrando","t":"Todavía está integrándose"},{"v":"le_cuesta","t":"Le cuesta integrarse"},{"v":"no_se","t":"No sé"}],"na":["no_se"]}'),
  ('CORE-08', 8, '{"nivel":"core","codigo":"CORE-08","bloque":"C","texto":"¿Cómo calificas la calidad de nuestros entrenamientos?","tipo":"una","opciones":[{"v":"1","t":"Muy mala"},{"v":"2","t":"Mala"},{"v":"3","t":"Regular"},{"v":"4","t":"Buena"},{"v":"5","t":"Excelente"}]}'),
  ('CORE-09', 9, '{"nivel":"core","codigo":"CORE-09","bloque":"C","texto":"¿Cómo calificas el desempeño del entrenador principal de tu Tanner?","tipo":"una","opciones":[{"v":"1","t":"Muy mala"},{"v":"2","t":"Mala"},{"v":"3","t":"Regular"},{"v":"4","t":"Buena"},{"v":"5","t":"Excelente"},{"v":"no_se","t":"No tengo información suficiente"}],"na":["no_se"]}'),
  ('CORE-10', 10, '{"nivel":"core","codigo":"CORE-10","bloque":"C","texto":"¿Qué tanta confianza tienes en el personal que trabaja con tu Tanner?","tipo":"una","opciones":[{"v":"1","t":"Ninguna"},{"v":"2","t":"Poca"},{"v":"3","t":"Moderada"},{"v":"4","t":"Mucha"},{"v":"5","t":"Total"}]}'),
  ('CORE-11', 11, '{"nivel":"core","codigo":"CORE-11","bloque":"C","texto":"¿Consideras que tu Tanner recibe un trato respetuoso dentro del club?","tipo":"una","opciones":[{"v":"siempre","t":"Siempre"},{"v":"casi_siempre","t":"Casi siempre"},{"v":"a_veces","t":"A veces"},{"v":"casi_nunca","t":"Casi nunca"},{"v":"nunca","t":"Nunca"},{"v":"no_se","t":"No sé"}],"na":["no_se"],"alerta":["casi_nunca","nunca"]}'),
  ('CORE-12', 12, '{"nivel":"core","codigo":"CORE-12","bloque":"C","texto":"¿Consideras que tu Tanner se siente seguro durante sus entrenamientos?","tipo":"una","opciones":[{"v":"siempre","t":"Siempre"},{"v":"casi_siempre","t":"Casi siempre"},{"v":"a_veces","t":"A veces"},{"v":"casi_nunca","t":"Casi nunca"},{"v":"nunca","t":"Nunca"},{"v":"no_se","t":"No sé"}],"na":["no_se"],"alerta":["a_veces","casi_nunca","nunca"]}'),
  ('CORE-13', 13, '{"nivel":"core","codigo":"CORE-13","bloque":"C","texto":"¿Qué experiencia deportiva buscas para tu Tanner?","tipo":"una","opciones":[{"v":"entrenar","t":"Únicamente entrenar"},{"v":"ocasional","t":"Entrenar y competir ocasionalmente"},{"v":"regular","t":"Entrenar y competir regularmente"},{"v":"alto","t":"Buscar una formación orientada al alto rendimiento"},{"v":"no_seguro","t":"Todavía no estoy seguro"}],"nota":"Es lo que tú prefieres, no una evaluación de tu Tanner."}'),
  ('CORE-14', 14, '{"nivel":"core","codigo":"CORE-14","bloque":"D","texto":"¿Cómo calificas las condiciones de la cancha donde entrena tu Tanner?","tipo":"una","opciones":[{"v":"1","t":"Muy mala"},{"v":"2","t":"Mala"},{"v":"3","t":"Regular"},{"v":"4","t":"Buena"},{"v":"5","t":"Excelente"}]}'),
  ('CORE-15', 15, '{"nivel":"core","codigo":"CORE-15","bloque":"D","texto":"¿Cómo calificas la limpieza de nuestras instalaciones?","tipo":"una","opciones":[{"v":"1","t":"Muy mala"},{"v":"2","t":"Mala"},{"v":"3","t":"Regular"},{"v":"4","t":"Buena"},{"v":"5","t":"Excelente"}]}'),
  ('CORE-16', 16, '{"nivel":"core","codigo":"CORE-16","bloque":"D","texto":"¿Cómo consideras el precio de nuestra mensualidad?","tipo":"una","opciones":[{"v":"muy_barato","t":"Muy barato"},{"v":"barato","t":"Barato"},{"v":"justo","t":"Justo"},{"v":"caro","t":"Caro"},{"v":"muy_caro","t":"Muy caro"},{"v":"pnr","t":"Prefiero no responder"}],"na":["pnr"]}'),
  ('CORE-17', 17, '{"nivel":"core","codigo":"CORE-17","bloque":"D","texto":"¿Cómo calificas la relación entre lo que pagas y lo que recibes?","tipo":"una","opciones":[{"v":"1","t":"Muy mala"},{"v":"2","t":"Mala"},{"v":"3","t":"Regular"},{"v":"4","t":"Buena"},{"v":"5","t":"Excelente"}]}'),
  ('CORE-18', 18, '{"nivel":"core","codigo":"CORE-18","bloque":"E","texto":"¿Qué tan satisfecho estás con el horario actual de entrenamiento de tu categoría?","tipo":"una","opciones":[{"v":"1","t":"Muy insatisfecho"},{"v":"2","t":"Insatisfecho"},{"v":"3","t":"Neutral"},{"v":"4","t":"Satisfecho"},{"v":"5","t":"Muy satisfecho"}]}'),
  ('CORE-19', 19, '{"nivel":"core","codigo":"CORE-19","bloque":"E","texto":"¿Con qué frecuencia comienzan los entrenamientos a la hora establecida?","tipo":"una","opciones":[{"v":"siempre","t":"Siempre"},{"v":"casi_siempre","t":"Casi siempre"},{"v":"a_veces","t":"A veces"},{"v":"casi_nunca","t":"Casi nunca"},{"v":"nunca","t":"Nunca"}]}'),
  ('CORE-20', 20, '{"nivel":"core","codigo":"CORE-20","bloque":"E","texto":"¿En qué horarios podrías asistir regularmente?","tipo":"varias","opciones":[{"v":"16:00","t":"4:00 p. m."},{"v":"16:30","t":"4:30 p. m."},{"v":"17:00","t":"5:00 p. m."},{"v":"17:30","t":"5:30 p. m."},{"v":"18:00","t":"6:00 p. m."},{"v":"ninguno","t":"Ninguno de estos horarios"}],"solas":["ninguno"]}'),
  ('CORE-21', 21, '{"nivel":"core","codigo":"CORE-21","bloque":"E","texto":"Si Tannery City trasladara sus entrenamientos a la zona de Panorama, ¿continuarías con nosotros?","tipo":"una","opciones":[{"v":"def_si","t":"Definitivamente sí"},{"v":"prob_si","t":"Probablemente sí"},{"v":"no_seguro","t":"No estoy seguro"},{"v":"prob_no","t":"Probablemente no"},{"v":"def_no","t":"Definitivamente no"}],"nota":"Es una alternativa en evaluación. No hay ningún cambio de sede confirmado."}'),
  ('CORE-22', 22, '{"nivel":"core","codigo":"CORE-22","bloque":"F","texto":"¿Qué tan clara te parece la información que compartimos?","tipo":"una","opciones":[{"v":"1","t":"Muy confusa"},{"v":"2","t":"Confusa"},{"v":"3","t":"Regular"},{"v":"4","t":"Clara"},{"v":"5","t":"Muy clara"}]}'),
  ('CORE-23', 23, '{"nivel":"core","codigo":"CORE-23","bloque":"F","texto":"¿Cómo calificas la atención que recibes de Tannery City?","tipo":"una","opciones":[{"v":"1","t":"Muy mala"},{"v":"2","t":"Mala"},{"v":"3","t":"Regular"},{"v":"4","t":"Buena"},{"v":"5","t":"Excelente"}]}'),
  ('CORE-24', 24, '{"nivel":"core","codigo":"CORE-24","bloque":"F","texto":"¿Sientes que Tannery City escucha tus opiniones y necesidades?","tipo":"una","opciones":[{"v":"nunca","t":"Nunca"},{"v":"casi_nunca","t":"Casi nunca"},{"v":"a_veces","t":"A veces"},{"v":"casi_siempre","t":"Casi siempre"},{"v":"siempre","t":"Siempre"}]}'),
  ('CORE-25', 25, '{"nivel":"core","codigo":"CORE-25","bloque":"F","texto":"¿Qué tan cercano sientes a Tannery City contigo y tu familia?","tipo":"una","opciones":[{"v":"1","t":"Muy distante"},{"v":"2","t":"Distante"},{"v":"3","t":"Neutral"},{"v":"4","t":"Cercano"},{"v":"5","t":"Muy cercano"}]}'),
  ('CORE-26', 26, '{"nivel":"core","codigo":"CORE-26","bloque":"F","texto":"¿En qué medida sientes que tú y tu familia forman parte de Tannery City?","tipo":"una","opciones":[{"v":"1","t":"Nada"},{"v":"2","t":"Poco"},{"v":"3","t":"Moderadamente"},{"v":"4","t":"Mucho"},{"v":"5","t":"Totalmente"}]}'),
  ('CORE-27', 27, '{"nivel":"core","codigo":"CORE-27","bloque":"G","texto":"¿Tu Tanner cuenta actualmente con seguro de gastos médicos o algún servicio de cobertura médica?","tipo":"una","opciones":[{"v":"privado","t":"Seguro privado"},{"v":"publico","t":"IMSS o ISSSTE"},{"v":"ambos","t":"Ambos"},{"v":"otra","t":"Otra cobertura médica"},{"v":"ninguna","t":"Ninguna cobertura"},{"v":"no_se","t":"No sé"},{"v":"pnr","t":"Prefiero no responder"}],"na":["no_se","pnr"]}'),
  ('CORE-28', 28, '{"nivel":"core","codigo":"CORE-28","bloque":"H","texto":"¿Qué tan satisfecho estás con tu experiencia general en Tannery City?","tipo":"una","opciones":[{"v":"1","t":"Muy insatisfecho"},{"v":"2","t":"Insatisfecho"},{"v":"3","t":"Neutral"},{"v":"4","t":"Satisfecho"},{"v":"5","t":"Muy satisfecho"}]}'),
  ('CORE-29', 29, '{"nivel":"core","codigo":"CORE-29","bloque":"H","texto":"¿Planeas continuar con nosotros la siguiente temporada?","tipo":"una","opciones":[{"v":"def_si","t":"Definitivamente sí"},{"v":"prob_si","t":"Probablemente sí"},{"v":"no_seguro","t":"No estoy seguro"},{"v":"prob_no","t":"Probablemente no"},{"v":"def_no","t":"Definitivamente no"}]}'),
  ('CORE-30', 30, '{"nivel":"core","codigo":"CORE-30","bloque":"H","tipo":"nps","texto":"¿Qué tan probable es que recomiendes Tannery City a un amigo o familiar?","opciones":[{"v":"0","t":"0"},{"v":"1","t":"1"},{"v":"2","t":"2"},{"v":"3","t":"3"},{"v":"4","t":"4"},{"v":"5","t":"5"},{"v":"6","t":"6"},{"v":"7","t":"7"},{"v":"8","t":"8"},{"v":"9","t":"9"},{"v":"10","t":"10"}],"extremos":["Nada probable","Totalmente probable"]}'),
  ('L-03', 31, '{"nivel":"extra","prioridad":10,"si":{"todas":[{"q":"CORE-29","en":["no_seguro","prob_no","def_no"]}]},"codigo":"L-03","bloque":"X-CRE","texto":"¿Qué factores podrían dificultar tu continuidad?","tipo":"varias","opciones":[{"v":"mensualidad","t":"Mensualidad"},{"v":"economia","t":"Situación económica"},{"v":"ubicacion","t":"Ubicación"},{"v":"horarios","t":"Horarios"},{"v":"entrenadores","t":"Entrenadores"},{"v":"motivacion","t":"Motivación del Tanner"},{"v":"oportunidades","t":"Oportunidades deportivas"},{"v":"otras_act","t":"Otras actividades"},{"v":"residencia","t":"Cambio de residencia"},{"v":"academia","t":"Otra academia"},{"v":"otro","t":"Otro"}]}'),
  ('F-04', 32, '{"nivel":"extra","prioridad":20,"si":{"todas":[{"q":"CORE-21","en":["no_seguro","prob_no","def_no"]}]},"codigo":"F-04","bloque":"X-UBI","texto":"¿Cuál sería el principal factor para aceptar o rechazar un cambio de sede?","tipo":"una","opciones":[{"v":"cercania","t":"Cercanía"},{"v":"distancia","t":"Distancia"},{"v":"trafico","t":"Tráfico"},{"v":"escuela","t":"Escuela"},{"v":"trabajo","t":"Trabajo"},{"v":"instalaciones","t":"Instalaciones"},{"v":"otro","t":"Otro"}]}'),
  ('G-03', 33, '{"nivel":"extra","prioridad":30,"codigo":"G-03","bloque":"X-ATE","texto":"¿Has comunicado alguna duda, problema o inconformidad durante esta temporada?","tipo":"una","opciones":[{"v":"si","t":"Sí"},{"v":"no","t":"No"}]}'),
  ('G-04', 34, '{"nivel":"extra","prioridad":31,"si":{"todas":[{"q":"G-03","en":["si"]}]},"codigo":"G-04","bloque":"X-ATE","texto":"¿Tu solicitud fue resuelta?","tipo":"una","opciones":[{"v":"completa","t":"Completamente"},{"v":"parcial","t":"Parcialmente"},{"v":"no","t":"No fue resuelta"},{"v":"proceso","t":"Continúa en proceso"}]}'),
  ('G-05', 35, '{"nivel":"extra","prioridad":32,"si":{"todas":[{"q":"G-03","en":["si"]}]},"codigo":"G-05","bloque":"X-ATE","texto":"¿Qué tan fácil fue gestionar tu solicitud?","tipo":"una","opciones":[{"v":"5","t":"Muy fácil"},{"v":"4","t":"Fácil"},{"v":"3","t":"Neutral"},{"v":"2","t":"Difícil"},{"v":"1","t":"Muy difícil"}]}'),
  ('C-01', 36, '{"nivel":"extra","prioridad":40,"si":{"todas":[{"q":"CORE-13","en":["ocasional","regular","alto"]}]},"codigo":"C-01","bloque":"X-COM","texto":"¿Participarías en dos copas adicionales por semestre, con un costo de $500 a $1,000 por jugador en cada copa?","tipo":"una","opciones":[{"v":"ambas","t":"En ambas"},{"v":"una","t":"Sólo en una"},{"v":"depende","t":"Depende de las fechas y condiciones"},{"v":"ninguna","t":"En ninguna"}],"nota":"No incluye transporte, hospedaje ni alimentos. Tu respuesta no es un compromiso de pago."}'),
  ('C-02', 37, '{"nivel":"extra","prioridad":41,"si":{"todas":[{"q":"CORE-13","en":["ocasional","regular","alto"]}]},"codigo":"C-02","bloque":"X-COM","texto":"¿Cuánto estarías dispuesto a invertir por jugador en una copa especial en junio de 2027?","tipo":"una","opciones":[{"v":"m500","t":"Menos de $500"},{"v":"500","t":"$500 a $999"},{"v":"1000","t":"$1,000 a $1,499"},{"v":"1500","t":"$1,500 a $1,999"},{"v":"2000","t":"$2,000 o más"},{"v":"no","t":"No participaría"}],"nota":"No incluye transporte, hospedaje ni alimentos. Tu respuesta no es un compromiso de pago."}'),
  ('C-03', 38, '{"nivel":"extra","prioridad":42,"si":{"todas":[{"q":"CORE-13","en":["ocasional","regular","alto"]}]},"codigo":"C-03","bloque":"X-COM","texto":"¿Estarías dispuesto a viajar fuera de León para participar en competencias?","tipo":"una","opciones":[{"v":"si","t":"Sí"},{"v":"depende","t":"Depende del costo y destino"},{"v":"no","t":"No"}]}'),
  ('C-04', 39, '{"nivel":"extra","prioridad":43,"si":{"todas":[{"q":"CORE-13","en":["ocasional","regular","alto"]},{"q":"C-03","en":["si","depende"]}]},"codigo":"C-04","bloque":"X-COM","texto":"¿Qué destinos considerarías?","tipo":"varias","opciones":[{"v":"guanajuato","t":"Guanajuato"},{"v":"bajio","t":"Bajío"},{"v":"nacional","t":"Nacional"},{"v":"internacional","t":"Internacional"}]}'),
  ('C-05', 40, '{"nivel":"extra","prioridad":44,"si":{"todas":[{"q":"CORE-13","en":["ocasional","regular","alto"]},{"q":"C-03","en":["si","depende"]}]},"codigo":"C-05","bloque":"X-COM","texto":"¿Con cuánta anticipación necesitas conocer los costos de una competencia?","tipo":"una","opciones":[{"v":"1","t":"Un mes"},{"v":"2","t":"Dos meses"},{"v":"3","t":"Tres meses"},{"v":"6","t":"Seis meses"}]}'),
  ('A-01', 41, '{"nivel":"insight","codigo":"A-01","bloque":"X-ADQ","texto":"¿Cuánto tiempo llevas en Tannery City?","tipo":"una","opciones":[{"v":"m3","t":"Menos de 3 meses"},{"v":"3a6","t":"3 a 6 meses"},{"v":"6a12","t":"6 a 12 meses"},{"v":"m12","t":"Más de un año"}]}'),
  ('A-02', 42, '{"nivel":"insight","codigo":"A-02","bloque":"X-ADQ","texto":"¿Cuál fue el principal motivo por el que nos elegiste?","tipo":"una","opciones":[{"v":"precio","t":"Precio"},{"v":"ubicacion","t":"Ubicación"},{"v":"metodologia","t":"Metodología"},{"v":"entrenadores","t":"Entrenadores"},{"v":"instalaciones","t":"Instalaciones"},{"v":"recomendacion","t":"Recomendación"},{"v":"identidad","t":"Identidad"},{"v":"otro","t":"Otro"}]}'),
  ('A-03', 43, '{"nivel":"insight","codigo":"A-03","bloque":"X-ADQ","texto":"¿Qué consideras que nos diferencia de otras academias?","tipo":"varias","opciones":[{"v":"metodologia","t":"Metodología"},{"v":"entrenadores","t":"Entrenadores"},{"v":"instalaciones","t":"Instalaciones"},{"v":"comunidad","t":"Comunidad"},{"v":"imagen","t":"Imagen"},{"v":"precio","t":"Precio"},{"v":"tecnologia","t":"Tecnología"},{"v":"valores","t":"Valores"},{"v":"oportunidades","t":"Oportunidades deportivas"},{"v":"ninguna","t":"Ninguna diferencia"},{"v":"na","t":"No conozco otras academias"}],"solas":["ninguna","na"],"na":["na"]}'),
  ('B-01', 44, '{"nivel":"insight","codigo":"B-01","bloque":"X-TAN","texto":"¿En qué aspectos has observado mejoras?","tipo":"varias","opciones":[{"v":"habilidades","t":"Habilidades futbolísticas"},{"v":"fisico","t":"Condición física"},{"v":"confianza","t":"Confianza"},{"v":"concentracion","t":"Concentración"},{"v":"disciplina","t":"Disciplina"},{"v":"respeto","t":"Respeto"},{"v":"equipo","t":"Trabajo en equipo"},{"v":"frustracion","t":"Manejo de frustración"},{"v":"amor","t":"Amor por el fútbol"},{"v":"ninguno","t":"Ninguno"}],"solas":["ninguno"]}'),
  ('B-02', 45, '{"nivel":"insight","codigo":"B-02","bloque":"X-TAN","texto":"¿Tu Tanner habla de Tannery City fuera de los entrenamientos?","tipo":"una","opciones":[{"v":"frecuente","t":"Frecuentemente"},{"v":"a_veces","t":"A veces"},{"v":"rara_vez","t":"Rara vez"},{"v":"nunca","t":"Nunca"}]}'),
  ('B-03', 46, '{"nivel":"insight","codigo":"B-03","bloque":"X-TAN","texto":"¿Consideras que tu Tanner recibe suficiente atención individual durante los entrenamientos?","tipo":"una","opciones":[{"v":"1","t":"1 · Nada suficiente"},{"v":"2","t":"2"},{"v":"3","t":"3"},{"v":"4","t":"4"},{"v":"5","t":"5 · Totalmente suficiente"}]}'),
  ('B-04', 47, '{"nivel":"insight","codigo":"B-04","bloque":"X-TAN","texto":"¿En qué aspectos podrían mejorar nuestros entrenadores?","tipo":"varias","opciones":[{"v":"puntualidad","t":"Puntualidad"},{"v":"preparacion","t":"Preparación"},{"v":"ensenanza","t":"Enseñanza"},{"v":"comunicacion","t":"Comunicación"},{"v":"individual","t":"Atención individual"},{"v":"trato","t":"Trato"},{"v":"profesionalismo","t":"Profesionalismo"},{"v":"ninguno","t":"Ninguno"}],"solas":["ninguno"]}'),
  ('D-01', 48, '{"nivel":"insight","codigo":"D-01","bloque":"X-INS","texto":"¿Cómo calificas los baños?","tipo":"una","opciones":[{"v":"1","t":"Muy mala"},{"v":"2","t":"Mala"},{"v":"3","t":"Regular"},{"v":"4","t":"Buena"},{"v":"5","t":"Excelente"},{"v":"na","t":"No aplica"}],"na":["na"]}'),
  ('D-02', 49, '{"nivel":"insight","codigo":"D-02","bloque":"X-INS","texto":"¿Cómo calificas la seguridad de las instalaciones?","tipo":"una","opciones":[{"v":"1","t":"Muy mala"},{"v":"2","t":"Mala"},{"v":"3","t":"Regular"},{"v":"4","t":"Buena"},{"v":"5","t":"Excelente"},{"v":"na","t":"No aplica"}],"na":["na"]}'),
  ('D-03', 50, '{"nivel":"insight","codigo":"D-03","bloque":"X-INS","texto":"¿Cómo calificas la comodidad de las familias?","tipo":"una","opciones":[{"v":"1","t":"Muy mala"},{"v":"2","t":"Mala"},{"v":"3","t":"Regular"},{"v":"4","t":"Buena"},{"v":"5","t":"Excelente"},{"v":"na","t":"No aplica"}],"na":["na"]}'),
  ('D-04', 51, '{"nivel":"insight","codigo":"D-04","bloque":"X-INS","texto":"¿Cómo calificas la calidad del estacionamiento?","tipo":"una","opciones":[{"v":"1","t":"Muy mala"},{"v":"2","t":"Mala"},{"v":"3","t":"Regular"},{"v":"4","t":"Buena"},{"v":"5","t":"Excelente"},{"v":"na","t":"No lo uso"}],"na":["na"]}'),
  ('E-01', 52, '{"nivel":"insight","codigo":"E-01","bloque":"X-PRE","texto":"¿Cómo consideras el precio de los uniformes?","tipo":"una","opciones":[{"v":"muy_barato","t":"Muy barato"},{"v":"barato","t":"Barato"},{"v":"justo","t":"Justo"},{"v":"caro","t":"Caro"},{"v":"muy_caro","t":"Muy caro"},{"v":"na","t":"No he comprado"}],"na":["na"]}'),
  ('E-04', 53, '{"nivel":"insight","si":{"todas":[{"q":"E-01","no_en":["na"]}]},"codigo":"E-04","bloque":"X-PRE","texto":"¿Cómo calificas la calidad de nuestros uniformes?","tipo":"una","opciones":[{"v":"1","t":"Muy mala"},{"v":"2","t":"Mala"},{"v":"3","t":"Regular"},{"v":"4","t":"Buena"},{"v":"5","t":"Excelente"}]}'),
  ('E-05', 54, '{"nivel":"insight","si":{"todas":[{"q":"E-01","no_en":["na"]}]},"codigo":"E-05","bloque":"X-PRE","texto":"¿Cómo calificas los tiempos de entrega de nuestros uniformes?","tipo":"una","opciones":[{"v":"1","t":"Muy mala"},{"v":"2","t":"Mala"},{"v":"3","t":"Regular"},{"v":"4","t":"Buena"},{"v":"5","t":"Excelente"}]}'),
  ('E-02', 55, '{"nivel":"insight","si":{"todas":[{"q":"D-04","no_en":["na"]}]},"codigo":"E-02","bloque":"X-PRE","texto":"¿Cómo consideras el precio del estacionamiento?","tipo":"una","opciones":[{"v":"muy_barato","t":"Muy barato"},{"v":"barato","t":"Barato"},{"v":"justo","t":"Justo"},{"v":"caro","t":"Caro"},{"v":"muy_caro","t":"Muy caro"},{"v":"na","t":"No lo uso"}],"na":["na"]}'),
  ('E-03', 56, '{"nivel":"insight","si":{"todas":[{"q":"CORE-13","no_en":["entrenar"]}]},"codigo":"E-03","bloque":"X-PRE","texto":"¿Cómo consideras el precio de los arbitrajes?","tipo":"una","opciones":[{"v":"muy_barato","t":"Muy barato"},{"v":"barato","t":"Barato"},{"v":"justo","t":"Justo"},{"v":"caro","t":"Caro"},{"v":"muy_caro","t":"Muy caro"},{"v":"na","t":"No aplica"}],"na":["na"]}'),
  ('E-06', 57, '{"nivel":"insight","si":{"todas":[{"q":"CORE-13","no_en":["entrenar"]},{"q":"E-03","no_en":["na"]}]},"codigo":"E-06","bloque":"X-PRE","texto":"¿Cómo preferirías pagar los arbitrajes?","tipo":"una","opciones":[{"v":"partido","t":"Por partido"},{"v":"mensual","t":"Mensualmente"},{"v":"torneo","t":"Anticipado por torneo"},{"v":"igual","t":"Sin preferencia"}]}'),
  ('F-01', 58, '{"nivel":"insight","codigo":"F-01","bloque":"X-UBI","texto":"¿Con qué frecuencia terminan los entrenamientos a la hora establecida?","tipo":"una","opciones":[{"v":"siempre","t":"Siempre"},{"v":"casi_siempre","t":"Casi siempre"},{"v":"a_veces","t":"A veces"},{"v":"casi_nunca","t":"Casi nunca"},{"v":"nunca","t":"Nunca"}]}'),
  ('F-02', 59, '{"nivel":"insight","codigo":"F-02","bloque":"X-UBI","texto":"¿Cuál sería tu horario ideal de inicio?","tipo":"una","opciones":[{"v":"16:00","t":"4:00 p. m."},{"v":"16:30","t":"4:30 p. m."},{"v":"17:00","t":"5:00 p. m."},{"v":"17:30","t":"5:30 p. m."},{"v":"18:00","t":"6:00 p. m."},{"v":"igual","t":"Sin preferencia"}]}'),
  ('F-03', 60, '{"nivel":"insight","codigo":"F-03","bloque":"X-UBI","texto":"¿Qué tan importante es nuestra ubicación actual para ti?","tipo":"una","opciones":[{"v":"1","t":"1 · Nada importante"},{"v":"2","t":"2"},{"v":"3","t":"3"},{"v":"4","t":"4"},{"v":"5","t":"5 · Muy importante"}]}'),
  ('F-05', 61, '{"nivel":"insight","codigo":"F-05","bloque":"X-UBI","texto":"¿Cuánto tiempo tardas normalmente en llegar a los entrenamientos?","tipo":"una","opciones":[{"v":"m10","t":"Menos de 10 minutos"},{"v":"10a20","t":"10 a 20 minutos"},{"v":"21a30","t":"21 a 30 minutos"},{"v":"31a45","t":"31 a 45 minutos"},{"v":"m45","t":"Más de 45 minutos"}]}'),
  ('F-06', 62, '{"nivel":"insight","codigo":"F-06","bloque":"X-UBI","texto":"¿Qué días tienes disponibles para entrenar?","tipo":"varias","opciones":[{"v":"lun","t":"Lunes"},{"v":"mar","t":"Martes"},{"v":"mie","t":"Miércoles"},{"v":"jue","t":"Jueves"},{"v":"vie","t":"Viernes"},{"v":"sab","t":"Sábado"}]}'),
  ('G-01', 63, '{"nivel":"insight","codigo":"G-01","bloque":"X-ATE","texto":"¿Cómo consideras la extensión de nuestros mensajes de WhatsApp?","tipo":"una","opciones":[{"v":"muy_largos","t":"Muy largos"},{"v":"largos","t":"Algo largos"},{"v":"adecuados","t":"Adecuados"},{"v":"cortos","t":"Algo cortos"},{"v":"muy_cortos","t":"Muy cortos"}]}'),
  ('G-02', 64, '{"nivel":"insight","codigo":"G-02","bloque":"X-ATE","texto":"¿Recibes información con suficiente anticipación?","tipo":"una","opciones":[{"v":"siempre","t":"Siempre"},{"v":"casi_siempre","t":"Casi siempre"},{"v":"a_veces","t":"A veces"},{"v":"casi_nunca","t":"Casi nunca"},{"v":"nunca","t":"Nunca"}]}'),
  ('G-06', 65, '{"nivel":"insight","codigo":"G-06","bloque":"X-ATE","texto":"¿Cómo calificas la atención de Presidencia y Dirección?","tipo":"una","opciones":[{"v":"1","t":"Muy mala"},{"v":"2","t":"Mala"},{"v":"3","t":"Regular"},{"v":"4","t":"Buena"},{"v":"5","t":"Excelente"},{"v":"na","t":"No he tenido contacto"}],"na":["na"]}'),
  ('G-07', 66, '{"nivel":"insight","codigo":"G-07","bloque":"X-ATE","texto":"¿Cómo calificas la atención de Administración y atención a familias?","tipo":"una","opciones":[{"v":"1","t":"Muy mala"},{"v":"2","t":"Mala"},{"v":"3","t":"Regular"},{"v":"4","t":"Buena"},{"v":"5","t":"Excelente"},{"v":"na","t":"No he tenido contacto"}],"na":["na"]}'),
  ('G-08', 67, '{"nivel":"insight","codigo":"G-08","bloque":"X-ATE","texto":"¿Cómo calificas la atención de los entrenadores?","tipo":"una","opciones":[{"v":"1","t":"Muy mala"},{"v":"2","t":"Mala"},{"v":"3","t":"Regular"},{"v":"4","t":"Buena"},{"v":"5","t":"Excelente"},{"v":"na","t":"No he tenido contacto"}],"na":["na"]}'),
  ('G-09', 68, '{"nivel":"insight","codigo":"G-09","bloque":"X-ATE","texto":"¿Cómo calificas la atención del personal de instalaciones?","tipo":"una","opciones":[{"v":"1","t":"Muy mala"},{"v":"2","t":"Mala"},{"v":"3","t":"Regular"},{"v":"4","t":"Buena"},{"v":"5","t":"Excelente"},{"v":"na","t":"No he tenido contacto"}],"na":["na"]}'),
  ('H-01', 69, '{"nivel":"insight","codigo":"H-01","bloque":"X-MKT","texto":"¿Cómo calificas nuestra imagen, diseño y marketing?","tipo":"una","opciones":[{"v":"1","t":"Muy mala"},{"v":"2","t":"Mala"},{"v":"3","t":"Regular"},{"v":"4","t":"Buena"},{"v":"5","t":"Excelente"},{"v":"na","t":"No lo conozco"}],"na":["na"]}'),
  ('H-02', 70, '{"nivel":"insight","codigo":"H-02","bloque":"X-MKT","texto":"¿En qué redes sociales sigues a Tannery City?","tipo":"varias","opciones":[{"v":"instagram","t":"Instagram"},{"v":"facebook","t":"Facebook"},{"v":"tiktok","t":"TikTok"},{"v":"youtube","t":"YouTube"},{"v":"ninguna","t":"Ninguna"}],"solas":["ninguna"]}'),
  ('H-03', 71, '{"nivel":"insight","codigo":"H-03","bloque":"X-MKT","texto":"¿Qué contenido te gustaría ver más?","tipo":"varias","opciones":[{"v":"entrenamientos","t":"Entrenamientos"},{"v":"partidos","t":"Partidos"},{"v":"cumpleanos","t":"Cumpleaños"},{"v":"jugadores","t":"Historias de jugadores"},{"v":"tano","t":"Tano"},{"v":"historia","t":"Historia del club"},{"v":"uniformes","t":"Uniformes"},{"v":"eventos","t":"Eventos"},{"v":"educativo","t":"Contenido educativo"}]}'),
  ('I-01', 72, '{"nivel":"insight","codigo":"I-01","bloque":"X-CUL","texto":"¿Cómo calificas el ambiente entre padres?","tipo":"una","opciones":[{"v":"1","t":"Muy mala"},{"v":"2","t":"Mala"},{"v":"3","t":"Regular"},{"v":"4","t":"Buena"},{"v":"5","t":"Excelente"}]}'),
  ('I-02', 73, '{"nivel":"insight","codigo":"I-02","bloque":"X-CUL","texto":"¿Cómo calificas los eventos mensuales?","tipo":"una","opciones":[{"v":"1","t":"Muy mala"},{"v":"2","t":"Mala"},{"v":"3","t":"Regular"},{"v":"4","t":"Buena"},{"v":"5","t":"Excelente"},{"v":"na","t":"No aplica"}],"na":["na"]}'),
  ('I-03', 74, '{"nivel":"insight","codigo":"I-03","bloque":"X-CUL","texto":"¿Cómo calificas las felicitaciones de cumpleaños?","tipo":"una","opciones":[{"v":"1","t":"Muy mala"},{"v":"2","t":"Mala"},{"v":"3","t":"Regular"},{"v":"4","t":"Buena"},{"v":"5","t":"Excelente"},{"v":"na","t":"No aplica"}],"na":["na"]}'),
  ('I-04', 75, '{"nivel":"insight","codigo":"I-04","bloque":"X-CUL","texto":"¿Conoces la historia del club?","tipo":"una","opciones":[{"v":"si","t":"Lo conozco"},{"v":"parcial","t":"Lo conozco parcialmente"},{"v":"no","t":"No lo conozco"}]}'),
  ('I-05', 76, '{"nivel":"insight","codigo":"I-05","bloque":"X-CUL","texto":"¿Conoces el significado del nombre Tannery City?","tipo":"una","opciones":[{"v":"si","t":"Lo conozco"},{"v":"parcial","t":"Lo conozco parcialmente"},{"v":"no","t":"No lo conozco"}]}'),
  ('I-06', 77, '{"nivel":"insight","codigo":"I-06","bloque":"X-CUL","texto":"¿Conoces nuestra misión?","tipo":"una","opciones":[{"v":"si","t":"Lo conozco"},{"v":"parcial","t":"Lo conozco parcialmente"},{"v":"no","t":"No lo conozco"}]}'),
  ('I-07', 78, '{"nivel":"insight","codigo":"I-07","bloque":"X-CUL","texto":"¿Conoces la Trifuerza Deportiva?","tipo":"una","opciones":[{"v":"si","t":"Lo conozco"},{"v":"parcial","t":"Lo conozco parcialmente"},{"v":"no","t":"No lo conozco"}]}'),
  ('I-08', 79, '{"nivel":"insight","codigo":"I-08","bloque":"X-CUL","texto":"¿Conoces a Tano el Tanner?","tipo":"una","opciones":[{"v":"si","t":"Lo conozco"},{"v":"parcial","t":"Lo conozco parcialmente"},{"v":"no","t":"No lo conozco"}]}'),
  ('I-09', 80, '{"nivel":"insight","codigo":"I-09","bloque":"X-CUL","texto":"¿Has formado amistades con otras familias?","tipo":"una","opciones":[{"v":"fuera","t":"Convivimos fuera del club"},{"v":"buena","t":"Tenemos buena relación"},{"v":"algunas","t":"Conozco algunas familias"},{"v":"todavia","t":"Todavía no"},{"v":"deportiva","t":"Prefiero una relación deportiva"}]}'),
  ('I-10', 81, '{"nivel":"insight","codigo":"I-10","bloque":"X-CUL","texto":"¿Qué eventos te gustaría que organizáramos?","tipo":"varias","opciones":[{"v":"papas","t":"Partidos de papás"},{"v":"convivencias","t":"Convivencias familiares"},{"v":"visitas","t":"Visitas a clubes profesionales"},{"v":"estadio","t":"Asistencia a partidos"},{"v":"clinicas","t":"Clínicas deportivas"},{"v":"campamentos","t":"Campamentos"},{"v":"culturales","t":"Actividades culturales"},{"v":"tano","t":"Eventos de Tano"}]}'),
  ('J-01', 82, '{"nivel":"insight","codigo":"J-01","bloque":"X-APP","texto":"¿Utilizas TannerOS?","tipo":"una","opciones":[{"v":"frecuente","t":"Frecuentemente"},{"v":"ocasional","t":"Ocasionalmente"},{"v":"conozco","t":"Lo conozco, pero no lo utilizo"},{"v":"no","t":"No lo conozco"}],"nota":"Es la plataforma del club: el Portal de Familias, tus pagos y tu credencial."}'),
  ('J-02', 83, '{"nivel":"insight","si":{"todas":[{"q":"J-01","en":["frecuente","ocasional"]}]},"codigo":"J-02","bloque":"X-APP","texto":"¿Qué tan fácil te resulta utilizar TannerOS?","tipo":"una","opciones":[{"v":"1","t":"1 · Muy difícil"},{"v":"2","t":"2"},{"v":"3","t":"3"},{"v":"4","t":"4"},{"v":"5","t":"5 · Muy fácil"}]}'),
  ('J-03', 84, '{"nivel":"insight","codigo":"J-03","bloque":"X-APP","texto":"¿Qué información o funcionalidades te gustaría encontrar?","tipo":"varias","opciones":[{"v":"pagos","t":"Pagos"},{"v":"evaluaciones","t":"Evaluaciones"},{"v":"estadisticas","t":"Estadísticas"},{"v":"asistencia","t":"Asistencia"},{"v":"agenda","t":"Agenda"},{"v":"fotos","t":"Fotos y videos"},{"v":"live","t":"Tanner Live"},{"v":"becas","t":"Becas"},{"v":"beneficios","t":"Beneficios"},{"v":"tienda","t":"Tienda"},{"v":"juegos","t":"Videojuegos"},{"v":"comunicacion","t":"Comunicación"}]}'),
  ('K-01', 85, '{"nivel":"insight","codigo":"K-01","bloque":"X-BEC","texto":"¿Has utilizado algún beneficio de nuestros patrocinadores?","tipo":"una","opciones":[{"v":"si","t":"Sí"},{"v":"no","t":"No"},{"v":"no_conocia","t":"No conocía los beneficios"}]}'),
  ('K-02', 86, '{"nivel":"insight","codigo":"K-02","bloque":"X-BEC","texto":"¿Qué beneficios te gustaría recibir?","tipo":"varias","opciones":[{"v":"salud","t":"Salud"},{"v":"fisio","t":"Fisioterapia"},{"v":"nutricion","t":"Nutrición"},{"v":"educacion","t":"Educación"},{"v":"restaurantes","t":"Restaurantes"},{"v":"entretenimiento","t":"Entretenimiento"},{"v":"deportivos","t":"Artículos deportivos"}]}'),
  ('K-03', 87, '{"nivel":"insight","codigo":"K-03","bloque":"X-BEC","texto":"¿Cuál es tu situación respecto a las becas?","tipo":"una","opciones":[{"v":"renovar","t":"Tengo beca y quiero renovarla"},{"v":"no_renovar","t":"Tengo beca y no quiero renovarla"},{"v":"solicitar","t":"No tengo y quiero solicitarla"},{"v":"no_interesa","t":"No tengo y no me interesa"},{"v":"pnr","t":"Prefiero no responder"}],"na":["pnr"],"nota":"No es una solicitud de beca y no afecta la que ya tengas."}'),
  ('K-04', 88, '{"nivel":"insight","si":{"todas":[{"q":"K-03","en":["renovar","solicitar"]}]},"codigo":"K-04","bloque":"X-BEC","texto":"¿Qué tipo de beca te interesaría solicitar?","tipo":"una","opciones":[{"v":"academica","t":"Académica"},{"v":"deportiva","t":"Deportiva"},{"v":"lealtad","t":"Lealtad Tanner"},{"v":"familiar","t":"Apoyo familiar"},{"v":"otra","t":"Otra"}],"nota":"No es una solicitud de beca y no afecta la que ya tengas."}'),
  ('L-01', 89, '{"nivel":"insight","codigo":"L-01","bloque":"X-CRE","texto":"¿Tannery City ha cumplido tus expectativas?","tipo":"una","opciones":[{"v":"1","t":"Muy por debajo"},{"v":"2","t":"Por debajo"},{"v":"3","t":"Conforme"},{"v":"4","t":"Por encima"},{"v":"5","t":"Muy por encima"}]}'),
  ('L-02', 90, '{"nivel":"insight","codigo":"L-02","bloque":"X-CRE","texto":"¿Cómo calificas el crecimiento y evolución del club durante esta temporada?","tipo":"una","opciones":[{"v":"1","t":"Muy mala"},{"v":"2","t":"Mala"},{"v":"3","t":"Regular"},{"v":"4","t":"Buena"},{"v":"5","t":"Excelente"}]}')
) x(codigo, orden, pregunta) where o.slug = 'tannery-city-fc';
