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
