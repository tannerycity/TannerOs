// Mi Club FC · aplica las migraciones nuevas a su base (30/12/2026).
//
// Un solo código, dos instalaciones: cada migración que llega a main se aplica
// a Tannery (como hoy) y también a la base de Mi Club FC. Este script compara
// el historial del repositorio con el de la base y aplica, en orden y cada una
// en su propia transacción, las que falten.
//
// Una migración que sólo tiene sentido en Tannery (sus datos, su club) lleva en
// sus primeras líneas:   -- solo-tannery
// Esa se anota en el historial de Mi Club FC sin correrse.
//
// Una migración de reparación que se puede correr dos veces sin cambiar nada
// (sólo create or replace, if not exists, drop ... if exists) lleva:
//   -- repetible
// Si llega con fecha vieja (hueco), se aplica igual. Cualquier otro hueco
// frena todo, como siempre.
//
// Uso:  PLATAFORMA_DB_URL=postgres://... node scripts/plataforma/aplica-migraciones.mjs [--seco]
//   --seco  sólo dice qué aplicaría.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const DIR = 'supabase/migrations';
export const SOLO_TANNERY = /^\s*--\s*solo-tannery\b/im;
export const REPETIBLE = /^\s*--\s*repetible\b/im;

export function migracionesDelRepo(dir = DIR) {
  return fs.readdirSync(dir).filter(f => /^\d{14}_.*\.sql$/.test(f)).sort().map(f => {
    const [, version, nombre] = f.match(/^(\d{14})_(.*)\.sql$/);
    const texto = fs.readFileSync(path.join(dir, f), 'utf8');
    const cabeza = texto.split('\n').slice(0, 15).join('\n');
    return { archivo: path.join(dir, f), version, nombre, soloTannery: SOLO_TANNERY.test(cabeza), repetible: REPETIBLE.test(cabeza) };
  });
}

// Qué falta en la base, en orden. Las anteriores a la última aplicada que no
// estén son un hueco: se avisa y no se adivina.
// `aplicadas` son "version" o "version|nombre". Una migración del repositorio
// cuenta como aplicada si coincide su versión o su nombre: en Tannery se aplican
// con la herramienta de Supabase, que les pone la hora del momento como versión
// (r1_planificacion_anual_modelo es 20261229120000 en el repo y 20261229215448
// en el historial), y la base de Mi Club FC arranca con ese historial copiado.
export function plan(repo, aplicadas) {
  const filas = aplicadas.map(a => String(a).split('|'));
  const versiones = new Set(filas.map(([v]) => v));
  const nombres = new Set(filas.map(([, nom]) => nom).filter(Boolean));
  const ultima = [...versiones].sort().at(-1) || '';
  const faltan = repo.filter(m => !versiones.has(m.version) && !nombres.has(m.nombre));
  const viejas = faltan.filter(m => m.version < ultima);
  // Las repetibles viejas se aplican primero; las demás viejas son hueco.
  const huecos = viejas.filter(m => !m.repetible);
  return { faltan: [...viejas.filter(m => m.repetible), ...faltan.filter(m => m.version > ultima)], huecos };
}

function psql(url, args, entrada) {
  return execFileSync('psql', ['-X', '-q', '-v', 'ON_ERROR_STOP=1', url, ...args], { input: entrada, encoding: 'utf8', stdio: ['pipe', 'pipe', 'inherit'] });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const url = process.env.PLATAFORMA_DB_URL;
  const seco = process.argv.includes('--seco');
  if (!url) { console.log('Sin PLATAFORMA_DB_URL: Mi Club FC todavía no tiene base. Nada que hacer.'); process.exit(0); }
  const aplicadas = psql(url, ['-tA', '-c', "select version || '|' || coalesce(name, '') from supabase_migrations.schema_migrations"]).split('\n').filter(Boolean);
  if (!aplicadas.length) { console.error('La base de Mi Club FC no tiene historial: corre primero base-inicial.sh'); process.exit(1); }
  const { faltan, huecos } = plan(migracionesDelRepo(), aplicadas);
  if (huecos.length) {
    console.error(`HUECO: ${huecos.length} migraciones más viejas que la última aplicada no están en Mi Club FC:`);
    for (const m of huecos) console.error(`  ${m.version}_${m.nombre}`);
    console.error('Revísalas a mano (¿se agregaron con fecha vieja?). No se aplica nada.');
    process.exit(1);
  }
  if (!faltan.length) { console.log('Mi Club FC al día con el repositorio.'); process.exit(0); }
  for (const m of faltan) {
    const anota = `insert into supabase_migrations.schema_migrations(version, name) values ('${m.version}', '${m.nombre.replace(/'/g, "''")}') on conflict do nothing;`;
    if (seco) { console.log(`${m.soloTannery ? 'saltaría ' : 'aplicaría'} ${m.version}_${m.nombre}`); continue; }
    if (m.soloTannery) { psql(url, ['-c', anota]); console.log(`saltada (solo-tannery) ${m.version}_${m.nombre}`); continue; }
    // La migración y su renglón del historial en la misma transacción.
    psql(url, ['--single-transaction', '-f', '-'], `${fs.readFileSync(m.archivo, 'utf8')}\n;\n${anota}\n`);
    console.log(`aplicada ${m.version}_${m.nombre}`);
  }
}
