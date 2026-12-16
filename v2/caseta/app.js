import { createClient } from '/v2/supabase-client.js';
import { codigoDeLiga, limpiaPlaca, vistaDeCaseta } from '/v2/caseta/verifica.js';

/* Link de la caseta (16/12/2026, h131). Pedido de Mich: que el de la caseta, sin
 * saber de tecnología, vea si un auto puede entrar, siempre al día.
 *
 * Sin cuenta: la llave va después de # y nunca viaja en la URL que ve un
 * servidor. Escribe la placa → un color en grande → «Siguiente auto». La
 * respuesta se limpia sola a los 15 segundos para el que sigue. */
const supabase = createClient('https://pacnegivzgxpanphrnwp.supabase.co', 'sb_publishable_XG-mi_NVeit5BSco9t9AaQ_pk8CU0QG',
  { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
const $ = (id) => document.getElementById(id);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const color = (hex, def) => (/^#[0-9a-f]{6}$/i.test(String(hex || '')) ? hex : def);
const hora = (d = new Date()) => new Intl.DateTimeFormat('es-MX', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Mexico_City' }).format(d);
const fecha = (d) => new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short' }).format(new Date(`${d}T12:00:00`)).replace('.', '');
const ICONO = {
  bien: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
  aviso: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 7v6"/><path d="M12 17h.01"/></svg>',
  mal: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg>',
  neutro: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M8.5 12h7"/></svg>',
};
const ESPERA = 15;
const token = codigoDeLiga(location.hash);
const historial = [];
let reloj = null, enviando = false;

function escudoDe(marca) {
  const ruta = marca?.assets?.mark;
  if (!ruta) return null;
  return `https://pacnegivzgxpanphrnwp.supabase.co/storage/v1/object/public/tanneros-branding/${String(ruta).split('/').map(encodeURIComponent).join('/')}`;
}
function club(r) {
  const marca = r?.marca || {};
  document.documentElement.style.setProperty('--cs-marca', color(marca?.colors?.primary, '#184159'));
  $('csClub').textContent = r?.club || 'Club';
  const escudo = escudoDe(marca);
  if (escudo) { $('csEscudo').src = escudo; $('csEscudo').hidden = false; }
}
const placaDibujo = (v, tipo) => `<span class="cs-placa" data-t="${tipo === 'vip' ? 'vip' : 'tanner'}"><i>${tipo === 'vip' ? 'VIP' : tipo ? 'TANNER PASS' : 'PLACA'}</i><b>${esc(v || '—')}</b></span>`;

function cerrado(v) {
  $('csForm').hidden = true; $('csHist').hidden = true;
  $('csRes').hidden = false;
  $('csRes').dataset.tono = v.tono;
  $('csRes').innerHTML = `<span class="cs-ico">${ICONO[v.tono]}</span><h2>${esc(v.titulo)}</h2><p>${esc(v.texto)}</p>`;
}

function pintaHistorial() {
  $('csHist').innerHTML = historial.length
    ? `<h3>Últimas placas</h3><ol>${historial.map((h) => `<li data-tono="${h.tono}"><span>${ICONO[h.tono]}</span><b>${esc(h.placa)}</b><small>${esc(h.titulo)} · ${esc(h.hora)}</small></li>`).join('')}</ol>`
    : '';
}

function siguiente() {
  clearInterval(reloj);
  $('csRes').hidden = true; $('csRes').innerHTML = '';
  $('csForm').hidden = false;
  $('csPlaca').value = ''; boton();
  $('csPlaca').focus();
}

function resultado(v) {
  clearInterval(reloj);
  const extra = v.estado === 'puede_entrar'
    ? [v.vehiculo, v.folio && `Folio ${v.folio}`, v.vence && `vence ${fecha(v.vence)}`].filter(Boolean).join(' · ')
    : '';
  const conPlaca = ['puede_entrar', 'falta_pagar', 'sin_gafete'].includes(v.estado);
  $('csForm').hidden = true;
  $('csRes').hidden = false;
  $('csRes').dataset.tono = v.tono;
  $('csRes').innerHTML = `<span class="cs-ico">${ICONO[v.tono]}</span><h2>${esc(v.titulo)}</h2>${conPlaca ? placaDibujo(v.placas, v.estado === 'puede_entrar' ? v.tipo : null) : ''}<p>${esc(v.texto)}</p>${extra ? `<small class="cs-extra">${esc(extra)}</small>` : ''}<button id="csOtra" class="cs-btn" type="button">Siguiente auto</button><div class="cs-timer" aria-hidden="true"><span></span></div>`;
  $('csOtra').addEventListener('click', siguiente);
  $('csOtra').focus();
  if (conPlaca) {
    historial.unshift({ placa: v.placas, tono: v.tono, titulo: v.titulo, hora: hora() });
    historial.splice(5);
    pintaHistorial();
  }
  // Se limpia sola para el siguiente auto (la barra dice cuánto falta).
  let quedan = ESPERA;
  const barra = $('csRes').querySelector('.cs-timer span');
  barra.style.transitionDuration = `${ESPERA}s`;
  requestAnimationFrame(() => requestAnimationFrame(() => { barra.style.transform = 'scaleX(0)'; }));
  reloj = setInterval(() => { quedan -= 1; if (quedan <= 0) siguiente(); }, 1000);
}

function boton() {
  const p = limpiaPlaca($('csPlaca').value);
  $('csBtn').disabled = p.replace(/-/g, '').length < 4 || enviando;
  $('csBtn').textContent = enviando ? 'Revisando…' : 'Revisar placa';
}

async function revisa(e) {
  e?.preventDefault();
  const placa = limpiaPlaca($('csPlaca').value);
  if (placa.replace(/-/g, '').length < 4 || enviando) return;
  enviando = true; boton();
  try {
    const { data, error } = await supabase.rpc('v2_public_caseta', { token, placa });
    if (error) throw error;
    const v = vistaDeCaseta(data);
    if (v.estado === 'link_no_valido') { cerrado(v); return; }
    resultado(v);
  } catch (_) {
    resultado({ estado: 'error', tono: 'neutro', titulo: 'Sin conexión', texto: 'No pudimos revisar. Checa el internet y vuelve a intentar.' });
  } finally { enviando = false; boton(); }
}

(async () => {
  $('csPlaca').addEventListener('input', () => {
    const limpio = limpiaPlaca($('csPlaca').value);
    if (limpio !== $('csPlaca').value) $('csPlaca').value = limpio;
    boton();
  });
  $('csForm').addEventListener('submit', revisa);
  boton();
  if (!token) { cerrado(vistaDeCaseta({ estado: 'link_no_valido' })); return; }
  try {
    const { data, error } = await supabase.rpc('v2_public_caseta', { token, placa: null });
    if (error) throw error;
    const v = vistaDeCaseta(data);
    if (v.estado === 'link_no_valido') { cerrado(v); return; }
    club(data);
    document.body.classList.add('cs-listo');
    $('csPlaca').focus();
  } catch (_) {
    cerrado({ tono: 'neutro', titulo: 'Sin conexión', texto: 'No pudimos abrir la caseta. Checa el internet y recarga la página.' });
  }
})();
