-- Espacios físicos reales del complejo (lista de Presidencia, 29/12/2026).
-- Sustituye "Frente Españita 1-8" y las canchas genéricas por una tarjeta por
-- tipo de espacio. Se renombra lo que ya existía (conserva foto y cotizaciones)
-- y lo que sobra se archiva, no se borra.
--   · La cantidad va en family (Subcategoría): se ve en la tarjeta y se edita
--     en el formulario, y no sale en la propuesta a la marca.
--   · Sin metadata.piezas a propósito: la propuesta mensual multiplica por
--     piezas y una sola lona saldría como "25 espacios".
--   · Precio por cotizar: los $1,800 eran de los Frentes; quedan en la nota.
do $carga$
declare
  v_org uuid := '3776f3a6-8c3d-4f46-bd03-5f1e59deb6f8';
  r record; v_n int;
begin
  if exists (select 1 from app.sponsor_assets where organization_id = v_org and metadata->>'carga' = 'espacios-2026-12-29') then
    raise exception 'Esta carga ya se corrió';
  end if;
  for r in select * from (values
    -- nombre anterior (null = nuevo), nombre, cantidad, descripción, disponibilidad
    (null, 'Señalética · Travesaños porterías grandes', '2 porterías', 'Travesaño de portería en cancha', 'available'),
    (null, 'Señalética · Travesaños porterías chicas', '2 porterías', 'Travesaño de portería chica', 'available'),
    (null, 'Señalética · Gafetes de estacionamiento', 'Cantidad por definir', 'Tu marca en los gafetes de estacionamiento', 'available'),
    (null, 'Zona Oficina · Poste con lona grande', '1 espacio', 'Lona grande en poste, zona de oficina', 'available'),
    (null, 'Zona We Are Tanners · Espacios publicitarios', '25 espacios · 7 ocupados', 'Espacio publicitario en la zona We Are Tanners', 'partial'),
    (null, 'Zona We Are Tanners · Bancas', '2 espacios', 'Espacio publicitario en banca', 'available'),
    (null, 'Zona We Are Tanners · Postes', '2 espacios', 'Poste publicitario en la zona We Are Tanners', 'available'),
    ('Cancha Lechuguilla', 'Cancha Lechuguilla · Junto a la casa', '5 espacios · 0 ocupados', 'Espacio publicitario de 2x3 m junto a la casa', 'available'),
    (null, 'Cancha Lechuguilla · Junto a la calle', '4 espacios · 0 ocupados', 'Espacio publicitario de 2x3 m junto a la calle', 'available'),
    (null, 'Zona Casa Verde · Espacios publicitarios', '9 espacios', 'Espacio publicitario en la zona Casa Verde', 'available'),
    ('Frente Españita 1', 'Zona Españita · Superior exterior', '3 lonas · la más costosa', 'Lona en la parte superior exterior, vista a la calle', 'available'),
    ('Frente Españita 2', 'Zona Españita · Inferior exterior doble', '1 espacio doble', 'Espacio doble en la parte inferior exterior', 'available'),
    ('Frente Españita 3', 'Zona Españita · Inferior exterior triple', '2 espacios triples', 'Espacio triple en la parte inferior exterior', 'available'),
    ('Cancha Españita', 'Zona Españita · Superior interior', '3 lonas', 'Lona en la parte superior interior', 'available'),
    ('Frente Españita 5', 'Zona Españita · Inferior interior abajo', '3 espacios', 'Espacio en la parte inferior interior, debajo de las lonas del club', 'available'),
    ('Frente Españita 6', 'Zona Españita · Inferior interior a los lados', '2 espacios', 'Espacio en la parte inferior interior, a un lado de las lonas del club', 'available'),
    ('Cancha Chavicos', 'Cancha Chavicos · Zona Españita interior', '6 espacios', 'Espacio publicitario de 2x3 m, lado interior', 'available'),
    ('Frente Españita 4', 'Cancha Chavicos · Zona Españita exterior', '6 espacios', 'Espacio publicitario de 2x3 m, lado exterior', 'available'),
    ('Tienda · acceso', 'Zona Entrada · Pared pintada Welcome', '1 pared', 'Pared pintada en la entrada, arriba de la tienda a la derecha', 'available')
  ) t(antes, nombre, cantidad, descripcion, disp) loop
    if r.antes is null then
      insert into app.sponsor_assets(organization_id, name, category, price, description, availability, metadata, entity, channel, unit, family, price_status)
      values (v_org, r.nombre, 'park', null, r.descripcion, r.disp, '{"carga":"espacios-2026-12-29"}', 'TCP', 'Presencial', 'por mes', r.cantidad, 'por_cotizar');
    else
      update app.sponsor_assets set
        internal_notes = concat_ws(' ', 'Antes "' || name || '"' || coalesce(' a $' || price::int || ' al mes', '') || '.', internal_notes),
        metadata = (metadata - 'piezas') || jsonb_build_object('carga', 'espacios-2026-12-29', 'antes',
          jsonb_build_object('name', name, 'price', price, 'price_status', price_status, 'family', family, 'description', description, 'piezas', metadata->'piezas')),
        name = r.nombre, family = r.cantidad, description = r.descripcion, availability = r.disp,
        price = null, price_status = 'por_cotizar', updated_at = now()
      where organization_id = v_org and archived_at is null and category = 'park' and name = r.antes;
      get diagnostics v_n = row_count;
      if v_n <> 1 then raise exception 'Se esperaba un "%" y hubo %', r.antes, v_n; end if;
    end if;
  end loop;
  update app.sponsor_assets set archived_at = now(), updated_at = now(),
    metadata = metadata || '{"archivadoPor":"espacios-2026-12-29"}'
  where organization_id = v_org and archived_at is null and category = 'park'
    and name in ('Frente Españita 7', 'Frente Españita 8', 'Señalética del complejo') and photo_path is null;
  get diagnostics v_n = row_count;
  if v_n <> 3 then raise exception 'Se esperaba archivar 3 y fueron %', v_n; end if;
end $carga$;
