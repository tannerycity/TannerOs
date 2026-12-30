/* PLANIFICACIÓN ANUAL (29/12/2026). Presidencia: "Una sola fuente de
 * información, múltiples vistas y cero duplicidad". Lo que aquí se crea o se
 * mueve es el mismo evento del Calendario: sale en el calendario del staff, en
 * Formación y, cuando se publica, en la agenda pública y en Centro Tanner.
 * Las tareas y checklists son los Pendientes de Marketing (/ideas/).
 * Los permisos los revisa la base (r1–r3): aquí sólo se esconde lo que no toca. */
import { bootstrapProtectedShell, rpc, $ } from '/v2/shell.js';
import { arteDelClub } from '/v2/ideas/hero.js';
import { esTannery } from '/v2/plataforma.js';
import { TIPOS, PREP, IMPACTOS, MESES, grupoDe, nombreTipo, nombrePrep, nombreImpacto, textoFecha, textoRango, avisoDelDia,
  porMes, proximos, pendientes, avance, leeCarga, aGuardar, anoInicial } from '/v2/marketing/planificacion/plan.js';

const boot = await bootstrapProtectedShell({ active: 'planificacion', title: 'Planificación anual' });
if (!boot) throw new Error('No access');
const org = boot.ctx.organization_id;
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LLAVE = `tos:planificacion:${org}`;
const hoyMx = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(new Date());
let guardado = {}; try { guardado = JSON.parse(localStorage.getItem(LLAVE) || '{}'); } catch { /* sin almacenamiento */ }
let ano = Number(guardado.ano) || anoInicial(hoyMx()), vista = ['armar', 'ano', 'proximos', 'pendientes'].includes(guardado.vista) ? guardado.vista : 'armar';
let d = null, abierto = null, cargaFilas = [];
const recuerda = () => { try { localStorage.setItem(LLAVE, JSON.stringify({ ano, vista })); } catch { /* igual sirve */ } };
const dice = (t, el = 'paMsg') => { $(el).textContent = t || ''; };
const error = (e) => String(e?.message || e || 'No se pudo').replace(/^.*?:\s*/, '');

function pintaArte() {
  const m = window.__tosBranding, a = arteDelClub(m), src = !m ? '' : esTannery(m) ? '/brand/tano/tano-cabeza.webp' : a.figura;
  document.documentElement.style.setProperty('--id-sello', a.sello ? `url("${a.sello}")` : 'none');
  $('cvTano').innerHTML = src ? `<img src="${esc(src)}" alt="" decoding="async">` : '';
}
window.addEventListener('tanneros:branding', pintaArte); pintaArte();

async function carga() {
  dice('');
  $('paAnoTxt').textContent = ano;
  try { d = await rpc('v2_annual_plan', { organization_id: org, year: ano }); }
  catch (e) { $('paCuerpo').innerHTML = `<p class="pa-vacio">${esc(error(e))}</p>`; return; }
  pinta();
}

