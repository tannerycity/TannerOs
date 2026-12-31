-- h214 · La mensualidad suma los módulos extra, más formas de pago y el equipo
-- del panel (30/12/2026).
--
-- Presidencia: "ahí está tu módulo, págalo, préndelo... que incluso también
-- puedan pagar, le pongo un link... o que transfieran... y que ahí yo pueda
-- meter a otros... alguien que me esté ayudando".
--
-- 1) run_club_billing suma a extras_mxn el precio de cada módulo extra
--    prendido (h213 lo guarda en organization_module_overrides.limits) y
--    guarda el desglose en club_invoices.extra_modules. El aviso ya no dice
--    "TannerOS": se llama "Tu mensualidad".
-- 2) Datos de cobro: además de la CLABE, un código para pagar en tiendas
--    (OXXO, 7-Eleven...) y un link de pago. El club los ve en su mensualidad.
-- 3) Equipo del panel: el administrador ve, invita (por correo de una cuenta
--    que ya exista) y quita a otros administradores. Nadie se quita a sí mismo
--    ni deja el panel sin administradores.
-- repetible

alter table public.club_invoices add column if not exists extra_modules jsonb not null default '[]'::jsonb;

-- Los extras con precio de un club, como se cobran este mes.
create or replace function private.club_extra_modules(p_organization_id uuid)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('code', o.module_code, 'name', m.name, 'priceMxn', (o.limits->>'priceMxn')::numeric) order by m.sort_order), '[]'::jsonb)
  from public.organization_module_overrides o join public.modules m on m.code = o.module_code
  where o.organization_id = p_organization_id and o.enabled and coalesce(nullif(o.limits->>'priceMxn','')::numeric, 0) > 0
$$;

create or replace function private.run_club_billing(p_now timestamp with time zone default now())
returns jsonb
language plpgsql security definer set search_path = ''
as $function$
declare
  v_cfg jsonb := coalesce((select value from public.platform_settings where key = 'billing'), '{}'::jsonb);
  v_due int := least(greatest(coalesce(nullif(v_cfg->>'dueDay','')::int, 5), 1), 28);
  v_late numeric := coalesce(nullif(v_cfg->>'lateFeeMxn','')::numeric, 100);
  v_ro int := least(greatest(coalesce(nullif(v_cfg->>'readOnlyDay','')::int, 15), 1), 28);
  v_hoy date := (p_now at time zone 'America/Mexico_City')::date;
  v_periodo date := date_trunc('month', (p_now at time zone 'America/Mexico_City'))::date;
  r record; i record; v_inv uuid; v_n int := 0; v_rec int := 0; v_bloq int := 0;
  v_max int; v_extra int; v_mods jsonb; v_mods_mxn numeric;
