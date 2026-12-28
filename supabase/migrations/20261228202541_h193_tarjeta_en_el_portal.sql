-- h193 · La Tarjeta Familia dentro del portal de familias (28/12/2026).
--
-- Presidencia: "¿en qué parte de aquí podemos ver la credencial que los papás tienen
-- que enseñar a cualquier patrocinador?". Cada tutor ve sólo la suya, con su sesión.
-- Si todavía no existe, se crea aquí, igual que cuando el club abre la lista.

create or replace function public.v2_portal_tarjeta() returns jsonb language plpgsql security definer set search_path to '' as $$
declare g app.guardians; c app.family_cards; v_n int; v_marcas jsonb;
begin
  select * into g from private.portal_guardian();
  if g.id is null then raise exception 'Portal access required'; end if;
  if not private.tarjeta_vigente(g.id) then return null; end if;
  select count(*)::int, coalesce(jsonb_agg(distinct s.name), '[]'::jsonb) into v_n, v_marcas
    from app.card_benefits b join app.sponsors s on s.id = b.sponsor_id
   where b.organization_id = g.organization_id and private.beneficio_vigente(b);
  -- Sin beneficios no se ofrece: la familia no abre una tarjeta vacía.
  if v_n = 0 then return null; end if;
  select * into c from app.family_cards x where x.guardian_id = g.id;
  if c.id is null then
    perform pg_advisory_xact_lock(hashtext('family_cards' || g.organization_id::text));
    insert into app.family_cards(organization_id, guardian_id, folio)
      values (g.organization_id, g.id, (select coalesce(max(x.folio), 0) + 1 from app.family_cards x where x.organization_id = g.organization_id))
      on conflict do nothing;
    select * into c from app.family_cards x where x.guardian_id = g.id;
  end if;
  return jsonb_build_object('token', c.token, 'folio', private.tarjeta_folio(c.folio), 'beneficios', v_n, 'marcas', v_marcas);
end $$;
revoke all on function public.v2_portal_tarjeta() from public, anon;
grant execute on function public.v2_portal_tarjeta() to authenticated;
