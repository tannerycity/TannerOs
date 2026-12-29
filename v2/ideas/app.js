/* BANCO DE IDEAS (22/10/2026; rehecho el 24/12/2026).
 *
 * Presidencia: "lo vamos a usar 4 personas... ellos van a ver: ahora me toca
 * hacer esto y esto", "que sea genérico, para poder escoger a quién le toca" y
 * "que se le pueda agregar foto... o un link de un video". Al abrir sale lo mío;
 * en Ideas están las que nadie tiene, y se toman o se pasan con un toque. El
 * equipo es quien tiene el módulo Ideas en Usuarios (cada club el suyo) y se
 * puede asignar a cualquiera del staff: el aviso lo manda la base (h167).
 * A quien le asignan una sin ser del equipo, sólo le salen las suyas.
 */
import { SUPABASE_LLAVE, SUPABASE_URL } from '../config-supabase.js';
import { createClient } from '/v2/supabase-client.js';
import { AREAS, SIN_AREA, TOPE_SUGERIDO, areasDe, dibujoDeArea, nombreDeArea, sugiereArea, filtra, reparte, vence, progreso, tonoDeArea, iniciales, claveVistas, partesDeIdea, fechasRapidas, textoFecha, linkLimpio, linkDeIdea, sitioDelLink, equipoDeIdeas, primerNombre } from '/v2/ideas/ideas.js';
import { ponArte, ponTitulo, saludo } from '/v2/ideas/hero.js';
import { getSignedPhotoUrls } from '/v2/photo-cache.js';
import { fotoAttrs } from '/v2/foto-grande.js';
import { BUCKET, subeFoto, quitaFoto } from '/v2/ideas/foto.js';

const supabase = createClient(SUPABASE_URL, SUPABASE_LLAVE,
  { auth: { persistSession: true, autoRefreshToken: true } });
const $ = id => document.getElementById(id);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hoy = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const ico = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const CORAZON = ico('<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.2 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10Z"/>');
const LINK = ico('<path d="M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.3l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1"/>');
const CAMARA = ico('<path d="M4 7.5h3l1.4-2h7.200l1.4 2h3v11H4z"/><circle cx="12" cy="13" r="3.3"/>');

let ctx = null, datos = { ideas: [], people: [], me: null }, gente = { equipo: [], otros: [] };
let vista = 'mias', lista = 'libres', area = '', quien = '', q = '', abierta = null, original = '', reciente = null, toastT = null, regresaA = null, vuelta = 0;
const fotos = new Map();

const org = () => ctx.organization_id;
const veTodo = () => datos.seesAll !== false, escribe = () => veTodo() && datos.canWrite !== false;
const propia = i => i.ownerId === datos.me || i.createdBy === datos.me;
const edita = i => escribe() || propia(i);
const idea = id => datos.ideas.find(x => x.id === id);
const corto = id => [...gente.equipo, ...gente.otros].find(p => p.id === id)?.corto || '';
async function rpc(name, args) { const { data, error } = await supabase.rpc(name, args); if (error) throw error; return data; }
function muestra(id) { ['loadingView', 'deniedView', 'view'].forEach(v => $(v).classList.toggle('hidden', v !== id)); }
function aviso(t) { const m = $('idMensaje'); m.textContent = t || ''; m.classList.toggle('hidden', !t); }
const reemplaza = r => { const k = datos.ideas.findIndex(x => x.id === r.id); if (r.status === 'archived') { if (k >= 0) datos.ideas.splice(k, 1); } else if (k >= 0) datos.ideas[k] = r; else datos.ideas.push(r); };

// Lo que acaba de pasar, con Deshacer cuando se puede.
function toast(texto, deshacer) {
  const t = $('idToast'); clearTimeout(toastT);
  t.innerHTML = `<span>${esc(texto)}</span>${deshacer ? '<button type="button">Deshacer</button>' : ''}`;
  t.querySelector('button')?.addEventListener('click', () => { t.classList.add('hidden'); deshacer(); });
  t.classList.remove('hidden'); toastT = setTimeout(() => t.classList.add('hidden'), 6000);
}
// Deja la idea como estaba: columna, persona y fecha.
async function restaura(previa) {
  try { reemplaza(await rpc('v2_save_idea', { organization_id: org(), idea: previa })); pinta(); }
  catch { toast('No se pudo deshacer. Ábrela y cámbiala ahí.'); }
}

