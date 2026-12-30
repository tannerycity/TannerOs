-- h208 · Los planes que se venden son los de la página de precios (30/12/2026).
--
-- Presidencia: "en planes y precios, así me dejes ya la aplicación". El alta
-- de clubes (Portal de la plataforma) ofrecía los planes viejos: Cantera $990,
-- Primera $1,990 y Selección $3,490. La página /precios/ vende otros:
--   Semilla 20  gratis   hasta 20 jugadores
--   Formativo   $299     21 a 50
--   Ascenso     $599     51 a 100
--   Primera     $999     101 a 250
--   Élite       a cotizar, más de 250 o varias sedes
-- Precios antes de IVA. Cada plan sube a otro por jugadores; no hay cobro por
-- jugador extra (extraPlayerMxn 0). Cantera y Selección se quedan activos (los
-- clubes demo usan Selección) pero ya no se ofrecen.
-- Complementos (Tienda, Patrocinios, Scouting, Eventos) van incluidos en Élite;
-- para los demás planes se prenden por club.

insert into public.plans (code, name, description, active, metadata) values
  ('semilla',   'Semilla 20', 'Gratis hasta 20 jugadores activos: jugadores, asistencia, cobranza, Taquilla y portal de familias.', true,
   '{"order":1,"forSale":true,"priceMxn":0,"maxPlayers":20,"extraPlayerMxn":0}'),
  ('formativo', 'Formativo',  'De 21 a 50 jugadores: todo Semilla, más contabilidad, pagos a proveedores, encuestas y partidos.', true,
   '{"order":2,"forSale":true,"priceMxn":299,"maxPlayers":50,"extraPlayerMxn":0}'),
  ('ascenso',   'Ascenso',    'De 51 a 100 jugadores: todo Formativo, más academias, porteros y utilería.', true,
   '{"order":3,"forSale":true,"priceMxn":599,"maxPlayers":100,"extraPlayerMxn":0}'),
  ('primera',   'Primera',    'De 101 a 250 jugadores: todo Ascenso con atención prioritaria.', true,
   '{"order":4,"forSale":true,"priceMxn":999,"maxPlayers":250,"extraPlayerMxn":0}'),
  ('elite',     'Élite',      'Más de 250 jugadores o varias sedes: todo, con Tienda, Patrocinios, Scouting y Eventos. A cotizar.', true,
   '{"order":5,"forSale":true,"priceMxn":null,"maxPlayers":null,"extraPlayerMxn":0,"cotizar":true}')
on conflict (code) do update set name = excluded.name, description = excluded.description, active = true,
  metadata = excluded.metadata, updated_at = now();

update public.plans set metadata = metadata || '{"forSale":false}'::jsonb, updated_at = now()
 where code in ('cantera', 'seleccion');

-- Módulos de cada plan (sólo los que existan en esta base).
with lista(plan, modulo) as (
  select p, m from unnest(array['semilla','formativo','ascenso','primera','elite']) p,
    unnest(array['admin','inicio','usuarios','club','direccion','jugadores','jugadores_estado','jugadores_familia',
                 'asistencia','calendario','cobranza','taquilla','centro_tanner','correcciones','prospectos','visoria_salud']) m
  union all
  select p, m from unnest(array['formativo','ascenso','primera','elite']) p,
    unnest(array['contabilidad','finanzas','pago_proveedor','encuestas','callups','convocatoria']) m
  union all
  select p, m from unnest(array['ascenso','primera','elite']) p, unnest(array['academias','utileria']) m
  union all
  select 'elite', m from unnest(array['catalogo','commerce_finance','tienda','patrocinadores','scouting','cursosVerano']) m
)
insert into public.plan_modules (plan_id, module_code, enabled)
select pl.id, l.modulo, true
  from lista l join public.plans pl on pl.code = l.plan join public.modules md on md.code = l.modulo
on conflict (plan_id, module_code) do update set enabled = true;

-- 'primera' existía con más módulos (metricas): fuera lo que ya no incluye.
delete from public.plan_modules pm using public.plans pl
 where pl.id = pm.plan_id and pl.code = 'primera'
   and pm.module_code not in ('admin','inicio','usuarios','club','direccion','jugadores','jugadores_estado','jugadores_familia',
     'asistencia','calendario','cobranza','taquilla','centro_tanner','correcciones','prospectos','visoria_salud',
     'contabilidad','finanzas','pago_proveedor','encuestas','callups','convocatoria','academias','utileria');

-- El producto se llamaba "TannerOS" (la base de Mi Club FC lo trae copiado): el
-- Portal y el mensaje de bienvenida a un club nuevo lo decían. Lo que se vende
-- es Mi Club FC. Sólo lo lee el Portal de la plataforma.
update public.platform_settings
   set value = jsonb_build_object('name', 'Mi Club FC', 'tagline', 'La app de tu club de fútbol')
 where key = 'product' and value->>'name' = 'TannerOS';
