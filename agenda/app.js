/* AGENDA PÚBLICA DEL CLUB (fase 3 del Tanner Calendar, 29/11/2026).
 *
 * Presidencia: "el calendario público lo abre cualquiera con el link".
 * Sin sesión: partidos, entrenamientos, eventos y fechas importantes del mes.
 * Nunca cumpleaños ni datos de menores (lo garantiza v2_public_calendar y se
 * vuelve a filtrar en agenda.js). El club sale de ?club=<slug>, como el resto
 * de las páginas públicas.
 */
import { createClient } from '/v2/supabase-client.js';
import { llaveDeLiga, propagaClub } from '/v2/club-publico.js';
import { brandingAssetUrl } from '/v2/branding.js';
import { posterData, drawPoster, posterBlob } from '/v2/calendario/poster.js';
import { mesDeLaLiga, rangoDelMes, mesVecino, claveMes, tituloMes, claveDia, diasDelMes } from '/agenda/agenda.js';

const supabase = createClient('https://pacnegivzgxpanphrnwp.supabase.co', 'sb_publishable_XG-mi_NVeit5BSco9t9AaQ_pk8CU0QG',
  { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
const CLUB_KEY = llaveDeLiga();
const $ = (id) => document.getElementById(id);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Arranca en la vista de calendario (30/11/2026): "que inicie con la vista calendario, no la lista".
let mes = mesDeLaLiga(location.search), datos = null, vista = 'cal', diaSel = '';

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

/* El mes en tarjetas por día (30/11/2026): número grande y, en el mismo día,
   lo que hay. En celular una tarjeta por día; en compu, la cuadrícula de 7. */
// La tarjeta de un día: la misma en la lista y abajo del calendario.
function tarjetaDia(d, hoy) {
  const linea = (cls, html) => `<p class="${cls}">${html}</p>`;
  const cosas = [
    ...d.partidos.map((m) => linea(`ag-c-partido${m.final ? ' final' : ''}`, `<em>${esc(m.etiqueta)}</em><b>${esc(m.titulo)}</b>${m.lugar ? `<small>${esc(m.lugar)}</small>` : ''}`)),
    ...d.eventos.map((e) => linea(`ag-c-evento fam-${esc(e.familia)}`, `<em>${esc(e.etiqueta)}</em><b>${esc(e.titulo)}</b>${e.hora || e.lugar ? `<small>${esc([e.hora, e.lugar].filter(Boolean).join(' · '))}</small>` : ''}`)),
    ...d.cierres.map((c) => linea('ag-c-cierre', `<em>Sin entrenamiento</em><b>${esc(c.motivo)}</b><small>${esc(c.cats || 'Todo el club')}</small>`)),
    ...d.entrenos.map((t) => linea('ag-c-entreno', `<span class="ag-hora">${esc(t.hora)}</span><span>${esc(t.cats.join(' · '))}</span>`)),
    ...d.fechas.map((f) => linea('ag-c-fecha', esc(f.titulo))),
  ];
  if (d.vacio) cosas.push(linea('ag-c-nada', esc(d.festivo || 'Sin actividad')));
  const cls = ['ag-dia', d.vacio ? 'vacio' : '', d.cierres.length ? 'cerrado' : '', d.dow >= 5 ? 'finde' : '', d.clave === hoy ? 'hoy' : '', d.partidos.some((m) => m.final) ? 'con-final' : ''].filter(Boolean).join(' ');
  return `<article class="${cls}" id="dia-${d.clave}" aria-label="${esc(d.wd)} ${d.dia}"><div class="ag-num"><b>${d.dia}</b><span>${esc(d.wd)}</span>${d.clave === hoy ? '<i>Hoy</i>' : ''}</div><div class="ag-cosas">${cosas.join('')}</div></article>`;
}

/* Dos vistas (30/11/2026): Calendario (el mes de un vistazo: las 4 o 5 semanas
   bien acomodadas, con marcas por día; tocar un día enseña su tarjeta abajo) y
   Lista (una tarjeta grande por día). En compu, Calendario es la cuadrícula
   de 7 con todo adentro. */
function pintaCalendario() {
  const { offset, dias } = diasDelMes(datos.items, mes), hoy = claveDia(new Date());
  // Lista (y cuadrícula grande de compu)
  let html = '';
  for (let i = 0; i < offset; i++) html += '<span class="ag-blank" aria-hidden="true"></span>';
  $('agCal').innerHTML = html + dias.map((d) => tarjetaDia(d, hoy)).join('');
  // Mes compacto
  if (!dias.some((d) => d.clave === diaSel)) diaSel = (dias.find((d) => d.clave === hoy) || dias.find((d) => !d.vacio) || dias[0]).clave;
  const marcas = (d) => [
    ...(d.cierres.length ? ['<i class="mk-cierre">Sin entreno</i>'] : []),
    ...d.partidos.map((m) => `<i class="mk-partido${m.final ? ' final' : ''}">${m.final ? 'Final' : 'Partido'}</i>`),
    ...d.entrenos.slice(0, 2).map((t) => `<i class="mk-entreno">${esc(t.hora)}</i>`),
    ...(d.entrenos.length > 2 ? [`<i class="mk-mas">+${d.entrenos.length - 2}</i>`] : []),
    ...(d.eventos.length ? ['<i class="mk-punto mk-evento" aria-hidden="true"></i>'] : []),
    ...(d.fechas.length ? ['<i class="mk-punto mk-fecha" aria-hidden="true"></i>'] : []),
  ].join('');
  let g = ['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((x) => `<span class="ag-m-wd" aria-hidden="true">${x}</span>`).join('');
  for (let i = 0; i < offset; i++) g += '<span class="ag-m-blank" aria-hidden="true"></span>';
  g += dias.map((d) => {
    const cls = ['ag-m-dia', d.vacio ? 'vacio' : '', d.cierres.length ? 'cerrado' : '', d.dow >= 5 ? 'finde' : '', d.clave === hoy ? 'hoy' : '', d.clave === diaSel ? 'sel' : '', d.partidos.some((m) => m.final) ? 'con-final' : ''].filter(Boolean).join(' ');
    const resumen = [d.cierres.length && `sin entrenamiento: ${d.cierres.map((c) => c.motivo).join(', ')}`, d.partidos.length && `${d.partidos.length} partido`, d.entrenos.length && `${d.entrenos.length} horario${d.entrenos.length === 1 ? '' : 's'} de entrenamiento`, d.eventos.length && 'evento', d.fechas.length && 'fecha de pago'].filter(Boolean).join(', ');
    return `<button type="button" class="${cls}" data-dia="${d.clave}" aria-pressed="${d.clave === diaSel}" aria-label="${esc(d.wd)} ${d.dia}${resumen ? `: ${resumen}` : (d.festivo ? `: ${esc(d.festivo)}` : '')}"><b>${d.dia}</b><span class="ag-m-marcas">${marcas(d)}</span></button>`;
  }).join('');
  $('agMesGrid').innerHTML = g;
  $('agMesGrid').querySelectorAll('[data-dia]').forEach((b) => b.addEventListener('click', () => { diaSel = b.dataset.dia; pintaCalendario(); }));
  const sel = dias.find((d) => d.clave === diaSel);
  $('agDetalle').innerHTML = sel ? tarjetaDia(sel, hoy).replace(` id="dia-${sel.clave}"`, '') : '';
}

function cambiaVista(v) {
  vista = v;
  $('agView').dataset.vista = v;
  document.querySelectorAll('[data-vista]').forEach((b) => { if (b.tagName === 'BUTTON') b.setAttribute('aria-pressed', String(b.dataset.vista === v)); });
  if (v === 'lista') { const hoyEl = document.getElementById(`dia-${claveDia(new Date())}`); if (hoyEl && matchMedia('(max-width: 899px)').matches) hoyEl.scrollIntoView({ block: 'start' }); }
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

document.querySelectorAll('.ag-vistas [data-vista]').forEach((b) => b.addEventListener('click', () => cambiaVista(b.dataset.vista)));
$('agPrev').addEventListener('click', () => { mes = mesVecino(mes, -1); carga(); });
$('agNext').addEventListener('click', () => { mes = mesVecino(mes, 1); carga(); });
$('agPoster').addEventListener('click', poster);
$('agComparte').addEventListener('click', comparte);
$('agReintentar').addEventListener('click', carga);
propagaClub();
carga();
