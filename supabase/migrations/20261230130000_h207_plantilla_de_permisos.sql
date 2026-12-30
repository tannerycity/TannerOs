-- h207 · Plantilla de permisos por puesto (30/12/2026).
--
-- Al dar de alta un club, provision_club copiaba los permisos de cada puesto
-- "del primer club de la base". En Tannery ese es Tannery City y funciona; en
-- la base de Mi Club FC el primero es un club demo sin permisos, así que cada
-- club nuevo nacía sin módulos (el dueño entraba y sólo veía Inicio, Mensajes
-- y Staff). Ahora la matriz vive en una plantilla propia, la misma probada en
-- Tannery, y no depende de qué club se creó primero.

create table if not exists private.role_module_template (
  role text not null,
  module_code text not null,
  can_read boolean not null default false,
  can_write boolean not null default false,
  primary key (role, module_code)
);
alter table private.role_module_template enable row level security;
revoke all on private.role_module_template from anon, authenticated;

insert into private.role_module_template (role, module_code, can_read, can_write) values
  ('Academia','academias',true,false),
  ('Academia','asistencia',true,true),
  ('Academia','calendario',true,false),
  ('Academia','centro_tanner',true,false),
  ('Academia','inicio',true,false),
  ('Contabilidad','academias',true,false),
  ('Contabilidad','centro_tanner',true,false),
  ('Contabilidad','cobranza',true,true),
  ('Contabilidad','contabilidad',true,true),
  ('Contabilidad','estacionamiento',true,true),
  ('Contabilidad','finanzas',true,true),
  ('Contabilidad','inicio',true,false),
  ('Contabilidad','taquilla',true,true),
  ('Dirección deportiva','academias',true,false),
  ('Dirección deportiva','asistencia',true,true),
  ('Dirección deportiva','calendario',true,true),
  ('Dirección deportiva','callups',true,true),
  ('Dirección deportiva','centro_tanner',true,false),
  ('Dirección deportiva','club',true,true),
  ('Dirección deportiva','convocatoria',true,true),
  ('Dirección deportiva','formacion',true,true),
  ('Dirección deportiva','formacion_direccion',true,true),
  ('Dirección deportiva','inicio',true,false),
  ('Dirección deportiva','jugadores',true,true),
  ('Dirección deportiva','jugadores_estado',true,false),
  ('Dirección deportiva','prospectos',true,false),
  ('Dirección deportiva','scouting',true,true),
  ('Dirección deportiva','utileria',true,false),
  ('Formadores','academias',true,false),
  ('Formadores','asistencia',true,true),
  ('Formadores','calendario',true,false),
  ('Formadores','callups',true,true),
  ('Formadores','centro_tanner',true,false),
  ('Formadores','club',true,true),
  ('Formadores','convocatoria',true,true),
  ('Formadores','formacion',true,true),
  ('Formadores','inicio',true,false),
  ('Formadores','jugadores',true,false),
  ('Formadores','scouting',true,true),
  ('Formadores','utileria',true,false),
  ('Marketing','calendario',true,true),
  ('Marketing','catalogo',true,true),
  ('Marketing','centro_tanner',true,false),
  ('Marketing','commerce_finance',true,true),
  ('Marketing','ideas',true,true),
  ('Marketing','inicio',true,false),
  ('Marketing','metricas',true,false),
  ('Marketing','patrocinadores',true,true),
  ('Marketing','tienda',true,true),
  ('Operaciones','academias',true,true),
  ('Operaciones','asistencia',true,true),
  ('Operaciones','calendario',true,true),
  ('Operaciones','callups',true,true),
  ('Operaciones','catalogo',true,true),
  ('Operaciones','centro_tanner',true,false),
  ('Operaciones','club',true,true),
  ('Operaciones','commerce_finance',true,true),
  ('Operaciones','convocatoria',true,true),
  ('Operaciones','cursosVerano',true,true),
  ('Operaciones','estacionamiento',true,true),
  ('Operaciones','inicio',true,false),
  ('Operaciones','jugadores',true,true),
  ('Operaciones','jugadores_estado',true,true),
  ('Operaciones','jugadores_familia',true,true),
  ('Operaciones','prospectos',true,true),
  ('Operaciones','taquilla',true,true),
  ('Operaciones','tienda',true,true),
  ('Operaciones','utileria',true,true),
  ('Presidencia','academias',true,true),
  ('Presidencia','admin',true,true),
  ('Presidencia','asistencia',true,true),
  ('Presidencia','calendario',true,true),
  ('Presidencia','callups',true,true),
  ('Presidencia','catalogo',true,true),
  ('Presidencia','centro_tanner',true,true),
  ('Presidencia','club',true,true),
  ('Presidencia','cobranza',true,true),
  ('Presidencia','commerce_finance',true,true),
  ('Presidencia','contabilidad',true,true),
  ('Presidencia','convocatoria',true,true),
  ('Presidencia','cursosVerano',true,true),
  ('Presidencia','direccion',true,true),
  ('Presidencia','encuestas',true,true),
  ('Presidencia','estacionamiento',true,true),
  ('Presidencia','finanzas',true,true),
  ('Presidencia','formacion',true,true),
  ('Presidencia','formacion_direccion',true,true),
  ('Presidencia','ideas',true,true),
  ('Presidencia','inicio',true,true),
  ('Presidencia','jugadores',true,true),
  ('Presidencia','jugadores_estado',true,true),
  ('Presidencia','jugadores_familia',true,true),
  ('Presidencia','live',true,true),
  ('Presidencia','metricas',true,true),
  ('Presidencia','patrocinadores',true,true),
  ('Presidencia','prospectos',true,true),
  ('Presidencia','qa',true,true),
  ('Presidencia','scouting',true,true),
  ('Presidencia','sync',true,true),
  ('Presidencia','taquilla',true,true),
  ('Presidencia','tienda',true,true),
  ('Presidencia','usuarios',true,true),
  ('Presidencia','utileria',true,true),
  ('Presidencia','visoria_salud',true,true),
  ('Scouting','calendario',true,false),
  ('Scouting','centro_tanner',true,false),
  ('Scouting','inicio',true,false),
  ('Scouting','scouting',true,true),
  ('Tanner','calendario',false,false),
  ('Tanner','centro_tanner',true,false),
  ('Tanner','inicio',true,false),
  ('Taquilla','calendario',true,false),
  ('Taquilla','centro_tanner',true,false),
  ('Taquilla','cobranza',true,true),
  ('Taquilla','cursosVerano',true,false),
  ('Taquilla','estacionamiento',true,true),
  ('Taquilla','inicio',true,false),
  ('Taquilla','taquilla',true,true),
  ('Taquilla','tienda',true,true)
on conflict (role, module_code) do nothing;

-- provision_club copia de la plantilla (sólo módulos que existan en esta base).
do $$
declare d text;
begin
  d := pg_get_functiondef('private.provision_club(jsonb)'::regprocedure);
  d := replace(d,
    'from public.role_module_permissions rmp where rmp.organization_id = v_plantilla;',
    'from private.role_module_template rmp join public.modules md on md.code = rmp.module_code;');
  if position('private.role_module_template' in d) = 0 then
    raise exception 'h207: no encontré dónde provision_club copia los permisos';
  end if;
  execute d;
end $$;

-- Clubes que ya nacieron sin permisos (los demo de Mi Club FC): se les pone
-- la plantilla. Un club que ya tiene su matriz no se toca.
insert into public.role_module_permissions (organization_id, role, module_code, can_read, can_write)
select o.id, t.role, t.module_code, t.can_read, t.can_write
  from public.organizations o
  cross join private.role_module_template t
  join public.modules md on md.code = t.module_code
 where not exists (select 1 from public.role_module_permissions x where x.organization_id = o.id)
on conflict do nothing;
