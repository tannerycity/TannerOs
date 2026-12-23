-- h163 · Primera clase y ficha por WhatsApp en el registro (23/12/2026)
--
-- Presidencia: "sí, que elijan el día de su primera clase" y "¿cómo lo puedo
-- medir?" (cuántos mandan su ficha por WhatsApp).
--
--   v2_public_ficha         el día que pidió la familia: lunes, martes o miércoles
--                           de la semana siguiente (Presidencia: "siempre", se
--                           haya publicado o no el horario). NO aparta ni confirma:
--                           no toca status ni next_action_at, así el niño sigue
--                           en "por atender" hasta que el club le confirme.
--   v2_public_ficha_whatsapp  la familia tocó "Enviar mi ficha". Es el toque,
--                           no la entrega: WhatsApp no avisa si lo mandó.
--   v2_prospect_fichas      lo anterior, para Fichajes (staff con permiso).
--
-- Todo vive en app.prospects.metadata->'ficha'. Sin tablas ni columnas nuevas.

create or replace function public.v2_public_ficha(club_key text, prospect_id uuid, first_class_on date default null)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_org uuid := private.public_organization(club_key); v_hoy date := (now() at time zone 'America/Mexico_City')::date;
begin
  perform private.enforce_public_rate_limit('prospect_ficha', 30, interval '1 hour');
  if v_org is null then raise exception 'Club unavailable'; end if;
  -- Del domingo (mañana es lunes) al lunes (faltan 9 días para el miércoles).
  -- El 0 es quien abrió el domingo y mandó pasada la medianoche.
  if first_class_on is not null and (extract(isodow from first_class_on) > 3 or first_class_on - v_hoy not between 0 and 9)
    then raise exception 'Day not available'; end if;
  update app.prospects p
     set metadata = coalesce(p.metadata, '{}'::jsonb) || jsonb_build_object('ficha',
           coalesce(p.metadata->'ficha', '{}'::jsonb) || jsonb_build_object('firstClassOn', first_class_on))
   where p.id = v2_public_ficha.prospect_id and p.organization_id = v_org and p.source = 'public_form'
     and p.archived_at is null and p.created_at >= now() - interval '1 hour';
  if not found then raise exception 'Prospect not available'; end if;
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
             'firstClassOn', p.metadata->'ficha'->>'firstClassOn', 'whatsappAt', p.metadata->'ficha'->>'whatsappAt'))
    from app.prospects p
    where p.organization_id = v2_prospect_fichas.organization_id and p.archived_at is null and p.metadata ? 'ficha'), '[]'::jsonb);
end $$;

revoke all on function public.v2_public_ficha(text, uuid, date),
  public.v2_public_ficha_whatsapp(text, uuid), public.v2_prospect_fichas(uuid) from public, anon, authenticated;
grant execute on function public.v2_public_ficha(text, uuid, date),
  public.v2_public_ficha_whatsapp(text, uuid) to anon, authenticated, service_role;
grant execute on function public.v2_prospect_fichas(uuid) to authenticated, service_role;
notify pgrst, 'reload schema';
;
