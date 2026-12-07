import { createClient } from '/v2/supabase-client.js';
import { codigoDeLiga, vistaDeCredencial, iniciales } from '/v2/credencial/verifica.js';

/* Credencial Tanner · la página que abre el QR (01/12/2026, h110).
 *
 * La abre quien escanea la credencial (árbitro, liga, otro club), sin cuenta.
 * El código va después de # y nunca viaja en la URL que ve un servidor web;
 * se manda sólo a la función `credencial`, que responde lo que se puede
 * enseñar. La hora de verificación corre en vivo: una captura vieja no
 * sirve como prueba. */
const supabase = createClient('https://pacnegivzgxpanphrnwp.supabase.co', 'sb_publishable_XG-mi_NVeit5BSco9t9AaQ_pk8CU0QG',
  { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
const card = document.getElementById('crCard');
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hora = () => new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'medium', timeZone: 'America/Mexico_City' }).format(new Date());
const color = (hex, def) => (/^#[0-9a-f]{6}$/i.test(String(hex || '')) ? hex : def);
const ICONO = {
  bien: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
  neutro: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M8.5 12h7"/></svg>',
  mal: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg>',
};

function escudoDe(marca) {
  const ruta = marca?.assets?.mark;
  if (!ruta) return null;
  return `https://pacnegivzgxpanphrnwp.supabase.co/storage/v1/object/public/tanneros-branding/${String(ruta).split('/').map(encodeURIComponent).join('/')}`;
}

function pinta(r) {
  const v = vistaDeCredencial(r);
  const marca = r?.marca || {};
  document.documentElement.style.setProperty('--cr-marca', color(marca?.colors?.primary, '#0b3d4a'));
  const escudo = escudoDe(marca);
  const encabezado = `<header class="cr-club">${escudo ? `<img src="${esc(escudo)}" alt="" class="cr-escudo">` : ''}<div><span class="cr-eyebrow">Credencial Tanner</span><strong>${esc(v.club || 'Club')}</strong></div></header>`;
  const sello = `<div class="cr-sello ${v.tono}">${ICONO[v.tono]}<div><b>${esc(v.titulo)}</b><small>${esc(v.texto)}</small></div></div>`;
  const reloj = `<p class="cr-hora">Verificado <span id="crReloj">${esc(hora())}</span></p>`;
  if (v.estado !== 'activo') {
    card.className = `cr-card ${v.tono}`;
    card.innerHTML = encabezado + sello + reloj;
  } else {
    const foto = v.foto ? `<img src="${esc(v.foto)}" alt="Foto de ${esc(v.nombre)}" class="cr-foto">` : `<div class="cr-foto cr-sin-foto" aria-hidden="true">${esc(iniciales(v.nombre))}</div>`;
    const dato = (et, val) => (val ? `<div><small>${esc(et)}</small><b>${esc(val)}</b></div>` : '');
    card.className = 'cr-card bien';
    card.innerHTML = encabezado + `<div class="cr-quien">${foto}<h1>${esc(v.nombre)}</h1></div>` + sello +
      `<div class="cr-datos">${dato('Categoría', v.categoria)}${dato('Dorsal', v.dorsal)}${dato('Folio', v.folio)}</div>` + reloj;
  }
  setInterval(() => { const el = document.getElementById('crReloj'); if (el) el.textContent = hora(); }, 1000);
}

(async () => {
  const token = codigoDeLiga(location.hash);
  if (!token) { pinta({ estado: 'no_valida' }); return; }
  try {
    const { data, error } = await supabase.functions.invoke('credencial', { body: { token } });
    if (error) throw error;
    pinta(data);
  } catch (_) {
    card.className = 'cr-card neutro';
    card.innerHTML = '<p class="cr-muted">No pudimos verificar la credencial. Revisa tu conexión e intenta de nuevo.</p>';
  }
})();
