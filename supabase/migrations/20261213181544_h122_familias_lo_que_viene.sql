-- h122 · Familias: "Lo que viene" y "Cómo nos fue" (13/12/2026)
--
-- v2_portal_week ya le dice a la familia el Reto (o mundo Baby) de esta
-- semana. Ahora también:
--   next     las siguientes semanas YA PUBLICADAS de su categoría (máximo 3).
--            Un borrador de Dirección nunca sale: "nada público" y nada que
--            todavía puede cambiar.
--   lastWeek cómo le fue a la categoría con el Reto de la semana pasada, con
--            el "¿Apareció lo que buscábamos?" que contestó el profe al cerrar
--            la sesión. Sólo el resultado (si / a_veces / todavia_no) por
--            mayoría; la nota del profe es interna y no sale.
--            repeats = true cuando esta semana repite ese Reto.
-- Sin semana de hoy pero con algo que contar, regresa primary null para que
-- el portal pinte sólo lo que tenga.
create or replace function public.v2_portal_week(player_id uuid)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to ''
as $function$
declare v_org uuid; v_cat app.categories%rowtype; v_hoy date := private.hoy_mx(); v_lunes date; w record; v_obj text;
        v_baby boolean; v_kind text; v_next jsonb; v_last jsonb; v_prev record; v_si int; v_av int; v_tn int; v_res text;
begin
  if not private.portal_owns_player(v2_portal_week.player_id) then raise exception 'Not authorized'; end if;
  select p.organization_id into v_org from app.players p where p.id = v2_portal_week.player_id;
  select c.* into v_cat from app.player_enrollments e join app.categories c on c.id = e.category_id
   where e.player_id = v2_portal_week.player_id and e.status = 'active' and e.starts_on <= v_hoy and (e.ends_on is null or e.ends_on >= v_hoy)
   order by e.starts_on desc limit 1;
  if v_cat.id is null then return null; end if;
  v_lunes := v_hoy - (extract(isodow from v_hoy)::int - 1);
  v_baby := coalesce(v_cat.stage, '') like 'baby%';
  v_kind := case when v_baby then 'mundo_baby' else 'reto' end;

  -- Lo que viene: sólo semanas publicadas.
  select coalesce(jsonb_agg(jsonb_build_object('weekStart', x.week_start, 'code', x.primary_challenge, 'name', x.name) order by x.week_start), '[]'::jsonb)
    into v_next
    from (select tw.week_start, tw.primary_challenge,
                 (select fc.name from app.formation_concepts fc
                   where fc.organization_id = v_org and fc.code = tw.primary_challenge and fc.kind in ('reto', 'mundo_baby')
                   order by (fc.kind = v_kind) desc limit 1) as name
            from app.training_weeks tw
           where tw.organization_id = v_org and tw.category_id = v_cat.id and tw.week_start > v_lunes
             and tw.status = 'published' and tw.removed_at is null and tw.primary_challenge is not null
           order by tw.week_start limit 3) x
   where x.name is not null;

  -- Cómo nos fue: la semana publicada anterior a ésta y sus cierres.
  select tw.week_start, tw.primary_challenge into v_prev from app.training_weeks tw
   where tw.organization_id = v_org and tw.category_id = v_cat.id and tw.week_start < v_lunes
     and tw.status = 'published' and tw.removed_at is null and tw.primary_challenge is not null
   order by tw.week_start desc limit 1;
  if v_prev.week_start is not null and v_prev.week_start >= v_lunes - 7 then
    select count(*) filter (where s.closure = 'si'), count(*) filter (where s.closure = 'a_veces'), count(*) filter (where s.closure = 'todavia_no')
      into v_si, v_av, v_tn
      from app.sessions s
     where s.organization_id = v_org and s.category_id = v_cat.id and s.closure is not null and s.status <> 'cancelled'
       and (s.starts_at at time zone (private.formation_settings(v_org)->>'tz'))::date >= v_prev.week_start
       and (s.starts_at at time zone (private.formation_settings(v_org)->>'tz'))::date < v_prev.week_start + 7;
    if v_si + v_av + v_tn > 0 then
      -- Misma regla que formation_repetir: "todavía no" sólo si es mayoría.
      v_res := case when v_tn * 2 > v_si + v_av + v_tn then 'todavia_no'
                    when v_si * 2 > v_si + v_av + v_tn then 'si'
                    else 'a_veces' end;
      v_last := jsonb_build_object('weekStart', v_prev.week_start, 'code', v_prev.primary_challenge,
        'name', (select fc.name from app.formation_concepts fc
                  where fc.organization_id = v_org and fc.code = v_prev.primary_challenge and fc.kind in ('reto', 'mundo_baby')
                  order by (fc.kind = v_kind) desc limit 1),
        'result', v_res);
    end if;
  end if;

  select tw.primary_challenge, tw.secondary_challenge, tw.behavior into w from app.training_weeks tw
   where tw.organization_id = v_org and tw.category_id = v_cat.id and tw.week_start = v_lunes and tw.status = 'published' and tw.removed_at is null;
  if v_last is not null then
    v_last := v_last || jsonb_build_object('repeats', w.primary_challenge is not null and w.primary_challenge = v_last->>'code');
  end if;

  if w.primary_challenge is null then
    -- h90 · D: el objetivo que el Formador confirmó en una sesión de esta semana.
    select nullif(btrim(sp.objective), '') into v_obj
      from app.sessions s join app.session_plans sp on sp.session_id = s.id
     where s.organization_id = v_org and s.category_id = v_cat.id and s.status <> 'cancelled'
       and s.planned_date between v_lunes and v_lunes + 6
       and sp.status = 'ready' and nullif(btrim(sp.objective), '') is not null
     order by s.planned_date, s.starts_at limit 1;
    if v_obj is null and jsonb_array_length(v_next) = 0 and v_last is null then return null; end if;
    return jsonb_build_object('category', v_cat.name, 'baby', v_baby, 'weekStart', v_lunes,
      'primary', null, 'behavior', null, 'objective', v_obj, 'next', v_next, 'lastWeek', v_last);
  end if;
  return jsonb_build_object('category', v_cat.name, 'baby', v_baby, 'weekStart', v_lunes,
    'primary', (select jsonb_build_object('code', fc.code, 'name', fc.name, 'question', fc.question, 'phrase', fc.phrase) from app.formation_concepts fc
                 where fc.organization_id = v_org and fc.code = w.primary_challenge and fc.kind in ('reto', 'mundo_baby')
                 order by (fc.kind = v_kind) desc limit 1),
    'behavior', w.behavior, 'next', v_next, 'lastWeek', v_last);
end $function$;

revoke all on function public.v2_portal_week(uuid) from public, anon;
grant execute on function public.v2_portal_week(uuid) to authenticated;
;
