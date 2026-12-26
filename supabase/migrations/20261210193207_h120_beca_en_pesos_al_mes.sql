-- h120 (10/12/2026): la beca se dice en pesos al mes.
--
-- Mich: "no me gustaría así como, tienes tanto porcentaje de beca... tu beca
-- es de que pagas tanto al mes y ya". El expediente del portal agrega
-- 'monthly': lo que la familia paga de mensualidad.
--
-- De dónde sale: la cuota de su perfil de cobro (base_monthly_fee, que ya
-- trae la beca aplicada). Patrocinado: $0 al mes; la familia sólo paga su
-- inscripción (Mich, 10/12/2026).

create or replace function private.portal_expediente(p_player_id uuid)
returns jsonb
language plpgsql
stable security definer
set search_path to 'pg_catalog', 'app', 'private'
as $function$
declare pl app.players; b app.player_benefits; v_max int; v_beca jsonb; v_pagas numeric;
begin
  if not private.portal_owns_player(p_player_id) then raise exception 'Not authorized'; end if;
  select * into pl from app.players where id = p_player_id;

  select bp.base_monthly_fee into v_pagas from app.billing_profiles bp where bp.player_id = p_player_id;

  select * into b from app.player_benefits x
   where x.player_id = p_player_id and x.active
     and (x.ends_on is null or x.ends_on >= current_date)
   order by x.priority nulls last, x.starts_on desc limit 1;

  -- Patrocinado: la familia no paga mensualidad (sólo su inscripción).
  if b.benefit_type = 'sponsor_funded' then v_pagas := 0; end if;

  if b.id is not null then
    select coalesce(s.max_warnings, 3) into v_max
      from app.scholarship_settings s where s.organization_id = pl.organization_id;
    v_beca := jsonb_build_object(
      'type', b.benefit_type,
      'modality', b.scholarship_modality,
      'percentage', b.percentage,
      'amount', coalesce(b.override_amount, b.fixed_amount),
      'monthly', v_pagas,
      'since', b.starts_on,
      'until', b.ends_on,
      'next_review', b.next_review_at,
      'max_warnings', coalesce(v_max, 3),
      'warnings', coalesce((
        select jsonb_agg(jsonb_build_object('cause', w.cause, 'at', w.created_at) order by w.created_at desc)
          from app.scholarship_warnings w where w.benefit_id = b.id), '[]'::jsonb));
  end if;

  return jsonb_build_object('joined_at', pl.joined_at, 'monthly', v_pagas, 'beca', v_beca);
end $function$;
;
