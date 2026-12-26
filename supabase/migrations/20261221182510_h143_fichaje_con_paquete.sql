-- h143 · Fichaje con paquete (Presidencia, 21/12/2026: "Fichaje con paquete").
--
-- Con el Tarifario 2027 como fuente única (h142), un fichaje ya no nace con
-- "la cuota de su categoría" ni con un número escrito a mano: se elige su
-- paquete (categoría + días) y la cuota sale del tarifario. Así no se vuelven
-- a juntar Tanners "con cobro por configurar".
--   · v2_fichaje_paquetes: los paquetes que se pueden elegir, con su precio
--     del mes de alta y el mínimo con beca, y el grupo de cada categoría.
--   · v2_convert_prospect_with_package: ficha, le pone su paquete y su cuota.
--     Con beca (sólo Presidencia, regla del tarifario): queda registrada como
--     beca y nunca por debajo del mínimo del tarifario.
--   · Primeros pasos: con paquetes, "Cuotas por categoría" pasa a "Tu tarifario".
-- El fichaje de antes (cuota escrita) se queda para clubes sin paquetes.

create or replace function private.query_onboarding_readiness(p_organization_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog', 'public', 'app', 'private'
as $function$
declare
  v_org public.organizations%rowtype;
  v_members integer := 0;
  v_players integer := 0;
  v_player_review integer := 0;
  v_billing_review integer := 0;
  v_cats integer := 0;
  v_cats_sin_cuota integer := 0;
  v_docs_pend integer := 0;
  v_tiene_aviso boolean := false;
  v_escudo boolean := false;
  v_clabe boolean := false;
  v_paqs integer := 0;
  v_paqs_sin_precio integer := 0;
  v_familias integer := 0;
  v_checks jsonb := '[]'::jsonb;
  v_ready integer := 0;
  v_total integer := 0;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if not private.has_module_access(p_organization_id, 'admin', false) then raise exception 'Not authorized'; end if;
  select * into v_org from public.organizations where id = p_organization_id;
  if v_org.id is null then raise exception 'Organization not found'; end if;

  select count(*) into v_members from public.organization_memberships where organization_id = p_organization_id and active;
  select count(*), count(*) filter (where needs_review) into v_players, v_player_review
    from app.players where organization_id = p_organization_id and archived_at is null and status = 'active';
  -- Sólo los cobros de Tanners activos: una baja con su perfil cerrado ya no
  -- es algo que el club tenga que revisar.
  select count(*) into v_billing_review
    from app.billing_profiles b
    join app.players p on p.id = b.player_id and p.organization_id = b.organization_id
   where b.organization_id = p_organization_id
     and (b.needs_review or b.status = 'review')
     and coalesce(b.status, '') <> 'closed'
     and p.archived_at is null and p.status = 'active';
  select count(*), count(*) filter (where monthly_fee is null) into v_cats, v_cats_sin_cuota
    from app.categories where organization_id = p_organization_id and status = 'active';
  select count(*) filter (where body like '%[PENDIENTE:%'), bool_or(code = 'privacidad')
    into v_docs_pend, v_tiene_aviso
    from app.consent_documents where organization_id = p_organization_id and active;
  -- h143: con paquetes, la cuota sale del tarifario (Paquetes), no de la categoría.
  select count(*), count(*) filter (where private.package_price(k.id, private.tariff_month()) is null)
    into v_paqs, v_paqs_sin_precio
    from app.club_packages k where k.organization_id = p_organization_id and k.active;
  select count(*) into v_familias from app.club_family_packages f where f.organization_id = p_organization_id and f.active;
  v_escudo := coalesce(v_org.branding#>>'{assets,logo}', v_org.branding#>>'{assets,mark}', '') <> '';
  v_clabe := coalesce(v_org.settings#>>'{paymentInstructions,transfer,clabe}', '') <> '';

  v_checks := jsonb_build_array(
    jsonb_build_object('code', 'escudo', 'label', 'Tu escudo y colores',
      'status', case when v_escudo then 'ready' else 'warning' end,
      'detail', case when v_escudo then 'Tu escudo ya sale en la app, el registro y la tienda.' else 'Sube tu escudo: sale en la app, en el registro de familias y en la tienda.' end,
      'href', '/admin/branding/', 'cta', 'Subir escudo'),
    jsonb_build_object('code', 'aviso', 'label', 'Tu aviso de privacidad',
      'status', case when not coalesce(v_tiene_aviso, false) then 'blocker' when v_docs_pend > 0 then 'blocker' else 'ready' end,
      'detail', case when not coalesce(v_tiene_aviso, false) then 'Tu club no tiene aviso de privacidad: lo necesitas para registrar menores.'
                     when v_docs_pend > 0 then 'Falta tu domicilio y tu correo de contacto. Es obligatorio para registrar menores.'
                     else 'Completo y publicado.' end,
      'href', '/admin/centro-tanner/', 'cta', 'Completar aviso'),
    case when v_paqs > 0 then
      jsonb_build_object('code', 'cuotas', 'label', 'Tu tarifario', 'mode', 'tarifario',
        'status', case when v_paqs_sin_precio > 0 then 'warning' else 'ready' end,
        'detail', case when v_paqs_sin_precio > 0 then v_paqs_sin_precio || ' de ' || v_paqs || ' paquetes sin precio.'
                       else v_paqs || ' paquetes con precio' || case when v_familias > 0 then ' · ' || v_familias || ' de hermanos' else '' end || '. Al fichar se elige paquete.' end,
        'href', '/paquetes/?ver=precios', 'cta', 'Abrir tarifario')
    else
      jsonb_build_object('code', 'cuotas', 'label', 'Cuotas por categoría',
        'status', case when v_cats = 0 then 'blocker' when v_cats_sin_cuota > 0 then 'warning' else 'ready' end,
        'detail', case when v_cats = 0 then 'Crea tus categorías y su mensualidad.'
                       when v_cats_sin_cuota > 0 then v_cats_sin_cuota || ' de ' || v_cats || ' categorías sin mensualidad.'
                       else v_cats || ' categorías con su mensualidad.' end,
        'href', '/taquilla/?ver=montos', 'cta', 'Poner cuotas')
    end,
    jsonb_build_object('code', 'cobro', 'label', 'Datos para que te paguen',
      'status', case when v_clabe then 'ready' else 'warning' end,
      'detail', case when v_clabe then 'Las familias ven tu banco y CLABE al pagar.' else 'Pon tu banco y CLABE: salen en los mensajes de cobro y en la tienda.' end,
      'href', '/admin/club/#cobro', 'cta', 'Poner datos de pago'),
    jsonb_build_object('code', 'jugadores', 'label', 'Tus jugadores',
      'status', case when v_players = 0 then 'blocker' when v_player_review > 0 or v_billing_review > 0 then 'warning' else 'ready' end,
      'detail', case when v_players = 0 then 'Trae tu lista de Excel: en 5 minutos tienes a todos.'
                     when v_billing_review > 0 then v_players || ' jugadores · ' || v_billing_review
                          || case when v_billing_review = 1 then ' tiene su cobro por configurar.' else ' tienen su cobro por configurar.' end
                     when v_player_review > 0 then v_players || ' jugadores · ' || v_player_review || ' por revisar (fecha o tutor).'
                     else v_players || ' jugadores activos.' end,
      'href', case when v_players = 0 then '/jugadores/importar/'
                   when v_billing_review > 0 then '/jugadores/?ver=cobro'
                   else '/jugadores/' end,
      'cta', case when v_players = 0 then 'Importar desde Excel'
                  when v_billing_review > 0 then 'Ver ' || case when v_billing_review = 1 then 'cuál' else 'los ' || v_billing_review end
                  else 'Revisar jugadores' end),
    jsonb_build_object('code', 'equipo', 'label', 'Tu equipo',
      'status', case when v_members >= 2 then 'ready' else 'warning' end,
      'detail', case when v_members >= 2 then v_members || ' personas con acceso.' else 'Invita a tus profes y a quien cobra: cada quien ve sólo lo suyo.' end,
      'href', '/usuarios/', 'cta', 'Invitar')
  );
  -- El corte del sistema anterior sólo importa mientras está pendiente. Hecho,
  -- desaparece. Lo cierra quien administra la plataforma: no hay liga.
  if v_org.settings ? 'legacyCutoverStatus' and coalesce(v_org.settings->>'legacyCutoverStatus', '') <> 'complete' then
    v_checks := v_checks || jsonb_build_object('code', 'cutover', 'label', 'Despedir el sistema anterior',
      'status', 'warning',
      'detail', 'Falta confirmar que los últimos datos del sistema anterior ya están aquí. Lo cerramos contigo.',
      'href', null, 'cta', null);
  end if;

  select count(*), count(*) filter (where x->>'status' = 'ready') into v_total, v_ready from jsonb_array_elements(v_checks) x;
  return jsonb_build_object('checks', v_checks, 'ready', v_ready, 'total', v_total,
    'percent', case when v_total = 0 then 0 else round(v_ready * 100.0 / v_total) end,
    'summary', jsonb_build_object('members', v_members, 'players', v_players, 'billingReview', v_billing_review, 'docsPending', v_docs_pend));
end;
$function$;

-- El precio de un paquete para un mes; si ese mes aún no tiene precio, el
-- primero que sí (p. ej. Tanner 2 días existe desde enero 2027).
create or replace function private.package_price_from(p_package_id uuid, p_period date)
returns numeric language sql stable security definer set search_path to '' as $$
  select coalesce(private.package_price(p_package_id, p_period),
    (select pp.monthly_fee from app.club_package_prices pp where pp.package_id = p_package_id
       and pp.effective_from > date_trunc('month', p_period)::date order by pp.effective_from limit 1))
$$;
create or replace function private.package_scholarship_min_from(p_package_id uuid, p_period date)
returns numeric language sql stable security definer set search_path to '' as $$
  select case when private.package_price(p_package_id, p_period) is not null then private.package_scholarship_min(p_package_id, p_period)
    else (select pp.scholarship_min_fee from app.club_package_prices pp where pp.package_id = p_package_id
            and pp.effective_from > date_trunc('month', p_period)::date order by pp.effective_from limit 1) end
$$;

create or replace function private.query_fichaje_packages(p_organization_id uuid, p_joined_at date)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare v_mes date := date_trunc('month', coalesce(p_joined_at, (now() at time zone 'America/Mexico_City')::date))::date;
begin
  if not private.has_module_access(p_organization_id, 'players', true) then raise exception 'Not authorized'; end if;
  return jsonb_build_object(
    'canScholarship', private.is_presidency(p_organization_id),
    'categories', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name,
        'group', private.category_package_group(c.name, c.package_group)) order by c.name)
      from app.categories c where c.organization_id = p_organization_id and c.status = 'active'), '[]'::jsonb),
    'packages', coalesce((select jsonb_agg(jsonb_build_object('code', k.code, 'name', k.name, 'audience', k.audience,
        'days', k.days_per_week, 'goalkeeperDays', k.goalkeeper_days,
        'price', private.package_price_from(k.id, v_mes), 'scholarshipMin', private.package_scholarship_min_from(k.id, v_mes)) order by k.sort_order)
      from app.club_packages k where k.organization_id = p_organization_id and k.active), '[]'::jsonb));
