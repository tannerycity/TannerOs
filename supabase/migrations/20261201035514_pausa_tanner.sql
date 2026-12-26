-- Pausa Tanner (01/12/2026). Mich: "si alguien deja de ir, a los 2 meses se
-- da de baja... si vuelven, pagan inscripción otra vez... también si se
-- quieren suspender, que se pueda suspender". Auditoría antes de tocar nada:
--
--   1) Baja por 2 meses sin asistir: YA EXISTE, semi-automática
--      (private.query_stale_active_players detecta, Administración decide
--      y ejecuta — nunca se da de baja sola). Sin cambios aquí.
--   2) Reingreso paga inscripción: la política (TC-001/TC-005) y el candado
--      de adeudo en reactivación ya existen, pero no había forma de marcar
--      una ausencia como "pausa avisada" en vez de baja normal.
--   3) Suspensión voluntaria (pausa): NO EXISTÍA. Solo había "activo" y
--      "baja" — nada a medio camino.
--
-- Protocolo acordado con Mich: Pausa Tanner dura hasta 2 meses, $0 durante
-- la pausa, la autoriza Dirección Deportiva o Presidencia (no cualquier
-- Administración, para que no se preste a abuso como forma de brincarse la
-- inscripción). Si regresa dentro de los 2 meses, no paga inscripción. Si no
-- regresa a tiempo, se trata como una baja normal (inscripción + adeudo al
-- reingresar, igual que siempre).
--
-- Se construye reusando app.withdraw_player/app.reactivate_player tal cual
-- están (billing ya se cierra solo, ya prorratea, ya cierra matrícula) — lo
-- único nuevo es una fecha límite y quién puede ponerla.

alter table app.players add column if not exists pause_until date;
comment on column app.players.pause_until is
  'Pausa Tanner: fecha límite para regresar sin pagar inscripción de nuevo. NULL = sin pausa activa o ya consumida.';

-- Autoriza: Dirección Deportiva o Presidencia (private.formation_directors
-- ya resuelve esto — cae a solo Presidencia si nadie tiene el módulo).
create or replace function private.command_pause_player(p_organization_id uuid, p_player_id uuid, p_date date, p_reason text)
returns void
language plpgsql
security definer
set search_path to 'pg_catalog', 'public', 'app', 'private'
as $$
declare v_until date; v_actor uuid := (select auth.uid());
begin
  if not private.has_module_access(p_organization_id, 'players', true) then raise exception 'Not authorized'; end if;
  if not exists(select 1 from app.players where id = p_player_id and organization_id = p_organization_id) then raise exception 'Player not found'; end if;
  if v_actor not in (select private.formation_directors(p_organization_id)) then
    raise exception 'Solo Dirección Deportiva o Presidencia puede autorizar una Pausa Tanner';
  end if;

  perform app.withdraw_player(p_player_id, p_date, p_reason, v_actor::text);
  v_until := (p_date + interval '2 months')::date;
  update app.players set pause_until = v_until where id = p_player_id;

  insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload, actor, actor_user_id)
  values (p_organization_id, 'PlayerPaused', 'player', p_player_id,
    jsonb_build_object('pausedAt', p_date, 'pauseUntil', v_until, 'reason', p_reason), v_actor::text, v_actor);
end;
$$;

create or replace function public.v2_pause_player(organization_id uuid, player_id uuid, withdrawn_at date, reason text)
returns void language sql security invoker set search_path = pg_catalog, private
as $$ select private.command_pause_player(organization_id, player_id, withdrawn_at, reason) $$;

revoke all on function private.command_pause_player(uuid, uuid, date, text) from public, anon, authenticated;
revoke all on function public.v2_pause_player(uuid, uuid, date, text) from public, anon;
grant execute on function public.v2_pause_player(uuid, uuid, date, text) to authenticated;

-- La info de reactivación ahora también dice si viene de una Pausa Tanner
-- vigente (no se cobra inscripción) o si ya venció (se trata como baja).
create or replace function private.query_player_reactivation_info(p_organization_id uuid, p_player_id uuid)
returns jsonb
language plpgsql stable security definer
set search_path to 'pg_catalog', 'app', 'public', 'private'
as $$
declare v_balance numeric; v_pause date; v_out jsonb;
begin
  if not private.has_module_access(p_organization_id, 'jugadores_estado', true) then raise exception 'Not authorized'; end if;
  if not exists(select 1 from app.players where id = p_player_id and organization_id = p_organization_id) then raise exception 'Player not found'; end if;
  select coalesce(sum(cb.balance_due), 0) into v_balance from app.charge_balances cb where cb.player_id = p_player_id;
  select pause_until into v_pause from app.players where id = p_player_id;
  select jsonb_build_object(
    'balanceDue', v_balance,
    'isPresidency', private.is_presidency(p_organization_id),
    'pauseUntil', v_pause,
    'isPauseActive', (v_pause is not null and v_pause >= current_date)
  ) into v_out;
  return v_out;
