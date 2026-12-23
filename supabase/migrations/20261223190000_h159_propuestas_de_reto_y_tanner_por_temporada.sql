-- h159 · Propuestas de Reto y Tanner por Tanner por temporada (23/12/2026)
--
-- 1) Tanner por Tanner cuenta SIEMPRE por temporada (Presidencia, 23/12/2026:
--    "cuando no hay temporada, usar la siguiente, siempre la siguiente").
--    Las 3 funciones usan private.season_current_or_next con la fecha de
--    México; se quita el respaldo por trimestre. La meta no cambia.
--
-- 2) El profe propone, Dirección aprueba. Hasta hoy sólo Dirección cambiaba el
--    Reto de una semana. Ahora el profe de una categoría puede proponer otro
--    Reto para una semana que no ha empezado, siempre con motivo. Dirección
--    recibe el aviso, lo ve marcado en el tablero y con un toque lo aprueba
--    (se cambia con ese motivo) o lo deja como estaba. El profe recibe la
--    respuesta. Una propuesta por semana y categoría; la nueva reemplaza a la
--    anterior.

-- ── 1) Tanner por Tanner ────────────────────────────────────────────────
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
  v_season := private.season_current_or_next(g.organization_id, private.hoy_mx());
  if v_season.id is null then raise exception 'El club todavía no tiene temporada. Avísale al club.'; end if;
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

  return jsonb_build_object('id',v_id,'quarter',v_q,'season',v_season.name);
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
  v_season := private.season_current_or_next(v_org, private.hoy_mx());
  v_q := v_season.code;
  select count(*) filter (where kind='referral'), count(*) filter (where kind='commercial_contact')
    into v_ref, v_con from app.scholarship_tanner_log where player_id=p_player_id and quarter_label=v_q;
  return jsonb_build_object('quarter',v_q,'season',v_season.name,'referrals',coalesce(v_ref,0),'referralsTarget',coalesce(s.referrals_per_quarter,2),
    'commercialContacts',coalesce(v_con,0),'commercialContactsTarget',coalesce(s.commercial_contacts_per_quarter,1));
end $function$;

create or replace function private.scholarship_tanner_por_tanner_summary(p_organization_id uuid, p_quarter text default null)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'pg_catalog', 'app', 'public', 'private'
as $function$
declare v_q text; s app.scholarship_settings; v_data jsonb; v_season app.seasons;
begin
  if not private.puede_ver_becas(p_organization_id) then raise exception 'Not authorized'; end if;
  v_season := private.season_current_or_next(p_organization_id, private.hoy_mx());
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

  return jsonb_build_object('quarter',v_q,'season',v_season.name,'rows',v_data);
end $function$;

-- ── 2) El profe propone, Dirección aprueba ──────────────────────────────
alter table app.training_weeks add column if not exists proposed_challenge text;
alter table app.training_weeks add column if not exists proposed_reason text;
alter table app.training_weeks add column if not exists proposed_by uuid references auth.users(id) on delete set null;
alter table app.training_weeks add column if not exists proposed_at timestamptz;

-- Las propuestas pendientes (semanas que no han empezado) y mis categorías.
create or replace function private.query_week_proposals(p_organization_id uuid)
returns jsonb
language plpgsql stable security definer set search_path to ''
as $$
declare v_lunes date := private.hoy_mx() - (extract(isodow from private.hoy_mx())::int - 1);
begin
  if not (private.is_presidency(p_organization_id) or private.has_module_access(p_organization_id, 'formacion', false)
          or private.has_module_access(p_organization_id, 'formacion_direccion', false)) then
    raise exception 'Not authorized';
  end if;
  return jsonb_build_object(
    'myCategories', coalesce((select jsonb_agg(x) from private.my_category_ids(p_organization_id) x), '[]'::jsonb),
    'proposals', coalesce((select jsonb_agg(jsonb_build_object('categoryId', t.category_id, 'weekStart', t.week_start,
        'code', t.proposed_challenge, 'reason', t.proposed_reason, 'at', t.proposed_at, 'mine', t.proposed_by = (select auth.uid()),
        'by', coalesce(nullif(btrim(p.display_name), ''), 'Un profe')) order by t.week_start, t.proposed_at)
      from app.training_weeks t left join public.profiles p on p.user_id = t.proposed_by
     where t.organization_id = p_organization_id and t.removed_at is null and t.proposed_challenge is not null
       and t.week_start > v_lunes), '[]'::jsonb));
