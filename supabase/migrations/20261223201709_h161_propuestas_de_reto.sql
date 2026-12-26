-- h161 · El profe propone otro Reto, Dirección aprueba (23/12/2026)
--
-- (Tanner por Tanner por temporada ya lo aplicó la otra sesión en h157.)
--
-- 2) El profe propone, Dirección aprueba. Hasta hoy sólo Dirección cambiaba el
--    Reto de una semana. Ahora el profe de una categoría puede proponer otro
--    Reto para una semana que no ha empezado, siempre con motivo. Dirección
--    recibe el aviso, lo ve marcado en el tablero y con un toque lo aprueba
--    (se cambia con ese motivo) o lo deja como estaba. El profe recibe la
--    respuesta. Una propuesta por semana y categoría; la nueva reemplaza a la
--    anterior.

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
;
