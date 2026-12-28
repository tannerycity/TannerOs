-- h195 · Repara h194 (28/12/2026): partió de un texto anterior a h190 y la tarjeta de la
-- familia dejó de decir su tope por niño. El escáner del negocio nunca cambió.
do $m$
declare v text := pg_get_functiondef('public.v2_public_tarjeta(text)'::regprocedure); antes text := '''limite'', b.monthly_limit,';
begin
  if (length(v) - length(replace(v, antes, ''))) / length(antes) <> 1 then raise exception 'h195: no coincide'; end if;
  execute replace(v, antes, '''limite'', private.tope_de(c.id, b), ''por'', b.limit_per, ''cada'', b.monthly_limit,');
end $m$;
