import '/v2/tema.js';
import { createClient } from '/v2/supabase-client.js';
import { codigoDeLiga, limpiaPlaca, vistaDeCaseta, sePuedeRevisar, gafeteDeQR } from '/v2/caseta/verifica.js';

/* Link de la caseta (16/12/2026, h131). Pedido de Mich: que el de la caseta, sin
 * saber de tecnología, vea si un auto puede entrar, siempre al día.
 *
 * Sin cuenta: la llave va después de # y nunca viaja en la URL que ve un
 * servidor. Escribe la placa → un color en grande → «Siguiente auto». La
 * respuesta se limpia sola a los 15 segundos para el que sigue.
 *
 * Caseta v2 (h132): placa o folio en el mismo campo, «Escanear QR del gafete»
 * con la cámara (jsQR, copia propia en /vendor) y «No puede entrar» si el club
 * bloqueó el gafete (multa, veto), con el motivo. */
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
let reloj = null, enviando = false, camara = null, buscando = 0;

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
  clearInterval(reloj); apagaCamara();
  $('csRes').hidden = true; $('csRes').innerHTML = '';
  $('csForm').hidden = false;
  $('csPlaca').value = ''; boton();
  $('csPlaca').focus();
}

function resultado(v) {
  clearInterval(reloj);
  const extra = v.estado === 'puede_entrar'
    ? [v.vehiculo, v.folio && `Folio ${v.folio}`, v.vence && `vence ${fecha(v.vence)}`].filter(Boolean).join(' · ')
    : v.extra || '';
  const conPlaca = (v.estado.startsWith('muestra_') || ['puede_entrar', 'falta_pagar', 'sin_gafete', 'bloqueado', 'placa_en_espera'].includes(v.estado)) && !!v.placas;
  // Pedido de Mich: con el QR (o el folio) el gafete puede venir de otro auto,
  // por ejemplo una captura de pantalla. Aviso grande: si no son las placas, cobra.
  const ojo = v.estado === 'muestra_entra' || (v.estado === 'puede_entrar' && ['qr', 'folio'].includes(v.por))
    ? `<div class="cs-ojo" role="alert"><strong>No te olvides de revisar las placas</strong><span>Si no son estas placas, cobra la entrada.</span></div>` : '';
  $('csForm').hidden = true;
  $('csRes').hidden = false;
  $('csRes').dataset.tono = v.tono;
  $('csRes').innerHTML = `<span class="cs-ico">${ICONO[v.tono]}</span><h2>${esc(v.titulo)}</h2>${conPlaca ? placaDibujo(v.placas, v.estado === 'puede_entrar' ? v.tipo : null) : ''}${v.estado.startsWith('muestra_') && v.vehiculo ? `<strong class="cs-auto">${esc(v.vehiculo)}</strong>` : ''}${ojo}<p>${esc(v.texto)}</p>${extra ? `<small class="cs-extra">${esc(extra)}</small>` : ''}${v.pase ? '<button id="csEntra" class="cs-btn" type="button">Sí es: dejar entrar</button>' : ''}<button id="csOtra" class="cs-btn${v.pase ? ' cs-otra' : ''}" type="button">${v.pase ? 'No es ese vehículo' : 'Siguiente auto'}</button><div class="cs-timer" aria-hidden="true"><span></span></div>`;
  $('csOtra').addEventListener('click', siguiente);
  // Sólo «dejar entrar» gasta un día; revisar no.
  $('csEntra')?.addEventListener('click', () => { if (enviando) return; $('csEntra').disabled = true; $('csEntra').textContent = 'Anotando…'; consulta('v2_public_caseta_entrada', { pase: v.pase }); });
  ($('csEntra') || $('csOtra')).focus();
  // La consulta y su entrada son el mismo auto: una sola línea.
  if (v.estado === 'muestra_adentro' && historial[0]?.placa === v.placas) historial.shift();
  if (conPlaca || (v.estado === 'bloqueado' && v.folio)) {
    historial.unshift({ placa: v.placas || v.folio, tono: v.tono, titulo: v.titulo, hora: hora() });
    historial.splice(5);
    pintaHistorial();
  }
  // Se limpia sola para el siguiente auto (la barra dice cuánto falta).
  const espera = v.pase ? ESPERA * 4 : ESPERA;
  let quedan = espera;
  const barra = $('csRes').querySelector('.cs-timer span');
  barra.style.transitionDuration = `${espera}s`;
  requestAnimationFrame(() => requestAnimationFrame(() => { barra.style.transform = 'scaleX(0)'; }));
  reloj = setInterval(() => { quedan -= 1; if (quedan <= 0) siguiente(); }, 1000);
}

