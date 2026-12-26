-- h164 · Avisar a los profes, a Dirección deportiva y a Presidencia cuando un
-- niño se registra y viene a su clase (24/12/2026)
--
-- Presidencia: "que le pueda aparecer a los profesores una alerta, también a
-- dirección deportiva y a presidencia, de que un niño se inscribió... y que
-- vean las fotos para que vean quién va a venir a su clase".
--
--   trial_category     su grupo real: la categoría que eligió la familia si
--                      existe; si no (T8, "Por definir"), la de su edad.
--   notify_new_trial   un aviso por persona, una sola vez por registro.
--   my_trials          quién viene, para quien mira: el profe sólo su
--                      categoría; Presidencia y Dirección deportiva, todas.
--   v2_upcoming_trials la tarjeta de Inicio. Sin teléfono, tutor ni correo.
--   La foto: un profe sólo puede abrir la de quien viene a su categoría, y
--   sólo mientras esté por venir.

create or replace function private.trial_category(p_organization_id uuid, p_interest text, p_birth date)
returns uuid language sql stable security definer set search_path = '' as $$
  select c.id from app.categories c
  where c.organization_id = p_organization_id and c.status = 'active'
    and (c.name = p_interest
         or extract(year from age((now() at time zone 'America/Mexico_City')::date, p_birth)) between c.min_age and c.max_age)
  order by (c.name = p_interest) desc nulls last, c.sort_order nulls last limit 1
$$;

create or replace function private.notify_new_trial(p_organization_id uuid, p_prospect_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare p app.prospects%rowtype; v_cat uuid; v_cat_name text; v_nombre text; v_dia date; v_clase boolean; v_titulo text; v_texto text; v_user uuid; v_edad int;
  v_dias text[] := array['lunes','martes','miércoles','jueves','viernes','sábado','domingo'];
  v_meses text[] := array['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
begin
  update app.prospects x
     set metadata = jsonb_set(x.metadata, '{ficha,notifiedAt}', to_jsonb(now()))
   where x.id = p_prospect_id and x.organization_id = p_organization_id
     and x.metadata ? 'ficha' and not (x.metadata->'ficha' ? 'notifiedAt')
  returning x.* into p;
  if not found then return; end if;

  v_cat := private.trial_category(p_organization_id, p.category_interest, p.birth_date);
  select c.name into v_cat_name from app.categories c where c.id = v_cat;
  v_dia := (p.metadata->'ficha'->>'firstClassOn')::date;
  v_clase := coalesce(p.purpose, '') !~* 'visor|informaci';
  v_nombre := left(split_part(btrim(p.first_name), ' ', 1), 30);
  v_edad := extract(year from age((now() at time zone 'America/Mexico_City')::date, p.birth_date));
  v_titulo := case when v_clase then 'Viene un niño nuevo' || coalesce(' a ' || v_cat_name, '') || ': ' || v_nombre
                   else 'Nuevo registro: ' || v_nombre || ' (' || p.purpose || ')' end;
  v_texto := v_nombre || ' tiene ' || v_edad || case when v_edad = 1 then ' año' else ' años' end
    || case p.registration_type when 'goalkeeper' then ' y es portero' when 'player' then ' y es jugador' else '' end || '. '
    || case when not v_clase then 'Está en Fichajes.'
            when v_dia is null then 'Todavía no elige día. Su foto está en Inicio.'
            else 'Pidió venir el ' || v_dias[extract(isodow from v_dia)::int] || ' ' || extract(day from v_dia)::int || ' de ' || v_meses[extract(month from v_dia)::int] || '. Su foto está en Inicio.' end;

  for v_user in
    select distinct m.user_id from public.organization_memberships m
    where m.organization_id = p_organization_id and m.active
      and (m.role in ('Presidencia', 'Dirección deportiva')
           or (v_clase and exists (select 1 from app.category_staff_assignments a
                 where a.organization_id = p_organization_id and a.category_id = v_cat and a.user_id = m.user_id)))
  loop
    insert into app.announcements(organization_id, title, body, source, source_id, audience_type, audience_value, expires_at)
    values (p_organization_id, v_titulo, v_texto, case when v_clase then 'registro' else 'prospect_new' end, p.id, 'user', v_user::text, now() + interval '14 days');
    perform private.notify_push(p_organization_id, v_titulo, v_texto, 'user', v_user::text, case when v_clase then '/#vienen' else '/prospectos/' end);
  end loop;
exception when others then
  -- Avisar nunca tumba el registro de una familia.
  raise warning 'notify_new_trial: %', sqlerrm;
end $$;

create or replace function private.my_trials(p_organization_id uuid)
returns table(prospect_id uuid, category_id uuid, class_on date, confirmed boolean)
language sql stable security definer set search_path = '' as $$
  with yo as (
    select m.user_id, m.role in ('Presidencia', 'Dirección deportiva') as todas
    from public.organization_memberships m
    where m.organization_id = p_organization_id and m.user_id = (select auth.uid()) and m.active
      and private.is_active_member(p_organization_id)
  ), hoy as (select (now() at time zone 'America/Mexico_City')::date d), v as (
    select p.id, p.created_at, private.trial_category(p.organization_id, p.category_interest, p.birth_date) cat,
      -- Si el club ya agendó la clase en Fichajes, ésa manda sobre la que pidió la familia.
      coalesce(case when p.status = 'trial_scheduled' then (p.next_action_at at time zone 'America/Mexico_City')::date end,
               (p.metadata->'ficha'->>'firstClassOn')::date) dia,
      p.status = 'trial_scheduled' and p.next_action_at is not null conf
    from app.prospects p
    where p.organization_id = p_organization_id and p.archived_at is null and p.metadata ? 'ficha'
      and p.status in ('new', 'contacted', 'trial_scheduled') and coalesce(p.purpose, '') !~* 'visor|informaci'
  )
  select v.id, v.cat, v.dia, v.conf from v, yo, hoy
  where (v.dia >= hoy.d or (v.dia is null and v.created_at > now() - interval '7 days'))
    and (yo.todas or exists (select 1 from app.category_staff_assignments a
          where a.organization_id = p_organization_id and a.category_id = v.cat and a.user_id = yo.user_id))
$$;

create or replace function public.v2_upcoming_trials(organization_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_active_member(v2_upcoming_trials.organization_id) then raise exception 'Not authorized'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'firstName', p.first_name, 'lastName', p.last_name,
      'birthDate', p.birth_date, 'category', c.name, 'interest', p.category_interest, 'type', p.registration_type, 'foot', p.dominant_foot,
      'classOn', t.class_on, 'confirmed', t.confirmed, 'photoPath', p.photo_path, 'photoThumbPath', p.photo_thumb_path)
      order by t.class_on nulls last, p.created_at)
    from private.my_trials(v2_upcoming_trials.organization_id) t
    join app.prospects p on p.id = t.prospect_id left join app.categories c on c.id = t.category_id), '[]'::jsonb);
