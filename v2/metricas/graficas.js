/* LAS GRÁFICAS DEL TABLERO (29/12/2026). SVG propio, sin librerías.
 * Todas se tocan: enseñan su dato con mouse, dedo o teclado. Nada se dice sólo
 * con color: siempre hay nombre y número. Los huecos son días sin dato, no ceros. */
export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const num = n => new Intl.NumberFormat('es-MX').format(Math.round(n || 0));
export const corto = n => Math.abs(n) >= 100000 ? `${Math.round(n / 1000)} mil` : num(n);
export const COLOR = Object.freeze(['var(--tos-dato-1)', 'var(--tos-dato-2)', 'var(--tos-dato-3)', 'var(--tos-dato-4)']);
export const OTROS = 'var(--tos-dato-otros)';
const nada = t => `<p class="tb-nada">${esc(t)}</p>`;

/* Un tope de eje fácil de leer, par para que la mitad también sea entera. */
export function tope(max) {
  if (!(max > 0)) return 4;
  const b = 10 ** Math.floor(Math.log10(max)), t = [1, 1.2, 1.6, 2, 2.4, 3, 4, 5, 6, 8, 10].map(k => Math.round(k * b)).find(k => k >= max && k % 2 === 0) || 10 * b;
  return Math.max(4, t);
}

