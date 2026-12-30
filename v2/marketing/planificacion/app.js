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
  porMes, proximos, pendientes, avance, aGuardar, anoInicial, sumaDias } from '/v2/marketing/planificacion/plan.js';

const boot = await bootstrapProtectedShell({ active: 'planificacion', title: 'Planificación anual' });
if (!boot) throw new Error('No access');
const org = boot.ctx.organization_id;
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LLAVE = `tos:planificacion:${org}`;
const hoyMx = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(new Date());
let guardado = {}; try { guardado = JSON.parse(localStorage.getItem(LLAVE) || '{}'); } catch { /* sin almacenamiento */ }
let ano = Number(guardado.ano) || anoInicial(hoyMx()), vista = ['armar', 'ano', 'proximos', 'pendientes'].includes(guardado.vista) ? guardado.vista : 'armar';
let d = null, abierto = null, arr = null, tragaClick = false, eligiendo = null, guia = { id: '', paso: 1 };
const recuerda = () => { try { localStorage.setItem(LLAVE, JSON.stringify({ ano, vista })); } catch { /* igual sirve */ } };
const dice = (t, el = 'paMsg') => { $(el).textContent = t || ''; };
/* Aviso flotante abajo, como en iOS: se ve aunque estés a media página. */
let toastT = 0;
function toast(html, ms = 6000) {
  const t = $('paToast'); clearTimeout(toastT);
  t.innerHTML = html; t.hidden = false; requestAnimationFrame(() => t.classList.add('ve'));
  toastT = setTimeout(() => { t.classList.remove('ve'); setTimeout(() => { t.hidden = true; }, 250); }, ms);
}
const vibra = (ms = 8) => { try { navigator.vibrate?.(ms); } catch { /* no hay */ } };
const error = (e) => String(e?.message || e || 'No se pudo').replace(/^.*?:\s*/, '');

function pintaArte() {
  const m = window.__tosBranding, a = arteDelClub(m), src = !m ? '' : esTannery(m) ? '/brand/tano/tano-cabeza.webp' : a.figura;
  document.documentElement.style.setProperty('--id-sello', a.sello ? `url("${a.sello}")` : 'none');
  $('cvTano').innerHTML = src ? `<img src="${esc(src)}" alt="" decoding="async">` : '';
}
window.addEventListener('tanneros:branding', pintaArte); pintaArte();

