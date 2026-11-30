-- C7 · La agenda pública dice qué días NO hay entrenamiento y por qué (30/11/2026)
--
-- Presidencia: "un día que no se vaya a entrenar por asueto o por X razón, que
-- aparezca en rojo: no hay entrenamiento por esto". El director ya lo captura en
-- Plan del mes (cancelación con motivo); la agenda pública solo borraba el
-- entrenamiento. Ahora manda un aviso por día y motivo, con sus categorías
-- (sin categorías = todo el club). Solo cuando el mes está publicado.

do $migracion$
declare d text; n int;
begin
  d := pg_get_functiondef('private.public_calendar(text,timestamptz,timestamptz)'::regprocedure);
  if position('''sin_entreno''' in d) > 0 then return; end if;
  n := length(d);
  d := replace(d, $m$      union all
      select r.sort_at, r.item - 'sourceId' from private.calendar_rule_items(v_org,p_from,p_to) r$m$,
  $n$      union all
      select make_timestamptz(extract(year from x.date)::int,extract(month from x.date)::int,extract(day from x.date)::int,12,0,0,v_tz),
        jsonb_build_object('source','sin_entreno','title',x.reason,
          'startsAt',make_timestamptz(extract(year from x.date)::int,extract(month from x.date)::int,extract(day from x.date)::int,12,0,0,v_tz),
          'endsAt',null,'allDay',true,'kind','no_training','family','closed','location',null,'status','scheduled',
          'detail',x.cats)
      from (
        select e.date, coalesce(nullif(btrim(e.reason),''),'Sin entrenamiento') as reason,
               case when bool_or(e.category_id is null) then null
                    else string_agg(distinct c.name, ' · ') end as cats
        from app.schedule_exceptions e
        left join app.categories c on c.id=e.category_id and c.organization_id=e.organization_id
        where e.organization_id=v_org and e.kind='cancelacion' and e.voided_at is null
          and e.date >= (p_from at time zone v_tz)::date and e.date < (p_to at time zone v_tz)::date
        group by e.date, coalesce(nullif(btrim(e.reason),''),'Sin entrenamiento')
      ) x
      union all
      select r.sort_at, r.item - 'sourceId' from private.calendar_rule_items(v_org,p_from,p_to) r$n$);
  if length(d) = n then raise exception 'public_calendar: no encontré dónde agregar los días sin entrenamiento'; end if;
  execute d;
end
$migracion$;
