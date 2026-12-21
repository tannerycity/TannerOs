-- h137 · Visorías: crear la siguiente y cerrar decidiendo niño por niño (21/12/2026).
-- Presidencia: "en visorías sólo puedo hacer una... si pienso hacer otra, cómo
-- lo haría... y los niños que se registraron, cómo los mando a Fichajes y
-- luego a Tanners". Decisiones: lo hacen Presidencia y Dirección deportiva;
-- "Fichar" sólo los pasa a Tanner, el pago va por separado.
--
--   1. private.visoria_es_mando: Presidencia o Dirección deportiva.
--   2. v2_visoria_create: nueva visoría con su propia liga (?c=<slug>). Copia
--      los datos legales de la anterior; las aprobaciones y el seguro se
--      vuelven a revisar (es otro evento, otra huella).
--   3. v2_visoria_close: también la termina Dirección deportiva.
--   4. v2_public_visoria: sin slug abre la visoría abierta más reciente, así
--      /visoria nunca apunta a una vieja.
--   5. Fichar: el alta a Tanner se separa de su candado
--      (private.convert_prospect_core) para que Dirección deportiva pueda
--      fichar desde la visoría sin abrirle todo Fichajes. Mismo código, mismas
--      validaciones; command_convert_prospect_to_player sigue igual por fuera.
--   6. v2_visoria_cierre: la lista para decidir (llegó, evaluaciones, decisión).
--   7. v2_visoria_decide: fichar / prueba / próxima / no continúa / pendiente.
--      Nada se borra: la decisión queda en el prospecto y en la bitácora.
begin;

-- 1. Quién manda en visorías.
create or replace function private.visoria_es_mando(p_org uuid)
returns boolean language sql stable security definer set search_path to '' as $$
  select private.has_module_access(p_org, 'admin', true)
      or exists (select 1 from public.organization_memberships m
                  where m.organization_id = p_org and m.user_id = (select auth.uid()) and m.active
                    and m.role in ('Presidencia', 'Dirección deportiva'))
$$;
revoke all on function private.visoria_es_mando(uuid) from public, anon, authenticated;

create or replace function public.v2_visoria_can_manage(organization_id uuid)
returns boolean language sql stable security definer set search_path to '' as $$
  select private.visoria_es_mando(v2_visoria_can_manage.organization_id)
$$;
revoke all on function public.v2_visoria_can_manage(uuid) from public, anon;
grant execute on function public.v2_visoria_can_manage(uuid) to authenticated;

-- 2. Nueva visoría.
create or replace function public.v2_visoria_create(organization_id uuid, title text, dates_label text, location text,
  starts_on date, capacity int)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_org uuid := v2_visoria_create.organization_id; v_base text; v_slug text; v_n int := 1; v_prev app.visoria_campaigns%rowtype; v_id uuid;
begin
  if not private.visoria_es_mando(v_org) then raise exception 'Not authorized'; end if;
  if length(btrim(coalesce(title, ''))) < 3 then raise exception 'Title required'; end if;
  if starts_on is null then raise exception 'Date required'; end if;
  if capacity is not null and capacity <= 0 then raise exception 'Invalid capacity'; end if;
  v_base := 'visoria-' || to_char(starts_on, 'YYYY-MM-DD');
  v_slug := v_base;
  while exists (select 1 from app.visoria_campaigns c where c.organization_id = v_org and c.slug = v_slug) loop
    v_n := v_n + 1; v_slug := v_base || '-' || v_n;
  end loop;
  select * into v_prev from app.visoria_campaigns c where c.organization_id = v_org order by c.starts_on desc nulls last, c.created_at desc limit 1;
  insert into app.visoria_campaigns(organization_id, slug, title, dates_label, location, starts_on, capacity, is_open, legal_config, insurance_detail)
  values (v_org, v_slug, left(btrim(title), 160), nullif(left(btrim(coalesce(dates_label, '')), 200), ''),
          coalesce(nullif(left(btrim(coalesce(location, '')), 300), ''), v_prev.location), starts_on, capacity, true,
          coalesce(v_prev.legal_config, '{}'::jsonb), v_prev.insurance_detail)
  returning id into v_id;
  perform private.visoria_audita(v_org, v_id, null, null, 'staff', 'visoria_creada', 'ok', null,
    jsonb_build_object('slug', v_slug, 'copiadaDe', v_prev.slug));
  return jsonb_build_object('id', v_id, 'slug', v_slug);
