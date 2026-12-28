-- h185 · El Pase Tanner vence el 31 de diciembre, y el de diciembre ya es del año que entra (28/12/2026)
--
-- Presidencia: "que dure 12 meses hasta el 31 de diciembre".
-- La temporada salía del año en que se pide: uno entregado el 28 de diciembre
-- duraba tres días. Desde el 1 de diciembre el pase nuevo (y el link nuevo de
-- caseta) ya es de la temporada siguiente. El que ya se tiene no cambia: vale
-- hasta su 31 de diciembre, y renovar en diciembre no choca con él.

create or replace function app.parking_season_nueva(p_at date default (now() at time zone 'America/Mexico_City')::date)
returns integer language sql immutable set search_path to 'pg_catalog'
as $$ select extract(year from p_at)::integer + (extract(month from p_at) = 12)::integer $$;
comment on function app.parking_season_nueva(date) is 'Temporada de un pase que se saca hoy: en diciembre ya es la del año siguiente.';

-- Se cambia sólo la temporada dentro de cada función; si alguna ya no dice lo
-- que se espera, la migración se detiene y no deja nada a medias.
do $$
declare r record; v_def text;
begin
  for r in select * from (values
    ('private.command_create_parking', 'v_season integer := app.parking_season();', 'v_season integer := app.parking_season_nueva();'),
    ('private.portal_request_parking', 'v_season integer := app.parking_season();', 'v_season integer := app.parking_season_nueva();'),
    ('public.v2_caseta_link_nuevo', 'make_date(app.parking_season(), 12, 31)', 'make_date(app.parking_season_nueva(), 12, 31)'),
    ('public.v2_caseta_link_crear', 'make_date(app.parking_season(), 12, 31)', 'make_date(app.parking_season_nueva(), 12, 31)'),
    ('public.v2_caseta_link_renovar', 'make_date(app.parking_season(), 12, 31)', 'make_date(app.parking_season_nueva(), 12, 31)'),
    -- En diciembre conviven los dos años: ninguno se deja de contar.
    ('private.placa_ocupada', 'p.season = app.parking_season()', 'p.season >= app.parking_season()'),
    ('private.query_parking_passes', 'pp.season=app.parking_season()', 'pp.season>=app.parking_season()')
  ) t(fn, antes, despues) loop
    select pg_get_functiondef(p.oid) into strict v_def from pg_proc p where p.oid = (select x.oid from pg_proc x join pg_namespace n on n.oid = x.pronamespace where n.nspname || '.' || x.proname = r.fn);
    if position(r.antes in v_def) = 0 then raise exception 'h185: % ya no trae "%"', r.fn, r.antes; end if;
    execute replace(v_def, r.antes, r.despues);
  end loop;
end $$;

-- El reglamento dice lo mismo que el sistema.
update app.policies set
    official_content = replace(official_content, 'tiene vigencia de 1 año natural.', 'vence el 31 de diciembre. Si lo sacas en diciembre, vale hasta el 31 de diciembre del año siguiente.'),
    short_answer = replace(short_answer, 'durante su vigencia, conforme', 'hasta el 31 de diciembre, conforme')
 where organization_id = (select id from public.organizations where slug = 'tannery-city-fc') and policy_code = 'TC-105';
notify pgrst, 'reload schema';
