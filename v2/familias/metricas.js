/* Métricas del Tanner para la familia (08/12/2026). Mich: "métricas con los
   papás, con su asistencia, con lo de los papeles, métricas deportivas cool".
   Funciones puras: reciben lo que ya manda v2_portal_progress. */

const VINO = new Set(['present', 'late']);

/* Forma: los últimos entrenamientos con lista, del más viejo al más nuevo,
   como la "forma" de un equipo: 'si' vino, 'tarde', 'just' (falta
   justificada), 'no' (falta). recent viene del más nuevo al más viejo. */
export function formaDe(recent = [], n = 10) {
  const mapa = { present: 'si', late: 'tarde', excused: 'just', absent: 'no' };
  return (recent || []).filter(r => mapa[r.status]).slice(0, n).reverse().map(r => mapa[r.status]);
}

/* Racha: entrenamientos seguidos a los que vino, contando desde el último. */
export function rachaDe(recent = []) {
  let n = 0;
  for (const r of recent || []) { if (VINO.has(r.status)) n++; else if (r.status) break; }
  return n;
}

const NOMBRE_ATRIBUTO = { tecnica: 'Técnica', valores: 'Valores', intensidad: 'Intensidad', mentalidad: 'Mentalidad', inteligencia: 'Inteligencia' };
/* Su fuerte: el atributo más alto de la valoración más reciente. */
export function suFuerte(evaluations = []) {
  const s = (evaluations || [])[0]?.scores || {};
  let mejor = null;
  for (const [k, v] of Object.entries(s)) {
    const n = Number(v);
    if (typeof v === 'object' || !(n > 0)) continue;
    if (!mejor || n > mejor.valor) mejor = { clave: k, nombre: NOMBRE_ATRIBUTO[k] || k, valor: n };
  }
  return mejor;
}

/* Tono de la asistencia: la meta del club es 80% (90% con beca). */
export function tonoAsistencia(pct, conBeca = false) {
  if (pct == null) return 'sindato';
  const meta = conBeca ? 90 : 80;
  return pct >= meta ? 'ok' : pct >= meta - 15 ? 'atencion' : 'bajo';
}

/* Arco SVG del anillo de asistencia: largo del trazo para un círculo de
   radio r (en las mismas unidades del viewBox). */
export function arcoDe(pct, r = 42) {
  const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(100, Number(pct) || 0));
  return { total: +c.toFixed(2), lleno: +(c * p / 100).toFixed(2) };
}

/* El color de cada hermano: así no se confunden las fichas. */
export const ACENTOS = ['oro', 'teal', 'crema'];
export const acentoDe = i => ACENTOS[(Number(i) || 0) % ACENTOS.length];