begin
  if v_ro <= v_due then v_ro := v_due + 1; end if;

  -- 1. Emitir el cobro del mes a cada club que paga y ya existía al empezar el mes.
  for r in
    select o.id org, pl.code, pl.metadata pm, coalesce((o.settings->>'founder')::boolean, false) founder,
           (select count(*) from app.players x where x.organization_id = o.id and x.status = 'active' and x.archived_at is null) activos
    from public.organizations o
    join lateral (select s.plan_id from public.subscriptions s where s.organization_id = o.id and s.status = 'active' order by s.created_at desc limit 1) s on true
    join public.plans pl on pl.id = s.plan_id
    where o.status = 'active' and coalesce((pl.metadata->>'forSale')::boolean, false)
      and not coalesce((o.settings->>'demo')::boolean, false)
      and (o.created_at at time zone 'America/Mexico_City')::date < v_periodo
      and not exists (select 1 from public.club_invoices ci where ci.organization_id = o.id and ci.period = v_periodo)
  loop
    v_max := nullif(r.pm->>'maxPlayers', '')::int;
    v_extra := case when v_max is null then 0 else greatest(r.activos - v_max, 0) end;
    v_mods := private.club_extra_modules(r.org);
    v_mods_mxn := coalesce((select sum((x->>'priceMxn')::numeric) from jsonb_array_elements(v_mods) x), 0);
    insert into public.club_invoices(organization_id, period, plan_code, base_mxn, extra_players, extras_mxn, extra_modules, due_date, read_only_date)
    values (r.org, v_periodo, r.code, coalesce(nullif(r.pm->>'priceMxn','')::numeric, 0) * case when r.founder then 0.5 else 1 end,
            v_extra, v_extra * coalesce(nullif(r.pm->>'extraPlayerMxn','')::numeric, 0) + v_mods_mxn, v_mods,
            v_periodo + (v_due - 1), v_periodo + (v_ro - 1))
    on conflict (organization_id, period) do nothing
    returning id into v_inv;
    if v_inv is not null then v_n := v_n + 1; end if;
  end loop;

  -- 2. Lo pendiente: avisos, recargo y candado.
  for i in select ci.*, private.club_invoice_total(ci) total from public.club_invoices ci where ci.status = 'pending' order by ci.period loop
    perform private.club_invoice_notify(i.id, 'emitido', 'Tu mensualidad',
      format('Tu mensualidad de %s es de %s. Págala a más tardar el %s; después lleva %s de recargo.',
        (array['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'])[extract(month from i.period)::int],
        to_char(i.total, 'FM$999,999,990'), to_char(i.due_date, 'DD/MM'), to_char(v_late, 'FM$999,990')));
    if v_hoy = i.due_date then
      perform private.club_invoice_notify(i.id, 'vence', 'Hoy vence tu mensualidad',
        format('Hoy es el último día para pagar %s sin recargo.', to_char(i.total, 'FM$999,999,990')));
    end if;
    if v_hoy > i.due_date and i.late_fee_mxn = 0 and v_late > 0 then
      update public.club_invoices set late_fee_mxn = v_late, updated_at = now() where id = i.id;
      v_rec := v_rec + 1;
      perform private.club_invoice_notify(i.id, 'recargo', 'Se sumó el recargo',
        format('Tu mensualidad ya lleva %s de recargo: total %s. Si no se paga, el %s el club queda en solo lectura.',
          to_char(v_late, 'FM$999,990'), to_char(i.total + v_late, 'FM$999,999,990'), to_char(i.read_only_date, 'DD/MM')));
    end if;
    if v_hoy >= i.read_only_date then
      if private.refresh_club_hold(i.organization_id, v_hoy) then
        v_bloq := v_bloq + 1;
        perform private.club_invoice_notify(i.id, 'bloqueo', 'Tu club quedó en solo lectura',
          'Tu equipo puede ver todo, pero no guardar cambios, hasta registrar el pago de la mensualidad. Las familias y la tienda siguen igual.');
      end if;
    end if;
  end loop;
  return jsonb_build_object('emitidos', v_n, 'recargos', v_rec, 'bloqueados', v_bloq);
end $function$;

-- 2) Datos de cobro con código de tiendas y link de pago.
create or replace function private.update_platform_billing(p jsonb)
returns jsonb
language plpgsql security definer set search_path = ''
as $function$
declare v jsonb; v_clabe text := nullif(regexp_replace(coalesce(p->>'clabe', ''), '\D', '', 'g'), '');
  v_codigo text := nullif(regexp_replace(coalesce(p->>'cashCode', ''), '\D', '', 'g'), '');
  v_link text := nullif(btrim(coalesce(p->>'payUrl', '')), '');
begin
  if not private.is_platform_admin() then raise exception 'Not authorized'; end if;
  if v_clabe is not null and length(v_clabe) <> 18 then raise exception 'La CLABE lleva 18 dígitos'; end if;
  if v_codigo is not null and length(v_codigo) not between 10 and 20 then raise exception 'El código para tiendas lleva de 10 a 20 dígitos'; end if;
  if v_link is not null and v_link !~ '^https://[^\s<>"]+$' then raise exception 'El link de pago empieza con https://'; end if;
  v := jsonb_build_object(
    'dueDay', least(greatest(coalesce(nullif(p->>'dueDay','')::int, 5), 1), 28),
    'lateFeeMxn', greatest(coalesce(nullif(p->>'lateFeeMxn','')::numeric, 100), 0),
    'readOnlyDay', least(greatest(coalesce(nullif(p->>'readOnlyDay','')::int, 15), 2), 28),
    'bank', nullif(btrim(p->>'bank'), ''), 'clabe', v_clabe, 'holder', nullif(btrim(p->>'holder'), ''),
    'cashCode', v_codigo, 'payUrl', v_link);
  if (v->>'readOnlyDay')::int <= (v->>'dueDay')::int then raise exception 'El día de solo lectura va después del vencimiento'; end if;
  insert into public.platform_settings(key, value, updated_at, updated_by) values ('billing', v, now(), (select auth.uid()))
  on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = excluded.updated_by;
  return v;