/* ---------- Piezas ---------- */
const chip = (t, cls = '') => `<span class="pa-chip ${cls}">${esc(t)}</span>`;
function filaEvento(e, { conLimite = true } = {}) {
  const g = grupoDe(e.type), hora = e.allDay ? '' : e.time ? e.time : 'Horario por confirmar';
  const chips = [chip(nombreTipo(e.type), `t-${g}`),
    e.visibility === 'families' ? chip('Publicado', 'publicado') : chip(e.draft ? `Borrador ${e.year}` : 'Oculto', 'oculto'),
    e.prepStatus ? chip(nombrePrep(e.prepStatus), `p-${e.prepStatus}`) : '',
    e.impact && e.impact !== 'none' ? chip(e.impact === 'suspended' ? 'Suspende entreno' : 'Modifica entreno', `i-${e.impact}`) : '',
    e.reviewDate ? chip('Revisa la fecha', 'revisa') : '', e.status === 'cancelled' ? chip('Cancelado', 'cancelado') : ''].join('');
  const tareas = (e.tasks || []).map((t) => avance(t.checklist)).reduce((a, x) => ({ hechos: a.hechos + x.hechos, total: a.total + x.total }), { hechos: 0, total: 0 });
  const pie = [hora, e.categories?.length ? e.categories.join(' · ') : 'Todo el club',
    conLimite && e.planDeadline ? `Aprobar antes del ${textoFecha(e.planDeadline)}` : '',
    tareas.total ? `Checklist ${tareas.hechos}/${tareas.total}` : ''].filter(Boolean).join(' · ');
  return `<button type="button" class="pa-fila t-${g}" data-evento="${esc(e.id)}">
    <span class="pa-dia"><small>${esc(textoFecha(e.date).split(' ')[0])}</small><b>${esc(e.date.slice(8, 10).replace(/^0/, ''))}</b></span>
    <span class="pa-que"><strong>${esc(e.title)}</strong>${e.endDate ? `<em>${esc(textoRango(e.date, e.endDate))}</em>` : ''}<span class="pa-chips">${chips}</span><small>${esc(pie)}</small></span></button>`;
}
const filaSuspension = (s) => `<div class="pa-fila susp"><span class="pa-dia"><small>${esc(textoFecha(s.date).split(' ')[0])}</small><b>${esc(s.date.slice(8, 10).replace(/^0/, ''))}</b></span>
  <span class="pa-que"><strong>Sin entrenamiento</strong><small>${esc([s.reason, s.categorias?.length ? s.categorias.join(' · ') : 'Todo el club'].filter(Boolean).join(' · '))}</small></span></div>`;
function filaTarea(t) {
  const a = avance(t.checklist), vence = t.dueDate ? `Para el ${textoFecha(t.dueDate)}` : 'Sin fecha';
  return `<a class="pa-tarea" href="/ideas/"><span><strong>${esc(t.title)}</strong><small>${esc([vence, t.ownerName || 'Sin responsable', a.total ? `${a.hechos}/${a.total}` : ''].filter(Boolean).join(' · '))}</small></span>
    ${a.total ? `<i class="pa-barra" aria-hidden="true"><b style="width:${Math.round((a.hechos / a.total) * 100)}%"></b></i>` : ''}</a>`;
}
const bloque = (titulo, cuerpo, vacio) => `<section class="cv-carta pa-bloque"><h2>${esc(titulo)}</h2>${cuerpo || `<p class="pa-vacio">${esc(vacio)}</p>`}</section>`;

/* ---------- Vistas ---------- */
function vistaAno() {
  const temp = (d.seasons || []).map((s) => {
    const ev = s.evaluations || {};
    const evs = [ev.inicial && `Evaluación inicial ${textoRango(ev.inicial.desde, ev.inicial.hasta)}`, ev.final && `final ${textoRango(ev.final.desde, ev.final.hasta)}`].filter(Boolean).join(' · ');
    return `<div class="pa-temp"><strong>${esc(s.name)}</strong><small>${esc(textoRango(s.startsOn, s.endsOn))}${evs ? ` · ${esc(evs)}` : ''}</small></div>`;
  }).join('');
  const meses = porMes(d).map((m) => `<section class="cv-carta pa-mes" id="mes-${m.i + 1}"><h2>${esc(MESES[m.i])}</h2>
    ${m.items.length ? m.items.map((x) => x.k === 'evento' ? filaEvento(x.e) : filaSuspension(x.s)).join('') : '<p class="pa-vacio">Nada planeado.</p>'}</section>`).join('');
  return `${temp ? `<div class="pa-temps">${temp}</div>` : ''}<div class="pa-meses">${meses}</div>`;
}
function vistaProximos() {
  const hoy = hoyMx(), p = proximos(d, hoy);
  return [bloque(`Este mes · ${MESES[Number(hoy.slice(5, 7)) - 1]}`, p.esteMes.map((e) => filaEvento(e)).join(''), 'Nada que ejecutar este mes en este año.'),
    bloque('Preparar · próximos 60 días', p.preparar.map((e) => filaEvento(e)).join(''), 'Nada por preparar en los próximos 60 días.'),
    bloque('Atrasado', [...p.atrasados.map((e) => filaEvento(e)), ...p.tareasAtrasadas.map(filaTarea)].join(''), 'Nada atrasado. Así se juega.')].join('');
}
function vistaPendientes() {
  const p = pendientes(d, hoyMx());
  return [bloque('Atrasados', p.atrasados.map(filaTarea).join(''), 'Nada atrasado.'),
    bloque('Este mes', p.esteMes.map(filaTarea).join(''), 'Nada para este mes.'),
    bloque('Después', p.despues.map(filaTarea).join(''), 'Nada más adelante.'),
    p.hechas.length ? `<p class="pa-ayuda">${p.hechas.length} ${p.hechas.length === 1 ? 'pendiente hecho' : 'pendientes hechos'}. Se editan en <a href="/ideas/">Pendientes</a>.</p>` : ''].join('');
}

