/* CONTEO ANÓNIMO DEL REGISTRO Y LA TIENDA (26/12/2026, h177).
   Presidencia lo pidió para saber dónde se salen los papás y qué se ve y no se
   compra. Mismas reglas que Home (v2/entrada-home.js): totales, no personas.
   Viaja el nombre del campo que se llenó, NUNCA lo que dice; de qué red llegó;
   y si es celular o web. Sin id, IP, huella ni cookies. */
import { SUPABASE_LLAVE, SUPABASE_URL } from './config-supabase.js';
import { llaveDeLiga } from './club-publico.js';

const API = SUPABASE_URL, LLAVE = SUPABASE_LLAVE;
const HOST = 'app.tannerycity.com';
const DE_LIGA = { instagram: 'instagram', ig: 'instagram', facebook: 'facebook', fb: 'facebook', meta: 'facebook', tiktok: 'tiktok', whatsapp: 'whatsapp', wa: 'whatsapp', google: 'google',
  qr: 'qr', lona: 'qr', volante: 'qr', cartel: 'qr', patrocinador: 'patrocinador', marca: 'patrocinador', home: 'home', sitio: 'sitio' };

/* De dónde llegó: manda la liga (utm_source); si no trae, la página anterior o la app donde se abrió. */
export function origenDe({ search = '', referrer = '', userAgent = '', host = HOST } = {}) {
  const q = new URLSearchParams(search), u = (q.get('utm_source') || '').trim().toLowerCase();
  if (u) return DE_LIGA[u] || 'otro';
  if (q.has('gclid')) return 'google';
  let r = ''; try { r = new URL(referrer).hostname.toLowerCase(); } catch { /* sin página anterior */ }
  if (/(^|\.)instagram\.com$/.test(r) || /Instagram/.test(userAgent)) return 'instagram';
  if (/(^|\.)(facebook\.com|fb\.com|fb\.me)$/.test(r) || /FBAN|FBAV/.test(userAgent) || q.has('fbclid')) return 'facebook';
  if (/(^|\.)tiktok\.com$/.test(r) || /TikTok|musical_ly/i.test(userAgent)) return 'tiktok';
  if (/(^|\.)(whatsapp\.com|wa\.me)$/.test(r)) return 'whatsapp';
  if (/(^|\.)google\.[a-z.]+$/.test(r)) return 'google';
  if (r && r === host) return 'home';
  if (/(^|\.)tannerycity\.com$/.test(r)) return 'sitio';
  return r ? 'otro' : 'directo';
}
export const origenAqui = () => origenDe({ search: location.search, referrer: document.referrer, userAgent: navigator.userAgent, host: location.hostname });

const seMide = () => (location.hostname === HOST && !navigator.webdriver && !/bot|crawl|spider|preview/i.test(navigator.userAgent)) || window.__tosToquesPrueba === true;
/* Un contador por página: cada evento sale una sola vez por visita. */
export function contador(lugar) {
  const ya = new Set(); let origen = null;
  return (...eventos) => {
    try {
      const van = eventos.filter(e => e && !ya.has(e)); van.forEach(e => ya.add(e));
      if (!van.length || !seMide()) return;
      origen ||= origenAqui();
      const aparato = matchMedia('(max-width:767px)').matches ? 'celular' : 'web';
      for (let i = 0; i < van.length; i += 20) fetch(`${API}/rest/v1/rpc/v2_public_toque`, { method: 'POST', keepalive: true,
        headers: { 'content-type': 'application/json', apikey: LLAVE, authorization: `Bearer ${LLAVE}` },
        body: JSON.stringify({ club_key: llaveDeLiga(), lugar, eventos: van.slice(i, i + 20), origen, aparato }) }).catch(() => {});
    } catch { /* contar nunca estorba */ }
  };
}

/* ---- Registro: qué campos se van llenando ---- */
const CAMPO = { registrationType: 'tipo', firstName: 'nombre', lastName: 'apellidos', birthDate: 'nacimiento', sex: 'sexo', purpose: 'motivo', dominantFoot: 'pierna', school: 'escuela',
  guardian: 'tutor', phone: 'telefono', source: 'conocio', regDataConsent: 'aviso' };
export const CAMPOS = Object.freeze(['foto', 'tipo', 'nombre', 'apellidos', 'nacimiento', 'sexo', 'motivo', 'pierna', 'escuela', 'dia', 'tutor', 'telefono', 'conocio', 'aviso']);
export function mideRegistro(form, { hayFoto = () => false } = {}) {
  const cuenta = contador('registro');
  const listos = () => {
    const el = id => form.querySelector(`#${id}`), v = Object.entries(CAMPO).filter(([id]) => { const e = el(id); return e && (e.type === 'checkbox' ? e.checked : id === 'phone' ? e.value.replace(/\D/g, '').length >= 10 : Boolean(e.value.trim()) && e.checkValidity()); }).map(([, k]) => k);
    if (hayFoto()) v.push('foto');
    // En visoría no se pregunta el día: no es un paso que se haya quedado a medias.
    const dia = el('primeraClase');
    if (form.querySelector('[name="primeraClase"]:checked') || (v.includes('tutor') && (!dia || dia.classList.contains('hidden')))) v.push('dia');
    return new Set(v);
  };
  const revisa = () => setTimeout(() => cuenta(...[...listos()].map(k => `campo:${k}`)), 60);
  form.addEventListener('input', e => { if (e.isTrusted) cuenta('empezo'); });
  form.addEventListener('change', e => { if (e.isTrusted) cuenta('empezo'); revisa(); });
  cuenta('abrio');
  return {
    intento: () => { const l = listos(); cuenta('empezo', 'intento', ...[...l].map(k => `campo:${k}`), ...CAMPOS.filter(k => !l.has(k)).map(k => `falta:${k}`)); },
    termino: () => cuenta('termino'), fallo: () => cuenta('fallo')
  };
}

/* ---- Tienda: los mismos momentos que ya se mandan con permiso a Meta y Google (v2/medicion.js) ---- */
export const EVENTO_TIENDA = Object.freeze({ ver: null, agregar: 'agrego', pagar: 'pagar', compra: 'pidio' });
export function eventosDeTienda(evento, datos = {}) {
  if (!(evento in EVENTO_TIENDA)) return [];
  const base = EVENTO_TIENDA[evento], ids = [...new Set((datos.items || []).map(i => String(i.id)))].filter(i => /^[pk]:[0-9a-f-]{36}$/.test(i));
  return [base, ...(evento === 'pagar' ? [] : ids.map(i => `${base || 'ver'}:${i}`))].filter(Boolean);
}
export function mideTienda() {
  const cuenta = contador('tienda');
  // Quien sólo rastrea un pedido o ve su recibo no vino a comprar.
  if (!/^#\/(recibo|rastreo|rastrear|mis-pedidos|embajador)/.test(location.hash)) cuenta('abrio');
  return (evento, datos) => cuenta(...eventosDeTienda(evento, datos));
}
