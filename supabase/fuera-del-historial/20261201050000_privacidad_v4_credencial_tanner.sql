-- Aviso de privacidad v4 (01/12/2026): Credencial Tanner.
-- Presidencia: "cuando se registren, hay que poner eso en el aviso de
-- privacidad, que si se le pone que sí, sirve para que se pueda ver la
-- credencial Tanner" y "publica el aviso v4".
-- Se agregan, sin tocar lo demás:
--  1) finalidad necesaria: la Credencial Tanner con QR para identificarlo; lo
--     que ve quien escanea (activo, nombre, categoría, dorsal; nunca médicos,
--     teléfonos ni pagos);
--  2) finalidad opcional: la foto en la verificación, sólo con permiso de imagen;
--  3) seguridad: la única excepción al "espacio privado" de las fotos.
-- Cada inserción se hace en un punto que debe existir UNA sola vez; si no, no
-- se cambia nada (raise).

do $$
declare v_org uuid; v_doc app.consent_documents; v_body text; v_n int;
  a1 constant text := '• Identificarlo el día del entrenamiento y confirmar quién está autorizado a recogerlo.';
  a2 constant text := '• Publicar la imagen del menor en redes sociales, página web y material de difusión del club.';
  a3 constant text := 'Las fotografías se almacenan en un espacio privado que no es accesible públicamente.';
begin
  select id into v_org from public.organizations where slug = 'tannery-city-fc' limit 1;
  if v_org is null then return; end if;
  select * into v_doc from app.consent_documents where organization_id = v_org and code = 'privacidad';
  if v_doc.id is null then return; end if;
  if position('Credencial Tanner' in v_doc.body) > 0 then return; end if; -- ya publicada
  v_body := v_doc.body;
  foreach v_n in array array[1, 2, 3] loop
    if (length(v_body) - length(replace(v_body, (array[a1, a2, a3])[v_n], ''))) / length((array[a1, a2, a3])[v_n]) <> 1 then
      raise exception 'Aviso v4: el punto % no está exactamente una vez; no se cambia nada', v_n;
    end if;
  end loop;
  v_body := replace(v_body, a1, a1 || E'\n• Emitir su Credencial Tanner con código QR para identificarlo. Quien escanea el código sólo ve si está activo en el club, su nombre, categoría y dorsal; nunca datos médicos, teléfonos ni pagos.');
  v_body := replace(v_body, a2, a2 || E'\n• Mostrar la fotografía del menor cuando alguien verifica su Credencial Tanner escaneando su código QR (por ejemplo, un árbitro o la liga en un torneo). Sin esta autorización, la verificación no muestra foto.');
  v_body := replace(v_body, a3, a3 || ' La única excepción es la verificación de la Credencial Tanner: si autorizaste el uso de imagen, la foto se muestra por unos minutos a quien escanea el código QR.');

  update app.consent_documents set version = v_doc.version + 1, effective_date = current_date, published_at = now(), body = v_body
   where id = v_doc.id;

  insert into app.centro_tanner_changes(organization_id, version_label, title, description, effective_date, status, related_document_code, published_at)
  values (v_org, 'v' || (v_doc.version + 1) || ' · 1 dic 2026', 'Credencial Tanner con código QR',
    'Aviso de privacidad: agregamos la Credencial Tanner con código QR para identificar a cada Tanner (quien la escanea sólo ve si está activo, su nombre, categoría y dorsal; nunca datos médicos, teléfonos ni pagos) y, como finalidad opcional, mostrar su foto al verificarla, sólo si autorizaste el uso de imagen.',
    current_date, 'published', 'privacidad', now());
end $$;