/* ---------- Las tarjetas ---------- */
function tarjeta(i, n, donde) {
  const p = progreso(i.checklist), url = linkDeIdea(i), mia = i.ownerId === datos.me, votos = Number(i.votes || 0), v = vence(i.dueDate, hoy(), i.status);
  const arriba = [esc(nombreDeArea(i.area)), donde === 'libres' && i.status !== 'idea' ? 'Ya elegida' : '', donde !== 'hechas' && i.priority === 'alta' ? 'Urge' : ''].filter(Boolean).join(' · ');
  const cuando = donde === 'hechas' || donde === 'libres' ? '' : `<span class="id-cuando${v === 'vencida' ? ' vencida' : ''}">${esc(textoFecha(i.dueDate, hoy()))}</span>`;
  const quien = donde === 'marcha' || donde === 'hechas' ? `<span class="id-quien"><i>${esc(iniciales(corto(i.ownerId) || i.ownerName || i.createdByName))}</i>${esc(corto(i.ownerId) || primerNombre(i.ownerName) || 'Equipo')}</span>` : '';
  const pie = donde === 'mias' || (mia && donde === 'marcha') ? '<button type="button" class="id-b" data-hecha>Ya la hice</button>'
    : donde === 'libres' && escribe() ? '<button type="button" class="id-b" data-mia>Yo la hago</button><button type="button" class="id-b hueco" data-pasa>Pasársela a…</button>' : '';
  return `<article class="id-carta${donde === 'libres' && n === 0 ? ' primera' : ''}${i.photoThumbPath ? ' con-foto' : ''}${i.id === reciente ? ' nueva' : ''}" data-id="${esc(i.id)}" style="--tono:${tonoDeArea(i.area)}">
    ${i.photoThumbPath ? `<div class="id-portada" data-ruta="${esc(i.photoThumbPath)}"></div>` : ''}
    <div class="id-cuerpo">
      <div class="id-arriba">${cuando || `<span>${arriba || 'Idea'}</span>`}
        ${donde === 'libres' && veTodo() ? `<button type="button" class="id-voto" data-voto aria-pressed="${Boolean(i.voted)}" aria-label="Me late: ${votos} ${votos === 1 ? 'voto' : 'votos'}">${CORAZON}<span>${votos || ''}</span></button>` : quien}</div>
      <button type="button" class="id-abre">${esc(i.title)}</button>
      ${(cuando && arriba) || url || p.total ? `<div class="id-extra">${cuando && arriba ? `<span>${arriba}</span>` : ''}${p.total ? `<span>${p.hechos} de ${p.total} pasos</span>` : ''}${url ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${LINK}Ver en ${esc(sitioDelLink(url))}</a>` : ''}</div>` : ''}
      ${pie ? `<div class="id-acc">${pie}</div>` : ''}
    </div></article>`;
}
const VACIAS = {
  mias: 'No tienes pendientes. Toma una idea y hazla tuya.', libres: 'Todas las ideas ya tienen quien las haga. ¡Proponer otra toma 10 segundos!',
  marcha: 'Nadie más tiene ideas pendientes.', hechas: 'Aquí van a quedar las que terminen.'
};

/* ---------- Filtros en cards ---------- */
const cardArea = (a, n, activa, attr = 'data-area') => `<button type="button" class="id-area" ${attr}="${esc(a)}" aria-pressed="${activa}" style="--tono:${a && a !== SIN_AREA ? tonoDeArea(a) : 'var(--tos-marca-primario)'}"><i>${a === '' ? ico('<path d="M5 5h5v5H5zM14 5h5v5h-5zM5 14h5v5H5zM14 14h5v5h-5z"/>') : ico(dibujoDeArea(a))}</i><b>${a === '' ? 'Todas' : esc(nombreDeArea(a))}</b>${n === null ? '' : `<small>${n}</small>`}</button>`;
function pintaFiltros(r) {
  const base = r[lista], ar = areasDe(base, { q, area, quien }, datos.ideas);
  const donde = $('idAreas').scrollLeft, dondeG = $('idGente').scrollLeft;
  $('idAreas').innerHTML = cardArea('', ar.total, !area) + ar.areas.map(x => cardArea(x.area, x.n, x.area === area)).join('');
  // Las que nadie tiene no son de nadie: tocar a alguien lleva a lo que tiene en marcha.
  const suyas = lista === 'hechas' ? r.hechas : r.marcha, con = [...gente.equipo, ...gente.otros.filter(p => suyas.some(i => i.ownerId === p.id))];
  const orden = [...con].sort((a, b) => Number(b.id === datos.me) - Number(a.id === datos.me)), n = id => filtra(suyas, { q, area, quien: id }).length;
  $('idGente').innerHTML = (lista === 'libres' ? '' : `<button type="button" data-de="" aria-pressed="${!quien}"><b>Todos</b></button>`)
    + orden.map(p => `<button type="button" data-de="${esc(p.id)}" aria-pressed="${p.id === quien}"><i>${esc(iniciales(p.corto))}</i><b>${p.id === datos.me ? 'Yo' : esc(p.corto)}</b><small>${n(p.id)}</small></button>`).join('');
  $('idAreas').scrollLeft = donde; $('idGente').scrollLeft = dondeG;
  $('idGenteH').textContent = lista === 'hechas' ? '¿Quién la hizo?' : '¿Quién la hace?';
  const hay = filtra(base, { q, area, quien }).length, partes = [area && nombreDeArea(area), quien && (quien === datos.me ? 'Tuyas' : corto(quien)), q && `“${q.trim()}”`].filter(Boolean);
  $('idCuenta').classList.toggle('hidden', !partes.length);
  $('idCuenta').innerHTML = partes.length ? `<p role="status"><b>${hay} ${hay === 1 ? 'idea' : 'ideas'}</b> · ${esc(partes.join(' · '))}</p><button type="button" class="id-b2" data-limpia>Quitar filtros</button>` : '';
}

function pinta() {
  const r = reparte(datos.ideas, datos.me), solo = !veTodo();
  if (solo) vista = 'mias';
  const enMias = vista === 'mias';
  $('idHero').classList.toggle('hidden', !enMias); $('idCab').classList.toggle('hidden', enMias);
  ponTitulo($('idHola'), saludo(ctx.display_name, r.mias.length, ctx.role));
  $('idHolaSub').textContent = r.mias.length ? (r.mias.some(i => vence(i.dueDate, hoy(), i.status) === 'vencida') ? 'Una ya venció. Empieza por esa.' : r.mias.length > 1 ? 'Empieza por la primera.' : 'Cuando la termines, márcala.')
    : solo ? 'Cuando te toque una idea, sale aquí.' : 'Toma una idea y hazla tuya.';
  $('idIr').classList.toggle('hidden', solo || r.mias.length > 0);
  $('idNav').classList.toggle('hidden', solo);
  $('idNav').querySelectorAll('[data-vista]').forEach(b => { if (b.dataset.vista === vista) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  $('idCuantas').textContent = r.mias.length || ''; $('idMas').classList.toggle('hidden', !escribe()); $('idMas2').classList.toggle('hidden', !escribe());
  // En Ideas, "En marcha" trae también lo mío: así "Todos" sí son todos.
  if (!enMias) r.marcha = [...r.mias, ...r.marcha].sort((a, b) => String(a.dueDate || '9999').localeCompare(String(b.dueDate || '9999')));
  let que = r[enMias ? 'mias' : lista], donde = enMias ? 'mias' : lista;
  if (!enMias) {
    $('idPestanas').innerHTML = [['libres', 'Sin dueño'], ['marcha', 'En marcha'], ['hechas', 'Hechas']].map(([k, t]) => `<button type="button" data-lista="${k}" aria-pressed="${k === lista}">${t}<b>${r[k].length}</b></button>`).join('');
    que = filtra(que, { q, area, quien }); pintaFiltros(r);
    $('idFiltros').classList.toggle('activo', Boolean(q));
  }
  $('idLista').dataset.donde = donde;
  $('idLista').innerHTML = que.map((i, n) => tarjeta(i, n, donde)).join('') || (enMias ? '' : `<p class="id-vacia">${q || area || quien ? 'Nada con ese filtro.' : VACIAS[donde]}</p>`);
  // Quien no es del equipo también ve las que propuso y nadie ha tomado.
  if (solo) { const otras = [...r.libres, ...r.marcha]; if (otras.length) $('idLista').insertAdjacentHTML('beforeend', `<h2 class="id-sub">Las que propusiste</h2>${otras.map((i, n) => tarjeta(i, n + 1, 'marcha')).join('')}`); }
  ponFotos($('idLista'));
}
async function ponFotos(raiz) {
  const marcos = [...raiz.querySelectorAll('[data-ruta]')], faltan = [...new Set(marcos.map(m => m.dataset.ruta).filter(r => !fotos.has(r)))];
  const pon = () => marcos.forEach(m => { const u = fotos.get(m.dataset.ruta); if (u && !m.querySelector('img')) m.innerHTML = `<img src="${esc(u)}" alt="" decoding="async">`; });
  pon(); if (!faltan.length) return;
  try { const u = await getSignedPhotoUrls(supabase, BUCKET, faltan); for (const k of Object.keys(u)) fotos.set(k, u[k]); pon(); } catch { /* la tarjeta se ve sin foto */ }
}

async function carga() {
  const esta = ++vuelta;
  try {
    const d = await rpc('v2_ideas', { organization_id: org() }); if (esta !== vuelta) return;
    datos = d || datos; gente = equipoDeIdeas(datos.people); aviso('');
  } catch (e) { if (/Not authorized/i.test(e.message || '')) { muestra('deniedView'); return; } aviso('No se pudieron cargar las ideas. Revisa tu internet e intenta de nuevo.'); }
  pinta();
}

/* ---------- La hoja (una sola para todo) ---------- */
function abreHoja(html, titulo) {
  if ($('idHoja').classList.contains('hidden')) regresaA = document.activeElement;
  $('idHoja').innerHTML = html; $('idHoja').setAttribute('aria-label', titulo); $('idHoja').scrollTop = 0;
  $('idFondo').classList.remove('hidden'); $('idHoja').classList.remove('hidden'); document.body.classList.add('id-con-hoja');
}
function cierra() {
  if (abierta?.vistaPrevia) URL.revokeObjectURL(abierta.vistaPrevia);
  abierta = null; $('idFondo').classList.add('hidden'); $('idHoja').classList.add('hidden'); document.body.classList.remove('id-con-hoja');
  if (regresaA?.isConnected) regresaA.focus?.({ preventScroll: true }); regresaA = null;
}
const cabeza = t => `<div class="id-hoja-cab"><span>${t}</span><button type="button" class="id-cerrar" data-cerrar aria-label="Cerrar">&times;</button></div>`;
function dice(t, ok = false) { const m = $('hMsg'); if (!m) { toast(t); return; } m.textContent = t; m.classList.toggle('ok', ok); m.classList.toggle('hidden', !t); if (t) m.scrollIntoView({ block: 'nearest' }); }

/* ---------- El área, en cards ---------- */
const areaPropia = a => Boolean(a) && !AREAS.includes(a);
function pintaElige() {
  const a = abierta.area || '', otra = abierta.otra || areaPropia(a), puede = abierta.rapida || edita(abierta);
  $('hAreas').innerHTML = AREAS.map(x => cardArea(x, null, !otra && x === a, 'data-elige')).join('') + cardArea('Otra', null, otra, 'data-elige');
  if (!puede) $('hAreas').querySelectorAll('button').forEach(b => { b.disabled = true; });
  $('hOtraCaja').classList.toggle('hidden', !otra);
}
const eligeArea = t => `<div class="id-elige"><h2 class="id-que" id="hAreasH">${t}</h2><div id="hAreas" class="id-areas elige" role="group" aria-labelledby="hAreasH"></div>
  <label id="hOtraCaja" class="id-campo hidden">¿Cuál?<input id="hOtra" maxlength="40" placeholder="Si no sabes, déjalo vacío" autocomplete="off" value="${esc(areaPropia(abierta.area) ? abierta.area : '')}"${abierta.rapida || edita(abierta) ? '' : ' disabled'}></label></div>`;
const areaElegida = () => abierta.otra || areaPropia(abierta.area) ? $('hOtra').value.trim() : abierta.area || '';

/* ---------- Idea nueva: qué se te ocurrió y de qué área es ---------- */
function abreRapida(texto = '') {
  // Si estaba viendo un área, la idea nueva empieza en esa.
  const fija = vista === 'ideas' && area && area !== SIN_AREA ? area : '';
  abierta = { rapida: true, archivo: null, vistaPrevia: null, area: fija, tocada: Boolean(fija) };
  abreHoja(`${cabeza('Idea nueva')}
    <label class="id-que" for="hRapida">¿Qué se te ocurrió?</label>
    <textarea id="hRapida" rows="3" maxlength="4000" placeholder="Escríbela o díctala">${esc(texto)}</textarea>
    ${eligeArea('¿De qué área es?')}
    <div id="hAdjunto" class="id-adjunto"></div>
    <label id="hLinkCaja" class="id-campo hidden">Link del video o la publicación<input id="hLink" type="url" inputmode="url" maxlength="1000" placeholder="Pega aquí el link" autocomplete="off"></label>
    <div class="id-dos"><label class="id-b2">${CAMARA}<span>Foto</span><input type="file" accept="image/*" data-foto></label><button type="button" class="id-b2" data-ver-link>${LINK}<span>Link</span></button></div>
    <p id="hMsg" class="id-hoja-msg hidden" role="alert"></p>
    <button type="button" class="id-btn ancho" data-guardar-rapida>Guardar idea</button>`, 'Idea nueva');
  pintaElige(); $('hRapida').focus({ preventScroll: true });
}
function pintaAdjunto() {
  $('hAdjunto').innerHTML = abierta?.vistaPrevia ? `<div class="id-foto"><img src="${esc(abierta.vistaPrevia)}" alt="La foto que elegiste"></div><button type="button" class="id-link neutro" data-sin-foto>Quitar foto</button>` : '';
}
async function guardaRapida(btn) {
  const partes = partesDeIdea($('hRapida').value), escrito = $('hLink').value.trim(), url = linkLimpio(escrito), archivo = abierta.archivo;
  if (!partes.title && !(url && escrito)) { dice('Escribe tu idea.'); $('hRapida').focus(); return; }
  if (escrito && !url) { dice('Ese link no se ve completo. Cópialo otra vez y pégalo.'); $('hLink').focus(); return; }
  if (!abierta.area && !abierta.otra) { dice('Elige de qué área es. Si no sabes, toca Otra.'); return; }
  if (btn.disabled) return; btn.disabled = true; btn.textContent = archivo ? 'Subiendo foto…' : 'Guardando…';
  const base = { ...partes, title: partes.title || `Idea de ${sitioDelLink(url)}`, linkUrl: url || partes.linkUrl, area: areaElegida(), status: 'idea' };
  // Si había dos links, el que venía en el texto no se pierde.
  if (url && partes.linkUrl && url !== partes.linkUrl) base.notes = [partes.notes, partes.linkUrl].filter(Boolean).join('\n');
  let r;
  try { r = await rpc('v2_save_idea', { organization_id: org(), idea: base }); }
  catch { dice('No se pudo guardar. Tu texto sigue aquí: intenta de nuevo.'); btn.disabled = false; btn.textContent = 'Guardar idea'; return; }
  let fallo = false;
  if (archivo) try { r = await subeFoto(supabase, rpc, org(), r, archivo); } catch { fallo = true; }
  reemplaza(r); cierra(); vista = 'ideas'; lista = 'libres'; reciente = r.id; q = ''; area = ''; quien = ''; $('idBuscar').value = ''; pinta();
  toast(fallo ? 'Guardé tu idea, pero la foto no subió. Ábrela para intentar otra vez.' : 'Listo, ya está en Ideas');
  $('idLista').querySelector(`[data-id="${CSS.escape(r.id)}"]`)?.scrollIntoView({ block: 'center' });
}

/* ---------- ¿Quién la hace? ¿Para cuándo? ---------- */
function abreAsigna(i, quien = null) {
  const f = fechasRapidas(hoy());
  abierta = { asigna: i.id, quien, fecha: i.dueDate && i.dueDate >= hoy() ? i.dueDate : null, todos: Boolean(quien && !gente.equipo.some(p => p.id === quien)) || !gente.equipo.length };
  const rapida = f.some(x => x.fecha === abierta.fecha);
  abreHoja(`${cabeza('La vamos a hacer')}
    <p class="id-asigna-t">${esc(i.title)}</p>
    <h2 class="id-que">¿Quién la hace?</h2><div id="hCaras"></div>
    <h2 class="id-que">¿Para cuándo?</h2>
    <div class="id-dos">${f.map(x => `<button type="button" class="id-b2 alto" data-fecha="${x.fecha}" aria-pressed="${x.fecha === abierta.fecha}"><span>${x.t}<small>${esc(x.sub)}</small></span></button>`).join('')}</div>
    <label class="id-campo">O elige el día<input id="hDia" type="date" min="${hoy()}" value="${abierta.fecha && !rapida ? esc(abierta.fecha) : ''}"></label>
    <p id="hMsg" class="id-hoja-msg hidden" role="alert"></p>
    <button type="button" class="id-btn ancho" data-asignar>Listo, va</button>`, '¿Quién la hace y para cuándo?');
  pintaCaras(); $('idHoja').querySelector('[data-cerrar]').focus({ preventScroll: true });
}
function pintaCaras() {
  const carga = id => datos.ideas.filter(x => x.ownerId === id && x.status !== 'done' && x.id !== abierta.asigna).length;
  const yo = p => p.id === datos.me, orden = l => [...l].sort((a, b) => Number(yo(b)) - Number(yo(a)));
  const cara = p => { const n = carga(p.id); return `<button type="button" class="id-cara" data-quien="${esc(p.id)}" aria-pressed="${p.id === abierta.quien}"><i>${esc(iniciales(p.corto))}</i><b>${yo(p) ? 'Yo' : esc(p.corto)}</b><small>${n ? `Tiene ${n}` : 'Libre'}</small></button>`; };
  const otros = orden(gente.otros), n = abierta.quien ? carga(abierta.quien) : 0;
  $('hCaras').innerHTML = `<div class="id-caras">${orden(gente.equipo).map(cara).join('')}</div>
    ${otros.length ? abierta.todos ? `<div class="id-otros" role="group" aria-label="Todo el staff">${otros.map(p => `<button type="button" data-quien="${esc(p.id)}" aria-pressed="${p.id === abierta.quien}">${yo(p) ? 'Yo' : esc(p.name)}<small>${esc(p.role || '')}</small></button>`).join('')}</div>` : '<button type="button" class="id-link neutro" data-todos>Alguien más del staff</button>' : ''}
    ${n >= TOPE_SUGERIDO ? `<p class="id-ojo">${abierta.quien === datos.me ? 'Ya tienes' : `${esc(corto(abierta.quien))} ya tiene`} ${n} pendientes. Conviene terminar una antes.</p>` : ''}`;
}
async function asigna(btn) {
  const a = abierta, i = idea(a.asigna); if (!i || btn.disabled) return;
  if (!a.quien) { dice('Elige quién la hace.'); return; }
  if (!a.fecha) { dice('Elige para cuándo.'); return; }
  btn.disabled = true; const previa = { ...i };
  try {
    reemplaza(await rpc('v2_assign_idea', { organization_id: org(), idea_id: i.id, owner_id: a.quien, due_date: a.fecha }));
    cierra(); pinta();
    toast(a.quien === datos.me ? 'Listo, te toca a ti' : `Listo, le toca a ${corto(a.quien)}. Ya le avisamos.`, () => restaura(previa));
  } catch (e) { dice('No se pudo asignar. Intenta de nuevo.'); btn.disabled = false; }
}

/* ---------- Ya la hice ---------- */
async function termina(id) {
  const i = idea(id); if (!i || i.moviendo) return; i.moviendo = true; const previa = { ...i, moviendo: undefined };
  try {
    reemplaza(await rpc('v2_move_idea', { organization_id: org(), idea_id: id, status: 'done', pos: null }));
    if (abierta) cierra(); pinta(); gol(previa);
  } catch { i.moviendo = false; toast('No se pudo marcar. Intenta de nuevo.'); }
}
function gol(i) {
  $('idGolT').textContent = i.title; $('idGolA').textContent = i.createdBy && i.createdBy !== datos.me ? 'Le avisamos a quien la propuso.' : '';
  $('idGol').classList.remove('hidden'); document.body.classList.add('id-con-hoja');
  $('idGolSi').onclick = cierraGol; $('idGolNo').onclick = () => { cierraGol(); restaura(i); };
  $('idGolSi').focus({ preventScroll: true });
}
function cierraGol() { $('idGol').classList.add('hidden'); document.body.classList.remove('id-con-hoja'); }

/* ---------- La idea completa ---------- */
function abre(i) {
  if (!i) return;
  abierta = JSON.parse(JSON.stringify(i)); abierta.area = i.area || ''; abierta.linkUrl = i.linkUrl || '';
  const a = abierta, puede = edita(i), hecha = a.status === 'done', url = linkDeIdea(a), archiva = a.createdBy === datos.me || a.ownerId === datos.me || datos.isPresidency;
  const no = puede ? '' : ' disabled', todos = [...gente.equipo, ...gente.otros];
  const paso = hecha ? (puede ? '<button type="button" class="id-b2" data-regresa>Todavía no está lista</button>' : '')
    : a.ownerId === datos.me ? '<button type="button" class="id-btn" data-hecha>Ya la hice</button><button type="button" class="id-b2" data-pasa>Pasársela a…</button>'
    : puede && !a.ownerId ? '<button type="button" class="id-btn" data-mia>Yo la hago</button><button type="button" class="id-b2" data-pasa>Pasársela a…</button>' : '';
  abreHoja(`${cabeza(hecha ? 'Hecha' : a.ownerId ? `Le toca a ${esc(a.ownerId === datos.me ? 'ti' : corto(a.ownerId) || a.ownerName)} · ${esc(textoFecha(a.dueDate, hoy()).toLowerCase())}` : 'Sin dueño')}
    <div id="hFoto"></div>
    <textarea id="hTitulo" class="id-titulo" rows="1" maxlength="160" aria-label="La idea"${no}>${esc(a.title)}</textarea>
    ${url ? `<a class="id-b2 ancho" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${LINK}<span>Ver en ${esc(sitioDelLink(url))}</span></a>` : ''}
    ${paso ? `<div class="id-dos">${paso}</div>` : ''}
    ${eligeArea('Área')}
    <label class="id-campo">Link del video o la publicación<input id="hLink" type="url" inputmode="url" maxlength="1000" value="${esc(a.linkUrl)}" placeholder="Pega aquí el link" autocomplete="off"${no}></label>
    <label class="id-campo">Notas<textarea id="hNotas" rows="3" maxlength="8000" placeholder="Detalles, a quién contactar…"${no}>${esc(a.notes || '')}</textarea></label>
    <div class="id-pend"><h3>Pasos</h3><ul id="hLista"></ul>
      ${puede ? '<form id="hNuevoPend" class="id-pend-nuevo"><input maxlength="200" placeholder="+ Agregar un paso" aria-label="Agregar un paso"></form>' : ''}</div>
    <details class="id-mas-datos"><summary>Quién, fecha y si urge</summary><div class="id-props">
      <label class="id-campo">Quién la hace<select id="hQuien"${no}><option value="">Nadie todavía</option>${todos.map(p => `<option value="${esc(p.id)}"${p.id === a.ownerId ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
      <label class="id-campo">Para cuándo<input id="hFecha" type="date" value="${esc(a.dueDate || '')}"${no}></label>
      <label class="id-urge"><input id="hUrge" type="checkbox"${a.priority === 'alta' ? ' checked' : ''}${no}><span>Urge</span></label>
    </div></details>
    <p id="hMsg" class="id-hoja-msg hidden" role="alert"></p>
    ${puede ? `<div class="id-hoja-pie">${archiva ? '<button type="button" class="id-link" data-archivar>Archivar</button>' : '<span></span>'}<button type="button" class="id-btn" data-guardar>Guardar cambios</button></div>` : ''}
    <p class="id-hoja-meta">La propuso ${esc(a.createdByName || 'alguien del equipo')}</p>`, a.title);
  pintaElige(); pintaFoto(); pintaPendientes(); lee(); original = JSON.stringify(abierta); $('idHoja').querySelector('[data-cerrar]').focus({ preventScroll: true });
}
function pintaFoto() {
  const a = abierta, puede = edita(a), caja = $('hFoto'); if (!caja) return;
  const pon = t => `<label class="id-b2">${CAMARA}<span>${t}</span><input type="file" accept="image/*" data-foto></label>`;
  caja.innerHTML = a.photoPath ? `<div class="id-foto" data-ruta="${esc(a.photoThumbPath)}"${fotoAttrs({ path: a.photoPath, bucket: BUCKET, nombre: a.title })}></div>${puede ? `<div class="id-dos">${pon('Cambiar foto')}<button type="button" class="id-b2" data-quita-foto><span>Quitar foto</span></button></div>` : ''}` : puede ? pon('Agregar foto') : '';
  ponFotos(caja);
}
// La foto se guarda al elegirla; lo escrito en la hoja no se toca.
async function cambiaFoto(file) {
  const id = abierta.id, i = idea(id), antes = $('hFoto').innerHTML; if (!i) return;
  $('hFoto').innerHTML = '<p class="id-subiendo" role="status">Subiendo foto…</p>';
  try { quedaFoto(id, await subeFoto(supabase, rpc, org(), i, file)); dice('Foto guardada.', true); }
  catch (e) { if (abierta?.id !== id) { toast('La foto no subió.'); return; } $('hFoto').innerHTML = antes; dice(/leer esa foto|Elige una foto/.test(e.message || '') ? e.message : 'La foto no subió. Intenta de nuevo.'); }
}
function quedaFoto(id, fila) {
  reemplaza(fila); pinta();
  if (abierta?.id === id) { Object.assign(abierta, { photoPath: fila.photoPath, photoThumbPath: fila.photoThumbPath }); const o = JSON.parse(original); Object.assign(o, { photoPath: fila.photoPath, photoThumbPath: fila.photoThumbPath }); original = JSON.stringify(o); pintaFoto(); }
}
function pintaPendientes() {
  const no = edita(abierta) ? '' : ' disabled';
  $('hLista').innerHTML = (abierta.checklist || []).map((x, n) => `<li><label><input type="checkbox" data-pend="${n}"${x.done ? ' checked' : ''}${no}><span>${esc(x.text)}</span></label>${no ? '' : `<button type="button" data-quita="${n}" aria-label="Quitar ${esc(x.text)}">&times;</button>`}</li>`).join('');
}
function lee() {
  const quien = $('hQuien').value || null;
  Object.assign(abierta, { title: $('hTitulo').value.trim(), area: areaElegida(), ownerId: quien, dueDate: $('hFecha').value || null,
    priority: $('hUrge').checked ? 'alta' : abierta.priority === 'alta' ? 'media' : abierta.priority, notes: $('hNotas').value, linkUrl: $('hLink').value.trim() });
  // La columna sale sola: con dueño va en marcha; sin dueño queda libre.
  if (abierta.status !== 'done') abierta.status = quien ? 'doing' : abierta.status === 'doing' ? 'idea' : abierta.status;
}
async function guarda() {
  lee();
  if (!abierta.title) { dice('Ponle un título a la idea.'); $('hTitulo').focus(); return null; }
  const url = linkLimpio(abierta.linkUrl);
  if (abierta.linkUrl && !url) { dice('Ese link no se ve completo. Cópialo otra vez y pégalo.'); $('hLink').focus(); return null; }
  abierta.linkUrl = url || '';
  try { const r = await rpc('v2_save_idea', { organization_id: org(), idea: abierta }); reemplaza(r); return r; }
  catch { dice('No se pudo guardar. Tus cambios siguen aquí: intenta de nuevo.'); return null; }
}
// "Ya la hice" o "Yo la hago" desde la hoja: primero se guarda lo que se escribió.
async function antesDe(hace) {
  const id = abierta.id; lee();
  if (JSON.stringify(abierta) !== original && !(await guarda())) return;
  hace(idea(id));
}

async function vota(id) {
  const i = idea(id); if (!i || i.votando) return;
  const antes = { voted: i.voted, votes: i.votes };
  // El corazón cambia al toque; la lista se reacomoda hasta la próxima carga,
  // para que la tarjeta no se mueva debajo del dedo.
  i.votando = true; i.voted = !i.voted; i.votes = Math.max(0, Number(i.votes || 0) + (i.voted ? 1 : -1)); pintaVoto(i);
  try { const r = await rpc('v2_vote_idea', { organization_id: org(), idea_id: id, voted: i.voted }); i.votes = r.votes; i.voted = r.voted; }
  catch { Object.assign(i, antes); toast('No se pudo guardar tu voto'); }
  i.votando = false; pintaVoto(i);
}
function pintaVoto(i) {
  const b = $('idLista').querySelector(`[data-id="${CSS.escape(i.id)}"] [data-voto]`); if (!b) return;
  const n = Number(i.votes || 0);
  b.setAttribute('aria-pressed', String(Boolean(i.voted))); b.setAttribute('aria-label', `Me late: ${n} ${n === 1 ? 'voto' : 'votos'}`); b.querySelector('span').textContent = n || '';
}
function ve(v) { vista = v; aviso(''); pinta(); window.scrollTo({ top: 0 }); }

function cablea() {
  $('idNav').addEventListener('click', e => { const b = e.target.closest('[data-vista]'); if (b) ve(b.dataset.vista); else if (e.target.closest('#idMas')) abreRapida(); });
  $('idMas2').addEventListener('click', () => abreRapida()); $('idIr').addEventListener('click', () => { lista = 'libres'; ve('ideas'); });
  $('idFiltros').addEventListener('click', () => { const v = $('idHerr').classList.toggle('abierta'); $('idFiltros').setAttribute('aria-expanded', String(v)); if (v) $('idBuscar').focus(); });
  $('idPestanas').addEventListener('click', e => { const b = e.target.closest('[data-lista]'); if (!b) return; lista = b.dataset.lista; if (lista === 'libres') quien = ''; pinta(); $('idPestanas').querySelector(`[data-lista="${lista}"]`)?.focus({ preventScroll: true }); });
  $('idCab').addEventListener('click', e => {
    const a = e.target.closest('[data-area]'), g = e.target.closest('[data-de]');
    if (a) { area = a.dataset.area === area ? '' : a.dataset.area; pinta(); $('idAreas').querySelector(`[data-area="${CSS.escape(area)}"]`)?.focus({ preventScroll: true }); }
    else if (g) { quien = g.dataset.de === quien ? '' : g.dataset.de; if (quien && lista === 'libres') lista = 'marcha'; pinta(); $('idGente').querySelector(`[data-de="${CSS.escape(quien)}"]`)?.focus({ preventScroll: true }); }
    else if (e.target.closest('[data-limpia]')) { area = quien = q = ''; $('idBuscar').value = ''; pinta(); $('idAreas').querySelector('button')?.focus({ preventScroll: true }); }
  });
  $('idBuscar').addEventListener('input', e => { q = e.target.value; pinta(); });
  $('idLista').addEventListener('click', e => {
    const c = e.target.closest('.id-carta'); if (!c || e.target.closest('a')) return; const i = idea(c.dataset.id); if (!i) return;
    if (e.target.closest('[data-voto]')) vota(i.id);
    else if (e.target.closest('[data-hecha]')) termina(i.id);
    else if (e.target.closest('[data-mia]')) abreAsigna(i, datos.me);
    else if (e.target.closest('[data-pasa]')) abreAsigna(i);
    else abre(i);
  });
  const hoja = $('idHoja');
  $('idFondo').addEventListener('click', cierra);
  document.addEventListener('keydown', e => {
    const gg = !$('idGol').classList.contains('hidden'), caja = gg ? $('idGol') : abierta ? hoja : null; if (!caja || document.querySelector('.tosdlg-ok')) return;
    if (e.key === 'Escape') { if (gg) cierraGol(); else cierra(); return; }
    if (e.key !== 'Tab') return;
    const f = [...caja.querySelectorAll('button,a[href],input,select,textarea,summary')].filter(x => !x.disabled && x.getClientRects().length); if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f.at(-1).focus(); } else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus(); }
  });
  hoja.addEventListener('click', async e => {
    const t = s => e.target.closest(s);
    if (t('[data-cerrar]')) { cierra(); return; }
    const gr = t('[data-guardar-rapida]'); if (gr) { guardaRapida(gr); return; }
    const el = t('[data-elige]'); if (el) {
      const k = el.dataset.elige; abierta.tocada = true; dice('');
      if (k === 'Otra') { abierta.otra = true; abierta.area = ''; } else { abierta.otra = false; abierta.area = k; $('hOtra').value = ''; }
      pintaElige(); (k === 'Otra' ? $('hOtra') : hoja.querySelector(`[data-elige="${CSS.escape(k)}"]`)).focus({ preventScroll: k !== 'Otra' }); return;
    }
    if (t('[data-ver-link]')) { $('hLinkCaja').classList.remove('hidden'); $('hLink').focus(); return; }
    if (t('[data-sin-foto]')) { URL.revokeObjectURL(abierta.vistaPrevia); abierta.archivo = abierta.vistaPrevia = null; pintaAdjunto(); return; }
    const p = t('[data-quien]'); if (p) { abierta.quien = p.dataset.quien; dice(''); pintaCaras(); hoja.querySelector(`[data-quien="${CSS.escape(abierta.quien)}"]`)?.focus({ preventScroll: true }); return; }
    if (t('[data-todos]')) { abierta.todos = true; pintaCaras(); hoja.querySelector('.id-otros button')?.focus(); return; }
    const f = t('[data-fecha]'); if (f) { abierta.fecha = f.dataset.fecha; $('hDia').value = ''; dice(''); hoja.querySelectorAll('[data-fecha]').forEach(x => x.setAttribute('aria-pressed', String(x === f))); return; }
    const as = t('[data-asignar]'); if (as) { asigna(as); return; }
    if (t('[data-hecha]')) { antesDe(i => termina(i.id)); return; }
    if (t('[data-mia]')) { antesDe(i => abreAsigna(i, datos.me)); return; }
    if (t('[data-pasa]')) { antesDe(i => abreAsigna(i)); return; }
    if (t('[data-regresa]')) { const i = idea(abierta.id); cierra(); restaura({ ...i, status: i.ownerId ? 'doing' : 'idea' }); return; }
    const qu = t('[data-quita]'); if (qu) { abierta.checklist.splice(Number(qu.dataset.quita), 1); pintaPendientes(); return; }
    const g = t('[data-guardar]'); if (g) { g.disabled = true; if (await guarda()) { cierra(); pinta(); toast('Cambios guardados'); } else g.disabled = false; return; }
    if (t('[data-quita-foto]')) {
      const id = abierta.id;
      if (!await window.tosConfirm({ kicker: 'IDEAS', title: 'Quitar la foto', message: 'La idea se queda; sólo se borra su foto.', confirmText: 'Quitar foto' })) return;
      try { quedaFoto(id, await quitaFoto(supabase, rpc, org(), idea(id))); dice('Foto quitada.', true); } catch { dice('No se pudo quitar la foto.'); }
      return;
    }
    if (t('[data-archivar]')) {
      const id = abierta.id;
      if (!await window.tosConfirm({ kicker: 'IDEAS', title: 'Archivar esta idea', message: 'Sale de las listas; no se borra.', confirmText: 'Archivar' })) return;
      try { reemplaza(await rpc('v2_archive_idea', { organization_id: org(), idea_id: id, archived: true })); cierra(); pinta(); } catch { dice('No se pudo archivar.'); }
    }
  });
  // Mientras escribe, se marca el área que parece; si ya eligió una, no se toca.
  hoja.addEventListener('input', e => {
    if (e.target.id !== 'hRapida' || abierta?.tocada) return;
    const s = sugiereArea(e.target.value); if (s !== abierta.area) { abierta.area = s; pintaElige(); }
  });
  hoja.addEventListener('change', e => {
    if (e.target.id === 'hDia') { abierta.fecha = e.target.value || null; hoja.querySelectorAll('[data-fecha]').forEach(x => x.setAttribute('aria-pressed', 'false')); return; }
    if (e.target.matches('[data-foto]')) {
      const file = e.target.files?.[0]; e.target.value = ''; if (!file) return;
      if (!abierta.rapida) { cambiaFoto(file); return; }
      if (file.type && !file.type.startsWith('image/')) { dice('Elige una foto.'); return; }
      if (abierta.vistaPrevia) URL.revokeObjectURL(abierta.vistaPrevia);
      abierta.archivo = file; abierta.vistaPrevia = URL.createObjectURL(file); pintaAdjunto(); return;
    }
    const c = e.target.closest('[data-pend]'); if (c) abierta.checklist[Number(c.dataset.pend)].done = c.checked;
  });
  hoja.addEventListener('submit', e => {
    if (e.target.id !== 'hNuevoPend') return; e.preventDefault();
    const inp = e.target.querySelector('input'), t = inp.value.trim(); if (!t) return;
    (abierta.checklist ||= []).push({ text: t, done: false }); inp.value = ''; pintaPendientes(); inp.focus();
  });
}

