-- Mich (15/12/2026): "el gafete de estacionamiento tiene un costo de $500".
-- La política TC-105 ya decía $500 desde el 12/11/2026, pero el precio con el
-- que se cobra seguía en $200. VIP y Tanner Pass cuestan lo mismo (sep 2026).
-- Afecta sólo cargos nuevos: los gafetes ya autorizados guardan su precio.
-- Reversible: regresar los dos 500 a 200.
create or replace function app.parking_pass_price(p_type text default 'tanner')
returns numeric
language sql
immutable
set search_path to 'pg_catalog', 'public', 'app', 'private', 'extensions'
as $function$
  select case lower(coalesce(nullif(btrim(p_type),''),'tanner'))
    when 'vip' then 500::numeric
    else 500::numeric
  end
$function$;

comment on function app.parking_pass_price(text) is
  'Precio del gafete por tipo: $500 MXN (TC-105). VIP y Tanner Pass cuestan lo mismo por decisión del club; un pase sin costo (cortesía o incluido en la inscripción) se autoriza como cortesía, con motivo y bitácora.';;
