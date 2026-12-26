-- h125 · Permisos de imagen por uso (P0-b de Mi Carrera Tanner, 14/12/2026)
--
-- Antes: un solo sí/no (players.image_consent). Ahora la familia decide 4
-- usos por separado, como pide el borrador revisado por Mich
-- (docs/mi-carrera-texto-imagen-borrador.md):
--   club           Dentro del club: credencial, avisos, álbum para familias
--   redes          Redes, transmisiones de partidos y página del club
--   publicidad     Publicidad del club (anuncios pagados)
--   patrocinadores Patrocinadores del club
--
-- players.image_consent SIGUE siendo la llave que usan Fotos y la lista de
-- no publicables: queda igual a la respuesta de "redes". Así nada de lo que
-- ya funciona cambia de significado.
--
-- Migración de lo que ya contestaron (decisión de Mich):
--   dijo sí  -> sí en club, redes y publicidad; patrocinadores se le pregunta.
--   dijo no  -> no en los 4; no se le vuelve a preguntar.
--   nunca    -> nada guardado: se le preguntan los 4.
--
-- Si una familia cambia un uso de sí a no, se avisa a Marketing y a
-- Presidencia: tienen 7 días para retirar el material de los canales del club.

create table if not exists app.player_image_permissions (
  organization_id uuid not null,
  player_id uuid not null references app.players(id) on delete cascade,
  uso text not null check (uso in ('club','redes','publicidad','patrocinadores')),
  decision text not null check (decision in ('si','no')),
  decided_at timestamptz not null default now(),
  decided_by_user_id uuid,
  guardian_id uuid,
  texto_version int not null default 2,
  origen text not null check (origen in ('portal','migrado_v1','club')),
  primary key (player_id, uso)
);
alter table app.player_image_permissions enable row level security;
revoke all on app.player_image_permissions from public, anon, authenticated;

-- Semilla con lo que ya contestaron (todas las organizaciones, misma regla).
insert into app.player_image_permissions(organization_id, player_id, uso, decision, decided_at, origen, texto_version)
select p.organization_id, p.id, u.uso,
       case when e.estado = 'autoriza' then 'si' else 'no' end,
       coalesce(p.image_consent_at, p.updated_at, now()), 'migrado_v1', 1
from app.players p
cross join lateral (select private.estado_de_imagen(p.image_consent, p.data_consent, p.privacy_notice_version) estado) e
cross join (values ('club'),('redes'),('publicidad'),('patrocinadores')) u(uso)
where e.estado in ('autoriza','no_autoriza')
  and not (e.estado = 'autoriza' and u.uso = 'patrocinadores')
on conflict (player_id, uso) do nothing;

-- Lo que ve la familia: una fila por uso, con su respuesta o null si falta.
create or replace function private.imagen_por_uso(p_player_id uuid)
returns jsonb
language sql stable security definer
set search_path to 'pg_catalog', 'app', 'private'
as $$
  select jsonb_build_object(
    'usos', jsonb_agg(jsonb_build_object(
        'uso', u.uso, 'decision', ip.decision, 'decided_at', ip.decided_at)
        order by u.orden),
    'pendientes', coalesce(jsonb_agg(u.uso order by u.orden) filter (where ip.decision is null), '[]'::jsonb))
  from (values ('club',1),('redes',2),('publicidad',3),('patrocinadores',4)) u(uso, orden)
  left join app.player_image_permissions ip on ip.player_id = p_player_id and ip.uso = u.uso
$$;
revoke all on function private.imagen_por_uso(uuid) from public, anon, authenticated;

-- Guardar: recibe {"club":true,"redes":false,...}; puede traer sólo algunos.
create or replace function private.portal_decide_image_permissions(p_player_id uuid, p_decisiones jsonb)
returns jsonb
language plpgsql security definer
set search_path to 'pg_catalog', 'app', 'private'
as $$
declare g app.guardians; pl app.players; d app.consent_documents;
  k text; v jsonb; v_antes text; v_nueva text; v_retirados text[] := '{}';
  v_redes text; v_alguno_si boolean; v_nombre text;
  etiqueta constant jsonb := '{"club":"dentro del club","redes":"redes, transmisiones y página","publicidad":"publicidad del club","patrocinadores":"patrocinadores del club"}';
