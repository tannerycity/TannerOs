-- Prueba 23 · COBRO · ESCRIBE Y SE REVIERTE
--
-- h160: quien fichó sin cuota sale de revisión al recibir paquete, cuota o
-- familia, y nunca se le cobra de golpe el mes en que se le quita el candado.
-- Todo se revierte al final.
do $$
declare
  v_org uuid := '3776f3a6-8c3d-4f46-bd03-5f1e59deb6f8';
  v_mes date := date_trunc('month', (now() at time zone 'America/Mexico_City')::date)::date;
  v_sig date := (date_trunc('month', (now() at time zone 'America/Mexico_City')::date) + interval '1 month')::date;
  v_pres uuid; v_ids uuid[]; v_con uuid; v_sin uuid; v_h1 uuid; v_h2 uuid; v_nada uuid; v_pat uuid;
  bp app.billing_profiles%rowtype; v_fallas text[] := '{}'; v_ok int := 0; v_n int; v_m int; v_code text;
begin
  begin
    select m.user_id into v_pres from public.organization_memberships m join public.profiles pf on pf.user_id = m.user_id and pf.active
      where m.organization_id = v_org and m.active and m.role = 'Presidencia' limit 1;
    select array_agg(player_id) into v_ids from (
      select b.player_id from app.billing_profiles b join app.players p on p.id = b.player_id and p.status = 'active' and p.archived_at is null
        join app.player_enrollments pe on pe.player_id = p.id and pe.status = 'active'
        join app.categories c on c.id = pe.category_id and private.category_package_group(c.name, c.package_group) = 'tanner'
       where b.organization_id = v_org and b.status = 'active' and b.package_id is null
         and not exists (select 1 from app.family_group_members f where f.player_id = b.player_id)
         and not exists (select 1 from app.player_benefits x where x.player_id = b.player_id and x.active)
         and exists (select 1 from app.charges c2 where c2.player_id = b.player_id and c2.charge_type = 'monthly_fee' and c2.billing_period = v_mes and c2.voided_at is null)
       group by b.player_id order by b.player_id limit 6) t;
    if coalesce(cardinality(v_ids), 0) < 6 then raise exception 'faltan Tanners para la prueba'; end if;
    v_con := v_ids[1]; v_sin := v_ids[2]; v_h1 := v_ids[3]; v_h2 := v_ids[4]; v_nada := v_ids[5]; v_pat := v_ids[6];

    -- Como quedan al fichar sin cuota. Sólo v_con conserva la mensualidad del mes.
    update app.charges set charge_type = 'other' where player_id = any(v_ids) and player_id <> v_con and charge_type = 'monthly_fee' and billing_period = v_mes;
    update app.billing_profiles set base_monthly_fee = 0, package_id = null, plan_id = null, is_exempt = true, needs_review = true,
           billing_start = (v_mes - interval '1 month')::date, review_reason = 'Cuota pendiente de configurar al convertir prospecto' where player_id = any(v_ids);
    update app.billing_profiles set review_reason = 'Patrocinio activo pendiente de configurar' where player_id = v_pat;

    if exists (select 1 from app.billing_profiles where player_id = any(v_ids) and not needs_review) then v_fallas := v_fallas || 'se liberó sin tener cuota'::text; else v_ok := v_ok + 1; end if;

    perform set_config('request.jwt.claims', json_build_object('sub', v_pres, 'role', 'authenticated')::text, true);
    perform public.v2_set_player_package(v_org, v_con, 'tanner_4', 'Prueba QA h160');
    perform public.v2_set_player_package(v_org, v_sin, 'tanner_2', 'Prueba QA h160');
    perform public.v2_save_family_group(v_org, null, 'Familia QA h160', null, jsonb_build_array(
      jsonb_build_object('playerId', v_h1, 'share', 700), jsonb_build_object('playerId', v_h2, 'share', 600)));
    update app.billing_profiles set base_monthly_fee = 500 where player_id = v_pat;

    select * into bp from app.billing_profiles where player_id = v_con;
    if bp.needs_review or bp.is_exempt or bp.review_reason is not null or bp.billing_start >= v_mes then v_fallas := v_fallas || 'con mensualidad del mes: no se liberó o le movió el inicio'::text; else v_ok := v_ok + 1; end if;
    select * into bp from app.billing_profiles where player_id = v_sin;
    if bp.needs_review or bp.is_exempt or bp.billing_start <> v_sig then v_fallas := v_fallas || 'sin mensualidad del mes: no empieza el que entra'::text; else v_ok := v_ok + 1; end if;
    select count(*) into v_n from app.billing_profiles where player_id in (v_h1, v_h2) and not needs_review and billing_start = v_sig;
    if v_n <> 2 then v_fallas := v_fallas || 'la familia no libera a los hermanos'::text; else v_ok := v_ok + 1; end if;
    if not (select needs_review from app.billing_profiles where player_id = v_pat) then v_fallas := v_fallas || 'liberó un patrocinio sin configurar'::text; else v_ok := v_ok + 1; end if;

    perform app.generate_monthly_charges(v_org, v_mes);
    select count(*) into v_n from app.charges where player_id = any(v_ids) and player_id <> v_con and charge_type = 'monthly_fee' and billing_period = v_mes;
    if v_n <> 0 then v_fallas := v_fallas || format('cobró de golpe el mes en curso a %s', v_n); else v_ok := v_ok + 1; end if;
    perform app.generate_monthly_charges(v_org, v_sig); perform app.generate_monthly_charges(v_org, v_sig);
    select count(*), count(distinct player_id) into v_n, v_m from app.charges where player_id in (v_con, v_sin, v_h1, v_h2) and charge_type = 'monthly_fee' and billing_period = v_sig;
    if v_n <> 4 or v_m <> 4 then v_fallas := v_fallas || format('el mes que entra cobró %s de 4', v_n); else v_ok := v_ok + 1; end if;
    select count(*) into v_n from app.charges c where c.billing_period = v_sig and c.charge_type = 'monthly_fee' and
      ((c.player_id = v_h1 and c.amount = 700) or (c.player_id = v_h2 and c.amount = 600)
       or (c.player_id = v_con and c.amount = private.package_price((select package_id from app.billing_profiles where player_id = v_con), v_sig))
       or (c.player_id = v_sin and c.amount = private.package_price((select package_id from app.billing_profiles where player_id = v_sin), v_sig)));
    if v_n <> 4 then v_fallas := v_fallas || format('%s de 4 con el monto correcto', v_n); else v_ok := v_ok + 1; end if;
    if exists (select 1 from app.charges where player_id in (v_nada, v_pat) and charge_type = 'monthly_fee' and billing_period = v_sig) then v_fallas := v_fallas || 'cobró a quien sigue en revisión'::text; else v_ok := v_ok + 1; end if;
    raise exception 'REVERTIR_PRUEBA';
  exception when others then
    if sqlerrm <> 'REVERTIR_PRUEBA' then v_fallas := v_fallas || sqlerrm; end if;
  end;
  if array_length(v_fallas, 1) > 0 then raise exception 'PRUEBA FALLÓ: % (pasaron %)', array_to_string(v_fallas, ' | '), v_ok; end if;
  raise notice 'PRUEBA OK · 23 · % comprobaciones: con cuota sale de revisión y empieza el mes que entra', v_ok;
end $$;
