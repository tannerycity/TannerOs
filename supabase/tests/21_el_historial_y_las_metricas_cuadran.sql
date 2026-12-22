-- Prueba 21 · EL HISTORIAL Y LAS MÉTRICAS CUADRAN · SÓLO LEE
--
-- h147, con los datos reales y la sesión de Presidencia:
--   1. En cada Tanner, el último saldo del historial + lo cerrado en el corte
--      contable = lo que debe − su saldo a favor.
--   2. Mes en curso + meses anteriores = mensualidades por cobrar.
--   3. Activos + bajas = suma de lo que debe cada quien = adeudo de Finanzas.
--   4. "Cobrado" de Crecimiento = ingresos de Finanzas y de Contabilidad.
--   5. Una cuenta sin permiso no abre la cobranza.
do $$
declare
  v_org uuid := '3776f3a6-8c3d-4f46-bd03-5f1e59deb6f8'; v_pres uuid; v_mal text[] := '{}'; v_ok int := 0;
  j jsonb; s jsonb; f jsonb; p record; v_dif numeric; v_suma numeric := 0; v_a numeric; v_b numeric; v_c numeric; d date;
begin
  select m.user_id into v_pres from public.organization_memberships m join public.profiles pf on pf.user_id=m.user_id and pf.active
   where m.organization_id=v_org and m.active and m.role='Presidencia' limit 1;
  perform set_config('request.jwt.claims', json_build_object('sub',v_pres,'role','authenticated')::text, true);
  for p in select id, first_name from app.players where organization_id=v_org loop
    j := private.query_player_account_statement(v_org, p.id); s := j->'summary';
    v_suma := v_suma + (s->>'balance')::numeric;
    v_dif := coalesce((j->'ledger'->0->>'running_balance')::numeric,0) + (s->>'closed_credit')::numeric
             - ((s->>'balance')::numeric - (s->>'credit_available')::numeric - (s->>'credit_held')::numeric);
    if abs(v_dif) > 0.005 then v_mal := v_mal || format('%s: historial descuadrado por %s', p.first_name, v_dif); else v_ok := v_ok+1; end if;
  end loop;
  s := private.query_collection_snapshot(v_org, current_date);
  if (s->>'current_period_receivable')::numeric + (s->>'residual_receivable')::numeric = (s->>'total_receivable')::numeric then v_ok := v_ok+1;
  else v_mal := v_mal || ('mes + anteriores <> total: '||s::text); end if;
  f := private.query_finance_analytics(v_org, null, current_date);
  if (s->>'open_active')::numeric + (s->>'open_inactive')::numeric = v_suma and v_suma = (f->>'adeudo')::numeric then v_ok := v_ok+1;
  else v_mal := v_mal || format('adeudo: %s, cuentas %s, finanzas %s', s, v_suma, f->>'adeudo'); end if;
  for d in select generate_series(date '2026-06-01', date_trunc('month',current_date), interval '1 month')::date loop
    select (k->>'valor')::numeric into v_a from jsonb_array_elements(public.v2_bi_tablero(v_org, d, (d + interval '1 month - 1 day')::date)->'kpis') k where k->>'kpi'='cobrado';
    v_b := (private.query_finance_analytics(v_org, d, (d + interval '1 month - 1 day')::date)->>'ingresos')::numeric;
    v_c := (public.v2_accounting_overview(v_org, d)->'month'->>'income')::numeric;
    if v_a = v_b and v_b = v_c then v_ok := v_ok+1; else v_mal := v_mal || format('%s: crecimiento %s, finanzas %s, contabilidad %s', d, v_a, v_b, v_c); end if;
  end loop;
  perform set_config('request.jwt.claims', json_build_object('sub',gen_random_uuid(),'role','authenticated')::text, true);
  begin perform private.query_collection_snapshot(v_org, current_date); v_mal := v_mal || 'sin permiso abrió la cobranza'::text;
  exception when others then v_ok := v_ok+1; end;
  if array_length(v_mal,1)>0 then raise exception 'PRUEBA FALLÓ: % (pasaron %)', array_to_string(v_mal,' | '), v_ok; end if;
  raise notice 'PRUEBA OK · 21 · % comprobaciones: el historial y las métricas cuadran', v_ok;
end $$;