begin
  if not private.portal_owns_player(p_player_id) then raise exception 'Not authorized'; end if;
  if p_decisiones is null or jsonb_typeof(p_decisiones) <> 'object' or p_decisiones = '{}'::jsonb then
    raise exception 'Elige sí o no en cada uso';
  end if;
  select * into g from private.portal_guardian();
  select * into pl from app.players where id = p_player_id and organization_id = g.organization_id;
  if pl.id is null then raise exception 'Not authorized'; end if;

  for k, v in select * from jsonb_each(p_decisiones) loop
    if k not in ('club','redes','publicidad','patrocinadores') then raise exception 'Uso desconocido: %', k; end if;
    if jsonb_typeof(v) <> 'boolean' then raise exception 'Elige sí o no en cada uso'; end if;
    v_nueva := case when v::text = 'true' then 'si' else 'no' end;
    select decision into v_antes from app.player_image_permissions where player_id = p_player_id and uso = k;
    if v_antes is distinct from v_nueva then
      insert into app.player_image_permissions(organization_id, player_id, uso, decision, decided_at, decided_by_user_id, guardian_id, origen)
      values (g.organization_id, p_player_id, k, v_nueva, now(), auth.uid(), g.id, 'portal')
      on conflict (player_id, uso) do update set decision = excluded.decision, decided_at = now(),
        decided_by_user_id = excluded.decided_by_user_id, guardian_id = excluded.guardian_id,
        origen = 'portal', texto_version = 2;
      insert into app.domain_events(organization_id,event_type,aggregate_type,aggregate_id,payload,actor_user_id)
      values (g.organization_id,'ImagePermissionDecided','player',p_player_id,
              jsonb_build_object('uso',k,'antes',v_antes,'despues',v_nueva,'texto_version',2,'origen','portal_familias'), auth.uid());
      if v_antes = 'si' and v_nueva = 'no' then v_retirados := v_retirados || (etiqueta->>k); end if;
    end if;
  end loop;

  -- players.image_consent = respuesta de "redes" (la llave de Fotos y redes).
  select decision into v_redes from app.player_image_permissions where player_id = p_player_id and uso = 'redes';
  select bool_or(decision = 'si') into v_alguno_si from app.player_image_permissions where player_id = p_player_id;
  select * into d from app.consent_documents where organization_id = g.organization_id and code = 'uso_de_imagen' and active;
  if v_redes is not null then
    perform set_config('tanner.imagen_por_uso', 'on', true);
    update app.players set
      image_consent = (v_redes = 'si'),
      image_consent_at = case when v_redes = 'si' then coalesce(image_consent_at, now()) else null end,
      privacy_notice_version = coalesce(nullif(trim(privacy_notice_version),''),
                               case when d.id is null then 'portal' else 'uso_de_imagen v'||d.version end),
      updated_at = now()
    where id = p_player_id;
  end if;
  if d.id is not null then
    insert into app.consent_acceptances(organization_id,document_id,document_version,player_id,guardian_id,accepted_by_user_id,decision)
    values (g.organization_id, d.id, d.version, p_player_id, g.id, auth.uid(),
            case when coalesce(v_alguno_si,false) then 'accepted' else 'declined' end)
    on conflict (document_id, document_version, player_id) do update
      set decision = excluded.decision, guardian_id = excluded.guardian_id,
          accepted_by_user_id = excluded.accepted_by_user_id, accepted_at = now();
  end if;

  -- Retiro: aviso a Marketing y Presidencia, 7 días. Sin datos de contacto.
  if array_length(v_retirados, 1) > 0 then
    v_nombre := trim(coalesce(pl.first_name,'')||' '||coalesce(pl.last_name,''));
    perform private.publish_system_announcement(g.organization_id,
      'Retirar fotos: '||v_nombre,
      'La familia de '||v_nombre||' (' || coalesce(pl.category,'sin categoría') || ') ya no autoriza: '
        || array_to_string(v_retirados, ', ') || '. Retiren su material de esos canales antes del '
        || to_char((now() at time zone 'America/Mexico_City')::date + 7, 'DD/MM/YYYY') || '.',
      'role', r.rol, 'imagen_retiro', p_player_id)
    from (values ('Marketing'),('Presidencia')) r(rol);
  end if;

  return jsonb_build_object('ok', true, 'permisos', private.imagen_por_uso(p_player_id));
end $$;
revoke all on function private.portal_decide_image_permissions(uuid, jsonb) from public, anon, authenticated;

create or replace function public.v2_portal_decide_image_permissions(player_id uuid, decisiones jsonb)
returns jsonb language sql security definer
set search_path to 'pg_catalog', 'private'
as $$ select private.portal_decide_image_permissions(player_id, decisiones) $$;
revoke all on function public.v2_portal_decide_image_permissions(uuid, jsonb) from public, anon;
grant execute on function public.v2_portal_decide_image_permissions(uuid, jsonb) to authenticated;

-- El botón viejo (sí/no) sigue sirviendo a quien tenga el portal en caché:
-- sí = club, redes y publicidad; no = los 4.
create or replace function private.portal_decide_image_consent(p_player_id uuid, p_authorize boolean)
returns jsonb
language plpgsql security definer
set search_path to 'pg_catalog', 'app', 'private'
as $$
declare r jsonb;
begin
  if p_authorize is null then raise exception 'Hay que decir si o no, no dejarlo a medias'; end if;
  r := private.portal_decide_image_permissions(p_player_id,
         case when p_authorize then '{"club":true,"redes":true,"publicidad":true}'::jsonb
              else '{"club":false,"redes":false,"publicidad":false,"patrocinadores":false}'::jsonb end);
  return jsonb_build_object('ok',true,'image_consent',p_authorize);
