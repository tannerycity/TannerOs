/* Las gráficas de Cómo vamos. Una sola idea: tocas la gráfica y el número de
 * arriba te dice ese punto; al soltar, regresa a lo de hoy. También con
 * teclado. Nada se dice sólo con color. */
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* Columnas: la última, del color fuerte; las demás, atrás. `lee(i)` se llama
 * con la que se está viendo y con null al salir. */
export function columnas(caja, puntos, { etiqueta, eje, lee }) {
  const max = Math.max(1, ...puntos.map(p => p.valor || 0)), u = puntos.length - 1, m = puntos.findIndex(p => p.valor === max);
  caja.innerHTML = `<div class="gr-cols">${puntos.map((p, i) => `<button type="button" class="gr-col${i === u ? ' hoy' : ''}" aria-label="${esc(etiqueta(p))}" style="--h:${p.valor == null ? 0 : Math.max(1.5, p.valor / max * 100)}%;--i:${i}"><i>${i === m && i !== u ? `<b>${esc(p.corto)}</b>` : ''}</i></button>`).join('')}</div>
    <div class="gr-eje" aria-hidden="true"><span>${esc(eje[0])}</span><span>${esc(eje[1])}</span></div>`;
  const cols = [...caja.querySelectorAll('.gr-col')];
  const ve = i => { cols.forEach((c, n) => c.classList.toggle('vista', n === i)); caja.firstElementChild.classList.toggle('viendo', i != null); lee(i); };
  cols.forEach((c, i) => { c.addEventListener('pointerenter', () => ve(i)); c.addEventListener('focus', () => ve(i)); c.addEventListener('click', () => ve(i)); c.addEventListener('blur', () => ve(null)); });
  caja.firstElementChild.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') ve(null); });
}

/* Línea con su punto final. La escala va del mínimo al máximo: enseña la
 * tendencia, y el número de arriba dice cuánto es. */
export function linea(caja, puntos, { nombre, lee }) {
  const W = 300, H = 84, P = 7, v = puntos.map(p => p.valor), min = Math.min(...v), max = Math.max(...v), rango = Math.max(max - min, 4);
  const x = i => P + (puntos.length > 1 ? i / (puntos.length - 1) : 1) * (W - 2 * P), y = n => H - P - (n - min + (rango - (max - min)) / 2) / rango * (H - 2 * P);
  const d = v.map((n, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(n).toFixed(1)}`).join(''), u = puntos.length - 1;
  caja.innerHTML = `<div class="gr-linea" tabindex="0" role="slider" aria-label="${esc(nombre)}" aria-valuemin="0" aria-valuemax="${u}"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><path class="gr-area" d="${d}L${x(u)} ${H}L${x(0)} ${H}Z"/><path class="gr-trazo" d="${d}"/></svg><s></s><i></i></div>`;
  const g = caja.firstElementChild, guia = g.querySelector('s'), punto = g.querySelector('i'); let en = u;
  const pon = (i, viendo) => {
    en = i; punto.style.left = guia.style.left = `${x(i) / W * 100}%`; punto.style.top = `${y(v[i]) / H * 100}%`; g.classList.toggle('viendo', viendo);
    g.setAttribute('aria-valuenow', i); g.setAttribute('aria-valuetext', lee(viendo ? i : null));
  };
  const toca = e => { const r = g.getBoundingClientRect(); pon(Math.max(0, Math.min(u, Math.round(((e.clientX - r.left) / r.width * W - P) / (W - 2 * P) * u))), true); };
  g.addEventListener('pointermove', toca); g.addEventListener('pointerdown', toca);
  g.addEventListener('pointerleave', () => pon(u, false)); g.addEventListener('pointercancel', () => pon(u, false)); g.addEventListener('blur', () => pon(u, false));
  g.addEventListener('keydown', e => { const n = { ArrowLeft: en - 1, ArrowRight: en + 1, Home: 0, End: u }[e.key]; if (n == null) return; e.preventDefault(); pon(Math.max(0, Math.min(u, n)), true); });
  pon(u, false);
}

/* Dos barras por renglón: ahora y antes, a la misma escala. */
export function pares(filas) {
  const max = Math.max(1, ...filas.flatMap(f => [f.ahora, f.antes])), barra = (n, k) => `<div class="gr-barra ${k}"><i style="--w:${n / max * 100}%"></i><b>${n}</b></div>`;
  return `<div class="gr-pares">${filas.map(f => `<div role="img" aria-label="${esc(f.t)}: ${f.ahora} en los últimos 28 días, ${f.antes} en los 28 anteriores"><span>${esc(f.t)}</span>${barra(f.ahora, 'ahora')}${barra(f.antes, 'antes')}</div>`).join('')}</div>
    <p class="gr-leyenda"><span class="ahora">Últimos 28 días</span><span class="antes">28 días antes</span></p>`;
}