end $$;
revoke all on function private.query_week_proposals(uuid) from public, anon, authenticated;

create or replace function private.command_propose_week_change(p_organization_id uuid, p_category_id uuid, p_week_start date,
  p_challenge text, p_reason text)
returns jsonb
language plpgsql security definer set search_path to ''
as $$
declare v_row app.training_weeks; v_reason text := nullif(left(btrim(coalesce(p_reason, '')), 160), '');
  v_lunes date := private.hoy_mx() - (extract(isodow from private.hoy_mx())::int - 1); v_cat text; v_reto text; v_quien text; u uuid;
begin
  if not private.has_module_access(p_organization_id, 'formacion', false) then raise exception 'Not authorized'; end if;
  if p_category_id not in (select x from private.my_category_ids(p_organization_id) x) then
    raise exception 'Sólo puedes proponer para tu categoría';
  end if;
  if p_week_start <= v_lunes then raise exception 'Esa semana ya empezó: ya no se cambia'; end if;
  if v_reason is null then raise exception 'Escribe por qué lo cambiarías'; end if;
  if not exists (select 1 from app.formation_concepts fc where fc.organization_id = p_organization_id and fc.code = p_challenge
                    and fc.kind in ('reto', 'mundo_baby') and coalesce(fc.active, true)) then
    raise exception 'Ese Reto no existe';
  end if;
  select * into v_row from app.training_weeks t where t.organization_id = p_organization_id and t.category_id = p_category_id
     and t.week_start = p_week_start and t.removed_at is null;
  if v_row.id is null then raise exception 'Esa semana todavía no tiene Reto'; end if;
  if v_row.primary_challenge = p_challenge then raise exception 'Esa semana ya tiene ese Reto'; end if;

  update app.training_weeks set proposed_challenge = p_challenge, proposed_reason = v_reason,
         proposed_by = (select auth.uid()), proposed_at = now()
   where id = v_row.id;
  insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload, actor_user_id)
  values (p_organization_id, 'TrainingWeekChangeProposed', 'training_week', v_row.id,
          jsonb_build_object('categoryId', p_category_id, 'weekStart', p_week_start, 'from', v_row.primary_challenge,
                             'to', p_challenge, 'reason', v_reason), (select auth.uid()));

  select c.name into v_cat from app.categories c where c.id = p_category_id;
  select fc.name into v_reto from app.formation_concepts fc where fc.organization_id = p_organization_id and fc.code = p_challenge
     and fc.kind in ('reto', 'mundo_baby') limit 1;
  select coalesce(nullif(btrim(p.display_name), ''), 'Un profe') into v_quien from public.profiles p where p.user_id = (select auth.uid());
  for u in select x from private.formation_directors(p_organization_id) x where x <> (select auth.uid()) loop
    perform private.formation_notify(p_organization_id, 'propuesta_reto_' || left(p_category_id::text, 8), p_week_start, u,
      coalesce(v_quien, 'Un profe') || ' propone ' || coalesce(v_reto, p_challenge) || ' para ' || v_cat,
      'Semana del ' || to_char(p_week_start, 'DD/MM') || '. Motivo: ' || v_reason || '. Apruébalo con un toque en Temporada.',
      '/formacion/?tab=temporada');
  end loop;
  return jsonb_build_object('id', v_row.id);
end $$;
revoke all on function private.command_propose_week_change(uuid, uuid, date, text, text) from public, anon, authenticated;

-- Dirección resuelve. Si aprueba, el front ya guardó el Reto nuevo con su
-- motivo (el mismo camino que cuando Dirección cambia); aquí se cierra la
-- propuesta y se le avisa al profe.
create or replace function private.command_resolve_week_proposal(p_organization_id uuid, p_category_id uuid, p_week_start date,
  p_approved boolean)
