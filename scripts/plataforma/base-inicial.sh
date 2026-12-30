#!/usr/bin/env bash
# Mi Club FC · base inicial (una sola vez, el día del lanzamiento).
#
# Copia la ESTRUCTURA de la base de Tannery (tablas, funciones, permisos,
# reglas de acceso, tareas programadas) a la base nueva de Mi Club FC. No copia
# ningún dato de Tannery: ni jugadores, ni familias, ni usuarios, ni pagos.
# Sólo los catálogos del producto (planes, módulos, reglas de negocio) y las
# colonias de León para las encuestas.
#
# Lo corre el flujo "Mi Club FC" de GitHub (workflow_dispatch → preparar).
# Variables:
#   TANNERY_DB_URL     conexión de SOLO LECTURA a la base de Tannery (session pooler)
#   PLATAFORMA_DB_URL  conexión a la base nueva de Mi Club FC (session pooler)
#   SECO=1             sólo arma los archivos y los revisa, no toca la base nueva
set -euo pipefail
: "${TANNERY_DB_URL:?falta TANNERY_DB_URL}"
: "${PLATAFORMA_DB_URL:?falta PLATAFORMA_DB_URL}"
DIR="${SALIDA:-$(mktemp -d)}"; mkdir -p "$DIR"
P="psql -X -v ON_ERROR_STOP=1 -q"

# 0. Candado: la base nueva tiene que estar vacía. Nunca se pisa una base con clubes.
# Excepción: una corrida anterior que dejó estructura, auth y catálogos (cada uno
# en su transacción) pero ningún club. Ahí se sigue con lo que falta: buckets,
# tareas e historial, que se pueden repetir sin duplicar nada.
PASOS="1-estructura 2-auth-storage 3-catalogos 4-buckets 5-tareas 6-historial"
if [ "${SECO:-0}" != 1 ] && [ "$($P "$PLATAFORMA_DB_URL" -tAc "select to_regclass('public.organizations') is not null")" = t ]; then
  if [ "$($P "$PLATAFORMA_DB_URL" -tAc "select (select count(*) from public.organizations) = 0 and (select count(*) from public.plans) > 0")" = t ]; then
    PASOS="4-buckets 5-tareas 6-historial"
    echo "Estructura y catálogos ya copiados en una corrida anterior; sigo con: $PASOS"
  else
    echo "La base de Mi Club FC ya tiene estructura. No se toca: para lo nuevo usa aplica-migraciones." >&2; exit 1
  fi
fi
if [ "$($P "$TANNERY_DB_URL" -tAc "select current_setting('server_version_num')::int >= 170000")" != t ]; then
  echo "La base de origen no es Postgres 17" >&2; exit 1; fi

# 1. Estructura de los esquemas del producto (sin dueños; con permisos y RLS).
pg_dump "$TANNERY_DB_URL" --schema-only --no-owner --no-comments \
  -n public -n app -n private -n migration > "$DIR/1-estructura.sql"
# public ya existe en un proyecto nuevo de Supabase.
sed -i -E '/^CREATE SCHEMA public;$/d' "$DIR/1-estructura.sql"
# Los permisos por omisión de supabase_admin ya vienen en un proyecto nuevo y
# postgres no puede tocarlos ("permission denied to change default privileges").
sed -i -E '/^ALTER DEFAULT PRIVILEGES FOR ROLE /{/FOR ROLE postgres /!d}' "$DIR/1-estructura.sql"

# 2. Lo que vive en esquemas de Supabase: disparadores en auth y reglas de storage.
$P "$TANNERY_DB_URL" -tA > "$DIR/2-auth-storage.sql" <<'SQL'
select pg_get_triggerdef(t.oid) || ';'
  from pg_trigger t where not t.tgisinternal
   and t.tgrelid in ('auth.users'::regclass, 'auth.mfa_factors'::regclass)
   and t.tgname not like 'on_auth_%';
select format('create policy %I on storage.objects as %s for %s to %s%s%s;', policyname, permissive, cmd,
              array_to_string(roles, ', '),
              coalesce(' using (' || qual || ')', ''), coalesce(' with check (' || with_check || ')', ''))
  from pg_policies where schemaname = 'storage' and tablename = 'objects';
SQL

# 3. Catálogos del producto (no son de ningún club) y los buckets.
pg_dump "$TANNERY_DB_URL" --data-only --no-owner \
  -t public.plans -t public.modules -t public.plan_modules -t public.platform_settings \
  -t app.business_rule_catalog -t app.voz_colonias > "$DIR/3-catalogos.sql"
$P "$TANNERY_DB_URL" -tA > "$DIR/4-buckets.sql" <<'SQL'
select format('insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types) values (%L, %L, %L, %s, %L) on conflict (id) do nothing;',
              id, name, public, coalesce(file_size_limit::text, 'null'), allowed_mime_types)
  from storage.buckets;
SQL

# 4. Tareas programadas (sin el recolector de BI de Tannery).
$P "$TANNERY_DB_URL" -tA > "$DIR/5-tareas.sql" <<'SQL'
select format('select cron.schedule(%L, %L, %L);', jobname, schedule, command)
  from cron.job where jobname <> 'bi-recolector-diario' and command !~ 'supabase\.co' order by jobname;
SQL

# 5. Historial: la base nueva arranca en el mismo punto que el repositorio.
$P "$TANNERY_DB_URL" -tA > "$DIR/6-historial.sql" <<'SQL'
select format('insert into supabase_migrations.schema_migrations(version, name) values (%L, %L) on conflict do nothing;', version, name)
  from supabase_migrations.schema_migrations order by version;
SQL

# Revisión: ningún dato de personas en lo que se va a copiar.
if grep -Eqi 'COPY (app\.players|app\.guardians|public\.profiles|public\.organizations|auth\.)' "$DIR"/*.sql; then
  echo "ALTO: hay datos de personas en la copia" >&2; exit 1; fi
wc -l "$DIR"/*.sql
[ "${SECO:-0}" = 1 ] && { echo "Seco: archivos en $DIR, base nueva sin tocar"; exit 0; }

$P "$PLATAFORMA_DB_URL" <<'SQL'
create extension if not exists pg_cron;
create extension if not exists pg_net;
create extension if not exists http with schema extensions;
-- En Tannery pg_trgm y unaccent viven en public (la estructura dice
-- public.gin_trgm_ops, public.unaccent): mismo lugar aquí. Si una corrida
-- anterior las dejó en extensions, se mueven (es instantáneo, no hay datos).
create extension if not exists pg_trgm with schema public;
create extension if not exists unaccent with schema public;
alter extension pg_trgm set schema public;
alter extension unaccent set schema public;
create extension if not exists pgcrypto with schema extensions;
create extension if not exists "uuid-ossp" with schema extensions;
create schema if not exists supabase_migrations;
create table if not exists supabase_migrations.schema_migrations(version text primary key, statements text[], name text);
SQL
for f in $PASOS; do
  echo "→ $f"; $P --single-transaction "$PLATAFORMA_DB_URL" -f "$DIR/$f.sql"
done
echo "Base de Mi Club FC lista. Siguiente: supabase/plataforma/primer-admin.sql"