end $function$;

create or replace function private.my_club_invoice(p_organization_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $function$
declare v_i public.club_invoices%rowtype; v_cfg jsonb := (select value from public.platform_settings where key = 'billing');
begin
  if not private.has_module_access(p_organization_id, 'admin', false) then raise exception 'Not authorized'; end if;
  select * into v_i from public.club_invoices where organization_id = p_organization_id and status <> 'void'
   order by (status = 'pending') desc, period desc limit 1;
  if v_i.id is null then return null; end if;
  return jsonb_build_object('id', v_i.id, 'period', v_i.period, 'status', v_i.status, 'baseMxn', v_i.base_mxn,
    'extrasMxn', v_i.extras_mxn, 'extraModules', v_i.extra_modules, 'lateFeeMxn', v_i.late_fee_mxn, 'total', private.club_invoice_total(v_i),
    'dueDate', v_i.due_date, 'readOnlyDate', v_i.read_only_date, 'paidAt', v_i.paid_at,
    'readOnly', private.club_write_hold(p_organization_id) = 'pago',
    'payTo', jsonb_build_object('bank', v_cfg->>'bank', 'clabe', v_cfg->>'clabe', 'holder', v_cfg->>'holder',
      'cashCode', v_cfg->>'cashCode', 'payUrl', v_cfg->>'payUrl'));
end $function$;

-- 3) Equipo del panel.
create or replace function private.platform_team()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.is_platform_admin() then raise exception 'Not authorized'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('userId', a.user_id, 'email', u.email, 'note', a.note, 'since', a.created_at,
      'me', a.user_id = (select auth.uid())) order by a.created_at)
    from public.platform_admins a left join auth.users u on u.id = a.user_id), '[]'::jsonb);
end $$;

create or replace function private.platform_add_admin(p_email text, p_note text default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v_user uuid;
begin
  if not private.is_platform_admin() then raise exception 'Not authorized'; end if;
  select id into v_user from auth.users where lower(email) = lower(btrim(p_email)) limit 1;
  if v_user is null then raise exception 'Esa persona todavía no tiene cuenta: que entre una vez a la app con ese correo y vuelve a intentarlo'; end if;
  insert into public.platform_admins(user_id, note) values (v_user, nullif(left(btrim(coalesce(p_note, '')), 80), ''))
  on conflict (user_id) do update set note = coalesce(excluded.note, public.platform_admins.note);
  return private.platform_team();
end $$;

create or replace function private.platform_remove_admin(p_user_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.is_platform_admin() then raise exception 'Not authorized'; end if;
  if p_user_id = (select auth.uid()) then raise exception 'No puedes quitarte a ti mismo'; end if;
  if (select count(*) from public.platform_admins) <= 1 then raise exception 'El panel no puede quedarse sin administradores'; end if;
  delete from public.platform_admins where user_id = p_user_id;
  return private.platform_team();
end $$;

create or replace function public.v2_platform_team() returns jsonb language sql stable security definer set search_path = '' as $$ select private.platform_team() $$;
create or replace function public.v2_platform_add_admin(email text, note text default null) returns jsonb language sql security definer set search_path = '' as $$ select private.platform_add_admin(email, note) $$;
create or replace function public.v2_platform_remove_admin(user_id uuid) returns jsonb language sql security definer set search_path = '' as $$ select private.platform_remove_admin(user_id) $$;

revoke all on function private.club_extra_modules(uuid) from public, anon, authenticated;
revoke all on function private.platform_team() from public, anon, authenticated;
revoke all on function private.platform_add_admin(text, text) from public, anon, authenticated;
revoke all on function private.platform_remove_admin(uuid) from public, anon, authenticated;
revoke all on function public.v2_platform_team() from public, anon;
revoke all on function public.v2_platform_add_admin(text, text) from public, anon;
revoke all on function public.v2_platform_remove_admin(uuid) from public, anon;
grant execute on function public.v2_platform_team() to authenticated;
grant execute on function public.v2_platform_add_admin(text, text) to authenticated;
grant execute on function public.v2_platform_remove_admin(uuid) to authenticated;
