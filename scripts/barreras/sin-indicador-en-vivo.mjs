// Cero indicadores "En vivo" o de estado tipo sistema (16/12/2026)
//
// Una barrera por archivo, a proposito: ver scripts/barreras/README.md.
//
// Presidencia (16/12/2026): "todo lo que hicieras en mi app no venia con el
// iconito de la derecha en vivo. Asi como si apareciera un sistema... 0
// iconitos de en vivo". Se habia pedido antes y volvio a colarse en la Caseta.
// La regla vive en docs/REGLAS_UI.md §2.
//
// Lo que revisa:
//   1. El "● Todo en orden" de la barra de arriba (.tos-health) sigue escondido.
//   2. Ninguna pantalla pinta "En vivo" ni un puntito de "vivo". La unica
//      excepcion es Tanner LIVE (transmision de video real), donde "EN VIVO"
//      dice que de verdad hay senal.
//   3. (18/12/2026) Ni el puntito de estado con otro nombre: <span class="health">
//      ("● Movimientos protegidos", "● Información completa"). Se habia colado
//      en Contabilidad, Jugadores y Fichajes porque no se llamaba .tos-health.
import fs from 'node:fs';
import path from 'node:path';

const TANNER_LIVE = ['v2/live/', 'v2/ver/', 'v2/familias/'];

function archivos(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return archivos(p);
    return /\.(js|html|css)$/.test(e.name) ? [p] : [];
  });
}

export default function comprobar() {
  const errors = [];
  const shell = fs.readFileSync('v2/shell.css', 'utf8');
  if (!/\.tos-health\{display:none!important\}/.test(shell))
    errors.push('Sin "en vivo": v2/shell.css ya no esconde .tos-health (el "● Todo en orden" de arriba a la derecha). Ver docs/REGLAS_UI.md §2');
  const pantallas = [...archivos('v2'), 'index.html'].filter(f => !TANNER_LIVE.some(t => f.startsWith(t)));
  for (const f of pantallas) {
    const sinComentarios = fs.readFileSync(f, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/^\s*\/\/.*$/gm, '');
    // La puerta de Tanner LIVE en Inicio describe la transmision: se permite
    // "en vivo" sólo si "Tanner LIVE" aparece justo antes.
    const enVivo = [...sinComentarios.matchAll(/en\s+vivo/gi)]
      .filter(m => !/Tanner LIVE/.test(sinComentarios.slice(Math.max(0, m.index - 160), m.index)));
    if (enVivo.length || /[a-z]-vivo-dot|\bcs-vivo\b|\blive-dot\b/i.test(sinComentarios))
      errors.push(`Sin "en vivo": ${f} pinta un indicador "En vivo". Quitalo (docs/REGLAS_UI.md §2)`);
    if (f.endsWith('.html') && /class="(?:[^"]*\s)?health(?:\s[^"]*)?"/.test(sinComentarios))
      errors.push(`Sin indicadores de sistema: ${f} pinta un puntito de estado (class="health"). Quitalo (docs/REGLAS_UI.md §2)`);
  }
  return errors;
}
