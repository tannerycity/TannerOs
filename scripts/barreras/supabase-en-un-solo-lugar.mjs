// El Supabase de la instalación vive en un solo archivo (29/12/2026)
//
// Una barrera por archivo, a propósito: ver scripts/barreras/README.md.
//
// Mich: "Y ya son 2 cosas distintas". Un código, dos instalaciones (Tannery y
// Mi Club FC), cada una con su Supabase. La dirección y la llave publicable
// estaban escritas en 57 archivos: con una sola que se quede fija, la
// instalación de Mi Club FC le hablaría a la base de Tannery. Ahora sólo las
// nombra v2/config-supabase.js, que scripts/construir.mjs reescribe al
// publicar. Las funciones de servidor (api/, gateway/) las leen de
// process.env y sólo pueden traer el valor de Tannery como respaldo.
import fs from 'node:fs';
import path from 'node:path';

const PROYECTO = 'pacnegivzgxpanphrnwp';
const LLAVE = 'sb_publishable_XG-mi';
const PERMITIDO = 'v2/config-supabase.js';
const FUERA = new Set(['node_modules', 'dist', 'scripts', 'supabase', 'docs', 'vendor', '.git', '.github', '.claude']);

function archivos(dir) {
  const out = [];
  for (const f of fs.readdirSync(dir)) {
    if (FUERA.has(f) || f.startsWith('.')) continue;
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) out.push(...archivos(p));
    else if (/\.(m?js|html|ts|json)$/.test(f)) out.push(p);
  }
  return out;
}

export default function comprobar() {
  const errors = [];
  for (const f of archivos('.')) {
    const rel = f.split(path.sep).join('/').replace(/^\.\//, '');
    if (rel === PERMITIDO) continue;
    const servidor = rel.startsWith('api/') || rel.startsWith('gateway/');
    fs.readFileSync(f, 'utf8').split('\n').forEach((linea, i) => {
      if (!linea.includes(PROYECTO) && !linea.includes(LLAVE)) return;
      // El HTML puede anunciar la conexión (preconnect): construir.mjs la cambia.
      if (rel.endsWith('.html') && /rel="preconnect"/.test(linea) && !linea.includes(LLAVE)) return;
      if (servidor && /process\.env\.SUPABASE_(URL|PUBLISHABLE_KEY)\s*\|\|/.test(linea)) return;
      errors.push(`Supabase fijo: ${rel}:${i + 1} nombra el Supabase de Tannery. `
        + (servidor ? 'Léelo de process.env.SUPABASE_URL / SUPABASE_PUBLISHABLE_KEY' : `Impórtalo de ${PERMITIDO}`));
    });
  }
  return errors;
}
