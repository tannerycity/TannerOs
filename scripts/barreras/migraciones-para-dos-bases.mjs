// Cada migración nueva sirve para las dos bases, o dice que no (30/12/2026)
//
// Una barrera por archivo, a propósito: ver scripts/barreras/README.md.
//
// Mich: "que las dos cosas se publiquen al mismo tiempo de lo que vayamos
// trabajando". Desde h203 cada migración que llega a main también se aplica a
// la base de Mi Club FC (scripts/plataforma/aplica-migraciones.mjs). Una que
// nombre a Tannery (su club, su proyecto, sus funciones) no tiene sentido allá:
// tiene que decirlo con "-- solo-tannery" en sus primeras líneas. Sin eso, o
// fallaría en Mi Club FC o, peor, metería algo de Tannery en otros clubes.
//
// Las funciones del servidor tampoco pueden traer fijo el sitio de Tannery:
// lo leen de SITIO_URL (Tannery por defecto).
import fs from 'node:fs';
import path from 'node:path';

const DESDE = '20261230004901'; // h203: lo anterior ya está en la base inicial de Mi Club FC
const DIR = 'supabase/migrations';
const DE_TANNERY = [/3776f3a6-8c3d-4f46-bd03-5f1e59deb6f8/i, /'tannery-city-fc'/i, /pacnegivzgxpanphrnwp/i];
const SOLO = /^\s*--\s*solo-tannery\b/im;

export default function comprobar() {
  const errors = [];
  for (const f of fs.readdirSync(DIR).filter(f => /^\d{14}_.*\.sql$/.test(f) && f.slice(0, 14) > DESDE)) {
    const texto = fs.readFileSync(path.join(DIR, f), 'utf8');
    const cabeza = texto.split('\n').slice(0, 15).join('\n');
    if (SOLO.test(cabeza)) continue;
    const pista = DE_TANNERY.find(r => r.test(texto));
    if (pista) errors.push(`Migración ${f} nombra a Tannery (${pista.source}) y también se aplica a Mi Club FC. `
      + 'Si sólo es para Tannery, ponle "-- solo-tannery" en sus primeras líneas; si es para todos, no nombres a Tannery.');
  }
  const fun = 'supabase/functions';
  for (const d of fs.readdirSync(fun)) {
    const p = path.join(fun, d);
    if (!fs.statSync(p).isDirectory()) continue;
    for (const f of fs.readdirSync(p).filter(f => /\.(ts|js)$/.test(f))) {
      fs.readFileSync(path.join(p, f), 'utf8').split('\n').forEach((l, i) => {
        if (!/["'`]https:\/\/app\.tannerycity\.com/.test(l) || /Deno\.env\.get\("SITIO_URL"\)/.test(l)) return;
        errors.push(`Sitio fijo: ${fun}/${d}/${f}:${i + 1} trae app.tannerycity.com. Usa SITIO (Deno.env.get("SITIO_URL")).`);
      });
    }
  }
  return errors;
}