end $$;
revoke all on function public.v2_visoria_create(uuid, text, text, text, date, int) from public, anon;
grant execute on function public.v2_visoria_create(uuid, text, text, text, date, int) to authenticated;

-- 3. Terminar / reabrir: Presidencia o Dirección deportiva.
create or replace function public.v2_visoria_close(organization_id uuid, campaign_id uuid, open boolean)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_org uuid := v2_visoria_close.organization_id; c app.visoria_campaigns%rowtype;
begin
  if not private.visoria_es_mando(v_org) then raise exception 'Not authorized'; end if;
  select * into c from app.visoria_campaigns cc where cc.id = v2_visoria_close.campaign_id and cc.organization_id = v_org for update;
  if c.id is null then raise exception 'Campaign not found'; end if;
  if c.is_open is distinct from v2_visoria_close.open then
    update app.visoria_campaigns set is_open = v2_visoria_close.open, updated_at = now() where id = c.id;
    perform private.visoria_audita(v_org, c.id, null, null, 'staff', case when v2_visoria_close.open then 'visoria_reabierta' else 'visoria_terminada' end, 'ok', null, '{}'::jsonb);
  end if;
  return jsonb_build_object('open', v2_visoria_close.open,
    'registered', (select count(*) from app.prospects p where p.organization_id = v_org and p.source_campaign = c.slug and p.archived_at is null));
end $$;

-- 4. La liga corta abre la visoría abierta más reciente.
create or replace function public.v2_public_visoria(club_key text, slug text)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare v_org uuid := private.public_organization(club_key); v_c app.visoria_campaigns%rowtype; v_n int; v_falta jsonb;
begin
  if v_org is null then raise exception 'Campaign not found'; end if;
  if nullif(btrim(coalesce(v2_public_visoria.slug, '')), '') is null then
    select * into v_c from app.visoria_campaigns c where c.organization_id = v_org
     order by c.is_open desc, c.starts_on desc nulls last, c.created_at desc limit 1;
  else
    select * into v_c from app.visoria_campaigns c where c.organization_id = v_org and c.slug = v2_public_visoria.slug;
  end if;
  if v_c.id is null then raise exception 'Campaign not found'; end if;
  v_n := private.visoria_inscritos(v_org, v_c.slug);
  v_falta := private.visoria_faltantes(v_c.id);
  return jsonb_build_object(
    'slug', v_c.slug, 'title', v_c.title, 'datesLabel', v_c.dates_label, 'location', v_c.location, 'startsOn', v_c.starts_on,
    'capacity', v_c.capacity, 'spotsLeft', case when v_c.capacity is null then null else greatest(0, v_c.capacity - v_n) end,
    'open', v_c.is_open and (v_c.capacity is null or v_n < v_c.capacity),
    'closed', not v_c.is_open,
    'waitlist', v_c.is_open and v_c.capacity is not null and v_n >= v_c.capacity,
    'signingOpen', jsonb_array_length(v_falta) = 0,
    'legal', case when jsonb_array_length(v_falta) = 0 then private.visoria_contexto_legal(v_c.id) else null end,
    'documents', '{}'::jsonb);
end $$;

