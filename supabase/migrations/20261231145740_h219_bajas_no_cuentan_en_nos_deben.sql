-- h219 · Las bajas quedan como histórico y no cuentan (31/12/2026, Presidencia):
-- "quedan como histórico y que no cuenten". Dinero › Análisis › Nos deben hoy
-- (por categoría y por tipo, y su desglose) suma sólo a los Tanners activos,
-- igual que "Quién nos debe". Lo que deben las bajas sigue en su ficha y en
-- Quién nos debe › Bajas.
do $h219$
declare f regprocedure; d text;
  v_viejo constant text := 'cb.computed_status in (''pending'', ''partial'') and cb.balance_due > 0';
  v_nuevo constant text := 'cb.computed_status in (''pending'', ''partial'') and cb.balance_due > 0 and coalesce(pl.status, ''active'') = ''active''';
begin
  foreach f in array array['private.query_finance_analytics(uuid,date,date)'::regprocedure, 'private.query_finance_detail(uuid,date,date,text,text)'::regprocedure] loop
    d := pg_get_functiondef(f);
    if position(v_nuevo in d) > 0 then continue; end if;
    if (length(d) - length(replace(d, v_viejo, ''))) / length(v_viejo) <> 1 then raise exception 'h219: % cambió; revisar a mano', f; end if;
    execute replace(d, v_viejo, v_nuevo);
  end loop;
end $h219$;
