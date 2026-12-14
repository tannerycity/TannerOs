/* Valoración tipo futbolista (09/12/2026). Mich: "las gráficas de las
   evaluaciones se pueden ver más como de futbolista... de las vertientes que
   tenemos, y que cada evaluación diga si subió o bajó".

   Las 5 vertientes son las del Perfil Tanner (v2/evaluation-guidance.js).
   Hay dos escalas en la base: las valoraciones importadas del sistema
   anterior (hasta agosto de 2026) van de 0 a 10; las del Perfil Tanner van
   de 1 a 5. Todo se lleva a la escala 1 a 5 para poder comparar. 0 o vacío es
   "sin evidencia": no se dibuja ni se compara. */
import { TANNER_DIMENSIONS, TANNER_SCALE } from '../evaluation-guidance.js';

export const INICIO_PERFIL_TANNER = '2026-09-01';
export const VERTIENTES = TANNER_DIMENSIONS.map(d => ({ key: d.key, nombre: d.name, claim: d.claim }));

export function escalaDe(ev) {
  const nums = Object.values(ev?.scores || {}).map(Number).filter(n => Number.isFinite(n));
  if (nums.some(n => n > 5)) return 10;
  return String(ev?.date || '') < INICIO_PERFIL_TANNER ? 10 : 5;
}

/* Cada vertiente en escala 1 a 5 (con un decimal) o null si no hay evidencia. */
export function puntosDe(ev) {
  const escala = escalaDe(ev);
  const out = {};
  for (const v of VERTIENTES) {
    const n = Number(ev?.scores?.[v.key]);
    out[v.key] = Number.isFinite(n) && n > 0 ? Math.round((escala === 10 ? n / 2 : n) * 10) / 10 : null;
  }
  return out;
}
export const tieneVertientes = ev => Object.values(puntosDe(ev)).some(x => x != null);

/* Diferencia contra la valoración anterior con datos. Medio punto o menos se
   cuenta como "se mantiene": cambiar de escala redondea. */
export function comparar(actual, anterior) {
  const a = puntosDe(actual), b = anterior ? puntosDe(anterior) : {};
  const out = {};
  for (const v of VERTIENTES) {
    if (a[v.key] == null || b[v.key] == null) { out[v.key] = null; continue; }
    const d = Math.round((a[v.key] - b[v.key]) * 10) / 10;
    out[v.key] = { delta: d, tendencia: d > 0.5 ? 'sube' : d < -0.5 ? 'baja' : 'igual' };
  }
  return out;
}

export function nivelDe(valor) {
  if (valor == null) return TANNER_SCALE.none.label;
  return TANNER_SCALE[Math.min(5, Math.max(1, Math.round(valor)))].label;
}

/* Radar SVG: la actual en dorado; la anterior, si hay, en gris debajo. */
export function radarSvg(actual, anterior, { tam = 280 } = {}) {
  const c = tam / 2, r = tam / 2 - 46, n = VERTIENTES.length;
  const ang = i => -Math.PI / 2 + i * 2 * Math.PI / n;
  const pt = (i, v) => [c + Math.cos(ang(i)) * r * v / 5, c + Math.sin(ang(i)) * r * v / 5];
  const fmt = ([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`;
  const anillos = [1, 2, 3, 4, 5].map(k => `<polygon class="rad-anillo${k === 3 ? ' nivel' : ''}" points="${VERTIENTES.map((_, i) => fmt(pt(i, k))).join(' ')}"/>`).join('');
  const ejes = VERTIENTES.map((_, i) => { const [x, y] = pt(i, 5); return `<line class="rad-eje" x1="${c}" y1="${c}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`; }).join('');
  const forma = (p, cls) => `<polygon class="${cls}" points="${VERTIENTES.map((v, i) => fmt(pt(i, p[v.key] ?? 0))).join(' ')}"/>`;
  const a = puntosDe(actual), b = anterior ? puntosDe(anterior) : null;
  const puntos = VERTIENTES.map((v, i) => a[v.key] == null ? '' : `<circle class="rad-punto" cx="${pt(i, a[v.key])[0].toFixed(1)}" cy="${pt(i, a[v.key])[1].toFixed(1)}" r="4"/>`).join('');
  const etiquetas = VERTIENTES.map((v, i) => {
    const [x, y] = pt(i, 6.2);
    const ancla = Math.abs(x - c) < 4 ? 'middle' : x > c ? 'start' : 'end';
    return `<text class="rad-txt" x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="${ancla}">${v.nombre.toUpperCase()}</text>`;
  }).join('');
  return `<svg class="fam-radar" viewBox="-34 0 ${tam + 68} ${tam}" role="img" aria-label="Radar del Perfil Tanner: ${VERTIENTES.map(v => `${v.nombre} ${a[v.key] ?? 'sin evidencia'}`).join(', ')}">${anillos}${ejes}${b ? forma(b, 'rad-antes') : ''}${forma(a, 'rad-ahora')}${puntos}${etiquetas}</svg>`;
}