-- 5. El alta a Tanner, sin candado (el candado lo pone quien la llama).
create or replace function private.convert_prospect_core(p_organization_id uuid, p_prospect_id uuid, p_category_id uuid DEFAULT NULL::uuid, p_monthly_fee numeric DEFAULT NULL::numeric, p_joined_at date DEFAULT CURRENT_DATE, p_jersey_number text DEFAULT NULL::text, p_position text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'app', 'private'
AS $function$
declare
  pr app.prospects%rowtype;
  cat app.categories%rowtype;
  v_player uuid;
  v_guardian uuid;
  v_code text;
  v_fee numeric;
  v_existing uuid;
begin
  select * into pr from app.prospects
   where id=p_prospect_id and organization_id=p_organization_id and archived_at is null
   for update;
  if not found then raise exception 'Prospect not found'; end if;
  if pr.converted_player_id is not null then return pr.converted_player_id; end if;
  if coalesce(length(trim(pr.first_name)),0)<2 or coalesce(length(trim(pr.last_name)),0)<2 then raise exception 'Prospect name incomplete'; end if;
  if pr.birth_date is null then raise exception 'Prospect birth date required'; end if;
  if coalesce(length(trim(pr.guardian_name)),0)<2 or coalesce(length(trim(pr.phone)),0)<8 then raise exception 'Guardian contact required'; end if;

  if p_category_id is not null then
    select * into cat from app.categories where id=p_category_id and organization_id=p_organization_id and status='active';
    if not found then raise exception 'Invalid category'; end if;
  end if;

  select p.id into v_existing from app.players p
   where p.organization_id=p_organization_id and p.archived_at is null and p.status='active'
     and lower(trim(p.first_name))=lower(trim(pr.first_name))
     and lower(trim(coalesce(p.last_name,'')))=lower(trim(coalesce(pr.last_name,'')))
     and p.birth_date=pr.birth_date
   limit 1;
  if v_existing is not null then raise exception 'Possible duplicate player'; end if;

  v_code:=private.next_player_code(p_organization_id);
  v_fee:=greatest(0,coalesce(p_monthly_fee,0));

  insert into app.players(
    organization_id,code,first_name,last_name,birth_date,status,category,position,dominant_foot,jersey_number,school,sex,
    photo_bucket,photo_path,photo_thumb_path,joined_at,notes,source_prospect_id,
    privacy_notice_version,data_consent,data_consent_at,image_consent,image_consent_at,created_at,updated_at
  ) values(
    p_organization_id,v_code,trim(pr.first_name),nullif(trim(pr.last_name),''),pr.birth_date,'active',
    case when p_category_id is not null then cat.name else nullif(trim(pr.category_interest),'') end,
    nullif(trim(p_position),''),pr.dominant_foot,nullif(trim(p_jersey_number),''),pr.school_name,pr.sex,
    case when pr.photo_path is not null then 'tanneros-prospect-photos' else 'tanneros-private' end,
    pr.photo_path,pr.photo_thumb_path,p_joined_at,nullif(trim(pr.public_message),''),pr.id,
    pr.privacy_notice_version,pr.data_consent,pr.data_consent_at,pr.image_consent,pr.image_consent_at,now(),now()
  ) returning id into v_player;

  select g.id into v_guardian from app.guardians g
   where g.organization_id=p_organization_id and g.status='active' and g.phone=pr.phone
   order by g.created_at limit 1;
  if v_guardian is null then
    insert into app.guardians(organization_id,first_name,last_name,phone,email,relationship_default,status)
    values(p_organization_id,trim(pr.guardian_name),null,pr.phone,pr.email,'Tutor','active') returning id into v_guardian;
  end if;
  insert into app.player_guardians(player_id,guardian_id,relationship,is_primary,can_pickup,receives_billing,organization_id)
  values(v_player,v_guardian,'Tutor',true,true,true,p_organization_id)
  on conflict do nothing;

  if p_category_id is not null then
    insert into app.player_enrollments(organization_id,player_id,category_id,starts_on,status,notes)
    values(p_organization_id,v_player,p_category_id,p_joined_at,'active','Alta desde prospecto')
    on conflict do nothing;
  end if;

  insert into app.billing_profiles(organization_id,player_id,base_monthly_fee,billing_start,billing_day,is_exempt,status,needs_review,review_reason)
  values(p_organization_id,v_player,v_fee,p_joined_at,1,(v_fee=0),'active',(p_monthly_fee is null),case when p_monthly_fee is null then 'Cuota pendiente de configurar al convertir prospecto' else null end);

  update app.prospects set status='converted',converted_player_id=v_player,updated_at=now() where id=pr.id;

  update app.scouting_reports
     set player_id=v_player, status='closed', updated_at=now()
   where organization_id=p_organization_id and prospect_id=pr.id and player_id is null;

  insert into app.domain_events(organization_id,event_type,aggregate_type,aggregate_id,payload,actor)
  values(p_organization_id,'ProspectConvertedToPlayer','player',v_player,
    jsonb_build_object('prospectId',pr.id,'code',v_code,'categoryId',p_category_id,'monthlyFee',v_fee,'photoPreserved',pr.photo_path is not null,'thumbPreserved',pr.photo_thumb_path is not null,'privacyPreserved',pr.data_consent),
    coalesce((select auth.uid())::text,'system'));
  return v_player;
end $function$;
revoke all on function private.convert_prospect_core(uuid, uuid, uuid, numeric, date, text, text) from public, anon, authenticated;

create or replace function private.command_convert_prospect_to_player(p_organization_id uuid, p_prospect_id uuid, p_category_id uuid DEFAULT NULL::uuid, p_monthly_fee numeric DEFAULT NULL::numeric, p_joined_at date DEFAULT CURRENT_DATE, p_jersey_number text DEFAULT NULL::text, p_position text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'app', 'private'
AS $function$
begin
  if not private.has_module_access(p_organization_id,'players',true)
     or not private.has_module_access(p_organization_id,'prospects',true)
  then raise exception 'Not authorized'; end if;
  return private.convert_prospect_core(p_organization_id,p_prospect_id,p_category_id,p_monthly_fee,p_joined_at,p_jersey_number,p_position);
end $function$;

-- 6. La lista para decidir.
create or replace function public.v2_visoria_cierre(organization_id uuid, slug text)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare v_org uuid := v2_visoria_cierre.organization_id; v_c app.visoria_campaigns%rowtype; v_mando boolean;
begin
  v_mando := private.visoria_es_mando(v_org);
  if not (v_mando or private.has_module_access(v_org, 'prospects', false)) then raise exception 'Not authorized'; end if;
  select * into v_c from app.visoria_campaigns c where c.organization_id = v_org and c.slug = v2_visoria_cierre.slug;
  if v_c.id is null then raise exception 'Campaign not found'; end if;
  return jsonb_build_object('campaign', jsonb_build_object('id', v_c.id, 'slug', v_c.slug, 'title', v_c.title, 'open', v_c.is_open),
    'canDecide', v_mando,
    'items', coalesce((select jsonb_agg(jsonb_build_object(
        'id', p.id, 'folio', p.folio, 'firstName', p.first_name, 'lastName', p.last_name, 'birthDate', p.birth_date,
        'category', p.category_interest, 'position', p.metadata->'visoria'->>'posicion',
        'photoPath', p.photo_path, 'photoThumbPath', p.photo_thumb_path,
        'arrivedAt', p.metadata->'visoria'->>'llegoAt', 'status', p.status,
        'tanner', p.converted_player_id is not null,
        'decision', p.metadata->'visoria'->'decision',
        'evaluations', (select count(*) from app.scouting_reports r where r.prospect_id = p.id),
        'score', (select round(avg((coalesce(r.technical_score, 0) + coalesce(r.physical_score, 0) + coalesce(r.tactical_score, 0) + coalesce(r.mental_score, 0))
                    / nullif((r.technical_score is not null)::int + (r.physical_score is not null)::int + (r.tactical_score is not null)::int + (r.mental_score is not null)::int, 0)), 1)
                  from app.scouting_reports r where r.prospect_id = p.id),
        'verdict', (select r.verdict from app.scouting_reports r where r.prospect_id = p.id order by r.created_at desc limit 1),
        'interest', (select r.interest_level from app.scouting_reports r where r.prospect_id = p.id order by r.created_at desc limit 1))
        order by (p.metadata->'visoria'->>'llegoAt') is null, p.first_name, p.last_name)
      from app.prospects p where p.organization_id = v_org and p.source_campaign = v_c.slug and p.archived_at is null), '[]'::jsonb));
end $$;
revoke all on function public.v2_visoria_cierre(uuid, text) from public, anon;
grant execute on function public.v2_visoria_cierre(uuid, text) to authenticated;

-- 7. Decidir.
create or replace function public.v2_visoria_decide(organization_id uuid, prospect_id uuid, decision text, fecha_prueba date default null, note text default null)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_org uuid := v2_visoria_decide.organization_id; p app.prospects%rowtype; v_c app.visoria_campaigns%rowtype;
        v_prev text; v_player uuid; v_status text; v_dec jsonb;
begin
  if not private.visoria_es_mando(v_org) then raise exception 'Not authorized'; end if;
  if decision not in ('fichar', 'prueba', 'proxima', 'no_continua', 'pendiente') then raise exception 'Invalid decision'; end if;
  select * into p from app.prospects pp where pp.id = v2_visoria_decide.prospect_id and pp.organization_id = v_org and pp.archived_at is null for update;
  if p.id is null then raise exception 'Prospect not found'; end if;
  select * into v_c from app.visoria_campaigns c where c.organization_id = v_org and c.slug = p.source_campaign;
  if v_c.id is null then raise exception 'Not a visoria prospect'; end if;
  if p.converted_player_id is not null then raise exception 'Already a Tanner'; end if;
  v_prev := coalesce(p.metadata->'visoria'->'decision'->>'prevStatus', p.status);
  v_dec := jsonb_build_object('k', decision, 'at', now(), 'by', (select auth.uid()), 'note', nullif(left(btrim(coalesce(note, '')), 500), ''),
                              'trialDate', fecha_prueba, 'prevStatus', v_prev);
  if decision = 'fichar' then
    v_player := private.convert_prospect_core(v_org, p.id, null, null, current_date, null, p.metadata->'visoria'->>'posicion');
    v_status := 'converted';
  elsif decision = 'prueba' then v_status := 'trial_scheduled';
  elsif decision = 'no_continua' then v_status := 'not_continuing';
  elsif decision = 'proxima' then v_status := case when v_prev in ('trial_scheduled', 'not_continuing') then 'contacted' else v_prev end;
  else v_status := v_prev; end if;
  update app.prospects pp set
    status = v_status,
    trial_date = case when decision = 'prueba' then coalesce(fecha_prueba, pp.trial_date) else pp.trial_date end,
    next_action_at = case when decision = 'prueba' and fecha_prueba is not null then fecha_prueba::timestamptz else pp.next_action_at end,
    loss_reason = case when decision = 'no_continua' then coalesce(nullif(btrim(coalesce(note, '')), ''), 'No continúa tras visoría') else pp.loss_reason end,
    metadata = coalesce(pp.metadata, '{}'::jsonb) || jsonb_build_object('visoria',
      (coalesce(pp.metadata->'visoria', '{}'::jsonb) - 'decision')
      || case when decision = 'pendiente' then jsonb_build_object('proxima', false)
              else jsonb_build_object('decision', v_dec, 'proxima', decision = 'proxima') end),
    updated_at = now()
  where pp.id = p.id;
  perform private.visoria_audita(v_org, v_c.id, p.id, null, 'staff', 'decision_' || decision, 'ok', null,
    jsonb_build_object('player', v_player, 'trialDate', fecha_prueba));
  return jsonb_build_object('decision', decision, 'status', v_status, 'playerId', v_player);
end $$;
revoke all on function public.v2_visoria_decide(uuid, uuid, text, date, text) from public, anon;
grant execute on function public.v2_visoria_decide(uuid, uuid, text, date, text) to authenticated;

commit;
;
