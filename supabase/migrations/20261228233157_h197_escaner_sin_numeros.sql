-- h197 · El escáner del negocio ya no enseña cuántos van ni quiénes fueron (28/12/2026).
--
-- Presidencia: "nadie ni ellos deben de ver cuántas llevamos... yo tengo el
-- seguimiento, cada mes yo le puedo estar mandando". La liga la usan empleados: sólo
-- reciben lo necesario para escanear. Los totales viven en Beneficios > Usos.
create or replace function public.v2_public_negocio(token text) returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare v_s app.sponsors; v_marca jsonb;
begin
  if coalesce(v2_public_negocio.token, '') !~ '^[A-Za-z0-9_-]{20,40}$' then return jsonb_build_object('estado', 'no_valida'); end if;
  select * into v_s from app.sponsors s where s.id = private.marca_de_clave(null, v2_public_negocio.token);
  v_marca := private.normalized_branding(v_s.organization_id);
  if v_s.id is null or v_marca is null then return jsonb_build_object('estado', 'no_valida'); end if;
  return jsonb_build_object('estado', 'ok', 'marca', v_marca, 'club', v_marca->>'organizationName', 'negocio', v_s.name, 'sucursales', private.sucursales_de(v_s.id, true),
    -- 'usos' en cero es sólo para celulares con la pantalla anterior abierta.
    'beneficios', coalesce((select jsonb_agg(jsonb_build_object('titulo', b.title, 'tipo', b.kind, 'condiciones', b.conditions, 'limite', b.monthly_limit, 'por', b.limit_per, 'periodo', b.limit_period, 'hasta', b.ends_on, 'usos', 0) order by b.created_at)
      from app.card_benefits b where b.sponsor_id = v_s.id and private.beneficio_vigente(b)), '[]'::jsonb));
end $$;
