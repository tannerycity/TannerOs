-- h179 · El menú de permisos se resuelve en una vuelta (26/12/2026)
--
-- v2_my_navigation tardaba unos 58 ms por llamada porque preguntaba módulo por
-- módulo: 36 módulos, tres funciones cada uno, y cada una volvía a buscar a la
-- persona, su rol y el plan del club. Ahora se leen una sola vez y se cruzan.
--
-- La regla no cambia: es la misma de private.has_module_access y
-- private.module_enabled, que siguen siendo las que autorizan cada consulta.
-- supabase/tests/101_el_menu_dice_lo_mismo_que_el_candado.sql las compara.
create or replace function private.mis_modulos(p_organization_id uuid)
returns table(clave text, prendido boolean, lee boolean, escribe boolean)
language sql stable security definer
set search_path to 'pg_catalog', 'public', 'private'
as $function$
  with yo as materialized (
    select m.id, m.role
    from public.organization_memberships m
    where m.organization_id=p_organization_id
      and m.user_id=(select auth.uid())
      and m.active=true
      and (select private.is_active_member(p_organization_id))
  ), plan as materialized (
    select distinct pm.module_code as code
    from public.subscriptions s
    join public.plans pl on pl.id=s.plan_id and pl.active=true
    join public.plan_modules pm on pm.plan_id=s.plan_id and pm.enabled=true
    where s.organization_id=p_organization_id
      and s.status in ('active','trialing')
      and s.starts_at<=now()
      and (s.current_period_end is null or s.current_period_end>=now())
  )
  select md.code,
    case when omo.module_code is not null then omo.enabled else plan.code is not null end,
    coalesce(mo.can_read,rp.can_read,false),
    coalesce(mo.can_read,rp.can_read,false) and coalesce(mo.can_write,rp.can_write,false)
  from public.modules md
  cross join yo
  left join public.organization_module_overrides omo
    on omo.organization_id=p_organization_id and omo.module_code=md.code
  left join plan on plan.code=md.code
  left join public.role_module_permissions rp
    on rp.organization_id=p_organization_id and rp.role=yo.role and rp.module_code=md.code
  left join private.membership_module_overrides mo
    on mo.organization_id=p_organization_id and mo.membership_id=yo.id and mo.module_code=md.code
$function$;
revoke all on function private.mis_modulos(uuid) from public, anon, authenticated;

create or replace function private.query_my_navigation(p_organization_id uuid)
returns table(module_code text, module_name text, can_read boolean, can_write boolean, enabled boolean, customized boolean, sort_order integer)
language plpgsql stable security definer
set search_path to 'pg_catalog', 'public', 'private'
as $function$
begin
  if not private.is_active_member(p_organization_id) then
    raise exception 'Not authorized';
  end if;

  return query
  with b as materialized (select * from private.mis_modulos(p_organization_id))
  select
    md.code,
    md.name,
    coalesce(b.prendido and b.lee,false),
    coalesce(b.prendido and b.escribe,false),
    coalesce(b.prendido,false),
    exists (
      select 1
      from public.organization_memberships m
      join private.membership_module_overrides mo
        on mo.organization_id=m.organization_id
       and mo.membership_id=m.id
       and mo.module_code=md.code
      where m.organization_id=p_organization_id
        and m.user_id=(select auth.uid())
        and m.active=true
    ),
    md.sort_order
  from public.modules md
  left join b on b.clave=private.legacy_module_code(md.code)
  where md.active=true
  order by md.sort_order,md.code;
end
$function$;

create or replace function private.query_my_modules(p_organization_id uuid)
returns table(module_code text, can_read boolean, can_write boolean, enabled boolean)
language plpgsql stable security definer
set search_path to 'pg_catalog', 'public', 'private'
as $function$
declare v_bloqueado boolean;
begin
  if not private.is_active_member(p_organization_id) then raise exception 'Not authorized'; end if;
  v_bloqueado := private.club_write_hold(p_organization_id) is not null and not private.is_platform_admin();
  return query
  with b as materialized (select * from private.mis_modulos(p_organization_id)),
  canonical(code) as (values
    ('players'),('billing'),('accounting'),('academies'),('attendance'),('callups'),('programs'),('commerce'),('prospects'),('scouting'),('sponsors'),('equipment'),('calendar'),('users'),('admin'),('qa'),
    ('commerce_finance'),('catalogo'),('jugadores_familia'),('jugadores_estado')
  )
  select c.code,
         coalesce(b.prendido and b.lee,false),
         not v_bloqueado and coalesce(b.prendido and b.escribe,false),
         coalesce(b.prendido,false)
  from canonical c
  left join b on b.clave=private.legacy_module_code(c.code);
end $function$;
;
