-- h192 · Uniformes: "Sí tiene" fallaba con
-- 'column reference "organization_id" is ambiguous' (28/12/2026).
-- En v2_set_uniforme_antes (h121) los parámetros se llaman igual que las
-- columnas (organization_id, player_id, jerseys, note). El
-- ON CONFLICT (organization_id, player_id) no sabía si eran las columnas o
-- los parámetros, y marcar "Sí tiene" a un Tanner nuevo tronaba.
-- Ahora el conflicto se nombra por la llave primaria y el cuerpo sólo usa
-- variables propias. Misma firma, mismos permisos, mismo resultado.
create or replace function public.v2_set_uniforme_antes(organization_id uuid, player_id uuid, jerseys integer, note text default null::text)
returns jsonb language plpgsql security definer
set search_path to 'pg_catalog', 'app', 'private'
as $function$
declare v_org uuid := organization_id; v_player uuid := player_id; v_n int := jerseys; v_note text := note;
begin
  if not private.has_module_access(v_org, 'players', true) then raise exception 'Not authorized'; end if;
  if not exists (select 1 from app.players p where p.id = v_player and p.organization_id = v_org) then raise exception 'Player not found'; end if;
  if v_n is null or v_n < 0 or v_n > 10 then raise exception 'Jerseys must be between 0 and 10'; end if;
  if v_n = 0 then
    delete from app.player_uniform_prior u where u.organization_id = v_org and u.player_id = v_player;
  else
    insert into app.player_uniform_prior as u (organization_id, player_id, jerseys, note, set_by, set_at)
    values (v_org, v_player, v_n, nullif(trim(coalesce(v_note, '')), ''), auth.uid(), now())
    on conflict on constraint player_uniform_prior_pkey do update
      set jerseys = excluded.jerseys, note = excluded.note, set_by = excluded.set_by, set_at = now();
  end if;
  return private.jerseys_del_tanner(v_org, v_player);
end $function$;
