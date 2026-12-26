-- h117 (09/12/2026): el gafete de estacionamiento como pase con QR.
--
-- Mich: "que ahí puedan mostrar su permiso para entrar y no pagar... que se
-- pueda descargar... sus placas, el coche... incluso un QR, que si lo checan
-- desde el celular puede meterse un link público y ver que sí puede entrar, o
-- no está disponible si no pagó".
--
-- Igual que la Credencial Tanner (h110): un código aleatorio por gafete que
-- va después de # en /gafete/#<código>. Quien lo escanea (el de la entrada)
-- ve placas, vehículo, temporada, folio y si está vigente. NUNCA el nombre
-- del niño ni cuánto se debe: "No disponible" sin decir por qué.

alter table app.parking_passes add column if not exists verify_token text;
update app.parking_passes
   set verify_token = rtrim(translate(encode(extensions.gen_random_bytes(16), 'base64'), '+/', '-_'), '=')
 where verify_token is null;
alter table app.parking_passes
  alter column verify_token set default rtrim(translate(encode(extensions.gen_random_bytes(16), 'base64'), '+/', '-_'), '='),
  alter column verify_token set not null;
create unique index if not exists parking_passes_verify_token on app.parking_passes(verify_token);

-- Lo que enseña la verificación pública.
create or replace function private.query_gafete_publico(p_token text)
returns jsonb
language plpgsql
stable security definer
set search_path to 'pg_catalog', 'app', 'public', 'private'
as $function$
declare pp app.parking_passes; o public.organizations; v_debe numeric; v_estado text;
begin
  if coalesce(p_token, '') !~ '^[A-Za-z0-9_-]{16,64}$' then return jsonb_build_object('estado', 'no_valido'); end if;
  select * into pp from app.parking_passes where verify_token = p_token;
  if not found then return jsonb_build_object('estado', 'no_valido'); end if;
  select * into o from public.organizations where id = pp.organization_id;
  v_debe := coalesce((select cb.balance_due from app.charge_balances cb where cb.id = pp.charge_id), 0);
  v_estado := case
    when pp.status in ('revoked', 'lost', 'rejected', 'expired')
      or (pp.expires_on is not null and pp.expires_on < (now() at time zone 'America/Mexico_City')::date) then 'vencido'
    -- Autorizado o entregado y pagado (o de cortesía): el pase del celular ya
    -- sirve para entrar, aunque todavía no recoja el físico.
    when pp.status in ('approved', 'issued') and (pp.is_courtesy or v_debe <= 0.004) then 'vigente'
    else 'no_disponible'
  end;
  if v_estado = 'vencido' then
    return jsonb_build_object('estado', v_estado, 'club', o.name, 'marca', private.normalized_branding(o.id));
  end if;
  return jsonb_build_object(
    'estado', v_estado, 'club', o.name, 'marca', private.normalized_branding(o.id),
    'placas', pp.vehicle_plate, 'vehiculo', pp.vehicle_desc, 'folio', pp.folio,
    'temporada', pp.season, 'vence', pp.expires_on, 'cortesia', pp.is_courtesy);
end
$function$;

create or replace function public.v2_gafete_publico(token text)
returns jsonb
language sql
stable security definer
set search_path to 'pg_catalog', 'private'
as $function$ select private.query_gafete_publico(token) $function$;

revoke all on function private.query_gafete_publico(text) from public, anon, authenticated;
revoke all on function public.v2_gafete_publico(text) from public;
grant execute on function public.v2_gafete_publico(text) to anon, authenticated;

-- El portal le da a la familia el código de cada gafete para pintar el QR.
create or replace function private.portal_parking()
returns jsonb
language plpgsql
stable security definer
set search_path to 'pg_catalog', 'app', 'private'
as $function$
declare g app.guardians;
begin
  select * into g from private.portal_guardian();
  if g.id is null then raise exception 'Portal access required'; end if;
  return jsonb_build_object(
    'price', app.parking_pass_price(),
    'season', app.parking_season(),
    'passes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', pp.id, 'folio', pp.folio, 'status', pp.status, 'season', pp.season,
        'plate', pp.vehicle_plate, 'vehicle', pp.vehicle_desc,
        'price', pp.price, 'expires_on', pp.expires_on, 'is_courtesy', pp.is_courtesy,
        'requested_at', pp.requested_at, 'issued_at', pp.issued_at,
        'close_reason', pp.close_reason,
        'player', concat_ws(' ', pl.first_name, pl.last_name),
        'balance', coalesce((select cb.balance_due from app.charge_balances cb where cb.id = pp.charge_id), 0),
        'verify_token', case when pp.status in ('approved', 'issued') then pp.verify_token end)
        order by pp.season desc, pp.requested_at desc)
      from app.parking_passes pp
      join app.players pl on pl.id = pp.player_id
      where pp.holder_kind = 'familia'
        and (pp.guardian_id = g.id
             or pp.player_id in (select player_id from private.portal_player_ids()))), '[]'::jsonb));
end
$function$;;
