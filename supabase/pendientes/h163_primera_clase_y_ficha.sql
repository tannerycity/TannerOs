-- h163 · Primera clase y ficha por WhatsApp en el registro (23/12/2026)
--
-- Presidencia: "sí, que elijan el día de su primera clase" y "¿cómo lo puedo
-- medir?" (cuántos mandan su ficha por WhatsApp).
--
--   v2_public_trial_days    los próximos entrenamientos por categoría, del
--                           horario de Formación, sin cancelados ni partidos.
--   v2_public_ficha         el día que pidió la familia. NO aparta ni confirma:
--                           no toca status ni next_action_at, así el niño sigue
--                           en "por atender" hasta que el club le confirme.
--   v2_public_ficha_whatsapp  la familia tocó "Enviar mi ficha". Es el toque,
--                           no la entrega: WhatsApp no avisa si lo mandó.
--   v2_prospect_fichas      lo anterior, para Fichajes (staff con permiso).
--
-- Todo vive en app.prospects.metadata->'ficha'. Sin tablas ni columnas nuevas.

create or replace function private.trial_days(p_organization_id uuid)
returns table(category_name text, starts_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.name, e.starts_at
  from app.categories c
  cross join lateral (
    select x.starts_at
    from private.expected_sessions(p_organization_id, (now() at time zone 'America/Mexico_City')::date,
                                   (now() at time zone 'America/Mexico_City')::date + 28, c.id) x
    -- Tres horas de margen: que el club alcance a leer el mensaje.
    where x.starts_at > now() + interval '3 hours'
    order by x.starts_at limit 6
  ) e
  where c.organization_id = p_organization_id and c.status = 'active'
$$;
revoke all on function private.trial_days(uuid) from public, anon, authenticated;

create or replace function public.v2_public_trial_days(club_key text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_org uuid := private.public_organization(club_key);
begin
  if v_org is null then raise exception 'Club unavailable'; end if;
  return coalesce((select jsonb_object_agg(t.category_name, t.dias)
    from (select d.category_name, jsonb_agg(d.starts_at order by d.starts_at) dias
          from private.trial_days(v_org) d group by d.category_name) t), '{}'::jsonb);
end $$;

create or replace function public.v2_public_ficha(club_key text, prospect_id uuid, first_class_at timestamptz default null)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_org uuid := private.public_organization(club_key); v_cat text;
begin
  perform private.enforce_public_rate_limit('prospect_ficha', 30, interval '1 hour');
  if v_org is null then raise exception 'Club unavailable'; end if;
  select p.category_interest into v_cat from app.prospects p
   where p.id = v2_public_ficha.prospect_id and p.organization_id = v_org and p.source = 'public_form'
     and p.archived_at is null and p.created_at >= now() - interval '1 hour';
  if not found then raise exception 'Prospect not available'; end if;
  if first_class_at is not null and not exists (
    select 1 from private.trial_days(v_org) d where d.category_name = v_cat and d.starts_at = first_class_at
  ) then raise exception 'Day not available'; end if;
  update app.prospects p
     set metadata = coalesce(p.metadata, '{}'::jsonb) || jsonb_build_object('ficha',
           coalesce(p.metadata->'ficha', '{}'::jsonb) || jsonb_build_object('firstClassAt', first_class_at))
   where p.id = v2_public_ficha.prospect_id and p.organization_id = v_org;
  return true;
end $$;

create or replace function public.v2_public_ficha_whatsapp(club_key text, prospect_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_org uuid := private.public_organization(club_key);
begin
  perform private.enforce_public_rate_limit('prospect_ficha_whatsapp', 30, interval '1 hour');
  if v_org is null then raise exception 'Club unavailable'; end if;
  update app.prospects p
     set metadata = coalesce(p.metadata, '{}'::jsonb) || jsonb_build_object('ficha',
           jsonb_build_object('whatsappAt', now()) || coalesce(p.metadata->'ficha', '{}'::jsonb))
   where p.id = v2_public_ficha_whatsapp.prospect_id and p.organization_id = v_org and p.source = 'public_form'
     and p.archived_at is null and p.created_at >= now() - interval '1 day';
  return found;
end $$;

create or replace function public.v2_prospect_fichas(organization_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.has_module_access(v2_prospect_fichas.organization_id, 'prospects', false) then raise exception 'Not authorized'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', p.id,
             'firstClassAt', p.metadata->'ficha'->>'firstClassAt', 'whatsappAt', p.metadata->'ficha'->>'whatsappAt'))
    from app.prospects p
    where p.organization_id = v2_prospect_fichas.organization_id and p.archived_at is null and p.metadata ? 'ficha'), '[]'::jsonb);
end $$;

revoke all on function public.v2_public_trial_days(text), public.v2_public_ficha(text, uuid, timestamptz),
  public.v2_public_ficha_whatsapp(text, uuid), public.v2_prospect_fichas(uuid) from public, anon, authenticated;
grant execute on function public.v2_public_trial_days(text), public.v2_public_ficha(text, uuid, timestamptz),
  public.v2_public_ficha_whatsapp(text, uuid) to anon, authenticated, service_role;
grant execute on function public.v2_prospect_fichas(uuid) to authenticated, service_role;
notify pgrst, 'reload schema';