function boton() {
  const p = limpiaPlaca($('csPlaca').value);
  $('csBtn').disabled = !sePuedeRevisar(p) || enviando;
  $('csBtn').textContent = enviando ? 'Revisando…' : 'Revisar';
}

async function consulta(rpc, args) {
  enviando = true; boton();
  try {
    const { data, error } = await supabase.rpc(rpc, { token, ...args });
    if (error) throw error;
    const v = vistaDeCaseta(data);
    if (v.estado === 'link_no_valido') { cerrado(v); return; }
    resultado(v);
  } catch (_) {
    resultado({ estado: 'error', tono: 'neutro', titulo: 'Sin conexión', texto: 'No pudimos revisar. Checa el internet y vuelve a intentar.' });
  } finally { enviando = false; boton(); }
}

// El QR del gafete del papá, con la cámara de atrás.
function apagaCamara() {
  cancelAnimationFrame(buscando); buscando = 0;
  camara?.getTracks().forEach((t) => t.stop()); camara = null;
  $('csVideo').srcObject = null;
  $('csCam').hidden = true;
}
function cierraCamara() { apagaCamara(); $('csForm').hidden = false; }

async function escanea() {
  if (!navigator.mediaDevices?.getUserMedia) {
    resultado({ estado: 'error', tono: 'neutro', titulo: 'Sin cámara', texto: 'Este celular no deja usar la cámara aquí. Escribe la placa o el folio.' });
    return;
  }
  clearInterval(reloj);
  $('csRes').hidden = true; $('csForm').hidden = true; $('csCam').hidden = false;
  $('csCamTxt').textContent = 'Apunta al QR del gafete';
  try {
    const [{ jsQR }, stream] = await Promise.all([
      import('/vendor/jsqr.mjs'),
      navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }),
    ]);
    if ($('csCam').hidden) { stream.getTracks().forEach((t) => t.stop()); return; }
    camara = stream;
    const video = $('csVideo');
    video.srcObject = stream;
    await video.play();
    const lienzo = document.createElement('canvas');
    const ctx = lienzo.getContext('2d', { willReadFrequently: true });
    let ultimo = 0;
    const mira = (t) => {
      if (!camara) return;
      buscando = requestAnimationFrame(mira);
      if (t - ultimo < 180 || video.readyState < 2) return;
      ultimo = t;
      const lado = Math.min(video.videoWidth, video.videoHeight, 720);
      if (!lado) return;
      lienzo.width = lado; lienzo.height = lado;
      ctx.drawImage(video, (video.videoWidth - lado) / 2, (video.videoHeight - lado) / 2, lado, lado, 0, 0, lado, lado);
      const qr = jsQR(ctx.getImageData(0, 0, lado, lado).data, lado, lado, { inversionAttempts: 'dontInvert' });
      if (!qr?.data) return;
      const gafete = gafeteDeQR(qr.data);
      apagaCamara();
      if (navigator.vibrate) navigator.vibrate(60);
      if (!gafete) { resultado(vistaDeCaseta({ estado: 'qr_no_valido' })); return; }
      consulta('v2_public_caseta_qr', { gafete });
    };
    buscando = requestAnimationFrame(mira);
  } catch (_) {
    apagaCamara();
    resultado({ estado: 'error', tono: 'neutro', titulo: 'Sin cámara', texto: 'Para escanear, permite usar la cámara. También puedes escribir la placa o el folio.' });
  }
}

async function revisa(e) {
  e?.preventDefault();
  const placa = limpiaPlaca($('csPlaca').value);
  if (!sePuedeRevisar(placa) || enviando) return;
  await consulta('v2_public_caseta', { placa });
}

(async () => {
  $('csPlaca').addEventListener('input', () => {
    const limpio = limpiaPlaca($('csPlaca').value);
    if (limpio !== $('csPlaca').value) $('csPlaca').value = limpio;
    boton();
  });
  $('csForm').addEventListener('submit', revisa);
  $('csQR').addEventListener('click', escanea);
  $('csCamCerrar').addEventListener('click', cierraCamara);
  addEventListener('pagehide', apagaCamara);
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
