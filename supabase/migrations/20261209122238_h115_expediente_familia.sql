-- h115 · Expediente de la familia en el portal (08/12/2026, Mich: "que sepan
-- también cuál es su beca... algunos tienen sanciones").
--
-- La familia ve en Mi Tanner:
--   - desde cuándo está su Tanner en el club (joined_at; si no hay, null y el
--     portal pide completarlo),
--   - su beca activa con modalidad, vigencia y próxima revisión,
--   - los avisos (advertencias) registrados contra esa beca y el máximo antes
--     de una revisión formal (scholarship_settings.max_warnings).
--
-- Sólo lectura, con la misma puerta que el resto del portal
-- (private.portal_owns_player). De las advertencias se manda la causa y la
-- fecha, NO la nota interna del staff.

create or replace function private.portal_expediente(p_player_id uuid)
returns jsonb
language plpgsql
stable security definer
set search_path to 'pg_catalog', 'app', 'private'
as $function$
declare pl app.players; b app.player_benefits; v_max int; v_beca jsonb;
begin
  if not private.portal_owns_player(p_player_id) then raise exception 'Not authorized'; end if;
  select * into pl from app.players where id = p_player_id;

  select * into b from app.player_benefits x
   where x.player_id = p_player_id and x.active
     and (x.ends_on is null or x.ends_on >= current_date)
   order by x.priority nulls last, x.starts_on desc limit 1;

  if b.id is not null then
    select coalesce(s.max_warnings, 3) into v_max
      from app.scholarship_settings s where s.organization_id = pl.organization_id;
    v_beca := jsonb_build_object(
      'type', b.benefit_type,
      'modality', b.scholarship_modality,
      'percentage', b.percentage,
      'amount', coalesce(b.override_amount, b.fixed_amount),
      'since', b.starts_on,
      'until', b.ends_on,
      'next_review', b.next_review_at,
      'max_warnings', coalesce(v_max, 3),
      'warnings', coalesce((
        select jsonb_agg(jsonb_build_object('cause', w.cause, 'at', w.created_at) order by w.created_at desc)
          from app.scholarship_warnings w where w.benefit_id = b.id), '[]'::jsonb));
  end if;

  return jsonb_build_object('joined_at', pl.joined_at, 'beca', v_beca);
end $function$;

create or replace function public.v2_portal_expediente(player_id uuid)
returns jsonb
language sql
security definer
set search_path to 'pg_catalog', 'private'
as $function$ select private.portal_expediente(player_id); $function$;

revoke all on function private.portal_expediente(uuid) from public, anon;
revoke all on function public.v2_portal_expediente(uuid) from public, anon;
grant execute on function public.v2_portal_expediente(uuid) to authenticated;;
