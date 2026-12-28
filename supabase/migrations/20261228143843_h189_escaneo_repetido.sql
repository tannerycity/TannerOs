-- h189 · Tarjeta Familia: el segundo escaneo no se ve como uno nuevo (28/12/2026).
--
-- Al probarla como tester: en los 2 minutos después de registrar, la misma tarjeta
-- volvía a salir en verde (para no contar doble con mala señal). Con una captura de
-- pantalla, dos personas en fila recibían dos beneficios. Ahora se marca como repetido.
do $m$
declare v text; c record;
begin
  for c in select * from (values
    ('public.v2_public_tarjeta_negocio(text,text,uuid)', 'and u.used_at > now() - interval ''2 minutes'') then r := r || jsonb_build_object(''registro'', ''ok'', ''registrado'', b.title);', 'and u.used_at > now() - interval ''2 minutes'') then r := r || jsonb_build_object(''registro'', ''ok'', ''registrado'', b.title, ''repetido'', true);')
  ) t(f, antes, despues) loop
    v := pg_get_functiondef(c.f::regprocedure);
    if (length(v) - length(replace(v, c.antes, ''))) / length(c.antes) <> 1 then raise exception 'h189: no coincide %', c.f; end if;
    execute replace(v, c.antes, c.despues);
  end loop;
end $m$;
