// Una sola fuente de verdad del diseño (09/12/2026)
//
// Una barrera por archivo, a propósito: ver scripts/barreras/README.md.
//
// Presidencia: "me genera ruido que tenemos 3 pinches sistemas de diseño".
// Había tres paletas (TannerOS clásico --ink/--teal/--gold, shell --tos-*,
// Tannery City --tc-*/--oro/--noche) más 35 paletas de módulo (38 hojas en total), y las letras
// declaradas en 17 hojas con 7 nombres. La fuente única es /tokens.css y
// /fonts.css (docs/SISTEMA_DE_DISENO.md). Esto vigila que:
//   1. Ninguna hoja NUEVA declare su propia paleta (--algo:#hex) ni @font-face.
//   2. Las que ya lo hacen sólo puedan bajar: cada PR que migre un módulo
//      lo quita de la lista de abajo y baja el tope.
//   3. Los #hex sueltos en estilos sólo puedan bajar.
import fs from 'node:fs';
import path from 'node:path';

const FUENTE = new Set(['tokens.css', 'fonts.css']);
const FUERA = new Set(['.git', 'node_modules', 'vendor', 'dist', 'docs', 'scripts']);

// Hojas que aún traen paleta propia. Migrar = borrar su :root de colores,
// usar var(--tos-*) y quitarla de aquí. La meta es una lista vacía.
const PALETAS_PENDIENTES = new Set([
  'agenda/styles.css', 'centro-tanner/styles.css', 'costos/styles.css', 'demo/styles.css',
  'encuesta/styles.css', 'pagar/styles.css', 'pedido/tienda.css',
  'precios/estilos.css', 'trabaja/styles.css', 'v2/admin/club/styles.css',
  'v2/admin/clubes/styles.css', 'v2/asistencia/styles.css', 'v2/becas/styles.css', 'v2/calendario/styles.css',
  'v2/candidatos/styles.css', 'v2/credencial/styles.css', 'v2/encuestas/styles.css', 'v2/entrada.css',
  'v2/estacionamiento/styles.css', 'v2/familias/styles.css', 'v2/invitaciones/styles.css', 'v2/live/styles.css',
  'v2/mensajes/styles.css', 'v2/metricas/styles.css', 'v2/partidos/styles.css', 'v2/pedidos/entrega.css',
  'v2/pedidos/tienda.css', 'v2/programas/styles.css', 'v2/qa/styles.css', 'v2/shell.css',
  'v2/taquilla/styles.css', 'v2/utileria/styles.css', 'v2/visorias/styles.css',
  'v2/vitrina.css', 'visoria/styles.css',
]);
// Hojas que aún declaran @font-face. Migrar = borrar el bloque y cargar /fonts.css.
const LETRAS_PENDIENTES = new Set([
  'agenda/styles.css', 'costos/styles.css', 'encuesta/styles.css', 'pedido/tienda.css',
  'trabaja/styles.css', 'v2/candidatos/styles.css', 'v2/catalogo/catalogo-ios.css', 'v2/encuestas/styles.css',
  'v2/entrada.css', 'v2/familias/styles.css', 'v2/invitaciones/styles.css', 'v2/jugadores/styles.css',
  'v2/metricas/styles.css', 'v2/pedidos/entrega.css', 'v2/visorias/styles.css', 'visoria/styles.css',
  'welcome-card.css',
]);
// Los nombres que siguen a la marca del club. Si otra hoja los fija, la marca
// de otro club deja de verse ahí (v2/branding.js sólo escribe --tos-marca-*).
const SIGUEN_A_LA_MARCA = /(^|[;{\s])--(tos-marca-[a-z]+|ink|teal|gold|tos-ink|tos-ink-deep|tos-teal|tos-teal-soft|tos-gold|tos-bg)\s*:/;
// #hex sueltos en todas las hojas (fuera de tokens.css). Sólo baja.
const MAX_HEX_SUELTOS = 8381;

function hojas(dir = '.', fuera = []) {
  for (const n of fs.readdirSync(dir)) {
    if (FUERA.has(n)) continue;
    const p = path.join(dir, n), s = fs.statSync(p);
    if (s.isDirectory()) hojas(p, fuera); else if (n.endsWith('.css')) fuera.push(p.split(path.sep).join('/'));
  }
  return fuera;
}

export default function comprobar() {
  const errors = [];
  let hex = 0;
  for (const f of hojas()) {
    if (FUENTE.has(f)) continue;
    const t = fs.readFileSync(f, 'utf8');
    const paleta = /--[a-z0-9-]+\s*:\s*#[0-9a-f]{3,8}\b/i.test(t);
    if (paleta && !PALETAS_PENDIENTES.has(f))
      errors.push(`Diseño: ${f} declara su propia paleta (--algo:#hex). Usa var(--tos-*) de /tokens.css`);
    if (!paleta && PALETAS_PENDIENTES.has(f))
      errors.push(`Diseño: ${f} ya no tiene paleta propia. Quítala de PALETAS_PENDIENTES en scripts/barreras/una-sola-fuente.mjs`);
    const letras = t.includes('@font-face');
    if (letras && !LETRAS_PENDIENTES.has(f))
      errors.push(`Diseño: ${f} declara @font-face. Las letras viven sólo en /fonts.css`);
    if (!letras && LETRAS_PENDIENTES.has(f))
      errors.push(`Diseño: ${f} ya no declara @font-face. Quítala de LETRAS_PENDIENTES en scripts/barreras/una-sola-fuente.mjs`);
    if (SIGUEN_A_LA_MARCA.test(t))
      errors.push(`Diseño: ${f} fija ${t.match(SIGUEN_A_LA_MARCA)[0].replace(/^[;{\s]/, '')} y tapa la marca del club. Ese nombre vive sólo en /tokens.css`);
    hex += (t.match(/#[0-9a-f]{6}\b|#[0-9a-f]{3}\b/gi) || []).length;
  }
  if (hex > MAX_HEX_SUELTOS)
    errors.push(`Diseño: ${hex} colores #hex sueltos en estilos, el tope es ${MAX_HEX_SUELTOS}; usa var(--tos-*) de /tokens.css`);
  return errors;
}
