-- h194 · El club puede ver la tarjeta de una familia sin que salga como "La abrió" (28/12/2026).
create or replace function public.v2_public_tarjeta(token text) returns jsonb language plpgsql security definer set search_path to '' as $$
declare c app.family_cards; g app.guardians; v_vig boolean; v_marca jsonb;
begin
  if coalesce(v2_public_tarjeta.token, '') !~ '^[A-Za-z0-9_-]{20,40}$' then return jsonb_build_object('estado', 'no_valida'); end if;
  select * into c from app.family_cards x where x.token = v2_public_tarjeta.token;
  v_marca := private.normalized_branding(c.organization_id);
  if c.id is null or v_marca is null then return jsonb_build_object('estado', 'no_valida'); end if;
  if c.opened_at is null and (auth.uid() is null or auth.uid() = (select x.user_id from app.guardians x where x.id = c.guardian_id)) then update app.family_cards x set opened_at = now() where x.id = c.id; end if;
  select * into g from app.guardians x where x.id = c.guardian_id;
  v_vig := private.tarjeta_vigente(g.id);
  return jsonb_build_object('estado', case when v_vig then 'vigente' else 'vencida' end, 'marca', v_marca, 'club', v_marca->>'organizationName', 'nombre', btrim(g.first_name || ' ' || coalesce(g.last_name, '')),
    'folio', private.tarjeta_folio(c.folio), 'codigo', case when v_vig then c.code end,
    'beneficios', case when not v_vig then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object('marca', s.name, 'titulo', b.title, 'condiciones', b.conditions, 'lugar', b.place, 'hasta', b.ends_on,
        'limite', b.monthly_limit, 'usados', private.usos_para_limite(c.id, b), 'periodo', b.limit_period, 'tipo', b.kind, 'quedan', private.beneficio_quedan(b)) order by s.name, b.created_at)
      from app.card_benefits b join app.sponsors s on s.id = b.sponsor_id where b.organization_id = c.organization_id and private.beneficio_vigente(b)), '[]'::jsonb) end,
    'usos', coalesce((select jsonb_agg(jsonb_build_object('fecha', u.used_at, 'marca', s.name, 'titulo', u.benefit_title) order by u.used_at desc)
      from (select * from app.card_uses y where y.card_id = c.id and y.voided_at is null order by y.used_at desc limit 20) u join app.sponsors s on s.id = u.sponsor_id), '[]'::jsonb));
end $$;
