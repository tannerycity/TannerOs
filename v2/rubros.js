/* Los 10 rubros de egreso (limpieza del cierre 2026, 31/12/2026).
 * Presidencia: "esos son los indicadores que necesitamos ver... todo lo que
 * hemos gastado". Una sola fuente para Taquilla (botones de Pagar) y para
 * Dinero (¿Cómo invertimos en Tannery City?). Sin DOM: se prueba en scripts/qa-rubros.mjs. */
export const RUBROS_EGRESO = Object.freeze([
  'Nómina profesores', 'Profesor de porteros', 'Renta cancha', 'Uniformes y mercancía', 'Utilería',
  'Curso de Verano', 'Torneos, eventos y premios', 'Marketing y ventas', 'Mobiliario y equipo', 'Administración',
]);
export const OTROS = 'Otros';

/* Trazos SVG (viewBox 24, stroke) de cada rubro. */
export const ICONOS_RUBRO = Object.freeze({
  'Nómina profesores': '<circle cx="12" cy="7" r="3.5"/><path d="M5 20c0-3.9 3.1-7 7-7s7 3.1 7 7"/>',
  'Profesor de porteros': '<path d="M7 21v-7a2 2 0 0 1 4 0V6a1.5 1.5 0 0 1 3 0v6"/><path d="M14 8a1.5 1.5 0 0 1 3 0v5a7 7 0 0 1-7 7"/>',
  'Renta cancha': '<rect x="3" y="5" width="18" height="14" rx="1.5"/><path d="M12 5v14"/><circle cx="12" cy="12" r="2.5"/>',
  'Uniformes y mercancía': '<path d="M8 4 4 7l2 3 2-1v11h8V9l2 1 2-3-4-3c-.6 1.2-2 2-4 2s-3.4-.8-4-2z"/>',
  'Utilería': '<path d="M12 3 6 20h12L12 3z"/><path d="M8.5 13h7"/>',
  'Curso de Verano': '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  'Torneos, eventos y premios': '<path d="M8 4h8v5a4 4 0 0 1-8 0V4z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8"/>',
  'Marketing y ventas': '<path d="M3 10v4h3l6 4V6L6 10H3z"/><path d="M16 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12"/>',
  'Mobiliario y equipo': '<rect x="5" y="3" width="14" height="18" rx="1.5"/><path d="M12 3v18M9.5 11v2M14.5 11v2"/>',
  'Administración': '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M3 13h18"/>',
  [OTROS]: '<circle cx="6" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="18" cy="12" r="1.5"/>',
});

const centavos = (v) => { const n = Math.round(Number(v) * 100); return Number.isFinite(n) && n > 0 ? n : 0; };

/* Del total por categoría que da la base ([{name,total}]) a los rubros:
 * - lo que no es uno de los 10 se junta en "Otros" (y guarda sus nombres
 *   para el desglose);
 * - sin montos en cero ni negativos; ordenados de mayor a menor;
 * - pct = parte del total, y los porcentajes suman exactamente 100
 *   (el redondeo sobrante se le da a los restos más grandes);
 * - ancho = contra el rubro más grande, para la barra (mínimo 3). */
export function rubrosEgreso(lista) {
  const suma = new Map(), otros = [];
  for (const x of lista || []) {
    const c = centavos(x?.total); if (!c) continue;
    const nombre = String(x?.name ?? '').trim();
    const es = RUBROS_EGRESO.includes(nombre);
    const k = es ? nombre : OTROS;
    if (!es) otros.push(nombre || 'Sin categoría');
    suma.set(k, (suma.get(k) || 0) + c);
  }
  const total = [...suma.values()].reduce((s, c) => s + c, 0);
  let filas = [...suma.entries()].map(([name, c]) => ({ name, c }))
    .sort((a, b) => b.c - a.c || (a.name === OTROS) - (b.name === OTROS) || RUBROS_EGRESO.indexOf(a.name) - RUBROS_EGRESO.indexOf(b.name));
  if (!total) return { total: 0, filas: [], mayor: null };
  const exactos = filas.map((f) => (f.c * 100) / total);
  const pcts = exactos.map(Math.floor);
  let falta = 100 - pcts.reduce((s, p) => s + p, 0);
  exactos.map((e, i) => [e - Math.floor(e), i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).forEach(([, i]) => { if (falta > 0) { pcts[i] += 1; falta -= 1; } });
  const max = filas[0].c;
  filas = filas.map((f, i) => ({
    name: f.name, total: f.c / 100, pct: pcts[i], ancho: Math.max(3, Math.round((f.c / max) * 100)),
    claves: f.name === OTROS ? otros : [f.name],
  }));
  return { total: total / 100, filas, mayor: filas[0] };
}
