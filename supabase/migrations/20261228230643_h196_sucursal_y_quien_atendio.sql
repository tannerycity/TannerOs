-- h196 · Tarjeta Familia: en qué sucursal y quién lo atendió (28/12/2026).
--
-- Presidencia: "saber en qué sucursal fueron... que lo haga la gente del negocio y
-- que ponga a la persona que lo va a atender. Al renovar les puedo decir cuántas
-- personas fueron". Marketing guarda las sucursales de cada marca; el escáner las
-- pregunta. El uso guarda el nombre de la sucursal: si luego cambia o se quita, el
-- historial no cambia. Una marca sin sucursales sigue igual que antes.

create table app.sponsor_branches (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  sponsor_id uuid not null references app.sponsors(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 60),
  address text check (char_length(address) <= 160),
  position int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index sponsor_branches_nombre on app.sponsor_branches (sponsor_id, lower(name)) where active;
alter table app.sponsor_branches enable row level security;
revoke all on app.sponsor_branches from public, anon, authenticated;

alter table app.card_uses add column branch_id uuid references app.sponsor_branches(id) on delete set null,
  add column branch_name text, add column attended_by text check (char_length(attended_by) between 2 and 60);
create index card_uses_branch on app.card_uses (branch_id) where branch_id is not null;

-- p_gente: los nombres del equipo sólo se le dan al propio negocio, nunca a la familia.
create or replace function private.sucursales_de(p_sponsor uuid, p_gente boolean) returns jsonb language sql stable security definer set search_path to '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('nombre', s.name, 'direccion', s.address) || case when p_gente then jsonb_build_object('id', s.id, 'gente',
      coalesce((select jsonb_agg(g.n order by g.t desc) from (select min(u.attended_by) n, max(u.used_at) t from app.card_uses u
        where u.branch_id = s.id and u.attended_by is not null and u.voided_at is null and u.used_at > now() - interval '90 days' group by lower(u.attended_by) order by 2 desc limit 8) g), '[]'::jsonb)) else '{}'::jsonb end order by s.position, s.name), '[]'::jsonb)
    from app.sponsor_branches s where s.sponsor_id = p_sponsor and s.active
$$;
revoke all on function private.sucursales_de(uuid, boolean) from public, anon, authenticated;

-- Guarda la lista completa. La que ya no viene se apaga; no se borra.
create or replace function public.v2_tarjeta_sucursales(organization_id uuid, sponsor_id uuid, branches jsonb) returns void language plpgsql security definer set search_path to '' as $$
declare v_org uuid := v2_tarjeta_sucursales.organization_id; v_s uuid := v2_tarjeta_sucursales.sponsor_id; v_marca text; x record; v_ids uuid[] := '{}'; v_id uuid; v_n int;
begin
  if not private.ve_crecer(v_org) then raise exception 'Not authorized'; end if;
  select s.name into v_marca from app.sponsors s where s.id = v_s and s.organization_id = v_org and s.removed_at is null for update;
  if v_marca is null then raise exception 'Brand not found'; end if;
  if jsonb_typeof(v2_tarjeta_sucursales.branches) is distinct from 'array' or jsonb_array_length(v2_tarjeta_sucursales.branches) > 100 then raise exception 'Lista no válida'; end if;
  select coalesce(array_agg(b.id), '{}') into v_ids from app.sponsor_branches b where b.sponsor_id = v_s and b.id::text in (select e->>'id' from jsonb_array_elements(v2_tarjeta_sucursales.branches) e);
  update app.sponsor_branches b set active = false where b.sponsor_id = v_s and b.active;
  for x in select e, ord from jsonb_array_elements(v2_tarjeta_sucursales.branches) with ordinality t(e, ord) loop
    v_id := (select b.id from app.sponsor_branches b where b.sponsor_id = v_s and b.id = any(v_ids) and b.id::text = x.e->>'id');
    -- La que se quitó y se vuelve a escribir es la misma, con su historial.
    v_id := coalesce(v_id, (select b.id from app.sponsor_branches b where b.sponsor_id = v_s and not b.active and b.id <> all(v_ids) and lower(b.name) = lower(btrim(x.e->>'name')) order by b.created_at desc limit 1));
    if v_id is null then insert into app.sponsor_branches(organization_id, sponsor_id, name, address, position) values (v_org, v_s, btrim(x.e->>'name'), nullif(btrim(x.e->>'address'), ''), x.ord);
    else update app.sponsor_branches b set name = btrim(x.e->>'name'), address = nullif(btrim(x.e->>'address'), ''), position = x.ord, active = true where b.id = v_id; end if;
  end loop;
  select count(*) into v_n from app.sponsor_branches b where b.sponsor_id = v_s and b.active;
  perform private.anota_tarjeta(v_org, 'card_partner.branches_changed', 'card_partner', v_s, jsonb_build_object('brand', v_marca, 'count', v_n));
end $$;
revoke all on function public.v2_tarjeta_sucursales(uuid, uuid, jsonb) from public, anon;
grant execute on function public.v2_tarjeta_sucursales(uuid, uuid, jsonb) to authenticated;

