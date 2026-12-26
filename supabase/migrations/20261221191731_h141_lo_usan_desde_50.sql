-- h141 (21/12/2026): "se me haría bien chafa que diga más de 10 Tanners".
-- Regla: el número sólo sale cuando presume. Debajo de 50, nada; luego hitos
-- redondos: +50, +100…+400 (de 100 en 100), +500, +1,000, +2,000…
create or replace function private.cifra_publica(p_n integer)
returns integer language sql immutable
as $$
  select case
    when coalesce(p_n,0) < 50 then null
    when p_n < 100 then 50
    when p_n < 500 then (p_n / 100) * 100
    when p_n < 1000 then 500
    else (p_n / 1000) * 1000 end;
$$;
revoke all on function private.cifra_publica(integer) from public, anon, authenticated;
;
