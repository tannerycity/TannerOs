// Ningún club puede llamarse como una pantalla de la app
//
// Una barrera por archivo, a proposito: ver scripts/barreras/README.md.
//
// Registro de clubes (h217, 31/12/2026): miclubfc.mx/<club> lleva al registro
// de ese club, salvo las rutas de la app (lista en vercel.json). Si un club
// pudiera llamarse "crear" o "panel", su link abriría otra pantalla. La base
// (private.slug_reservado, la última migración que la define) tiene que
// rechazar exactamente las mismas palabras, y cada carpeta pública de primer
// nivel tiene que estar en la lista.
import fs from 'node:fs';

export default function comprobar() {
  const errors = [];
  const vercel = fs.readFileSync('vercel.json', 'utf8');
  const m = vercel.match(/"\/:club\(\(\?!\(\?:([a-z0-9|-]+)\)/);
  if (!m) return ['Rutas reservadas: no encontré la regla /:club en vercel.json'];
  const enVercel = new Set(m[1].split('|'));
  let enBase = null;
  for (const f of fs.readdirSync('supabase/migrations').filter(f => f.endsWith('.sql')).sort()) {
    const sql = fs.readFileSync('supabase/migrations/' + f, 'utf8');
    const d = sql.match(/function private\.slug_reservado[\s\S]*?array\[([\s\S]*?)\]\)/);
    if (d) enBase = new Set([...d[1].matchAll(/'([a-z0-9-]+)'/g)].map(x => x[1]));
  }
  if (!enBase) return ['Rutas reservadas: ninguna migración define private.slug_reservado'];
  // Todo lo que empieza con "tanner" la base lo rechaza con un patrón.
  for (const r of enVercel) if (!enBase.has(r) && !r.startsWith('tanner')) errors.push(`Rutas reservadas: "${r}" está en vercel.json pero la base deja crear un club con ese link (agrega una migración con private.slug_reservado al día)`);
  for (const r of enBase) if (!enVercel.has(r)) errors.push(`Rutas reservadas: "${r}" está en la base pero no en la regla /:club de vercel.json`);
  for (const d of ['crear', 'precios', 'demo', 'panel', 'registro', 'admin']) if (!enVercel.has(d)) errors.push(`Rutas reservadas: falta "${d}" en vercel.json`);
  return errors;
}
