-- h180 · Completa la ficha de tu Tanner (27/12/2026)
--
-- Presidencia: "al entrar deben ver qué datos le faltan a su hijo y llenarlos
-- ahí mismo, fácil y rápido desde el celular".
--
-- Cómo queda:
--   · Los datos se guardan donde ya viven: app.players (allergies, blood_type,
--     emergency_contact_name/phone, school, address). La ficha del club los
--     muestra tal cual, sin copias.
--   · app.player_fichas: lo que no cabe en players. "No sé" el tipo de sangre
--     (cuenta como contestado y no se vuelve a preguntar, pero nunca se guarda
--     como tipo), cuándo empezó y cuándo confirmó el resumen.
--   · app.player_ficha_cambios: qué cambió, quién y cuándo. Sólo lo leen
--     funciones del club; nunca sale en avisos ni conteos.
--   · app.player_data_change_requests: nombre, fecha de nacimiento y categoría
--     no los cambia la familia; los pide y el club aprueba.
--   · Para guardar, el tutor debe tener aceptado el Aviso de privacidad vigente
--     de ese hijo (cubre salud y contacto de emergencia).
--   · Cada función valida en el servidor que el hijo sea del tutor
--     (private.portal_owns_player).
--   · Si la familia cambia un dato que había puesto el club, se avisa a
--     Presidencia y Operaciones sin decir el dato, sólo cuál fue.

