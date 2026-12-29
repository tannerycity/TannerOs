#!/usr/bin/env bash
# Prueba La Voz Tanner en un Postgres LOCAL y desechable. Nunca toca Supabase.
#   ./supabase/tests/voz/correr-local.sh   (necesita un postgres local y poder ser "postgres")
set -euo pipefail
cd "$(dirname "$0")/../../.."
node scripts/voz/genera-sql.mjs --revisa
pg() { su postgres -c "psql -X -q -v ON_ERROR_STOP=1 $1"; }
pg "-c 'drop database if exists voz_local' -c 'create database voz_local'"
pg voz_local < supabase/tests/voz/00_base_local.sql
pg voz_local < supabase/pendientes/voz_tanner_v1.sql
pg "-c \"alter role postgres password 'voz-local'\""
VOZ_DB="postgresql://postgres:voz-local@localhost/voz_local" node supabase/tests/voz/pruebas.mjs
