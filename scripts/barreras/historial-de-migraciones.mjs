// El repositorio guarda el mismo historial que la base
//
// Una barrera por archivo, a proposito: ver scripts/barreras/README.md.
//
// Caso real (26/12/2026): el repositorio tenia 764 migraciones y la base 739.
// Habia archivos aplicados a mano, otros guardados con la fecha en que se
// escribieron y no con la que corrieron, y 14 con fecha corta que el
// manifiesto ni siquiera contaba. Desde entonces supabase/migrations es copia
// exacta de la base y lo demas vive, congelado, en supabase/fuera-del-historial.
import fs from 'node:fs';
import crypto from 'node:crypto';
import { HISTORIAL, FUERA } from '../archivos-de-migraciones.mjs';

export default function comprobar() {
  const errors = [];
  const vistas = new Map();
  for (const f of fs.readdirSync(HISTORIAL).filter(f => f.endsWith('.sql'))) {
    const m = f.match(/^(\d{14})_[^/]+\.sql$/);
    if (!m) { errors.push(`Migraciones: ${f} no empieza con la marca de tiempo de 14 digitos que da Supabase, y el manifiesto no la cuenta`); continue; }
    if (vistas.has(m[1])) errors.push(`Migraciones: ${f} y ${vistas.get(m[1])} tienen la misma marca de tiempo; la base solo acepta una`);
    vistas.set(m[1], f);
  }
  const anotadas = JSON.parse(fs.readFileSync(`${FUERA}/HUELLAS.json`, 'utf8'));
  const hay = fs.readdirSync(FUERA).filter(f => f.endsWith('.sql'));
  for (const f of hay) {
    if (!anotadas[f]) errors.push(`Migraciones: ${FUERA}/${f} es nueva. Aplica las migraciones con su historial y guardalas en ${HISTORIAL}`);
    else if (crypto.createHash('md5').update(fs.readFileSync(`${FUERA}/${f}`)).digest('hex') !== anotadas[f])
      errors.push(`Migraciones: ${FUERA}/${f} ya esta en produccion y alguien la edito`);
  }
  for (const f of Object.keys(anotadas)) if (!hay.includes(f)) errors.push(`Migraciones: falta ${FUERA}/${f}; es historia y no se borra`);
  return errors;
}