-- ---------------------------------------------------------------------------
-- 1. Tablas
-- ---------------------------------------------------------------------------
create table if not exists app.player_fichas (
  player_id uuid primary key references app.players(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  sangre_no_sabe boolean not null default false,
  empezada_at timestamptz,
  confirmada_at timestamptz,
  confirmada_por_user_id uuid,
  updated_at timestamptz not null default now()
);
alter table app.player_fichas enable row level security;
revoke all on app.player_fichas from public, anon, authenticated;

create table if not exists app.player_ficha_cambios (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  player_id uuid not null references app.players(id) on delete cascade,
  campo text not null,
  antes text,
  despues text,
  origen text not null check (origen in ('portal','club_aprobo')),
  por_user_id uuid,
  guardian_id uuid,
  created_at timestamptz not null default now()
);
create index if not exists player_ficha_cambios_player_idx on app.player_ficha_cambios(player_id, created_at desc);
alter table app.player_ficha_cambios enable row level security;
revoke all on app.player_ficha_cambios from public, anon, authenticated;

create table if not exists app.player_data_change_requests (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  player_id uuid not null references app.players(id) on delete cascade,
  guardian_id uuid,
  requested_by_user_id uuid,
  campo text not null check (campo in ('nombre','fecha_nacimiento','categoria')),
  actual text,
  pedido jsonb not null,
  nota text,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  resolved_by_user_id uuid,
  resolved_at timestamptz,
  resolution_note text,
  created_at timestamptz not null default now()
);
create unique index if not exists player_data_change_requests_una_abierta
  on app.player_data_change_requests(player_id, campo) where status = 'pending';
alter table app.player_data_change_requests enable row level security;
revoke all on app.player_data_change_requests from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Reglas
-- ---------------------------------------------------------------------------
-- Teléfono: 10 dígitos. Acepta +52 / 52 / 044 delante, espacios y guiones.
create or replace function private.ficha_telefono(p text)
returns text language plpgsql immutable set search_path to '' as $$
declare d text := regexp_replace(coalesce(p, ''), '\D', '', 'g');
begin
  if length(d) = 12 and left(d, 2) = '52' then d := right(d, 10);
  elsif length(d) = 13 and left(d, 3) = '521' then d := right(d, 10);
  end if;
  if length(d) <> 10 then raise exception 'El teléfono debe tener 10 dígitos'; end if;
  return d;
end $$;
revoke all on function private.ficha_telefono(text) from public, anon, authenticated;

-- Qué falta, en el orden en que se pregunta: primero salud.
create or replace function private.ficha_faltan(pl app.players, f app.player_fichas)
returns text[] language sql stable set search_path to '' as $$
  select array_remove(array[
    case when nullif(btrim(coalesce(pl.allergies, '')), '') is null then 'alergias' end,
    case when nullif(btrim(coalesce(pl.blood_type, '')), '') is null and not coalesce(f.sangre_no_sabe, false) then 'sangre' end,
    case when nullif(btrim(coalesce(pl.emergency_contact_name, '')), '') is null
           or nullif(btrim(coalesce(pl.emergency_contact_phone, '')), '') is null then 'emergencia' end,
    case when nullif(btrim(coalesce(pl.school, '')), '') is null then 'escuela' end,
    case when nullif(btrim(coalesce(pl.address, '')), '') is null then 'direccion' end
  ], null)
$$;
revoke all on function private.ficha_faltan(app.players, app.player_fichas) from public, anon, authenticated;

create or replace function private.ficha_privacidad_ok(p_player_id uuid, p_org uuid)
returns boolean language sql stable security definer set search_path to '' as $$
  select exists (
    select 1 from app.consent_documents d
      join app.consent_acceptances a on a.document_id = d.id and a.document_version = d.version
     where d.organization_id = p_org and d.code = 'privacidad' and d.active
       and a.player_id = p_player_id and coalesce(a.decision, 'accepted') = 'accepted')
  or not exists (select 1 from app.consent_documents d where d.organization_id = p_org and d.code = 'privacidad' and d.active)
$$;
revoke all on function private.ficha_privacidad_ok(uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Portal: leer, guardar, confirmar y pedir corrección
-- ---------------------------------------------------------------------------
create or replace function private.portal_ficha(p_player_id uuid)
returns jsonb language plpgsql stable security definer
set search_path to 'pg_catalog', 'app', 'private'
as $$
declare pl app.players; f app.player_fichas; d app.consent_documents;
begin
  if not private.portal_owns_player(p_player_id) then raise exception 'Not authorized'; end if;
  select * into pl from app.players where id = p_player_id;
  select * into f from app.player_fichas where player_id = p_player_id;
  select * into d from app.consent_documents where organization_id = pl.organization_id and code = 'privacidad' and active;
  return jsonb_build_object(
    'playerId', pl.id,
    'faltan', to_jsonb(private.ficha_faltan(pl, f)),
    'datos', jsonb_build_object(
      'nombre', pl.first_name, 'apellidos', pl.last_name, 'fechaNacimiento', pl.birth_date, 'categoria', pl.category,
      'escuela', nullif(btrim(coalesce(pl.school, '')), ''), 'direccion', nullif(btrim(coalesce(pl.address, '')), ''),
      'alergias', nullif(btrim(coalesce(pl.allergies, '')), ''), 'sangre', nullif(btrim(coalesce(pl.blood_type, '')), ''),
      'sangreNoSabe', coalesce(f.sangre_no_sabe, false),
      'emergenciaNombre', nullif(btrim(coalesce(pl.emergency_contact_name, '')), ''),
      'emergenciaTelefono', nullif(btrim(coalesce(pl.emergency_contact_phone, '')), '')),
    'empezada', f.empezada_at is not null, 'confirmadaAt', f.confirmada_at,
    'privacidad', jsonb_build_object('aceptada', private.ficha_privacidad_ok(p_player_id, pl.organization_id),
      'code', d.code, 'titulo', d.title, 'texto', d.body),
    'solicitudes', coalesce((select jsonb_agg(jsonb_build_object('campo', r.campo, 'pedido', r.pedido, 'at', r.created_at) order by r.created_at)
       from app.player_data_change_requests r where r.player_id = p_player_id and r.status = 'pending'), '[]'::jsonb));
end $$;
revoke all on function private.portal_ficha(uuid) from public, anon, authenticated;

create or replace function private.portal_ficha_guardar(p_player_id uuid, p_campo text, p_valor jsonb)
returns jsonb language plpgsql security definer
set search_path to 'pg_catalog', 'app', 'private'
as $$
declare
  g app.guardians; pl app.players; v_txt text; v_nombre text; v_tel text; v_cambios jsonb := '[]'::jsonb;
  v_no_sabe boolean; v_club_tenia text[] := '{}'; v_cols text[]; v_antes text[]; v_desp text[]; v_era_club boolean; i int;
  etiqueta constant jsonb := '{"alergias":"alergias","sangre":"tipo de sangre","emergencia":"contacto de emergencia","escuela":"escuela","direccion":"dirección"}';
begin
  if not private.portal_owns_player(p_player_id) then raise exception 'Not authorized'; end if;
  g := private.portal_guardian();
  select * into pl from app.players where id = p_player_id and organization_id = g.organization_id for update;
  if pl.id is null then raise exception 'Not authorized'; end if;
  if not private.ficha_privacidad_ok(p_player_id, pl.organization_id) then
    raise exception 'Primero acepta el Aviso de privacidad';
  end if;
  if p_valor is null or jsonb_typeof(p_valor) <> 'object' then raise exception 'Falta la respuesta'; end if;

  -- Cada campo: columnas, lo que había y lo nuevo.
  if p_campo = 'alergias' then
    v_txt := case when (p_valor->>'ninguna')::boolean is true then 'Ninguna' else nullif(btrim(coalesce(p_valor->>'texto', '')), '') end;
    if v_txt is null then raise exception 'Escribe cuáles o toca "No tiene"'; end if;
    if length(v_txt) > 500 then raise exception 'Máximo 500 letras'; end if;
    v_cols := array['allergies']; v_antes := array[pl.allergies]; v_desp := array[v_txt];
  elsif p_campo = 'sangre' then
    v_no_sabe := (p_valor->>'noSabe')::boolean is true;
    if not v_no_sabe then
      v_txt := upper(btrim(coalesce(p_valor->>'tipo', '')));
      if v_txt not in ('O+','O-','A+','A-','B+','B-','AB+','AB-') then raise exception 'Elige un tipo de sangre'; end if;
      v_cols := array['blood_type']; v_antes := array[pl.blood_type]; v_desp := array[v_txt];
    end if;
  elsif p_campo = 'emergencia' then
    v_nombre := nullif(btrim(coalesce(p_valor->>'nombre', '')), '');
    if v_nombre is null then raise exception 'Escribe el nombre del contacto'; end if;
    if length(v_nombre) > 120 then raise exception 'Máximo 120 letras'; end if;
    v_tel := private.ficha_telefono(p_valor->>'telefono');
    v_cols := array['emergency_contact_name', 'emergency_contact_phone'];
    -- El teléfono que ya había se compara sin espacios ni lada.
    v_antes := array[pl.emergency_contact_name,
      coalesce(nullif(right(regexp_replace(coalesce(pl.emergency_contact_phone, ''), '\D', '', 'g'), 10), ''), pl.emergency_contact_phone)];
    v_desp := array[v_nombre, v_tel];
  elsif p_campo = 'escuela' then
    v_txt := nullif(btrim(coalesce(p_valor->>'texto', '')), '');
    if v_txt is null then raise exception 'Escribe su escuela'; end if;
    if length(v_txt) > 160 then raise exception 'Máximo 160 letras'; end if;
    v_cols := array['school']; v_antes := array[pl.school]; v_desp := array[v_txt];
  elsif p_campo = 'direccion' then
    v_txt := nullif(btrim(coalesce(p_valor->>'texto', '')), '');
    if v_txt is null then raise exception 'Escribe la dirección'; end if;
    if length(v_txt) > 300 then raise exception 'Máximo 300 letras'; end if;
    v_cols := array['address']; v_antes := array[pl.address]; v_desp := array[v_txt];
  else
    raise exception 'Dato desconocido';
  end if;

  insert into app.player_fichas(player_id, organization_id, empezada_at)
  values (p_player_id, pl.organization_id, now())
  on conflict (player_id) do update set empezada_at = coalesce(app.player_fichas.empezada_at, now()), updated_at = now();
  if p_campo = 'sangre' then
    update app.player_fichas set sangre_no_sabe = v_no_sabe, updated_at = now() where player_id = p_player_id;
  end if;

  -- Sólo lo que cambia (dos toques en Guardar no dejan dos cambios).
  for i in 1 .. coalesce(array_length(v_cols, 1), 0) loop
    continue when nullif(btrim(coalesce(v_antes[i], '')), '') is not distinct from v_desp[i];
    -- ¿Lo había puesto el club? (tenía valor y la familia nunca lo había tocado)
    v_era_club := nullif(btrim(coalesce(v_antes[i], '')), '') is not null and not exists (
         select 1 from app.player_ficha_cambios x where x.player_id = p_player_id and x.campo = v_cols[i] and x.origen = 'portal');
    execute format('update app.players set %I = $1, updated_at = now() where id = $2', v_cols[i]) using v_desp[i], p_player_id;
    insert into app.player_ficha_cambios(organization_id, player_id, campo, antes, despues, origen, por_user_id, guardian_id)
    values (pl.organization_id, p_player_id, v_cols[i], nullif(btrim(coalesce(v_antes[i], '')), ''), v_desp[i], 'portal', auth.uid(), g.id);
    v_cambios := v_cambios || to_jsonb(v_cols[i]);
    if v_era_club then
      v_club_tenia := v_club_tenia || (etiqueta->>p_campo);
    end if;
  end loop;

  if jsonb_array_length(v_cambios) > 0 then
    insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload, actor_user_id)
    values (pl.organization_id, 'PlayerFichaUpdatedByFamily', 'player', p_player_id,
            jsonb_build_object('campo', p_campo, 'columnas', v_cambios, 'origen', 'portal_familias'), auth.uid());
  end if;
  if array_length(v_club_tenia, 1) > 0 then
    perform private.publish_system_announcement(pl.organization_id,
      'Ficha: ' || btrim(concat_ws(' ', pl.first_name, pl.last_name)),
      'La familia de ' || btrim(concat_ws(' ', pl.first_name, pl.last_name)) || ' (' || coalesce(pl.category, 'sin categoría')
        || ') cambió un dato que había capturado el club: ' || array_to_string(array(select distinct unnest(v_club_tenia)), ', ')
        || '. Revísalo en su ficha.',
      'role', r.rol, 'ficha_cambio', p_player_id)
    from (values ('Presidencia'), ('Operaciones')) r(rol);
  end if;
  return private.portal_ficha(p_player_id);
end $$;
revoke all on function private.portal_ficha_guardar(uuid, text, jsonb) from public, anon, authenticated;

create or replace function private.portal_ficha_confirmar(p_player_id uuid)
returns jsonb language plpgsql security definer
set search_path to 'pg_catalog', 'app', 'private'
as $$
declare pl app.players; f app.player_fichas;
begin
  if not private.portal_owns_player(p_player_id) then raise exception 'Not authorized'; end if;
  select * into pl from app.players where id = p_player_id;
  select * into f from app.player_fichas where player_id = p_player_id;
  if cardinality(private.ficha_faltan(pl, f)) > 0 then raise exception 'Todavía faltan datos'; end if;
  insert into app.player_fichas(player_id, organization_id, empezada_at, confirmada_at, confirmada_por_user_id)
  values (p_player_id, pl.organization_id, now(), now(), auth.uid())
  on conflict (player_id) do update set confirmada_at = now(), confirmada_por_user_id = auth.uid(), updated_at = now();
  return private.portal_ficha(p_player_id);
end $$;
revoke all on function private.portal_ficha_confirmar(uuid) from public, anon, authenticated;

create or replace function private.portal_ficha_pedir_cambio(p_player_id uuid, p_campo text, p_pedido jsonb, p_nota text)
returns jsonb language plpgsql security definer
set search_path to 'pg_catalog', 'app', 'private'
as $$
declare g app.guardians; pl app.players; v_actual text; v_pedido jsonb; v_nombre text; v_que text;
begin
  if not private.portal_owns_player(p_player_id) then raise exception 'Not authorized'; end if;
  g := private.portal_guardian();
  select * into pl from app.players where id = p_player_id and organization_id = g.organization_id;
  if pl.id is null then raise exception 'Not authorized'; end if;
  if length(coalesce(p_nota, '')) > 300 then raise exception 'Máximo 300 letras'; end if;
  if p_campo = 'nombre' then
    v_pedido := jsonb_build_object('nombre', nullif(btrim(coalesce(p_pedido->>'nombre', '')), ''), 'apellidos', nullif(btrim(coalesce(p_pedido->>'apellidos', '')), ''));
    if v_pedido->>'nombre' is null or v_pedido->>'apellidos' is null then raise exception 'Escribe nombre y apellidos'; end if;
    if length(v_pedido->>'nombre') > 80 or length(v_pedido->>'apellidos') > 80 then raise exception 'Máximo 80 letras'; end if;
    v_actual := btrim(concat_ws(' ', pl.first_name, pl.last_name)); v_que := 'su nombre';
  elsif p_campo = 'fecha_nacimiento' then
    begin v_pedido := jsonb_build_object('fecha', (p_pedido->>'fecha')::date);
    exception when others then raise exception 'Elige la fecha'; end;
    if (v_pedido->>'fecha')::date is null or (v_pedido->>'fecha')::date > current_date
       or (v_pedido->>'fecha')::date < current_date - interval '25 years' then raise exception 'Revisa la fecha'; end if;
    v_actual := pl.birth_date::text; v_que := 'su fecha de nacimiento';
  elsif p_campo = 'categoria' then
    v_pedido := jsonb_build_object('categoria', nullif(btrim(coalesce(p_pedido->>'categoria', '')), ''));
    if v_pedido->>'categoria' is null then raise exception 'Escribe la categoría'; end if;
    if length(v_pedido->>'categoria') > 60 then raise exception 'Máximo 60 letras'; end if;
    v_actual := pl.category; v_que := 'su categoría';
  else raise exception 'Dato desconocido';
  end if;

  insert into app.player_data_change_requests(organization_id, player_id, guardian_id, requested_by_user_id, campo, actual, pedido, nota)
  values (pl.organization_id, p_player_id, g.id, auth.uid(), p_campo, v_actual, v_pedido, nullif(btrim(coalesce(p_nota, '')), ''))
  on conflict (player_id, campo) where status = 'pending'
  do update set pedido = excluded.pedido, nota = excluded.nota, requested_by_user_id = excluded.requested_by_user_id, created_at = now();

  v_nombre := btrim(concat_ws(' ', pl.first_name, pl.last_name));
  perform private.publish_system_announcement(pl.organization_id, 'Corregir datos: ' || v_nombre,
    'La familia de ' || v_nombre || ' pide corregir ' || v_que || '. Apruébalo o recházalo en Invitaciones › Fichas.',
    'role', 'Presidencia', 'ficha_correccion', p_player_id);
  return private.portal_ficha(p_player_id);
end $$;
revoke all on function private.portal_ficha_pedir_cambio(uuid, text, jsonb, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. Club: estado de las fichas (sin datos de salud) y correcciones
-- ---------------------------------------------------------------------------
create or replace function private.ficha_estado(p_player_id uuid)
returns jsonb language sql stable security definer set search_path to 'pg_catalog', 'app', 'private' as $$
  select jsonb_build_object('faltan', cardinality(private.ficha_faltan(pl, f)),
    'estado', case when cardinality(private.ficha_faltan(pl, f)) = 0 then 'completa'
                   when f.empezada_at is not null then 'a_medias' else 'sin_empezar' end)
  from app.players pl left join app.player_fichas f on f.player_id = pl.id where pl.id = p_player_id
$$;
revoke all on function private.ficha_estado(uuid) from public, anon, authenticated;

-- Invitaciones: el mismo resumen de siempre, y en cada hijo cómo va su ficha.
create or replace function public.v2_family_portal_overview(organization_id uuid)
returns jsonb language plpgsql stable security definer
set search_path to 'pg_catalog', 'app', 'private', 'auth'
as $function$
declare v_org uuid := organization_id;
begin
  if not private.can_invite_families(v_org) then raise exception 'Not authorized'; end if;
  return (
    with tutores as (
      select g.id, trim(concat_ws(' ', g.first_name, g.last_name)) as nombre, g.first_name, private.phone10(g.phone) as tel,
             g.user_id, u.last_sign_in_at, coalesce(u.raw_app_meta_data->>'login_username', u.email) as usuario,
             (select jsonb_agg(jsonb_build_object('id', p.id, 'nombre', trim(concat_ws(' ', p.first_name, p.last_name)), 'primerNombre', p.first_name,
                       'categoria', p.category, 'ficha', private.ficha_estado(p.id)) order by p.first_name)
                from app.player_guardians pg join app.players p on p.id = pg.player_id
               where pg.guardian_id = g.id and p.status = 'active') as hijos,
             (select max(i.created_at) from app.family_invites i where i.guardian_id = g.id) as invitada,
             (select max(i.used_at) from app.family_invites i where i.guardian_id = g.id) as aceptada
        from app.guardians g left join auth.users u on u.id = g.user_id
       where g.organization_id = v_org and coalesce(g.status, 'active') <> 'inactive')
    select jsonb_build_object(
      'total', count(*),
      'conCuenta', count(*) filter (where user_id is not null),
      'entraron30', count(*) filter (where last_sign_in_at > now() - interval '30 days'),
      'invitadas', count(*) filter (where invitada is not null and user_id is null),
      'tutores', coalesce(jsonb_agg(jsonb_build_object(
        'id', id, 'nombre', nombre, 'primerNombre', first_name, 'telefono', tel, 'hijos', coalesce(hijos, '[]'::jsonb),
        'tieneCuenta', user_id is not null, 'usuario', case when user_id is not null then usuario end,
        'ultimaEntrada', last_sign_in_at, 'invitada', invitada, 'aceptada', aceptada) order by nombre), '[]'::jsonb),
      'solicitudes', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'playerId', r.player_id,
            'jugador', trim(concat_ws(' ', p.first_name, p.last_name)), 'categoria', p.category, 'campo', r.campo,
            'actual', r.actual, 'pedido', r.pedido, 'nota', r.nota, 'at', r.created_at) order by r.created_at), '[]'::jsonb)
          from app.player_data_change_requests r join app.players p on p.id = r.player_id
         where r.organization_id = v_org and r.status = 'pending'))
    from tutores where hijos is not null);
