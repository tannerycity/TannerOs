-- h190 · Tarjeta Familia: el límite puede ser por niño (28/12/2026).
--
-- Presidencia: "¿qué pasa si una familia tiene 2 o 3 niños y le pongo uno solo por
-- familia? Puede ser uno solo por niño también". Con límite por niño, el tope de la
-- casa es el límite por sus jugadores activos, y el negocio registra a los hermanos
-- en un solo escaneo. Nunca se dice cuál niño: el negocio sólo ve cuántos puede dar.

alter table app.card_benefits add column limit_per text not null default 'familia' check (limit_per in ('familia', 'nino'));

create or replace function private.ninos_de_familia(p_card uuid) returns int language sql stable security definer set search_path to '' as $$
  select count(distinct p.id)::int from app.family_cards c join app.player_guardians pg on pg.guardian_id = c.guardian_id
    join app.players p on p.id = pg.player_id and p.organization_id = c.organization_id and p.status = 'active'
   where c.id in (select private.tarjetas_de_familia(p_card))
$$;
create or replace function private.tope_de(p_card uuid, b app.card_benefits) returns int language sql stable security definer set search_path to '' as $$
  select b.monthly_limit * case when b.limit_per = 'nino' then greatest(1, private.ninos_de_familia(p_card)) else 1 end
$$;
revoke all on function private.ninos_de_familia(uuid), private.tope_de(uuid, app.card_benefits) from public, anon, authenticated;

-- Cambios chicos a funciones que ya existen. Si el texto no coincide, no se aplica nada.
do $m$
declare v text; c record; f record;
begin
  for f in select * from (values
    ('public.v2_tarjetas(uuid)', false), ('public.v2_public_tarjeta(text)', false), ('public.v2_public_negocio(text)', false), ('public.v2_public_negocio_uso(text,uuid,text)', false), ('public.v2_tarjeta_registra(uuid,uuid,uuid)', false),
    ('public.v2_public_tarjeta_negocio(text,text,uuid)', true), ('public.v2_tarjeta_beneficio(uuid,uuid,uuid,text,text,text,date,date,integer,boolean,text,text,integer)', true)
  ) t(nombre, firma_nueva) loop
    v := pg_get_functiondef(f.nombre::regprocedure);
    for c in select * from (values
      ('public.v2_tarjetas(uuid)', '''limitPeriod'', b.limit_period,', '''limitPeriod'', b.limit_period, ''limitPer'', b.limit_per,'),
      ('public.v2_tarjetas(uuid)', '''family'', (select', '''kids'', private.ninos_de_familia(c.id), ''family'', (select'),
      ('public.v2_public_tarjeta(text)', '''limite'', b.monthly_limit,', '''limite'', private.tope_de(c.id, b), ''por'', b.limit_per, ''cada'', b.monthly_limit,'),
      ('public.v2_public_negocio(text)', '''limite'', b.monthly_limit,', '''limite'', b.monthly_limit, ''por'', b.limit_per,'),
      ('public.v2_tarjeta_registra(uuid,uuid,uuid)', 'private.usos_para_limite(c.id, b) >= b.monthly_limit', 'private.usos_para_limite(c.id, b) >= private.tope_de(c.id, b)'),
      -- Los hermanos de un mismo escaneo se corrigen juntos.
      ('public.v2_public_negocio_uso(text,uuid,text)', 'where u.id = v2_public_negocio_uso.use_id and u.sponsor_id', 'where (u.card_id, u.benefit_id, u.used_at) = (select x.card_id, x.benefit_id, x.used_at from app.card_uses x where x.id = v2_public_negocio_uso.use_id) and u.sponsor_id'),
      ('public.v2_public_tarjeta_negocio(text,text,uuid)', 'benefit_id uuid DEFAULT NULL::uuid)', 'benefit_id uuid DEFAULT NULL::uuid, cuantos integer DEFAULT 1)'),
      ('public.v2_public_tarjeta_negocio(text,text,uuid)', 'v_s uuid; b app.card_benefits;', 'v_s uuid; b app.card_benefits; v_n int;'),
      ('public.v2_public_tarjeta_negocio(text,text,uuid)', 'x.sponsor_id = v_s for update;', 'x.sponsor_id = v_s for update;' || E'\n    v_n := case when b.limit_per = ''nino'' then least(10, greatest(1, coalesce(v2_public_tarjeta_negocio.cuantos, 1))) else 1 end;'),
      ('public.v2_public_tarjeta_negocio(text,text,uuid)', 'private.beneficio_quedan(b) <= 0', 'private.beneficio_quedan(b) < v_n'),
      ('public.v2_public_tarjeta_negocio(text,text,uuid)', 'private.usos_para_limite(c.id, b) >= b.monthly_limit', 'private.usos_para_limite(c.id, b) + v_n > private.tope_de(c.id, b)'),
      ('public.v2_public_tarjeta_negocio(text,text,uuid)', 'values (c.organization_id, c.id, b.id, v_s, b.title);', 'select c.organization_id, c.id, b.id, v_s, b.title from generate_series(1, v_n);'),
      ('public.v2_public_tarjeta_negocio(text,text,uuid)', '''registrado'', b.title);', '''registrado'', b.title, ''cuantos'', v_n);'),
      ('public.v2_public_tarjeta_negocio(text,text,uuid)', '''limite'', x.monthly_limit,', '''limite'', private.tope_de(c.id, x), ''por'', x.limit_per,'),
      ('public.v2_tarjeta_beneficio(uuid,uuid,uuid,text,text,text,date,date,integer,boolean,text,text,integer)', 'total_limit integer DEFAULT NULL::integer)', 'total_limit integer DEFAULT NULL::integer, limit_per text DEFAULT NULL::text)'),
      ('public.v2_tarjeta_beneficio(uuid,uuid,uuid,text,text,text,date,date,integer,boolean,text,text,integer)', 'limit_period, total_limit, created_by)', 'limit_period, total_limit, limit_per, created_by)'),
      ('public.v2_tarjeta_beneficio(uuid,uuid,uuid,text,text,text,date,date,integer,boolean,text,text,integer)', 'v2_tarjeta_beneficio.total_limit, (select auth.uid())', 'v2_tarjeta_beneficio.total_limit, coalesce(v2_tarjeta_beneficio.limit_per, ''familia''), (select auth.uid())'),
      ('public.v2_tarjeta_beneficio(uuid,uuid,uuid,text,text,text,date,date,integer,boolean,text,text,integer)', 'total_limit = v2_tarjeta_beneficio.total_limit,', 'total_limit = v2_tarjeta_beneficio.total_limit, limit_per = coalesce(v2_tarjeta_beneficio.limit_per, x.limit_per),')
    ) t(f, antes, despues) where t.f = f.nombre loop
      if (length(v) - length(replace(v, c.antes, ''))) / length(c.antes) <> 1 then raise exception 'h190: no coincide % · %', f.nombre, c.antes; end if;
      v := replace(v, c.antes, c.despues);
    end loop;
    if f.firma_nueva then execute 'drop function ' || f.nombre; end if;
    execute v;
  end loop;
end $m$;

revoke all on function public.v2_public_tarjeta_negocio(text,text,uuid,int), public.v2_tarjeta_beneficio(uuid,uuid,uuid,text,text,text,date,date,int,boolean,text,text,int,text) from public, anon;
grant execute on function public.v2_public_tarjeta_negocio(text,text,uuid,int) to anon, authenticated;
grant execute on function public.v2_tarjeta_beneficio(uuid,uuid,uuid,text,text,text,date,date,int,boolean,text,text,int,text) to authenticated;