end $$;

create or replace function private.is_my_trial_photo(p_organization_id uuid, p_name text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  return exists (select 1 from private.my_trials(p_organization_id) t where t.prospect_id = split_part(p_name, '/', 4)::uuid);
exception when others then return false;
end $$;
create policy tanneros_prospect_photos_read_as_coach on storage.objects for select to authenticated
  using (bucket_id = 'tanneros-prospect-photos' and private.storage_org_id(name) is not null
         and private.storage_module_code(name) = 'prospects' and private.is_my_trial_photo(private.storage_org_id(name), name));

-- La misma de h163, más el aviso al final (la foto ya subió para entonces).
create or replace function public.v2_public_ficha(club_key text, prospect_id uuid, first_class_on date default null)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_org uuid := private.public_organization(club_key); v_hoy date := (now() at time zone 'America/Mexico_City')::date;
begin
  perform private.enforce_public_rate_limit('prospect_ficha', 30, interval '1 hour');
  if v_org is null then raise exception 'Club unavailable'; end if;
  -- Del domingo (mañana es lunes) al lunes (faltan 9 días para el miércoles).
  -- El 0 es quien abrió el domingo y mandó pasada la medianoche.
  if first_class_on is not null and (extract(isodow from first_class_on) > 3 or first_class_on - v_hoy not between 0 and 9)
    then raise exception 'Day not available'; end if;
  update app.prospects p
     set metadata = coalesce(p.metadata, '{}'::jsonb) || jsonb_build_object('ficha',
           coalesce(p.metadata->'ficha', '{}'::jsonb) || jsonb_build_object('firstClassOn', first_class_on))
   where p.id = v2_public_ficha.prospect_id and p.organization_id = v_org and p.source = 'public_form'
     and p.archived_at is null and p.created_at >= now() - interval '1 hour';
  if not found then raise exception 'Prospect not available'; end if;
  perform private.notify_new_trial(v_org, v2_public_ficha.prospect_id);
  return true;
end $$;

revoke all on function private.trial_category(uuid, text, date), private.notify_new_trial(uuid, uuid), private.my_trials(uuid),
  private.is_my_trial_photo(uuid, text), public.v2_upcoming_trials(uuid) from public, anon, authenticated;
grant execute on function private.is_my_trial_photo(uuid, text), public.v2_upcoming_trials(uuid) to authenticated, service_role;
notify pgrst, 'reload schema';
;