end $function$;
revoke all on function public.v2_family_portal_overview(uuid) from public, anon;
grant execute on function public.v2_family_portal_overview(uuid) to authenticated;

create or replace function private.resolver_correccion_ficha(p_org uuid, p_id uuid, p_aprobar boolean, p_nota text)
returns jsonb language plpgsql security definer
set search_path to 'pg_catalog', 'app', 'private'
as $$
declare r app.player_data_change_requests; pl app.players;
begin
  if not private.can_invite_families(p_org) then raise exception 'Not authorized'; end if;
  select * into r from app.player_data_change_requests where id = p_id and organization_id = p_org and status = 'pending' for update;
  if r.id is null then raise exception 'Esa solicitud ya se resolvió'; end if;
  select * into pl from app.players where id = r.player_id for update;
  if p_aprobar and r.campo = 'nombre' then
    update app.players set first_name = r.pedido->>'nombre', last_name = r.pedido->>'apellidos', updated_at = now() where id = pl.id;
    insert into app.player_ficha_cambios(organization_id, player_id, campo, antes, despues, origen, por_user_id, guardian_id)
    values (p_org, pl.id, 'nombre', btrim(concat_ws(' ', pl.first_name, pl.last_name)), (r.pedido->>'nombre') || ' ' || (r.pedido->>'apellidos'), 'club_aprobo', auth.uid(), r.guardian_id);
  elsif p_aprobar and r.campo = 'fecha_nacimiento' then
    update app.players set birth_date = (r.pedido->>'fecha')::date, updated_at = now() where id = pl.id;
    insert into app.player_ficha_cambios(organization_id, player_id, campo, antes, despues, origen, por_user_id, guardian_id)
    values (p_org, pl.id, 'birth_date', pl.birth_date::text, r.pedido->>'fecha', 'club_aprobo', auth.uid(), r.guardian_id);
  end if;
  -- La categoría se cambia en la ficha del Tanner (su historial y su fecha);
  -- aquí sólo queda aprobada.
  update app.player_data_change_requests set status = case when p_aprobar then 'approved' else 'rejected' end,
    resolved_by_user_id = auth.uid(), resolved_at = now(), resolution_note = nullif(btrim(coalesce(p_nota, '')), '')
  where id = r.id;
  insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload, actor_user_id)
  values (p_org, 'PlayerDataChangeResolved', 'player', pl.id,
          jsonb_build_object('campo', r.campo, 'aprobada', p_aprobar), auth.uid());
  return jsonb_build_object('ok', true, 'campo', r.campo, 'aprobada', p_aprobar);