end $$;
revoke all on function private.query_fichaje_packages(uuid, date) from public, anon, authenticated;
create or replace function public.v2_fichaje_paquetes(organization_id uuid, joined_at date default null)
returns jsonb language sql stable security definer set search_path to '' as $$ select private.query_fichaje_packages(organization_id, joined_at) $$;
revoke all on function public.v2_fichaje_paquetes(uuid, date) from public, anon;
grant execute on function public.v2_fichaje_paquetes(uuid, date) to authenticated;

create or replace function private.command_convert_prospect_with_package(p_organization_id uuid, p_prospect_id uuid, p_category_id uuid,
  p_package_code text, p_joined_at date, p_jersey_number text, p_position text, p_scholarship_fee numeric, p_scholarship_reason text)
returns uuid language plpgsql security definer set search_path to '' as $$
declare k app.club_packages%rowtype; v_grupo text; v_cat text; v_alta date := coalesce(p_joined_at, (now() at time zone 'America/Mexico_City')::date);
  v_mes date; v_precio numeric; v_min numeric; v_cuota numeric; v_player uuid; v_motivo text := nullif(btrim(coalesce(p_scholarship_reason, '')), '');
  v_ya uuid;
begin
  if not private.has_module_access(p_organization_id, 'players', true) or not private.has_module_access(p_organization_id, 'prospects', true)
  then raise exception 'Not authorized'; end if;
  v_mes := date_trunc('month', v_alta)::date;
  select converted_player_id into v_ya from app.prospects where id = p_prospect_id and organization_id = p_organization_id;
  if v_ya is not null then return v_ya; end if;
  if p_category_id is null then raise exception 'Elige la categoría: de ella depende qué paquetes puede llevar.'; end if;
  select c.name, private.category_package_group(c.name, c.package_group) into v_cat, v_grupo
    from app.categories c where c.id = p_category_id and c.organization_id = p_organization_id and c.status = 'active';
  if v_grupo is null then raise exception 'Invalid category'; end if;
  select * into k from app.club_packages where organization_id = p_organization_id and code = p_package_code and active;
  if not found then raise exception 'Elige su paquete.'; end if;
  if k.audience in ('tanner', 'baby') and k.audience <> v_grupo then
    raise exception '% es para %, y la categoría es %.', k.name, case k.audience when 'baby' then 'Baby Tanner y T6' else 'Tanners' end, v_cat;
  end if;
  v_precio := private.package_price_from(k.id, v_mes);
  if v_precio is null then raise exception '% todavía no tiene precio. Ponle precio en Paquetes.', k.name; end if;
  v_cuota := v_precio;
  if p_scholarship_fee is not null then
    if not private.is_presidency(p_organization_id) then raise exception 'Los precios con beca los autoriza Presidencia.'; end if;
    if v_motivo is null or length(v_motivo) < 5 then raise exception 'Escribe por qué tiene beca (al menos 5 letras).'; end if;
    v_min := private.package_scholarship_min_from(k.id, v_mes);
    if p_scholarship_fee > v_precio then raise exception 'Con beca no puede pagar más que el precio público (%).', v_precio; end if;
    if v_min is not null and p_scholarship_fee < v_min then raise exception 'Con beca, lo mínimo del tarifario para % es %.', k.name, v_min; end if;
    if p_scholarship_fee < 0 then raise exception 'La cuota con beca va de $0 en adelante.'; end if;
    v_cuota := p_scholarship_fee;
  end if;

  v_player := private.convert_prospect_core(p_organization_id, p_prospect_id, p_category_id, v_cuota, v_alta, p_jersey_number, p_position);
  update app.billing_profiles set package_id = k.id, plan_id = null, is_exempt = (v_cuota = 0),
         fee_note = 'Paquete ' || k.name || ' (fichaje)' || case when p_scholarship_fee is not null then ' con beca: ' || v_motivo else '' end,
         updated_at = now()
   where organization_id = p_organization_id and player_id = v_player;
  if p_scholarship_fee is not null and p_scholarship_fee < v_precio then
    -- La beca queda como beca: si el paquete sube de precio, sigue pagando lo autorizado.
    insert into app.player_benefits(organization_id, player_id, benefit_type, calculation_type, override_amount, starts_on, notes, priority)
    values (p_organization_id, v_player, 'scholarship_partial', 'override_amount', p_scholarship_fee, v_alta, 'Beca al fichar: ' || v_motivo, 100);
  end if;
  -- Paquete de porteros: lo inscribe en la academia con costo $0 (va en el paquete).
  if k.audience = 'porteros' then
    insert into app.academy_enrollments(organization_id, academy_id, player_id, starts_on, agreed_fee, status, notes)
    select p_organization_id, a.id, v_player, v_alta, 0, 'active', 'Paquete ' || k.name || ' (fichaje)'
      from app.academies a where a.organization_id = p_organization_id and a.academy_type = 'goalkeeper' and a.status = 'active' and a.archived_at is null
      order by a.created_at limit 1;
  end if;
  insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload, actor_user_id)
  values (p_organization_id, 'PlayerPackageSet', 'player', v_player,
    jsonb_build_object('package', k.code, 'packageName', k.name, 'price', v_precio, 'fee', v_cuota, 'from', v_mes,
      'reason', 'Fichaje' || case when p_scholarship_fee is not null then ' con beca: ' || v_motivo else '' end), (select auth.uid()));
  return v_player;
end $$;
revoke all on function private.command_convert_prospect_with_package(uuid, uuid, uuid, text, date, text, text, numeric, text) from public, anon, authenticated;
create or replace function public.v2_convert_prospect_with_package(organization_id uuid, prospect_id uuid, category_id uuid, package_code text,
  joined_at date default null, jersey_number text default null, player_position text default null,
  scholarship_fee numeric default null, scholarship_reason text default null)
returns uuid language sql security definer set search_path to '' as
$$ select private.command_convert_prospect_with_package(organization_id, prospect_id, category_id, package_code, joined_at, jersey_number, player_position, scholarship_fee, scholarship_reason) $$;
revoke all on function public.v2_convert_prospect_with_package(uuid, uuid, uuid, text, date, text, text, numeric, text) from public, anon;
grant execute on function public.v2_convert_prospect_with_package(uuid, uuid, uuid, text, date, text, text, numeric, text) to authenticated;;
