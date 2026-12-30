-- h209 · Cambiar el plan de un club desde el Portal (30/12/2026).
--
-- Presidencia: "que sea bien fácil para mí ponerle qué plan tienen... y que ya
-- solo salgan los módulos que decimos". El menú de cada club ya sale de los
-- módulos de su plan (private.mis_modulos); faltaba cambiar el plan sin SQL.
-- Sólo un administrador de la plataforma, sólo a un plan que se vende, y nunca
-- a un club con plan interno (el club de la casa conserva todo).

create or replace function private.platform_set_club_plan(p_org uuid, p_plan text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_plan public.plans; v_sub uuid; v_actual text;
begin
  if not private.is_platform_admin() then raise exception 'Not authorized'; end if;
  select * into v_plan from public.plans
   where code = p_plan and active and coalesce((metadata->>'forSale')::boolean, false);
  if v_plan.id is null then raise exception 'Ese plan no existe o no está a la venta'; end if;
  select s.id, pl.code into v_sub, v_actual
    from public.subscriptions s join public.plans pl on pl.id = s.plan_id
   where s.organization_id = p_org order by s.created_at desc limit 1;
  if v_actual = 'internal_full' then raise exception 'Este club tiene el plan interno: no se cambia desde aquí'; end if;
  if v_sub is null then
    if not exists (select 1 from public.organizations where id = p_org) then raise exception 'No encontré ese club'; end if;
    insert into public.subscriptions (organization_id, plan_id, status) values (p_org, v_plan.id, 'active');
  else
    update public.subscriptions set plan_id = v_plan.id, status = 'active', cancelled_at = null, updated_at = now(),
      metadata = metadata || jsonb_build_object('planAnterior', v_actual, 'planCambiadoEl', now())
     where id = v_sub;
  end if;
  return jsonb_build_object('planCode', v_plan.code, 'plan', v_plan.name, 'antes', v_actual);
end $$;
revoke all on function private.platform_set_club_plan(uuid, text) from public, anon, authenticated;

create or replace function public.v2_platform_set_club_plan(organization_id uuid, plan_code text)
returns jsonb language sql security definer set search_path to '' as $$
  select private.platform_set_club_plan(organization_id, plan_code)
$$;
revoke all on function public.v2_platform_set_club_plan(uuid, text) from public, anon;
grant execute on function public.v2_platform_set_club_plan(uuid, text) to authenticated;

-- Los clubes demo enseñan lo que se vende: Élite (todo lo vendible, sin
-- Marketing ni Métricas, que aún no están a la venta).
update public.subscriptions s set plan_id = (select id from public.plans where code = 'elite'), updated_at = now()
  from public.organizations o, public.plans pl
 where o.id = s.organization_id and pl.id = s.plan_id
   and coalesce((o.settings->>'demo')::boolean, false) and pl.code <> 'internal_full'
   and exists (select 1 from public.plans where code = 'elite');