returns jsonb
language plpgsql security definer set search_path to ''
as $$
declare v_row app.training_weeks; v_cat text; v_reto text;
begin
  if not private.has_module_access(p_organization_id, 'formacion_direccion', true) then raise exception 'Not authorized'; end if;
  select * into v_row from app.training_weeks t where t.organization_id = p_organization_id and t.category_id = p_category_id
     and t.week_start = p_week_start and t.removed_at is null and t.proposed_challenge is not null;
  if v_row.id is null then raise exception 'Esa propuesta ya no está'; end if;
  if p_approved and v_row.primary_challenge is distinct from v_row.proposed_challenge then
    raise exception 'Primero cambia el Reto de la semana';
  end if;

  update app.training_weeks set proposed_challenge = null, proposed_reason = null, proposed_by = null, proposed_at = null
   where id = v_row.id;
  insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload, actor_user_id)
  values (p_organization_id, case when p_approved then 'TrainingWeekProposalApproved' else 'TrainingWeekProposalDeclined' end,
          'training_week', v_row.id, jsonb_build_object('categoryId', p_category_id, 'weekStart', p_week_start,
          'proposed', v_row.proposed_challenge, 'reason', v_row.proposed_reason, 'by', v_row.proposed_by), (select auth.uid()));

  if v_row.proposed_by is not null then
    select c.name into v_cat from app.categories c where c.id = p_category_id;
    select fc.name into v_reto from app.formation_concepts fc where fc.organization_id = p_organization_id
       and fc.code = v_row.proposed_challenge and fc.kind in ('reto', 'mundo_baby') limit 1;
    perform private.formation_notify(p_organization_id,
      (case when p_approved then 'propuesta_si_' else 'propuesta_no_' end) || left(p_category_id::text, 8) || to_char(now(), 'HH24MISS'),
      p_week_start, v_row.proposed_by,
      case when p_approved then 'Aprobado: ' || coalesce(v_reto, v_row.proposed_challenge) || ' para ' || v_cat
           else 'Se queda como estaba: ' || v_cat end,
      case when p_approved then 'La semana del ' || to_char(p_week_start, 'DD/MM') || ' ya es ' || coalesce(v_reto, v_row.proposed_challenge) || '.'
           else 'Dirección dejó la semana del ' || to_char(p_week_start, 'DD/MM') || ' con el Reto que tenía. Platíquenlo si hace falta.' end,
      '/formacion/?tab=temporada');
  end if;
  return jsonb_build_object('id', v_row.id, 'approved', p_approved);
end $$;
revoke all on function private.command_resolve_week_proposal(uuid, uuid, date, boolean) from public, anon, authenticated;

create or replace function public.v2_week_proposals(organization_id uuid)
returns jsonb language sql stable security definer set search_path to '' as $$
  select private.query_week_proposals(organization_id) $$;
revoke all on function public.v2_week_proposals(uuid) from public, anon;
grant execute on function public.v2_week_proposals(uuid) to authenticated;

create or replace function public.v2_propose_week_change(organization_id uuid, category_id uuid, week_start date, challenge text, reason text)
returns jsonb language sql security definer set search_path to '' as $$
  select private.command_propose_week_change(organization_id, category_id, week_start, challenge, reason) $$;
revoke all on function public.v2_propose_week_change(uuid, uuid, date, text, text) from public, anon;
grant execute on function public.v2_propose_week_change(uuid, uuid, date, text, text) to authenticated;

create or replace function public.v2_resolve_week_proposal(organization_id uuid, category_id uuid, week_start date, approved boolean)
returns jsonb language sql security definer set search_path to '' as $$
  select private.command_resolve_week_proposal(organization_id, category_id, week_start, approved) $$;
revoke all on function public.v2_resolve_week_proposal(uuid, uuid, date, boolean) from public, anon;
grant execute on function public.v2_resolve_week_proposal(uuid, uuid, date, boolean) to authenticated;
