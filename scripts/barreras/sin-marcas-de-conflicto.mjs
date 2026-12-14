// Sin marcas de conflicto de git en el sitio (14/12/2026)
//
// Una barrera por archivo, a propósito: ver scripts/barreras/README.md.
//
// Caso real: al mezclar main en la rama del sistema de diseño, git dejó
// "<<<<<<< HEAD / ======= / >>>>>>> origin/main" en v2/familias/index.html.
// La salida del merge sólo mostraba otro conflicto, el archivo se subió así y
// qa-static siguió en verde: las familias habrían visto ese texto arriba del
// portal. Lo encontró una captura de pantalla, no una prueba. Ahora es prueba.
import fs from 'node:fs';
import path from 'node:path';

const FUERA = new Set(['.git', 'node_modules', 'dist', 'vendor']);
const TEXTO = /\.(html|js|mjs|css|sql|json|md|txt|yml|yaml)$/;
// Al inicio de línea, como las escribe git. "=======" solo no basta: hay
// documentos que lo usan como separador.
const MARCA = /^(<{7}|>{7})( |$)/m;

function archivos(dir = '.', fuera = []) {
  for (const n of fs.readdirSync(dir)) {
    if (FUERA.has(n)) continue;
    const p = path.join(dir, n), s = fs.statSync(p);
    if (s.isDirectory()) archivos(p, fuera); else if (TEXTO.test(n)) fuera.push(p);
  }
  return fuera;
}

export default function comprobar() {
  const errors = [];
  for (const f of archivos()) {
    if (f.endsWith('sin-marcas-de-conflicto.mjs')) continue;
    const m = fs.readFileSync(f, 'utf8').match(MARCA);
    if (m) errors.push(`Conflicto de git sin resolver en ${f}: "${m[0].trim()}". Resuélvelo antes de subir`);
  }
  return errors;
}
