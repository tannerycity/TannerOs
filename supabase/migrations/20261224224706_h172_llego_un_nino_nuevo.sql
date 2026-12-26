-- h172 · Llegó un niño nuevo (Presidencia, 24/12/2026): "no solo para Alexis,
-- sino para cualquier profe... que le tome esos datos y ya nos sirve a nosotros".
-- Quien entrena o ve jugadores apunta lo básico y el niño cae en Fichajes.
-- No da acceso a Fichajes: sólo apunta. No crea jugador ni cargos.
create function private.command_walk_in_prospect(
  p_organization_id uuid, p_first_name text, p_last_name text, p_birth_date date,
  p_goalkeeper boolean, p_guardian_name text, p_phone text, p_consent boolean, p_privacy_version text
) returns jsonb
language plpgsql security definer set search_path to ''
as $$
declare
  v_id uuid; v_folio text; v_phone text; v_cat text; v_quien text;
  v_hoy date := (now() at time zone 'America/Mexico_City')::date;
  v_first text := regexp_replace(trim(coalesce(p_first_name,'')), '\s+', ' ', 'g');
  v_last text := regexp_replace(trim(coalesce(p_last_name,'')), '\s+', ' ', 'g');
  v_papa text := regexp_replace(trim(coalesce(p_guardian_name,'')), '\s+', ' ', 'g');
begin
  if not private.has_any_module_access(p_organization_id, array['attendance','scouting','prospects'], true) then raise exception 'Not authorized'; end if;
  if not private.module_enabled(p_organization_id, 'prospects') then raise exception 'Este club no tiene Fichajes.'; end if;
  if length(v_first) not between 2 and 80 then raise exception 'Falta el nombre.'; end if;
  if length(v_last) not between 2 and 80 then raise exception 'Faltan los apellidos.'; end if;
  if p_birth_date is null or p_birth_date > v_hoy or p_birth_date < v_hoy - interval '80 years' then raise exception 'Revisa la fecha de nacimiento.'; end if;
  if length(v_papa) not between 2 and 120 then raise exception 'Falta el nombre del papá o la mamá.'; end if;
  begin v_phone := private.normalize_public_phone(p_phone); exception when others then v_phone := null; end;
  if v_phone is null then raise exception 'Revisa el celular: son 10 dígitos.'; end if;
  if p_consent is distinct from true then raise exception 'Falta que el papá o la mamá esté de acuerdo.'; end if;
  if length(trim(coalesce(p_privacy_version,''))) < 4 then raise exception 'Privacy notice version required'; end if;

  -- Dos toques, dos profes o el papá que ya lo había registrado: uno solo.
  perform pg_advisory_xact_lock(hashtextextended(p_organization_id::text || lower(v_first || v_last) || p_birth_date, 172));
  select c.name into v_cat from app.categories c where c.id = private.trial_category(p_organization_id, null, p_birth_date);
  select p.id, p.folio into v_id, v_folio from app.prospects p
   where p.organization_id = p_organization_id and p.archived_at is null and p.status not in ('converted','archived')
     and p.birth_date = p_birth_date and lower(trim(p.first_name)) = lower(v_first) and lower(trim(coalesce(p.last_name,''))) = lower(v_last)
   order by p.created_at desc limit 1;
  if v_id is not null then
    return jsonb_build_object('id', v_id, 'folio', v_folio, 'category', v_cat, 'already', true);
  end if;

  v_quien := private.current_actor_label(p_organization_id);
  v_folio := private.next_prospect_folio(p_organization_id);
  insert into app.prospects(organization_id, first_name, last_name, birth_date, phone, guardian_name, source, source_channel,
    interest_type, registration_type, category_interest, purpose, status, photo_required, privacy_notice_version,
    data_consent, data_consent_at, image_consent, folio, notes, metadata)
  values (p_organization_id, v_first, v_last, p_birth_date, v_phone, v_papa, 'staff_walk_in', 'Cancha',
    case when p_goalkeeper then 'goalkeeper' else 'player' end, case when p_goalkeeper then 'goalkeeper' else 'player' end,
    v_cat, 'Llegó a la cancha', 'new', false, trim(p_privacy_version), true, now(), false, v_folio,
    'Lo apuntó ' || v_quien || ' en la cancha.', jsonb_build_object('walkIn', jsonb_build_object('by', auth.uid(), 'at', now())))
  returning id into v_id;
  insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload)
  values (p_organization_id, 'ProspectRegistered', 'prospect', v_id,
    jsonb_build_object('source', 'staff_walk_in', 'by', auth.uid(), 'folio', v_folio, 'dataConsent', true));
  perform private.publish_system_announcement(p_organization_id, 'Llegó un niño nuevo: ' || v_first,
    v_quien || ' lo apuntó en la cancha' || coalesce(' (' || v_cat || ')', '') || '. Ya está en Fichajes: mándale mensaje a su familia.',
    'role', 'Presidencia', 'prospect_walk_in', v_id);
  return jsonb_build_object('id', v_id, 'folio', v_folio, 'category', v_cat, 'already', false);
end $$;
revoke all on function private.command_walk_in_prospect(uuid,text,text,date,boolean,text,text,boolean,text) from public, anon, authenticated;

create function public.v2_walk_in_prospect(
  organization_id uuid, first_name text, last_name text, birth_date date, goalkeeper boolean,
  guardian_name text, phone text, data_consent boolean, privacy_notice_version text
) returns jsonb
language sql security definer set search_path to ''
as $$ select private.command_walk_in_prospect(organization_id, first_name, last_name, birth_date, goalkeeper, guardian_name, phone, data_consent, privacy_notice_version) $$;
revoke all on function public.v2_walk_in_prospect(uuid,text,text,date,boolean,text,text,boolean,text) from public, anon;
grant execute on function public.v2_walk_in_prospect(uuid,text,text,date,boolean,text,text,boolean,text) to authenticated, service_role;;
