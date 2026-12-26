-- Avisos que llevan a lo que reportan, y sin montones repetidos (29/11/2026)
--
-- Presidencia: "yo le quiero dar clic a lo que mandaron... que me mande
-- directamente a ver el pedido, ver el reporte de la beca". Y: "sigue
-- apareciéndome todos, no los puedo marcar como leídos".
--
-- 1. La lista de avisos manda también sourceId (el pedido, etc.), para que la
--    pantalla abra lo que el aviso reporta.
-- 2. "Fichajes sin seguimiento" salía un aviso nuevo cada día y nunca se
--    quitaba el de ayer: 63 vivos. Ahora el nuevo archiva al anterior del
--    mismo club, y se archivan los repetidos que ya había (queda el último).

create or replace function private.query_avisos(p_organization_id uuid)
returns jsonb language plpgsql stable security definer set search_path to ''
as $$
declare v_uid uuid := auth.uid(); v_role text; v_pres boolean; v_seen timestamptz; v_out jsonb; v_pub boolean;
begin
  if not private.is_active_member(p_organization_id) then raise exception 'Not authorized'; end if;
  v_role := private.chat_my_role(p_organization_id); v_pres := private.is_presidency(p_organization_id);
  v_pub := private.has_any_module_access(p_organization_id, array['calendar','admin'], true);
  select seen_at into v_seen from app.announcement_seen where organization_id = p_organization_id and user_id = v_uid;
  with vis as (
    select a.*, coalesce(a.starts_at, a.published_at) as salio,
      (a.audience_type = 'club' or (a.audience_type = 'role' and a.audience_value = v_role)
        or (a.audience_type = 'user' and a.audience_value = v_uid::text)) as para_mi
    from app.announcements a
    where a.organization_id = p_organization_id and a.archived_at is null and (a.expires_at is null or a.expires_at > now())
      and (v_pres or a.published_by = v_uid or a.audience_type = 'club' or (a.audience_type = 'role' and a.audience_value = v_role)
           or (a.audience_type = 'user' and a.audience_value = v_uid::text))
      -- Un programado sólo lo ve antes de tiempo quien lo puede manejar.
      and (a.starts_at is null or a.starts_at <= now() or v_pres or a.published_by = v_uid)
  ), grp as (
    select (array_agg(a.id order by (a.audience_value = v_uid::text) desc, a.id))[1] as id,
      array_agg(a.id) as ids, bool_or(a.para_mi) as para_mi,
      a.title, a.body, a.source, (array_agg(a.source_id) filter (where a.source_id is not null))[1] as source_id, a.published_by, min(a.salio) as salio, max(a.starts_at) as starts_at, max(a.pinned_at) as pinned_at,
      min(a.audience_type) as audience_type, count(*) as n,
      array_agg(distinct a.audience_value) as valores
    from vis a
    group by a.title, a.body, a.source, a.published_by, a.starts_at,
      case when a.audience_type = 'user' then date_trunc('minute', a.published_at) end,
      case when a.audience_type = 'user' then null else a.id end
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', g.id, 'title', g.title, 'body', g.body, 'source', g.source, 'sourceId', g.source_id,
      'audienceType', case when g.n > 1 then 'users' else g.audience_type end,
      'audienceValue', case when g.n > 1 then null else g.valores[1] end,
      'recipients', case when g.audience_type = 'user' then (
          select coalesce(jsonb_agg(jsonb_build_object('userId', v, 'name', private.chat_name(v::uuid)) order by (v = v_uid::text) desc, v), '[]'::jsonb)
          from unnest(g.valores) v) end,
      'publishedAt', g.salio, 'author', case when g.published_by is null then 'TannerOS' else private.chat_name(g.published_by) end,
      'scheduledFor', case when g.starts_at > now() then g.starts_at end,
      'pinned', g.pinned_at is not null,
      'canManage', (v_pres or g.published_by = v_uid),
      'canAck', g.para_mi and g.published_by is distinct from v_uid and not coalesce(g.starts_at > now(), false),
      'acked', exists (select 1 from app.announcement_acks k where k.announcement_id = any(g.ids) and k.user_id = v_uid),
      'unread', not coalesce(g.starts_at > now(), false) and (v_seen is null or g.salio > v_seen),
      'reach', case when not (v_pres or g.published_by = v_uid) or g.starts_at > now() then null
        when g.audience_type in ('familias','categoria') then (
          select jsonb_build_object('total', count(*), 'seen', count(*) filter (where s.seen_at >= g.salio), 'familias', true)
          from private.family_audience_users(p_organization_id, g.audience_type, g.valores[1]) f
          left join app.announcement_seen s on s.organization_id = p_organization_id and s.user_id = f.user_id)
        else (
        select jsonb_build_object('total', count(*), 'seen', count(*) filter (where s.seen_at >= g.salio),
          'acked', count(*) filter (where exists (select 1 from app.announcement_acks k where k.announcement_id = any(g.ids) and k.user_id = m.user_id)))
        from public.organization_memberships m
        left join app.announcement_seen s on s.organization_id = m.organization_id and s.user_id = m.user_id
        where m.organization_id = p_organization_id and m.active and m.user_id is distinct from g.published_by
          and (g.audience_type = 'club' or (g.audience_type = 'role' and m.role = any(g.valores))
               or (g.audience_type = 'user' and m.user_id::text = any(g.valores)))) end
    ) order by (g.pinned_at is not null) desc, g.pinned_at desc, g.salio desc), '[]'::jsonb)
  into v_out from grp g;
  return jsonb_build_object('canPublish', v_pub, 'avisos', v_out,
    'categorias', case when v_pub then (select coalesce(jsonb_agg(c order by c), '[]'::jsonb) from (
        select distinct p.category c from app.players p where p.organization_id = p_organization_id and p.status = 'active' and nullif(trim(p.category), '') is not null) x) end);
