-- h155 · Tanner por Tanner: siempre la temporada vigente o la siguiente.
--
-- Decisión de Mich (23/12/2026), sobre la pregunta pendiente que dejamos en
-- el reporte cruzado con Formación: "si no hay temporada vigente, se usa la
-- SIGUIENTE, siempre." Reemplaza private.season_at(...) por
-- private.season_current_or_next(...) (h153, de la sesión de Formación) y
-- quita el respaldo por trimestre calendario — ya no hace falta porque
-- season_current_or_next siempre regresa una fila real (las temporadas
-- futuras se crean solas vía private.run_season_upkeep()).
--
-- La meta (2 referidos o 1 contacto comercial) no cambia.
--
-- OJO: esta migración depende de private.season_current_or_next, que vive
-- en h153 de otra sesión. NO se aplica a producción hasta que h153 ya esté
-- publicado — si se aplicara antes, estas 3 funciones fallarían en tiempo
-- de ejecución (plpgsql no valida la función llamada al crearse, sólo al
-- correr). Aplicar sólo después de confirmar que h153 ya está en
-- producción, y con el OK de Mich para el merge.

create or replace function private.portal_scholarship_log_tanner(p_player_id uuid, p_kind text, p_details jsonb)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'pg_catalog', 'app', 'public', 'private'
as $function$
declare g app.guardians; v_q text; v_id uuid; v_season app.seasons;
begin
  if not private.portal_owns_player(p_player_id) then raise exception 'Not authorized'; end if;
  if p_kind not in ('referral','commercial_contact') then raise exception 'Tipo inválido'; end if;
  select * into g from private.portal_guardian();
  select * into v_season from private.season_current_or_next(g.organization_id, (now() at time zone 'America/Mexico_City')::date);
  v_q := v_season.code;

  if p_kind='referral' then
    if length(btrim(coalesce(p_details->>'childName',''))) < 2 then raise exception 'Escribe el nombre del niño o niña que presentaste.'; end if;
    insert into app.scholarship_tanner_log(organization_id,player_id,quarter_label,kind,child_name,notes,created_by_user_id)
    values (g.organization_id,p_player_id,v_q,'referral',btrim(p_details->>'childName'),p_details->>'notes',auth.uid())
    returning id into v_id;
  else
    if length(btrim(coalesce(p_details->>'contactName',''))) < 2 then raise exception 'Escribe el nombre del contacto.'; end if;
    insert into app.scholarship_tanner_log(organization_id,player_id,quarter_label,kind,contact_name,contact_phone,contact_company,contact_relationship,notes,created_by_user_id)
    values (g.organization_id,p_player_id,v_q,'commercial_contact',btrim(p_details->>'contactName'),p_details->>'contactPhone',
      p_details->>'contactCompany',p_details->>'contactRelationship',p_details->>'notes',auth.uid())
    returning id into v_id;
  end if;

  insert into app.domain_events(organization_id,event_type,aggregate_type,aggregate_id,payload,actor_user_id)
  values (g.organization_id,'ScholarshipTannerLogAdded','player',p_player_id,jsonb_build_object('kind',p_kind,'quarter',v_q),auth.uid());

  return jsonb_build_object('id',v_id,'quarter',v_q);
end $function$;

create or replace function private.portal_scholarship_tanner_status(p_player_id uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'pg_catalog', 'app', 'public', 'private'
as $function$
declare v_org uuid; v_q text; v_ref int; v_con int; s app.scholarship_settings; v_season app.seasons;
begin
  if not private.portal_owns_player(p_player_id) then raise exception 'Not authorized'; end if;
  select organization_id into v_org from app.players where id=p_player_id;
  select * into s from app.scholarship_settings where organization_id=v_org;
  select * into v_season from private.season_current_or_next(v_org, (now() at time zone 'America/Mexico_City')::date);
  v_q := v_season.code;
  select count(*) filter (where kind='referral'), count(*) filter (where kind='commercial_contact')
    into v_ref, v_con from app.scholarship_tanner_log where player_id=p_player_id and quarter_label=v_q;
  return jsonb_build_object('quarter',v_q,'season',v_season.name,'referrals',coalesce(v_ref,0),'referralsTarget',coalesce(s.referrals_per_quarter,2),
    'commercialContacts',coalesce(v_con,0),'commercialContactsTarget',coalesce(s.commercial_contacts_per_quarter,1));
end $function$;

create or replace function private.scholarship_tanner_por_tanner_summary(p_organization_id uuid, p_quarter text default null::text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'pg_catalog', 'app', 'public', 'private'
as $function$
declare v_q text; s app.scholarship_settings; v_data jsonb; v_season app.seasons;
begin
  if not private.puede_ver_becas(p_organization_id) then raise exception 'Not authorized'; end if;
  select * into v_season from private.season_current_or_next(p_organization_id, (now() at time zone 'America/Mexico_City')::date);
  v_q := coalesce(p_quarter, v_season.code);
  select * into s from app.scholarship_settings where organization_id=p_organization_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'playerId',b.player_id,'playerName',p.first_name||' '||p.last_name,'modality',b.scholarship_modality,
    'obligatory', b.scholarship_modality in ('ingreso','apoyo_familiar','curtibrother'),
    'referrals',coalesce(t.referrals,0),'referralsTarget',coalesce(s.referrals_per_quarter,2),
    'commercialContacts',coalesce(t.contacts,0),'commercialContactsTarget',coalesce(s.commercial_contacts_per_quarter,1),
    'compliant', coalesce(t.referrals,0) >= coalesce(s.referrals_per_quarter,2) and coalesce(t.contacts,0) >= coalesce(s.commercial_contacts_per_quarter,1)
  ) order by p.first_name), '[]'::jsonb) into v_data
  from app.player_benefits b
  join app.players p on p.id=b.player_id
  left join (
    select player_id, count(*) filter (where kind='referral') referrals, count(*) filter (where kind='commercial_contact') contacts
    from app.scholarship_tanner_log where organization_id=p_organization_id and quarter_label=v_q group by player_id
  ) t on t.player_id=b.player_id
  where b.organization_id=p_organization_id and b.active=true and b.scholarship_modality is not null;

  return jsonb_build_object('quarter',v_q,'rows',v_data);
end $function$;
