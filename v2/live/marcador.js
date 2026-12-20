// Tanner LIVE · marcador en vivo (20/12/2026).
//
// Lo comparten tres pantallas: la de OBS (/marcador/#vista), el enlace de
// Tanner LIVE (/ver/, encima del video) y el control del celular
// (/marcador/control/#control). El estado viene de la base (h136); el reloj se
// calcula aquí con la hora del SERVIDOR, para que todos los teléfonos marquen
// lo mismo aunque su reloj esté mal.
// Sin imports: también lo usan las pruebas en Node (scripts/qa-marcador.mjs).
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const PERIODOS = { pre: 'Previa', '1t': '1T', mt: 'Medio tiempo', '2t': '2T', te: 'Tiempo extra', pen: 'Penales', fin: 'Final' };
export const PERIODOS_CORTOS = { pre: 'PRE', '1t': '1T', mt: 'MT', '2t': '2T', te: 'TE', pen: 'PEN', fin: 'FIN' };

// Desfase entre la hora del servidor y la del teléfono, en ms.
export const desfaseDe = (estado, ahoraLocal = Date.now()) => estado?.ahora ? Date.parse(estado.ahora) - ahoraLocal : 0;

export function segundosDe(estado, desfase = 0, ahoraLocal = Date.now()) {
  const r = estado?.reloj || {};
  const base = Number(r.base || 0);
  if (!r.corriendo || !r.desde) return base;
  return Math.max(0, Math.min(35999, base + Math.floor((ahoraLocal + desfase - Date.parse(r.desde)) / 1000)));
}

export const textoReloj = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

// Letra blanca o negra según qué tan claro sea el color del equipo.
export function letraPara(hex) {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || '');
  if (!m) return '#fff';
  const [r, g, b] = m.slice(1).map(x => parseInt(x, 16) / 255).map(c => c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.45 ? '#000' : '#fff';
}
const colorSeguro = c => /^#[0-9a-f]{6}$/i.test(c || '') ? c : '#0b2a33';

// La barra, estilo TV: LOCAL | 2 – 1 | VISITA, abajo el periodo y el reloj, y
// a la derecha el patrocinador que toca. Sólo texto escapado y colores
// validados: nada del estado se inyecta como HTML.
export function barraHtml(estado, { segundos = 0, patrocinio = null } = {}) {
  if (!estado?.ok || !estado.visible) return '';
  const eq = (e, lado) => `<span class="mc-equipo mc-${lado}" style="background:${colorSeguro(e.color)};color:${letraPara(colorSeguro(e.color))}" title="${esc(e.nombre)}">${esc(e.corto)}</span>`;
  const corre = estado.reloj?.corriendo;
  const reloj = ['pre', 'mt', 'fin', 'pen'].includes(estado.periodo) && !corre ? PERIODOS[estado.periodo] : textoReloj(segundos);
  return `<div class="mc-barra" role="img" aria-label="${esc(`${estado.local.nombre} ${estado.local.goles}, ${estado.visita.nombre} ${estado.visita.goles}`)}">
    <div class="mc-fila">${eq(estado.local, 'local')}<span class="mc-goles"><b>${Number(estado.local.goles) || 0}</b><i>–</i><b>${Number(estado.visita.goles) || 0}</b></span>${eq(estado.visita, 'visita')}
      ${patrocinio ? `<span class="mc-patro">${patrocinio.logo ? `<img src="${esc(patrocinio.logo)}" alt="${esc(patrocinio.nombre)}">` : `<em>${esc(patrocinio.nombre)}</em>`}</span>` : ''}</div>
    <div class="mc-reloj">${['1t', '2t', 'te'].includes(estado.periodo) ? `<small>${PERIODOS_CORTOS[estado.periodo]}</small>` : ''}<span${corre ? ' class="mc-corre"' : ''}>${esc(reloj)}</span></div>
  </div>`;
}

// Mantiene el estado al día: lee al empezar, cada `cadaMs` y cuando el
// control avisa por el canal de tiempo real (el aviso sólo dice "cambió":
// el dato siempre se vuelve a leer de la base).
export function sigueMarcador({ supabase, vista, leer, alCambiar, cadaMs = 5000 }) {
  let estado = null, desfase = 0, ultimaLectura = 0, pendiente = false, parado = false, canal = null, tic = 0, sondeo = 0, patIdx = 0, patDesde = Date.now();
  const pinta = () => {
    if (parado) return;
    const pats = (estado?.patrocinios || []);
    if (pats.length && Date.now() - patDesde > 8000) { patIdx = (patIdx + 1) % pats.length; patDesde = Date.now(); }
    alCambiar(estado, { segundos: segundosDe(estado, desfase), patrocinio: pats.length ? pats[patIdx % pats.length] : null });
  };
  const lee = async () => {
    if (parado) return;
    if (Date.now() - ultimaLectura < 800) { if (!pendiente) { pendiente = true; setTimeout(() => { pendiente = false; lee(); }, 900); } return; }
    ultimaLectura = Date.now();
    try {
      const e = await leer();
      if (e) { estado = e; desfase = desfaseDe(e); }
      if (e && !e.ok && e.motivo === 'terminada') { pinta(); return detener(); }
    } catch (_) { /* sin red: se reintenta en el siguiente sondeo */ }
    pinta();
  };
  function detener() {
    parado = true; clearInterval(tic); clearInterval(sondeo);
    try { canal && supabase.removeChannel(canal); } catch (_) {}
  }
  lee();
  tic = setInterval(pinta, 250);
  sondeo = setInterval(lee, cadaMs);
  try {
    if (supabase?.channel && vista) canal = supabase.channel(`tl-marcador-${vista}`).on('broadcast', { event: 'cambio' }, () => lee()).subscribe();
  } catch (_) { canal = null; }
  return { detener, releer: lee, get estado() { return estado; } };
}

// El control avisa a todas las pantallas que hubo un cambio.
export function creaAviso(supabase, vista) {
  let canal = null;
  try { canal = supabase.channel(`tl-marcador-${vista}`); canal.subscribe(); } catch (_) {}
  return () => { try { canal?.send({ type: 'broadcast', event: 'cambio', payload: { t: Date.now() } }); } catch (_) {} };
}