end $$;

-- Si el club cambia el permiso desde el expediente (sí/no general), se
-- refleja en los usos con la misma regla de la migración.
create or replace function private.imagen_por_uso_desde_expediente()
returns trigger
language plpgsql security definer
set search_path to 'pg_catalog', 'app', 'private'
as $$
begin
  if current_setting('tanner.imagen_por_uso', true) = 'on' then return new; end if;
  if new.image_consent is true then
    insert into app.player_image_permissions(organization_id, player_id, uso, decision, decided_by_user_id, origen)
    select new.organization_id, new.id, u, 'si', auth.uid(), 'club' from unnest(array['club','redes','publicidad']) u
    on conflict (player_id, uso) do update set decision='si', decided_at=now(), decided_by_user_id=excluded.decided_by_user_id, origen='club';
  elsif private.estado_de_imagen(new.image_consent, new.data_consent, new.privacy_notice_version) = 'no_autoriza' then
    insert into app.player_image_permissions(organization_id, player_id, uso, decision, decided_by_user_id, origen)
    select new.organization_id, new.id, u, 'no', auth.uid(), 'club' from unnest(array['club','redes','publicidad','patrocinadores']) u
    on conflict (player_id, uso) do update set decision='no', decided_at=now(), decided_by_user_id=excluded.decided_by_user_id, origen='club';
  end if;
  return new;
end $$;
revoke all on function private.imagen_por_uso_desde_expediente() from public, anon, authenticated;
drop trigger if exists imagen_por_uso_desde_expediente on app.players;
create trigger imagen_por_uso_desde_expediente
  after update of image_consent on app.players
  for each row when (old.image_consent is distinct from new.image_consent)
  execute function private.imagen_por_uso_desde_expediente();

-- El portal recibe los 4 usos junto con sus papeles.
create or replace function private.portal_paperwork(p_player_id uuid)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'pg_catalog', 'app', 'private'
as $function$
declare g app.guardians; v jsonb; pl app.players;
begin
  if not private.portal_owns_player(p_player_id) then raise exception 'Not authorized'; end if;
  select * into g from private.portal_guardian();
  select * into pl from app.players where id = p_player_id;

  select jsonb_build_object(
    'consents', coalesce((
      select jsonb_agg(jsonb_build_object(
        'code', d.code, 'title', d.title, 'body', d.body,
        'version', d.version, 'required', d.required,
        'accepted_at', a.accepted_at,
        'decision', a.decision,
        'accepted_version', a.document_version,
        'outdated', (a.id is not null and a.document_version < d.version))
        order by d.required desc, d.title)
      from app.consent_documents d
      left join app.consent_acceptances a
        on a.document_id = d.id and a.player_id = p_player_id
       and a.document_version = d.version
      where d.organization_id = g.organization_id and d.active), '[]'::jsonb),
    'image_consent', jsonb_build_object(
      'status', private.estado_de_imagen(pl.image_consent, pl.data_consent, pl.privacy_notice_version),
      'authorized', coalesce(pl.image_consent, false),
      'decided_at', pl.image_consent_at,
      'notice_version', pl.privacy_notice_version),
    'image_permissions', private.imagen_por_uso(p_player_id),
    'documents', coalesce((
      select jsonb_agg(jsonb_build_object('type', s.document_type, 'received', s.received)
        order by s.document_type)
      from app.player_document_status s where s.player_id = p_player_id), '[]'::jsonb),
    'benefit', (
      select jsonb_build_object(
        'has', true, 'type', b.benefit_type,
        'percentage', b.percentage, 'amount', coalesce(b.override_amount, b.fixed_amount),
        'since', b.starts_on, 'until', b.ends_on)
      from app.player_benefits b
      where b.player_id = p_player_id and b.active
        and (b.ends_on is null or b.ends_on >= current_date)
      order by b.priority nulls last limit 1),
    'benefit_requests', coalesce((
      select jsonb_agg(jsonb_build_object(
        'programSlug', r.program_slug, 'status', r.status, 'reason', r.reason,
        'nominationDetail', r.nomination_detail,
        'requestedAt', r.requested_at, 'resolvedAt', r.resolved_at, 'note', r.resolution_note)
        order by r.requested_at desc)
      from app.benefit_requests r where r.player_id = p_player_id), '[]'::jsonb),
    'benefit_request', (
      select jsonb_build_object(
        'status', r.status, 'reason', r.reason,
        'requested_at', r.requested_at, 'resolved_at', r.resolved_at,
        'note', r.resolution_note)
      from app.benefit_requests r
      where r.player_id = p_player_id
      order by r.requested_at desc limit 1)
  ) into v;
  return v;
end $function$;;
