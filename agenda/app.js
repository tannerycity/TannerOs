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
import { mesDeLaLiga, rangoDelMes, mesVecino, claveMes, tituloMes, claveDia, tarjetas, marcasDelMes } from '/agenda/agenda.js';

const supabase = createClient('https://pacnegivzgxpanphrnwp.supabase.co', 'sb_publishable_XG-mi_NVeit5BSco9t9AaQ_pk8CU0QG',
  { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
const CLUB_KEY = llaveDeLiga();
const $ = (id) => document.getElementById(id);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let mes = mesDeLaLiga(location.search), datos = null, dia = '';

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

function pintaMes() {
  const { year, month } = mes, first = new Date(year, month - 1, 1), dias = new Date(year, month, 0).getDate();
  const offset = (first.getDay() + 6) % 7, hoy = claveDia(new Date()), marcas = marcasDelMes(datos.items);
  let html = ['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((x) => `<span class="ag-wd" aria-hidden="true">${x}</span>`).join('');
  for (let i = 0; i < offset; i++) html += '<span class="ag-blank" aria-hidden="true"></span>';
  for (let n = 1; n <= dias; n++) {
    const k = claveDia(new Date(year, month - 1, n)), fam = marcas[k] || [];
    const tipo = fam.includes('final') ? 'final' : fam.includes('sport') && fam.length === 1 ? 'sport' : fam.find((f) => f !== 'sport') || (fam.length ? 'sport' : '');
    html += `<button type="button" class="ag-day${k === hoy ? ' hoy' : ''}${k === dia ? ' sel' : ''}" data-dia="${k}" data-tipo="${tipo}" aria-pressed="${k === dia}" aria-label="${n}${fam.length ? ', con actividades' : ''}">${n}</button>`;
  }
  $('agGrid').innerHTML = html;
  $('agGrid').querySelectorAll('[data-dia]').forEach((b) => b.addEventListener('click', () => { dia = dia === b.dataset.dia ? '' : b.dataset.dia; pintaMes(); pintaLista(); if (dia) $('agListaTitulo').scrollIntoView({ behavior: 'smooth', block: 'start' }); }));
}

function pintaResumen() {
  const p = posterData(datos.items, mes);
  $('agEntrenos').innerHTML = p.training
    ? `<span class="ag-kicker">Entrenamientos</span><strong>${esc(p.training.days)} · ${esc(p.training.time)}</strong>${p.training.place ? `<small>${esc(p.training.place)}</small>` : ''}`
    : '';
  $('agEntrenos').classList.toggle('hidden', !p.training);
  $('agFechas').innerHTML = p.keyDates.length
    ? `<span class="ag-kicker">Fechas importantes</span>${p.keyDates.map((k) => `<p><span>${esc(k.label)}</span><b>${esc(k.date)}</b></p>`).join('')}`
    : '';
  $('agFechas').classList.toggle('hidden', !p.keyDates.length);
}

function pintaLista() {
  const lista = tarjetas(datos.items, { dia });
  const fecha = dia ? new Date(`${dia}T12:00:00`) : null;
  $('agListaTitulo').textContent = fecha ? fecha.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }) : 'Lo que viene este mes';
  $('agVerTodo').classList.toggle('hidden', !dia);
  $('agLista').innerHTML = lista.length
    ? lista.map((t) => `<article class="ag-card fam-${esc(t.familia)}${t.final ? ' final' : ''}"><div class="ag-date"><b>${t.dia}</b><span>${esc(t.wd)}</span></div><div class="ag-info"><span class="ag-chip">${esc(t.etiqueta)}</span><strong>${esc(t.titulo)}</strong><small>${esc([t.hora, t.lugar, t.detalle].filter(Boolean).join(' · '))}</small></div></article>`).join('')
    : `<p class="ag-vacio">${dia ? 'Nada este día.' : 'Todavía no hay partidos ni eventos publicados este mes.'}</p>`;
  $('agPrepara').classList.toggle('hidden', datos.published !== false);
}

async function carga() {
  show('agLoading'); dia = '';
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
  pintaMes(); pintaResumen(); pintaLista();
  show('agView');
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

$('agPrev').addEventListener('click', () => { mes = mesVecino(mes, -1); carga(); });
$('agNext').addEventListener('click', () => { mes = mesVecino(mes, 1); carga(); });
$('agVerTodo').addEventListener('click', () => { dia = ''; pintaMes(); pintaLista(); });
$('agPoster').addEventListener('click', poster);
$('agComparte').addEventListener('click', comparte);
$('agReintentar').addEventListener('click', carga);
propagaClub();
carga();
