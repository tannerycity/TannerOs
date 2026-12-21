/* VISORÍAS (29/10/2026, h53 · h54).
 *
 * Presidencia: "que pueda iniciar mi campaña para saber cuántos se
 * inscribieron, que los visores puedan ver sus datos... con sus fotos". Y
 * luego (h54): "que cada menor cuente con una autorización válida,
 * verificable y auditable antes de entrar a una visoría".
 *
 *   Inscritos   cuántos van, la liga, cada niño con su foto, su estado de
 *               acceso, "Llegó" y "Evaluar".
 *   Acceso      la hoja de la puerta: Autorizado, Pendiente, Revisión médica,
 *               Sin consentimiento, No apto. Sólo pasa Autorizado.
 *   Evento      lo legal del evento, el seguro real, las tres aprobaciones,
 *               los documentos y la bitácora. Sin eso la firma no abre.
 *   Incidentes  hechos, no culpas; nada se reescribe, se agrega.
 *
 * Detalle de cada niño: contacto, emergencia, quién firmó y cómo se verificó
 * (Fichajes). La ficha de salud sólo con el permiso "Visoría · Salud", con
 * motivo, y queda en la bitácora. El servidor no se la manda a nadie más.
 */
import { createClient } from '/v2/supabase-client.js';
import { usaFuncion } from '/v2/analitica-uso.js';
import { getSignedPhotoUrls } from '/v2/photo-cache.js';
import { nombreDelClub } from '/v2/club.js';
import { edad, filtra, porAnio, porCanal, PIERNA, DECISIONES, ligaDe, textoParaCompartir, DECIDE, resumenDecisiones,
  ACCESO, motivo as dicho, estadoDe, resumenAcceso, ordenaPorAcceso, PARENTESCO, VERIFICACION, CAMPOS_LEGALES, SEGURO, APROBACIONES, faltante } from '/v2/visorias/visorias.js';

const supabase = createClient('https://pacnegivzgxpanphrnwp.supabase.co', 'sb_publishable_XG-mi_NVeit5BSco9t9AaQ_pk8CU0QG',
  { auth: { persistSession: true, autoRefreshToken: true } });
const PHOTO_BUCKET = 'tanneros-prospect-photos';
const $ = id => document.getElementById(id);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const iniciales = x => `${(x.firstName || '?')[0]}${(x.lastName || '')[0] || ''}`.toUpperCase();
const hora = v => new Intl.DateTimeFormat('es-MX', { hour: 'numeric', minute: '2-digit' }).format(new Date(v));
const fecha = v => v ? new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Mexico_City' }).format(new Date(v)) : '';