/* ---------- Arma tu año: paso 1 fecha, paso 2 detalles, paso 3 publicar ----------
   Mich (29/12/2026): "ya tenemos estos eventos… defínelos, pum, pum, pum…
   Agendar y publicar y ya que salga". Cada tarjeta es el mismo evento del
   calendario; al publicar sale en el calendario, la agenda pública y Centro Tanner. */
const PASOS = (e) => [Boolean(e.date) && !e.reviewDate, Boolean(e.time || e.location || e.allDay), e.visibility === 'families'];
function tarjetaArmar(e) {
  const pasos = PASOS(e), listo = pasos[2], aviso = avisoDelDia(e);
  const paso = (n, t, ok) => `<li class="${ok ? 'ok' : ''}"><i aria-hidden="true">${ok ? '✓' : n}</i>${esc(t)}</li>`;
  return `<article class="cv-carta pa-armar${listo ? ' listo' : ''}" data-armar="${esc(e.id)}">
    <header><span class="pa-chip t-${grupoDe(e.type)}">${esc(nombreTipo(e.type))}</span><h3>${esc(e.title)}</h3></header>
    <ol class="pa-pasos">${paso(1, 'Fecha', pasos[0])}${paso(2, 'Hora y lugar', pasos[1])}${paso(3, 'Publicado', pasos[2])}</ol>
    ${listo ? `<p class="pa-hecho">Ya está en el calendario: ${esc(textoRango(e.date, e.endDate))}${e.time ? ` · ${esc(e.time)}` : ''}${e.location ? ` · ${esc(e.location)}` : ''}</p>
      <button type="button" class="pa-btn claro" data-evento="${esc(e.id)}">Cambiar</button>`
    : `<div class="pa-rapido">
      <label>Fecha<input type="date" data-campo="date" value="${esc(e.date || '')}"></label>
      <label>Hora <small>(si ya la sabes)</small><input type="time" data-campo="time" value="${esc(e.time || '')}"></label>
      <label class="ancho">Lugar <small>(opcional)</small><input type="text" data-campo="location" value="${esc(e.location || '')}" placeholder="Cancha principal"></label>
    </div>
    ${e.reviewDate && e.originalDate ? `<p class="pa-nota">El año pasado fue el ${esc(textoFecha(e.originalDate))}. Confirma la fecha.</p>` : ''}
    <p class="pa-aviso" data-aviso${aviso ? '' : ' hidden'}>${esc(aviso)}</p>
    <div class="pa-botones"><button type="button" class="pa-btn" data-publicar="${esc(e.id)}">Agendar y publicar</button>
      <button type="button" class="pa-btn claro" data-evento="${esc(e.id)}">Más detalles</button></div>
    <p class="pa-msg" data-msg></p>`}
  </article>`;
}
function vistaArmar() {
  const ev = (d.events || []).filter((e) => e.status !== 'cancelled').sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  const hechos = ev.filter((e) => e.visibility === 'families').length, pct = ev.length ? Math.round((hechos / ev.length) * 100) : 0;
  const faltan = ev.filter((e) => e.visibility !== 'families'), listos = ev.filter((e) => e.visibility === 'families');
  const meta = !ev.length ? 'Agrega el primer evento del año.' : hechos === ev.length ? '¡Año completo! Todo está en el calendario.' : `Te faltan ${ev.length - hechos}. Uno por uno: confirma la fecha y publica.`;
  return `<section class="cv-carta pa-meta"><div><strong>${hechos} de ${ev.length} listos</strong><small>${esc(meta)}</small></div>
      <i class="pa-barra grande" aria-hidden="true"><b style="width:${pct}%"></b></i></section>
    <div class="pa-armar-lista">${faltan.map(tarjetaArmar).join('')}</div>
    ${d.canPlan ? `<article class="cv-carta pa-armar nuevo"><header><h3>Otro evento</h3></header>
      <div class="pa-rapido"><label class="ancho">Nombre<input type="text" id="paNuevoNombre" placeholder="Posada Tanner"></label>
      <label>Fecha<input type="date" id="paNuevoFecha" min="${ano}-01-01" max="${ano}-12-31"></label>
      <label>Hora <small>(si ya la sabes)</small><input type="time" id="paNuevoHora"></label></div>
      <p class="pa-aviso" id="paNuevoAviso" hidden></p>
      <div class="pa-botones"><button type="button" class="pa-btn" id="paNuevoPublicar">Agendar y publicar</button></div><p class="pa-msg" id="paNuevoMsg"></p></article>` : ''}
    ${listos.length ? `<h2 class="pa-sub-listos">Ya en el calendario</h2><div class="pa-armar-lista">${listos.map(tarjetaArmar).join('')}</div>` : ''}`;
}
async function agendaYPublica(base, campos, msg) {
  const datos = aGuardar({ ...base, ...campos });
  if (!datos.title) { msg.textContent = 'Falta el nombre.'; return; }
  if (!datos.date) { msg.textContent = 'Falta la fecha.'; return; }
  if (Number(datos.date.slice(0, 4)) !== ano) { msg.textContent = `La fecha tiene que ser de ${ano}.`; return; }
  msg.textContent = 'Agendando…';
  try {
    const id = (await rpc('v2_save_planned_event', { organization_id: org, event: datos })) || base.id;
    await rpc('v2_publish_planned_event', { organization_id: org, event_id: id, publish: true });
    dice(`Listo: ${datos.title} ya está en el calendario y lo ven las familias.`);
    await carga();
  } catch (e) { msg.textContent = error(e); }
}