async function carga(limpia = true) {
  if (limpia) dice('');
  $('paAnoTxt').textContent = ano;
  try { d = await rpc('v2_annual_plan', { organization_id: org, year: ano }); if (!d) throw new Error('No llegó la planeación. Intenta de nuevo.'); }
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

/* ---------- Arma tu año: el calendario del año para acomodar ----------
   Mich (29/12/2026): "imagínate un calendario anual… solo acomódalo,
   arrástralo… y ya después llenamos la ficha". Cada ficha es el MISMO evento
   del calendario: se arrastra a su día, se toca para llenar la ficha y se
   publica. Moverlo conserva su duración y la anticipación de su fecha límite. */
const DIAS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const entre = (a, b) => Math.round((Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10)) - Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10))) / 864e5);
const pad = (n) => String(n).padStart(2, '0');
const ficha = (e, sig) => `<button type="button" class="pa-ev t-${grupoDe(e.type)} ${e.visibility === 'families' ? 'pub' : 'oc'}${sig === e.id ? ' siguiente' : ''}${eligiendo === e.id ? ' elegido' : ''}" data-ev="${esc(e.id)}" title="${esc(`${e.title} · ${textoRango(e.date, e.endDate)}${e.visibility === 'families' ? ' · Publicado' : ' · Sin publicar'}`)}">${esc(e.title)}</button>`;
function vistaArmar() {
  const ev = (d.events || []).filter((e) => e.status !== 'cancelled').sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  const hechos = ev.filter((e) => e.visibility === 'families').length, pct = ev.length ? Math.round((hechos / ev.length) * 100) : 0;
  const porDia = new Map(), rango = new Set(), hoy = hoyMx(), sigId = d.canPlan ? ev.find((e) => e.visibility !== 'families')?.id : '';
  for (const e of ev) {
    if (!porDia.has(e.date)) porDia.set(e.date, []); porDia.get(e.date).push(e);
    if (e.endDate) for (let k = 1, f = sumaDias(e.date, 1); k < 120 && f <= e.endDate; k++, f = sumaDias(f, 1)) rango.add(f);
  }
  const susp = new Map((d.suspensions || []).map((x) => [x.date, x.reason || 'Sin entrenamiento']));
  const meses = MESES.map((nombre, m) => {
    const off = (new Date(Date.UTC(ano, m, 1)).getUTCDay() + 6) % 7, n = new Date(Date.UTC(ano, m + 1, 0)).getUTCDate();
    const celdas = Array.from({ length: off }, () => '<div class="pa-c vacio" aria-hidden="true"></div>');
    for (let dia = 1; dia <= n; dia++) {
      const k = `${ano}-${pad(m + 1)}-${pad(dia)}`, dow = (off + dia - 1) % 7, s = susp.get(k);
      const cls = ['pa-c', dow === 2 ? 'mie' : '', dow >= 3 ? 'tarde' : '', rango.has(k) ? 'rango' : '', s ? 'susp' : '', k === hoy ? 'hoy' : ''].filter(Boolean).join(' ');
      celdas.push(`<div class="${cls}" data-dia="${k}"${s ? ` title="${esc(s)}"` : ''}><span>${dia}</span>${(porDia.get(k) || []).map((e) => ficha(e, sigId)).join('')}</div>`);
    }
    return `<section class="cv-carta pa-mini"><h2>${esc(nombre)}</h2><div class="pa-sem">${DIAS.map((x) => `<i>${x}</i>`).join('')}</div><div class="pa-mes-grid">${celdas.join('')}</div></section>`;
  }).join('');
  const sig = d.canPlan ? ev.find((e) => e.visibility !== 'families') : null;
  if (sig && guia.id !== sig.id) guia = { id: sig.id, paso: 1 };
  const pasos = ['¿Qué día?', '¿Hora y lugar?', '¿Publicamos?'];
  const barra = `<ol class="pa-stepper">${pasos.map((t, i) => `<li class="${i + 1 < guia.paso ? 'hecho' : i + 1 === guia.paso ? 'ahora' : ''}"><b>${i + 1 < guia.paso ? '✓' : i + 1}</b><span>${t}</span></li>`).join('')}</ol>`;
  let paso = '';
  if (sig && guia.paso === 1) {
    const aviso = avisoDelDia(sig);
    paso = `<p class="pa-q">¿La <b>${esc(sig.title)}</b> va este día?</p>
      <div class="pa-fecha-grande"><small>${esc(textoFecha(sig.date).split(' ')[0])}</small><strong>${esc(sig.date.slice(8, 10).replace(/^0/, ''))}</strong><span>${esc(MESES[+sig.date.slice(5, 7) - 1])}${sig.endDate ? ` · hasta el ${esc(textoFecha(sig.endDate))}` : ''}</span></div>
      ${aviso ? `<p class="pa-aviso">${esc(aviso)}</p>` : ''}
      <div class="pa-grandes"><button type="button" class="pa-gb si" data-paso="2">Sí, ese día</button><button type="button" class="pa-gb otro" data-cambia="${esc(sig.id)}">Otro día</button></div>`;
  } else if (sig && guia.paso === 2) {
    paso = `<p class="pa-q">¿A qué hora y dónde es la <b>${esc(sig.title)}</b>?</p>
      <label class="pa-campo"><span>Hora</span><input type="time" id="guiaHora" value="${esc(sig.time || '')}"></label>
      <label class="pa-campo"><span>Lugar</span><input type="text" id="guiaLugar" value="${esc(sig.location || '')}" placeholder="Ej. Cancha principal"></label>
      <div class="pa-grandes"><button type="button" class="pa-gb si" data-guarda="${esc(sig.id)}">Siguiente</button><button type="button" class="pa-gb otro" data-paso="3">Todavía no sé</button></div>`;
  } else if (sig) {
    paso = `<p class="pa-q">¿Publicamos la <b>${esc(sig.title)}</b>?</p>
      <p class="pa-explica">Sale en el calendario del club y la ven todas las familias.</p>
      <div class="pa-grandes"><button type="button" class="pa-gb si enorme" data-confirma="${esc(sig.id)}">Publicar</button><button type="button" class="pa-gb otro" data-paso="1">Regresar</button></div>`;
  }
  const coach = !ev.length ? `<p class="pa-q">Toca cualquier día del calendario para poner tu primer evento.</p>`
    : hechos === ev.length ? `<div class="pa-fin"><strong>¡Año listo!</strong><p class="pa-explica">Los ${ev.length} eventos ya están en el calendario. Para agregar otro, toca un día.</p></div>`
    : sig ? `<p class="pa-evento-n">Evento ${hechos + 1} de ${ev.length}</p>${barra}${paso}` : `<p class="pa-q">${hechos} de ${ev.length} publicados.</p>`;
  return `<section class="cv-carta pa-coach">
      <div class="pa-progreso"><i class="pa-barra grande" aria-hidden="true"><b style="width:${pct}%"></b></i><strong>${hechos}/${ev.length}</strong></div>
      ${coach}</section>
    <h2 class="pa-tu-ano">Tu año${d.canPlan ? ' <small>Arrastra un evento para cambiarlo de día, o toca un día para agregar otro.</small>' : ''}</h2>
    <div class="pa-anual${eligiendo ? ' eligiendo' : ''}">${meses}</div>`;
}
async function mueve(id, dia) {
  const e = (d.events || []).find((x) => x.id === id);
  if (!e || !dia || e.date === dia) return;
  if (Number(dia.slice(0, 4)) !== ano) return;
  const delta = entre(e.date, dia), antes = { ...e };
  const nuevo = { ...e, date: dia, endDate: e.endDate ? sumaDias(e.endDate, delta) : '', planDeadline: e.planDeadline ? sumaDias(e.planDeadline, delta) : '' };
  Object.assign(e, { date: nuevo.date, endDate: nuevo.endDate || null, planDeadline: nuevo.planDeadline || null }); pinta();
  try {
    await rpc('v2_save_planned_event', { organization_id: org, event: aGuardar(nuevo) });
    const aviso = avisoDelDia(nuevo);
    toast(`<span><b>${esc(e.title)}</b> · ${esc(textoRango(nuevo.date, nuevo.endDate))}${antes.visibility === 'families' ? '<small>Las familias ya ven la nueva fecha.</small>' : ''}${aviso ? `<small class="pa-aviso-corto">${esc(aviso)}</small>` : ''}</span><button type="button" class="pa-deshacer" data-deshacer="${esc(id)}">Deshacer</button>`);
    document.querySelector(`[data-dia="${dia}"]`)?.classList.add('cayo');
    deshacer = antes;
    await carga(false);
  } catch (err) { Object.assign(e, antes); pinta(); toast(esc(error(err))); }
}
async function confirma(id) {
  const e = (d.events || []).find((x) => x.id === id); if (!e) return;
  try {
    if (e.reviewDate) await rpc('v2_save_planned_event', { organization_id: org, event: aGuardar(e) });
    await rpc('v2_publish_planned_event', { organization_id: org, event_id: id, publish: true });
    vibra(15);
    const faltan = (d.events || []).filter((x) => x.status !== 'cancelled' && x.visibility !== 'families' && x.id !== id).length;
    guia = { id: '', paso: 1 };
    toast(`<span><b>¡Listo! ${esc(e.title)}</b> ya está en el calendario.<small>${faltan ? `Te ${faltan === 1 ? 'falta 1' : `faltan ${faltan}`}. Vas muy bien.` : 'Año completo.'}</small></span>`, 3500);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    await carga(false);
  } catch (err) { toast(esc(error(err))); }
}
async function guardaPaso2(id) {
  const e = (d.events || []).find((x) => x.id === id); if (!e) return;
  const time = $('guiaHora').value, location = $('guiaLugar').value.trim();
  try {
    if (time !== (e.time || '') || location !== (e.location || '')) await rpc('v2_save_planned_event', { organization_id: org, event: aGuardar({ ...e, time, location }) });
    guia.paso = 3; await carga(false);
  } catch (err) { toast(esc(error(err))); }
}
function eligeDia(id) {
  const e = (d.events || []).find((x) => x.id === id); if (!e) return;
  eligiendo = id; pinta();
  document.querySelector(`[data-dia="${e.date}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  toast(`<span><b>Toca el día nuevo</b> en el calendario.</span><button type="button" class="pa-deshacer" data-cancela>Cancelar</button>`, 20000);
}
let deshacer = null;

function pinta() {
  const ev = d.events || [], pub = ev.filter((e) => e.visibility === 'families').length, hoy = hoyMx();
  const atras = proximos(d, hoy); const nAtras = atras.atrasados.length + atras.tareasAtrasadas.length;
  $('paResumen').textContent = [`${ev.length} ${ev.length === 1 ? 'actividad' : 'actividades'}`, `${pub} ${pub === 1 ? 'publicada' : 'publicadas'}`,
    `${(d.suspensions || []).length} sin entreno`, nAtras ? `${nAtras} atrasado${nAtras === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · ');
  $('paAcciones').hidden = !d.canPlan || vista === 'armar';
  $('paSiguiente').textContent = d.nextYearEvents ? `Ver ${ano + 1} (${d.nextYearEvents} en borrador)` : `Crear planificación ${ano + 1}`;
  for (const b of $('paVistas').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.vista === vista));
  $('paCuerpo').innerHTML = vista === 'armar' ? vistaArmar() : vista === 'proximos' ? vistaProximos() : vista === 'pendientes' ? vistaPendientes() : vistaAno();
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
  try { await rpc('v2_save_planned_event', { organization_id: org, event: datos }); $('paEditor').close(); toast('<span><b>Guardado.</b> Ya está en el calendario del club.</span>', 3500); await carga(false); }
  catch (e) { dice(error(e), 'peMsg'); }
});
$('pePublica').addEventListener('click', async () => {
  const publicar = abierto.visibility !== 'families';
  dice(publicar ? 'Publicando…' : 'Ocultando…', 'peMsg');
  try {
    if (publicar && abierto.reviewDate) await rpc('v2_save_planned_event', { organization_id: org, event: leeEditor() });
    await rpc('v2_publish_planned_event', { organization_id: org, event_id: abierto.id, publish: publicar });
    $('paEditor').close(); toast(publicar ? '<span><b>Publicado.</b> Ya lo ven las familias en su calendario.</span>' : '<span><b>Oculto.</b> Las familias ya no lo ven.</span>', 3500); await carga(false);
  } catch (e) { dice(error(e), 'peMsg'); }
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
  if (tragaClick) { tragaClick = false; return; }
  const c = ev.target.closest('[data-confirma]'); if (c) { confirma(c.dataset.confirma); return; }
  const m = ev.target.closest('[data-cambia]'); if (m) { eligeDia(m.dataset.cambia); return; }
  const ps = ev.target.closest('[data-paso]'); if (ps) { guia.paso = Number(ps.dataset.paso); pinta(); document.querySelector('.pa-coach')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
  const gd = ev.target.closest('[data-guarda]'); if (gd) { guardaPaso2(gd.dataset.guarda); return; }
  if (eligiendo) {
    const dd = ev.target.closest('[data-dia]'); if (!dd) return;
    const id = eligiendo; eligiendo = null; $('paToast').classList.remove('ve'); if (guia.id === id) guia.paso = 2; mueve(id, dd.dataset.dia); return;
  }
  const f = ev.target.closest('[data-ev]');
  if (f) { const e = (d.events || []).find((x) => x.id === f.dataset.ev); if (e) abreEditor(e); return; }
  const dia = ev.target.closest('[data-dia]');
  if (dia && d.canPlan) abreEditor(null, dia.dataset.dia);
});
/* Arrastrar con dedo o mouse (pointer events; HTML5 drag no sirve en el celular). */
$('paCuerpo').addEventListener('pointerdown', (ev) => {
  const f = ev.target.closest('[data-ev]');
  if (!f || !d?.canPlan || ev.button > 0) return;
  arr = { id: f.dataset.ev, x: ev.clientX, y: ev.clientY, el: f, fantasma: null, sobre: null };
});
function sueltaArrastre() {
  if (!arr) return null;
  const a = arr; arr = null;
  if (a.fantasma) { a.fantasma.remove(); a.el.classList.remove('moviendo'); document.body.classList.remove('pa-arrastrando'); a.sobre?.classList.remove('sobre'); }
  return a;
}
window.addEventListener('pointermove', (ev) => {
  if (!arr) return;
  if (!arr.fantasma) {
    if (Math.hypot(ev.clientX - arr.x, ev.clientY - arr.y) < 6) return;
    arr.fantasma = arr.el.cloneNode(true); arr.fantasma.classList.add('pa-fantasma'); arr.fantasma.removeAttribute('data-ev');
    document.body.append(arr.fantasma); arr.el.classList.add('moviendo'); document.body.classList.add('pa-arrastrando'); vibra();
  }
  ev.preventDefault();
  arr.fantasma.style.transform = `translate(${ev.clientX - 24}px, ${ev.clientY - 16}px)`;
  const dia = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('[data-dia]') || null;
  if (arr.sobre !== dia) { arr.sobre?.classList.remove('sobre'); dia?.classList.add('sobre'); arr.sobre = dia; if (dia) vibra(4); }
  if (ev.clientY < 80) window.scrollBy(0, -14); else if (ev.clientY > window.innerHeight - 80) window.scrollBy(0, 14);
}, { passive: false });
window.addEventListener('pointerup', () => {
  const a = sueltaArrastre(); if (!a?.fantasma) return;
  tragaClick = true; setTimeout(() => { tragaClick = false; }, 0);
  if (a.sobre) { vibra(12); mueve(a.id, a.sobre.dataset.dia); }
});
window.addEventListener('pointercancel', sueltaArrastre);
$('paToast').addEventListener('click', async (ev) => {
  if (ev.target.closest('[data-cancela]')) { eligiendo = null; $('paToast').classList.remove('ve'); pinta(); return; }
  if (!ev.target.closest('[data-deshacer]') || !deshacer) return;
  const antes = deshacer; deshacer = null; toast('Regresando…');
  try { await rpc('v2_save_planned_event', { organization_id: org, event: aGuardar(antes) }); toast(`<span><b>${esc(antes.title)}</b> regresó al ${esc(textoFecha(antes.date))}.</span>`, 3500); await carga(false); }
  catch (err) { toast(esc(error(err))); }
});
$('paVistas').addEventListener('click', (ev) => { const b = ev.target.closest('[data-vista]'); if (!b) return; vista = b.dataset.vista; recuerda(); pinta(); });
$('paAntes').addEventListener('click', () => { ano -= 1; recuerda(); carga(); });
$('paDespues').addEventListener('click', () => { ano += 1; recuerda(); carga(); });
$('paNuevo').addEventListener('click', () => abreEditor(null, ano === Number(hoyMx().slice(0, 4)) ? hoyMx() : `${ano}-01-01`));
$('paSiguiente').addEventListener('click', abreSiguiente);
for (const dl of document.querySelectorAll('dialog')) {
  dl.addEventListener('click', (ev) => { if (ev.target === dl || ev.target.closest('[data-cierra]')) dl.close(); });
}
await carga();
