-- La Voz Tanner: de 50 voluntarias se usan 15 en Apertura 2026 (Presidencia,
-- 29/12/2026). Las otras 35 no se borran: quedan en el banco como "No se usa"
-- y se reactivan por edicion o para el siguiente semestre.
update app.voz_banco b set pregunta = jsonb_set(b.pregunta, '{nivel}', '"banco"')
  from public.organizations o
 where o.id = b.organization_id and o.slug = 'tannery-city-fc' and b.pregunta->>'nivel' = 'insight'
   and b.codigo <> all (array['A-02','B-03','B-04','D-01','D-04','E-01','E-04','E-05','F-05','G-02','I-10','J-01','K-01','K-03','L-01']);
