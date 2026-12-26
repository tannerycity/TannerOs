-- h171 · Presidencia (24/12/2026): "no quiero que diga número premio, para que
-- no se tome como tal". Misma regla que h170; sólo cambia lo que dice.
create or replace function private.numero_premio() returns trigger language plpgsql security definer set search_path to '' as $$
declare v_new text := nullif(ltrim(btrim(coalesce(new.jersey_number, '')), '0'), ''); v_presi boolean;
begin
  -- Sólo cuando el número cambia: quien ya trae el 7 lo conserva.
  if tg_op = 'UPDATE' then
    if v_new is not distinct from nullif(ltrim(btrim(coalesce(old.jersey_number, '')), '0'), '') then return new; end if;
  end if;
  if v_new is null then new.jersey_pending := false; return new; end if;
  if (select auth.uid()) is null then return new; end if;
  v_presi := coalesce(private.is_presidency(new.organization_id), false);
  if not v_presi and exists (select 1 from app.club_reserved_numbers r where r.organization_id = new.organization_id and r.number = v_new) then
    raise exception 'El % sólo lo asigna Presidencia.', v_new;
  end if;
  new.jersey_pending := case when v_presi then false when tg_op = 'INSERT' then true else new.jersey_pending end;
  return new;
end $$;;
