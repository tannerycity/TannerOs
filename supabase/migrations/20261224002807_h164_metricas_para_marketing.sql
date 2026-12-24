-- h164 (24/12/2026): el rol Marketing ve Métricas, sólo lectura.
--
-- Presidencia: "en el módulo de marketing, aparte de patrocinadores e ideas,
-- también métricas". Hasta hoy sólo Presidencia la tenía por rol. Sólo el club
-- Tannery City; lo cobrado sigue cerrado (private.bi_ve_dinero, h58).
insert into public.role_module_permissions(organization_id, role, module_code, can_read, can_write)
select distinct p.organization_id, 'Marketing', 'metricas', true, false
  from public.role_module_permissions p
  join public.organizations o on o.id = p.organization_id
 where o.slug = 'tannery-city-fc' and p.role = 'Marketing' and p.module_code = 'patrocinadores'
on conflict (organization_id, role, module_code) do update set can_read = true, can_write = false;
