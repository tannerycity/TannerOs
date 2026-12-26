-- La marca del club llega al portal de Familias (14/12/2026).
--
-- El portal nunca pedía los colores del club: v2_portal_home no los regresa,
-- así que una familia de otro club veía los de Tannery. Sólo los 4 colores de
-- marca (primario, secundario, acento, fondo) del club de quien entra, y nada
-- más. El portal los escribe en --tos-marca-* (docs/SISTEMA_DE_DISENO.md).
create or replace function public.v2_portal_marca()
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare
  g app.guardians;
begin
  select * into g from private.portal_guardian();
  if g.id is null then raise exception 'Portal access required'; end if;
  return private.normalized_branding(g.organization_id)->'colors';
end
$$;
revoke all on function public.v2_portal_marca() from public, anon;
grant execute on function public.v2_portal_marca() to authenticated;
;