end $$;

-- Reactivar consume la pausa (si había), vencida o no — un ciclo futuro de
-- baja/alta no debe heredar una pausa vieja. El resto del cuerpo se
-- reproduce igual que estaba (candado de adeudo, override de Presidencia).
create or replace function private.command_reactivate_player(p_organization_id uuid, p_player_id uuid, p_date date, p_override_reason text default null)
returns void
language plpgsql
security definer
set search_path to 'pg_catalog', 'public', 'app', 'private'
as $$
declare v_balance numeric; v_actor uuid := (select auth.uid());
begin
  if not private.has_module_access(p_organization_id, 'jugadores_estado', true) then raise exception 'Not authorized'; end if;
  if not exists(select 1 from app.players where id = p_player_id and organization_id = p_organization_id) then raise exception 'Player not found'; end if;

  select coalesce(sum(cb.balance_due), 0) into v_balance from app.charge_balances cb where cb.player_id = p_player_id;

  if v_balance > 0 then
    if not private.is_presidency(p_organization_id) then
      raise exception 'Debe $% de adeudo. Liquídalo primero o pide que Presidencia autorice la reactivación.', to_char(v_balance, 'FM999,999,990.00');
    end if;
    if coalesce(length(btrim(p_override_reason)), 0) < 10 then
      raise exception 'Debe $% de adeudo: explica brevemente por qué Presidencia autoriza reactivar sin liquidarlo.', to_char(v_balance, 'FM999,999,990.00');
    end if;
  end if;

  perform app.reactivate_player(p_player_id, p_date, v_actor::text);

  update app.players set pause_until = null where id = p_player_id and pause_until is not null;

  if v_balance > 0 then
    insert into app.domain_events(organization_id, event_type, aggregate_type, aggregate_id, payload, actor, actor_user_id)
    values (p_organization_id, 'PlayerReactivatedWithDebt', 'player', p_player_id,
      jsonb_build_object('balanceDue', v_balance, 'reason', btrim(p_override_reason)), v_actor::text, v_actor);
  end if;
end;
$$;

-- Documentarlo bien explícito, como pidió Mich: nueva política pública en
-- Centro Tanner, junto a Inscripción y Baja voluntaria.
do $$
declare v_org uuid;
begin
  select id into v_org from public.organizations where slug='tannery-city-fc' limit 1;
  if v_org is null then select id into v_org from public.organizations limit 1; end if;
  if v_org is null then return; end if;

  insert into app.policies(organization_id, policy_code, slug, title, category, scope, short_answer, official_content, keywords, status, published_at)
  values (v_org, 'TC-149', 'pausa-tanner', 'Pausa Tanner', 'inscripcion', 'tannery_city',
    'Puedes pausar hasta 2 meses sin pagar mensualidad ni perder tu lugar. Si regresas dentro de ese plazo, no pagas inscripción de nuevo.',
    'La Pausa Tanner es para una ausencia planeada y avisada con anticipación (viaje, lesión, motivo personal) — distinta de una baja definitiva (TC-002) y de la baja automática por 2 meses sin avisar (TC-001).

¿Quién la autoriza? Dirección Deportiva o Presidencia. No es un trámite que cualquier Administración resuelva por su cuenta, precisamente porque evita pagar la inscripción al volver.

¿Cuánto dura? Hasta 2 meses. Durante ese tiempo no se cobra mensualidad.

¿Qué pasa si regreso a tiempo? No se paga inscripción de nuevo — esa es la diferencia frente a darse de baja.

¿Qué pasa si no regreso en 2 meses? Se trata como una baja normal: para reingresar aplica la regla de siempre (liquidar adeudo pendiente + nueva inscripción, salvo acuerdo especial autorizado por Presidencia).',
    array['pausa', 'pausa tanner', 'suspension', 'suspender', 'ausencia', 'viaje', 'lesion', 'guardar lugar'],
    'published', now())
  on conflict (organization_id, policy_code) do nothing;

  insert into app.centro_tanner_changes(organization_id, version_label, title, description, effective_date, status, related_policy_id, published_at)
  select v_org, 'TC-149 · 1 dic 2026', 'Nueva política: Pausa Tanner',
    'Se documenta la Pausa Tanner: ausencia planeada de hasta 2 meses, autorizada por Dirección Deportiva o Presidencia, sin pagar mensualidad ni inscripción nueva si regresas a tiempo.',
    current_date, 'published', p.id, now()
  from app.policies p where p.organization_id = v_org and p.policy_code = 'TC-149';
end $$;;