end $$;
revoke all on function private.resolver_correccion_ficha(uuid, uuid, boolean, text) from public, anon, authenticated;

-- Historial de la ficha (qué cambió, quién y cuándo), para el club.
create or replace function private.ficha_historial(p_org uuid, p_player_id uuid)
returns jsonb language plpgsql stable security definer
set search_path to 'pg_catalog', 'app', 'private'
as $$
begin
  if not (private.can_invite_families(p_org) or private.has_module_access(p_org, 'players', false)) then raise exception 'Not authorized'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('campo', c.campo, 'antes', c.antes, 'despues', c.despues, 'origen', c.origen,
      'por', private.chat_name(c.por_user_id), 'at', c.created_at) order by c.created_at desc)
    from app.player_ficha_cambios c where c.organization_id = p_org and c.player_id = p_player_id), '[]'::jsonb);
end $$;
revoke all on function private.ficha_historial(uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. Envoltorios
-- ---------------------------------------------------------------------------
create or replace function public.v2_portal_ficha(player_id uuid)
returns jsonb language sql stable security definer set search_path to 'pg_catalog', 'private'
as $$ select private.portal_ficha(player_id) $$;
revoke all on function public.v2_portal_ficha(uuid) from public, anon;
grant execute on function public.v2_portal_ficha(uuid) to authenticated;

create or replace function public.v2_portal_ficha_guardar(player_id uuid, campo text, valor jsonb)
returns jsonb language sql security definer set search_path to 'pg_catalog', 'private'
as $$ select private.portal_ficha_guardar(player_id, campo, valor) $$;
revoke all on function public.v2_portal_ficha_guardar(uuid, text, jsonb) from public, anon;
grant execute on function public.v2_portal_ficha_guardar(uuid, text, jsonb) to authenticated;

create or replace function public.v2_portal_ficha_confirmar(player_id uuid)
returns jsonb language sql security definer set search_path to 'pg_catalog', 'private'
as $$ select private.portal_ficha_confirmar(player_id) $$;
revoke all on function public.v2_portal_ficha_confirmar(uuid) from public, anon;
grant execute on function public.v2_portal_ficha_confirmar(uuid) to authenticated;

create or replace function public.v2_portal_ficha_pedir_cambio(player_id uuid, campo text, pedido jsonb, nota text)
returns jsonb language sql security definer set search_path to 'pg_catalog', 'private'
as $$ select private.portal_ficha_pedir_cambio(player_id, campo, pedido, nota) $$;
revoke all on function public.v2_portal_ficha_pedir_cambio(uuid, text, jsonb, text) from public, anon;
grant execute on function public.v2_portal_ficha_pedir_cambio(uuid, text, jsonb, text) to authenticated;

create or replace function public.v2_resolver_correccion_ficha(organization_id uuid, solicitud_id uuid, aprobar boolean, nota text)
returns jsonb language sql security definer set search_path to 'pg_catalog', 'private'
as $$ select private.resolver_correccion_ficha(organization_id, solicitud_id, aprobar, nota) $$;
revoke all on function public.v2_resolver_correccion_ficha(uuid, uuid, boolean, text) from public, anon;
grant execute on function public.v2_resolver_correccion_ficha(uuid, uuid, boolean, text) to authenticated;

create or replace function public.v2_ficha_historial(organization_id uuid, player_id uuid)
returns jsonb language sql stable security definer set search_path to 'pg_catalog', 'private'
as $$ select private.ficha_historial(organization_id, player_id) $$;
revoke all on function public.v2_ficha_historial(uuid, uuid) from public, anon;
grant execute on function public.v2_ficha_historial(uuid, uuid) to authenticated;
