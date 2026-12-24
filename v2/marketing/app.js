/* MARKETING · RESUMEN (24/12/2026).
 * Presidencia: "en el menú dice patrocinadores, no dice marketing... más bien
 * es entrar al área de marketing y ahí tiene patrocinadores, ideas y así".
 * Un vistazo a las tres pantallas del área. Cada tarjeta carga sola: si una
 * falla, las demás se ven. Los permisos los revisa la base, igual que siempre. */
import { bootstrapProtectedShell, moduleAccess, rpc, $ } from '/v2/shell.js';
import { nombreCorto } from '/v2/club.js';
import { hoyMexico, rango } from '/v2/metricas/metricas.js';
import { textoFecha, equipoDeIdeas } from '/v2/ideas/ideas.js';
import { ponArte, saludo } from '/v2/ideas/hero.js';
import { resumenIdeas, resumenMarcas, resumenRedes } from '/v2/marketing/marketing.js';

const boot = await bootstrapProtectedShell({ active: 'marketing', title: 'Marketing' });
if (!boot) throw new Error('No access');
const org = boot.ctx.organization_id, hoy = hoyMexico(), r = rango(28, hoy), veRedes = moduleAccess(boot.navigation, 'metricas');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = n => new Intl.NumberFormat('es-MX').format(Math.round(n));
const cifra = (n, t) => `<div><strong>${num(n)}</strong><span>${t}</span></div>`;
const renglon = (href, titulo, detalle) => `<li><a href="${esc(href)}"><span><strong>${esc(titulo)}</strong><small>${esc(detalle)}</small></span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></a></li>`;
const nota = t => `<p class="mk-gris">${t}</p>`;

function pintaIdeas(d) {
  const x = resumenIdeas(d?.ideas, d?.me), g = equipoDeIdeas(d?.people), corto = id => [...g.equipo, ...g.otros].find(p => p.id === id)?.corto || '';
  $('mkHola').textContent = saludo(boot.ctx.display_name, x.mias);
  $('mkHolaSub').textContent = x.mias ? `${x.primera.title} · ${textoFecha(x.primera.dueDate, hoy).toLowerCase()}` : 'Toma una idea y hazla tuya.';
  $('mkIr').textContent = x.mias ? 'Ver lo mío' : 'Ver ideas'; $('mkIr').href = x.mias ? '/ideas/' : '/ideas/?ver=ideas';
  $('mkIdeas').innerHTML = `<div class="mk-cifras">${cifra(x.libres, 'sin dueño')}${cifra(x.marcha, 'en marcha')}${cifra(x.hechas, x.hechas === 1 ? 'hecha' : 'hechas')}</div>`
    + (x.primeras.length ? `<ul>${x.primeras.map(i => renglon(`/ideas/?idea=${encodeURIComponent(i.id)}`, i.title,
      i.ownerId ? `${corto(i.ownerId) || i.ownerName || ''} · ${textoFecha(i.dueDate, hoy).toLowerCase()}` : 'Sin dueño')).join('')}</ul>` : nota('Todavía no hay ideas. Propón la primera.'));
}
function pintaMarcas(d) {
  const x = resumenMarcas(d, hoy);
  $('mkMarcas').innerHTML = `<div class="mk-cifras">${cifra(x.conNosotros, x.conNosotros === 1 ? 'marca activa' : 'marcas activas')}${cifra(x.porAtender, 'por atender')}</div>`
    + (x.primeras.length ? `<ul>${x.primeras.map(a => renglon('/patrocinadores/?vista=marcas', a.marca, a.texto)).join('')}</ul>` : nota('Todo al día con las marcas.'));
}
function pintaRedes(d) {
  const x = resumenRedes(d, r), NOMBRE = { club: nombreCorto(boot.ctx), tcp: 'TCP' };
  $('mkRedes').innerHTML = x.length ? `<div class="mk-redes">${x.map(n => `<div><span>${esc(NOMBRE[n.k])}</span><strong>${n.total == null ? 'Sin dato' : num(n.total)}</strong>
    ${n.redes.map(z => `<small>${esc(z.t)} ${num(z.valor)}${z.diferencia == null ? '' : z.diferencia === 0 ? ' · igual' : ` · ${z.diferencia > 0 ? '+' : '−'}${num(Math.abs(z.diferencia))}`}</small>`).join('')}</div>`).join('')}</div>`
    : nota('Todavía no hay redes conectadas.');
}
const pon = (el, promesa, pinta) => promesa.then(pinta).catch(e => { console.error(e); $(el).innerHTML = nota('No se pudo cargar. Jala hacia abajo para intentar de nuevo.'); });
const carga = () => Promise.all([
  pon('mkIdeas', rpc('v2_ideas', { organization_id: org }), pintaIdeas),
  pon('mkMarcas', rpc('v2_sponsor_admin', { organization_id: org }), pintaMarcas),
  veRedes ? pon('mkRedes', rpc('v2_bi_serie', { organization_id: org, desde: r.antesDesde, hasta: r.hoy }), pintaRedes) : null
]);
$('mkRedesCarta').hidden = !veRedes;
window.tosAlActualizar = carga; ponArte();
await carga();