end $$;

create or replace function private.sweep_stale_prospects()
 returns void
 language plpgsql
 security definer
 set search_path to 'pg_catalog', 'app', 'private'
as $function$
declare v_org uuid; v_n int; v_viejo record; v_hoy date := (now() at time zone 'America/Mexico_City')::date;
begin
  if extract(hour from now() at time zone 'America/Mexico_City') < 9 then return; end if;
  for v_org in select distinct organization_id from app.prospects where archived_at is null loop
    if exists(select 1 from app.announcements a where a.organization_id=v_org and a.source='prospects_stale'
               and (a.published_at at time zone 'America/Mexico_City')::date = v_hoy) then continue; end if;
    -- El resumen de hoy reemplaza al de ayer: uno solo vivo por club.
    update app.announcements set archived_at = now()
     where organization_id = v_org and source = 'prospects_stale' and archived_at is null;
    select count(*) into v_n from private.stale_prospect_rows(v_org);
    if v_n = 0 then continue; end if;
    select s.name, s.days into v_viejo from private.stale_prospect_rows(v_org) s order by s.days desc limit 1;
    perform private.publish_system_announcement(v_org,
      'Fichajes sin seguimiento: '||v_n,
      case when v_n=1 then '1 prospecto lleva' else v_n||' prospectos llevan' end
        ||' más de 7 días sin que nadie los contacte. El más antiguo: '||coalesce(nullif(v_viejo.name,''),'sin nombre')
        ||' ('||v_viejo.days||' días). Ábrelos en Fichajes.',
      'role','Operaciones','prospects_stale',null);
  end loop;
end $function$;

-- Los repetidos que ya había: se queda sólo el más reciente de cada club.
update app.announcements a set archived_at = now()
 where a.source = 'prospects_stale' and a.archived_at is null
   and exists (select 1 from app.announcements b where b.organization_id = a.organization_id and b.source = 'prospects_stale'
               and b.archived_at is null and b.published_at > a.published_at);
;
