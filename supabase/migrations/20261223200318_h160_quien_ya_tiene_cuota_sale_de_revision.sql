-- h160 · Quien ya tiene cuota sale de revisión (23/12/2026)
--
-- Al fichar sin cuota, el perfil queda needs_review=true y el cobro mensual lo
-- salta. Nada lo quitaba después: ni el paquete, ni el plan, ni la familia. Un
-- Tanner con paquete de $800 llevaba meses sin mensualidad y otros 9 se habrían
-- quedado igual en enero.
--
-- La regla vive en un solo lugar, sin importar por dónde se le ponga la cuota:
--   · con paquete o con cuota mayor a cero, sale de revisión y deja de ser exento;
--   · si el mes en curso no tiene mensualidad, empieza a pagar el mes que entra:
--     quitar el candado nunca cobra de golpe un mes que no se cobró a tiempo.
-- El patrocinio sin configurar tiene su propio candado y no se toca.
create or replace function private.release_billing_review() returns trigger
language plpgsql security definer set search_path to '' as $function$
declare v_mes date;
begin
  select date_trunc('month', now() at time zone coalesce(nullif(o.timezone,''),'America/Mexico_City'))::date into v_mes
    from public.organizations o where o.id = new.organization_id;
  new.needs_review := false;
  new.review_reason := null;
  new.is_exempt := false;
  if date_trunc('month', new.billing_start)::date <= v_mes
     and not exists (select 1 from app.charges c where c.organization_id = new.organization_id and c.player_id = new.player_id
                      and c.charge_type = 'monthly_fee' and c.billing_period = v_mes and c.voided_at is null) then
    new.billing_start := (v_mes + interval '1 month')::date;
  end if;
  return new;
end $function$;
revoke all on function private.release_billing_review() from public, anon, authenticated;

drop trigger if exists trg_release_billing_review on app.billing_profiles;
create trigger trg_release_billing_review before update on app.billing_profiles
for each row when (old.needs_review and new.needs_review
  and new.review_reason in ('Cuota pendiente de configurar al convertir prospecto','Jugador activo sin cuota ni beca definida en v1')
  and (new.package_id is not null or new.base_monthly_fee > 0))
execute function private.release_billing_review();

-- Quien ya tenía paquete o cuota y seguía atorado: el mismo candado lo libera.
update app.billing_profiles set updated_at = now()
 where status = 'active' and needs_review
   and review_reason in ('Cuota pendiente de configurar al convertir prospecto','Jugador activo sin cuota ni beca definida en v1')
   and (package_id is not null or base_monthly_fee > 0);
;
