import { SUPABASE_LLAVE, SUPABASE_URL } from '../../config-supabase.js';
import { createClient } from '/v2/supabase-client.js';
import { esc, motivo } from '/v2/live/live.js';
import { barraHtml, sigueMarcador, creaAviso, segundosDe, desfaseDe, textoReloj, PERIODOS } from '/v2/live/marcador.js';

// Tanner LIVE · control del marcador (20/12/2026).
// Lo abre un administrador desde Tanner LIVE o alguien de fuera con el ENLACE
// DE CONTROL (…/marcador/control/#<control>): árbitro, mesa, quien sea. Sin
// cuenta: el enlace es la llave y vence con el marcador. Botones grandes para
// el celular: +1 gol, reloj, periodo, equipos y mostrar/ocultar.
// Entra SIEMPRE como anónimo (persistSession:false), como /ver/.
const supabase = createClient(SUPABASE_URL, SUPABASE_LLAVE,
  { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
const control = String(location.hash || '').replace(/^#/, '').trim().toLowerCase();
const body = document.getElementById('mcBody');
// Colores rápidos: los del club y los más comunes en uniformes.
const COLORES = ['#0b2a33', '#c6ac5c', '#ffffff', '#000000', '#ff3b30', '#0a84ff', '#ffcc00', '#34a853', '#ff9500', '#8e44ad'];
let estado = null, desfase = 0, avisa = () => {}, ocupado = false, sigue = null;

const rpc = async (accion, valor = {}) => {
  const { data, error } = await supabase.rpc('v2_live_marcador_control', { control, accion, valor });
  if (error) throw error;
  return data;
};
const aviso = (titulo, texto) => {
  body.innerHTML = `<section class="live-panel live-vacio"><h1 class="live-pub-tit">${esc(titulo)}</h1><p class="live-muted">${esc(texto)}</p></section>`;
};

async function haz(accion, valor) {
  if (ocupado) return;
  ocupado = true;
  try {
    const r = await rpc(accion, valor);
    if (!r?.ok) { const m = motivo(r?.motivo === 'marcador_color' ? 'no_existe' : r?.motivo); if (r?.motivo === 'marcador_color') window.tosAlert?.({ title: 'Color no válido', message: 'Elige un color de la lista.' }); else aviso(m.titulo, m.texto); return; }
    estado = r; desfase = desfaseDe(r);
    avisa();
    pinta();
  } catch (_) {
    window.tosAlert?.({ kicker: 'MARCADOR', title: 'No se guardó', message: 'Revisa tu conexión y toca otra vez.' });
  } finally { ocupado = false; }
}

function pinta() {
  if (!estado?.ok) return;
  const s = segundosDe(estado, desfase);
  const corre = estado.reloj?.corriendo;
  body.innerHTML = `<div class="mc-control">
    <header class="tv-cab"><div class="tv-marca"><h1>Marcador</h1></div>
      <button type="button" class="tv-mini" data-visible>${estado.visible ? 'Ocultar' : 'Mostrar'}</button></header>
    <div class="mc-vista" id="mcVista">${estado.visible ? barraHtml(estado, { segundos: s, patrocinio: estado.patrocinios?.[0] || null }) : '<span class="mc-oculto">Oculto: nadie lo ve ahorita</span>'}</div>
    <div class="mc-goleadores">${['local', 'visita'].map(lado => `<section class="mc-lado">
      <header><i style="background:${esc(estado[lado].color)}"></i><span>${esc(estado[lado].nombre)}</span></header>
      <strong data-goles="${lado}">${Number(estado[lado].goles) || 0}</strong>
      <button type="button" class="mc-mas" data-gol="${lado}">+1 GOL</button>
      <button type="button" class="mc-menos" data-quita="${lado}">Quitar uno</button></section>`).join('')}</div>
    <section class="mc-cronometro"><strong id="mcReloj">${textoReloj(s)}</strong>
      <div class="mc-botones">
        <button type="button" class="mc-play${corre ? ' pausa' : ''}" data-reloj="${corre ? 'pausar' : 'iniciar'}">${corre ? 'Pausar' : 'Iniciar reloj'}</button>
        <button type="button" data-sumar="-60">−1 min</button><button type="button" data-sumar="60">+1 min</button>
        <button type="button" data-poner="0">0:00</button><button type="button" data-poner="2700">45:00</button>
        <button type="button" data-sumar="-1">−1 s</button><button type="button" data-sumar="1">+1 s</button></div></section>
    <div class="mc-periodos" role="group" aria-label="Periodo">${Object.entries(PERIODOS).filter(([k]) => k !== 'pre').map(([k, t]) => `<button type="button" data-periodo="${k}" aria-pressed="${estado.periodo === k}">${esc(t)}</button>`).join('')}</div>
    <div class="mc-acciones"><button type="button" data-equipos>Equipos y colores</button><button type="button" data-titulo>Nombre del partido</button></div>
    <p class="tv-pie">Cada toque se ve en segundos en el enlace de Tanner LIVE y en OBS.${estado.termina ? ' Este control deja de servir cuando termina el marcador.' : ''}</p>
  </div>`;
  body.querySelectorAll('[data-gol]').forEach(b => b.onclick = () => haz('gol', { lado: b.dataset.gol, delta: 1 }));
  body.querySelectorAll('[data-quita]').forEach(b => b.onclick = () => haz('gol', { lado: b.dataset.quita, delta: -1 }));
  body.querySelector('[data-reloj]').onclick = ev => haz('reloj', { cmd: ev.currentTarget.dataset.reloj });
  body.querySelectorAll('[data-sumar]').forEach(b => b.onclick = () => haz('reloj', { cmd: 'sumar', segundos: Number(b.dataset.sumar) }));
  body.querySelectorAll('[data-poner]').forEach(b => b.onclick = () => haz('reloj', { cmd: 'poner', segundos: Number(b.dataset.poner) }));
  body.querySelectorAll('[data-periodo]').forEach(b => b.onclick = () => haz('periodo', { periodo: b.dataset.periodo }));
  body.querySelector('[data-visible]').onclick = () => haz('visible', { visible: !estado.visible });
  body.querySelector('[data-equipos]').onclick = hojaEquipos;
  body.querySelector('[data-titulo]').onclick = async () => {
    const t = await window.tosPrompt?.({ kicker: 'MARCADOR', title: 'Nombre del partido', message: 'Ej. Final Copa TCP. Vacío para quitarlo.', value: estado.titulo || '', maxlength: 60, confirmText: 'Guardar' });
    if (t === null || t === undefined || t === false) return;
    haz('titulo', { titulo: String(t) });
  };
}

// Sólo cambia el reloj y la vista previa cada 250 ms (sin redibujar botones).
function tic() {
  if (!estado?.ok) return;
  const s = segundosDe(estado, desfase);
  const r = document.getElementById('mcReloj'); if (r) r.textContent = textoReloj(s);
  const v = document.getElementById('mcVista');
  if (v && estado.visible) { const h = barraHtml(estado, { segundos: s, patrocinio: estado.patrocinios?.[Math.floor(Date.now() / 8000) % Math.max(1, estado.patrocinios?.length || 1)] || null }); if (v.innerHTML !== h) v.innerHTML = h; }
}

function hojaEquipos() {
  const fondo = document.createElement('div');
  fondo.className = 'tv-hoja-fondo live-page';
  fondo.style.cssText = 'padding:0;border-radius:0;background:rgba(0,0,0,.55);display:flex;gap:0';
  const sel = { local: estado.local.color, visita: estado.visita.color };
  const lado = l => `<div class="tv-campo"><span>${l === 'local' ? 'Local' : 'Visita'}</span>
      <input data-nombre="${l}" maxlength="24" value="${esc(estado[l].nombre)}" placeholder="Nombre">
      <input data-corto="${l}" maxlength="4" value="${esc(estado[l].corto)}" placeholder="Abreviatura (2 a 4)" style="text-transform:uppercase">
      <div class="mc-colores" data-colores="${l}">${COLORES.map(c => `<button type="button" aria-label="${c}" aria-pressed="${c === sel[l]}" data-color="${c}" style="background:${c}"></button>`).join('')}
        <input type="color" aria-label="Otro color" data-otro="${l}" value="${esc(sel[l])}"></div></div>`;
  fondo.innerHTML = `<div class="tv-hoja" role="dialog" aria-modal="true"><div class="tv-agarre" aria-hidden="true"></div><h2>Equipos y colores</h2>
    ${lado('local')}${lado('visita')}
    <button type="button" class="tv-grande claro" data-guardar>Guardar</button><button type="button" class="tv-texto" data-cerrar>Cancelar</button></div>`;
  const cierra = () => fondo.remove();
  fondo.addEventListener('click', ev => { if (ev.target === fondo) cierra(); });
  fondo.querySelector('[data-cerrar]').onclick = cierra;
  fondo.querySelectorAll('[data-colores]').forEach(g => {
    const l = g.dataset.colores;
    const marca = c => { sel[l] = c; g.querySelectorAll('[data-color]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.color === c))); };
    g.querySelectorAll('[data-color]').forEach(b => b.onclick = () => { marca(b.dataset.color); g.querySelector('[data-otro]').value = b.dataset.color; });
    g.querySelector('[data-otro]').addEventListener('input', ev => marca(ev.target.value.toLowerCase()));
  });
  fondo.querySelector('[data-guardar]').onclick = async () => {
    const eq = l => ({ nombre: fondo.querySelector(`[data-nombre="${l}"]`).value, corto: fondo.querySelector(`[data-corto="${l}"]`).value, color: sel[l] });
    cierra();
    await haz('equipos', { local: eq('local'), visita: eq('visita') });
  };
  document.body.appendChild(fondo);
}

async function abre() {
  if (!/^[0-9a-f]{32}$/.test(control)) return aviso('Enlace incompleto', 'Abre el enlace de control completo, tal cual te lo mandaron.');
  let r;
  try { r = await rpc('ver'); } catch (_) { return aviso('No pudimos abrir el control', 'Revisa tu conexión e intenta de nuevo.'); }
  if (!r?.ok) { const m = motivo(r?.motivo); return aviso(m.titulo, m.texto); }
  estado = r; desfase = desfaseDe(r);
  avisa = creaAviso(supabase, r.vista);
  pinta();
  setInterval(tic, 250);
  // Si alguien más mueve el marcador (otro celular), se actualiza aquí también.
  sigue = sigueMarcador({ supabase, vista: r.vista, cadaMs: 10000, leer: () => rpc('ver'),
    alCambiar: e => { if (e?.ok && e.version !== estado?.version && !document.querySelector('.tv-hoja-fondo')) { estado = e; desfase = desfaseDe(e); pinta(); }
      else if (e && !e.ok) { const m = motivo(e.motivo); aviso(m.titulo, m.texto); sigue?.detener(); } } });
}

window.addEventListener('hashchange', () => location.reload());
await abre();