function pinta() {
  const ev = d.events || [], pub = ev.filter((e) => e.visibility === 'families').length, hoy = hoyMx();
  const atras = proximos(d, hoy); const nAtras = atras.atrasados.length + atras.tareasAtrasadas.length;
  $('paResumen').textContent = [`${ev.length} ${ev.length === 1 ? 'actividad' : 'actividades'}`, `${pub} ${pub === 1 ? 'publicada' : 'publicadas'}`,
    `${(d.suspensions || []).length} sin entreno`, nAtras ? `${nAtras} atrasado${nAtras === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · ');
  $('paAcciones').hidden = !d.canPlan;
  $('paSiguiente').textContent = d.nextYearEvents ? `Ver ${ano + 1} (${d.nextYearEvents} en borrador)` : `Crear planificación ${ano + 1}`;
  for (const b of $('paVistas').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.vista === vista));
  $('paCuerpo').innerHTML = vista === 'armar' ? vistaArmar() : vista === 'proximos' ? vistaProximos() : vista === 'pendientes' ? vistaPendientes() : vistaAno();
  if (!d.canPlan) for (const el of $('paCuerpo').querySelectorAll('.pa-armar input, [data-publicar]')) el.disabled = true;
}

/* ---------- Editor ---------- */
const opciones = (lista, sel) => lista.map(([v, t]) => `<option value="${esc(v)}"${v === sel ? ' selected' : ''}>${esc(t)}</option>`).join('');
function abreEditor(e = null, fecha = '') {
  abierto = e ? { ...e } : { type: 'institutional', date: fecha || `${ano}-01-01`, categoryIds: [], impact: 'none', prepStatus: 'sin_iniciar', recurring: true };
  const x = abierto;
  $('peTitulo').textContent = e ? 'Editar actividad' : 'Nueva actividad';
  $('peBorrador').hidden = !x.draft;
  $('peBorrador').textContent = x.draft ? `Borrador ${x.year}${x.originalDate ? `: el año pasado fue el ${textoFecha(x.originalDate)} ${x.originalDate.slice(0, 4)}` : ''}. Revisa la fecha antes de publicar.` : '';
  $('peNombre').value = x.title || ''; $('peTipo').innerHTML = opciones(TIPOS.some(([v]) => v === x.type) ? TIPOS : [...TIPOS, [x.type, nombreTipo(x.type)]], x.type);
  $('peFecha').value = x.date || ''; $('peFin').value = x.endDate || ''; $('peHora').value = x.time || ''; $('peLugar').value = x.location || '';
  $('peCats').innerHTML = (d.categories || []).map((c) => `<label class="pa-cat"><input type="checkbox" value="${esc(c.id)}"${(x.categoryIds || []).includes(c.id) ? ' checked' : ''}><span>${esc(c.name)}</span></label>`).join('');
  $('peDesc').value = x.description || ''; $('peArea').value = x.area || '';
  $('peDueno').innerHTML = `<option value="">Sin asignar</option>${(d.people || []).map((p) => `<option value="${esc(p.id)}"${p.id === x.ownerId ? ' selected' : ''}>${esc(p.name)} · ${esc(p.role)}</option>`).join('')}`;
  $('pePrep').innerHTML = opciones(PREP, x.prepStatus || 'sin_iniciar'); $('peLimite').value = x.planDeadline || '';
  $('peImpacto').innerHTML = opciones(IMPACTOS, x.impact || 'none'); $('peImpNota').value = x.impactNote || '';
  $('peRecurrente').checked = Boolean(x.recurring);
  $('peTareas').innerHTML = (x.tasks || []).length ? `<h3 class="pa-sub">Preparación</h3>${x.tasks.map(filaTarea).join('')}` : '';
  const pub = x.visibility === 'families';
  $('pePublica').hidden = !e; $('pePublica').textContent = pub ? 'Ocultar para familias' : 'Publicar para familias';
  for (const el of $('peForm').querySelectorAll('input,select,textarea')) el.disabled = !d.canPlan;
  $('peForm').querySelector('[type=submit]').hidden = !d.canPlan; if (!d.canPlan) $('pePublica').hidden = true;
  dice('', 'peMsg'); avisa(); $('paEditor').showModal();
}
function leeEditor() {
  return aGuardar({ ...abierto, title: $('peNombre').value, type: $('peTipo').value, date: $('peFecha').value, endDate: $('peFin').value,
    time: $('peHora').value, location: $('peLugar').value, description: $('peDesc').value, area: $('peArea').value, ownerId: $('peDueno').value,
    categoryIds: [...$('peCats').querySelectorAll('input:checked')].map((i) => i.value), prepStatus: $('pePrep').value,
    planDeadline: $('peLimite').value, impact: $('peImpacto').value, impactNote: $('peImpNota').value, recurring: $('peRecurrente').checked,
    allDay: abierto.allDay, year: abierto.year || '' });
}
function avisa() { const t = avisoDelDia(leeEditor()); $('peAviso').hidden = !t; $('peAviso').textContent = t; }

$('peForm').addEventListener('input', avisa);
$('peForm').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const datos = leeEditor();
  if (!datos.title || !datos.date) { dice('Falta el nombre o la fecha.', 'peMsg'); return; }
  dice('Guardando…', 'peMsg');
  try { await rpc('v2_save_planned_event', { organization_id: org, event: datos }); $('paEditor').close(); dice('Guardado. Ya está en el calendario del club.'); await carga(); }
  catch (e) { dice(error(e), 'peMsg'); }
});
$('pePublica').addEventListener('click', async () => {
  const publicar = abierto.visibility !== 'families';
  dice(publicar ? 'Publicando…' : 'Ocultando…', 'peMsg');
  try {
    if (publicar && abierto.reviewDate) await rpc('v2_save_planned_event', { organization_id: org, event: leeEditor() });
    await rpc('v2_publish_planned_event', { organization_id: org, event_id: abierto.id, publish: publicar });
    $('paEditor').close(); dice(publicar ? 'Publicado: ya lo ven las familias en su calendario.' : 'Oculto: las familias ya no lo ven.'); await carga();
  } catch (e) { dice(error(e), 'peMsg'); }
});

/* ---------- Carga múltiple ---------- */
function vistaCarga() {
  cargaFilas = leeCarga($('pcTexto').value, ano, d?.events || []);
  const buenas = cargaFilas.filter((f) => f.ok);
  $('pcVista').innerHTML = cargaFilas.length ? `<ol>${cargaFilas.map((f) => `<li class="${f.ok ? 'ok' : 'no'}"><strong>${esc(f.ok || f.dup ? `${textoRango(f.date, f.endDate)} · ${f.title}` : f.linea)}</strong>
    <small>${esc(f.ok ? [nombreTipo(f.type), f.aviso].filter(Boolean).join(' · ') : f.error)}</small></li>`).join('')}</ol>` : '';
  $('pcCargar').disabled = !buenas.length;
  $('pcCargar').textContent = buenas.length ? `Cargar ${buenas.length} ${buenas.length === 1 ? 'actividad' : 'actividades'}` : 'Cargar';
}
$('pcTexto').addEventListener('input', vistaCarga);
$('pcCargar').addEventListener('click', async () => {
  const buenas = cargaFilas.filter((f) => f.ok).map((f) => aGuardar({ ...f, prepStatus: 'sin_iniciar', impact: 'none', recurring: false }));
  if (!buenas.length) return;
  $('pcCargar').disabled = true; dice('Cargando…', 'pcMsg');
  try {
    const r = await rpc('v2_bulk_planned_events', { organization_id: org, events: buenas });
    $('paCargaHoja').close(); $('pcTexto').value = ''; vistaCarga();
    const s = r?.skipped?.length || 0;
    dice(`Listo: ${r?.created || 0} cargada${r?.created === 1 ? '' : 's'}${s ? `, ${s} ya existía${s === 1 ? '' : 'n'}` : ''}. Quedan ocultas hasta que las publiques.`);
    await carga();
  } catch (e) { dice(error(e), 'pcMsg'); $('pcCargar').disabled = false; }
});

/* ---------- Año siguiente ---------- */
function abreSiguiente() {
  if (d.nextYearEvents) { ano += 1; recuerda(); carga(); return; }
  const rec = (d.events || []).filter((e) => e.recurring && e.seriesKey && e.status !== 'cancelled');
  $('psTitulo').textContent = `Crear planificación ${ano + 1}`;
  $('psCuerpo').innerHTML = `<p>Se copian <strong>${rec.length}</strong> ${rec.length === 1 ? 'actividad que se repite' : 'actividades que se repiten'} como <strong>borrador oculto</strong>:</p>
    <ul class="pa-lista"><li>Nombre, descripción, tipo, área, categorías e impacto.</li><li>La misma anticipación de la fecha límite.</li><li>Los checklists, sin palomear, y el roadmap mensual.</li>
    <li>Los eventos de todo el club se sugieren en miércoles; la fecha de este año queda de referencia.</li></ul>
    <p>No se copian: estados, publicación, responsables, gastos, evidencias, invitados, sesiones, evaluaciones individuales, suspensiones ni días festivos.</p>
    <p class="pa-nota">Antes de publicar, cada fecha se revisa.</p>`;
  $('psCrear').disabled = !rec.length; dice('', 'psMsg'); $('paSigHoja').showModal();
}
$('psCrear').addEventListener('click', async () => {
  $('psCrear').disabled = true; dice('Creando…', 'psMsg');
  try {
    const r = await rpc('v2_create_next_year_plan', { organization_id: org, from_year: ano });
    $('paSigHoja').close(); ano = r?.year || ano + 1; recuerda();
    dice(`Borrador ${ano} listo: ${r?.created || 0} actividades y ${r?.tasks || 0} pendientes. Revisa cada fecha antes de publicar.`); await carga();
  } catch (e) { dice(error(e), 'psMsg'); $('psCrear').disabled = false; }
});

/* ---------- Eventos de la pantalla ---------- */
$('paCuerpo').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-evento]'); if (!b) return;
  const e = (d.events || []).find((x) => x.id === b.dataset.evento); if (e) abreEditor(e);
});
$('paCuerpo').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-publicar]');
  if (b) {
    const card = b.closest('[data-armar]'), e = (d.events || []).find((x) => x.id === b.dataset.publicar); if (!e) return;
    const campo = (k) => card.querySelector(`[data-campo="${k}"]`).value;
    agendaYPublica({ ...e }, { date: campo('date'), time: campo('time'), location: campo('location') }, card.querySelector('[data-msg]'));
    return;
  }
  if (ev.target.closest('#paNuevoPublicar')) {
    agendaYPublica({ type: 'institutional', categoryIds: [], impact: 'none', prepStatus: 'sin_iniciar', recurring: true },
      { title: $('paNuevoNombre').value, date: $('paNuevoFecha').value, time: $('paNuevoHora').value }, $('paNuevoMsg'));
  }
});
$('paCuerpo').addEventListener('input', (ev) => {
  const card = ev.target.closest('[data-armar]');
  if (card) {
    const e = (d.events || []).find((x) => x.id === card.dataset.armar), av = card.querySelector('[data-aviso]');
    if (e && av) { const t = avisoDelDia({ ...e, date: card.querySelector('[data-campo="date"]').value }); av.hidden = !t; av.textContent = t; }
  } else if (ev.target.id === 'paNuevoFecha') {
    const t = avisoDelDia({ type: 'institutional', categoryIds: [], date: ev.target.value }); $('paNuevoAviso').hidden = !t; $('paNuevoAviso').textContent = t;
  }
});
$('paVistas').addEventListener('click', (ev) => { const b = ev.target.closest('[data-vista]'); if (!b) return; vista = b.dataset.vista; recuerda(); pinta(); });
$('paAntes').addEventListener('click', () => { ano -= 1; recuerda(); carga(); });
$('paDespues').addEventListener('click', () => { ano += 1; recuerda(); carga(); });
$('paNuevo').addEventListener('click', () => abreEditor(null, ano === Number(hoyMx().slice(0, 4)) ? hoyMx() : `${ano}-01-01`));
$('paCarga').addEventListener('click', () => { dice('', 'pcMsg'); vistaCarga(); $('paCargaHoja').showModal(); });
$('paSiguiente').addEventListener('click', abreSiguiente);
for (const dl of document.querySelectorAll('dialog')) {
  dl.addEventListener('click', (ev) => { if (ev.target === dl || ev.target.closest('[data-cierra]')) dl.close(); });
}
await carga();
