-- C6b · El plan del mes en curso solo se reclama en sus primeros 7 días (30/11/2026)
--
-- El 30 de noviembre "Publica el plan de noviembre" ya no sirve de nada: lo que
-- importa es el siguiente mes. Misma regla que el aviso del Calendario.

do $migracion$
declare d text; n int;
begin
  d := pg_get_functiondef('private.week_status(uuid,uuid,date)'::regprocedure);
  if position('if not v_pa and extract(day from v_ref) <= 7 then' in d) > 0 then return; end if;
  n := length(d);
  d := replace(d, $m$        if not v_pa then$m$, $n$        if not v_pa and extract(day from v_ref) <= 7 then$n$);
  if length(d) = n then raise exception 'week_status: no encontré el plan del mes en curso'; end if;
  execute d;
end
$migracion$;
;
