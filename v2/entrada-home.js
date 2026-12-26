/* Home vivo (26/12/2026): WhatsApp, próximo entrenamiento, patrocinadores y
   el conteo de toques. Si algo de aquí falla, las puertas siguen igual.

   El conteo (h173) es anónimo de verdad: manda el botón, si es celular o web y
   si había sesión de familia o de staff. Sin nombre, teléfono, id ni cookies.
   Cuenta visitas, no personas. Sólo en el dominio oficial, para que las
   pruebas y las vistas previas no ensucien los números. */
import { clubDeLaLiga, llaveDeLiga } from '/v2/club-publico.js';
import { esDominioPlataforma } from '/v2/plataforma.js';

const API = 'https://pacnegivzgxpanphrnwp.supabase.co', LLAVE = 'sb_publishable_XG-mi_NVeit5BSco9t9AaQ_pk8CU0QG';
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

/* ---- Próximo entrenamiento ---- */
const hora = h => { const [a, m] = h.split(':').map(Number); return `${a % 12 || 12}:${String(m).padStart(2, '0')} ${a < 12 ? 'a.m.' : 'p.m.'}`; };
const junta = l => l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} y ${l.at(-1)}`;
export function textoEntreno(e) {
  if (!e?.dia || !e.bloques?.length) return null;
  const d = new Date(`${e.dia}T12:00:00Z`), dias = Math.round((d - new Date(`${e.hoy}T12:00:00Z`)) / 864e5);
  const f = o => new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', ...o }).format(d);
  return {
    semana: f({ weekday: 'short' }).replace('.', ''), numero: f({ day: 'numeric' }),
    titulo: dias === 0 ? 'Hoy hay entrenamiento' : dias === 1 ? 'Mañana hay entrenamiento' : 'Próximo entrenamiento',
    bloques: e.bloques.map(b => ({ hora: hora(b.hora), categorias: junta(b.categorias) }))
  };
}
function pintaEntreno(e) {
  const a = q('.tc-entreno'), t = textoEntreno(e);
  if (!a) return;
  a.hidden = !t;
  if (!t) return;
  a.querySelector('.tc-dia small').textContent = t.semana;
  a.querySelector('.tc-dia strong').textContent = t.numero;
  a.querySelector('b').textContent = t.titulo;
  a.querySelector('.tc-bloques').replaceChildren(...t.bloques.map(b => {
    const s = document.createElement('span'), h = document.createElement('i');
    h.textContent = b.hora; s.append(h, ` ${b.categorias}`); return s;
  }));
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
    li.append(img); return li;
  });
  if (!items.length) return;
  caja.querySelector('ul').replaceChildren(...items);
  caja.hidden = false;
  // "Los vieron" = la franja estuvo en pantalla, no sólo cargada.
  const ojo = new IntersectionObserver(v => { if (v.some(x => x.isIntersecting)) { ojo.disconnect(); mide('patrocinadores'); } }, { threshold: .5 });
  ojo.observe(caja);
}

async function arranca() {
  if (!q('.tc-puertas') || (!clubDeLaLiga() && esDominioPlataforma())) return;
  // En window y en captura: "Entrar al vestidor" detiene su clic más adelante.
  addEventListener('click', e => {
    const t = e.target.closest?.('.tc-puertas [data-familia], #abreStaff, .tc-social-dot');
    if (!t) return;
    if (t.matches('.tc-whatsapp')) ligaWhatsApp(t);
    mide(t.id === 'abreStaff' ? 'staff' : t.matches('.tc-social-dot') ? 'redes' : EVENTO[t.dataset.familia]);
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
