-- h188 · Tarjeta Familia: el escáner del negocio (28/12/2026).
--
-- Presidencia: "decirle al patrocinador: tienes esta liga, la escaneas y
-- automáticamente se le quita... como hacemos con la caseta... o le damos una
-- página para ver". Cada marca tiene una liga privada: abre su escáner y sus
-- números. La clave de 6 dígitos queda de respaldo. Además, el negocio puede decir
-- si es cliente nuevo: es el dato con el que un patrocinio se renueva.

alter table app.card_partner_keys add column token text not null unique default translate(encode(extensions.gen_random_bytes(18), 'base64'), '+/=', '-_');
alter table app.card_uses add column is_new boolean;

-- La liga o la clave de 6 dígitos, sólo dentro del club de esa tarjeta.
create or replace function private.marca_de_clave(p_org uuid, p_clave text) returns uuid language sql stable security definer set search_path to '' as $$
  select k.sponsor_id from app.card_partner_keys k join app.sponsors s on s.id = k.sponsor_id and s.removed_at is null and s.archived_at is null
   where (p_org is null or k.organization_id = p_org) and (k.token = p_clave or (p_org is not null and k.pin = p_clave)) limit 1
$$;

-- Cambios chicos a funciones que ya existen. Si el texto no coincide, no se aplica nada.
do $m$
declare v text; c record;
begin
  for c in select * from (values
    ('private.clave_de_marca(uuid,uuid)', 'set pin = excluded.pin, created_at = now()', 'set pin = excluded.pin, token = excluded.token, created_at = now()'),
    ('public.v2_tarjetas(uuid)', '''pin'', k.pin)', '''pin'', k.pin, ''token'', k.token)'),
    ('public.v2_tarjetas(uuid)', '''cardId'', u.card_id,', '''cardId'', u.card_id, ''isNew'', u.is_new,'),
    ('public.v2_tarjeta_usos_marca(uuid,uuid)', '''familias'', x.f)', '''familias'', x.f, ''nuevos'', x.nu)'),
    ('public.v2_tarjeta_usos_marca(uuid,uuid)', 'count(distinct u.card_id) f from', 'count(distinct u.card_id) f, count(*) filter (where u.is_new) nu from'),
    ('public.v2_public_tarjeta_negocio(text,text,uuid)', 'if c.fails >= 10 and', 'if v2_public_tarjeta_negocio.pin ~ ''^.{0,19}$'' and c.fails >= 10 and'),
    ('public.v2_public_tarjeta_negocio(text,text,uuid)', E'select k.sponsor_id into v_s from app.card_partner_keys k join app.sponsors s on s.id = k.sponsor_id and s.removed_at is null and s.archived_at is null\n    where k.organization_id = c.organization_id and k.pin = v2_public_tarjeta_negocio.pin;', 'v_s := private.marca_de_clave(c.organization_id, v2_public_tarjeta_negocio.pin);'),
    ('public.v2_public_tarjeta_negocio(text,text,uuid)', 'r := r || jsonb_build_object(''registro'', ''limite'');', 'r := r || jsonb_build_object(''registro'', ''limite'', ''ultimo'', (select max(u.used_at) from app.card_uses u where u.benefit_id = b.id and u.voided_at is null and u.card_id in (select private.tarjetas_de_familia(c.id))));'),
    ('public.v2_public_tarjeta_negocio(text,text,uuid)', E'end if;\n    end if;\n  end if;\n  return r', E'end if;\n    end if;\n    if r->>''registro'' = ''ok'' then r := r || jsonb_build_object(''uso'', (select u.id from app.card_uses u where u.card_id = c.id and u.benefit_id = b.id and u.voided_at is null order by u.used_at desc limit 1)); end if;\n  end if;\n  return r')
  ) t(f, antes, despues) loop
    v := pg_get_functiondef(c.f::regprocedure);
    if (length(v) - length(replace(v, c.antes, ''))) / length(c.antes) <> 1 then raise exception 'h188: no coincide % · %', c.f, c.antes; end if;
    execute replace(v, c.antes, c.despues);
  end loop;
end $m$;

-- La página del negocio: sus beneficios y sus últimos usos. De la familia sólo
-- sale el nombre de pila y el folio, lo mismo que ve al escanear.
create or replace function public.v2_public_negocio(token text) returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare v_s app.sponsors; v_marca jsonb; v_mes timestamptz := date_trunc('month', now() at time zone 'America/Mexico_City') at time zone 'America/Mexico_City';
begin
  if coalesce(v2_public_negocio.token, '') !~ '^[A-Za-z0-9_-]{20,40}$' then return jsonb_build_object('estado', 'no_valida'); end if;
  select * into v_s from app.sponsors s where s.id = private.marca_de_clave(null, v2_public_negocio.token);
  v_marca := private.normalized_branding(v_s.organization_id);
  if v_s.id is null or v_marca is null then return jsonb_build_object('estado', 'no_valida'); end if;
  return jsonb_build_object('estado', 'ok', 'marca', v_marca, 'club', v_marca->>'organizationName', 'negocio', v_s.name,
    'mes', (select jsonb_build_object('usos', count(*), 'familias', count(distinct u.card_id), 'nuevos', count(*) filter (where u.is_new)) from app.card_uses u where u.sponsor_id = v_s.id and u.voided_at is null and u.used_at >= v_mes),
    'beneficios', coalesce((select jsonb_agg(jsonb_build_object('titulo', b.title, 'tipo', b.kind, 'condiciones', b.conditions, 'limite', b.monthly_limit, 'periodo', b.limit_period, 'hasta', b.ends_on, 'total', b.total_limit, 'quedan', private.beneficio_quedan(b),
        'usos', (select count(*) from app.card_uses u where u.benefit_id = b.id and u.voided_at is null)) order by b.created_at)
      from app.card_benefits b where b.sponsor_id = v_s.id and private.beneficio_vigente(b)), '[]'::jsonb),
    'usos', coalesce((select jsonb_agg(jsonb_build_object('fecha', x.used_at, 'titulo', x.benefit_title, 'nombre', split_part(btrim(g.first_name), ' ', 1), 'folio', private.tarjeta_folio(c.folio)) order by x.used_at desc)
      from (select * from app.card_uses u where u.sponsor_id = v_s.id and u.voided_at is null order by u.used_at desc limit 20) x join app.family_cards c on c.id = x.card_id join app.guardians g on g.id = c.guardian_id), '[]'::jsonb));
end $$;

-- Después de registrar: deshacerlo (15 minutos) o decir si es cliente nuevo.
create or replace function public.v2_public_negocio_uso(token text, use_id uuid, accion text) returns boolean language plpgsql security definer set search_path to '' as $$
declare v_s uuid; v_org uuid;
begin
  select u.organization_id into v_org from app.card_uses u where u.id = v2_public_negocio_uso.use_id;
  v_s := private.marca_de_clave(v_org, v2_public_negocio_uso.token);
  if v_org is null or v_s is null or v2_public_negocio_uso.accion not in ('deshace', 'nuevo', 'ya_venia') then return false; end if;
  update app.card_uses u set
      voided_at = case when v2_public_negocio_uso.accion = 'deshace' then now() end,
      void_reason = case when v2_public_negocio_uso.accion = 'deshace' then 'Lo deshizo el negocio' end,
      is_new = case v2_public_negocio_uso.accion when 'nuevo' then true when 'ya_venia' then false else u.is_new end
    where u.id = v2_public_negocio_uso.use_id and u.sponsor_id = v_s and u.voided_at is null and u.registered_by is null and u.used_at > now() - interval '15 minutes';
  return found;
end $$;

revoke all on function private.marca_de_clave(uuid,text) from public, anon, authenticated;
revoke all on function public.v2_public_negocio(text), public.v2_public_negocio_uso(text,uuid,text) from public;
grant execute on function public.v2_public_negocio(text), public.v2_public_negocio_uso(text,uuid,text) to anon, authenticated;
