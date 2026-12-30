-- h212 · search_path fijo en las dos últimas funciones sin él (30/12/2026).
-- Auditoría de seguridad antes de vender: el asesor de Supabase marcaba
-- function_search_path_mutable. Son de cálculo (no SECURITY DEFINER), pero con
-- search_path fijo nadie puede colarles otro esquema. Si no existen en una
-- base, no hace nada. Repetible.
-- repetible

do $$
begin
  if to_regprocedure('private.cifra_publica(integer)') is not null then
    alter function private.cifra_publica(integer) set search_path = pg_catalog, public;
  end if;
  if to_regprocedure('private.scholarship_modality_meta(text)') is not null then
    alter function private.scholarship_modality_meta(text) set search_path = pg_catalog, public;
  end if;
end $$;