async function boot() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) { location.href = '/'; return; }
  const filas = await rpc('v2_my_context');
  if (!filas?.length) { location.href = '/'; return; }
  ctx = filas[0];
  $('orgName').textContent = ctx.organization_name || '';
  if (ctx.role === 'Tanner') { muestra('deniedView'); return; }
  const params = new URLSearchParams(location.search);
  if (params.get('ver') === 'ideas') vista = 'ideas';
  await carga(); if (!$('deniedView').classList.contains('hidden')) return;
  cablea(); muestra('view'); ponArte();
  window.tosAlActualizar = async () => { if (!abierta) await carga(); };
  // Lo que ya me asignaron queda visto: Inicio deja de avisarlo.
  try { if (datos.me) localStorage.setItem(claveVistas(datos.me), JSON.stringify(datos.ideas.filter(i => i.ownerId === datos.me).map(i => i.id))); } catch { /* sin almacenamiento */ }
  const pedida = params.get('idea') && idea(params.get('idea'));
  if (pedida) { const r = reparte(datos.ideas, datos.me); if (!r.mias.includes(pedida) && veTodo()) { vista = 'ideas'; lista = ['libres', 'marcha', 'hechas'].find(k => r[k].includes(pedida)); pinta(); } abre(pedida); }
  if (params.get('nueva') === '1') { history.replaceState(null, '', location.pathname); if (escribe()) abreRapida(); }
}
boot().catch(e => { console.error(e); $('deniedText').textContent = 'No se pudo abrir. Vuelve a intentar.'; muestra('deniedView'); });
