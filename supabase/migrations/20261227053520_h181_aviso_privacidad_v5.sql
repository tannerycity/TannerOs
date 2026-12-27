-- h181 · Aviso de privacidad v5 (27/12/2026)
--
-- La ficha del Tanner (h180) pide tipo de sangre y domicilio del menor. La v4
-- no los nombraba: la v5 los agrega y dice para qué son. Al cambiar la versión,
-- cada familia lo vuelve a aceptar (un toque, dentro de la misma ficha). El
-- disparador trg_consent_documents_snapshot guarda la v4 en su historial.
do $$
declare
  v_viejo1 constant text := 'Del menor: nombre y apellidos, fecha de nacimiento, sexo, escuela, categoría de interés, pierna dominante, fotografía, y cuando aplica, alergias o condiciones médicas relevantes para su seguridad durante la actividad física.';
  v_nuevo1 constant text := 'Del menor: nombre y apellidos, fecha de nacimiento, sexo, escuela, domicilio, categoría de interés, pierna dominante, fotografía, y cuando aplica, alergias, condiciones médicas y tipo de sangre, relevantes para su seguridad durante la actividad física.';
  v_viejo2 constant text := 'Los pedimos únicamente porque son necesarios para cuidarlo durante la actividad y para identificarlo, y los tratamos con acceso restringido al personal del club que los necesita para su función.';
  v_nuevo2 constant text := 'Los pedimos únicamente porque son necesarios para cuidarlo durante la actividad y para identificarlo, y los tratamos con acceso restringido al personal del club que los necesita para su función. Los datos de salud y el domicilio del menor se usan para atenderlo en caso de emergencia y nunca se publican ni aparecen en avisos o listas. Puedes consultarlos y actualizarlos tú mismo en el portal de familias.';
  n int;
begin
  update app.consent_documents d
     set body = replace(replace(d.body, v_viejo1, v_nuevo1), v_viejo2, v_nuevo2),
         version = d.version + 1, published_at = now(), effective_date = current_date, updated_at = now()
   where d.organization_id = '3776f3a6-8c3d-4f46-bd03-5f1e59deb6f8' and d.code = 'privacidad' and d.active
     and d.version = 4 and position(v_viejo1 in d.body) > 0 and position(v_viejo2 in d.body) > 0;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'El Aviso de privacidad no está como se esperaba (v4): no se cambió nada'; end if;
end $$;