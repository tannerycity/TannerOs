import { SUPABASE_LLAVE, SUPABASE_URL } from '../config-supabase.js';
import { createClient } from '/v2/supabase-client.js';
import { esc, motivo, codigoDeEnlace, embedYoutube, miniaturaYoutube } from '/v2/live/live.js';
import { creaReproductor } from '/v2/live/reproductor.js';
import { barraHtml, sigueMarcador } from '/v2/live/marcador.js';

// Tanner LIVE · el enlace (24/11/2026). Lo abre quien recibió el enlace por
// WhatsApp, sin cuenta: la renta de TCP, la final del torneo.
//
// Entra SIEMPRE como visitante anónimo (persistSession:false), aunque en ese
// navegador haya una sesión del staff: ver scripts/barreras/formulario-publico-sin-sesion.mjs.
// El código va después de # y nunca sale en la URL que ve el servidor. Sólo
// sirve mientras la transmisión siga; el club la puede detener o cambiar el
// enlace cuando quiera. Aquí nunca hay señal de prueba.
//
// 02/12/2026: el mismo enlace sirve para una transmisión POR YOUTUBE (la
// laptop del parque manda cada cámara a un directo no listado). Entonces se
// ve el reproductor de YouTube y abajo los botones Cámara 1, 2, 3, 4. Cada
// minuto se pregunta si sigue: si la detienen o la pausan, se quita el video.
const supabase = createClient(SUPABASE_URL, SUPABASE_LLAVE,
  { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
const rpc = async (name, params) => { const { data, error } = await supabase.rpc(name, params); if (error) throw error; return data; };
const body = document.getElementById('liveBody');
const codigo = codigoDeEnlace(location.hash);
const hora = v => new Intl.DateTimeFormat('es-MX', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Mexico_City' }).format(new Date(v));
let reproductor = null;

function aviso(titulo, texto) {
  body.innerHTML = `<section class="live-panel live-vacio"><h1 class="live-pub-tit">${esc(titulo)}</h1><p class="live-muted">${esc(texto)}</p></section>`;
}

const ICO_CAM = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="6" width="13.5" height="12" rx="2.5"/><path d="m16 10.5 5.5-3v9l-5.5-3"/></svg>';
const ESTADO_YT = { canal: 0, vigila: 0 };

function pintaYoutube(yt) {
  const canales = yt.canales || [];
  const c = canales[ESTADO_YT.canal] || canales[0];
  const nombre = yt.titulo || 'En vivo';
  body.innerHTML = `<header class="tv-cab"><div class="tv-marca"><h1>Tanner <b>LIVE</b></h1><span class="live-pill vivo">EN VIVO</span></div></header>
    <section class="tv-escenario"><div class="tv-yt"><iframe src="${esc(embedYoutube(c.video))}" title="${esc(c.nombre)}"
      allow="encrypted-media; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>${yt.marcador ? '<div class="mc-sobre" id="mcSobre"></div>' : ''}</div></section>
    <div class="tv-info"><div><h2 class="live-pub-tit">${esc(nombre)}</h2>
      <p class="tv-sub">${esc([canales.length > 1 ? c.nombre : null, yt.termina ? `hasta las ${hora(yt.termina)}` : ''].filter(Boolean).join(' · '))}</p></div></div>
    ${canales.length > 1 ? `<section class="tv-seccion"><h3>Cámaras</h3><div class="tv-canales">${canales.map((k, i) => `<button type="button" class="tv-canal" data-canal="${i}" aria-current="${k === c}">
      <div class="tv-canal-img"><span class="tv-canal-vivo">EN VIVO</span>${ICO_CAM}<img alt="" loading="lazy" src="${esc(miniaturaYoutube(k.video))}"></div>
      <strong>${esc(k.nombre)}</strong></button>`).join('')}</div></section>` : ''}
    <p class="tv-nota" id="liveNota">Transmisión por YouTube. No la grabes ni la compartas; este enlace deja de servir cuando termina.</p>`;
  // Si la miniatura no carga (el directo aún no empieza), se queda el ícono.
  body.querySelectorAll('.tv-canal-img img').forEach(img => img.addEventListener('error', () => img.remove()));
  body.querySelectorAll('[data-canal]').forEach(b => b.onclick = () => { ESTADO_YT.canal = Number(b.dataset.canal); pintaYoutube(yt); });
}

async function vigilaYoutube() {
  let yt = null;
  try { yt = await rpc('v2_live_youtube_publico', { enlace: codigo }); } catch (_) { return; } // sin red: se reintenta
  if (!yt?.ok) { clearInterval(ESTADO_YT.vigila); const m = motivo(yt?.motivo); aviso(m.titulo, m.texto); }
}

// Un botón (10/12/2026): mientras la laptop del parque prende YouTube, el
// enlace dice "está por empezar" y pregunta cada 5 s; al haber video, aparece.
function abreYoutube(yt) {
  if (yt?.motivo === 'preparando') {
    const m = motivo('preparando'); aviso(m.titulo, m.texto);
    setTimeout(async () => {
      let otra = null;
      try { otra = await rpc('v2_live_youtube_publico', { enlace: codigo }); } catch (_) { otra = yt; }
      abreYoutube(otra);
    }, 5000);
    return;
  }
  if (!yt?.ok || !(yt.canales || []).length) { const m = motivo(yt?.motivo); return aviso(m.titulo, m.texto); }
  pintaYoutube(yt);
  ESTADO_YT.vigila = setInterval(vigilaYoutube, 45000);
  // Marcador en vivo encima del video (h136), si el club lo prendió.
  if (/^[0-9a-f]{32}$/.test(yt.marcador || '')) sigueMarcador({ supabase, vista: yt.marcador,
    leer: () => rpc('v2_live_marcador_ver', { vista: yt.marcador }),
    alCambiar: (e, extra) => { const el = document.getElementById('mcSobre'); if (!el) return; const h = barraHtml(e, extra); if (el.innerHTML !== h) el.innerHTML = h; } });
}

async function abre() {
  if (!codigo) return aviso('Enlace incompleto', 'Abre el enlace completo que te mandaron, tal cual.');
  let info, yt;
  try {
    // El mismo enlace puede ser del servidor del club o de YouTube: se
    // pregunta a los dos a la vez. Si la base aún no tiene YouTube, se ignora.
    [info, yt] = await Promise.all([rpc('v2_live_publico', { enlace: codigo }), rpc('v2_live_youtube_publico', { enlace: codigo }).catch(() => null)]);
  }
  catch (_) { return aviso('No pudimos abrir la transmisión', 'Revisa tu conexión e intenta de nuevo.'); }
  if (yt && yt.motivo !== 'no_existe') return abreYoutube(yt);
  if (!info) return aviso('No pudimos abrir la transmisión', 'Revisa tu conexión e intenta de nuevo.');
  const m = motivo(info.motivo);
  if (!info.ok && ['no_existe', 'terminada', 'modulo_apagado', 'sensible'].includes(info.motivo)) return aviso(m.titulo, m.texto);
  const nombre = info.titulo || info.camara || 'En vivo';
  body.innerHTML = `<header class="tv-cab"><div class="tv-marca"><h1>Tanner <b>LIVE</b></h1></div></header>
    <section class="tv-escenario"><div id="liveReproductor"></div></section>
    <div class="tv-info"><div><h2 class="live-pub-tit">${esc(nombre)}</h2>
      <p class="tv-sub">${esc([info.cancha || (info.titulo ? info.camara : ''), info.termina ? `hasta las ${hora(info.termina)}` : ''].filter(Boolean).join(' · '))}</p></div></div>
    <p class="tv-nota" id="liveNota">Sin audio. No grabes ni compartas la transmisión; el enlace deja de servir cuando termina.</p>`;
  reproductor = creaReproductor(document.getElementById('liveReproductor'), {
    titulo: nombre,
    pideTicket: () => rpc('v2_live_publico_ticket', { enlace: codigo }),
    alRechazo: r => {
      const mm = motivo(r?.motivo);
      if (['terminada', 'no_existe'].includes(r?.motivo)) return aviso(mm.titulo, mm.texto);
      reproductor.aviso(mm.texto);
    }
  });
  reproductor.poster('', info.ok ? 'Toca play para ver.' : m.texto);
  document.getElementById('liveReproductor').addEventListener('live:play', () => reproductor.arranca());
}

window.addEventListener('hashchange', () => location.reload());
await abre();
