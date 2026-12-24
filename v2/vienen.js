/* Vienen a su primera clase (h164, 24/12/2026). Presidencia: "que vean las
   fotos para que vean quién va a venir a su clase". Sale en Inicio: al profe,
   los de su categoría; a Presidencia y Dirección deportiva, todos. Quién ve
   qué lo decide el servidor (v2_upcoming_trials). Si no viene nadie, no sale. */
import { getSignedPhotoUrls } from '/v2/photo-cache.js';
import { edadEnAnios } from '/v2/categoria-edad.js';
const BUCKET = 'tanneros-prospect-photos';
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const TIPO = { player: 'Jugador', goalkeeper: 'Portero' }, PIE = { right: 'Derecha', left: 'Izquierda', both: 'Ambas' };
const enLeon = d => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);

export function cuando(dia, ahora = new Date()) {
  if (!dia) return 'Falta elegir día';
  if (dia === enLeon(ahora)) return 'Hoy';
  if (dia === enLeon(new Date(ahora.getTime() + 864e5))) return 'Mañana';
  const t = new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'short' }).format(new Date(`${dia}T12:00:00Z`)).replace(',', '').replace('.', '');
  return t[0].toUpperCase() + t.slice(1);
}
const nombre = n => [n.firstName, n.lastName].filter(Boolean).join(' ').trim();
const inicial = n => esc((String(n.firstName || '?').trim()[0] || '?').toUpperCase());
const edad = n => { const e = edadEnAnios(n.birthDate); return e == null ? '' : `${e} ${e === 1 ? 'año' : 'años'}`; };

export async function pintaVienen({ supabase, rpc, ctx, puedeFichajes = false }) {
  const lista = await rpc('v2_upcoming_trials', { organization_id: ctx.organization_id });
  document.getElementById('vienen')?.remove();
  if (!Array.isArray(lista) || !lista.length) return;
  const ancla = document.getElementById('hoyEntrenas') || document.querySelector('.tos-welcome') || document.getElementById('miSemana');
  if (!ancla) return;
  const box = document.createElement('section');
  box.id = 'vienen'; box.className = 'vn'; box.setAttribute('aria-labelledby', 'vnTitulo');
  box.innerHTML = `<header class="vn-cab"><h2 id="vnTitulo">Vienen a su primera clase</h2><span>${lista.length} ${lista.length === 1 ? 'niño' : 'niños'}</span></header>
    <div class="vn-riel">${lista.map((n, i) => `<button type="button" class="vn-ficha" data-vn="${i}">
      <span class="vn-foto">${inicial(n)}</span>
      <b class="vn-dia${n.confirmed ? ' ok' : ''}">${esc(cuando(n.classOn))}</b>
      <strong>${esc(nombre(n))}</strong><small>${esc([n.category || n.interest, edad(n)].filter(Boolean).join(' · '))}</small></button>`).join('')}</div>`;
  if (ancla.id === 'miSemana') ancla.before(box); else ancla.after(box);
  const pon = (el, url, n) => { if (el && url) el.innerHTML = `<img src="${esc(url)}" alt="Foto de ${esc(nombre(n))}">`; };
  box.addEventListener('click', e => {
    const b = e.target.closest('[data-vn]'); if (!b) return;
    const n = lista[+b.dataset.vn], d = document.createElement('dialog');
    d.className = 'vn-dialogo'; d.setAttribute('aria-label', nombre(n));
    const filas = [['Viene', cuando(n.classOn) + (n.classOn ? (n.confirmed ? ' · confirmado' : ' · por confirmar') : '')], ['Categoría', n.category || n.interest],
      // Pidió un grupo que hoy no existe (T8): se dice, para que nadie se confunda.
      ['La familia pidió', n.interest && n.interest !== n.category ? n.interest : ''], ['Edad', edad(n)], ['Juega de', TIPO[n.type]], ['Pierna', PIE[n.foot]]].filter(f => f[1]);
    d.innerHTML = `<div class="vn-grande">${b.querySelector('.vn-foto').innerHTML}</div><h3>${esc(nombre(n))}</h3>
      <dl>${filas.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
      <div class="vn-pie">${puedeFichajes ? '<a href="/prospectos/">Abrir Fichajes</a>' : ''}<button type="button">Cerrar</button></div>`;
    document.body.append(d); d.showModal();
    d.addEventListener('close', () => d.remove());
    d.addEventListener('click', x => { if (x.target === d || x.target.closest('.vn-pie button')) d.close(); });
    if (n.photoPath) getSignedPhotoUrls(supabase, BUCKET, [n.photoPath]).then(u => pon(d.querySelector('.vn-grande'), u[n.photoPath], n)).catch(() => {});
  });
  if (location.hash === '#vienen') box.scrollIntoView({ block: 'center' });
  const rutas = lista.map(n => n.photoThumbPath || n.photoPath).filter(Boolean);
  if (!rutas.length) return;
  const urls = await getSignedPhotoUrls(supabase, BUCKET, rutas).catch(() => ({}));
  lista.forEach((n, i) => pon(box.querySelector(`[data-vn="${i}"] .vn-foto`), urls[n.photoThumbPath || n.photoPath], n));
}