/* Líneas con área. series: [{ t, color, puntos:[{ etiqueta, valor|null }], antes }] */
export function lineas(caja, { series, formato = num, desdeCero = true, nombre, alTocar = null }) {
  const n = Math.max(0, ...series.map(s => s.puntos.length)), hay = series.flatMap(s => s.puntos).filter(p => p.valor != null).map(p => p.valor);
  if (n < 2 || hay.length < 2) { caja.innerHTML = nada('Todavía no hay suficientes días para dibujar la tendencia.'); return; }
  const min = Math.min(...hay), max = Math.max(...hay), base = desdeCero ? Math.min(0, min) : Math.floor(min - Math.max(2, (max - min) * .15)), techo = desdeCero ? tope(max) : Math.ceil(max + Math.max(2, (max - min) * .15));
  const x = i => i / (n - 1) * 100, y = v => 100 - (v - base) / ((techo - base) || 1) * 100, ejes = [techo, (techo + base) / 2, base];
  const trazos = pts => { const t = []; let a = []; pts.forEach((p, i) => { if (p.valor == null) { if (a.length) t.push(a); a = []; } else a.push([x(i), y(p.valor)]); }); if (a.length) t.push(a); return t; };
  const d = a => (a.length === 1 ? [[a[0][0] - .3, a[0][1]], [a[0][0] + .3, a[0][1]]] : a).map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(2)} ${p[1].toFixed(2)}`).join('');
  const solo = series.filter(s => !s.antes).length === 1;
  caja.innerHTML = `<div class="tb-linea"><div class="tb-eje-y" aria-hidden="true">${ejes.map(v => `<span>${formato(v)}</span>`).join('')}</div>
    <div class="tb-lienzo" tabindex="0" role="slider" aria-label="${esc(nombre)}" aria-valuemin="0" aria-valuemax="${n - 1}" aria-valuenow="${n - 1}">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="tb-guias" d="M0 0H100M0 50H100M0 100H100"/>
      ${series.map(s => trazos(s.puntos).map(a => `${solo && !s.antes ? `<path class="tb-area" style="fill:${s.color}" d="${d(a)}L${a.at(-1)[0]} 100L${a[0][0]} 100Z"/>` : ''}<path class="tb-trazo${s.antes ? ' antes' : ''}" style="stroke:${s.color}" d="${d(a)}"/>`).join('')).join('')}</svg>
      <s hidden></s>${series.map(s => `<i style="--c:${s.color}" hidden></i>`).join('')}<div class="tb-globo" hidden></div></div>
    <div class="tb-eje-x" aria-hidden="true">${[0, Math.floor((n - 1) / 2), n - 1].map(i => `<span>${esc(series[0].puntos[i]?.etiqueta)}</span>`).join('')}</div></div>
    ${series.length > 1 ? `<p class="tb-leyenda">${series.map(s => `<span class="${s.antes ? 'antes' : ''}" style="--c:${s.color}">${esc(s.t)}</span>`).join('')}</p>` : ''}`;
  const l = caja.querySelector('.tb-lienzo'), guia = l.querySelector('s'), puntos = [...l.querySelectorAll('i')], globo = l.querySelector('.tb-globo'); let en = n - 1;
  const ve = i => {
    en = Math.max(0, Math.min(n - 1, i)); guia.hidden = globo.hidden = false; guia.style.left = `${x(en)}%`;
    series.forEach((s, k) => { const v = s.puntos[en]?.valor; puntos[k].hidden = v == null; if (v != null) { puntos[k].style.left = `${x(en)}%`; puntos[k].style.top = `${y(v)}%`; } });
    globo.innerHTML = `<b>${esc(series[0].puntos[en]?.etiqueta)}</b>${series.map(s => `<span style="--c:${s.color}">${series.length > 1 ? `${esc(s.t)} ` : ''}<strong>${s.puntos[en]?.valor == null ? 'Sin dato' : formato(s.puntos[en].valor)}</strong></span>`).join('')}`;
    globo.style.left = `${x(en)}%`; globo.style.transform = `translateX(-${x(en)}%)`; l.setAttribute('aria-valuenow', en); l.setAttribute('aria-valuetext', globo.textContent);
  };
  const quita = () => { guia.hidden = globo.hidden = true; puntos.forEach(p => { p.hidden = true; }); };
  const toca = e => { const r = l.getBoundingClientRect(); ve(Math.round((e.clientX - r.left) / r.width * (n - 1))); };
  l.addEventListener('pointermove', toca); l.addEventListener('pointerdown', toca); l.addEventListener('pointerleave', quita); l.addEventListener('pointercancel', quita); l.addEventListener('blur', quita);
  if (alTocar) { l.classList.add('se-toca'); l.addEventListener('click', e => { toca(e); alTocar(en); }); }
  l.addEventListener('keydown', e => { if (alTocar && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); alTocar(en); return; } const k = { ArrowLeft: en - 1, ArrowRight: en + 1, Home: 0, End: n - 1 }[e.key]; if (k != null) { e.preventDefault(); ve(k); } });
}

/* Columnas: datos [{ etiqueta, pie, valor|null, fuerte }]. */
export function columnas(caja, { datos, formato = num, nombre, alTocar = null }) {
  if (!datos.some(p => p.valor != null)) { caja.innerHTML = nada('Todavía no hay datos en este periodo.'); return; }
  const max = Math.max(1, ...datos.map(p => p.valor || 0)), todos = datos.length <= 8, cada = Math.ceil(datos.length / 7), alguno = datos.some(p => p.fuerte);
  caja.innerHTML = `<div class="tb-cols${alguno ? ' con-fuerte' : ''}" role="group" aria-label="${esc(nombre)}">${datos.map((p, i) => `<button type="button" class="${p.fuerte ? 'fuerte' : ''}" aria-label="${esc(p.etiqueta)}: ${p.valor == null ? 'sin dato' : formato(p.valor)}"><span class="tb-col-n${todos ? '' : ' al-tocar'}">${todos ? '' : `${esc(p.etiqueta)}: `}${p.valor == null ? '–' : formato(p.valor)}</span><i style="--h:${(p.valor || 0) / max}"></i><small>${i % cada === 0 || todos ? esc(p.pie) : ''}</small></button>`).join('')}</div>`;
  if (alTocar) caja.querySelectorAll('button').forEach((b, i) => b.addEventListener('click', () => alTocar(i)));
}

/* Dona: partes [{ k, t, valor, color }]. Con alTocar, cada parte filtra. */
export function dona(caja, { partes, centro, sub, elegido = '', alTocar = null, nombre }) {
  const l = partes.filter(p => p.valor > 0), total = l.reduce((s, p) => s + p.valor, 0);
  if (!total) { caja.innerHTML = nada('Todavía no hay datos en este periodo.'); return; }
  const R = 42, C = 2 * Math.PI * R, hueco = l.length > 1 ? 2.4 : 0, tag = alTocar ? 'button type="button"' : 'div'; let va = 0;
  caja.innerHTML = `<div class="tb-dona"><div class="tb-aro"><svg viewBox="0 0 100 100" role="img" aria-label="${esc(nombre)}: ${esc(l.map(p => `${p.t} ${num(p.valor)}`).join(', '))}">${l.map(p => { const largo = p.valor / total * C, s = `<circle data-k="${esc(p.k)}" cx="50" cy="50" r="${R}" class="${elegido && elegido !== p.k ? 'apagado' : ''}" style="stroke:${p.color}" stroke-dasharray="${Math.max(.8, largo - hueco).toFixed(2)} ${C.toFixed(2)}" stroke-dashoffset="${(-va).toFixed(2)}"/>`; va += largo; return s; }).join('')}</svg>
    <div><strong>${esc(centro ?? num(total))}</strong><small>${esc(sub || '')}</small></div></div>
    <div class="tb-partes">${l.map(p => `<${tag} class="tb-parte" data-k="${esc(p.k)}"${alTocar ? ` aria-pressed="${elegido === p.k}"` : ''}><i style="--c:${p.color}"></i><span>${esc(p.t)}</span><b>${num(p.valor)}</b><small>${Math.round(p.valor / total * 100)}%</small></${alTocar ? 'button' : 'div'}>`).join('')}</div></div>`;
  if (alTocar) caja.querySelectorAll('[data-k]').forEach(b => b.addEventListener('click', () => alTocar(b.dataset.k)));
}
/* Las partes de una dona: las 4 mayores con su color y el resto en "Otros". */
export function enPartes(lista) {
  const l = lista.filter(p => p.valor > 0).sort((a, b) => b.valor - a.valor), cabe = l.length > 5 ? 4 : Math.min(l.length, 4), resto = l.slice(cabe);
  return [...l.slice(0, cabe).map((p, i) => ({ ...p, color: COLOR[i] })), ...(resto.length ? [{ k: 'otros', t: resto.length === 1 ? resto[0].t : 'Otros', valor: resto.reduce((s, p) => s + p.valor, 0), color: OTROS }] : [])];
}

/* Cada renglón es un botón cuando hay algo que enseñar. */
const fila = f => f ? 'button type="button" class="tb-f"' : 'div class="tb-f"';
const oye = (caja, f) => { if (f) caja.querySelectorAll('.tb-f').forEach((b, i) => b.addEventListener('click', () => f(i))); };

/* Barras: filas [{ t, valor, texto, nota, alerta }], contra la mayor o contra 100. */
export function barras(caja, { filas, max = null, alTocar = null, vacio = 'Todavía no hay datos en este periodo.' }) {
  if (!filas.length) { caja.innerHTML = nada(vacio); return; }
  const m = max || Math.max(1, ...filas.map(f => f.valor || 0));
  caja.innerHTML = `<ol class="tb-barras">${filas.map(f => `<li class="${f.alerta ? 'alerta' : ''}"><${fila(alTocar)}><span>${esc(f.t)}</span><b>${esc(f.texto ?? num(f.valor))}</b><i aria-hidden="true"><em style="--w:${Math.min(1, (f.valor || 0) / m)}"></em></i>${f.nota ? `<small>${esc(f.nota)}</small>` : ''}</${alTocar ? 'button' : 'div'}></li>`).join('')}</ol>`;
  oye(caja, alTocar);
}

/* Embudo: el ancho es proporcional al primer paso. */
export function embudo(caja, { pasos, vacio, alTocar = null }) {
  const base = pasos[0]?.valor || 0; if (!base) { caja.innerHTML = nada(vacio || 'Todavía no hay datos en este periodo.'); return; }
  caja.innerHTML = `<ol class="tb-embudo">${pasos.map((p, i) => `<li><${fila(alTocar)}><span>${esc(p.t)}</span><i aria-hidden="true"><em style="--w:${Math.min(1, p.valor / base)}"></em></i><b>${num(p.valor)}</b><small>${i ? `${Math.round(p.valor / base * 100)}%` : ''}</small></${alTocar ? 'button' : 'div'}></li>`).join('')}</ol>`;
  oye(caja, alTocar);
}

/* Anillo: cuántos de cuántos. */
export function anillo(caja, { n, de, texto, nota, alTocar }) {
  const R = 42, C = 2 * Math.PI * R, p = de ? n / de : 0;
  caja.innerHTML = `<button type="button" class="tb-dona tb-anillo"><div class="tb-aro"><svg viewBox="0 0 100 100" role="img" aria-label="${n} de ${de} ${esc(texto)}"><circle class="fondo" cx="50" cy="50" r="${R}"/>${n ? `<circle cx="50" cy="50" r="${R}" style="stroke:${COLOR[0]}" stroke-dasharray="${(p * C).toFixed(2)} ${C.toFixed(2)}"/>` : ''}</svg><div><strong>${n}<em> de ${de}</em></strong><small>${esc(texto)}</small></div></div>${nota ? `<p>${nota}</p>` : ''}</button>`;
  caja.firstElementChild.addEventListener('click', alTocar);
}

/* Mosaico: cada cuadro mide lo que vale (squarified). Regresa % de la caja. */
export function acomoda(valores, W = 100, H = 60) {
  const total = valores.reduce((s, v) => s + v, 0); if (!total) return [];
  const a = valores.map(v => v / total * W * H), out = []; let x = 0, y = 0, w = W, h = H, i = 0;
  const peor = (f, lado) => { const s = f.reduce((q, v) => q + v, 0); return Math.max(...f.map(v => Math.max(lado * lado * v / (s * s), s * s / (lado * lado * v)))); };
  while (i < a.length) {
    const lado = Math.min(w, h), f = [a[i++]]; while (i < a.length && peor([...f, a[i]], lado) <= peor(f, lado)) f.push(a[i++]);
    const s = f.reduce((q, v) => q + v, 0), g = s / lado; let va = 0;
    for (const v of f) { const l = v / g; out.push(w >= h ? { x, y: y + va, w: g, h: l } : { x: x + va, y, w: l, h: g }); va += l; }
    if (w >= h) { x += g; w -= g; } else { y += g; h -= g; }
  }
  return out.map(r => ({ x: r.x / W * 100, y: r.y / H * 100, w: r.w / W * 100, h: r.h / H * 100 }));
}
export function mosaico(caja, { datos, nombre, alTocar }) {
  const v = datos.filter(p => p.valor > 0).sort((a, b) => b.valor - a.valor); if (!v.length) { caja.innerHTML = nada('Todavía no hay datos en este periodo.'); return; }
  /* Se juntan en "Otras" las menores hasta que todos los nombres quepan enteros. */
  for (let cabe = Math.min(6, v.length); cabe >= 2 || v.length === 1; cabe--) {
    const resto = v.length > cabe ? v.slice(cabe - 1) : [], l = resto.length ? [...v.slice(0, cabe - 1), { t: `Otras ${resto.length}`, valor: resto.reduce((s, p) => s + p.valor, 0) }] : v, r = acomoda(l.map(p => p.valor), caja.clientWidth || 100, 270), max = Math.max(...l.map(p => p.valor));
    caja.innerHTML = `<div class="tb-mosaico" role="group" aria-label="${esc(nombre)}">${l.map((p, i) => `<button type="button" style="left:${r[i].x}%;top:${r[i].y}%;width:${r[i].w}%;height:${r[i].h}%;--f:${Math.round(55 + 45 * p.valor / max)}%"><b>${esc(p.t)}</b><span>${num(p.valor)}</span></button>`).join('')}</div>`;
    if (cabe <= 2 || [...caja.querySelectorAll('.tb-mosaico>button')].every(e => e.scrollWidth <= e.clientWidth && e.scrollHeight <= e.clientHeight)) { caja.querySelectorAll('.tb-mosaico>button').forEach((b, i) => b.addEventListener('click', () => alTocar(i < cabe - 1 || !resto.length ? [v[i]] : resto))); return; }
  }
}

/* Tabla que se ordena tocando el título de la columna.
 * cols [{ k, t, texto(f), n }]; n = se ordena de mayor a menor. */
const comoIba = new Map(); // el orden que alguien eligió se queda al actualizar
export function tabla(caja, { cols, filas, orden, alReves = false, nombre }) {
  let [k, baja] = comoIba.get(nombre) || [orden || cols[0].k, alReves];
  const pinta = foco => {
    const l = [...filas].sort((a, b) => { const p = a[k], q = b[k]; if (p == null || q == null) return p == null ? (q == null ? 0 : 1) : -1; return (typeof p === 'number' ? p - q : String(p).localeCompare(String(q), 'es')) * (baja ? -1 : 1); });
    caja.innerHTML = `<div class="tb-tabla-caja"><table class="tb-tabla"><caption>${esc(nombre)}</caption><thead><tr>${cols.map(c => `<th scope="col" class="${c.n ? 'n' : ''}" aria-sort="${c.k === k ? (baja ? 'descending' : 'ascending') : 'none'}"><button type="button" data-k="${c.k}">${esc(c.t)}</button></th>`).join('')}</tr></thead>
      <tbody>${l.map(f => `<tr>${cols.map((c, i) => `<${i ? 'td' : 'th scope="row"'} class="${c.n ? 'n' : ''}" data-t="${esc(c.t)}">${c.texto ? c.texto(f) : esc(f[c.k] ?? '–')}</${i ? 'td' : 'th'}>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    caja.querySelectorAll('thead button').forEach(b => { b.onclick = () => { if (b.dataset.k === k) baja = !baja; else { k = b.dataset.k; baja = !!cols.find(c => c.k === k).n; } comoIba.set(nombre, [k, baja]); pinta(k); }; });
    if (foco) caja.querySelector(`thead [data-k="${foco}"]`)?.focus();
  };
  pinta();
}
/* Mini tendencia para una tarjeta: sólo dibujo, el número ya está arriba. */
export function mini(valores, color = COLOR[0]) {
  const v = valores.map((n, i) => [i, n]).filter(p => p[1] != null); if (v.length < 3) return '';
  const max = Math.max(...v.map(p => p[1])), min = Math.min(...v.map(p => p[1])), n = valores.length - 1;
  return `<svg class="tb-mini" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true"><path style="stroke:${color}" d="${v.map(([i, q], j) => `${j ? 'L' : 'M'}${(i / n * 100).toFixed(1)} ${(28 - (q - min) / ((max - min) || 1) * 26).toFixed(1)}`).join('')}"/></svg>`;
}