let campanas = [], puedeMandar = false, slugActual = null, ctx = null, datos = null, fotos = {}, ver = 'todos', busca = '', evalua = null, vista = 'inscritos', evento = null, incidentes = null, verAcceso = 'todos';
async function rpc(n, p) { const { data, error } = await supabase.rpc(n, p); if (error) throw error; return data; }
function muestra(id) { ['loadingView', 'deniedView', 'view'].forEach(v => $(v).classList.toggle('hidden', v !== id)); }
function aviso(t, tipo) { const m = $('vsHoja')?.querySelector('.vs-hoja-msg') || $('vsMensaje'); m.textContent = t || ''; m.dataset.type = tipo || ''; m.classList.toggle('hidden', !t); if (t) m.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
const chip = x => { const k = estadoDe(x), a = ACCESO[k] || ACCESO.SIN_CONSENTIMIENTO; return `<em class="acc-${a.tono}" title="${esc(dicho(x.access?.reason))}">${esc(a.t)}</em>`; };

function pintaCampana() {
  const c = datos.campaign || {}, items = datos.items || [], n = items.length, cupo = c.capacity, llegaron = items.filter(x => x.arrivedAt).length;
  const anios = porAnio(items), canales = porCanal(items), r = resumenAcceso(items);
  $('vsCampana').innerHTML = `
    <div class="vs-cab"><div><p class="vs-eyebrow">VISORÍA${c.open === false ? ' · <span class="vs-terminada">TERMINADA</span>' : ''}</p><h1>${esc(c.title || 'Visoría')}</h1><p class="vs-sub">${esc(c.datesLabel || '')}${c.location ? ` · ${esc(c.location)}` : ''}</p></div>
      ${campanas.length > 1 ? `<label class="vs-elige"><span class="sr-only">Ver otra visoría</span><select id="vsElige" aria-label="Ver otra visoría">${campanas.map(k => `<option value="${esc(k.slug)}"${k.slug === c.slug ? ' selected' : ''}>${esc(k.title || k.slug)}${k.open ? '' : ' · terminada'}</option>`).join('')}</select></label>` : ''}</div>
    ${c.open === false ? `<div class="vs-terminada-aviso" role="status"><b>Esta visoría ya terminó.</b> No se borró nada: aquí están todos como quedaron. Para escribirles y darles seguimiento, ve a <a href="/v2/prospectos/?origen=visoria">Prospectos › Visorías</a>.</div>`
    : c.signingOpen ? '' : `<div class="vs-alerta" role="status"><b>Los papás todavía no pueden firmar.</b> Por ahora sólo apartan lugar. ${datos.canSeeContact ? 'Se abre cuando terminas los datos en <button type="button" class="vs-enlace" data-vista-ir="evento">Evento</button>.' : ''}</div>`}
    <div class="vs-numeros">
      <div class="vs-num grande"><b>${n}${cupo ? `<small> de ${cupo}</small>` : ''}</b><span>inscritos</span>${cupo ? `<div class="vs-barra"><i style="width:${Math.min(100, Math.round(n / cupo * 100))}%"></i></div>` : ''}</div>
      <div class="vs-num"><b>${r.AUTORIZADO}</b><span>pueden jugar</span></div>
      <div class="vs-num"><b>${llegaron}</b><span>llegaron</span></div>
    </div>
    ${c.open === false ? '' : `<div class="vs-liga"><span>${esc(ligaDe(c).replace('https://', ''))}</span><button type="button" class="vs-boton sec" data-copia>Copiar liga</button><a class="vs-boton" href="https://wa.me/?text=${encodeURIComponent(textoParaCompartir(c))}" target="_blank" rel="noopener">Compartir</a></div>`}
    ${pintaMando(c)}
    ${n ? `<div class="vs-desglose"><div><b>Por año</b>${anios.map(a => `<span>${a.anio} · ${a.n}</span>`).join('')}</div><div><b>Llegaron por</b>${canales.map(a => `<span>${esc(a.canal)} · ${a.n}</span>`).join('')}</div></div>` : ''}`;
}

/* La tarjeta del niño (03/11/2026). Presidencia: "que se vea una tarjeta
 * así bien chida... como las tenemos": el estilo de la credencial del club.
 * Cabecera azul noche con la foto en aro dorado, el nombre en Barlow y el
 * folio; abajo, sus datos en celdas y los botones de siempre. */
const ICO_DOC = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/></svg>';
const ICO_BOTE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/></svg>';
function tarjeta(x) {
  const e = edad(x.birthDate), foto = fotos[x.photoThumbPath] || fotos[x.photoPath];
  const pos = x.type === 'goalkeeper' ? 'Portero' : (x.position && x.position !== 'No sé' ? x.position : 'Jugador');
  const anio = String(x.birthDate || '').slice(0, 4);
  const celda = (t, v) => `<div><dt>${t}</dt><dd>${esc(v || '—')}</dd></div>`;
  const extras = `${x.photoPath ? '' : '<em class="falta">Sin foto</em>'}${x.evaluations ? `<em class="eval">${esc(x.verdict || `${x.evaluations} evaluación`)}</em>` : ''}${x.arrivedAt ? `<em class="ok">Llegó ${esc(hora(x.arrivedAt))}</em>` : ''}`;
  return `<article class="vs-carta${x.arrivedAt ? ' llego' : ''}" data-id="${esc(x.id)}">
    <header class="vs-carta-cab">
      <div class="vs-foto">${foto ? `<img src="${esc(foto)}" alt="" loading="lazy">` : `<span>${esc(iniciales(x))}</span>`}</div>
      <div class="vs-cab-txt">
        <small class="vs-folio">${esc(x.folio || 'VISORÍA')}</small>
        <b class="vs-nombre">${esc(x.firstName || '')}</b>
        <span class="vs-apellido">${esc(x.lastName || '')}</span>
      </div>
      <div class="vs-etiquetas vs-estado">${chip(x)}</div>
    </header>
    <dl class="vs-mini">${celda('Edad', e !== null ? `${e} años` : '')}${celda(x.category ? 'Categoría' : 'Año', x.category || anio)}${celda('Posición', pos)}${celda('Pierna', PIERNA[x.foot])}</dl>
    ${x.school || extras ? `<div class="vs-pie-carta">${x.school ? `<span class="vs-escuela">${esc(x.school)}</span>` : ''}<span class="vs-etiquetas">${extras}</span></div>` : ''}
    <div class="vs-acc">
      ${datos.canWrite ? `<button type="button" class="vs-llego${x.arrivedAt ? ' si' : ''}" data-llego>${x.arrivedAt ? 'Llegó' : 'Marcar llegada'}</button><button type="button" class="vs-evalua" data-evalua>Evaluar</button>` : ''}
    </div>
    ${datos.canSeeContact || puedeEliminar(x) ? `<div class="vs-links">
      ${datos.canSeeContact ? `<button type="button" class="vs-ver" data-ver-mas>${ICO_DOC}Ver su ficha</button>` : ''}
      ${puedeEliminar(x) ? `<button type="button" class="vs-eliminar" data-elimina aria-label="Eliminar a ${esc(x.firstName || '')}">${ICO_BOTE}Eliminar</button>` : ''}
    </div>` : ''}
  </article>`;
}

function pintaLista() {
  const items = filtra(datos.items || [], { ver, busca });
  $('vsLista').innerHTML = items.map(tarjeta).join('');
  const vacio = $('vsVacio'); vacio.classList.toggle('hidden', items.length > 0);
  vacio.textContent = (datos.items || []).length ? 'Nadie con ese filtro.' : 'Todavía no se inscribe nadie. Comparte la liga.';
  pintaEspera();
}

/* Lista de espera (h60, 03/11/2026). Presidencia: "si alguien se da de baja,
 * nosotros te sumamos... para no dejar ir esos leads". Cupo lleno no rechaza
 * a nadie: se registra aquí. Sumar le da su lugar y abre WhatsApp con su liga
 * personal para firmar. Las bajas también se quedan, por si regresan. */
function pintaEspera() {
  const box = $('vsEspera'); if (!box) return;
  const lista = Array.isArray(datos.waitlist) ? datos.waitlist : [];
  const espera = lista.filter(x => x.status === 'espera'), bajas = lista.filter(x => x.status === 'baja');
  if (!lista.length) { box.classList.add('hidden'); box.innerHTML = ''; return; }
  const c = datos.campaign || {}, n = (datos.items || []).length, hay = !c.capacity || n < c.capacity;
  const fila = x => `<li data-espera-id="${esc(x.id)}"><div><b>${esc(`${x.firstName} ${x.lastName}`)}</b>
      <small>${esc(x.folio || '')}${edad(x.birthDate) !== null ? ` · ${edad(x.birthDate)} años` : ''}${x.category ? ` · ${esc(x.category)}` : ''} · ${esc(x.guardian || '')}${x.status === 'baja' && x.dropReason ? ` · Baja: ${esc(x.dropReason)}` : ''}</small></div>
      ${datos.canWrite ? `<button type="button" class="vs-boton${hay ? '' : ' sec'}" data-suma ${hay ? '' : 'disabled title="Cupo lleno: primero da de baja a alguien"'}>Sumar</button>` : ''}</li>`;
  box.classList.remove('hidden');
  box.innerHTML = `${espera.length ? `<h2>Lista de espera <i>${espera.length}</i></h2>
      <p class="vs-sub">${hay ? 'Hay lugar: suma al primero de la lista y se abre WhatsApp con su liga para firmar.' : 'Cupo lleno. Cuando alguien se dé de baja, súmalos en orden.'}</p>
      <ol class="vs-espera-lista">${espera.map(fila).join('')}</ol>` : ''}
    ${bajas.length ? `<h2>Bajas <i>${bajas.length}</i></h2><p class="vs-sub">No se pierden: si regresan y hay lugar, súmalos.</p><ol class="vs-espera-lista baja">${bajas.map(fila).join('')}</ol>` : ''}`;
}
$('vsEspera')?.addEventListener('click', async e => {
  const b = e.target.closest('[data-suma]'); if (!b || b.disabled) return;
  const x = (datos.waitlist || []).find(i => i.id === b.closest('[data-espera-id]')?.dataset.esperaId); if (!x) return;
  b.disabled = true;
  try {
    const r = await rpc('v2_visoria_waitlist_add', { organization_id: ctx.organization_id, prospect_id: x.id });
    const url = `${ligaDe(datos.campaign)}#firmar=${r.token}`, wa = String(r.phone || '').replace(/\D/g, '').replace(/^(\d{10})$/, '52$1');
    const txt = `Hola ${r.guardian || ''}. ¡Se liberó un lugar! ${r.firstName} ya está inscrito a la visoría de ${nombreDelClub(ctx)}: ${datos.campaign?.datesLabel || ''}. Falta firmar el consentimiento con tu liga personal (no la compartas): ${url}`;
    if (wa) window.open(`https://wa.me/${wa}?text=${encodeURIComponent(txt)}`, '_blank', 'noopener');
    aviso(`${x.firstName} ya está inscrito.${wa ? ' Se abrió WhatsApp con su liga.' : ' No tiene WhatsApp: mándale la liga desde su ficha.'}`, 'success');
    await carga();
  } catch (err) { b.disabled = false; aviso(err.message || 'No se pudo sumar.'); }
});

/* La hoja de la puerta. Sólo AUTORIZADO entra; el motivo dice qué falta. */
function pintaAcceso() {
  const todos = datos.items || [], r = resumenAcceso(todos);
  const items = ordenaPorAcceso(todos).filter(x => verAcceso === 'todos' || estadoDe(x) === verAcceso)
    .filter(x => !busca || `${x.firstName} ${x.lastName} ${x.folio}`.toLowerCase().includes(busca.toLowerCase()));
  const boton = (k, t) => `<button type="button" data-acceso="${k}" aria-pressed="${verAcceso === k}">${t}${k === 'todos' ? '' : ` · ${r[k] || 0}`}</button>`;
  $('vsAcceso').innerHTML = `
    <div class="vs-seg vs-seg-acceso" role="group" aria-label="Estado">${boton('todos', 'Todos')}${boton('AUTORIZADO', 'Pueden jugar')}${boton('SIN_CONSENTIMIENTO', 'Falta firma')}${boton('PENDIENTE', 'Les falta un paso')}${boton('REVISION_MEDICA', 'Checar salud')}${boton('NO_APTO', 'Hoy no juegan')}</div>
    <ol class="vs-puerta">${items.map(x => `<li data-id="${esc(x.id)}" class="acc-${(ACCESO[estadoDe(x)] || {}).tono || 'falta'}">
      <div><b>${esc(`${x.firstName} ${x.lastName}`)}</b><small>${esc(x.folio || '')} · ${edad(x.birthDate) ?? '—'} años</small></div>
      <div class="vs-puerta-estado">${chip(x)}${x.access?.reason ? `<small>${esc(dicho(x.access.reason))}</small>` : ''}</div>
      ${datos.canSeeContact ? '<button type="button" class="vs-boton sec" data-ver-mas>Ver</button>' : ''}</li>`).join('') || '<li class="vs-vacio">Nadie aquí.</li>'}</ol>`;
}

function pinta() {
  pintaCampana();
  ['inscritos', 'acceso', 'evento', 'incidentes'].forEach(v => $(`vsVista_${v}`).classList.toggle('hidden', v !== vista));
  document.querySelectorAll('[data-vista]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.vista === vista)));
  $('vsTabEvento').classList.toggle('hidden', !datos.canSeeContact);
  document.querySelector('.vs-filtros').classList.toggle('hidden', vista === 'evento' || vista === 'incidentes');
  $('vsVer').classList.toggle('hidden', vista !== 'inscritos');
  if (vista === 'inscritos') pintaLista();
  if (vista === 'acceso') pintaAcceso();
  if (vista === 'evento') pintaEvento();
  if (vista === 'incidentes') pintaIncidentes();
}

async function cargaFotos() {
  const rutas = (datos.items || []).map(x => x.photoThumbPath || x.photoPath).filter(Boolean);
  if (!rutas.length) return;
  try { fotos = { ...fotos, ...(await getSignedPhotoUrls(supabase, PHOTO_BUCKET, rutas)) }; if (vista === 'inscritos') pintaLista(); } catch { /* sin fotos se ven las iniciales */ }
}

async function carga() {
  datos = await rpc('v2_visoria_board', { organization_id: ctx.organization_id, slug: slugActual });
  /* h98: una visoría terminada se ve como quedó, sin mover nada. */
  if (datos?.campaign && datos.campaign.open === false) datos.canWrite = false;
  if (!datos?.campaign) { $('vsCampana').innerHTML = '<div class="vs-cab"><h1>Visorías</h1><p class="vs-sub">Todavía no hay una visoría abierta.</p></div>'; $('vsLista').innerHTML = ''; return; }
  pinta(); cargaFotos();
}

/* ---------- Hoja de cada niño ---------- */
function abreHoja(etiqueta) {
  cierraHoja();
  document.body.insertAdjacentHTML('beforeend', `<div id="vsFondo" class="vs-fondo"></div><section id="vsHoja" class="vs-hoja" role="dialog" aria-modal="true" aria-label="${esc(etiqueta)}"></section>`);
  document.body.style.overflow = 'hidden';
  $('vsFondo').onclick = cierraHoja;
  return $('vsHoja');
}
function cierraHoja() { evalua = null; $('vsHoja')?.remove(); $('vsFondo')?.remove(); document.body.style.overflow = ''; }

/* Hoja del inscrito, estilo Apple (20/11/2026, Presidencia: "tienes un chingo
   de botones... que sean menos botones, que se puedan hacer más cosas").
   Antes: hasta 10 botones apilados, varios en verde de sistema. Ahora:
     · Arriba, hasta 4 acciones redondas: WhatsApp, Liga (si falta firmar),
       Expediente y Salud. Lo que se hace todos los días, a un toque.
     · Si hay una tarea pendiente (verificar identidad o revisar facultades),
       un solo bloque con su botón.
     · Los datos, como lista.
     · Lo de vez en cuando (alerta, permiso de fotos) y lo delicado (anular,
       dar de baja, eliminar) en listas agrupadas al final, en renglones y no
       en botones gordos; lo delicado en rojo y aparte.
   Los data-* son los de siempre: accionHoja no cambia. */
const ICO_VS = {
  wa: '<path d="M21 11.5a8.5 8.5 0 0 1-12.4 7.6L3 21l1.9-5.4A8.5 8.5 0 1 1 21 11.5Z"/>',
  liga: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  doc: '<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4"/><path d="M10 13h5M10 17h5"/>',
  salud: '<path d="M12 21s-7-4.4-9.3-9A5.2 5.2 0 0 1 12 6a5.2 5.2 0 0 1 9.3 6c-2.3 4.6-9.3 9-9.3 9Z"/>'
};
const icoVs = n => `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICO_VS[n]}</svg>`;
function hojaRapidas(x, k, a, wa) {
  if (!(datos.canWrite || datos.canSeeContact)) return '';
  const r = [];
  if (wa) r.push(`<a class="vs-rapida" href="https://wa.me/${wa}" target="_blank" rel="noopener" aria-label="WhatsApp a ${esc(x.guardian || 'la familia')}"><span>${icoVs('wa')}</span>WhatsApp</a>`);
  if (a !== 'AUTORIZADO' || !k) r.push(`<button type="button" class="vs-rapida principal" data-manda-liga><span>${icoVs('liga')}</span>Mandar firma</button>`);
  if (k && x.hasCopy) r.push(`<button type="button" class="vs-rapida" data-expediente><span>${icoVs('doc')}</span>Hoja firmada</button>`);
  if (k && !x.hasCopy) r.push(`<button type="button" class="vs-rapida" data-genera><span>${icoVs('doc')}</span>Guardar hoja firmada</button>`);
  if (k && datos.canHealth) r.push(`<button type="button" class="vs-rapida" data-salud><span>${icoVs('salud')}</span>Salud</button>`);
  return r.length ? `<nav class="vs-rapidas" aria-label="Acciones">${r.join('')}</nav>` : '';
}
function hojaTarea(x, k, st) {
  if (!(datos.canWrite || datos.canSeeContact)) return '';
  let t = '';
  /* h97 (21/11/2026): firmar con su liga basta para jugar. Confirmar quién
     firmó ya no frena a nadie: queda opcional y plegado, por si un día hace
     falta (el expediente dice la verdad: confirmado o no). */
  if (k && st !== 'signed' && !x.verifiedAt) t += `<details class="vs-grupo vs-opcional"><summary><span>Confirmar quién firmó <em>opcional</em></span></summary><div class="vs-bloque vs-tarea"><b>¿Ya confirmaste que firmó su papá o su mamá?</b>
        <div class="vs-seg" role="group">${Object.entries(VERIFICACION).map(([m, tx], i) => `<button type="button" data-metodo="${m}" aria-pressed="${i === 0}">${tx}</button>`).join('')}</div>
        <input id="vsRef" maxlength="200" placeholder="¿Cómo? Ej. 'me escribió del 477…', 'le vi la INE en la entrada'">
        <button type="button" class="vs-guarda" data-verifica="${esc(k)}">Sí, ya lo confirmé</button></div></details>`;
  if (k && st === 'requires_review') t += `<div class="vs-bloque vs-tarea"><b>Firmó alguien que no es papá ni mamá. ¿Puede firmar por él?</b><textarea id="vsRevNota" rows="2" placeholder="¿Qué te enseñó? Ej. 'papel de tutela', 'es su abuela con permiso'"></textarea>
        <div class="vs-dos"><button type="button" class="vs-guarda" data-revisa="si">Sí puede</button><button type="button" class="vs-guarda rojo" data-revisa="no">No puede: que firmen sus papás</button></div></div>`;
  return t;
}
function hojaAcciones(x, k, st, a, wa) {
  if (!(datos.canWrite || datos.canSeeContact)) return '';
  const fila = (attr, t, rojo) => `<button type="button" class="vs-fila${rojo ? ' rojo' : ''}" ${attr}><span>${t}</span><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg></button>`;
  const otras = [fila('data-alerta', x.alert ? 'Ya puede jugar' : 'Que hoy no juegue'),
    x.imageConsent ? fila('data-quita-imagen', 'Ya no subir sus fotos') : ''].join('');
  const delicadas = [k ? fila('data-anula', 'Pedir que firmen otra vez', true) : '',
    datos.canWrite && datos.canSeeContact ? fila('data-baja', 'Sacarlo de la visoría', true) : '',
    puedeEliminar(x) ? fila('data-elimina', 'Borrar (si está repetido o fue prueba)', true) : ''].join('');
  return `<div class="vs-grupo">${otras}</div>${delicadas ? `<div class="vs-grupo">${delicadas}</div>` : ''}`;
}
function verDatos(x) {
  const h = abreHoja('Ficha de visoría'), em = x.emergencia || {}, wa = String(x.phone || '').replace(/\D/g, '');
  const fila = (t, v) => v ? `<div><dt>${t}</dt><dd>${esc(v)}</dd></div>` : '';
  const k = x.access?.consentId, st = x.access?.consentStatus, a = estadoDe(x);
  h.innerHTML = `<header class="vs-ev-cab"><div><h2>${esc(`${x.firstName} ${x.lastName}`)}</h2><p>${esc(x.folio || '')}</p></div><button type="button" class="vs-cierra" data-cierra aria-label="Cerrar">×</button></header>
    <div class="vs-estado-acceso acc-${(ACCESO[a] || {}).tono}"><b>${esc((ACCESO[a] || {}).t || a)}</b>${x.access?.reason ? `<span>${esc(dicho(x.access.reason))}</span>` : ''}</div>
    ${hojaRapidas(x, k, a, wa)}
    <dl class="vs-datos">${fila('Papá, mamá o tutor', x.guardian)}${fila('Es su', PARENTESCO[x.relationship] || '')}${fila('WhatsApp', x.phone)}${fila('Correo', x.email)}
      ${fila('Si pasa algo, llamar a', [em.nombre, em.telefono].filter(Boolean).join(' · '))}${fila('Quién lo recoge', x.recoge)}
      ${fila('Firmó', x.signedBy ? `${x.signedBy} · ${PARENTESCO[x.signedRelationship] || ''} · ${fecha(x.signedAt)}` : '')}
      ${fila('Confirmamos quién firmó', x.verifiedAt ? `${VERIFICACION[x.verification] || x.verification} · ${fecha(x.verifiedAt)}` : (k ? 'Todavía no' : ''))}
      ${fila('Ojo con la firma', x.reviewReason || '')}${fila('Fotos en redes', x.imageConsent ? 'Sí se pueden subir' : 'No subir')}
      ${x.transfer === true || x.transfer === false ? fila('Compartir con otro club', x.transfer ? 'Sí' : 'No') : ''}
      ${fila('Hoy no juega', x.alert ? (x.alertNote || 'Sí') : '')}</dl>
    ${hojaTarea(x, k, st)}
    ${hojaAcciones(x, k, st, a, wa)}`;
  h.onclick = e => accionHoja(e, x);
}

async function accionHoja(e, x) {
  const t = e.target, h = $('vsHoja'), k = x.access?.consentId;
  if (t.closest('[data-cierra]')) return cierraHoja();
  const m = t.closest('[data-metodo]');
  if (m) { h.querySelectorAll('[data-metodo]').forEach(b => b.setAttribute('aria-pressed', String(b === m))); return; }
  const corre = async (btn, fn, ok) => {
    btn.disabled = true;
    try { const r = await fn(); if (r?.error) throw new Error(r.error); cierraHoja(); aviso(ok, 'success'); await carga(); }
    catch (err) { btn.disabled = false; aviso(err.message || 'No se pudo.'); }
  };
  const v = t.closest('[data-verifica]');
  if (v) {
    const metodo = h.querySelector('[data-metodo][aria-pressed="true"]')?.dataset.metodo, ref = $('vsRef').value.trim();
    if (ref.length < 3) return aviso('Escribe cómo lo confirmaste.');
    return corre(v, () => rpc('v2_visoria_verify', { organization_id: ctx.organization_id, consent_id: k, method: metodo, reference: ref }), `Listo: confirmado quién firmó por ${x.firstName}.`);
  }
  const rv = t.closest('[data-revisa]');
  if (rv) {
    const nota = $('vsRevNota').value.trim(); if (nota.length < 5) return aviso('Escribe qué te enseñaron.');
    return corre(rv, () => rpc('v2_visoria_review', { organization_id: ctx.organization_id, consent_id: k, approve: rv.dataset.revisa === 'si', note: nota }), 'Listo, guardado.');
  }
  const an = t.closest('[data-anula]');
  if (an) {
    const motivo = await window.tosPrompt({ kicker: 'VISORÍA', required: true, title: '¿Por qué tienen que firmar otra vez?', message: 'Los papás reciben de nuevo la firma.', placeholder: 'Ej. cambió quien lo recoge', confirmText: 'Pedir firma' }); if (!motivo || motivo.trim().length < 5) return;
    return corre(an, () => rpc('v2_visoria_invalidate', { organization_id: ctx.organization_id, consent_id: k, reason: motivo.trim() }), 'Listo: sus papás tienen que firmar otra vez.');
  }
  const bj = t.closest('[data-baja]');
  if (bj) {
    const motivo = await window.tosPrompt({ kicker: 'VISORÍA', required: true, title: `¿Por qué sale ${x.firstName} de la visoría?`, message: 'Su lugar queda libre para otro niño.', placeholder: 'Ej. ya no puede venir', confirmText: 'Sacarlo', danger: true }); if (!motivo || motivo.trim().length < 3) return;
    return corre(bj, () => rpc('v2_visoria_drop', { organization_id: ctx.organization_id, prospect_id: x.id, reason: motivo.trim() }), `${x.firstName} quedó de baja. Hay un lugar libre: suma a alguien de la lista de espera.`);
  }
  /* Eliminar (h61): sólo para pruebas o duplicados; lo que tiene firma,
   * salud, incidente o evaluación no se borra: se da de baja. */
  const el = t.closest('[data-elimina]');
  if (el) { cierraHoja(); return eliminar(x, el); }
  const al = t.closest('[data-alerta]');
  if (al) {
    let nota = null;
    if (!x.alert) { nota = await window.tosPrompt({ kicker: 'VISORÍA', required: true, title: '¿Por qué no juega hoy?', message: 'Sin datos médicos.', placeholder: 'Ej. llegó sin tenis', confirmText: 'Que no juegue' }); if (!nota || nota.trim().length < 3) return; }
    return corre(al, () => rpc('v2_visoria_alert', { organization_id: ctx.organization_id, prospect_id: x.id, value: !x.alert, note: nota }), x.alert ? `${x.firstName} ya puede jugar.` : `${x.firstName} no juega hoy.`);
  }
  const qi = t.closest('[data-quita-imagen]');
  if (qi) {
    const fuente = await window.tosPrompt({ kicker: 'VISORÍA', required: true, title: '¿Cómo lo pidió la familia?', placeholder: 'Ej. WhatsApp de la mamá 29/10', confirmText: 'Ya no subir fotos' }); if (!fuente || fuente.trim().length < 3) return;
    return corre(qi, () => rpc('v2_visoria_media', { organization_id: ctx.organization_id, prospect_id: x.id, value: false, source: fuente.trim() }), 'Listo: ya no se suben sus fotos.');
  }
  const ml = t.closest('[data-manda-liga]');
  if (ml) {
    ml.disabled = true;
    try {
      const r = await rpc('v2_visoria_sign_link', { organization_id: ctx.organization_id, prospect_id: x.id });
      const url = `${ligaDe(datos.campaign)}#firmar=${r.token}`, wa = String(r.phone || '').replace(/\D/g, '').replace(/^(\d{10})$/, '52$1');
      const txt = `Hola ${r.guardian || ''}. Para que ${r.firstName} entre a la visoría de ${nombreDelClub(ctx)} falta tu firma. Es tu liga personal (no la compartas): ${url}`;
      window.open(`https://wa.me/${wa}?text=${encodeURIComponent(txt)}`, '_blank', 'noopener');
    } catch (err) { aviso(err.message || 'No se pudo crear la liga.'); }
    ml.disabled = false; return;
  }
  const ex = t.closest('[data-expediente],[data-genera]');
  if (ex) {
    ex.disabled = true;
    try {
      const { data, error } = await supabase.functions.invoke('visoria-expediente', { body: { action: ex.dataset.genera !== undefined ? 'build' : 'copy', consentId: k } });
      if (error || data?.error) throw new Error(data?.error || 'No se pudo.');
      if (data.url) window.open(data.url, '_blank', 'noopener'); else { cierraHoja(); aviso('Hoja firmada guardada.', 'success'); await carga(); }
    } catch (err) { aviso(err.message || 'No se pudo.'); }
    ex.disabled = false; return;
  }
  if (t.closest('[data-salud]')) return verSalud(x);
}

/* Ficha de salud: con motivo, auditada, y sólo con el permiso de salud. */
async function verSalud(x) {
  const motivo = await window.tosPrompt({ kicker: 'VISORÍA', required: true, title: '¿Para qué abres su ficha de salud?', message: 'Queda anotado.', placeholder: 'Ej. revisar antes de que juegue', confirmText: 'Abrir' });
  if (!motivo || motivo.trim().length < 3) return;
  try {
    const r = await rpc('v2_visoria_health', { organization_id: ctx.organization_id, consent_id: x.access.consentId, reason: motivo.trim() });
    if (r?.error) throw new Error('Tu perfil no tiene permiso para ver datos de salud.');
    const h = abreHoja('Ficha de salud'), R = { ninguna: 'Ninguna conocida', privado: 'Lo dirá en privado al coordinador', si: 'Sí' };
    const P = { condicion: 'Lesión o condición actual', alergias: 'Alergias', restriccion: 'Restricción médica', atencion: 'Atención o medicamento' };
    h.innerHTML = `<header class="vs-ev-cab"><div><h2>Salud · ${esc(x.firstName)}</h2><p>Es privado: no lo pases a chats.</p></div><button type="button" class="vs-cierra" data-cierra aria-label="Cerrar">×</button></header>
      <dl class="vs-datos">${Object.entries(P).map(([q, t]) => `<div><dt>${t}</dt><dd>${esc(R[r.answers?.[q]?.respuesta] || '—')}${r.answers?.[q]?.detalle ? `: ${esc(r.answers[q].detalle)}` : ''}</dd></div>`).join('')}
        <div><dt>Revisión</dt><dd>${esc({ no_requiere: 'No requiere', pendiente: 'Pendiente', apto: 'Apto', no_apto: 'No apto' }[r.reviewStatus] || r.reviewStatus)}${r.reviewNote ? ` · ${esc(r.reviewNote)}` : ''}</dd></div></dl>
      <textarea id="vsSaludNota" rows="2" placeholder="¿Qué platicaste con los papás?"></textarea>
      <div class="vs-dos"><button type="button" class="vs-guarda" data-apto="apto">Puede jugar</button><button type="button" class="vs-guarda rojo" data-apto="no_apto">Hoy no juega</button></div>`;
    h.onclick = async e => {
      if (e.target.closest('[data-cierra]')) return cierraHoja();
      const b = e.target.closest('[data-apto]'); if (!b) return;
      const nota = $('vsSaludNota').value.trim(); if (nota.length < 5) return aviso('Escribe qué platicaste con los papás.');
      b.disabled = true;
      try { await rpc('v2_visoria_health_review', { organization_id: ctx.organization_id, consent_id: x.access.consentId, decision: b.dataset.apto, note: nota }); cierraHoja(); aviso('Listo, guardado.', 'success'); await carga(); }
      catch (err) { b.disabled = false; aviso(err.message || 'No se pudo.'); }
    };
  } catch (e) { aviso(e.message || 'No se pudo abrir la ficha.'); }
}

/* ---------- Evento: lo legal, el seguro y las aprobaciones ---------- */
async function cargaEvento() {
  evento = await rpc('v2_visoria_setup', { organization_id: ctx.organization_id, slug: datos.campaign.slug });
}
function pintaEvento() {
  const box = $('vsEvento');
  if (!evento) { box.innerHTML = '<p class="vs-vacio">Cargando el evento…</p>'; cargaEvento().then(pintaEvento).catch(e => { box.innerHTML = `<p class="vs-vacio">${esc(e.message || 'No se pudo abrir.')}</p>`; }); return; }
  const c = evento.campaign, puede = evento.canAdmin, l = c.legal || {};
  const vigente = g => (evento.approvals || []).find(a => a.gate === g && a.current);
  const docs = evento.documents || [];
  const term = (datos.canAdmin || puedeMandar) ? `<div class="vs-bloque vs-termina"><b>${datos.campaign.open === false ? 'Esta visoría está terminada' : '¿Ya pasó la visoría?'}</b>
      <span>${datos.campaign.open === false ? 'Si la reabres, las familias vuelven a poder inscribirse.' : 'Termínala: nadie más se inscribe y no se borra nada. Después decides qué sigue con cada niño: fichar, prueba, próxima o no sigue.'}</span>
      <button type="button" class="vs-guarda${datos.campaign.open === false ? ' sec' : ' rojo'}" data-termina>${datos.campaign.open === false ? 'Reabrir visoría' : 'Terminar visoría'}</button></div>` : '';
  box.innerHTML = `${term}
    <div class="vs-bloque ${evento.missing.length ? 'falta' : 'ok'}"><b>${evento.missing.length ? 'La firma está cerrada' : 'La firma está abierta'}</b>
      ${evento.missing.length ? `<ul>${evento.missing.map(m => `<li>${esc(faltante(m))}</li>`).join('')}</ul>` : '<span>Todo aprobado para esta versión del evento.</span>'}
      <small>Huella del evento: ${esc(String(evento.eventHash).slice(0, 16))}… Si cambia algo importante (sede, organizador, seguro, evaluador, textos), las aprobaciones y las firmas anteriores dejan de valer solas.</small></div>
    <h3 class="vs-h3">Aprobaciones</h3>
    <div class="vs-aprob">${APROBACIONES.map(a => { const v = vigente(a.k); return `<div class="${v ? 'ok' : ''}"><b>${a.t}</b><small>${esc(a.ayuda)}</small>
      ${v ? `<span>Aprobada ${esc(fecha(v.approvedAt))} · ${esc(v.note)}</span>${puede ? `<button type="button" class="vs-boton sec" data-retira="${a.k}">Retirar</button>` : ''}` : (puede ? `<textarea data-nota-aprob="${a.k}" rows="2" placeholder="Quién revisó y cuándo (Ej. Lic. ..., 30/10/2026)"></textarea><button type="button" class="vs-boton" data-aprueba="${a.k}">Aprobar ${a.t.toLowerCase()}</button>` : '<span>Pendiente</span>')}</div>`; }).join('')}</div>
    <h3 class="vs-h3">Seguro</h3>
    <div class="vs-form">
      <div class="vs-seg vs-seg-col" role="radiogroup">${Object.entries(SEGURO).map(([k, t]) => `<button type="button" data-seguro="${k}" aria-pressed="${c.insurance === k}"${puede ? '' : ' disabled'}>${t}</button>`).join('')}</div>
      <label><span>Si hay seguro: aseguradora, póliza, qué cubre y límites</span><textarea id="vsSeguroDetalle" rows="3"${puede ? '' : ' disabled'}>${esc(c.insuranceDetail || '')}</textarea></label>
      <small>No se puede afirmar "sin seguro" ni "con seguro" sin verificarlo para este evento.</small></div>
    <h3 class="vs-h3">Datos legales del evento</h3>
    <div class="vs-form">
      <label><span>Sede (domicilio completo)</span><input id="vsSede" value="${esc(c.location || '')}"${puede ? '' : ' disabled'}></label>
      ${CAMPOS_LEGALES.map(f => `<label><span>${esc(f.t)}${f.opcional ? ' <em>opcional</em>' : ''}</span>${f.largo ? `<textarea data-legal="${f.k}" rows="3"${puede ? '' : ' disabled'}>${esc(l[f.k] || '')}</textarea>` : `<input data-legal="${f.k}" value="${esc(l[f.k] || '')}"${puede ? '' : ' disabled'}>`}${f.ayuda ? `<small>${esc(f.ayuda)}</small>` : ''}</label>`).join('')}
      ${puede ? '<button type="button" class="vs-guarda" data-guarda-evento>Guardar datos del evento</button>' : '<small>Sólo Presidencia edita y aprueba.</small>'}</div>
    <h3 class="vs-h3">Documentos</h3>
    <ul class="vs-docs">${docs.map(d => `<li><div><b>${esc(d.title)}</b><small>${esc(d.version)} · ${esc({ plantilla: 'Plantilla vigente', aprobado: 'Aprobado para esta visoría', reemplazado: 'Reemplazado', retirada: 'Retirada' }[d.status] || d.status)} · SHA-256 ${esc(String(d.hash).slice(0, 12))}…</small></div>
      <button type="button" class="vs-boton sec" data-doc="${esc(d.id)}">Ver</button>${puede && !d.campaign ? `<button type="button" class="vs-boton sec" data-nueva-version="${esc(d.kind)}">Nueva versión</button>` : ''}</li>`).join('')}</ul>
    <h3 class="vs-h3">Bitácora</h3>
    <ol class="vs-bitacora">${(evento.audit || []).map(a => `<li class="${a.result === 'rechazado' ? 'rechazo' : ''}"><time>${esc(fecha(a.at))}</time><span>${esc(a.action.replace(/_/g, ' '))}${a.result === 'rechazado' ? ' · rechazado' : ''}${a.reason ? ` · ${esc(a.reason)}` : ''}</span><small>${esc(a.kind)}</small></li>`).join('') || '<li>Sin movimientos.</li>'}</ol>`;
}

async function accionEvento(e) {
  const t = e.target, c = evento?.campaign;
  if (!c) return;
  const s = t.closest('[data-seguro]');
  if (s) { $('vsEvento').querySelectorAll('[data-seguro]').forEach(b => b.setAttribute('aria-pressed', String(b === s))); return; }
  const corre = async (btn, fn, ok) => {
    btn.disabled = true;
    try { const r = await fn(); if (r?.error) throw new Error(r.error); await cargaEvento(); await carga(); aviso(ok, 'success'); }
    catch (err) { btn.disabled = false; aviso(traduceError(err.message)); }
  };
  if (t.closest('[data-guarda-evento]')) {
    const legal = {}; $('vsEvento').querySelectorAll('[data-legal]').forEach(i => { legal[i.dataset.legal] = i.value.trim(); });
    const seguro = $('vsEvento').querySelector('[data-seguro][aria-pressed="true"]')?.dataset.seguro || c.insurance;
    return corre(t.closest('[data-guarda-evento]'), async () => {
      const r = await rpc('v2_visoria_setup_update', { organization_id: ctx.organization_id, campaign_id: c.id,
        changes: { legal, location: $('vsSede').value.trim(), insurance: seguro, insuranceDetail: $('vsSeguroDetalle').value.trim() } });
      if (r?.materialChange) setTimeout(() => aviso('Cambió algo importante: hay que aprobar de nuevo y las familias que ya firmaron firmarán la versión nueva.'), 50);
      return r;
    }, 'Datos del evento guardados.');
  }
  const ap = t.closest('[data-aprueba]');
  if (ap) {
    const nota = $('vsEvento').querySelector(`[data-nota-aprob="${ap.dataset.aprueba}"]`).value.trim();
    if (nota.length < 15) return aviso('Escribe quién revisó y cuándo (mínimo 15 letras).');
    return corre(ap, () => rpc('v2_visoria_approve', { organization_id: ctx.organization_id, campaign_id: c.id, gate: ap.dataset.aprueba, note: nota }), 'Aprobación registrada.');
  }
  const re = t.closest('[data-retira]');
  if (re) {
    const motivo = await window.tosPrompt({ kicker: 'VISORÍA', required: true, title: '¿Por qué se retira la aprobación?', message: 'La firma se cierra de inmediato.', confirmText: 'Retirar', danger: true }); if (!motivo || motivo.trim().length < 5) return;
    return corre(re, () => rpc('v2_visoria_revoke_approval', { organization_id: ctx.organization_id, campaign_id: c.id, gate: re.dataset.retira, reason: motivo.trim() }), 'Aprobación retirada.');
  }
  const d = t.closest('[data-doc]');
  if (d) {
    const doc = (evento.documents || []).find(x => x.id === d.dataset.doc); if (!doc) return;
    const h = abreHoja(doc.title);
    h.innerHTML = `<header class="vs-ev-cab"><div><h2>${esc(doc.title)}</h2><p>${esc(doc.version)} · SHA-256 ${esc(doc.hash)}</p></div><button type="button" class="vs-cierra" data-cierra aria-label="Cerrar">×</button></header><div class="vs-doc-texto">${esc(doc.body).replace(/\n/g, '<br>')}</div>`;
    h.onclick = ev => { if (ev.target.closest('[data-cierra]')) cierraHoja(); };
    return;
  }
  const nv = t.closest('[data-nueva-version]');
  if (nv) {
    const actual = (evento.documents || []).find(x => !x.campaign && x.kind === nv.dataset.nuevaVersion);
    const h = abreHoja('Nueva versión');
    h.innerHTML = `<header class="vs-ev-cab"><div><h2>Nueva versión</h2><p>La anterior se retira, no se borra. Requiere aprobar de nuevo y que las familias firmen otra vez.</p></div><button type="button" class="vs-cierra" data-cierra aria-label="Cerrar">×</button></header>
      <label class="vs-form"><span>Versión</span><input id="vsDocVer" value="${esc(actual?.version || '')}"></label>
      <label class="vs-form"><span>Título</span><input id="vsDocTit" value="${esc(actual?.title || '')}"></label>
      <textarea id="vsDocTexto" rows="14">${esc(actual?.body || '')}</textarea>
      <button type="button" class="vs-guarda" data-guarda-doc>Guardar como versión nueva</button>`;
    h.onclick = async ev => {
      if (ev.target.closest('[data-cierra]')) return cierraHoja();
      const b = ev.target.closest('[data-guarda-doc]'); if (!b) return;
      if ($('vsDocVer').value.trim() === actual?.version) return aviso('Usa un número de versión distinto.');
      b.disabled = true;
      try { await rpc('v2_visoria_template', { organization_id: ctx.organization_id, kind: nv.dataset.nuevaVersion, title: $('vsDocTit').value, body: $('vsDocTexto').value, version: $('vsDocVer').value }); cierraHoja(); await cargaEvento(); await carga(); aviso('Versión nueva guardada. Hay que aprobarla.', 'success'); }
      catch (err) { b.disabled = false; aviso(err.message || 'No se pudo.'); }
    };
  }
}
function traduceError(m = '') {
  if (/Event setup incomplete/.test(m)) return 'Faltan datos del evento antes de aprobar.';
  if (/Unresolved/.test(m)) return `Quedan campos sin llenar en los documentos: ${m.replace(/^.*: /, '')}`;
  if (/Approval note required/.test(m)) return 'Escribe quién revisó y cuándo.';
  if (/Not authorized/.test(m)) return 'Tu perfil no puede hacer esto.';
  if (/Possible duplicate player/.test(m)) return 'Ya hay un Tanner con el mismo nombre y fecha de nacimiento. Revísalo en Jugadores.';
  if (/Guardian contact required/.test(m)) return 'Para ficharlo falta el nombre o el teléfono del papá, mamá o tutor.';
  if (/Prospect name incomplete/.test(m)) return 'Para ficharlo falta su nombre completo (nombre y apellidos).';
  if (/Prospect birth date required/.test(m)) return 'Para ficharlo falta su fecha de nacimiento.';
  if (/Already a Tanner/.test(m)) return 'Ya es Tanner.';
  if (/Title required/.test(m)) return 'Ponle nombre a la visoría.';
  if (/Date required/.test(m)) return 'Elige el día de la visoría.';
  if (/Invalid capacity/.test(m)) return 'El cupo tiene que ser mayor a cero.';
  return m || 'No se pudo.';
}

/* ---------- Incidentes ---------- */
async function pintaIncidentes() {
  const box = $('vsIncidentes');
  if (!incidentes) { box.innerHTML = '<p class="vs-vacio">Cargando…</p>'; try { incidentes = await rpc('v2_visoria_incidents', { organization_id: ctx.organization_id, campaign_id: datos.campaign.id }); } catch (e) { box.innerHTML = `<p class="vs-vacio">${esc(e.message || 'No se pudo abrir.')}</p>`; return; } }
  box.innerHTML = `<p class="vs-recuerda">Se registran hechos, no culpas. Nada se reescribe: se agrega seguimiento. No mandes datos médicos a grupos de WhatsApp.</p>
    ${datos.canWrite ? '<button type="button" class="vs-guarda" data-nuevo-incidente>Registrar un incidente</button>' : ''}
    <ul class="vs-incidentes">${incidentes.map(i => `<li data-incidente="${esc(i.id)}" class="${i.closed ? 'cerrado' : ''}"><div><b>${esc(fecha(i.occurredAt))} · ${esc(i.place)}</b>${i.child ? `<small>${esc(i.child)}</small>` : ''}</div>
      <p>${esc(i.facts)}</p>${i.firstAid ? `<small>Primeros auxilios: ${esc(i.firstAid)}</small>` : ''}${i.emergencyCalled ? '<small>Se llamó a emergencias.</small>' : ''}${i.transfer ? `<small>Traslado: ${esc(i.transfer)}</small>` : ''}
      ${(i.entries || []).map(n => `<small class="vs-seguim">${esc(fecha(n.at))} · ${esc(n.kind)}: ${esc(n.note)}</small>`).join('')}
      <button type="button" class="vs-boton sec" data-seguimiento="${esc(i.id)}">Agregar seguimiento</button>${i.closed ? '' : `<button type="button" class="vs-boton sec" data-cierra-incidente="${esc(i.id)}">Cerrar</button>`}</li>`).join('') || '<li class="vs-vacio">Sin incidentes registrados.</li>'}</ul>`;
}
async function accionIncidentes(e) {
  const t = e.target;
  if (t.closest('[data-nuevo-incidente]')) {
    const h = abreHoja('Registrar incidente'), ahora = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    h.innerHTML = `<header class="vs-ev-cab"><div><h2>Registrar incidente</h2><p>Hechos objetivos: qué, cuándo, dónde, quién estaba, qué se hizo.</p></div><button type="button" class="vs-cierra" data-cierra aria-label="Cerrar">×</button></header>
      <div class="vs-form">
        <label><span>Cuándo</span><input id="viIncCuando" type="datetime-local" value="${ahora}"></label>
        <label><span>Dónde</span><input id="viIncDonde" maxlength="200" placeholder="Cancha 2, zona de calentamiento"></label>
        <label><span>Actividad</span><input id="viIncAct" maxlength="200"></label>
        <label><span>Niño o niña <em>opcional</em></span><select id="viIncNino"><option value="">—</option>${(datos.items || []).map(x => `<option value="${esc(x.id)}">${esc(`${x.firstName} ${x.lastName}`)}</option>`).join('')}</select></label>
        <label><span>Qué pasó</span><textarea id="viIncHechos" rows="4" maxlength="4000"></textarea></label>
        <label><span>Personas presentes</span><input id="viIncGente" maxlength="1000"></label>
        <label><span>Primeros auxilios</span><input id="viIncAux" maxlength="2000"></label>
        <label class="vs-check"><input id="viInc911" type="checkbox"> Se llamó al 911 / ambulancia</label>
        <label><span>Hora en que se avisó al tutor</span><input id="viIncTutor" type="datetime-local"></label>
        <label><span>Traslado <em>opcional</em></span><input id="viIncTraslado" maxlength="1000"></label>
        <button type="button" class="vs-guarda" data-guarda-incidente>Registrar</button></div>`;
    h.onclick = async ev => {
      if (ev.target.closest('[data-cierra]')) return cierraHoja();
      const b = ev.target.closest('[data-guarda-incidente]'); if (!b) return;
      const hechos = $('viIncHechos').value.trim(), donde = $('viIncDonde').value.trim();
      if (hechos.length < 10 || donde.length < 3) return aviso('Escribe dónde y qué pasó.');
      b.disabled = true;
      try {
        await rpc('v2_visoria_incident', { organization_id: ctx.organization_id, campaign_id: datos.campaign.id, payload: {
          occurredAt: new Date($('viIncCuando').value).toISOString(), place: donde, activity: $('viIncAct').value.trim(), prospectId: $('viIncNino').value || null,
          facts: hechos, peoplePresent: $('viIncGente').value.trim(), firstAid: $('viIncAux').value.trim(), emergencyCalled: $('viInc911').checked,
          guardianContactedAt: $('viIncTutor').value ? new Date($('viIncTutor').value).toISOString() : null, transfer: $('viIncTraslado').value.trim() } });
        cierraHoja(); incidentes = null; aviso('Incidente registrado.', 'success'); pintaIncidentes();
      } catch (err) { b.disabled = false; aviso(err.message || 'No se pudo.'); }
    };
    return;
  }
  const sg = t.closest('[data-seguimiento],[data-cierra-incidente]');
  if (sg) {
    const cierra = sg.dataset.cierraIncidente !== undefined, id = sg.dataset.seguimiento || sg.dataset.cierraIncidente;
    const nota = await window.tosPrompt({ kicker: 'VISORÍA', required: true, title: cierra ? '¿Cómo se cerró?' : 'Seguimiento', placeholder: cierra ? 'Seguimiento hecho, responsables' : 'Qué pasó', multiline: true, confirmText: 'Guardar' }); if (!nota || nota.trim().length < 3) return;
    try { await rpc('v2_visoria_incident_entry', { organization_id: ctx.organization_id, incident_id: id, kind: cierra ? 'cierre' : 'seguimiento', note: nota.trim() }); incidentes = null; pintaIncidentes(); }
    catch (err) { aviso(err.message || 'No se pudo.'); }
  }
}

/* ---------- Llegada y evaluación (h53) ---------- */
async function marcaLlegada(x, btn) {
  btn.disabled = true;
  try { const r = await rpc('v2_visoria_arrival', { organization_id: ctx.organization_id, prospect_id: x.id, value: !x.arrivedAt }); x.arrivedAt = r?.arrivedAt || null; if (x.arrivedAt) usaFuncion('llegada_visoria'); pinta(); }
  catch (e) { btn.disabled = false; aviso(e.message || 'No se pudo marcar.'); }
  if (!x.arrivedAt) return;
  if (estadoDe(x) !== 'AUTORIZADO') aviso(`${x.firstName} llegó, pero todavía NO puede jugar: ${(ACCESO[estadoDe(x)] || {}).t}. ${dicho(x.access?.reason)}`);
}

/* Evaluar: cuatro calificaciones de un toque, la decisión y una nota. */
function abreEvaluacion(x) {
  const h = abreHoja('Evaluar');
  evalua = { x, notas: { technical: null, physical: null, tactical: null, mental: null }, decision: 'follow', guardando: false };
  h.onclick = e => {
    if (e.target.closest('[data-cierra]')) return cierraHoja();
    const n = e.target.closest('[data-nota]'); if (n) { evalua.notas[n.dataset.campo] = Number(n.dataset.nota); return pintaEvaluacion(); }
    const d = e.target.closest('[data-decision]'); if (d) { evalua.decision = d.dataset.decision; return pintaEvaluacion(); }
    if (e.target.closest('[data-guarda]')) guardaEvaluacion();
  };
  pintaEvaluacion();
}
function pintaEvaluacion() {
  const h = $('vsHoja'); if (!h || !evalua) return; const { x, notas, decision } = evalua;
  const fila = (k, t) => `<div class="vs-ev-fila"><span>${t}</span><div>${[1, 2, 3, 4, 5].map(v => `<button type="button" data-campo="${k}" data-nota="${v}" aria-pressed="${notas[k] === v}">${v}</button>`).join('')}</div></div>`;
  const nota = h.querySelector('#vsNota')?.value || '';
  h.innerHTML = `<header class="vs-ev-cab"><div><h2>${esc(`${x.firstName} ${x.lastName}`)}</h2><p>${esc(x.folio || '')} · ${edad(x.birthDate) ?? '—'} años</p></div><button type="button" class="vs-cierra" data-cierra aria-label="Cerrar">×</button></header>
    ${fila('technical', 'Técnica')}${fila('physical', 'Físico')}${fila('tactical', 'Táctica')}${fila('mental', 'Actitud')}
    <div class="vs-ev-decision">${DECISIONES.map(d => `<button type="button" data-decision="${d.k}" aria-pressed="${decision === d.k}">${d.t}</button>`).join('')}</div>
    <textarea id="vsNota" rows="3" maxlength="2000" placeholder="Nota (opcional)">${esc(nota)}</textarea>
    <button type="button" class="vs-guarda" data-guarda${evalua.guardando ? ' disabled' : ''}>${evalua.guardando ? 'Guardando…' : 'Guardar evaluación'}</button>`;
}
async function guardaEvaluacion() {
  if (!evalua || evalua.guardando) return;
  const { x, notas, decision } = evalua, d = DECISIONES.find(v => v.k === decision), c = datos.campaign || {};
  const nota = $('vsNota').value.trim();
  evalua.guardando = true; pintaEvaluacion(); $('vsNota').value = nota;
  try {
    await rpc('v2_create_scouting_report', {
      organization_id: ctx.organization_id, prospect_id: x.id, observed_name: `${x.firstName} ${x.lastName}`, observed_at: new Date().toISOString(),
      observed_location: c.location || c.title || 'Visoría', player_position: x.type === 'goalkeeper' ? 'Portero' : (x.position || null), category: x.category || null,
      technical_score: notas.technical ? notas.technical * 2 : null, physical_score: notas.physical ? notas.physical * 2 : null,
      tactical_score: notas.tactical ? notas.tactical * 2 : null, mental_score: notas.mental ? notas.mental * 2 : null,
      star_quality: null, verdict: d.verdict, notes: nota || null, birth_date: x.birthDate || null, dominant_foot: PIERNA[x.foot] || null });
    x.evaluations = Number(x.evaluations || 0) + 1; x.verdict = d.verdict;
    cierraHoja(); pintaLista(); aviso(`Evaluación de ${x.firstName} guardada.`, 'success');
  } catch (e) { if (evalua) { evalua.guardando = false; pintaEvaluacion(); } aviso(e.message || 'No se pudo guardar la evaluación.'); }
}

/* Eliminar en un toque (03/11/2026). Presidencia: "que sea muchísimo más
 * fácil borrarlo". Botón en la tarjeta; un solo aviso con el motivo ya
 * escrito ("Registro de prueba"), se cambia si hace falta. Sólo quien
 * administra y sólo si no ha firmado (lo firmado se da de baja). */
const puedeEliminar = x => !!datos?.canAdmin && !x.signed && !x.access?.consentId;
async function eliminar(x, btn) {
  const motivo = await window.tosPrompt({ kicker: 'VISORÍA', title: `¿Borrar a ${x.firstName} ${x.lastName}?`, message: 'No se puede deshacer. Motivo:', value: 'Registro de prueba', confirmText: 'Borrar', danger: true });
  if (motivo === null) return;
  if (motivo.trim().length < 3) { aviso('Escribe el motivo (3 letras o más).'); return; }
  btn.disabled = true;
  try {
    await rpc('v2_visoria_delete', { organization_id: ctx.organization_id, prospect_id: x.id, reason: motivo.trim() });
    datos.items = (datos.items || []).filter(i => i.id !== x.id); pinta();
    aviso(`${x.firstName} se eliminó de la visoría.`, 'success');
    carga().catch(() => {});
  } catch (err) { btn.disabled = false; aviso(err.message || 'No se pudo eliminar.'); }
}
const niñoDe = el => (datos.items || []).find(i => i.id === el.closest('[data-id]')?.dataset.id);
$('vsLista').addEventListener('click', e => {
  const x = niñoDe(e.target); if (!x) return;
  const ll = e.target.closest('[data-llego]'); if (ll) return marcaLlegada(x, ll);
  if (e.target.closest('[data-evalua]')) return abreEvaluacion(x);
  if (e.target.closest('[data-ver-mas]')) return verDatos(x);
  const el = e.target.closest('[data-elimina]'); if (el) return eliminar(x, el);
});
$('vsAcceso').addEventListener('click', e => {
  const f = e.target.closest('[data-acceso]'); if (f) { verAcceso = f.dataset.acceso; return pintaAcceso(); }
  const x = niñoDe(e.target); if (x && e.target.closest('[data-ver-mas]')) verDatos(x);
});
$('vsEvento').addEventListener('click', accionEvento);
$('vsIncidentes').addEventListener('click', accionIncidentes);
$('vsVer').addEventListener('click', e => { const b = e.target.closest('[data-ver]'); if (!b) return; ver = b.dataset.ver; $('vsVer').querySelectorAll('[data-ver]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); pintaLista(); });
$('vsBusca').addEventListener('input', e => { busca = e.target.value; if (vista === 'acceso') pintaAcceso(); else pintaLista(); });
document.addEventListener('click', e => { const v = e.target.closest('[data-vista],[data-vista-ir]'); if (!v) return; vista = v.dataset.vista || v.dataset.vistaIr; pinta(); });
$('vsCampana').addEventListener('click', async e => {
  if (e.target.closest('[data-nueva-visoria]')) return nuevaVisoria();
  const dc = e.target.closest('[data-decide-abre]'); if (dc) return abreDecision(dc);
  if (!e.target.closest('[data-copia]')) return;
  const liga = ligaDe(datos?.campaign); try { await navigator.clipboard.writeText(liga); aviso('Liga copiada.', 'success'); } catch { aviso(liga); }
});

async function cargaCampanas() {
  try { campanas = await rpc('v2_visoria_campaigns', { organization_id: ctx.organization_id }) || []; } catch { campanas = []; }
}
async function cargaMando() {
  try { puedeMandar = !!(await rpc('v2_visoria_can_manage', { organization_id: ctx.organization_id })); } catch { puedeMandar = false; }
}
$('vsCampana').addEventListener('change', async e => {
  if (e.target.id !== 'vsElige') return;
  slugActual = e.target.value; evento = null; incidentes = null; fotos = {};
  try { await carga(); } catch (err) { aviso(err.message || 'No se pudo abrir esa visoría.'); }
});

/* h98: Presidencia termina o reabre la visoría. Nada se borra. */
async function terminaVisoria(btn) {
  const c = datos.campaign, abrir = c.open === false;
  const ok = window.tosConfirm ? await window.tosConfirm({ kicker: 'VISORÍA', title: abrir ? '¿Reabrir la visoría?' : '¿Terminar la visoría?',
    message: abrir ? 'Las familias podrán volver a inscribirse con la liga.' : `Ya nadie se podrá inscribir. Los ${(datos.items || []).length} inscritos, sus firmas y evaluaciones se quedan. La liga dirá que ya terminó y dejará anotar el WhatsApp para la próxima.`,
    confirmText: abrir ? 'Sí, reabrir' : 'Sí, terminar', cancelText: 'Cancelar', danger: !abrir })
    : false;
  if (!ok) return;
  btn.disabled = true;
  try {
    await rpc('v2_visoria_close', { organization_id: ctx.organization_id, campaign_id: c.id, open: abrir });
    slugActual = c.slug; evento = null; await cargaCampanas(); await carga();
    aviso(abrir ? 'Visoría reabierta.' : 'Visoría terminada. Ahora decide qué sigue con cada niño.', 'success');
    return true;
  } catch (err) { btn.disabled = false; aviso(traduceError(err.message)); return false; }
}
$('vsVista_evento').addEventListener('click', e => { const b = e.target.closest('[data-termina]'); if (b) terminaVisoria(b); });


/* ---------- Nueva visoría y "qué sigue" con cada niño (h137, 21/12/2026) ----------
 * Presidencia: "aquí en visorías sólo puedo hacer una... si pienso hacer otra,
 * cómo lo haría... y los niños que se registraron, cómo los mando a Fichajes
 * y luego a Tanners". Crear y decidir: Presidencia y Dirección deportiva.
 * Fichar sólo los pasa a Tanner; el pago va por separado (Cobranza). */
function pintaMando(c) {
  if (!(puedeMandar || datos.canSeeContact)) return '';
  const nueva = puedeMandar ? '<button type="button" class="vs-boton sec" data-nueva-visoria>+ Nueva visoría</button>' : '';
  const decide = c.open === false
    ? '<button type="button" class="vs-boton" data-decide-abre>Qué sigue con cada niño</button>'
    : (puedeMandar ? '<button type="button" class="vs-boton sec" data-decide-abre data-terminar>Terminar y decidir</button>' : '');
  return nueva || decide ? `<div class="vs-mando">${decide}${nueva}</div>` : '';
}

function nuevaVisoria() {
  const prev = datos?.campaign || {}, h = abreHoja('Nueva visoría');
  h.innerHTML = `<header class="vs-ev-cab"><div><h2>Nueva visoría</h2><p>Tiene su propia liga para inscribirse. Los niños de las anteriores no se mueven.</p></div><button type="button" class="vs-cierra" data-cierra aria-label="Cerrar">×</button></header>
    <div class="vs-hoja-msg inline-message hidden"></div>
    <div class="vs-form">
      <label><span>Nombre</span><input id="vsNvTitulo" maxlength="160" value="${esc(prev.title || `Visoría ${nombreDelClub(ctx)}`)}"></label>
      <label><span>Día</span><input id="vsNvDia" type="date"></label>
      <label><span>Cómo se lo dices a los papás <em>opcional</em></span><input id="vsNvTexto" maxlength="200" placeholder="Ej. Sábado 10 de enero · de 9:00 a 11:00 a.m."></label>
      <label><span>Lugar</span><input id="vsNvLugar" maxlength="300" value="${esc(prev.location || '')}"></label>
      <label><span>Cupo <em>opcional</em></span><input id="vsNvCupo" type="number" min="1" inputmode="numeric" value="${esc(prev.capacity || 30)}"></label>
      <small>Los datos legales se copian de la visoría anterior. Como es otro evento, Presidencia revisa el seguro y aprueba en <b>Evento</b> para que los papás puedan firmar. Mientras, ya pueden apartar lugar.</small>
    </div>
    <button type="button" class="vs-guarda" data-nv-guarda>Crear visoría</button>`;
  h.onclick = async ev => {
    if (ev.target.closest('[data-cierra]')) return cierraHoja();
    const b = ev.target.closest('[data-nv-guarda]'); if (!b) return;
    const dia = $('vsNvDia').value, cupo = $('vsNvCupo').value.trim();
    if (!dia) return aviso('Elige el día de la visoría.');
    b.disabled = true;
    try {
      const r = await rpc('v2_visoria_create', { organization_id: ctx.organization_id, title: $('vsNvTitulo').value, dates_label: $('vsNvTexto').value,
        location: $('vsNvLugar').value, starts_on: dia, capacity: cupo ? Number(cupo) : null });
      cierraHoja(); slugActual = r.slug; evento = null; incidentes = null; fotos = {}; vista = 'inscritos';
      await cargaCampanas(); await carga();
      aviso(`Visoría creada. Su liga: ${ligaDe(r).replace('https://', '')}`, 'success');
    } catch (err) { b.disabled = false; aviso(traduceError(err.message)); }
  };
}

let cierre = null;
async function abreDecision(btn) {
  if (btn?.dataset.terminar !== undefined && datos.campaign.open !== false) { if (!(await terminaVisoria(btn))) return; }
  const h = abreHoja('Qué sigue con cada niño');
  h.classList.add('vs-hoja-ancha');
  h.innerHTML = '<p class="vs-vacio">Cargando…</p>';
  h.onclick = accionDecision;
  try { cierre = await rpc('v2_visoria_cierre', { organization_id: ctx.organization_id, slug: datos.campaign.slug }); pintaDecision(); cargaFotosCierre(); }
  catch (err) { h.innerHTML = `<p class="vs-vacio">${esc(traduceError(err.message))}</p>`; }
}
async function cargaFotosCierre() {
  const rutas = (cierre?.items || []).map(x => x.photoThumbPath || x.photoPath).filter(r => r && !fotos[r]);
  if (!rutas.length) return;
  try { fotos = { ...fotos, ...(await getSignedPhotoUrls(supabase, PHOTO_BUCKET, rutas)) }; pintaDecision(); } catch { /* iniciales */ }
}
function filaDecision(x) {
  const k = x.tanner ? 'fichar' : x.decision?.k, d = DECIDE[k], puede = cierre.canDecide && !x.tanner;
  const foto = fotos[x.photoThumbPath || x.photoPath];
  const anio = x.birthDate ? String(x.birthDate).slice(0, 4) : '';
  const eval_ = x.evaluations ? `${x.score != null ? `${x.score}/10 · ` : ''}${esc(x.verdict || `${x.evaluations} evaluación${x.evaluations > 1 ? 'es' : ''}`)}` : 'Sin evaluar';
  const botones = puede ? `<div class="vs-dc-botones" role="group" aria-label="Decisión">${Object.entries(DECIDE).map(([kk, v]) =>
      `<button type="button" class="vs-dc-${v.tono}" data-decide="${kk}" aria-pressed="${k === kk}">${v.t}</button>`).join('')}</div>` : '';
  const prueba = k === 'prueba' && x.decision?.trialDate ? ` · ${esc(new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${x.decision.trialDate}T12:00:00Z`)))}` : '';
  return `<article class="vs-dc" data-id="${esc(x.id)}">
    <div class="vs-dc-cab"><span class="vs-dc-foto">${foto ? `<img src="${esc(foto)}" alt="">` : esc(iniciales(x))}</span>
      <div><b>${esc(`${x.firstName || ''} ${x.lastName || ''}`.trim())}</b><small>${esc([anio, x.position].filter(Boolean).join(' · '))}${anio || x.position ? ' · ' : ''}${eval_}</small></div>
      ${d ? `<em class="acc-${d.tono === 'neutro' ? 'aviso' : d.tono}">${esc(d.largo)}${prueba}</em>` : ''}</div>
    ${botones}
    <div class="vs-dc-extra hidden"></div></article>`;
}
function pintaDecision() {
  const h = $('vsHoja'); if (!h || !cierre) return;
  const items = cierre.items || [], r = resumenDecisiones(items);
  const llegaron = items.filter(x => x.arrivedAt), faltaron = items.filter(x => !x.arrivedAt);
  const sinDecidirFaltaron = faltaron.filter(x => !x.tanner && !x.decision);
  h.innerHTML = `<header class="vs-ev-cab"><div><h2>Qué sigue con cada niño</h2><p>${esc(cierre.campaign.title)} · ${r.decididos} de ${r.total} decididos</p></div><button type="button" class="vs-cierra" data-cierra aria-label="Cerrar">×</button></header>
    <div class="vs-hoja-msg inline-message hidden"></div>
    <div class="vs-dc-resumen"><span><b>${r.fichar}</b> Tanners</span><span><b>${r.prueba}</b> a prueba</span><span><b>${r.proxima}</b> próxima</span><span><b>${r.no_continua}</b> no siguen</span></div>
    ${cierre.canDecide ? '<p class="vs-dc-ayuda"><b>Fichar</b> lo da de alta como Tanner; la cuota queda pendiente para Cobranza. <b>Prueba</b> y <b>Próxima</b> lo dejan en Fichajes para darle seguimiento.</p>' : '<p class="vs-dc-ayuda">Deciden Presidencia y Dirección deportiva.</p>'}
    <h3 class="vs-h3">Llegaron (${llegaron.length})</h3>
    ${llegaron.map(filaDecision).join('') || '<p class="vs-vacio">Nadie marcado como llegó.</p>'}
    ${faltaron.length ? `<h3 class="vs-h3">No llegaron (${faltaron.length})</h3>
      ${cierre.canDecide && sinDecidirFaltaron.length ? `<button type="button" class="vs-boton sec" data-todos-proxima>Invitar a la próxima a los ${sinDecidirFaltaron.length} que faltan</button>` : ''}
      ${faltaron.map(filaDecision).join('')}` : ''}
    <a class="vs-boton sec" href="/v2/prospectos/?origen=visoria">Ver en Fichajes</a>`;
}
async function decide(id, decision, extra = {}) {
  await rpc('v2_visoria_decide', { organization_id: ctx.organization_id, prospect_id: id, decision, fecha_prueba: extra.fecha || null, note: extra.nota || null });
  const x = cierre.items.find(i => i.id === id);
  if (x) {
    if (decision === 'fichar') x.tanner = true;
    x.decision = decision === 'pendiente' ? null : { k: decision, trialDate: extra.fecha || null };
  }
}
async function accionDecision(ev) {
  const t = ev.target;
  if (t.closest('[data-cierra]')) { cierraHoja(); cierre = null; return carga(); }
  if (t.closest('[data-todos-proxima]')) {
    const ids = cierre.items.filter(x => !x.arrivedAt && !x.tanner && !x.decision).map(x => x.id);
    const b = t.closest('[data-todos-proxima]'); b.disabled = true;
    try { for (const id of ids) await decide(id, 'proxima'); aviso(`${ids.length} quedaron para la próxima visoría.`, 'success'); }
    catch (err) { aviso(traduceError(err.message)); }
    return pintaDecision();
  }
  const card = t.closest('.vs-dc'); if (!card) return;
  const id = card.dataset.id, x = cierre.items.find(i => i.id === id), extra = card.querySelector('.vs-dc-extra');
  const ok = t.closest('[data-dc-ok]');
  if (ok) {
    const k = ok.dataset.dcOk; ok.disabled = true;
    try { await decide(id, k, { fecha: card.querySelector('[data-dc-fecha]')?.value || null, nota: card.querySelector('[data-dc-nota]')?.value.trim() || null }); pintaDecision(); }
    catch (err) { ok.disabled = false; aviso(traduceError(err.message)); }
    return;
  }
  if (t.closest('[data-dc-cancela]')) return pintaDecision();
  const b = t.closest('[data-decide]'); if (!b) return;
  const k = b.dataset.decide, actual = x.decision?.k;
  if (k === actual) {
    b.disabled = true;
    try { await decide(id, 'pendiente'); pintaDecision(); } catch (err) { b.disabled = false; aviso(traduceError(err.message)); }
    return;
  }
  const nombre = esc(x.firstName || 'el niño');
  const confirma = {
    fichar: `<p><b>¿Fichar a ${nombre}?</b> Se da de alta como Tanner con sus datos y su foto. La cuota queda pendiente para que Cobranza la configure. Esto no se deshace desde aquí.</p><div class="vs-dos"><button type="button" class="vs-guarda" data-dc-ok="fichar">Sí, fichar</button><button type="button" class="vs-guarda sec" data-dc-cancela>Cancelar</button></div>`,
    prueba: `<label class="vs-form"><span>¿Qué día es su prueba? <em>opcional</em></span><input type="date" data-dc-fecha></label><div class="vs-dos"><button type="button" class="vs-guarda" data-dc-ok="prueba">Invitar a prueba</button><button type="button" class="vs-guarda sec" data-dc-cancela>Cancelar</button></div>`,
    no_continua: `<label class="vs-form"><span>¿Por qué? <em>opcional, sólo lo ve el club</em></span><input data-dc-nota maxlength="300" placeholder="Ej. le falta nivel por ahora"></label><div class="vs-dos"><button type="button" class="vs-guarda rojo" data-dc-ok="no_continua">No sigue</button><button type="button" class="vs-guarda sec" data-dc-cancela>Cancelar</button></div>`
  }[k];
  if (confirma) { extra.innerHTML = confirma; extra.classList.remove('hidden'); return; }
  b.disabled = true;
  try { await decide(id, k); pintaDecision(); } catch (err) { b.disabled = false; aviso(traduceError(err.message)); }
}

async function arranca() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) { location.href = '/v2'; return; }
  const rows = await rpc('v2_my_context'); ctx = rows?.[0];
  if (!ctx) { muestra('deniedView'); return; }
  $('orgName').textContent = ctx.organization_name || '';
  try { await Promise.all([cargaCampanas(), cargaMando()]); await carga(); muestra('view'); }
  catch (e) { $('deniedText').textContent = /Not authorized/i.test(e?.message || '') ? 'Las visorías las ven Fichajes y Scouting.' : (e.message || 'No se pudo abrir.'); muestra('deniedView'); }
}
arranca();
