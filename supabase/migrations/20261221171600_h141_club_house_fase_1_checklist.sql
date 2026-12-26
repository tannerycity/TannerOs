-- h141 · Club House, fase 1 (21/12/2026).
-- Presidencia: "el Club House se siente como programa". Tres fallas del
-- checklist de Primeros pasos que dejaban al club en 86% para siempre:
--   1. "Tus jugadores · 12 por revisar" contaba perfiles de cobro de Tanners
--      dados de baja (2 de los 12). Ahora sólo cuenta los de jugadores activos.
--   2. La liga llevaba a /jugadores/ sin filtro: nunca encontrabas a los que
--      faltan. Ahora abre /jugadores/?ver=cobro (filtro "Cobro por revisar").
--   3. "Corte de sistema anterior" ya hecho seguía en la lista con jerga ("V1
--      cerrado para escritura") y una liga a la misma pantalla. Hecho, se va;
--      pendiente, sale en palabras de club y sin liga circular.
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
    jsonb_build_object('code', 'cuotas', 'label', 'Cuotas por categoría',
      'status', case when v_cats = 0 then 'blocker' when v_cats_sin_cuota > 0 then 'warning' else 'ready' end,
      'detail', case when v_cats = 0 then 'Crea tus categorías y su mensualidad.'
                     when v_cats_sin_cuota > 0 then v_cats_sin_cuota || ' de ' || v_cats || ' categorías sin mensualidad.'
                     else v_cats || ' categorías con su mensualidad.' end,
      'href', '/taquilla/?ver=montos', 'cta', 'Poner cuotas'),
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
$function$;;