-- Para el reporte de la marca: totales por sucursal.
create or replace function public.v2_tarjeta_usos_sucursal(organization_id uuid, sponsor_id uuid) returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
  if not private.has_module_access(v2_tarjeta_usos_sucursal.organization_id, 'sponsors', false) then raise exception 'Not authorized'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('sucursal', x.s, 'usos', x.n, 'familias', x.f, 'nuevos', x.nu) order by x.n desc, x.s) from (
    select coalesce(b.name, u.branch_name) s, count(*) n, count(distinct u.card_id) f, count(*) filter (where u.is_new) nu from app.card_uses u left join app.sponsor_branches b on b.id = u.branch_id
     where u.organization_id = v2_tarjeta_usos_sucursal.organization_id and u.sponsor_id = v2_tarjeta_usos_sucursal.sponsor_id and u.voided_at is null and u.branch_name is not null group by 1) x), '[]'::jsonb);
end $$;
revoke all on function public.v2_tarjeta_usos_sucursal(uuid, uuid) from public, anon;
grant execute on function public.v2_tarjeta_usos_sucursal(uuid, uuid) to authenticated;

-- Cambios chicos a funciones que ya existen, sobre su texto vigente. Si no coincide, no se aplica nada.
do $m$
declare v text; c record; f record;
begin
  for f in select * from (values ('public.v2_tarjetas(uuid)', false), ('public.v2_public_tarjeta(text)', false), ('public.v2_public_negocio(text)', false), ('public.v2_public_tarjeta_negocio(text,text,uuid,integer)', true)) t(nombre, firma_nueva) loop
    v := pg_get_functiondef(f.nombre::regprocedure);
    for c in select * from (values
      ('public.v2_tarjetas(uuid)', '''token'', k.token)', '''token'', k.token, ''branches'', coalesce((select jsonb_agg(jsonb_build_object(''id'', sb.id, ''name'', sb.name, ''address'', sb.address) order by sb.position, sb.name) from app.sponsor_branches sb where sb.sponsor_id = s.id and sb.active), ''[]''::jsonb))'),
      ('public.v2_tarjetas(uuid)', '''isNew'', u.is_new,', '''isNew'', u.is_new, ''branchId'', u.branch_id, ''branch'', u.branch_name, ''attendedBy'', u.attended_by,'),
      ('public.v2_public_tarjeta(text)', '''lugar'', b.place,', '''lugar'', b.place, ''sucursales'', private.sucursales_de(b.sponsor_id, false),'),
      ('public.v2_public_negocio(text)', '''negocio'', v_s.name,', '''negocio'', v_s.name, ''sucursales'', private.sucursales_de(v_s.id, true),'
        || E'\n    ''por_sucursal'', coalesce((select jsonb_agg(jsonb_build_object(''nombre'', q.s, ''usos'', q.n, ''nuevos'', q.nu) order by q.n desc, q.s) from (select u.branch_name s, count(*) n, count(*) filter (where u.is_new) nu from app.card_uses u where u.sponsor_id = v_s.id and u.voided_at is null and u.used_at >= v_mes and u.branch_name is not null group by 1) q), ''[]''::jsonb),'),
      ('public.v2_public_negocio(text)', '''titulo'', x.benefit_title,', '''titulo'', x.benefit_title, ''sucursal'', x.branch_name, ''atendio'', x.attended_by,'),
      ('public.v2_public_tarjeta_negocio(text,text,uuid,integer)', 'cuantos integer DEFAULT 1)', 'cuantos integer DEFAULT 1, branch_id uuid DEFAULT NULL::uuid, attended_by text DEFAULT NULL::text)'),
      ('public.v2_public_tarjeta_negocio(text,text,uuid,integer)', 'v_n int;', 'v_n int; v_suc app.sponsor_branches; v_quien text := left(regexp_replace(btrim(coalesce(v2_public_tarjeta_negocio.attended_by, '''')), ''\s+'', '' '', ''g''), 60);'),
      ('public.v2_public_tarjeta_negocio(text,text,uuid,integer)', 'insert into app.card_uses(organization_id, card_id, benefit_id, sponsor_id, benefit_title) select c.organization_id, c.id, b.id, v_s, b.title from',
        'select * into v_suc from app.sponsor_branches x where x.id = v2_public_tarjeta_negocio.branch_id and x.sponsor_id = v_s and x.active;'
        || E'\n        insert into app.card_uses(organization_id, card_id, benefit_id, sponsor_id, benefit_title, branch_id, branch_name, attended_by) select c.organization_id, c.id, b.id, v_s, b.title, v_suc.id, v_suc.name, case when char_length(v_quien) >= 2 then v_quien end from'),
      ('public.v2_public_tarjeta_negocio(text,text,uuid,integer)', '''registrado'', b.title, ''cuantos'', v_n)', '''registrado'', b.title, ''cuantos'', v_n, ''sucursal'', v_suc.name, ''atendio'', case when char_length(v_quien) >= 2 then v_quien end)'),
      ('public.v2_public_tarjeta_negocio(text,text,uuid,integer)', '''clave'', ''ok'', ''negocio'',', '''clave'', ''ok'', ''sucursales'', private.sucursales_de(v_s, true), ''negocio'',')
    ) t(nombre, antes, despues) where t.nombre = f.nombre loop
      if (length(v) - length(replace(v, c.antes, ''))) / length(c.antes) <> 1 then raise exception 'No coincide % · %', c.nombre, c.antes; end if;
      v := replace(v, c.antes, c.despues);
    end loop;
    if f.firma_nueva then execute 'drop function ' || f.nombre; end if;
    execute v;
  end loop;
end $m$;
revoke all on function public.v2_public_tarjeta_negocio(text, text, uuid, integer, uuid, text) from public;
grant execute on function public.v2_public_tarjeta_negocio(text, text, uuid, integer, uuid, text) to anon, authenticated;
