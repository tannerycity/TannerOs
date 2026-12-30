-- h210 · Catálogo público de paquetes (30/12/2026).
--
-- Presidencia: "si le doy clic fácil a un ejemplo de cómo se ve un paquete...
-- así se ve. Paquete semilla, así se ve. Para que vean las diferencias". La
-- demo (y la página de precios) piden qué módulos trae cada paquete a la venta
-- para enseñar el menú de ese paquete. Sólo lo que ya es público en /precios/:
-- código, nombre, precio, cupo y módulos. Nada de clubes ni de dinero.

create or replace function public.v2_public_plan_catalog()
returns jsonb language sql stable security definer set search_path to '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'code', pl.code, 'name', pl.name, 'description', pl.description,
      'priceMxn', pl.metadata->'priceMxn', 'maxPlayers', pl.metadata->'maxPlayers',
      'modules', coalesce((select jsonb_agg(pm.module_code order by pm.module_code)
                             from public.plan_modules pm where pm.plan_id = pl.id and pm.enabled), '[]'::jsonb))
    order by (pl.metadata->>'order')::int nulls last), '[]'::jsonb)
  from public.plans pl
  where pl.active and coalesce((pl.metadata->>'forSale')::boolean, false)
$$;
revoke all on function public.v2_public_plan_catalog() from public;
grant execute on function public.v2_public_plan_catalog() to anon, authenticated;
