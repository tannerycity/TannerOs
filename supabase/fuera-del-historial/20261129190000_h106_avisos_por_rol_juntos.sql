-- h106 · Un aviso que va a varias áreas sale UNA vez (29/11/2026)
--
-- Presidencia: "Pedido nuevo PED-2026-00025" le salía repetido en Avisos.
-- Causa: el aviso de pedido nuevo (a3) se guarda una vez por área que ve
-- Tienda (Marketing, Operaciones, Presidencia, Taquilla). Presidencia ve
-- todos los avisos del club, y la lista ya juntaba los avisos personales
-- iguales (d5) pero no los que iban a varias áreas: salía uno por área.
--
-- Cambio, sólo de lectura: query_avisos junta también los avisos por área
-- iguales (mismo título, texto, origen y autor, publicados en el mismo
-- minuto). La tarjeta dice "Marketing, Operaciones, Presidencia y Taquilla".
-- Enterado, alcance y leídos ya trabajan con todos los ids del grupo.
-- No borra ni cambia ningún aviso guardado.
--
-- Va después de 20261129181253_avisos_con_destino_y_sin_repetidos: parte de
-- esa misma versión de query_avisos y sólo le agrega el agrupado por área.

create or replace function private.query_avisos(p_organization_id uuid)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to ''
as $function$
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
    select (array_agg(a.id order by (a.audience_value = v_uid::text) desc, (a.audience_value = v_role) desc, a.id))[1] as id,
      array_agg(a.id) as ids, bool_or(a.para_mi) as para_mi,
      a.title, a.body, a.source, (array_agg(a.source_id) filter (where a.source_id is not null))[1] as source_id, a.published_by, min(a.salio) as salio, max(a.starts_at) as starts_at, max(a.pinned_at) as pinned_at,
      min(a.audience_type) as audience_type, count(*) as n,
      array_agg(distinct a.audience_value) as valores
    from vis a
    group by a.title, a.body, a.source, a.published_by, a.starts_at,
      -- h106: los avisos por área iguales también van juntos, como los personales.
      case when a.audience_type in ('user', 'role') then date_trunc('minute', a.published_at) end,
      case when a.audience_type in ('user', 'role') then a.audience_type::text else a.id::text end
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', g.id, 'title', g.title, 'body', g.body, 'source', g.source, 'sourceId', g.source_id,
      'audienceType', case when g.n > 1 and g.audience_type = 'user' then 'users' else g.audience_type end,
      'audienceValue', case
        when g.n > 1 and g.audience_type = 'role' and cardinality(g.valores) > 1 then
          array_to_string(g.valores[1:cardinality(g.valores) - 1], ', ') || ' y ' || g.valores[cardinality(g.valores)]
        when g.n > 1 and g.audience_type = 'user' then null
        else g.valores[1] end,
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
end $function$;
