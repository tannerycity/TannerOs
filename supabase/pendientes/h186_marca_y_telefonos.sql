-- h186 · La marca del vehículo y los teléfonos completos (28/12/2026)
--
-- Presidencia: "es importante también tener la marca del auto... que lo escriban
-- a mano"; y de los teléfonos: "casi siempre son 10". Los gafetes ya guardaban
-- el vehículo (vehicle_desc): sólo cambia la pregunta. Aquí se agrega la marca
-- al pase de muestra y se rechazan los números a medias, que hoy sí pasaban.

-- 1. La marca en el pase de muestra. Vacía sólo en pases sin ella.
alter table app.parking_trial_passes add column vehicle_brand text check (length(vehicle_brand) between 2 and 30);

create function private.vehiculo_de_muestra(t app.parking_trial_passes)
returns text language sql immutable set search_path to '' as $$
  select concat_ws(' · ', initcap(t.vehicle_kind), t.vehicle_brand, t.vehicle_color)
$$;
revoke all on function private.vehiculo_de_muestra(app.parking_trial_passes) from public, anon, authenticated;

-- 2. ¿Es un teléfono completo? México, 10 dígitos (con o sin 52); de otro país,
-- + y su lada, 8 a 15 dígitos.
create function private.telefono_completo(p text)
returns boolean language sql immutable set search_path to '' as $$
  select coalesce(v ~ '^(\+?52)?[0-9]{10}$' or (v ~ '^\+[1-9][0-9]{7,14}$' and v !~ '^\+52'), false)
  from (select regexp_replace(p, '[^0-9+]', '', 'g') v) x
$$;
revoke all on function private.telefono_completo(text) from public, anon, authenticated;

-- El contacto de emergencia que llena la familia también puede ser de otro país.
create or replace function private.ficha_telefono(p text)
returns text language plpgsql immutable set search_path to '' as $$
declare d text := regexp_replace(coalesce(p, ''), '\D', '', 'g');
begin
  if btrim(coalesce(p, '')) like '+%' and d !~ '^52' and private.telefono_completo(p) then return '+' || d; end if;
  if length(d) = 12 and left(d, 2) = '52' then d := right(d, 10);
  elsif length(d) = 13 and left(d, 3) = '521' then d := right(d, 10);
  end if;
  if length(d) <> 10 then raise exception 'El teléfono debe tener 10 dígitos'; end if;
  return d;
end $$;

-- 3. En las funciones que ya existen cambia sólo ese renglón. Si alguna no es
-- la que se revisó, esto se detiene sin tocar nada.
do $$
declare c record; d text;
begin
  for c in select * from (values
    ('private.trial_parking_state(uuid,timestamptz)', 'initcap(t.vehicle_kind) || '' · '' || t.vehicle_color', 'private.vehiculo_de_muestra(t)'),
    ('public.v2_prospect_fichas(uuid)', 'initcap(t.vehicle_kind) || '' · '' || t.vehicle_color', 'private.vehiculo_de_muestra(t)'),
    ('private.public_apply_staff(text,jsonb)', 'v_phone !~ ''^\+?[0-9]{8,15}$''', 'not private.telefono_completo(v_phone)'),
    ('private.public_scholarship_request(text,jsonb)', 'v_phone !~ ''^\+?[0-9]{8,15}$''', 'not private.telefono_completo(v_phone)'),
    ('private.quick_add_staff(uuid,text,text,text)', 'v_phone !~ ''^\+?[0-9]{8,15}$''', 'not private.telefono_completo(v_phone)')
  ) x(f, antes, ahora) loop
    d := pg_get_functiondef(c.f::regprocedure);
    if (length(d) - length(replace(d, c.antes, ''))) <> length(c.antes) then raise exception 'h186: % no es la función esperada', c.f; end if;
    execute replace(d, c.antes, c.ahora);
  end loop;
end $$;

