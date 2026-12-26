-- h165 · La ficha llega a WhatsApp con la credencial y con día y hora (24/12/2026)
--
-- Presidencia: "que mandara con el mensaje la imagen... y así de que me
-- gustaría confirmar la ida de mi hijo a tal día, tal hora".
--
-- Una liga de WhatsApp no puede adjuntar imágenes; sí enseña la vista previa de
-- una liga. La credencial se guarda en privado y se ve en /ficha/<código>:
-- código al azar, 14 días, y sólo si la familia autorizó el uso de la imagen.
--
--   v2_public_class_times  la hora de entrenamiento de su categoría en los
--                          próximos días. Si no hay, no sale hora.
--   v2_public_ficha_liga   el código de su ficha (a la hora de registrarse).
--   v2_ficha_por_codigo    sólo para la función "ficha" (service_role).

create or replace function public.v2_public_class_times(club_key text, category text, birth_date date default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_org uuid := private.public_organization(club_key); v_hoy date := (now() at time zone 'America/Mexico_City')::date;
begin
  if v_org is null then raise exception 'Club unavailable'; end if;
  return coalesce((select jsonb_object_agg(x.dia, x.hora) from (
    select (s.starts_at at time zone 'America/Mexico_City')::date dia, to_char(min(s.starts_at at time zone 'America/Mexico_City'), 'HH24:MI') hora
    from app.sessions s
    where s.organization_id = v_org and s.session_type = 'training' and s.status <> 'cancelled'
      and s.category_id = private.trial_category(v_org, v2_public_class_times.category, v2_public_class_times.birth_date)
      and (s.starts_at at time zone 'America/Mexico_City')::date between v_hoy + 1 and v_hoy + 9
    group by 1) x), '{}'::jsonb);
end $$;

create or replace function public.v2_public_ficha_liga(club_key text, prospect_id uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_org uuid := private.public_organization(club_key); v_codigo text;
begin
  perform private.enforce_public_rate_limit('prospect_ficha_liga', 30, interval '1 hour');
  if v_org is null then raise exception 'Club unavailable'; end if;
  update app.prospects p
     set metadata = coalesce(p.metadata, '{}'::jsonb) || jsonb_build_object('ficha',
           jsonb_build_object('codigo', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')) || coalesce(p.metadata->'ficha', '{}'::jsonb))
   where p.id = v2_public_ficha_liga.prospect_id and p.organization_id = v_org and p.source = 'public_form'
     and p.image_consent and p.archived_at is null and p.created_at >= now() - interval '1 hour'
  returning p.metadata->'ficha'->>'codigo' into v_codigo;
  if v_codigo is null then raise exception 'Prospect not available'; end if;
  return v_codigo;
end $$;

create or replace function public.v2_ficha_por_codigo(codigo text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('nombre', split_part(btrim(p.first_name), ' ', 1),
      'ruta', 'organizations/' || p.organization_id || '/prospects/' || p.id || '/ficha.jpg')
  from app.prospects p
  where p.metadata->'ficha'->>'codigo' = v2_ficha_por_codigo.codigo and length(v2_ficha_por_codigo.codigo) = 64
    and p.image_consent and p.archived_at is null and p.created_at >= now() - interval '14 days' limit 1
$$;

create or replace function private.public_ficha_upload_allowed(p_name text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  if p_name !~ '^organizations/[0-9a-f-]{36}/prospects/[0-9a-f-]{36}/ficha\.jpg$' then return false; end if;
  return exists (select 1 from app.prospects p
    where p.id = split_part(p_name, '/', 4)::uuid and p.organization_id = split_part(p_name, '/', 2)::uuid
      and p.source = 'public_form' and p.image_consent and p.archived_at is null and p.created_at >= now() - interval '1 hour');
exception when others then return false;
end $$;
create policy tanneros_public_ficha_insert on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'tanneros-prospect-photos' and private.public_ficha_upload_allowed(name));

revoke all on function public.v2_public_class_times(text, text, date), public.v2_public_ficha_liga(text, uuid),
  public.v2_ficha_por_codigo(text), private.public_ficha_upload_allowed(text) from public, anon, authenticated;
grant execute on function public.v2_public_class_times(text, text, date), public.v2_public_ficha_liga(text, uuid),
  private.public_ficha_upload_allowed(text) to anon, authenticated, service_role;
grant execute on function public.v2_ficha_por_codigo(text) to service_role;
notify pgrst, 'reload schema';
;
