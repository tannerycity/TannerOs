/* Home vivo (26/12/2026): WhatsApp, próximo entrenamiento, patrocinadores y
   el conteo de toques. Si algo de aquí falla, las puertas siguen igual.

   El conteo (h173) es anónimo de verdad: manda el botón, si es celular o web y
   si había sesión de familia o de staff. Sin nombre, teléfono, id ni cookies.
   Cuenta visitas, no personas. Sólo en el dominio oficial, para que las
   pruebas y las vistas previas no ensucien los números. */
import { SUPABASE_LLAVE, SUPABASE_URL } from './config-supabase.js';
import { clubDeLaLiga, llaveDeLiga } from '/v2/club-publico.js';
import { esDominioPlataforma } from '/v2/plataforma.js';
import { origenAqui } from '/v2/toques-publicos.js';
import { pintaEntreno } from '/v2/entrada-entreno.js';

const API = SUPABASE_URL, LLAVE = SUPABASE_LLAVE;
const HOST = 'app.tannerycity.com';
const q = s => document.querySelector(s);
const pide = (ruta, cuerpo, extra = {}) => fetch(`${API}${ruta}`, { method: 'POST', headers: { 'content-type': 'application/json', apikey: LLAVE, authorization: `Bearer ${LLAVE}` }, body: JSON.stringify(cuerpo), ...extra });

const quien = () => q('.tc-puertas')?.dataset.sesion || 'sin_sesion';
const seMide = () => (location.hostname === HOST && !navigator.webdriver && !/bot|crawl|spider|preview/i.test(navigator.userAgent)) || window.__tosHomePrueba === true;
export function mide(evento) {
  if (!seMide()) return;
  // keepalive: el conteo sale aunque el toque cambie de página.
  try { pide('/rest/v1/rpc/v2_public_home_toque', { club_key: llaveDeLiga(), evento, aparato: matchMedia('(max-width:767px)').matches ? 'celular' : 'web', quien: quien() }, { keepalive: true }).catch(() => {}); } catch { /* contar nunca estorba */ }
}
const EVENTO = { portal: 'familias', registro: 'inscribir', calendario: 'calendario', tienda: 'tienda', centro: 'reglamento', trabaja: 'trabaja', whatsapp: 'whatsapp', entreno: 'entreno' };

/* ---- WhatsApp: el mensaje depende de quién escribe ---- */
export function mensajeWhatsApp(tipo) {
  return tipo === 'familia' ? 'Hola, soy papá/mamá del club y tengo una duda.' : 'Hola, quiero información para inscribir a mi hijo.';
}
function ligaWhatsApp(a) {
  if (a?.dataset.numero) a.href = `https://wa.me/${a.dataset.numero}?text=${encodeURIComponent(mensajeWhatsApp(quien()))}`;
}

/* ---- Patrocinadores: convenio vigente y logo. Si no hay, no se ve nada. ---- */
async function pintaPatrocinadores(lista) {
  const caja = q('.tc-apoyo');
  if (!caja || !lista?.length) return;
  const r = await pide('/storage/v1/object/sign/tanneros-private', { expiresIn: 3600, paths: lista.map(p => p.logo) });
  if (!r.ok) return;
  const ligas = new Map((await r.json()).filter(x => x.signedURL).map(x => [x.path, `${API}/storage/v1${x.signedURL}`]));
  const items = lista.filter(p => ligas.has(p.logo)).map(p => {
    const li = document.createElement('li'), img = document.createElement('img');
    img.src = ligas.get(p.logo); img.alt = p.nombre; img.decoding = 'async';
    img.addEventListener('error', () => { li.remove(); if (!caja.querySelector('li')) caja.hidden = true; });
    // Con página o Instagram, el logo abre su sitio; sin liga, sólo se ve.
    if (/^https:\/\//.test(p.web || '')) {
      const a = document.createElement('a');
      a.href = p.web; a.target = '_blank'; a.rel = 'noopener sponsored'; a.dataset.marca = p.id; a.append(img); li.append(a);
    } else li.append(img);
    return li;
  });
  if (!items.length) return;
  caja.querySelector('ul').replaceChildren(...items);
  caja.hidden = false;
  // "Los vieron" = la franja estuvo en pantalla, no sólo cargada.
  const ojo = new IntersectionObserver(v => { if (v.some(x => x.isIntersecting)) { ojo.disconnect(); mide('patrocinadores'); } }, { threshold: .5 });
  ojo.observe(caja);
}

/* Quien llegó a Home desde Instagram y toca Inscribir sigue contando como
   Instagram: el origen viaja en la liga, no en el teléfono. */
function conOrigen(a) {
  const o = origenAqui(); if (['directo', 'home', 'otro'].includes(o)) return;
  const u = new URL(a.getAttribute('href'), location.origin); u.searchParams.set('utm_source', o); a.setAttribute('href', u.pathname + u.search + u.hash);
}

async function arranca() {
  if (!q('.tc-puertas') || (!clubDeLaLiga() && esDominioPlataforma())) return;
  // En window y en captura: "Entrar al vestidor" detiene su clic más adelante.
  addEventListener('click', e => {
    const t = e.target.closest?.('.tc-puertas [data-familia], #abreStaff, .tc-social-dot, .tc-apoyo [data-marca]');
    if (!t) return;
    if (t.matches('.tc-whatsapp')) ligaWhatsApp(t);
    if (['registro', 'tienda'].includes(t.dataset.familia)) conOrigen(t);
    mide(t.dataset.marca ? `marca:${t.dataset.marca}` : t.id === 'abreStaff' ? 'staff' : t.matches('.tc-social-dot') ? 'redes' : EVENTO[t.dataset.familia]);
  }, true);
  if (!q('.tc-entrada.ver-staff')) mide('visita');
  try {
    const r = await pide('/rest/v1/rpc/v2_public_home', { club_key: llaveDeLiga() });
    if (!r.ok) return;
    const d = await r.json();
    pintaEntreno(d?.entreno);
    await pintaPatrocinadores(d?.patrocinadores);
  } catch { /* sin señal: Home se queda con sus puertas */ }
}
if (typeof document !== 'undefined') arranca();