-- 4. La familia manda la marca. Con valor por omisión: una página abierta desde
-- antes del cambio sigue pudiendo pedir su pase.
drop function public.v2_public_pase_muestra(text, uuid, text, text, text);
create function public.v2_public_pase_muestra(club_key text, prospect_id uuid, plate text, kind text, color text, brand text default null)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_org uuid := private.public_organization(club_key); p app.prospects; t app.parking_trial_passes;
  v_plate text := upper(btrim(coalesce(plate, ''))); v_norm text := app.normalize_plate(plate); v_tel text;
  v_color text := left(btrim(regexp_replace(coalesce(color, ''), '\s+', ' ', 'g')), 30);
  v_brand text := nullif(left(btrim(regexp_replace(coalesce(brand, ''), '\s+', ' ', 'g')), 30), '');
begin
  perform private.enforce_public_rate_limit('pase_muestra', 30, interval '1 hour');
  if not exists (select 1 from public.organizations o where o.id = v_org and o.slug = 'tannery-city-fc') then raise exception 'Club unavailable'; end if;
  if v_norm is null or length(v_norm) not between 5 and 12 or length(v_plate) > 15 then raise exception 'Plate not valid'; end if;
  if coalesce(kind, '') not in ('coche', 'moto') or length(v_color) < 3 or length(v_brand) < 2 then raise exception 'Vehicle not valid'; end if;
  select * into p from app.prospects x
   where x.id = v2_public_pase_muestra.prospect_id and x.organization_id = v_org and x.source = 'public_form'
     and x.archived_at is null and x.created_at >= now() - interval '1 hour' and coalesce(x.purpose, '') !~* 'visor|informaci';
  if p.id is null then raise exception 'Prospect not available'; end if;
  v_tel := nullif(right(regexp_replace(coalesce(p.phone, ''), '\D', '', 'g'), 10), '');
  -- Dos registros al mismo tiempo con la misma placa: uno espera al otro.
  perform pg_advisory_xact_lock(hashtextextended('pase_muestra:' || v_org::text, 0));

  select * into t from app.parking_trial_passes x where x.prospect_id = p.id;
  if t.id is null then
    -- Un pase archivado que nunca se usó no cuenta.
    select x.* into t from app.parking_trial_passes x join app.prospects y on y.id = x.prospect_id
     where x.organization_id = v_org and (x.plate_norm = v_norm or x.phone_norm = v_tel)
       and (y.archived_at is null or exists (select 1 from app.parking_trial_entries e where e.pass_id = x.id))
     order by (x.plate_norm = v_norm and x.phone_norm is not distinct from v_tel) desc, x.created_at desc limit 1;
    if t.id is null then
      insert into app.parking_trial_passes(organization_id, prospect_id, vehicle_plate, plate_norm, phone_norm, vehicle_kind, vehicle_color, vehicle_brand)
      values (v_org, p.id, v_plate, v_norm, v_tel, kind, v_color, v_brand) returning * into t;
      perform private.notify_trial_pass(t.id);
    elsif t.plate_norm = v_norm and t.phone_norm is not distinct from v_tel and t.created_at > now() - interval '1 day' then
      -- Hermanos el mismo día, mismo coche: un solo pase, con los días del que viene más.
      if private.trial_days_allowed(v_org, p.category_interest, p.birth_date) >
         (select private.trial_days_allowed(v_org, y.category_interest, y.birth_date) from app.prospects y where y.id = t.prospect_id) then
        update app.parking_trial_passes x set prospect_id = p.id where x.id = t.id returning * into t;
      end if;
    else
      return jsonb_build_object('estado', 'ya_tuvo');
    end if;
  end if;
  return (private.trial_parking_state(t.id) - 'pase' - 'entro') || jsonb_build_object('token', t.verify_token);
end $$;
revoke all on function public.v2_public_pase_muestra(text, uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function public.v2_public_pase_muestra(text, uuid, text, text, text, text) to anon, authenticated, service_role;
notify pgrst, 'reload schema';
