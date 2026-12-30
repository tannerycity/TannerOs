// Los manuales siguen a los módulos
//
// Una barrera por archivo, a proposito: ver scripts/barreras/README.md.
//
// Presidencia (30/12/2026): "unos manuales siempre actualizados... los
// módulos por aparte". El Centro de ayuda (/ayuda/) lee v2/ayuda/manuales.js.
// Esta barrera falla si un módulo que se vende (los planes de h208 y los que
// las migraciones siguientes meten a plan_modules) no tiene su manual, o si
// un "Abrir" de un manual lleva a una pantalla que no existe.
import fs from 'node:fs';

const { POR_MODULO, PRIMEROS_PASOS } = await import('../../v2/ayuda/manuales.js');

export function modulosVendidos() {
  const migraciones = fs.readdirSync('supabase/migrations').filter(f => f.endsWith('.sql'));
  const vendidos = new Set();
  for (const f of migraciones) {
    if (f < '20261230140000') continue; // h208 en adelante: los planes que se venden
    const sql = fs.readFileSync('supabase/migrations/' + f, 'utf8');
    for (const bloque of sql.match(/insert into public\.plan_modules[\s\S]*?;/g) || [])
      for (const m of bloque.matchAll(/'([a-zA-Z_]+)'/g)) vendidos.add(m[1]);
    for (const bloque of sql.match(/with lista\(plan, modulo\)[\s\S]*?\)\s*insert/g) || [])
      for (const arr of bloque.matchAll(/unnest\(array\[([^\]]*)\]\) m/g))
        for (const m of arr[1].matchAll(/'([a-zA-Z_]+)'/g)) vendidos.add(m[1]);
  }
  for (const quita of ['inicio', 'semilla', 'formativo', 'ascenso', 'primera', 'elite']) vendidos.delete(quita);
  return vendidos;
}

export default function comprobar() {
  const errors = [];
  const vendidos = modulosVendidos();
  if (vendidos.size < 20) errors.push(`Manuales: sólo encontré ${vendidos.size} módulos vendidos en las migraciones; la barrera ya no lee bien los planes`);
  for (const code of vendidos)
    if (!POR_MODULO[code]) errors.push(`Manuales: el módulo "${code}" se vende y no tiene manual en v2/ayuda/manuales.js`);

  const fuentes = new Set([...fs.readFileSync('vercel.json', 'utf8').matchAll(/"source":"([^"]+)"/g)].map(m => m[1]));
  const existe = href => {
    const ruta = href.split('#')[0];
    return fuentes.has(ruta) || fuentes.has(ruta.replace(/\/$/, '')) || fs.existsSync('.' + ruta + 'index.html') || fs.existsSync('./v2' + ruta + 'index.html');
  };
  for (const [k, m] of Object.entries(POR_MODULO))
    if (m.ir && !existe(m.ir)) errors.push(`Manuales: el manual de "${k}" abre ${m.ir}, que no existe`);
  for (const p of PRIMEROS_PASOS)
    if (p.ir && !existe(p.ir)) errors.push(`Manuales: el primer paso "${p.t}" abre ${p.ir}, que no existe`);
  return errors;
}
