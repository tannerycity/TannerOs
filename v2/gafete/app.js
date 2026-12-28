import { createClient } from '/v2/supabase-client.js';
import { codigoDeLiga, ligaDeGafete, vistaDeGafete } from '/v2/gafete/verifica.js';

/* Gafete de estacionamiento · la página que abre el QR (09/12/2026, h117).
 * Sin cuenta. El código va después de # y nunca viaja en la URL que ve un
 * servidor web. La hora corre en vivo: una captura vieja no sirve. */
const supabase = createClient('https://pacnegivzgxpanphrnwp.supabase.co', 'sb_publishable_XG-mi_NVeit5BSco9t9AaQ_pk8CU0QG',
  { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
const card = document.getElementById('crCard');
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hora = () => new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'medium', timeZone: 'America/Mexico_City' }).format(new Date());
const color = (hex, def) => (/^#[0-9a-f]{6}$/i.test(String(hex || '')) ? hex : def);
const fecha = (d) => new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${d}T12:00:00`)).replace('.', '');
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
  const v = vistaDeGafete(r);
  const marca = r?.marca || {};
  document.documentElement.style.setProperty('--cr-marca', color(marca?.colors?.primary, '#0b3d4a'));
  const escudo = escudoDe(marca);
  const encabezado = `<header class="cr-club">${escudo ? `<img src="${esc(escudo)}" alt="" class="cr-escudo">` : ''}<div><span class="cr-eyebrow">${v.muestra ? 'Pase de muestra' : 'Gafete de estacionamiento'}</span><strong>${esc(v.club || 'Club')}</strong></div></header>`;
  const sello = `<div class="cr-sello ${v.tono}">${ICONO[v.tono]}<div><b>${esc(v.titulo)}</b><small>${esc(v.texto)}</small></div></div>`;
  const reloj = `<p class="cr-hora">Verificado <span id="crReloj">${esc(hora())}</span></p>`;
  card.className = `cr-card ${v.tono}`;
  if (v.muestra) {
    const cuando = (d) => new Intl.DateTimeFormat('es-MX', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${d}T12:00:00Z`)).replace(/[.,]/g, '');
    card.innerHTML = encabezado + `<div class="gf-placas" aria-label="Placas">${esc(v.placas)}</div>${v.vehiculo ? `<p class="gf-auto">${esc(v.vehiculo)}</p>` : ''}` + sello + '<div class="gf-qr" id="gfQr"></div>'
      + (v.dias.length ? `<ul class="gf-dias">${v.dias.map((d) => `<li${d.usado ? ' class="usado"' : ''}><b>${esc(cuando(d.dia))}</b><small>${d.usado ? 'Usado' : 'Gratis'}</small></li>`).join('')}</ul>` : `<p class="gf-auto">Vale ${v.total} días. Empieza el primer día que venga a entrenar.</p>`) + reloj;
    // El QR se enseña desde aquí: así la familia no tiene que buscar otra pantalla.
    if (v.estado !== 'muestra_terminada') Promise.all([import('/v2/familias/gafete.js'), import('/vendor/qrcode.mjs')])
      .then(([{ qrSvg }, { default: qrcode }]) => { document.getElementById('gfQr').innerHTML = qrSvg(qrcode, ligaDeGafete(location.origin, codigoDeLiga(location.hash))); }).catch(() => {});
  }
  else if (!v.placas && !v.folio) { card.innerHTML = encabezado + sello + reloj; }
  else {
    const dato = (et, val) => (val ? `<div><small>${esc(et)}</small><b>${esc(val)}</b></div>` : '');
    card.innerHTML = encabezado + `<div class="gf-placas" aria-label="Placas">${esc(v.placas || 'Sin placas')}</div>${v.vehiculo ? `<p class="gf-auto">${esc(v.vehiculo)}</p>` : ''}` + sello
      + `<div class="cr-datos">${dato('Folio', v.folio)}${dato('Temporada', v.temporada)}${dato('Vence', v.vence && fecha(v.vence))}${v.cortesia ? dato('Tipo', 'Cortesía') : ''}</div>` + reloj;
  }
  setInterval(() => { const el = document.getElementById('crReloj'); if (el) el.textContent = hora(); }, 1000);
}
(async () => {
  const token = codigoDeLiga(location.hash);
  if (!token) { pinta({ estado: 'no_valido' }); return; }
  try {
    const { data, error } = await supabase.rpc('v2_public_gafete', { token });
    if (error) throw error;
    pinta(data);
  } catch (_) {
    card.className = 'cr-card neutro';
    card.innerHTML = '<p class="cr-muted">No pudimos verificar el gafete. Revisa tu conexión e intenta de nuevo.</p>';
  }
})();
