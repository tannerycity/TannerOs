-- h118 · Valoraciones publicadas a la familia (09/12/2026)
--
-- P0 del modo juego: la familia sólo ve una valoración cuando Dirección
-- (Presidencia o quien tenga formacion_direccion con escritura) la publica.
-- Las que ya existían se quedan publicadas: hoy las familias ya las ven y no
-- deben desaparecer. Las nuevas nacen sin publicar.

alter table app.player_evaluations
  add column if not exists published_at timestamptz,
  add column if not exists published_by uuid;

update app.player_evaluations
   set published_at = coalesce(created_at, now())
 where published_at is null;

-- Portal de familias: sólo las publicadas.
create or replace function private.portal_progress(p_player_id uuid)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'pg_catalog', 'app', 'private'
as $function$
declare v jsonb;
begin
  if not private.portal_owns_player(p_player_id) then raise exception 'Not authorized'; end if;

  select jsonb_build_object(
    'attendance', jsonb_build_object(
      'present', coalesce(count(*) filter (where ar.status='present'),0),
      'absent',  coalesce(count(*) filter (where ar.status='absent'),0),
      'total',   coalesce(count(*),0),
      'percent', case when count(*)>0
                   then round(100.0*count(*) filter (where ar.status='present')/count(*))
                   else null end),
    'recent', coalesce((
      select jsonb_agg(jsonb_build_object(
        'date', s.starts_at, 'status', r.status,
        'title', coalesce(nullif(s.title,''), initcap(replace(s.session_type,'_',' '))))
        order by s.starts_at desc)
      from (select ar2.session_id, ar2.status from app.attendance_records ar2
            where ar2.player_id = p_player_id
            order by ar2.recorded_at desc limit 10) r
      join app.sessions s on s.id = r.session_id), '[]'::jsonb),
    'evaluations', coalesce((
      select jsonb_agg(jsonb_build_object(
        'date', e.evaluated_on, 'by', e.evaluator_label, 'scores', e.scores,
        'sports_objective', e.sports_objective,
        'formative_objective', e.formative_objective,
        'notes', e.notes)
        order by e.evaluated_on desc)
      from app.player_evaluations e
      where e.player_id = p_player_id and e.archived_at is null
        and e.published_at is not null), '[]'::jsonb)
  ) into v
  from app.attendance_records ar where ar.player_id = p_player_id;

  return v;
end $function$;

-- Ficha del jugador (staff): cada valoración dice si ya la ve la familia.
create or replace function private.query_player_sports(p_organization_id uuid, p_player_id uuid)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'pg_catalog', 'app', 'private'
as $function$
declare v_summary jsonb; v_recent jsonb; v_eval jsonb; v_notes jsonb;
begin
  if not private.has_module_access(p_organization_id,'players',false) then raise exception 'Not authorized'; end if;
  if not exists(select 1 from app.players where id=p_player_id and organization_id=p_organization_id and archived_at is null) then raise exception 'Player not found'; end if;
  select jsonb_build_object('convened',count(*),'played',count(*) filter(where coalesce(attended,false)),'starts',count(*) filter(where coalesce(attended,false) and coalesce(starter,false)),'minutes',coalesce(sum(minutes_played) filter(where coalesce(attended,false)),0),'goals',coalesce(sum(goals),0),'assists',coalesce(sum(assists),0),'yellow',coalesce(sum(yellow_cards),0),'red',coalesce(sum(red_cards),0),'saves',coalesce(sum(saves),0),'cleanSheets',count(*) filter(where coalesce(clean_sheet,false))) into v_summary from app.match_player_stats where organization_id=p_organization_id and player_id=p_player_id;
  select coalesce(jsonb_agg(x order by (x->>'date') desc),'[]'::jsonb) into v_recent from (select jsonb_build_object('matchId',m.id,'date',m.match_date,'opponent',m.opponent,'phase',m.phase,'result',m.result,'attended',s.attended,'starter',s.starter,'minutes',s.minutes_played,'goals',s.goals,'assists',s.assists,'yellow',s.yellow_cards,'red',s.red_cards,'saves',s.saves,'cleanSheet',s.clean_sheet,'notes',s.notes) x from app.match_player_stats s join app.matches m on m.id=s.match_id and m.organization_id=s.organization_id where s.organization_id=p_organization_id and s.player_id=p_player_id order by m.match_date desc nulls last limit 20) q;
  select coalesce(jsonb_agg(jsonb_build_object('id',e.id,'period',e.period,'date',e.evaluated_on,'evaluator',e.evaluator_label,'scores',e.scores,'sportsObjective',e.sports_objective,'formativeObjective',e.formative_objective,'notes',e.notes,'publishedAt',e.published_at) order by e.evaluated_on desc nulls last,e.created_at desc),'[]'::jsonb) into v_eval from app.player_evaluations e where e.organization_id=p_organization_id and e.player_id=p_player_id and e.archived_at is null;
  select coalesce(jsonb_agg(jsonb_build_object('id',n.id,'date',n.note_date,'context',n.context,'text',n.note_text,'author',n.author_label) order by n.note_date desc nulls last,n.created_at desc),'[]'::jsonb) into v_notes from app.player_notes n where n.organization_id=p_organization_id and n.player_id=p_player_id and n.archived_at is null;
  return jsonb_build_object('summary',coalesce(v_summary,'{}'::jsonb),'recentMatches',v_recent,'evaluations',v_eval,'notes',v_notes,
    'canPublish', private.is_presidency(p_organization_id) or private.has_module_access(p_organization_id,'formacion_direccion',true));
end $function$;

-- Publicar o retirar una valoración. Sólo Dirección.
create or replace function private.command_publish_player_evaluation(p_organization_id uuid, p_evaluation_id uuid, p_publish boolean)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'pg_catalog', 'app', 'private'
as $function$
declare v_at timestamptz;
begin
  if not (private.is_presidency(p_organization_id) or private.has_module_access(p_organization_id,'formacion_direccion',true)) then
    raise exception 'Not authorized';
  end if;
  update app.player_evaluations
     set published_at = case when p_publish then coalesce(published_at, now()) else null end,
         published_by = case when p_publish then coalesce(published_by, auth.uid()) else null end,
         updated_at = now()
   where id = p_evaluation_id and organization_id = p_organization_id and archived_at is null
  returning published_at into v_at;
  if not found then raise exception 'Evaluation not found'; end if;
  return jsonb_build_object('ok', true, 'publishedAt', v_at);
end $function$;

create or replace function public.v2_publish_player_evaluation(organization_id uuid, evaluation_id uuid, publish boolean)
 returns jsonb
 language sql
 security definer
 set search_path to 'pg_catalog', 'private'
as $function$ select private.command_publish_player_evaluation(organization_id, evaluation_id, publish) $function$;

revoke all on function private.command_publish_player_evaluation(uuid,uuid,boolean) from public, anon;
revoke all on function public.v2_publish_player_evaluation(uuid,uuid,boolean) from public, anon;
grant execute on function public.v2_publish_player_evaluation(uuid,uuid,boolean) to authenticated;
;
