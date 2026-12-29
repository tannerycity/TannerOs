/* AGENDA PÚBLICA DEL CLUB (fase 3 del Tanner Calendar, 29/11/2026).
 *
 * Presidencia: "el calendario público lo abre cualquiera con el link".
 * Sin sesión: partidos, entrenamientos, eventos y fechas importantes del mes.
 * Nunca cumpleaños ni datos de menores (lo garantiza v2_public_calendar y se
 * vuelve a filtrar en agenda.js). El club sale de ?club=<slug>, como el resto
 * de las páginas públicas.
 */
import { SUPABASE_LLAVE, SUPABASE_URL } from '../v2/config-supabase.js';
import '/v2/marca-publica.js'; // en Mi Club FC, sin ?club= avisa en vez de mostrar Tannery
import '/v2/tema.js';
import { createClient } from '/v2/supabase-client.js';
import { llaveDeLiga, propagaClub } from '/v2/club-publico.js';
import { brandingAssetUrl } from '/v2/branding.js';
import { posterData, drawPoster, posterBlob } from '/v2/calendario/poster.js';
import { mesDeLaLiga, rangoDelMes, mesVecino, claveMes, tituloMes, claveDia } from '/agenda/agenda.js';
import { preparar, filtrar, categorias, diasDelMes, semanaDe, htmlVistas, htmlFiltros, htmlMes, htmlSemana, htmlTarjetaDia, leeFiltros, guardaFiltros } from '/v2/calendario/tanner-cal.js';

