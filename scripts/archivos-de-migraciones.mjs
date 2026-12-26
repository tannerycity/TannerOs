// Todas las migraciones que estan en produccion, en orden de fecha: el
// historial de la base (supabase/migrations) y las que se aplicaron por fuera
// (supabase/fuera-del-historial). Las reglas de seguridad leen las dos.
import fs from 'node:fs';

export const HISTORIAL = 'supabase/migrations';
export const FUERA = 'supabase/fuera-del-historial';

export function archivosDeMigraciones() {
  const de = carpeta => fs.readdirSync(carpeta).filter(f => f.endsWith('.sql')).map(nombre => ({ nombre, ruta: `${carpeta}/${nombre}` }));
  return [...de(HISTORIAL), ...de(FUERA)].sort((a, b) => a.nombre < b.nombre ? -1 : a.nombre > b.nombre ? 1 : 0);
}
