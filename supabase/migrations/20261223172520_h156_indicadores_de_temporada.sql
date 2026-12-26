-- h156 · Indicadores de la temporada (23/12/2026)
--
-- Temporadas, parte 4. Presidencia: "los datos que vamos a sacar es que
-- cambió... ¿por qué cambias?... esos datos nos van a ayudar un chingo...
-- Sports Intelligence enfocada al fútbol".
--
-- Tres preguntas, con datos reales de la temporada:
--   1. ¿Qué Reto les funcionó? El "¿Les funcionó?" con que cada profe cierra
--      su sesión, agrupado por el Reto/Mundo de esa semana.
--   2. ¿Cuánto cambiamos la base y por qué? Semanas cambiadas, motivos, y si
--      las semanas cambiadas funcionaron mejor o peor que las de la base.
--   3. ¿Mejoraron de la evaluación inicial a la final? Promedio del equipo
--      por vertiente (escala 1–5). Nunca un niño contra otro.
--
-- Lo ve quien ve la Temporada (Presidencia y staff de Formación).

create or replace function private.query_season_insights(p_organization_id uuid, p_season_id uuid default null)
returns jsonb
language plpgsql stable security definer set search_path to ''
as $$
declare v_t app.seasons; v_tz text := coalesce(private.formation_settings(p_organization_id)->>'tz', 'America/Mexico_City');
begin
  if not (private.is_presidency(p_organization_id) or private.has_module_access(p_organization_id, 'formacion', false)
          or private.has_module_access(p_organization_id, 'formacion_direccion', false)) then
    raise exception 'Not authorized';
  end if;
  if p_season_id is not null then
    select * into v_t from app.seasons s where s.id = p_season_id and s.organization_id = p_organization_id and s.metadata ? 'tipo';
  else
    v_t := private.season_current_or_next(p_organization_id, private.hoy_mx());
  end if;
  if v_t.id is null then return null; end if;

  return (
  with semanas as (
    select t.category_id, c.name as categoria, t.week_start, t.primary_challenge as reto, t.base_challenge as base, t.change_reason as motivo,
           coalesce((fc.attrs->>'usesChallenges')::boolean, true) as usa_retos,
           (t.base_challenge is not null and t.primary_challenge is distinct from t.base_challenge) as cambio
      from app.training_weeks t
      join app.categories c on c.id = t.category_id and c.status = 'active'
      left join app.formation_concepts fc on fc.organization_id = c.organization_id and fc.kind = 'etapa' and fc.code = c.stage
     where t.organization_id = p_organization_id and t.status = 'published' and t.removed_at is null
       and t.primary_challenge is not null and t.week_start between v_t.starts_on and v_t.ends_on),
  cierres as (
    select w.*, s.closure
      from semanas w
      join app.sessions s on s.organization_id = p_organization_id and s.category_id = w.category_id
       and s.closure is not null and s.status <> 'cancelled'
       and (s.starts_at at time zone v_tz)::date between w.week_start and w.week_start + 6),
  por_reto as (
    select reto, usa_retos, count(*) as n, count(*) filter (where closure = 'si') as si,
           count(*) filter (where closure = 'a_veces') as a_veces, count(*) filter (where closure = 'todavia_no') as todavia_no
      from cierres group by reto, usa_retos),
  evals as (
    select e.player_id, e.scores, e.evaluated_on,
           case when e.evaluated_on >= v_t.ends_on - 13 then 'final' else 'inicial' end as momento,
           row_number() over (partition by e.player_id, (e.evaluated_on >= v_t.ends_on - 13) order by e.evaluated_on desc, e.created_at desc) as rn
      from app.player_evaluations e
      join app.players pl on pl.id = e.player_id and pl.archived_at is null
     where e.organization_id = p_organization_id and e.archived_at is null
       and e.evaluated_on between v_t.starts_on and v_t.ends_on),
  -- Escala 1–5 (las importadas de 0–10 se dividen entre 2); 0 o vacío = sin evidencia.
  puntos as (
    select x.player_id, x.momento, k.key,
           case when (select bool_or((v.value)::numeric > 5) from jsonb_each_text(x.scores) v where v.value ~ '^[0-9.]+$')
                then (x.scores->>k.key)::numeric / 2 else (x.scores->>k.key)::numeric end as valor
      from evals x
      cross join (values ('tecnica'), ('inteligencia'), ('intensidad'), ('mentalidad'), ('valores')) k(key)
     where x.rn = 1 and coalesce(x.scores->>k.key, '') ~ '^[0-9.]+$' and (x.scores->>k.key)::numeric > 0),
  pares as (
    select i.key, f.valor - i.valor as delta
      from puntos i join puntos f on f.player_id = i.player_id and f.key = i.key and f.momento = 'final'
     where i.momento = 'inicial')
  select jsonb_build_object(
    'season', jsonb_build_object('id', v_t.id, 'name', v_t.name),
    'funciono', jsonb_build_object(
      'sesiones', (select count(*) from cierres),
      'retos', coalesce((select jsonb_agg(jsonb_build_object('code', reto, 'baby', not usa_retos, 'n', n, 'si', si, 'aVeces', a_veces, 'todaviaNo', todavia_no)
                                          order by (si::numeric / n) desc, n desc) from por_reto), '[]'::jsonb)),
    'cambios', jsonb_build_object(
      'semanas', (select count(*) from semanas where base is not null),
      'cambiadas', (select count(*) from semanas where cambio),
      'motivos', coalesce((select jsonb_agg(jsonb_build_object('motivo', motivo, 'n', n) order by n desc, motivo)
                             from (select coalesce(nullif(btrim(motivo), ''), 'Sin motivo') as motivo, count(*) as n from semanas where cambio group by 1) m), '[]'::jsonb),
      'categorias', coalesce((select jsonb_agg(jsonb_build_object('name', categoria, 'n', n) order by n desc, categoria)
                                from (select categoria, count(*) as n from semanas where cambio group by categoria) m), '[]'::jsonb),
      -- ¿Funcionó mejor cuando cambiaron? % de "sí" en sesiones de semanas cambiadas vs de la base.
      'conCambio', (select jsonb_build_object('n', count(*), 'si', count(*) filter (where closure = 'si')) from cierres where cambio),
      'conBase', (select jsonb_build_object('n', count(*), 'si', count(*) filter (where closure = 'si')) from cierres where not cambio and base is not null)),
    'evolucion', jsonb_build_object(
      'inicial', (select count(distinct player_id) from puntos where momento = 'inicial'),
      'final', (select count(distinct player_id) from puntos where momento = 'final'),
      'vertientes', coalesce((select jsonb_agg(jsonb_build_object('key', key, 'n', n, 'delta', round(d, 1), 'sube', sube, 'baja', baja) order by key)
                                from (select key, count(*) as n, avg(delta) as d, count(*) filter (where delta > 0.5) as sube,
                                             count(*) filter (where delta < -0.5) as baja from pares group by key) v), '[]'::jsonb))));
end $$;
revoke all on function private.query_season_insights(uuid, uuid) from public, anon, authenticated;

create or replace function public.v2_season_insights(organization_id uuid, season_id uuid default null)
returns jsonb language sql stable security definer set search_path to '' as $$
  select private.query_season_insights(organization_id, season_id) $$;
revoke all on function public.v2_season_insights(uuid, uuid) from public, anon;
grant execute on function public.v2_season_insights(uuid, uuid) to authenticated;
;
