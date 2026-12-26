-- h134 · Cobro por familia: descontar el saldo a favor (16/12/2026)
--
-- h128 dejó pagar a todos los hermanos en un movimiento, pero no descontaba
-- el saldo a favor: con $2,000 en cargos y $200 a favor el botón y la orden de
-- Mercado Pago salían en $2,000 y no en $1,800 (lo detectó Presidencia en la
-- revisión del PR #540; ninguna familia había pagado así todavía).
--
-- Regla, igual que el pago de un solo niño (h113): el saldo a favor de CADA
-- hijo se descuenta sólo de SUS conceptos, de lo más nuevo hacia atrás, y sólo
-- cuando se paga todo lo de ese hijo. Nunca se pasa el saldo de un hermano al
-- otro: cada abono queda en el niño al que pertenece.

create or replace function private.pago_en_linea_credito_familia(p_lineas jsonb, p_todas jsonb, p_org uuid)
returns jsonb
language plpgsql stable security definer
set search_path to ''
as $$
declare v_lineas jsonb := coalesce(p_lineas, '[]'::jsonb); v_jug uuid; v_credito numeric; v_quita numeric; v_n int;
begin
  for v_jug in select distinct (x.l->>'playerId')::uuid from jsonb_array_elements(v_lineas) x(l) loop
    -- Sólo si se paga TODO lo de ese hijo (como "Pagar todo" de un niño).
    continue when (select count(*) from jsonb_array_elements(v_lineas) x(l) where (x.l->>'playerId')::uuid = v_jug)
               <> (select count(*) from jsonb_array_elements(coalesce(p_todas, '[]'::jsonb)) x(l) where (x.l->>'playerId')::uuid = v_jug);
    v_credito := private.pago_en_linea_credito(v_jug, p_org);
    continue when v_credito <= 0;
    for v_n in reverse jsonb_array_length(v_lineas) - 1 .. 0 loop
      exit when v_credito <= 0;
      continue when (v_lineas->v_n->>'playerId')::uuid <> v_jug;
      v_quita := least(v_credito, (v_lineas->v_n->>'amount')::numeric);
      v_lineas := jsonb_set(v_lineas, array[v_n::text, 'amount'], to_jsonb(round((v_lineas->v_n->>'amount')::numeric - v_quita, 2)));
      v_credito := v_credito - v_quita;
    end loop;
  end loop;
  select coalesce(jsonb_agg(x.l order by x.i), '[]'::jsonb) into v_lineas
    from jsonb_array_elements(v_lineas) with ordinality x(l, i) where (x.l->>'amount')::numeric > 0.004;
  return v_lineas;
end $$;
revoke all on function private.pago_en_linea_credito_familia(jsonb, jsonb, uuid) from public, anon, authenticated;

-- Lo que ve la familia: los cargos tal cual, el saldo a favor que se aplica y
-- el total que de verdad va a pagar (el mismo que manda a Mercado Pago).
create or replace function private.pago_en_linea_portal_familia(p_player_id uuid)
returns jsonb
language plpgsql stable security definer
set search_path to ''
as $$
declare v_org uuid; v_cargos jsonb; v_pagar jsonb; v_bruto numeric; v_total numeric; v_hijos jsonb;
begin
  if not private.portal_owns_player(p_player_id) then raise exception 'Not authorized'; end if;
  select organization_id into v_org from app.players where id = p_player_id;
  v_cargos := private.pago_en_linea_cargos_familia(p_player_id, v_org);
  v_pagar := private.pago_en_linea_credito_familia(v_cargos, v_cargos, v_org);
  select round(coalesce(sum((c->>'amount')::numeric), 0), 2) into v_bruto from jsonb_array_elements(v_cargos) c;
  select round(coalesce(sum((c->>'amount')::numeric), 0), 2) into v_total from jsonb_array_elements(v_pagar) c;
  select coalesce(jsonb_agg(jsonb_build_object('id', pl.id, 'nombre', coalesce(nullif(btrim(pl.first_name), ''), 'Tu Tanner'))
           order by pl.first_name), '[]'::jsonb) into v_hijos
    from private.portal_familia_ids(p_player_id) f join app.players pl on pl.id = f.player_id;
  return jsonb_build_object('enabled', private.cobra_en_linea(v_org), 'hijos', v_hijos, 'cargos', v_cargos,
    'credito', round(v_bruto - v_total, 2), 'total', v_total);
end $$;
revoke all on function private.pago_en_linea_portal_familia(uuid) from public, anon, authenticated;

create or replace function private.pago_en_linea_portal_inicia(p_player_id uuid, p_folio text, p_charge_ids uuid[])
returns jsonb
language plpgsql security definer
set search_path to ''
as $$
declare
  v_user uuid := (select auth.uid()); v_org uuid; v_nombre text; v_monto numeric := 0; v_id uuid;
  g app.guardians; o app.orders%rowtype; v_titulo text; v_todas jsonb; v_lineas jsonb := '[]'::jsonb;
  v_credito numeric; v_quita numeric; v_n int; v_jug uuid; v_nombres text;
begin
  if v_user is null or not private.portal_owns_player(p_player_id) then raise exception 'Not authorized'; end if;
  select organization_id, btrim(concat_ws(' ', first_name, last_name)) into v_org, v_nombre from app.players where id = p_player_id;
  if not private.cobra_en_linea(v_org) then raise exception 'El club todavía no cobra en línea. Paga por transferencia.'; end if;
  g := private.portal_guardian();

  if nullif(btrim(coalesce(p_folio, '')), '') is null then
    if p_charge_ids is null or cardinality(p_charge_ids) = 0 then
      perform pg_advisory_xact_lock(hashtext('pago_en_linea_cuenta:' || p_player_id::text));
      v_lineas := private.pago_en_linea_cargos(p_player_id, v_org);
      v_credito := private.pago_en_linea_credito(p_player_id, v_org);
      if v_credito > 0 then
        for v_n in reverse jsonb_array_length(v_lineas) - 1 .. 0 loop
          exit when v_credito <= 0;
          v_quita := least(v_credito, (v_lineas->v_n->>'amount')::numeric);
          v_lineas := jsonb_set(v_lineas, array[v_n::text, 'amount'], to_jsonb(round((v_lineas->v_n->>'amount')::numeric - v_quita, 2)));
          v_credito := v_credito - v_quita;
        end loop;
        select coalesce(jsonb_agg(x.l order by x.i), '[]'::jsonb) into v_lineas
          from jsonb_array_elements(v_lineas) with ordinality x(l, i) where (x.l->>'amount')::numeric > 0.004;
      end if;
    else
      -- h128: los conceptos pueden ser de cualquier hijo del tutor.
      for v_jug in select f.player_id from private.portal_familia_ids(p_player_id) f order by f.player_id loop
        perform pg_advisory_xact_lock(hashtext('pago_en_linea_cuenta:' || v_jug::text));
      end loop;
      v_todas := private.pago_en_linea_cargos_familia(p_player_id, v_org);
      select coalesce(jsonb_agg(t.l order by t.i), '[]'::jsonb) into v_lineas
        from jsonb_array_elements(v_todas) with ordinality t(l, i)
       where (t.l->>'chargeId')::uuid = any(p_charge_ids);
      if jsonb_array_length(v_lineas) <> (select count(distinct x) from unnest(p_charge_ids) x) then
        raise exception 'Uno de los conceptos ya está pagado. Recarga la página.';
      end if;
      -- h134: el saldo a favor de cada hijo, sólo en lo suyo.
      v_lineas := private.pago_en_linea_credito_familia(v_lineas, v_todas, v_org);
    end if;
    select coalesce(sum((l2->>'amount')::numeric), 0) into v_monto from jsonb_array_elements(v_lineas) l2;
    v_monto := round(v_monto, 2);
    if v_monto <= 0.004 then raise exception 'No tienes saldo pendiente'; end if;
    insert into app.online_payments(organization_id, kind, player_id, amount, created_by_user_id, lines)
    values (v_org, 'cuenta', p_player_id, v_monto, v_user, v_lineas) returning id into v_id;
    select string_agg(distinct x.l->>'playerName', ' y ') into v_nombres
      from jsonb_array_elements(v_lineas) x(l) where x.l ? 'playerName';
    v_nombres := coalesce(case when v_nombres like '% y %' then v_nombres end, nullif(v_nombre, ''), 'mi Tanner');
    v_titulo := case when jsonb_array_length(v_lineas) = 1 then (v_lineas->0->>'label') || ' · ' || v_nombres
                     else jsonb_array_length(v_lineas) || ' conceptos · ' || v_nombres end;
  else
    select * into o from app.orders where player_id = p_player_id and organization_id = v_org
       and folio = btrim(p_folio) and archived_at is null for update;
    if not found then raise exception 'Pedido no encontrado'; end if;
    v_monto := private.pago_en_linea_falta_pedido(o);
    if v_monto <= 0.004 then raise exception 'Este pedido ya está pagado'; end if;
    insert into app.online_payments(organization_id, kind, order_id, player_id, amount, created_by_user_id)
    values (v_org, 'pedido', o.id, p_player_id, v_monto, v_user) returning id into v_id;
    v_titulo := 'Pedido ' || o.folio;
  end if;

  return jsonb_build_object('id', v_id, 'organizationId', v_org, 'kind', case when o.id is null then 'cuenta' else 'pedido' end,
    'folio', o.folio, 'title', v_titulo, 'amount', v_monto, 'lines', case when o.id is null then v_lineas end,
    'club', private.pago_en_linea_club(v_org),
    'customerName', nullif(btrim(concat_ws(' ', g.first_name, g.last_name)), ''), 'customerEmail', nullif(btrim(coalesce(g.email, '')), ''));
end $$;;
