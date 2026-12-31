/* Centro de ayuda (30/12/2026): tarjetas tipo iOS sobre v2/ayuda/manuales.js.
   Público y sin sesión: se puede mandar por WhatsApp a quien sea del club. */
import { PRIMEROS_PASOS, POR_PUESTO, POR_MODULO } from '/v2/ayuda/manuales.js';

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cuerpo = document.getElementById('ayCuerpo');
const buscar = document.getElementById('ayBuscar');
const sinAcentos = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
let tab = new URLSearchParams(location.search).get('ver') || 'pasos';

const ir = href => href ? `<a class="ay-ir" href="${esc(href)}">Abrir</a>` : '';
const lista = pasos => `<ol class="ay-pasos">${pasos.map(p => `<li>${esc(p)}</li>`).join('')}</ol>`;
const tarjetas = {
  pasos: () => PRIMEROS_PASOS.map((p, i) => ({ texto: p.t + ' ' + p.d, html: `<article class="ay-card"><span class="ay-num">${i + 1}</span><div><h2>${esc(p.t)}</h2><p>${esc(p.d)}</p>${ir(p.ir)}</div></article>` })),
  puestos: () => POR_PUESTO.map(p => ({ texto: p.t + ' ' + p.d + ' ' + p.pasos.join(' '), html: `<article class="ay-card" id="${esc(p.code)}"><div><h2>${esc(p.t)}</h2><p>${esc(p.d)}</p>${lista(p.pasos)}</div></article>` })),
  modulos: () => Object.entries(POR_MODULO).map(([k, m]) => ({ texto: m.t + ' ' + m.d + ' ' + m.pasos.join(' '), html: `<article class="ay-card" id="${esc(k)}"><div><h2>${esc(m.t)}</h2><p>${esc(m.d)}</p>${lista(m.pasos)}${ir(m.ir)}</div></article>` }))
};

function pinta() {
  for (const b of document.querySelectorAll('[data-tab]')) b.setAttribute('aria-selected', String(b.dataset.tab === tab));
  const q = sinAcentos(buscar.value.trim());
  const todas = q ? Object.values(tarjetas).flatMap(f => f()) : tarjetas[tab]();
  // Cada palabra cuenta por separado: "cobrar cuota" encuentra "Cobra la cuota".
  const palabras = q.split(/\s+/).filter(Boolean);
  const vistas = q ? todas.filter(t => { const x = sinAcentos(t.texto); return palabras.every(w => x.includes(w)); }) : todas;
  cuerpo.innerHTML = vistas.length ? vistas.map(t => t.html).join('') : '<p class="ay-nada">No encontramos eso. Prueba con otra palabra.</p>';
}
document.querySelector('.ay-tabs').addEventListener('click', e => {
  const b = e.target.closest('[data-tab]'); if (!b) return;
  tab = b.dataset.tab; buscar.value = ''; history.replaceState(null, '', '?ver=' + tab); pinta();
});
buscar.addEventListener('input', pinta);
if (!tarjetas[tab]) tab = 'pasos';
pinta();
if (location.hash) document.querySelector(location.hash)?.scrollIntoView();