const supabase = createClient(SUPABASE_URL, SUPABASE_LLAVE,
  { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
const CLUB_KEY = llaveDeLiga();
const $ = (id) => document.getElementById(id);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Arranca en el mes (30/11/2026): "que inicie con la vista calendario, no la lista".
// Desde el 28/12/2026 la vista y los filtros se recuerdan por persona.
const LLAVE = `tcal:pub:${CLUB_KEY || 'club'}`;
const guardado = leeFiltros(LLAVE);
let mes = mesDeLaLiga(location.search), datos = null, prep = [], diaSel = '';
let vista = ['cal', 'semana', 'lista'].includes(guardado.vista) ? guardado.vista : 'cal', cat = guardado.cat, apagados = guardado.apagados.filter((t) => t !== 'cumple');
const VISTAS = [['cal', 'Mes'], ['semana', 'Semana'], ['lista', 'Lista']];

function show(id) { ['agLoading', 'agError', 'agView'].forEach((x) => $(x).classList.toggle('hidden', x !== id)); }

function aplicaMarca(club) {
  const c = club.colors || {}, root = document.documentElement.style;
  if (c.primary) root.setProperty('--ag-ink', c.primary);
  if (c.accent) root.setProperty('--ag-gold', c.accent);
  if (c.secondary) root.setProperty('--ag-teal', c.secondary);
  const mark = brandingAssetUrl(club.mark);
  $('agCrest').innerHTML = mark ? `<img src="${esc(mark)}" alt="">` : esc((club.brand || club.name || 'C').charAt(0));
  $('agClub').textContent = club.name || club.brand || '';
  document.title = `Agenda · ${club.name || club.brand || 'Club'}`;
}

/* Tanner Calendar (28/12/2026): el mismo calendario que el staff, oscuro.
   Mes (con lo del día abajo), Semana y Lista; filtros por categoría y por tipo. */
function pintaCalendario() {
  const cats = categorias(prep.filter((x) => x.source === 'session'));
  if (cat && !cats.includes(cat)) cat = '';
  const { offset, dias } = diasDelMes(filtrar(prep, { cat, apagados }), mes), hoy = claveDia(new Date());
  if (!dias.some((d) => d.clave === diaSel)) diaSel = (dias.find((d) => d.clave === hoy) || dias.find((d) => !d.vacio) || dias[0]).clave;
  $('agVistas').innerHTML = htmlVistas(VISTAS, vista);
  $('agFiltros').innerHTML = htmlFiltros({ cats, cat, apagados });
  $('agMesGrid').innerHTML = htmlMes({ offset, dias }, { sel: diaSel, hoy });
  const sel = dias.find((d) => d.clave === diaSel);
  $('agDetalle').innerHTML = sel ? htmlTarjetaDia(sel, { hoy }) : '';
  $('agSemana').innerHTML = htmlSemana(semanaDe(dias, diaSel), { sel: diaSel, hoy });
  const vacio = dias.every((d) => d.vacio) && prep.length;
  $('agCal').innerHTML = vacio ? '<p class="tcal-vacio-filtro">Nada con estos filtros. Prueba con "Todas".</p>' : dias.map((d) => htmlTarjetaDia(d, { hoy, id: `dia-${d.clave}` })).join('');
  ['agMesGrid', 'agDetalle'].forEach((id) => $(id).classList.toggle('hidden', vista !== 'cal'));
  $('agSemana').classList.toggle('hidden', vista !== 'semana');
  $('agCal').classList.toggle('hidden', vista !== 'lista');
  $('agView').dataset.vista = vista;
  guardaFiltros(LLAVE, { cat, apagados, vista });
}

// Un solo escucha para todo el calendario (vistas, filtros y días).
function alTocar(e) {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.vista) { cambiaVista(b.dataset.vista); return; }
  if ('cat' in b.dataset) { cat = b.dataset.cat; pintaCalendario(); return; }
  if (b.dataset.tipo) { const t = b.dataset.tipo; apagados = apagados.includes(t) ? apagados.filter((x) => x !== t) : [...apagados, t]; pintaCalendario(); return; }
  if (b.dataset.day) { diaSel = b.dataset.day; pintaCalendario(); }
}

function cambiaVista(v) {
  vista = v;
  pintaCalendario();
  if (v === 'lista') { const hoyEl = document.getElementById(`dia-${claveDia(new Date())}`); if (hoyEl) hoyEl.scrollIntoView({ block: 'start' }); }
}

function pintaFechas() {
  const p = posterData(datos.items, mes);
  $('agFechas').innerHTML = p.keyDates.length
    ? `<span class="ag-kicker">Fechas importantes</span>${p.keyDates.map((k) => `<p><span>${esc(k.label)}</span><b>${esc(k.date)}</b></p>`).join('')}`
    : '';
  $('agFechas').classList.toggle('hidden', !p.keyDates.length);
}

async function carga() {
  show('agLoading');
  const { from, to } = rangoDelMes(mes);
  try {
    const { data, error } = await supabase.rpc('v2_public_calendar', { club_key: CLUB_KEY, from_at: from.toISOString(), to_at: to.toISOString() });
    if (error) throw error;
    datos = data || { club: {}, items: [] };
    prep = preparar(datos.items, { publico: true });
  } catch (err) {
    const cerrado = /unavailable/i.test(String(err?.message || ''));
    $('agErrorTexto').textContent = cerrado ? 'Este club todavía no publica su agenda.' : 'No pudimos cargar la agenda. Intenta de nuevo en un momento.';
    show('agError'); return;
  }
  aplicaMarca(datos.club || {});
  $('agMes').textContent = tituloMes(mes);
  const q = new URLSearchParams(location.search); q.set('mes', claveMes(mes)); history.replaceState(null, '', `${location.pathname}?${q}`);
  pintaCalendario(); pintaFechas();
  $('agPrepara').classList.toggle('hidden', datos.published !== false);
  show('agView');
  cambiaVista(vista);
}

async function poster() {
  const btn = $('agPoster'); btn.disabled = true; const antes = btn.textContent; btn.textContent = 'Armando el póster…';
  try {
    const club = datos.club || {}, c = club.colors || {};
    const canvas = document.createElement('canvas');
    await drawPoster(canvas, posterData(datos.items, mes), { name: club.name || club.brand || '', primary: c.primary, secondary: c.secondary, accent: c.accent, crestUrl: brandingAssetUrl(club.mark) }, 'post');
    const blob = await posterBlob(canvas), nombre = `agenda-${claveMes(mes)}.png`;
    const file = new File([blob], nombre, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: `Agenda · ${club.name || ''}` }); return; } catch (e) { if (e?.name === 'AbortError') return; }
    }
    const url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = nombre; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
  } catch (e) { btn.textContent = 'No se pudo armar'; setTimeout(() => { btn.textContent = antes; }, 1800); return; }
  finally { btn.disabled = false; if (btn.textContent === 'Armando el póster…') btn.textContent = antes; }
}

async function comparte() {
  const url = location.href, titulo = `Agenda · ${datos?.club?.name || ''}`;
  if (navigator.share) { try { await navigator.share({ title: titulo, url }); return; } catch (e) { if (e?.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(url); $('agComparte').textContent = 'Liga copiada'; setTimeout(() => { $('agComparte').textContent = 'Compartir liga'; }, 1800); } catch (e) {}
}

$('agTcal').addEventListener('click', alTocar);
$('agPrev').addEventListener('click', () => { mes = mesVecino(mes, -1); carga(); });
$('agNext').addEventListener('click', () => { mes = mesVecino(mes, 1); carga(); });
$('agPoster').addEventListener('click', poster);
$('agComparte').addEventListener('click', comparte);
$('agReintentar').addEventListener('click', carga);
propagaClub();
carga();
