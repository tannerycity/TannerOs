/* LAS GRÁFICAS DE LA VOZ TANNER (29/12/2026). "Algo más sencillo, como un
 * reporte ejecutivo": medidor, dona, radar, anillos y mapa de calor en vez de
 * barras largas. SVG propio. Siempre hay nombre y número, nunca sólo color. */
import { esc } from '/v2/metricas/graficas.js';
export const signo = v => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(Math.round(v))}`;
export const pc = v => v == null ? '–' : `${Math.round(v)}%`;
const punto = (cx, cy, r, g) => { const a = (g - 90) * Math.PI / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; };
const arco = (cx, cy, r, a, b) => { const [x1, y1] = punto(cx, cy, r, a), [x2, y2] = punto(cx, cy, r, b); return `M${x1.toFixed(2)} ${y1.toFixed(2)}A${r} ${r} 0 ${b - a > 180 ? 1 : 0} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`; };

/* Medio círculo con la marca de la meta. */
export function medidor({ valor, min = 0, max = 100, meta, texto, nombre }) {
  const g = v => -90 + 180 * (Math.max(min, Math.min(max, v)) - min) / (max - min), m = meta == null ? '' : (() => { const [a, b] = punto(60, 60, 39, g(meta)), [c, d] = punto(60, 60, 57, g(meta)); return `<path class="vi-meta" d="M${a} ${b}L${c} ${d}"/>`; })();
  return `<div class="vi-medidor"><svg viewBox="0 0 120 66" role="img" aria-label="${esc(nombre)}: ${esc(texto)}${meta == null ? '' : `. Meta ${meta}`}"><path class="fondo" d="${arco(60, 60, 48, -90, 90)}"/>${valor == null || g(valor) <= -89 ? '' : `<path class="va" d="${arco(60, 60, 48, -90, g(valor))}"/>`}${m}</svg><strong>${esc(texto)}</strong></div>`;
}
export const aro = (valor, nombre) => `<svg class="vi-aro" viewBox="0 0 44 44" role="img" aria-label="${esc(nombre)}: ${pc(valor)}"><circle class="fondo" cx="22" cy="22" r="18"/>${valor > 0 ? `<circle class="va" cx="22" cy="22" r="18" pathLength="100" stroke-dasharray="${Math.min(100, valor)} 100"/>` : ''}<text x="22" y="26.5">${valor == null ? '–' : Math.round(valor)}</text></svg>`;

/* Radiografía: 5 a 8 ejes de 0 a 100, con la edición pasada punteada. */
export function radar(ejes, antes = null) {
  const n = ejes.length, C = [190, 132], R = 88, p = (v, i, r = R) => punto(C[0], C[1], r * v / 100, 360 * i / n), d = l => l.map((q, i) => `${i ? 'L' : 'M'}${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join('') + 'Z';
  const forma = l => d(l.map((v, i) => p(v ?? 0, i)));
  return `<svg class="vi-radar" viewBox="0 0 380 264" role="img" aria-label="${esc(ejes.map(e => `${e.t} ${pc(e.valor)}`).join(', '))}">
    ${[25, 50, 75, 100].map(v => `<path class="guia" d="${forma(ejes.map(() => v))}"/>`).join('')}${ejes.map((_, i) => { const [x, y] = p(100, i); return `<path class="guia" d="M${C[0]} ${C[1]}L${x} ${y}"/>`; }).join('')}
    ${antes ? `<path class="antes" d="${forma(antes)}"/>` : ''}<path class="hoy" d="${forma(ejes.map(e => e.valor))}"/>${ejes.map((e, i) => { const [x, y] = p(e.valor ?? 0, i); return `<circle cx="${x}" cy="${y}" r="4"/>`; }).join('')}
    ${ejes.map((e, i) => { const [x, y] = p(116, i), a = Math.abs(x - C[0]) < 12 ? 'middle' : x > C[0] ? 'start' : 'end'; return `<text x="${x}" y="${y - 2}" text-anchor="${a}">${esc(e.corto || e.t)}<tspan x="${x}" dy="15" class="n">${pc(e.valor)}</tspan></text>`; }).join('')}</svg>`;
}

/* Reparto en una tira delgada: de la respuesta más baja a la más alta. */
export const tira = (partes, clase = '') => `<span class="vi-tira ${clase}">${partes.map((p, i) => p.n ? `<i class="s${i + 1}" style="flex-grow:${p.n}" title="${esc(p.t)}: ${p.n} (${pc(p.pct)})"></i>` : '').join('')}</span>`;
export const clave = (nombres, clase = '') => `<p class="vi-clave ${clase}">${nombres.map((t, i) => `<span><i class="s${i + 1}"></i>${esc(t)}</span>`).join('')}</p>`;

/* Mapa de calor: un solo tono, más oscuro es más alto; el número siempre se lee. */
/* Se salta el tono medio, donde ni la letra blanca ni la oscura se leen bien. */
const tono = v => Math.round(v < 70 ? 6 + Math.max(0, v) * .5 : 68 + (Math.min(100, v) - 70));
export function calor(filas, columnas) {
  return `<div class="tb-tabla-caja"><table class="vi-calor"><thead><tr><th scope="col">Indicador</th>${columnas.map(c => `<th scope="col">${esc(c)}</th>`).join('')}</tr></thead><tbody>${filas.map(f => `<tr><th scope="row">${esc(f.t)}</th>${f.v.map(v => v == null ? '<td class="sin">–</td>' : `<td style="--f:${tono(v)}%" class="${v >= 70 ? 'claro' : ''}">${pc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

/* Mapa Tanner: círculos por colonia o zona sobre su posición real, sin calles. */
export function mapa(zonas) {
  const l = zonas.filter(z => z.lat != null && z.lng != null); if (l.length < 2) return '';
  const W = 640, H = 420, M = 64, k = Math.cos(21.12 * Math.PI / 180), xs = l.map(z => z.lng * k), ys = l.map(z => z.lat), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const e = Math.min((W - 2 * M) / (x1 - x0 || 1e-4), (H - 2 * M) / (y1 - y0 || 1e-4)), max = Math.max(...l.map(z => z.n)), px = v => W / 2 + (v - (x0 + x1) / 2) * e, py = v => H / 2 - (v - (y0 + y1) / 2) * e;
  return `<svg class="vi-mapa" viewBox="0 0 ${W} ${H}" role="group" aria-label="Familias que respondieron por zona"><text class="norte" x="${W - 20}" y="30" text-anchor="middle">N ↑</text>${[...l].sort((a, b) => b.n - a.n).map(z => { const r = 14 + 30 * Math.sqrt(z.n / max), x = px(z.lng * k), y = py(z.lat); return `<g role="button" tabindex="0" data-zona="${esc(z.zona)}" aria-label="${esc(z.titulo)}: ${z.n} familias"><circle cx="${x}" cy="${y}" r="${r}"/><text x="${x}" y="${y + 6}" class="n">${z.n}</text><text x="${x}" y="${y + r + 15}">${esc(z.titulo)}</text></g>`; }).join('')}</svg>`;
}
