/* FORMACIÓN (Metodología Tannery City v1.1 · Fase 1, 12/10/2026).
 *
 * Una sola pantalla, lo que cada quien necesita para su siguiente decisión:
 *   · Dirección Deportiva: la Semana Tanner por categoría (Reto, secundario
 *     opcional, conducta) y cómo va la planeación de cada una. Publica.
 *   · Formador: "PRÓXIMA SEMANA · 3 sesiones · 2 listas · 1 pendiente" y
 *     TERMINAR PLANEACIÓN. Cada sesión: el Reto que publicó Dirección, 3
 *     tareas recomendadas por bloque, dificultad y espacio. Confirmar lista.
 *   · Todos: el Banco (36 Tanner + 24 Baby) con lo que se usa en cancha.
 * Simple arriba, inteligente abajo: el motor y el corte viven en el servidor
 * y en /v2/formacion/motor.js.
 */
import { bootstrapProtectedShell, rpc, $, setShellHealth, moduleAccess } from '/v2/shell.js';
import { hojaParchesGrupo } from '/v2/parches/parches.js';
import { montaConvivencia, montaBono } from '/v2/convivencia/convivencia.js?v=20261229o';
import { recomienda, recomiendaConPorque, verMas, semanaEnDias, bloquesDeSesion, faltaParaLista, resumenSemana, pasosDeSemana, colorDeMundo, estiloMundo, NIVEL_NUM, filtraAlbum, planDelMes, propuestaDeCategoria, armaSemana, cuentaRegresiva, cicloDe, revisaReto, sugiereReto, CICLO } from '/v2/formacion/motor.js?v=20261209d';

import { guiaDeReto, ejerciciosDelBanco, ICONOS_RETO, LEMA_RETOS, conductaDe } from '/v2/formacion/guia-retos.js?v=20261209a';
import { montaTemporada } from '/v2/formacion/temporada.js?v=20261229c';
import { opcionesComoBotones } from '/v2/opciones.js?v=20261229o';
import { montaJugadores } from '/v2/formacion/jugadores.js?v=20261229c';

const boot = await bootstrapProtectedShell({ active: 'formacion', title: 'Formación' });
if (!boot) throw new Error('No access');
const { ctx, navigation } = boot, org = ctx.organization_id;
const esDireccion = moduleAccess(navigation, 'formacion_direccion', true);
// Bono Tanner OS: sólo Presidencia lo decide (el servidor lo vuelve a revisar).
const esPresidencia = ctx.role === 'Presidencia' || !!ctx.is_owner;
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const URLQ = new URLSearchParams(location.search);
const TAB_URL = ['convivencia', 'banco', 'temporada', 'jugadores', ...(esPresidencia ? ['bono'] : [])].includes(URLQ.get('tab')) ? URLQ.get('tab') : null;
let catalogo = { concepts: [], tasks: [] }, semana = null, tab = TAB_URL || (esDireccion ? 'semana' : 'sesiones'), tz = 'America/Mexico_City';
let dataDir = null, dataMia = null, dataHoy = null, borrador = {};
// h117: el Plan del mes vive en Planear (Semana | Mes) y el Formador cambia jugadas antes de confirmar.
let modoMes = false, mes = null, elecciones = {};
/* h118 · Ciclo de 12 semanas: historia de Retos por categoría (v2_reto_cycle).
   Sin ella (servidor viejo), todo funciona como antes y el servidor decide. */
let ciclo = {}, temporadaCiclo = null;
// Fase D (30/12/2026): eventos del club y días sin entreno de la semana. Avisan,
// no mueven nada: la sesión sigue igual y la base frena planear un día suspendido.
let impactos = [];
const codesDe = c => catalogo.concepts.filter(x => x.kind === (c.usesChallenges ? 'reto' : 'mundo_baby')).map(x => x.code);
const semanasCiclo = (c, extra = []) => { const m = new Map((ciclo[c.categoryId]?.weeks || []).map(w => [w.weekStart, w])); extra.forEach(w => m.set(w.weekStart, w)); return [...m.values()]; };
const motivoReto = (c, weekStart, code, extra) => ciclo[c.categoryId] ? revisaReto(codesDe(c), semanasCiclo(c, extra), weekStart, code) : '';
const textoCiclo = (c, weekStart) => { if (!ciclo[c.categoryId]) return ''; const k = cicloDe(semanasCiclo(c), weekStart); return `Ciclo ${k.numero} · semana ${k.semana} de ${CICLO.semanas}`; };
const album = { banco: 'tanner', mundo: '', nivel: 0, busca: '' };
// PROP-FC-002 · 1: el Formador ve su semana en Tarjetas o en Calendario. Las dos
// se pintan de las mismas sesiones (dataMia.sessions): no hay dos planeaciones.
let vistaSemana = 'tarjetas';
try { if (localStorage.getItem('tos:fm:vista') === 'calendario') vistaSemana = 'calendario'; } catch {}

const concepto = (kind, code) => catalogo.concepts.find(c => c.kind === kind && c.code === code);
/* La "i" de cada Reto o mundo (12/11/2026): qué le digo, qué error veo, cómo
   lo ayudo y cómo sé que aprendió, con el color y el ícono del Reto. Es un
   <details>: se abre con un toque, funciona con teclado y no necesita código. */
const filaTip = (eti, txt, clase = '') => txt ? `<div class="fm-tip-fila${clase ? ' ' + clase : ''}"><span>${eti}</span><p>${esc(txt)}</p></div>` : '';
function tipReto(code, { baby = false } = {}) {
  // Baby usa mundos, y hay códigos que se repiten ("balon" es Reto y es mundo).
  const g = guiaDeReto(concepto(baby ? 'mundo_baby' : 'reto', code));
  if (!g) return '';
  const nombre = nombreDe(code, baby);
  // El ícono, el nombre y la pregunta del Reto ya van arriba, en la tarjeta: aquí no se repiten.
  let filas;
  if (g.tipo === 'baby') {
    const juegos = ejerciciosDelBanco(g.juegos, catalogo.tasks, code, 'baby');
    filas = filaTip('QUÉ BUSCAMOS', g.buscamos)
      + (g.pasos.length ? `<div class="fm-tip-fila"><span>TRES PASOS</span><p class="fm-tip-pasos">${g.pasos.map(esc).join('<i aria-hidden="true">→</i>')}</p></div>` : '')
      + (juegos.length ? `<div class="fm-tip-fila"><span>JUEGOS QUE PUEDO USAR</span><div class="fm-tip-chips">${juegos.map(t => `<b>${esc(t.name)}</b>`).join('')}</div></div>` : '')
      + filaTip('QUÉ LE DIGO', g.digo, 'digo') + filaTip('CÓMO SÉ QUE APRENDIÓ', g.aprendio);
  } else {
    const ej = ejerciciosDelBanco(g.ejercicios, catalogo.tasks, code);
    filas = filaTip('QUÉ LE DIGO', g.digo, 'digo') + filaTip('ERROR MÁS COMÚN', g.error) + filaTip('CÓMO LO AYUDO', g.ayudo) + filaTip('CÓMO SÉ QUE APRENDIÓ', g.aprendio)
      + (ej.length ? `<div class="fm-tip-fila"><span>EJERCICIOS QUE PUEDO USAR</span><div class="fm-tip-chips">${ej.map(t => `<b>${esc(t.name)}</b>`).join('')}</div></div>` : '')
      + (g.detalle ? `<details class="fm-tip-mas"><summary><span>Ver detalle: ${esc(g.detalle.titulo || '')}</span><em aria-hidden="true"></em></summary><dl>${g.detalle.puntos.map(([t, d]) => `<div><dt>${esc(t)}</dt><dd>${esc(d)}</dd></div>`).join('')}</dl>${g.detalle.nota ? `<p class="fm-tip-nota">${esc(g.detalle.nota)}</p>` : ''}</details>` : '');
  }
  return `<details class="fm-tip" style="${estiloMundo(code, baby ? 'baby' : 'tanner')}"><summary><i aria-hidden="true">i</i><span>¿Cómo se trabaja ${esc(nombre)}?</span><em aria-hidden="true"></em></summary>
    <div class="fm-tip-cuerpo">${filas}<p class="fm-tip-lema">${esc(LEMA_RETOS)}</p></div></details>`;
}
const nombreDe = (code, baby) => concepto(baby ? 'mundo_baby' : 'reto', code)?.name || nombreReto(code);
const nombreReto = code => concepto('reto', code)?.name || concepto('mundo_baby', code)?.name || code || '';
const tarea = id => catalogo.tasks.find(t => t.id === id);
const nombreRecurso = code => concepto('recurso', code)?.name || code || '';
const esBabyEtapa = etapa => String(etapa || '').startsWith('baby');
const fecha = (iso, op) => new Intl.DateTimeFormat('es-MX', { timeZone: tz, ...op }).format(new Date(iso));
const mayus = t => t ? t[0].toLocaleUpperCase('es-MX') + t.slice(1) : t;
const dia = iso => mayus(fecha(iso, { weekday: 'short', day: 'numeric' }).replace('.', ''));
const hora = iso => fecha(iso, { hour: '2-digit', minute: '2-digit', hour12: false });
const masDias = (ymd, n) => { const d = new Date(ymd + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const rangoSemana = ymd => {
  const a = new Date(ymd + 'T12:00:00Z'), b = new Date(masDias(ymd, 6) + 'T12:00:00Z');
  const m = d => new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', month: 'short' }).format(d).replace('.', '');
  return a.getUTCMonth() === b.getUTCMonth() ? `${a.getUTCDate()}–${b.getUTCDate()} ${m(b)}` : `${a.getUTCDate()} ${m(a)} – ${b.getUTCDate()} ${m(b)}`;
};
function aviso(t, tipo = 'ok') { const a = $('fmAviso'); a.textContent = t; a.dataset.tipo = tipo; a.classList.remove('hidden'); clearTimeout(aviso.t); aviso.t = setTimeout(() => a.classList.add('hidden'), tipo === 'error' ? 3600 : 2200); }
const diaDe = iso => new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date(iso));
function impactoDe(s) {
  const dia = diaDe(s.startsAt), items = impactos.filter(i => i.date === dia && (!(i.categoryIds || []).length || i.categoryIds.includes(s.categoryId)));
  return { nivel: items.some(i => i.level === 'suspended') ? 'suspended' : items.length ? 'modified' : 'none', items };
}
function avisoImpacto(s) {
  const { nivel, items } = impactoDe(s); if (nivel === 'none') return '';
  if (nivel === 'suspended') {
    const por = [...new Set(items.filter(i => i.level === 'suspended').map(i => i.title))].join(' · ');
    return `<p class="fm-impacto susp"><b>Ese día no hay entrenamiento</b>${por ? ` · ${esc(por)}` : ''}. No hace falta planearla; si se entrena, Dirección autoriza una sesión extra.</p>`;
  }
  const qu = items.map(i => i.title + (i.note ? ` (${i.note})` : '')).join(' · ');
  return `<p class="fm-impacto mod"><b>Ojo: ese día es ${esc(qu)}</b>. Puede cambiar tu sesión; ajústala o pregúntale a Dirección.</p>`;
}
/* Dirección (30/12/2026): "que Dirección Deportiva también lo vea". Lo que
   pasa en el club en ese rango, una línea por día y evento, y en cada
   categoría cuántos días le tocan. */
const deCat = (i, catId) => !(i.categoryIds || []).length || i.categoryIds.includes(catId);
const diaCorto = ymd => new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(`${ymd}T12:00:00Z`)).replace(/\./g, '').replace(/^./, m => m.toUpperCase());
function franjaClub(desde, hasta, titulo) {
  const nombres = Object.fromEntries((dataDir?.categories || []).map(c => [c.categoryId, c.category]));
  const vistos = new Set();
  const filas = impactos.filter(i => i.date >= desde && i.date <= hasta).filter(i => { const k = `${i.date}|${i.title}|${i.level}`; if (vistos.has(k)) return false; vistos.add(k); return true; });
  if (!filas.length) return '';
  return `<section class="fm-club"><h3>${esc(titulo)}</h3><ul>${filas.map(i => {
    const quien = (i.categoryIds || []).length ? i.categoryIds.map(id => nombres[id] || 'Una categoría').join(', ') : 'Todo el club';
    return `<li class="${i.level === 'suspended' ? 'susp' : 'mod'}"><b>${esc(diaCorto(i.date))}</b><span><strong>${esc(i.title)}</strong><small>${esc(quien)} · ${i.level === 'suspended' ? 'No hay entrenamiento' : 'Puede cambiar el entreno'}${i.note ? ` · ${esc(i.note)}` : ''}</small></span></li>`;
  }).join('')}</ul></section>`;
}
function notaCat(catId, desde, hasta) {
  const it = impactos.filter(i => i.date >= desde && i.date <= hasta && deCat(i, catId));
  if (!it.length) return '';
  const sin = [...new Set(it.filter(i => i.level === 'suspended').map(i => diaCorto(i.date)))], ojo = [...new Set(it.filter(i => i.level !== 'suspended').map(i => diaCorto(i.date)))];
  return `<span class="fm-cat3-imp">${sin.length ? `<b class="susp">Sin entreno: ${esc(sin.join(', '))}</b>` : ''}${ojo.length ? `<b class="mod">Evento: ${esc(ojo.join(', '))}</b>` : ''}</span>`;
}
const errorDe = e => String(e?.message || e || 'Algo falló').replace(/^.*?:\s*/, '');

/* ---------- Pestañas (h117, 09/12/2026) ----------
   "Menos botones es mejor": tres lugares y nada más. Planear (o Mi semana),
   Jugadas y Más. Convivencia, Bono, Parches y la Práctica viven en Más. */
const EN_MAS = ['mas', 'convivencia', 'bono', 'jugadores'];
/* Temporada (h145): Dirección la ve en Planear (Semana · Mes · Temporada);
   los Formadores, desde Más. */
const tabActiva = k => tab === k || (k === 'mas' && ((EN_MAS.includes(tab) && !(tab === 'jugadores' && !esDireccion)) || (tab === 'temporada' && !esDireccion))) || (k === 'semana' && tab === 'temporada' && esDireccion);
const TAB_ICO = {
  semana: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
  sesiones: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z"/><path d="m8 12.5 2.7 2.7L16 9.8"/></svg>',
  banco: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="3.5" width="12" height="16" rx="2.5"/><path d="M8 20.5h9.5a2.5 2.5 0 0 0 2.5-2.5V7"/></svg>',
  jugadores: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.2"/><path d="M3.5 19.5c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5"/><circle cx="17" cy="9" r="2.4"/><path d="M16 14.6c2.4-.3 4.1 1.4 4.6 4.4"/></svg>',
  mas: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5.5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="18.5" cy="12" r="1.6"/></svg>'
};
function pintaTabs() {
  const tabs = esDireccion
    ? [['semana', 'Planear'], ['sesiones', 'Sesiones'], ['banco', 'Jugadas'], ['mas', 'Más']]
    : [['sesiones', 'Mi semana'], ['jugadores', 'Jugadores'], ['banco', 'Jugadas'], ['mas', 'Más']];
  const activa = tabActiva;
  // Barra de pestañas estilo iPhone: ícono arriba, palabra corta abajo.
  $('fmTabs').innerHTML = tabs.map(([k, l]) => `<button type="button" role="tab" data-tab="${k}" aria-selected="${activa(k)}"${activa(k) ? ' class="activa"' : ''}>${TAB_ICO[k] || ''}<span>${l}</span></button>`).join('');
  document.querySelector('.fm-semana-nav').classList.toggle('hidden', ['banco', 'temporada', ...EN_MAS].includes(tab) || (tab === 'semana' && modoMes));
}
$('fmTabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (!b) return; tab = b.dataset.tab; pinta(); });
// Otra semana: lo que no se publicó de ésta no viaja a la otra.
const cambiaSemana = n => { semana = masDias(semana, n); borrador = {}; elecciones = {}; mes = null; carga(); };
$('fmPrev').addEventListener('click', () => cambiaSemana(-7));
$('fmNext').addEventListener('click', () => cambiaSemana(7));

/* ---------- Como videojuego (h117) ----------
   "Que parezca un juego, no un sistema... ya publicaste, como Mario Kart."
   Una barra de avance por segmentos (cada categoría o sesión es un segmento),
   el reloj del límite y, al terminar, el festejo. */
const ICO = {
  reloj: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M9 2h6"/></svg>',
  copa: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4Z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/></svg>',
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg>',
  escudo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 4.5 6v6c0 4.5 3.2 7.8 7.5 9 4.3-1.2 7.5-4.5 7.5-9V6L12 3Z"/></svg>',
  estrella: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z"/></svg>',
  balon: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m12 7 4 3-1.5 4.5h-5L8 10l4-3ZM12 3v4M21 10l-5 0M3 10h5M7 20l2.5-5.5M17 20l-2.5-5.5"/></svg>',
  parche: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="9" r="6"/><path d="m8.5 14-1.5 7 5-3 5 3-1.5-7"/></svg>',
  flecha: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>'
};
const barraXP = segs => `<div class="fm-xp" role="img" aria-label="${segs.filter(s => s === 'ok').length} de ${segs.length} listas">${segs.map(s => `<i class="${s}"></i>`).join('')}</div>`;
const chipReloj = (limite, texto) => { const c = cuentaRegresiva(limite); return `<span class="fm-reloj-chip${c.urgente ? ' urgente' : ''}">${ICO.reloj}<span>${esc(texto ? `${c.texto} · ${texto}` : c.texto)}</span></span>`; };
function festejo(titulo, sub) {
  document.querySelector('.fm-festejo')?.remove();
  const f = document.createElement('div');
  f.className = 'fm-festejo'; f.setAttribute('role', 'status');
  f.innerHTML = `<div class="fm-festejo-caja">${Array.from({ length: 14 }, (_, i) => `<i class="fm-confeti" style="--i:${i}"></i>`).join('')}
    <span class="fm-festejo-copa">${ICO.copa}</span><h2>${esc(titulo)}</h2><p>${esc(sub)}</p><button type="button" class="fm-play">¡Vamos!</button></div>`;
  document.body.appendChild(f);
  const cierra = () => f.remove();
  f.addEventListener('click', cierra);
  setTimeout(cierra, 3200);
}

/* ---------- Dirección: Semana Tanner en 5 pasos (13/10/2026) ----------
   "Imagínate que eres un entrenador que no sabe de tecnología": la semana se
   arma en cinco pasos que siempre se ven, cada categoría dice qué le falta y
   se puede editar o quitar lo que salió mal. Todo cambio queda en el
   historial (quién y cuándo) para Presidencia y Dirección. */
const semanaDe = c => borrador[c.categoryId] || c.week || null;
const haceCuanto = iso => {
  if (!iso) return '';
  const min = Math.round((Date.now() - new Date(iso)) / 60000);
  if (min < 1) return 'hace un momento';
  if (min < 60) return `hace ${min} min`;
  if (min < 60 * 24) return `hace ${Math.round(min / 60)} h`;
  return fecha(iso, { day: 'numeric', month: 'short' });
};
/* Dirección (h117): la semana YA VIENE ARMADA. Cada categoría trae el Reto que
   sigue y su conducta sugerida; un toque publica todo. Cambiar un Reto: tocar
   la categoría y elegir otro (2 toques). Todo cambio queda en el historial. */
/* Quitada (22/12/2026): si Dirección la quitó, la pantalla no la vuelve a
   proponer ni la cuenta para "Publicar semana"; dice quién, cuándo y por qué,
   con "Volver a ponerlo". El viernes 22:00 tampoco se publica sola. */
const quitada = c => !!c.removed && !c.week && !borrador[c.categoryId];
const estadoCat = c => {
  if (quitada(c)) return ['gris', 'Quitada', 'gris'];
  const w = semanaDe(c), b = borrador[c.categoryId];
  if (!w?.primary) return ['gris', 'Sin Reto', 'gris'];
  if (c.week?.status === 'published' && !b) return ['ok', 'Publicada', 'ok'];
  if (b?.propuesta) return ['gris', 'Sugerida', 'lista'];
  return ['borrador', c.week ? 'Cambio sin publicar' : 'Sin publicar', 'lista'];
};
function pintaSemana() {
  if (modoMes) return pintaMes();
  const d = dataDir; if (!d) return '';
  const cats = d.categories || [];
  const st = pasosDeSemana(cats.filter(c => !quitada(c)), borrador);
  const tarjetas = cats.map(c => {
    const w = semanaDe(c), [pill, txt] = estadoCat(c), baby = !c.usesChallenges;
    if (quitada(c)) return `<div class="fm-cat3 fm-cat3-quitada" data-catcard="${esc(c.categoryId)}">
      <span class="fm-cat3-cab"><b>${esc(c.category)}</b><span class="fm-pill ${pill}">${esc(txt)}</span></span>
      <span class="fm-quitada-txt">Sin ${baby ? 'mundo' : 'Reto'} esta semana · Lo quitó ${esc(c.removed.by || 'alguien del staff')}, ${esc(haceCuanto(c.removed.at))}${c.removed.reason ? `<b>Motivo: ${esc(c.removed.reason)}</b>` : ''}</span>
      ${c.removed.primary ? `<button type="button" class="fm-volver" data-volver="${esc(c.categoryId)}">Volver a ponerlo (${esc(nombreDe(c.removed.primary, baby))})</button>` : `<button type="button" class="fm-volver" data-cat="${esc(c.categoryId)}">Elegir ${baby ? 'mundo' : 'Reto'}</button>`}
    </div>`;
    const plan = !c.sessions ? 'Sin sesiones esa semana' : !c.coachId ? 'Sin Formador asignado' : `Formador: ${c.ready}/${c.sessions} sesiones listas`;
    return `<button type="button" class="fm-cat3" data-cat="${esc(c.categoryId)}" data-catcard="${esc(c.categoryId)}"${w?.primary ? ` style="${estiloMundo(w.primary, baby ? 'baby' : 'tanner')}"` : ''}>
      <span class="fm-cat3-cab"><b>${esc(c.category)}</b><span class="fm-pill ${pill}">${esc(txt)}</span></span>
      ${w?.primary ? `<span class="fm-cat3-reto">${iconoMundo(w.primary)}<span><small>${baby ? 'MUNDO' : 'RETO'}</small><strong>${esc(nombreDe(w.primary, baby))}${w.secondary ? `<i> + ${esc(nombreReto(w.secondary))}</i>` : ''}</strong>
          <em>${String(w.behavior || '').trim() ? `Queremos ver: ${esc(w.behavior)}` : 'Toca para decir qué quieres ver'}</em></span><span class="fm-cat3-ir">${ICO.flecha}</span></span>`
        : `<span class="fm-cat3-vacia">+ Elegir ${baby ? 'mundo' : 'Reto'}</span>`}
      ${notaCat(c.categoryId, d.weekStart, masDias(d.weekStart, 6))}
      <small class="fm-cat3-pie">${textoCiclo(c, d.weekStart) ? `<b class="fm-ciclo">${esc(textoCiclo(c, d.weekStart))}</b> · ` : ''}${borrador[c.categoryId]?.repite ? 'Se repite: la semana pasada salió «Todavía no» · ' : ''}${borrador[c.categoryId]?.base && temporadaCiclo ? `De la base de ${esc(temporadaCiclo.name)} · ` : ''}${esc(plan)}${c.week?.lastBy ? ` · Último cambio: ${esc(c.week.lastBy)}, ${esc(haceCuanto(c.week.updatedAt))}` : ''}</small>
    </button>`;
  }).join('');
  const segs = cats.filter(c => !quitada(c)).map(c => estadoCat(c)[2]);
  const listo = st.n && st.publicadas === st.n;
  const cta = st.sinPublicar ? `<button type="button" id="fmPublicarTodo" class="fm-play">${ICO.play}<span>Publicar semana (${st.sinPublicar})</span></button>${LINK_GUIA}`
    : listo ? '' : `<button type="button" class="fm-play" disabled><span>Elige los Retos para publicar</span></button>`;
  return `<section class="fm-game${listo ? ' ganada' : ''}">
      <div class="fm-game-top"><span>SEMANA TANNER · ${esc(rangoSemana(d.weekStart))}</span>${segPlan()}</div>
      <h1>${!st.n ? 'Sin categorías esa semana' : listo ? '¡Semana publicada!' : `${st.sinPublicar} ${st.sinPublicar === 1 ? 'Reto listo' : 'Retos listos'} para publicar`}</h1>
      <p>${listo ? 'Tus Formadores ya la ven. Ahora les toca a ellos.' : 'Ya viene armada con el Reto que sigue. Toca una categoría para cambiarla, o publícala así.'}</p>
      ${st.n ? barraXP(segs) : ''}
      ${st.n && !listo ? chipReloj(d.publishBy, `vie ${hora(d.publishBy)}`) : ''}
      ${cta}
    </section>
    ${franjaClub(d.weekStart, masDias(d.weekStart, 6), 'Esta semana en el club')}
    ${cats.length ? `<div class="fm-cats3">${tarjetas}</div>` : '<p class="fm-vacio">Ninguna categoría tiene horario esa semana.</p>'}`;
}
const segPlan = () => { const m = tab === 'temporada' ? 'temporada' : modoMes ? 'mes' : 'semana';
  return `<div class="fm-seg fm-seg-plan" role="group" aria-label="Planear">${[['semana', 'Semana'], ['mes', 'Mes'], ['temporada', 'Temporada']].map(([k, l]) => `<button type="button" data-modo-plan="${k}" class="${m === k ? 'activa' : ''}" aria-pressed="${m === k}">${l}</button>`).join('')}</div>`; };

/* Plan del mes (h90 → h117): ya no es una hoja aparte. Mismo lugar, otra
   vista: 4 semanas por categoría, lo vacío propuesto con el Reto que sigue. */
function pintaMes() {
  const top = `<div class="fm-game-top"><span>PLAN DEL MES</span>${segPlan()}</div>`;
  if (!mes) { cargaMes(); return `<section class="fm-game">${top}<h1>Armando tus 4 semanas…</h1></section>`; }
  if (mes.error) return `<section class="fm-game">${top}<h1>No se pudo cargar</h1><p>${esc(mes.error)}</p></section>`;
  const pendientes = mes.cats.reduce((n, k) => n + k.plan.filter(p => !p.publicada).length, 0);
  const segs = mes.cats.flatMap(k => k.plan.map(p => p.publicada ? 'ok' : 'lista'));
  return `<section class="fm-game${pendientes ? '' : ' ganada'}">${top}
      <h1>${pendientes ? `${pendientes} ${pendientes === 1 ? 'semana lista' : 'semanas listas'} para publicar` : '¡Mes publicado!'}</h1>
      <p>${esc(rangoSemana(mes.fechas[0]))} a ${esc(rangoSemana(mes.fechas[3]))}. Ya trae el Reto que sigue en cada categoría; cambia el que quieras.</p>
      ${barraXP(segs)}
      ${pendientes ? `<button type="button" id="fmPublicarMes" class="fm-play">${ICO.play}<span>Publicar ${pendientes} ${pendientes === 1 ? 'semana' : 'semanas'}</span></button>` : ''}
    </section>
    ${franjaClub(mes.fechas[0], masDias(mes.fechas[3], 6), 'En estas 4 semanas en el club')}
    <div class="fm-cats3">${mes.cats.map(k => `<section class="fm-mes-cat"><h3>${esc(k.c.category)}</h3>${notaCat(k.c.categoryId, mes.fechas[0], masDias(mes.fechas[3], 6))}<div class="fm-mes-grid">${k.plan.map((p, i) => `<button type="button" class="fm-mes-sem${p.publicada ? ' lista' : ''}" data-mes-cat="${esc(k.c.categoryId)}" data-mes-i="${i}"${p.publicada ? ' disabled' : ''} style="${estiloMundo(p.primary, k.c.usesChallenges ? 'tanner' : 'baby')}">${iconoMundo(p.primary)}<span><small>${esc(rangoSemana(p.weekStart))}${p.publicada ? ' · Publicada' : ''}</small><b>${esc(nombreDe(p.primary, !k.c.usesChallenges))}</b></span></button>`).join('')}</div></section>`).join('')}</div>`;
}

/* Cambiar una semana del mes (29/12/2026): los Retos con su color y su ícono,
   en vez de la lista del navegador. Un toque y queda. */
function hojaMes(k, i) {
  const p = k.plan[i], baby = !k.c.usesChallenges, otras = k.plan.filter((_, j) => j !== i).map(x => ({ weekStart: x.weekStart, primary: x.primary }));
  abreHoja(`${k.c.category} · ${rangoSemana(p.weekStart)}`, `<p class="fm-paso-eti">${baby ? 'MUNDO' : 'RETO'} DE LA SEMANA · TOCA UNO</p>
    <div class="fm-grid-retos" role="radiogroup">${k.codes.map(code => { const mot = code === p.primary ? '' : motivoReto(k.c, p.weekStart, code, otras), con = concepto(baby ? 'mundo_baby' : 'reto', code);
      return `<button type="button" role="radio" data-mes-reto="${esc(code)}" aria-checked="${p.primary === code}" class="${p.primary === code ? 'activa' : ''}${mot ? ' bloqueado' : ''}"${mot ? ' disabled' : ''} style="${estiloMundo(code, baby ? 'baby' : 'tanner')}">${iconoMundo(code)}<b>${esc(nombreDe(code, baby))}</b><small>${esc(mot ? `No se puede: ${mot}` : con?.question || con?.phrase || '')}</small></button>`; }).join('')}</div>`);
  $('fmHojaCuerpo').onclick = e => { const b = e.target.closest('[data-mes-reto]'); if (!b || b.disabled) return; p.primary = b.dataset.mesReto; cierraHoja(); pinta(); };
}

/* La hoja de una categoría (h117): un toque en un Reto y queda, con su
   conducta sugerida. La frase, el secundario y el historial, por si acaso. */
function hojaReto(c) {
  const w = { ...(semanaDe(c) || {}) }, baby = !c.usesChallenges;
  const kind = baby ? 'mundo_baby' : 'reto';
  const opciones = catalogo.concepts.filter(x => x.kind === kind);
  let tocada = false;
  const cuerpo = `<p class="fm-paso-eti">${baby ? 'MUNDO' : 'RETO'} DE LA SEMANA · TOCA UNO</p>
    ${textoCiclo(c, dataDir.weekStart) ? `<p class="fm-ciclo-nota">${esc(textoCiclo(c, dataDir.weekStart))}. Máximo ${CICLO.maxSeguidas} semanas seguidas y ${CICLO.maxVeces} veces por ciclo.</p>` : ''}
    <div class="fm-grid-retos" role="radiogroup">${opciones.map(o => { const mot = o.code === w.primary ? '' : motivoReto(c, dataDir.weekStart, o.code);
      return `<button type="button" role="radio" data-reto="${esc(o.code)}" aria-checked="${w.primary === o.code}" class="${w.primary === o.code ? 'activa' : ''}${mot ? ' bloqueado' : ''}"${mot ? ' disabled' : ''} style="${estiloMundo(o.code, baby ? 'baby' : 'tanner')}">${iconoMundo(o.code)}<b>${esc(o.name)}</b><small>${esc(mot ? `No se puede: ${mot}` : o.question || o.phrase || '')}</small></button>`; }).join('')}</div>
    ${w.primary ? `${tipReto(w.primary, { baby })}
      <label class="fm-campo"><span>Queremos ver en la cancha</span><input id="fmConducta" maxlength="140" value="${esc(w.behavior || '')}" placeholder="${esc(conductaDe(concepto(kind, w.primary)))}"></label>
      ${baby ? '' : `<details class="fm-mas"${w.secondary ? ' open' : ''}><summary><span>Reto secundario (opcional)</span></summary><select id="fmSec" data-botones="Reto secundario" data-opcional><option value="">Ninguno</option>${opciones.filter(o => o.code !== w.primary).map(o => `<option value="${esc(o.code)}"${w.secondary === o.code ? ' selected' : ''}>${esc(o.name)}</option>`).join('')}</select></details>`}
      <details class="fm-mas"><summary><span>Historial${c.week ? ' y quitar' : ''}</span></summary><section class="fm-historia" id="fmHistoria"><h4>Historial</h4><p class="fm-ayuda">Cargando…</p></section>
        ${c.week ? `<button type="button" class="fm-quitar" data-quitar="${esc(c.categoryId)}">Quitar el ${baby ? 'mundo' : 'Reto'} de esta semana</button>` : ''}</details>` : ''}`;
  abreHoja(`${c.category} · ${rangoSemana(dataDir.weekStart)}`, cuerpo, w.primary ? '<button type="button" class="primary" id="fmGuardaReto">Listo</button>' : '');
  if (w.primary) cargaHistoria(c);
  $('fmHojaCuerpo').oninput = e => { if (e.target.id === 'fmConducta') tocada = true; };
  const guarda = (primary, msg) => {
    const selSec = $('fmSec'), sec = selSec ? selSec.value : (w.secondary || '');
    const conducta = $('fmConducta');
    // Otro Reto: va su frase sugerida, salvo que Dirección haya escrito la suya.
    const behavior = primary !== w.primary && !tocada ? conductaDe(concepto(kind, primary)) : (conducta ? conducta.value.trim() : w.behavior || '');
    borrador[c.categoryId] = { primary, secondary: sec === primary ? '' : sec, behavior };
    cierraHoja(); pinta(); aviso(msg);
  };
  $('fmHoja').onclick = e => {
    if (e.target.id === 'fmHoja' || e.target.closest('[data-cerrar]')) return;
    const r = e.target.closest('[data-reto]');
    if (r) { guarda(r.dataset.reto, `${c.category}: ${nombreDe(r.dataset.reto, baby)}. Falta publicar.`); return; }
    if (e.target.closest('#fmGuardaReto')) {
      guarda(w.primary, 'Listo. Falta publicar para que lo vea el Formador.'); return;
    }
    const q = e.target.closest('[data-quitar]');
    if (q) quita(c);
  };
}

const ACCIONES = { creada: 'La guardó', guardada: 'La guardó', publicada: 'La publicó', editada: 'La cambió', quitada: 'La quitó', automatica: 'La publicó en automático (nadie la publicó a tiempo)' };
async function cargaHistoria(c) {
  const caja = $('fmHistoria'); if (!caja) return;
  try {
    const h = await rpc('v2_training_week_history', { organization_id: org, category_id: c.categoryId, week_start: dataDir.weekStart }) || [];
    if (!$('fmHistoria')) return;
    const desc = x => x ? `${nombreReto(x.primary)}${x.secondary ? ' + ' + nombreReto(x.secondary) : ''}${x.behavior ? ` · “${x.behavior}”` : ''}` : '';
    $('fmHistoria').innerHTML = `<h4>Historial</h4>${h.length ? `<ol>${h.map(x => `<li><b>${esc(x.by || 'TannerOS')}</b> ${esc((ACCIONES[x.action] || 'La cambió').toLowerCase())}${x.reason ? ` · <em>${esc(x.reason)}</em>` : ''} <time>${esc(haceCuanto(x.at))}</time>
        ${x.action === 'editada' && x.before ? `<small>Antes: ${esc(desc(x.before))}</small>` : ''}${x.after ? `<small>${x.action === 'editada' ? 'Ahora' : 'Quedó'}: ${esc(desc(x.after))}</small>` : x.before ? `<small>Tenía: ${esc(desc(x.before))}</small>` : ''}</li>`).join('')}</ol>` : '<p class="fm-ayuda">Sin cambios todavía.</p>'}`;
  } catch { if ($('fmHistoria')) $('fmHistoria').innerHTML = '<h4>Historial</h4><p class="fm-ayuda">El historial lo ven Presidencia y Dirección.</p>'; }
}

/* El motivo con un toque (22/12/2026): "no sé si deba de poner un motivo...
   si ponen errores que no le están entendiendo". Queda en el historial. */
const MOTIVOS_QUITAR = ['Vacaciones', 'No hay entreno esa semana', 'Me equivoqué de Reto'];
function pideMotivo(c) {
  return new Promise(resolve => {
    const caja = document.createElement('div');
    caja.className = 'fm-motivo-fondo';
    const nombre = c.usesChallenges ? 'Reto' : 'mundo';
    caja.innerHTML = `<div class="fm-motivo" role="dialog" aria-modal="true" aria-labelledby="fmMotivoTit">
      <small>QUITAR</small><h3 id="fmMotivoTit">¿Por qué quitas el ${nombre} de ${esc(c.category)}?</h3>
      <p>El Formador deja de verlo. Queda en el historial quién lo quitó y por qué.</p>
      <div class="fm-motivo-ops">${MOTIVOS_QUITAR.map(m => `<button type="button" data-motivo="${esc(m)}">${esc(m)}</button>`).join('')}<button type="button" data-motivo-otro>Otro</button></div>
      <label class="fm-motivo-otro" hidden><span>Escribe el motivo</span><input maxlength="160" placeholder="Ej. Torneo de fin de semana"><button type="button" data-motivo-listo>Quitar</button></label>
      <button type="button" class="fm-motivo-no" data-motivo-no>Cancelar</button>
    </div>`;
    const fin = v => { caja.remove(); document.removeEventListener('keydown', tecla); resolve(v); };
    const tecla = e => { if (e.key === 'Escape') fin(null); };
    document.addEventListener('keydown', tecla);
    caja.addEventListener('click', e => {
      if (e.target === caja || e.target.closest('[data-motivo-no]')) return fin(null);
      const b = e.target.closest('[data-motivo]'); if (b) return fin(b.dataset.motivo);
      if (e.target.closest('[data-motivo-otro]')) { const l = caja.querySelector('.fm-motivo-otro'); l.hidden = false; l.querySelector('input').focus(); return; }
      if (e.target.closest('[data-motivo-listo]')) { const v = caja.querySelector('.fm-motivo-otro input').value.trim(); if (v) fin(v); else caja.querySelector('.fm-motivo-otro input').focus(); }
    });
    caja.querySelector('.fm-motivo-otro input').addEventListener('keydown', e => { if (e.key === 'Enter') caja.querySelector('[data-motivo-listo]').click(); });
    document.body.appendChild(caja);
  });
}

async function quita(c) {
  const motivo = await pideMotivo(c);
  if (!motivo) return;
  try {
    await rpc('v2_remove_training_week', { organization_id: org, category_id: c.categoryId, week_start: dataDir.weekStart, reason: motivo });
    delete borrador[c.categoryId]; cierraHoja(); aviso(`Se quitó el ${c.usesChallenges ? 'Reto' : 'mundo'} de ${c.category} · ${motivo}`); await carga();
  } catch (e) { aviso(errorDe(e), 'error'); }
}

/* Plan del mes: carga las 4 semanas (lo publicado se respeta; lo vacío se
   propone con el Reto que sigue) y publica de un toque. */
// Las 4 semanas del mes con la regla del ciclo: cada propuesta cuenta las anteriores.
function planCiclo(c, codes, filas) {
  const extra = [];
  return filas.map(w => {
    const tiene = w.primary && codes.includes(w.primary);
    const primary = tiene ? w.primary : sugiereReto(codes, semanasCiclo(c, extra), w.weekStart);
    if (primary) extra.push({ weekStart: w.weekStart, primary });
    return { weekStart: w.weekStart, primary, publicada: tiene && w.status === 'published', propuesta: !tiene };
  });
}
async function cargaMes() {
  const inicio = dataDir.weekStart, fechas = [0, 1, 2, 3].map(i => masDias(inicio, 7 * i));
  try {
    const semanas = await Promise.all(fechas.map((f, i) => i === 0 ? Promise.resolve(dataDir) : rpc('v2_direction_week', { organization_id: org, week_start: f })));
    const cats = (dataDir.categories || []).map(c => {
      const codes = catalogo.concepts.filter(x => x.kind === (c.usesChallenges ? 'reto' : 'mundo_baby')).map(x => x.code);
      const filas = fechas.map((f, i) => { const w = (semanas[i]?.categories || []).find(x => x.categoryId === c.categoryId)?.week; return { weekStart: f, primary: w?.primary || null, status: w?.status || null, behavior: w?.behavior || '', secondary: w?.secondary || '' }; });
      return { c, codes, filas, plan: ciclo[c.categoryId] ? planCiclo(c, codes, filas) : planDelMes(codes, filas) };
    });
    mes = { fechas, cats };
  } catch (e) { mes = { error: errorDe(e) }; }
  if (tab === 'semana' && modoMes) pinta();
}
async function publicaMes(b) {
  const weeks = [];
  for (const k of mes.cats) k.plan.forEach((p, i) => {
    if (p.publicada || !p.primary) return;
    // Lo que Dirección ya había escrito para esa semana se conserva si no cambió el Reto.
    const igual = k.filas[i].primary === p.primary;
    const conducta = conductaDe(concepto(k.c.usesChallenges ? 'reto' : 'mundo_baby', p.primary));
    weeks.push({ categoryId: k.c.categoryId, weekStart: p.weekStart, primary: p.primary, secondary: igual ? k.filas[i].secondary : '', behavior: igual && k.filas[i].behavior ? k.filas[i].behavior : conducta });
  });
  if (!weeks.length) return;
  b.disabled = true;
  try {
    await rpc('v2_save_training_weeks', { organization_id: org, weeks, publish: true });
    borrador = {}; mes = null;
    festejo('¡Mes publicado!', `${weeks.length} ${weeks.length === 1 ? 'semana lista' : 'semanas listas'}. Tus Formadores ya las ven.`);
    await carga();
  } catch (err) { aviso(errorDe(err), 'error'); b.disabled = false; }
}

// Publicar la semana: un toque. La lista ES la revisión.
async function publica(b) {
  const cats = (dataDir?.categories || []).filter(c => semanaDe(c)?.primary && (borrador[c.categoryId] || c.week?.status !== 'published'));
  const weeks = cats.map(c => { const w = semanaDe(c); return { categoryId: c.categoryId, weekStart: dataDir.weekStart, primary: w.primary, secondary: w.secondary || '', behavior: w.behavior || '' }; });
  if (!weeks.length) return;
  if (b) b.disabled = true;
  try {
    await rpc('v2_save_training_weeks', { organization_id: org, weeks, publish: true });
    borrador = {}; mes = null;
    festejo('¡Semana publicada!', `${weeks.length} ${weeks.length === 1 ? 'categoría' : 'categorías'} con su Reto. Tus Formadores ya la ven.`);
    await carga();
  } catch (e) { aviso(errorDe(e), 'error'); if (b) b.disabled = false; }
}
/* ---------- Formador: su semana YA VIENE ARMADA (h117) ----------
   Cada sesión trae su jugada recomendada (la opción 1 del motor). Un toque
   confirma la semana completa; cambiar una jugada son dos toques. Si no
   confirma, el corte la deja con esta misma propuesta (piloto automático del
   servidor) y la familia nunca ve una semana vacía. */
const armadaActual = () => {
  const a = armaSemana({ sesiones: dataMia?.sessions || [], tareas: catalogo.tasks });
  for (const [id, cambios] of Object.entries(elecciones)) if (a[id]) for (const [i, taskId] of Object.entries(cambios)) {
    Object.assign(a[id].items[i], { taskId, text: '', propuesta: false });
    a[id].lista = !faltaParaLista({ reto: a[id].reto, objetivo: a[id].objetivo, items: a[id].items.filter(x => x.principal && (x.taskId || x.text)) }).length;
  }
  return a;
};
function pintaSesiones() {
  const d = dataMia; if (!d) return '';
  const ses = d.sessions || [], r = resumenSemana(ses);
  if (!ses.length) return `${pintaHoy()}${vacioConPractica(d)}`;
  const armada = armadaActual();
  const confirmables = Object.values(armada).filter(x => x.lista).length;
  const sinReto = Object.values(armada).filter(x => !x.lista).length;
  const retos = [...new Set(ses.map(s => s.week?.primary || s.plan?.challenge).filter(Boolean))].map(nombreReto);
  const jugadaBtn = (s, it, i, eti, lista) => {
    const t = it.taskId ? tarea(it.taskId) : null, n = NIVEL_NUM[t?.level] || 0;
    return `<button type="button" class="fm-jug${it.propuesta ? ' propuesta' : ''}" ${lista ? `data-ses="${esc(s.sessionId)}"` : `data-jugada="${esc(s.sessionId)}" data-i="${i}"`}${t ? ` style="${estiloMundo(t.primary, t.bank)}"` : ''}>
      ${t ? iconoMundo(t.primary) : ''}<span><small>${esc(eti)}</small><b>${esc(t?.name || it.text || 'Elige tu jugada')}</b></span>${n ? barras(n) : ''}</button>`;
  };
  const tarjeta = s => {
    const lista = s.plan?.status === 'ready', a = armada[s.sessionId];
    const reto = s.plan?.challenge || s.week?.primary;
    const items = lista ? (s.plan.items || []).map(i => ({ ...i, principal: !BASE.includes(i.block) })) : a.items;
    const principales = items.map((it, i) => [it, i]).filter(([it]) => it.principal);
    const imp = impactoDe(s).nivel;
    const pill = imp === 'suspended' ? ['sin', 'Sin entreno'] : lista ? ['ok', 'Lista'] : a.lista ? ['gris', 'Sugerida'] : ['pendiente', 'Falta el Reto'];
    return `<article class="fm-ses3${lista ? ' lista' : ''}">
      <button type="button" class="fm-ses3-cab" data-ses="${esc(s.sessionId)}"><span class="fm-ses-dia">${esc(dia(s.startsAt))}</span>
        <span class="fm-ses-txt"><b>${esc(s.category)}</b><small>${esc(hora(s.startsAt))}–${esc(hora(s.endsAt))}${reto ? ` · ${esc(nombreReto(reto))}` : ''}</small></span>
        <span class="fm-pill ${pill[0]}">${pill[1]}</span></button>
      ${avisoImpacto(s)}
      ${imp === 'suspended' ? '' : !lista && !a.lista ? `<p class="fm-ses3-falta">Dirección aún no publica el Reto. No tienes que hacer nada: te avisamos con la campana.</p>`
        : principales.map(([it, i], k) => jugadaBtn(s, it, i, principales.length > 1 ? `JUGADA ${k + 1}` : 'TU JUGADA', lista)).join('')}
    </article>`;
  };
  const calendario = semanaEnDias(d.weekStart, ses, tz).map(x => {
    const n = new Date(`${x.fecha}T12:00:00Z`);
    const nom = mayus(new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', weekday: 'short' }).format(n).replace('.', ''));
    return `<div class="fm-cal-dia${x.sesiones.length ? '' : ' vacio'}"><p class="fm-cal-fecha"><b>${esc(nom)}</b> ${n.getUTCDate()}</p>
      ${x.sesiones.map(s => { const lista = s.plan?.status === 'ready', reto = s.plan?.challenge || s.week?.primary;
        const imp = impactoDe(s).nivel;
        return `<button type="button" class="fm-cal-ses${lista ? ' lista' : ''}${imp !== 'none' ? ` imp-${imp}` : ''}" data-ses="${esc(s.sessionId)}"><span>${esc(hora(s.startsAt))}</span><b>${esc(s.category)}</b>${reto ? `<small>${esc(nombreReto(reto))}</small>` : ''}<i class="fm-pill ${imp === 'suspended' ? 'sin' : lista ? 'ok' : 'pendiente'}">${imp === 'suspended' ? 'Sin entreno' : imp === 'modified' ? 'Ojo: evento' : lista ? 'Lista' : 'Pendiente'}</i></button>`; }).join('')
        || '<small class="fm-cal-nada">Sin sesión</small>'}</div>`;
  }).join('');
  const segs = ses.map(s => s.plan?.status === 'ready' ? 'ok' : armada[s.sessionId]?.lista ? 'lista' : 'gris');
  const titulo = r.completa ? '¡Semana lista!' : 'Tu semana ya viene armada';
  const sub = r.completa ? 'Nos vemos en la cancha. El día de la sesión, abre HOY.'
    : `${r.pendientes} ${r.pendientes === 1 ? 'sesión' : 'sesiones'} con su jugada${retos.length ? ` para ${retos.join(' y ')}` : ''}. Toca una jugada para cambiarla, o confírmala así.`;
  return `${pintaHoy()}<section class="fm-game${r.completa ? ' ganada' : ''}">
      <div class="fm-game-top"><span>PRÓXIMA SEMANA · ${esc(rangoSemana(d.weekStart))}</span><span class="fm-game-marcador">${r.listas}/${r.total}</span></div>
      <h1>${titulo}</h1><p>${sub}</p>
      ${barraXP(segs)}
      ${r.completa ? '' : chipReloj(d.deadline, `corte ${fecha(d.deadline, { weekday: 'short' }).replace('.', '')} ${hora(d.deadline)}`)}
      ${confirmables ? `<button type="button" id="fmConfirmarTodo" class="fm-play">${ICO.play}<span>Confirmar mi semana (${confirmables})</span></button>${LINK_GUIA}` : ''}
      ${sinReto && !r.completa ? `<p class="fm-game-nota">${sinReto} ${sinReto === 1 ? 'sesión espera' : 'sesiones esperan'} el Reto de Dirección.</p>` : ''}
    </section>
    ${vistaSemana === 'calendario' ? `<div class="fm-cal">${calendario}</div>` : `<div class="fm-lista">${ses.map(tarjeta).join('')}</div>`}
    <div class="fm-vistas" role="tablist" aria-label="Ver mi semana como">
      <button type="button" role="tab" aria-selected="${vistaSemana === 'tarjetas'}" data-vista="tarjetas">Tarjetas</button>
      <button type="button" role="tab" aria-selected="${vistaSemana === 'calendario'}" data-vista="calendario">Calendario</button></div>`;
}
const BASE = ['calentar', 'llegada', 'jugar'];

// Cambiar una jugada: las 3 recomendadas con su porqué. Un toque y queda.
function opcionesJugada(s, i) {
  const ses = dataMia.sessions, deCat = ses.filter(x => x.categoryId === s.categoryId).sort((a, b) => String(a.startsAt).localeCompare(String(b.startsAt)));
  const esBaby = esBabyEtapa(s.stage), minutos = (new Date(s.endsAt) - new Date(s.startsAt)) / 60000;
  const bloque = bloquesDeSesion(minutos, esBaby)[i];
  const a = armadaActual(), actual = a[s.sessionId]?.items[i]?.taskId;
  const usos = {};
  Object.entries(a).forEach(([id, x]) => x.items.forEach((it, k) => { if (it.taskId && !(id === s.sessionId && k === +i)) usos[it.taskId] = (usos[it.taskId] || 0) + 1; }));
  ses.filter(x => x.plan?.status === 'ready').forEach(x => (x.plan.items || []).forEach(it => { if (it.taskId) usos[it.taskId] = (usos[it.taskId] || 0) + 1; }));
  const { opciones, aviso: av } = recomiendaConPorque({ tareas: catalogo.tasks, etapa: s.stage, esBaby, reto: s.week?.primary || s.plan?.challenge, secundario: s.week?.secondary,
    bloque, indiceSesion: deCat.findIndex(x => x.sessionId === s.sessionId), totalSesiones: deCat.length, usos, nombre: nombreReto });
  return { opciones, av, bloque, actual };
}
function hojaJugada(s, i) {
  const { opciones, av, bloque, actual } = opcionesJugada(s, i);
  abreHoja(`${bloque?.nombre || 'Tu jugada'} · ${dia(s.startsAt)} · ${s.category}`, `<p class="fm-ayuda">Te recomendamos estas ${opciones.length}. Toca una y listo.</p>
    <div class="fm-recos">${opciones.map(({ tarea: t, porque }) => `<button type="button" data-elige-j="${esc(t.id)}" class="${t.id === actual ? 'activa' : ''}" style="${estiloMundo(t.primary, t.bank)}"><b>${esc(t.name)}</b><small>${esc(t.buscamos)}</small><span class="fm-porque">${porque.map(p => `<i>${esc(p)}</i>`).join('')}</span></button>`).join('')}
      ${av ? `<p class="fm-recos-aviso">${esc(av)}</p>` : ''}</div>`,
    `<button type="button" class="secondary" data-mas-opciones>Más opciones</button>`);
  $('fmHoja').onclick = e => {
    const b = e.target.closest('[data-elige-j]');
    if (b) { elecciones[s.sessionId] = { ...(elecciones[s.sessionId] || {}), [i]: b.dataset.eligeJ }; cierraHoja(); pinta(); aviso(`Jugada cambiada: ${tarea(b.dataset.eligeJ)?.name || ''}`); return; }
    if (e.target.closest('[data-mas-opciones]')) { cierraHoja(); hojaSesion(s); }
  };
}

async function confirmarSemana(b) {
  const a = armadaActual();
  const van = (dataMia.sessions || []).filter(s => s.plan?.status !== 'ready' && a[s.sessionId]?.lista);
  if (!van.length) return;
  b.disabled = true;
  try {
    await Promise.all(van.map(s => {
      const x = a[s.sessionId];
      const items = x.items.filter(i => i.taskId || String(i.text || '').trim()).map(i => ({ block: i.block, taskId: i.taskId || '', text: i.taskId ? '' : i.text, difficulty: i.difficulty, space: i.space }));
      return rpc('v2_save_session_plan', { organization_id: org, session_id: s.sessionId, plan: { challenge: x.reto, objective: x.objetivo, items, ready: true } });
    }));
    elecciones = {};
    festejo('¡Semana lista, profe!', `${van.length} ${van.length === 1 ? 'sesión confirmada' : 'sesiones confirmadas'}. Nos vemos en la cancha.`);
    await carga();
  } catch (e) { aviso(errorDe(e), 'error'); b.disabled = false; }
}

/* Más (h117): lo que no se usa cada semana, a un toque y sin estorbar. */
/* La sección Formación (22/12/2026): Centro Tanner, Academias y Programas
   salían en una barra arriba que se cortaba; ahora viven aquí. El shell dice
   cuáles ve esta persona (window.tosSeccionLigas). */
const SUB_SECCION = { centro_tanner: 'Reglamento y políticas del club', academias: 'Sedes, grupos y horarios', cursosVerano: 'Cursos de verano, clínicas y eventos' };
function ligasSeccion() {
  const l = Array.isArray(window.tosSeccionLigas) ? window.tosSeccionLigas : [];
  if (!l.length) return '';
  return `<h3 class="fm-mas-tit">También en Formación</h3><section class="fm-mas-grid">${l.map(x => `<a class="fm-tile" href="${esc(x.href)}"><span class="fm-tile-ico">${ICO.estrella}</span><span><b>${esc(x.label)}</b><small>${esc(SUB_SECCION[x.code] || 'Abrir')}</small></span>${ICO.flecha}</a>`).join('')}</section>`;
}
window.addEventListener('tos:seccion', () => { if (tab === 'mas') pinta(); });
function pintaMas() {
  const t = (attrs, ico, titulo, sub) => `<button type="button" class="fm-tile" ${attrs}><span class="fm-tile-ico">${ico}</span><span><b>${titulo}</b><small>${sub}</small></span>${ICO.flecha}</button>`;
  return `<section class="fm-mas-grid">
    ${esDireccion ? t('data-tab="jugadores"', TAB_ICO.jugadores, 'Mis jugadores', 'Tu lista, capitán, subcapitán y notas') : ''}
    ${t('data-tab="temporada"', ICO.copa, 'Temporada', 'Apertura y Clausura: el plan del semestre')}
    ${t('data-tab="convivencia"', ICO.escudo, 'Convivencia', 'Código, reportes y casos')}
    ${esPresidencia ? t('data-tab="bono"', ICO.estrella, 'Bono TannerOS', 'Quién planeó a tiempo este mes') : ''}
    ${esDireccion ? t('data-parches', ICO.parche, 'Registrar parches', 'Campeón o Iniciación, por categoría') : ''}
    ${t('data-practica', ICO.balon, 'Practicar cómo se planea', '1 minuto, no se guarda nada')}
  </section>${ligasSeccion()}`;
}

/* ---------- Botones de juego (13/10/2026) ----------
   "Que sea como videojuego... que cualquier persona que sepa de fútbol pueda
   hacerlo." Dificultad como en un juego (Fácil verde, Normal amarillo, Difícil
   rojo) y el espacio con su cancha dibujada. Los valores no cambian (facil /
   base / dificil, completo / reducido); sólo cómo se ven y se dicen.
   PROP-FC-002 (aprobada 08/11/2026, decisión 3): los nombres oficiales son
   MÁS FÁCIL / BASE / MÁS DIFÍCIL. Se conservan los colores; cambia el texto. */
const NIVELES_JUEGO = [['facil', 'Más fácil', '¿Les cuesta?'], ['base', 'Base', 'Como viene'], ['dificil', 'Más difícil', '¿Ya les sale?']];
const NOMBRE_NIVEL = { facil: 'Más fácil', base: 'Base', dificil: 'Más difícil' };
const ESPACIOS = [['completo', 'Cancha completa', 'Más correr y decidir'], ['reducido', 'Cancha chica', 'Más toques y duelos']];
const NOMBRE_ESPACIO = { completo: 'Cancha completa', reducido: 'Cancha chica' };
const CANCHA = {
  completo: '<svg viewBox="0 0 64 40" aria-hidden="true"><rect x="3" y="3" width="58" height="34" rx="3"/><path d="M32 3v34"/><circle cx="32" cy="20" r="6"/><path d="M3 13h8v14H3M61 13h-8v14h8"/></svg>',
  reducido: '<svg viewBox="0 0 64 40" aria-hidden="true"><rect x="3" y="3" width="58" height="34" rx="3" class="fuera"/><rect x="16" y="9" width="32" height="22" rx="2"/><path d="M32 9v22M16 16h4v8h-4M48 16h-4v8h4"/></svg>'
};
function botonesDificultad(attr, actual) {
  return `<div class="fm-juego" role="radiogroup" aria-label="Dificultad">${NIVELES_JUEGO.map(([k, l, sub]) =>
    `<button type="button" role="radio" aria-checked="${actual === k}" class="fm-jbtn fm-jbtn-${k}${actual === k ? ' activa' : ''}" ${attr(k)}><b>${l}</b><small>${sub}</small></button>`).join('')}</div>`;
}
function botonesEspacio(attr, actual) {
  return `<div class="fm-espacio" role="radiogroup" aria-label="Espacio">${ESPACIOS.map(([k, l, sub]) =>
    `<button type="button" role="radio" aria-checked="${actual === k}" class="fm-ebtn${actual === k ? ' activa' : ''}" ${attr(k)}>${CANCHA[k]}<b>${l}</b><small>${sub}</small></button>`).join('')}</div>`;
}
const ajustes = (attrDif, dif, attrEsp, esp) => `<div class="fm-ajustes"><p class="fm-ajuste-tit">Dificultad</p>${botonesDificultad(attrDif, dif)}<p class="fm-ajuste-tit">Espacio</p>${botonesEspacio(attrEsp, esp)}</div>`;

/* ---------- Práctica guiada (13/10/2026) ----------
   "Que haya un ejemplo, como un onboarding para que el formador sepa cómo,
   un demo pero sin decirle demo." Cinco pantallas con una sesión de ejemplo:
   el Reto, las partes de la sesión, elegir la jugada, ajustarla y dejarla
   lista. No guarda nada ni avisa a nadie. */
const inicioFormacion = () => dataMia?.settings?.inicio || null;
function vacioConPractica(d) {
  const ini = inicioFormacion();
  const antes = ini && d?.weekStart && d.weekStart < ini;
  return `<section class="fm-practica-card">
      <span class="fm-practica-eti">${antes ? 'MUY PRONTO' : 'SIN SESIONES ESTA SEMANA'}</span>
      <h2>${antes ? `Formación arranca el ${esc(fecha(ini + 'T12:00:00Z', { day: 'numeric', month: 'long' }))}` : (esDireccion ? 'No hay sesiones de esa semana' : 'No tienes sesiones esa semana')}</h2>
      <p>${antes ? 'Tus sesiones aparecen solas con el horario de cada categoría. Mientras, practica cómo se planea una: toma 1 minuto y no se guarda nada.'
        : esDireccion ? 'Las sesiones salen del horario de cada categoría. Mientras, puedes ver cómo planea un Formador.' : 'Si deberías tenerlas, avísale a Dirección. Mientras, practica cómo se planea una sesión.'}</p>
      <button type="button" class="fm-practica-btn" data-practica>Practicar cómo se planea · 1 min</button></section>`;
}
function practica() {
  try { localStorage.setItem('tos:fm:practica', '1'); } catch {}
  const reto = catalogo.concepts.find(c => c.kind === 'reto' && c.code === '1v1') || catalogo.concepts.find(c => c.kind === 'reto');
  const recos = recomienda({ tareas: catalogo.tasks, etapa: 't10', reto: reto?.code, bloque: { escalon: 0 }, indiceSesion: 0, totalSesiones: 2 });
  const st = { paso: 1, tarea: null, dif: 'base', esp: 'completo' };
  const TOTAL = 5;
  const dots = () => `<div class="fm-pr-dots" aria-hidden="true">${Array.from({ length: TOTAL }, (_, i) => `<i class="${i + 1 <= st.paso ? 'on' : ''}"></i>`).join('')}</div>`;
  const tip = t => `<p class="fm-pr-tip"><span class="fm-pr-ico" aria-hidden="true">i</span><span>${t}</span></p>`;
  const t = () => st.tarea ? catalogo.tasks.find(x => x.id === st.tarea) : null;
  const pantallas = {
    1: () => `${dots()}<p class="fm-paso-eti">PASO 1 DE 5 · EL RETO</p><h3 class="fm-pregunta">Cada semana tiene un Reto</h3>
      <div class="fm-pr-reto" style="${estiloMundo('1v1', 'tanner')}"><span>RETO DE LA SEMANA</span><b>${esc(reto?.name || '1V1')}</b><p>${esc(reto?.question || '')}</p><p class="fm-conducta">Buscamos: que se atrevan a encarar</p></div>
      ${tip('Dirección decide el <b>qué</b> (el Reto). Tú decides el <b>cómo</b>: la jugada que vas a poner en la cancha.')}`,
    2: () => `${dots()}<p class="fm-paso-eti">PASO 2 DE 5 · TU SESIÓN</p><h3 class="fm-pregunta">Una sesión de 60 minutos tiene 3 partes</h3>
      <div class="fm-pr-partes"><div class="ya"><b>Calentar</b><small>Ya viene puesto</small><i style="flex:15"></i></div><div class="tu"><b>Tu jugada</b><small>Esto eliges tú</small><i style="flex:30"></i></div><div class="ya"><b>Jugar</b><small>Ya viene puesto</small><i style="flex:15"></i></div></div>
      ${tip('Sólo eliges <b>una</b> cosa: la jugada del centro. Calentar y jugar ya vienen listos (en 90 minutos son dos jugadas).')}`,
    3: () => `${dots()}<p class="fm-paso-eti">PASO 3 DE 5 · ELIGE TU JUGADA</p><h3 class="fm-pregunta">Te recomendamos 3. Toca una.</h3>
      <div class="fm-pr-recos">${recos.map(x => `<button type="button" data-pr-tarea="${esc(x.id)}" class="${st.tarea === x.id ? 'activa' : ''}"><b>${esc(x.name)}</b><small>${esc(x.buscamos || '')}</small></button>`).join('')}</div>
      ${tip('Están ordenadas para el Reto y para el día de la semana. Si quieres otra, en tu sesión real tienes <b>Ver más</b> y el <b>Álbum de jugadas</b>.')}`,
    4: () => `${dots()}<p class="fm-paso-eti">PASO 4 DE 5 · AJÚSTALA A TU GRUPO</p><h3 class="fm-pregunta">${esc(t()?.name || 'Tu jugada')}</h3>
      ${ajustes(k => `data-pr-dif="${k}"`, st.dif, k => `data-pr-esp="${k}"`, st.esp)}
      <p class="fm-modo fm-modo-${st.dif}">${st.dif === 'facil' ? `<b>Más fácil:</b> ${esc(t()?.easier || '')}` : st.dif === 'dificil' ? `<b>Más difícil:</b> ${esc(t()?.harder || '')}` : `<b>Base:</b> ${esc(t()?.juega || '')}`}</p>
      ${tip('¿Tu grupo va adelantado o le está costando? Súbele o bájale. No hay respuesta mala: <b>tú conoces a tus Tanners</b>.')}`,
    5: () => `${dots()}<p class="fm-paso-eti">PASO 5 DE 5 · DÉJALA LISTA</p><h3 class="fm-pregunta">Así queda tu sesión</h3>
      <ol class="fm-pr-resumen"><li><span>15 min</span><b>Calentar</b></li><li class="tu"><span>30 min</span><b>${esc(t()?.name || '')}</b><small>${NOMBRE_NIVEL[st.dif]} · ${NOMBRE_ESPACIO[st.esp]}</small></li><li><span>15 min</span><b>Jugar</b></li></ol>
      ${tip('Toca <b>Confirmar sesión</b> y listo. El día de la sesión, abre <b>Modo Cancha</b>: te dice qué decirles y qué observar.')}`,
    6: () => `<div class="fm-pr-fin"><div class="fm-pr-check" aria-hidden="true">✓</div><h3>¡Así se planea!</h3>
      <p>Reto → tu jugada → ajustarla → lista. Con tus sesiones reales son los mismos pasos: <b>3 toques por sesión</b>.</p>
      <p class="fm-ayuda">Esta fue una práctica: no se guardó nada.</p></div>`
  };
  const pie = () => st.paso === 6
    ? `<button type="button" class="secondary" data-pr-album>Ver el Álbum</button><button type="button" class="primary" data-cerrar>Ir a mis sesiones</button>`
    : `${st.paso > 1 ? '<button type="button" class="secondary" data-pr-atras>Atrás</button>' : ''}<button type="button" class="primary" data-pr-sig${st.paso === 3 && !st.tarea ? ' disabled' : ''}>${st.paso === 5 ? 'Confirmar lista' : 'Siguiente'}</button>`;
  const repinta = () => { $('fmHojaCuerpo').innerHTML = pantallas[st.paso](); $('fmHojaPie').innerHTML = pie(); };
  abreHoja('Práctica · Tu primera sesión', pantallas[1](), pie());
  $('fmHoja').classList.add('fm-hoja-practica');
  $('fmHoja').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.prTarea) { st.tarea = b.dataset.prTarea; repinta(); return; }
    if (b.dataset.prDif) { st.dif = b.dataset.prDif; repinta(); return; }
    if (b.dataset.prEsp) { st.esp = b.dataset.prEsp; repinta(); return; }
    if (b.hasAttribute('data-pr-sig')) { if (st.paso === 3 && !st.tarea) return; st.paso++; repinta(); return; }
    if (b.hasAttribute('data-pr-atras')) { st.paso = Math.max(1, st.paso - 1); repinta(); return; }
    if (b.hasAttribute('data-pr-album')) { cierraHoja(); tab = 'banco'; pinta(); }
  };
}

function hojaSesion(s, pre = '') {
  const ses = dataMia.sessions, indice = ses.filter(x => x.categoryId === s.categoryId).findIndex(x => x.sessionId === s.sessionId);
  const total = ses.filter(x => x.categoryId === s.categoryId).length;
  const minutos = (new Date(s.endsAt) - new Date(s.startsAt)) / 60000, esBaby = esBabyEtapa(s.stage);
  const bloques = bloquesDeSesion(minutos, esBaby);
  const reto = s.week?.primary || '', previo = s.plan?.items || [];
  // Lo ya usado en otras sesiones de la semana baja en la recomendación.
  const usos = {}; ses.filter(x => x.sessionId !== s.sessionId).forEach(x => (x.plan?.items || []).forEach(i => { if (i.taskId) usos[i.taskId] = (usos[i.taskId] || 0) + 1; }));
  const sel = bloques.map((b, i) => {
    const p = previo.find(x => x.block === b.key) || previo[i] && !previo[i].block && previo[i] || null;
    const base = b.juego ? (esBaby ? 'Partiditos 1v1, 2v2 o 3v3' : 'Juego libre') : b.principal ? '' : (esBaby ? 'Llegada activa con balón' : 'Calentamiento con balón');
    return { block: b.key, taskId: p?.taskId || '', text: p?.text || base, difficulty: p?.difficulty || 'base', space: p?.space || 'completo' };
  });
  // Desde el Álbum: la jugada entra en la primera tarea libre (o en la primera tarea).
  if (pre) {
    const libres = bloques.map((b, i) => b.principal && !sel[i].taskId && !sel[i].text ? i : -1).filter(i => i >= 0);
    const i = libres.length ? libres[0] : bloques.findIndex(b => b.principal);
    if (i >= 0) { sel[i].taskId = pre; sel[i].text = ''; }
  }
  // PROP-FC-002 · 2: tres tareas con su "por qué"; si no hay tres, lo dice.
  const recos = b => recomiendaConPorque({ tareas: catalogo.tasks, etapa: s.stage, esBaby, reto, secundario: s.week?.secondary, bloque: b, indiceSesion: indice, totalSesiones: total, usos, nombre: nombreReto });
  const grupos = (b, fuera) => verMas({ tareas: catalogo.tasks, etapa: s.stage, esBaby, reto, secundario: s.week?.secondary, excluir: fuera, nombre: nombreReto });
  const textoItem = it => it.taskId ? esc(tarea(it.taskId)?.name || 'Tarea') : esc(it.text || '');

  let obsHtml = '';  // la observación de Dirección, si la sesión ya pasó y tiene
  const cuerpo = () => `${avisoImpacto(s)}${obsHtml}
    <div class="fm-reto-card">${reto ? `<div class="fm-reto-cabeza" style="${estiloMundo(reto, esBaby ? 'baby' : 'tanner')}">${iconoMundo(reto)}<div><span>${esBaby ? 'MUNDO' : 'RETO'}</span><b>${esc(nombreDe(reto, esBaby))}</b></div></div>${s.week?.secondary ? `<small>Secundario: ${esc(nombreReto(s.week.secondary))}</small>` : ''}<p>${esc(concepto('reto', reto)?.question || concepto('mundo_baby', reto)?.phrase || '')}</p>${s.week?.behavior ? `<p class="fm-conducta">Buscamos: ${esc(s.week.behavior)}</p>` : ''}${tipReto(reto, { baby: esBaby })}`
      : `<span>OBJETIVO</span><p class="fm-ayuda">Dirección aún no publica el Reto de esta semana. Escribe tu objetivo: cuenta igual.</p><input id="fmObjetivo" maxlength="140" value="${esc(s.plan?.objective || '')}" placeholder="Ej. que se atrevan a encarar">`}</div>
    ${bloques.map((b, i) => {
      const it = sel[i];
      return `<section class="fm-bloque" data-i="${i}"><header><b>${esc(b.nombre)}</b>${it.taskId || it.text ? `<button type="button" class="fm-link" data-cambiar="${i}">Cambiar</button>` : ''}</header>
        ${it.taskId || it.text ? `<p class="fm-elegida">${textoItem(it)}${it.taskId ? `<small>${esc(tarea(it.taskId)?.buscamos || '')}</small>` : ''}</p>`
          : (r => `<div class="fm-recos">${r.opciones.map(({ tarea: t, porque }) => `<button type="button" data-elige="${i}" data-task="${esc(t.id)}"><b>${esc(t.name)}</b><small>${esc(t.buscamos)}</small><span class="fm-porque">${porque.map(p => `<i>${esc(p)}</i>`).join('')}</span></button>`).join('')}
             ${r.aviso ? `<p class="fm-recos-aviso">${esc(r.aviso)}</p>` : ''}
             <div class="fm-recos-acc"><button type="button" class="fm-link" data-mas="${i}">Ver más</button><button type="button" class="fm-link" data-escribe="${i}">Escribir otra</button></div></div>`)(recos(b))}
        ${b.principal && (it.taskId || it.text) ? ajustes(k => `data-dif="${i}" data-v="${k}"`, it.difficulty, k => `data-esp="${i}" data-v="${k}"`, it.space) : ''}
      </section>`;
    }).join('')}
    <p id="fmFalta" class="fm-falta"></p>`;
  const repinta = () => { $('fmHojaCuerpo').innerHTML = cuerpo(); };
  abreHoja(`${dia(s.startsAt)} · ${s.category} · ${hora(s.startsAt)}–${hora(s.endsAt)}`, cuerpo(),
    `${esDireccion && yaPaso(s) ? '<button type="button" class="secondary" id="fmObservar">Observar</button>' : ''}${s.plan?.status === 'ready' ? '' : '<button type="button" class="secondary" id="fmGuardar">Seguir después</button>'}<button type="button" class="primary" id="fmConfirmar">${s.plan?.status === 'ready' ? 'Guardar cambios' : 'Confirmar sesión'}</button>`);
  if ($('fmObservar')) $('fmObservar').onclick = () => hojaObservar(s);
  // Llega después: sólo se pinta si esta misma hoja sigue abierta.
  const abierta = $('fmHojaTitulo').textContent;
  if (yaPaso(s)) pintaObservaciones(s, html => { if ($('fmHojaTitulo').textContent !== abierta || $('fmHoja').classList.contains('hidden')) return; obsHtml = html; repinta(); });
  $('fmHojaCuerpo').onclick = e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.elige) { const it = sel[+t.dataset.elige]; it.taskId = t.dataset.task; it.text = ''; repinta(); }
    else if (t.dataset.cambiar) { const it = sel[+t.dataset.cambiar]; it.taskId = ''; it.text = ''; repinta(); }
    else if (t.dataset.mas) {
      const i = +t.dataset.mas, caja = t.closest('.fm-recos');
      const mostradas = recos(bloques[i]).opciones.map(o => o.tarea.id);
      const g = grupos(bloques[i], mostradas);
      caja.innerHTML = g.length ? g.map(x => `<p class="fm-recos-grupo">${esc(x.titulo)}</p>${x.tareas.map(y => `<button type="button" data-elige="${i}" data-task="${esc(y.id)}"><b>${esc(y.name)}</b><small>${esc(nombreReto(y.primary))}${y.level ? ' · ' + esc(concepto('nivel', y.level)?.name || '') : ''}</small></button>`).join('')}`).join('')
        : `<p class="fm-recos-aviso">No hay más tareas oficiales para esta etapa.</p><button type="button" class="fm-link" data-escribe="${i}">Escribir otra</button>`;
    } else if (t.dataset.escribe) {
      const i = +t.dataset.escribe;
      t.closest('.fm-recos').innerHTML = `<div class="fm-escribe"><input data-texto="${i}" maxlength="140" placeholder="¿Qué van a hacer?"><button type="button" class="primary" data-usa="${i}">Usar</button></div>`;
      $('fmHojaCuerpo').querySelector(`[data-texto="${i}"]`).focus();
    } else if (t.dataset.usa) {
      const i = +t.dataset.usa, txt = $('fmHojaCuerpo').querySelector(`[data-texto="${i}"]`).value.trim();
      if (txt) { sel[i].text = txt.slice(0, 140); sel[i].taskId = ''; repinta(); }
      else { aviso('Escribe qué van a hacer', 'error'); $('fmHojaCuerpo').querySelector(`[data-texto="${i}"]`).focus(); }
    } else if (t.dataset.dif) { sel[+t.dataset.dif].difficulty = t.dataset.v; repinta(); }
    else if (t.dataset.esp) { sel[+t.dataset.esp].space = t.dataset.v; repinta(); }
  };
  const guarda = async listo => {
    const objetivo = $('fmObjetivo')?.value.trim() || s.plan?.objective || '';
    const items = sel.filter(x => x.taskId || x.text).map(x => ({ block: x.block, taskId: x.taskId || '', text: x.taskId ? '' : x.text, difficulty: x.difficulty, space: x.space }));
    // El juego libre solo no hace una sesión: falta la tarea principal.
    const principales = bloques.map((b, i) => b.principal && (sel[i].taskId || sel[i].text)).filter(Boolean).length;
    const falta = faltaParaLista({ reto, objetivo, items: principales ? items : [] });
    if (listo && falta.length) { $('fmFalta').textContent = `Para dejarla lista falta ${falta.join(' y ')}.`; return; }
    const btn = listo ? $('fmConfirmar') : $('fmGuardar'); btn.disabled = true;
    try {
      await rpc('v2_save_session_plan', { organization_id: org, session_id: s.sessionId, plan: { challenge: reto, objective: objetivo, items, ready: listo } });
      cierraHoja(); aviso(listo ? 'Sesión lista' : 'Guardada. Te falta confirmarla.'); await carga();
    } catch (e) { $('fmFalta').textContent = errorDe(e); btn.disabled = false; }
  };
  if ($('fmGuardar')) $('fmGuardar').onclick = () => guarda(false);
  $('fmConfirmar').onclick = () => guarda(true);
}

/* ---------- Observación de Dirección Deportiva (PROP-FC-002 · 6, h77) ----------
   Independiente del cierre del Formador: cinco puntos con Sí / A veces /
   Todavía no y una nota opcional. Observa la sesión, no califica al niño.
   El Formador la lee en su sesión; las familias no la ven. */
const PUNTOS_OBS = [['aprendizaje', 'Aprendizaje'], ['participacion', 'Participación'], ['seguridad', 'Seguridad'], ['adaptacion', 'Adaptación'], ['convivencia', 'Convivencia']];
const yaPaso = s => new Date(s.startsAt) <= new Date();
async function pintaObservaciones(s, pon) {
  let r = null; try { r = await rpc('v2_session_review', { organization_id: org, session_id: s.sessionId }); } catch { return; }
  const obs = r?.observations || [];
  if (!obs.length || !$('fmHojaCuerpo')) return;
  pon(`<section class="fm-obs-leida"><h4>Observación de Dirección</h4>${obs.map(o => `<div>
      <p class="fm-obs-puntos">${PUNTOS_OBS.filter(([k]) => o.checklist?.[k]).map(([k, l]) => `<span class="fm-obs-${esc(o.checklist[k])}">${esc(l)}: ${esc(CIERRE[o.checklist[k]])}</span>`).join('')}</p>
      ${o.note ? `<p>${esc(o.note)}</p>` : ''}<small>${esc(o.by)} · ${esc(fecha(o.at, { day: 'numeric', month: 'short' }))}</small></div>`).join('')}</section>`);
}
function hojaObservar(s) {
  const st = {};
  const cuerpo = () => `<p class="fm-ayuda">Observas la sesión, no calificas a los niños. Marca lo que viste; la nota es opcional.</p>
    ${PUNTOS_OBS.map(([k, l]) => `<div class="fm-obs-fila"><b>${l}</b><div class="fm-obs-ops" role="radiogroup" aria-label="${l}">${Object.entries(CIERRE).map(([v, t]) => `<button type="button" role="radio" aria-checked="${st[k] === v}" class="${st[k] === v ? 'activa' : ''}" data-obs="${k}" data-v="${v}">${t}</button>`).join('')}</div></div>`).join('')}
    <textarea id="fmObsNota" maxlength="600" rows="3" placeholder="¿Qué viste? ¿Qué ajustarías?"></textarea><p id="fmObsFalta" class="fm-falta"></p>`;
  abreHoja(`Observar · ${s.category} · ${dia(s.startsAt)}`, cuerpo(), '<button type="button" class="secondary" data-cerrar>Cancelar</button><button type="button" class="primary" id="fmObsGuardar">Guardar observación</button>');
  $('fmHojaCuerpo').onclick = e => {
    const b = e.target.closest('[data-obs]'); if (!b) return;
    const nota = $('fmObsNota').value; st[b.dataset.obs] = st[b.dataset.obs] === b.dataset.v ? undefined : b.dataset.v;
    $('fmHojaCuerpo').innerHTML = cuerpo(); $('fmObsNota').value = nota;
  };
  $('fmObsGuardar').onclick = async () => {
    const checklist = Object.fromEntries(Object.entries(st).filter(([, v]) => v));
    const note = $('fmObsNota').value.trim();
    if (!note && !Object.keys(checklist).length) { $('fmObsFalta').textContent = 'Marca al menos un punto o escribe qué viste.'; return; }
    const b = $('fmObsGuardar'); b.disabled = true;
    try { await rpc('v2_add_session_observation', { organization_id: org, session_id: s.sessionId, note: note || null, checklist }); cierraHoja(); aviso('Observación guardada'); }
    catch (e) { b.disabled = false; $('fmObsFalta').textContent = errorDe(e); }
  };
}

/* ---------- HOY · Modo Cancha · Cierre ----------
   "El profe debe entender qué enseñar hoy en menos de 10 segundos" y cerrar
   en menos de 20. Modo Cancha: tarea, tiempo, DILE y 2–3 OBSERVA, Siguiente.
   Cierre: ¿Apareció lo que buscábamos? Sí / A veces / Todavía no. */
const CIERRE = { si: 'Sí', a_veces: 'A veces', todavia_no: 'Todavía no' };
function pintaHoy() {
  const hoy = (dataHoy?.sessions || []);
  if (!hoy.length) return '';
  return hoy.map(s => {
    const reto = s.plan?.challenge || s.week?.primary, busca = s.week?.behavior || s.plan?.objective;
    const frase = (s.plan?.items || []).map(i => tarea(i.taskId)).find(t => t?.dile?.length)?.dile[0];
    return `<button type="button" class="fm-hoy${s.closure ? ' cerrada' : ''}" data-hoy="${esc(s.sessionId)}">
      <span class="fm-hoy-eti">HOY · ${esc(s.category)} · ${esc(hora(s.startsAt))}</span>
      <b>${reto ? `${esBabyEtapa(s.stage) ? 'MUNDO' : 'RETO'}: ${esc(nombreReto(reto))}` : 'Sin Reto'}</b>
      ${busca ? `<span>Hoy buscamos: ${esc(busca)}</span>` : ''}${frase ? `<span class="fm-hoy-frase">“${esc(frase)}”</span>` : ''}
      <span class="fm-hoy-cta${s.plan && !s.closure ? ' boton' : ''}">${s.closure ? `Cerrada · ${esc(CIERRE[s.closure])}` : s.plan ? 'Ver mi sesión' : 'Sin plan · Cerrar al terminar'}</span></button>`;
  }).join('');
}
let reloj = null, wakeLock = null;
async function modoCancha(s) {
  const pasos = (s.plan?.items || []).map(i => ({ ...i, t: tarea(i.taskId) }));
  let paso = 0, inicio = Date.now();
  try { wakeLock = await navigator.wakeLock?.request('screen'); } catch { wakeLock = null; }
  const observables = t => String(t?.observa || '').split(/,\s*|\s+y\s+/).map(x => mayus(x.trim())).filter(Boolean).slice(0, 3);
  const pinta = () => {
    const p = pasos[paso];
    $('fmHoja').classList.add('fm-cancha');
    if (!p) return cierre();
    abreHoja(`${s.category} · ${paso + 1} de ${pasos.length}`, `
      <div class="fm-cancha-paso"><span>${esc(String(p.block || '').replace(/\d$/, '').toUpperCase() || 'TAREA')}</span>
        <h3>${esc(p.t?.name || p.text || '')}</h3>
        <p class="fm-reloj" id="fmReloj">0:00</p>
        ${p.t?.dile?.length ? `<p class="fm-dile">${p.t.dile.map(f => `“${esc(f)}”`).join('<br>')}</p>` : ''}
        ${p.t ? `<ul class="fm-observa">${observables(p.t).map(o => `<li>${esc(o)}</li>`).join('')}</ul>` : ''}
        ${p.t ? `<div class="fm-juego dos"><button type="button" class="fm-jbtn fm-jbtn-facil" data-ver="facil"><b>Más fácil</b><small>¿Les cuesta?</small></button><button type="button" class="fm-jbtn fm-jbtn-dificil" data-ver="dificil"><b>Más difícil</b><small>¿Ya les sale?</small></button></div>
          <p class="fm-tarea-extra hidden" data-extra="facil">${esc(p.t.easier || '')}</p><p class="fm-tarea-extra hidden" data-extra="dificil">${esc(p.t.harder || '')}</p>` : ''}
      </div>`,
      `${paso ? '<button type="button" class="secondary" id="fmAtras">Atrás</button>' : '<a class="secondary fm-btn-link" href="/asistencia/">Pasar lista</a>'}<button type="button" class="primary" id="fmSiguiente">${paso === pasos.length - 1 ? 'Terminar' : 'Siguiente'}</button>`);
    inicio = Date.now(); clearInterval(reloj);
    reloj = setInterval(() => { const sgs = Math.floor((Date.now() - inicio) / 1000), r = $('fmReloj'); if (r) r.textContent = `${Math.floor(sgs / 60)}:${String(sgs % 60).padStart(2, '0')}`; }, 1000);
    $('fmHojaCuerpo').onclick = e => { const v = e.target.closest('[data-ver]'); if (v) $('fmHojaCuerpo').querySelector(`[data-extra="${v.dataset.ver}"]`).classList.toggle('hidden'); };
    $('fmSiguiente').onclick = () => { paso++; pinta(); };
    if ($('fmAtras')) $('fmAtras').onclick = () => { paso--; pinta(); };
  };
  const cierre = () => {
    clearInterval(reloj);
    const busca = s.week?.behavior || s.plan?.objective || (s.plan?.challenge ? nombreReto(s.plan.challenge) : 'lo que trabajamos');
    abreHoja(`${s.category} · Cierre`, `<div class="fm-cierre"><p>¿Apareció lo que buscábamos?</p><b>${esc(busca)}</b>
        <div class="fm-cierre-ops">${Object.entries(CIERRE).map(([k, l]) => `<button type="button" data-cierre="${k}" class="${s.closure === k ? 'activa' : ''}">${l}</button>`).join('')}</div>
        <label class="fm-campo">Nota (opcional)<input id="fmNota" maxlength="200" value="${esc(s.closureNote || '')}" placeholder="Algo que quieras recordar"></label>
        <p id="fmFalta" class="fm-falta"></p></div>`, '');
    $('fmHojaCuerpo').onclick = async e => {
      const b = e.target.closest('[data-cierre]'); if (!b) return;
      $('fmHojaCuerpo').querySelectorAll('[data-cierre]').forEach(x => { x.disabled = true; });
      try {
        await rpc('v2_close_session', { organization_id: org, session_id: s.sessionId, closure: b.dataset.cierre, note: $('fmNota').value.trim() || null });
        cierraHoja(); aviso('Sesión cerrada. ¡Gracias, profe!'); await carga();
      } catch (err) { $('fmFalta').textContent = errorDe(err); $('fmHojaCuerpo').querySelectorAll('[data-cierre]').forEach(x => { x.disabled = false; }); }
    };
  };
  pinta();
}

/* ---------- Álbum de jugadas (13/10/2026) ----------
   "Que sea fácil ver el banco y ponerlo, más dinámico, como gamification que
   entiendan todos." Como un videojuego: cada Reto es un MUNDO con su color, la
   escalera es el NIVEL (1 Sin rival → 4 En juego) y cada tarea es una CARTA
   con su misión y su grito para los niños. Tocar la carta la abre; desde ahí
   va directo a la sesión. Video y foto: próximamente. */
// Cada mundo con su ícono (13/10/2026): que el niño reconozca el Reto de un
// vistazo, como el escudo de un mundo en un videojuego. Trazo blanco sobre su color.
const ICONO_MUNDO = ICONOS_RETO;
const iconoMundo = code => `<span class="fm-mico" aria-hidden="true"><svg viewBox="0 0 24 24">${ICONO_MUNDO[code] || '<circle cx="12" cy="12" r="5"/>'}</svg></span>`;
const NIVEL_TXT = ['', 'Sin rival', 'Con rival', 'Con decisión', 'En juego'];
const usadasEnMiSemana = () => new Set((dataMia?.sessions || []).flatMap(x => (x.plan?.items || []).map(i => i.taskId)).filter(Boolean));
const barras = n => `<span class="fm-nivel" aria-label="Nivel ${n} de 4">${[1, 2, 3, 4].map(k => `<i class="${k <= n ? 'on' : ''}"></i>`).join('')}</span>`;
function cartaMini(t, usadas) {
  const n = NIVEL_NUM[t.level] || 0, color = colorDeMundo(t.primary, t.bank);
  return `<button type="button" class="fm-carta" data-carta="${esc(t.id)}" style="${estiloMundo(t.primary, t.bank)}">
    <span class="fm-carta-banda"><span class="fm-carta-mundo">${iconoMundo(t.primary)}<span>${esc(nombreReto(t.primary))}</span></span>${n ? barras(n) : '<span class="fm-nivel-baby">Baby</span>'}</span>
    <span class="fm-carta-cuerpo"><b>${esc(t.name)}</b>
      <small class="fm-carta-mision">${esc(t.buscamos || '')}</small>
      ${t.dile?.[0] ? `<em class="fm-carta-grito">“${esc(t.dile[0])}”</em>` : ''}</span>
    <span class="fm-carta-pie">${n ? `Nivel ${n} · ${esc(NIVEL_TXT[n])}` : esc(t.bank === 'baby' ? 'Banco Baby' : '')}${usadas.has(t.id) ? '<i class="fm-carta-usada">En tu semana</i>' : ''}</span>
  </button>`;
}
function gridAlbum() {
  const lista = filtraAlbum(catalogo.tasks, album), usadas = usadasEnMiSemana();
  return lista.length ? lista.map(t => cartaMini(t, usadas)).join('') : '<p class="fm-vacio">No hay jugadas con ese filtro.</p>';
}
function pintaBanco() {
  const kind = album.banco === 'baby' ? 'mundo_baby' : 'reto';
  const mundos = catalogo.concepts.filter(c => c.kind === kind);
  const total = catalogo.tasks.filter(t => t.bank === album.banco).length;
  const usadas = usadasEnMiSemana();
  const mundo = mundos.find(m => m.code === album.mundo);
  return `<section class="fm-album-hero${mundo ? ' con-mundo' : ''}"${mundo ? ` style="${estiloMundo(mundo.code, album.banco)}"` : ''}>${mundo ? iconoMundo(mundo.code) : ''}<span>ÁLBUM DE JUGADAS</span><h1>${total} jugadas · ${mundos.length} mundos</h1>
      <p>${mundo ? `${esc(mundo.name)}: ${esc(mundo.question || mundo.phrase || '')}` : 'Elige un mundo, sube de nivel y toca una carta para llevarla a tu sesión.'}</p>
      ${usadas.size ? `<p class="fm-album-uso">Esta semana usas ${usadas.size} ${usadas.size === 1 ? 'jugada' : 'jugadas'}</p>` : ''}</section>
    <div class="fm-album-filtros">
      <div class="fm-seg" role="group" aria-label="Banco"><button type="button" data-banco="tanner" class="${album.banco === 'tanner' ? 'activa' : ''}">Tanner</button><button type="button" data-banco="baby" class="${album.banco === 'baby' ? 'activa' : ''}">Baby</button></div>
      <input type="search" id="fmBusca" placeholder="Buscar jugada…" value="${esc(album.busca)}" aria-label="Buscar jugada">
    </div>
    <nav class="fm-mundos" aria-label="Mundos"><button type="button" data-mundo=""${!album.mundo ? ' class="activa"' : ''}>Todos</button>${mundos.map(m => `<button type="button" data-mundo="${esc(m.code)}" style="${estiloMundo(m.code, album.banco)}"${album.mundo === m.code ? ' class="activa"' : ''}>${iconoMundo(m.code)}${esc(m.name)}</button>`).join('')}</nav>
    ${album.banco === 'tanner' ? `<div class="fm-seg fm-niveles" role="group" aria-label="Nivel">${[0, 1, 2, 3, 4].map(n => `<button type="button" data-nivel="${n}" class="${Number(album.nivel) === n ? 'activa' : ''}">${n ? `${n} · ${NIVEL_TXT[n]}` : 'Todos los niveles'}</button>`).join('')}</div>` : ''}
    <div class="fm-album" id="fmAlbum">${gridAlbum()}</div>`;
}

function hojaCarta(t) {
  const n = NIVEL_NUM[t.level] || 0, color = colorDeMundo(t.primary, t.bank);
  const mias = (dataMia?.sessions || []).filter(x => (t.bank === 'baby') === esBabyEtapa(x.stage) && (!(t.stages || []).length || !x.stage || t.stages.includes(x.stage)));
  abreHoja(t.name, `<div class="fm-carta-grande" style="${estiloMundo(t.primary, t.bank)}">
      <div class="fm-carta-banda"><span class="fm-carta-mundo">${iconoMundo(t.primary)}<span>${esc(nombreReto(t.primary))}</span></span>${n ? `${barras(n)}<small>Nivel ${n} · ${esc(NIVEL_TXT[n])}</small>` : '<small>Banco Baby</small>'}</div>
      <section><h4>Misión</h4><p>${esc(t.buscamos || '')}</p></section>
      ${t.dile?.length ? `<section class="fm-grito"><h4>Grito para los niños</h4>${t.dile.map(f => `<p>“${esc(f)}”</p>`).join('')}</section>` : ''}
      <section><h4>Cómo se juega</h4><p>${esc(t.juega || '')}</p></section>
      ${t.montaje ? `<section><h4>Montaje</h4><p>${esc(t.montaje)}</p></section>` : ''}
      ${t.observa ? `<section><h4>Observa</h4><p>${esc(t.observa)}</p></section>` : ''}
      <div class="fm-juego dos"><button type="button" class="fm-jbtn fm-jbtn-facil" data-modo="facil"><b>Más fácil</b><small>¿Les cuesta?</small></button><button type="button" class="fm-jbtn fm-jbtn-dificil" data-modo="dificil"><b>Más difícil</b><small>¿Ya les sale?</small></button></div>
      <p class="fm-modo fm-modo-facil hidden" data-ver-modo="facil"><b>Más fácil:</b> ${esc(t.easier || '')}</p>
      <p class="fm-modo fm-modo-dificil hidden" data-ver-modo="dificil"><b>Más difícil:</b> ${esc(t.harder || '')}</p>
      ${t.space ? `<p class="fm-ayuda"><b>Espacio:</b> ${esc(t.space)}</p>` : ''}${t.adapta ? `<p class="fm-ayuda"><b>Adapta:</b> ${esc(t.adapta)}</p>` : ''}
      ${t.bank === 'tanner' ? `<section class="fm-recursos" id="fmRecursos">${recursosDeCarta(t)}</section>` : ''}
    </div>`,
    mias.length ? '<button type="button" class="primary" id="fmAgregar">Agregar a mi sesión</button>' : '');
  $('fmHoja').onclick = e => {
    const m = e.target.closest('[data-modo]');
    if (m) { const p = $('fmHojaCuerpo').querySelector(`[data-ver-modo="${m.dataset.modo}"]`); p.classList.toggle('hidden'); m.classList.toggle('activa', !p.classList.contains('hidden')); return; }
    if (e.target.closest('#fmAgregar')) { eligeSesion(t, mias); return; }
    const rc = e.target.closest('[data-rec-accion]'); if (rc) { decideRecurso(t, rc); return; }
    if (e.target.closest('[data-rec-agregar]')) { $('fmRecursos').innerHTML = recursosDeCarta(t, true); return; }
    const pr = e.target.closest('[data-rec-elige]'); if (pr) { $('fmRecursos').innerHTML = recursosDeCarta(t, true, pr.dataset.recElige); return; }
  };
}

/* ---- Recursos del Futbolista (PROP-FC-002, h76, 09/11/2026) ----
   Recurso = herramienta para resolver el Reto, nunca un Reto nuevo. En la
   carta se ven los recursos APROBADOS. Dirección Deportiva ve además los
   sugeridos (Aprobar / Descartar) y agrega uno nuevo: primero las familias
   que el mapa 04 relaciona con el Reto de la tarea. Etiquetar se hace ficha
   por ficha, leyendo la ficha: la sugerencia del mapa es una pista. */
function recursosDeCarta(t, agregando = false, elegido = '') {
  const tags = t.resources || [];
  const chips = tags.map(r => `<span class="fm-rec ${r.status === 'sugerida' ? 'sugerida' : ''}">
      <b>${esc(nombreRecurso(r.code))}</b><small>${r.relevance === 'principal' ? 'Principal' : 'Complementario'}${r.status === 'sugerida' ? ' · sugerido' : ''}</small>
      ${esDireccion && r.status === 'sugerida' ? `<span class="fm-rec-acc"><button type="button" data-rec-accion="aprobada" data-rec="${esc(r.code)}" data-rel="${esc(r.relevance)}">Aprobar</button><button type="button" data-rec-accion="descartada" data-rec="${esc(r.code)}" data-rel="${esc(r.relevance)}">Descartar</button></span>` : ''}</span>`).join('');
  const titulo = `<h4>Recursos</h4>`;
  if (!esDireccion) return tags.length ? `${titulo}<div class="fm-recs">${chips}</div>` : '';
  if (!agregando) return `${titulo}${tags.length ? `<div class="fm-recs">${chips}</div>` : '<p class="fm-ayuda">Sin recursos revisados todavía.</p>'}
    <button type="button" class="fm-link" data-rec-agregar>Agregar recurso</button>`;
  if (elegido) return `${titulo}<p class="fm-ayuda">${esc(nombreRecurso(elegido))} en “${esc(t.name)}” es…</p>
    <div class="fm-juego dos"><button type="button" class="fm-jbtn" data-rec-accion="aprobada" data-rec="${esc(elegido)}" data-rel="principal"><b>Principal</b><small>La tarea lo necesita</small></button>
      <button type="button" class="fm-jbtn" data-rec-accion="aprobada" data-rec="${esc(elegido)}" data-rel="complementaria"><b>Complementario</b><small>Ayuda, no es obligatorio</small></button></div>`;
  const ya = new Set(tags.map(r => r.code));
  const familias = catalogo.concepts.filter(c => c.kind === 'familia_recurso');
  const delReto = familias.filter(f => (f.attrs?.retos || []).includes(t.primary));
  const otras = familias.filter(f => !delReto.includes(f));
  const grupo = f => {
    const recs = catalogo.concepts.filter(c => c.kind === 'recurso' && c.attrs?.familia === f.code && !ya.has(c.code));
    return recs.length ? `<p class="fm-recos-grupo">${esc(f.name)}</p><div class="fm-recs">${recs.map(c => `<button type="button" class="fm-rec-btn" data-rec-elige="${esc(c.code)}">${esc(c.name)}</button>`).join('')}</div>` : '';
  };
  return `${titulo}${delReto.length ? `<p class="fm-ayuda">El mapa relaciona estas familias con ${esc(nombreReto(t.primary))}. Revisa que la ficha de verdad lo pida.</p>${delReto.map(grupo).join('')}` : ''}
    <details class="fm-mas"><summary><span>Otras familias</span></summary>${otras.map(grupo).join('')}</details>`;
}
async function decideRecurso(t, b) {
  b.disabled = true;
  try {
    await rpc('v2_set_task_resource', { organization_id: org, task_id: t.id, resource_code: b.dataset.rec, relevance: b.dataset.rel, status: b.dataset.recAccion });
    catalogo = await rpc('v2_formation_catalog', { organization_id: org });
    const nueva = catalogo.tasks.find(x => x.id === t.id) || t;
    $('fmRecursos').innerHTML = recursosDeCarta(nueva);
    aviso(b.dataset.recAccion === 'descartada' ? 'Recurso descartado' : 'Recurso aprobado');
  } catch (e) { b.disabled = false; aviso(errorDe(e), 'error'); }
}
function eligeSesion(t, mias) {
  if (mias.length === 1) { cierraHoja(); hojaSesion(mias[0], t.id); return; }
  abreHoja(`¿A qué sesión va “${t.name}”?`, `<div class="fm-lista">${mias.map(x => `<button type="button" class="fm-ses${x.plan?.status === 'ready' ? ' lista' : ''}" data-va="${esc(x.sessionId)}">
      <span class="fm-ses-dia">${esc(dia(x.startsAt))}</span><span class="fm-ses-txt"><b>${esc(x.category)}</b><small>${esc(hora(x.startsAt))}–${esc(hora(x.endsAt))}</small></span>
      <span class="fm-pill ${x.plan?.status === 'ready' ? 'ok' : 'pendiente'}">${x.plan?.status === 'ready' ? 'Lista' : 'Pendiente'}</span></button>`).join('')}</div>`, '<button type="button" class="secondary" data-cerrar>Cancelar</button>');
  $('fmHoja').onclick = e => { const b = e.target.closest('[data-va]'); if (!b) return; const ses = mias.find(x => x.sessionId === b.dataset.va); cierraHoja(); hojaSesion(ses, t.id); };
}

/* ---------- Ayuda y Modo guiado (h119) ----------
   "Que no se puedan confundir." Dos ayudas, siempre a un toque:
   1) El botón ? de arriba: "¿Quieres que te ayude?" + Cómo se hace, en 3 pasos.
   2) Modo guiado: una pregunta por pantalla y una lista para escoger. La
      primera opción es la recomendada; escoger avanza solo, como en un juego.
   Nada se guarda hasta el último toque (Confirmar / Publicar), igual que en
   la pantalla normal: el modo guiado sólo cambia cómo se recorre. */
const LINK_GUIA = '<button type="button" class="fm-guia-link" data-guiado>¿Primera vez? Te llevo paso a paso</button>';
const AYUDA = {
  formador: [
    ['¿Cómo dejo lista mi semana?', ['Abre <b>Mi semana</b> (abajo).', 'Mira tus sesiones: cada una ya trae su jugada.', 'Toca <b>Confirmar mi semana</b>. Listo.'], 'Hazlo antes del corte del domingo. El reloj amarillo te dice cuánto falta.'],
    ['¿Cómo cambio una jugada?', ['Toca la jugada de color.', 'Escoge una de las 3 recomendadas.', 'Toca <b>Confirmar mi semana</b>.']],
    ['¿Qué hago el día de la sesión?', ['Abre Formación: arriba sale la tarjeta <b>HOY</b>.', 'Tócala y entra a <b>Modo Cancha</b>.', 'Al terminar responde: ¿Apareció? <b>Sí / A veces / Todavía no</b>.']],
    ['¿Cómo paso lista?', ['En <b>Inicio</b>, tarjeta <b>Hoy entrenas</b>, toca <b>Pasar lista</b>.', 'Todos salen presentes: toca a los que faltaron.', 'Toca <b>Guardar lista</b>.']],
    ['¿Y si ese día no se entrenó?', ['En <b>Inicio</b>, tarjeta <b>Hoy entrenas</b>, toca <b>¿No se entrenó hoy?</b>', 'Escoge el motivo. Listo.'], 'Así no te cuenta como lista pendiente.'],
    ['¿Cómo anoto algo de un niño?', ['Abre <b>Jugadores</b> (abajo).', 'Toca al niño.', 'Toca una frase, por ejemplo <b>Gran actitud</b>. Se guarda sola.'], 'La ven sus profes y Dirección. La familia no.'],
    ['¿Cómo nombro capitán?', ['Abre <b>Jugadores</b> (abajo).', 'Toca la tarjeta <b>Capitán</b> o <b>Subcapitán</b>.', 'Toca al niño. Listo.']],
    ['¿Y si no confirmo a tiempo?', ['TannerOS deja la jugada recomendada.', 'Las familias nunca ven una semana vacía.', 'Pero no cuenta como planeada a tiempo para tu Bono.']],
    ['¿Qué significa cada etiqueta?', ['<b>Sugerida</b>: la armó TannerOS, falta tu toque.', '<b>Lista</b>: ya la confirmaste.', '<b>Falta el Reto</b>: espera a Dirección; tú no haces nada.']]
  ],
  direccion: [
    ['¿Cómo publico la semana?', ['Abre <b>Planear</b> (abajo).', 'Revisa el Reto de cada categoría: ya viene el que sigue.', 'Toca <b>Publicar semana</b>. Listo.'], 'Si nadie publica, el viernes 22:00 se publica sola la propuesta.'],
    ['¿Cómo cambio un Reto?', ['Toca la categoría.', 'Toca otro Reto de la lista.', 'Toca <b>Publicar semana</b>.']],
    ['¿Cómo cambio "Queremos ver"?', ['Toca la categoría.', 'Escribe la frase en <b>Queremos ver en la cancha</b>.', 'Toca <b>Listo</b> y luego <b>Publicar semana</b>.'], 'Cada cambio queda en el Historial: quién y cuándo.'],
    ['¿Cómo planeo el mes completo?', ['En <b>Planear</b> toca <b>Mes</b>.', 'Cambia el Reto de la semana que quieras.', 'Toca <b>Publicar</b>.']],
    ['¿Por qué un Reto sale gris?', ['Cada ciclo es de 12 semanas y se ven los 9 Retos.', 'Un Reto va máximo 2 semanas seguidas y 3 veces por ciclo.', 'El gris dice el motivo; escoge otro de la lista.'], 'Si la semana pasada salió «Todavía no», TannerOS te sugiere repetirlo (si el ciclo lo deja).'],
    ['¿Dónde nombro capitanes y veo las notas?', ['Abre <b>Más</b> (abajo) y toca <b>Mis jugadores</b>.', 'Escoge la categoría.', 'Toca <b>Capitán</b> o toca a un niño para ver sus notas.']],
    ['¿Dónde veo quién cambió qué?', ['Toca la categoría.', 'Abre <b>Historial</b>.', 'Ahí está cada cambio con nombre y fecha.']]
  ]
};
function botonAyuda() {
  if ($('fmAyudaBtn')) return;
  const top = document.querySelector('.tos-top-right'); if (!top) return;
  top.insertAdjacentHTML('afterbegin', '<button type="button" id="fmAyudaBtn" class="fm-ayuda-btn" aria-label="Ayuda: cómo se hace">?</button>');
  $('fmAyudaBtn').addEventListener('click', hojaAyuda);
}
function hojaAyuda() {
  const lista = esDireccion ? [...AYUDA.direccion, ...AYUDA.formador.slice(0, 3).map(([q, pasos, nota]) => [q, pasos.map(x => x.replace('Abre <b>Mi semana</b>', 'Abre <b>Sesiones</b>')), nota])] : AYUDA.formador;
  abreHoja('Ayuda', `<section class="fm-guia-cta"><b>¿Quieres que te ayude?</b><p>Te llevo paso a paso. Tú sólo escoges de una lista.</p>
      <button type="button" class="fm-play" data-guiado>${ICO.play}<span>Modo guiado</span></button></section>
    <p class="fm-paso-eti">CÓMO SE HACE</p>
    <div class="fm-faq">${lista.map(([q, pasos, nota]) => `<details><summary>${esc(q)}</summary><ol>${pasos.map(x => `<li><span>${x}</span></li>`).join('')}</ol>${nota ? `<p class="fm-faq-nota">${esc(nota)}</p>` : ''}</details>`).join('')}</div>`,
    '<button type="button" class="secondary" data-practica-ayuda>Practicar 1 minuto (no se guarda nada)</button>');
  $('fmHoja').onclick = e => {
    if (e.target.closest('[data-guiado]')) { cierraHoja(); modoGuiado(); return; }
    if (e.target.closest('[data-practica-ayuda]')) { cierraHoja(); practica(); }
  };
}
// Un paso por pantalla: arriba el avance, en medio la pregunta, abajo la lista.
function asistente(pasos, final) {
  let k = 0;
  const n = pasos.length;
  const muestra = () => {
    if (k >= n) { final(() => { k = n - 1; muestra(); }); return; }
    const p = pasos[k]();
    abreHoja('Modo guiado', `<div class="fm-guia-top"><span>PASO ${k + 1} DE ${n}</span>${barraXP(pasos.map((_, j) => j < k ? 'ok' : j === k ? 'lista' : 'gris'))}</div>
      ${p.cat ? `<div class="fm-guia-cab"><span class="fm-guia-sigla">${esc(p.sigla || p.cat)}</span><span><b>${esc(p.cat)}</b><small>${esc(p.sub || '')}</small></span></div>` : `<p class="fm-guia-eti">${esc(p.eti)}</p>`}<h3 class="fm-guia-preg">${esc(p.pregunta)}</h3>
      <div class="fm-guia-ops">${p.opciones.map((o, j) => `<button type="button" class="fm-guia-op${o.actual ? ' activa' : ''}" data-op="${j}"${o.estilo ? ` style="${o.estilo}"` : ''}>${o.ico || ''}<span><b>${esc(o.nombre)}</b>${o.sub ? `<small>${esc(o.sub)}</small>` : ''}</span>${o.reco ? `<i class="fm-guia-reco">★ ${esc(o.reco)}</i>` : ''}</button>`).join('')}</div>`,
      k ? '<button type="button" class="secondary" data-atras>‹ Atrás</button>' : '');
    $('fmHoja').onclick = e => {
      const b = e.target.closest('[data-op]');
      if (b) { p.opciones[+b.dataset.op].elige(); k++; muestra(); return; }
      if (e.target.closest('[data-atras]')) { k = Math.max(0, k - 1); muestra(); }
    };
  };
  muestra();
}
function finGuia({ titulo, sub, boton, accion, atras }) {
  abreHoja('Modo guiado', `<div class="fm-guia-fin">${ICO.copa}<h3>${esc(titulo)}</h3><p>${esc(sub)}</p>
    ${boton ? `<button type="button" class="fm-play" data-fin>${ICO.play}<span>${esc(boton)}</span></button>` : ''}</div>`,
    atras ? '<button type="button" class="secondary" data-atras>‹ Atrás</button>' : '<button type="button" class="secondary" data-cerrar>Cerrar</button>');
  $('fmHoja').onclick = e => {
    if (e.target.closest('[data-fin]')) { cierraHoja(); pinta(); accion(); return; }
    if (atras && e.target.closest('[data-atras]')) atras();
  };
}
function modoGuiado() {
  if (esDireccion && tab !== 'sesiones') { tab = 'semana'; modoMes = false; pinta(); guiaDireccion(); return; }
  if (tab !== 'sesiones') { tab = 'sesiones'; pinta(); }
  guiaFormador();
}
function guiaFormador() {
  const a = armadaActual();
  const ses = (dataMia?.sessions || []).filter(s => s.plan?.status !== 'ready' && a[s.sessionId]?.lista);
  if (!ses.length) {
    const todas = (dataMia?.sessions || []).length && (dataMia.sessions).every(s => s.plan?.status === 'ready');
    finGuia(todas ? { titulo: '¡Tu semana ya está lista!', sub: 'No tienes que hacer nada. Nos vemos en la cancha.' }
      : { titulo: 'Por ahora no hay nada que hacer', sub: 'Dirección aún no publica el Reto. Te avisamos con la campana.' });
    return;
  }
  const pasos = ses.flatMap(s => { const pr = a[s.sessionId].items.map((it, i) => [it, i]).filter(([it]) => it.principal); return pr.map(([, i], q) => () => {
    const { opciones } = opcionesJugada(s, i);
    const actual = armadaActual()[s.sessionId]?.items[i]?.taskId;
    const reto = s.week?.primary || s.plan?.challenge;
    return {
      eti: `${dia(s.startsAt)} · ${s.category} · ${hora(s.startsAt)}${reto ? ` · ${nombreReto(reto)}` : ''}`,
      pregunta: pr.length > 1 ? `¿Qué jugada ${q + 1} de ${pr.length} hacemos?` : '¿Qué jugada hacemos?',
      opciones: opciones.map(({ tarea: t }, j) => ({ nombre: t.name, sub: t.buscamos, estilo: estiloMundo(t.primary, t.bank), ico: iconoMundo(t.primary), actual: t.id === actual, reco: j === 0 ? 'Recomendada' : '',
        elige: () => { elecciones[s.sessionId] = { ...(elecciones[s.sessionId] || {}), [i]: t.id }; } }))
    };
  }); });
  asistente(pasos, atras => finGuia({ titulo: '¡Nivel completado!', sub: `Escogiste ${pasos.length} ${pasos.length === 1 ? 'jugada' : 'jugadas'}. Un toque más y tu semana queda lista.`, boton: 'Confirmar mi semana',
    accion: () => { const b = $('fmConfirmarTodo'); if (b) confirmarSemana(b); }, atras }));
}
const siglaCat = n => /baby/i.test(n) ? 'BT' : (String(n).match(/T\s*\d+/i)?.[0] || String(n).slice(0, 2)).replace(/\s/g, '').toUpperCase();
function guiaDireccion() {
  const cats = dataDir?.categories || [];
  if (!cats.length) { finGuia({ titulo: 'Sin categorías esa semana', sub: 'Ninguna categoría tiene horario esa semana.' }); return; }
  const pasos = cats.map(c => () => {
    const baby = !c.usesChallenges, kind = baby ? 'mundo_baby' : 'reto', actual = semanaDe(c)?.primary;
    const ops = catalogo.concepts.filter(x => x.kind === kind && (x.code === actual || !motivoReto(c, dataDir.weekStart, x.code))).sort((x, y) => (y.code === actual) - (x.code === actual));
    return {
      eti: `${c.category} · ${rangoSemana(dataDir.weekStart)}`,
      cat: c.category, sigla: siglaCat(c.category), sub: `Semana del ${rangoSemana(dataDir.weekStart)} · Categoría ${cats.indexOf(c) + 1} de ${cats.length}`,
      pregunta: `¿Qué ${baby ? 'mundo' : 'Reto'} entrenamos esta semana?`,
      opciones: ops.map(o => ({ nombre: o.name, sub: `Queremos ver: ${conductaDe(o)}`, estilo: estiloMundo(o.code, baby ? 'baby' : 'tanner'), ico: iconoMundo(o.code), actual: o.code === actual, reco: o.code === actual ? 'Sugerido' : '',
        elige: () => { if (o.code !== actual) borrador[c.categoryId] = { primary: o.code, secondary: '', behavior: conductaDe(o) }; } }))
    };
  });
  asistente(pasos, atras => {
    const st = pasosDeSemana(cats, borrador);
    finGuia(st.sinPublicar
      ? { titulo: '¡Nivel completado!', sub: `${cats.length} ${cats.length === 1 ? 'categoría revisada' : 'categorías revisadas'}. Publica y tus Formadores la ven.`, boton: `Publicar semana (${st.sinPublicar})`, accion: () => publica($('fmPublicarTodo')), atras }
      : { titulo: '¡Semana ya publicada!', sub: 'No hay cambios por publicar.', atras });
  });
}

/* ---------- Hoja inferior ---------- */
function abreHoja(titulo, cuerpo, pie) { $('fmHojaTitulo').textContent = titulo; $('fmHojaCuerpo').innerHTML = cuerpo; $('fmHojaPie').innerHTML = pie || ''; opcionesComoBotones($('fmHojaCuerpo')); $('fmHoja').classList.remove('hidden'); document.body.classList.add('fm-sin-scroll'); }
function cierraHoja() { $('fmHoja').onclick = null; $('fmHoja').classList.remove('fm-hoja-practica'); clearInterval(reloj); try { wakeLock?.release(); } catch {} wakeLock = null; $('fmHoja').classList.remove('fm-cancha'); $('fmHoja').classList.add('hidden'); $('fmHojaCuerpo').onclick = null; document.body.classList.remove('fm-sin-scroll'); }
$('fmHoja').addEventListener('click', e => { if (e.target.id === 'fmHoja' || e.target.closest('[data-cerrar]')) cierraHoja(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') cierraHoja(); });

/* ---------- Pintar y cargar ---------- */
/* El botón flotante en Formación (13/10/2026): primero lo de esta pantalla. */
function accionesDeFormacion() {
  const pend = (dataMia?.sessions || []).find(x => x.plan?.status !== 'ready');
  window.tosAccionesDePantalla = [
    pend ? { label: 'Planear mi sesión', sub: `${pend.category} · ${dia(pend.startsAt)}`, icon: 'check', run: () => hojaSesion(pend) } : null,
    esDireccion ? { label: 'Semana Tanner', sub: 'Elegir y publicar los Retos', icon: 'calendar', run: () => { tab = 'semana'; pinta(); } } : null,
    esDireccion ? { label: 'Registrar parches', sub: 'Campeón o Iniciación, por categoría', icon: 'spark', run: () => hojaParchesGrupo({ rpc, org }) } : null,
    { label: 'Reportar algo de convivencia', sub: 'Lo ven Dirección Deportiva y Presidencia', icon: 'shield', run: () => { tab = 'convivencia'; pinta({ reportar: true }); } },
    { label: 'Practicar cómo se planea', sub: '1 minuto, no se guarda nada', icon: 'spark', run: practica },
    { label: 'Álbum de jugadas', sub: 'Las 60 jugadas por mundo y nivel', icon: 'book', run: () => { tab = 'banco'; pinta(); } }
  ].filter(Boolean);
  window.dispatchEvent(new Event('tos:acciones'));
}
function pinta({ reportar = false } = {}) {
  accionesDeFormacion();
  pintaTabs();
  $('fmSemana').textContent = semana ? rangoSemana(semana) : 'Próxima semana';
  const v = $('fmVista');
  v.onclick = null;
  if (tab === 'convivencia') { montaConvivencia(v, { rpc, org, abrirReporte: reportar }); return; }
  if (tab === 'bono') { montaBono(v, { rpc, org }); return; }
  if (tab === 'jugadores') { montaJugadores(v, { rpc, org, esc, abreHoja, cierraHoja, aviso, errorDe, top: '' }); return; }
  if (tab === 'temporada') {
    montaTemporada(v, { rpc, org, esc, concepto, nombreDe, estiloMundo, iconoMundo, abreHoja, cierraHoja, aviso, errorDe, conductaDe,
      catalogo: () => catalogo, alCambiar: () => { ciclo = {}; borrador = {}; },
      top: `<div class="fm-game-top"><span>TEMPORADA</span>${esDireccion ? segPlan() : ''}</div>` });
    return;
  }
  v.innerHTML = tab === 'semana' ? pintaSemana() : tab === 'banco' ? pintaBanco() : tab === 'mas' ? pintaMas() : pintaSesiones();
}
$('fmVista').addEventListener('click', e => {
  const tb = e.target.closest('[data-tab]'); if (tb) { tab = tb.dataset.tab; pinta(); return; }
  const mp = e.target.closest('[data-modo-plan]'); if (mp) { const k = mp.dataset.modoPlan; if (k === 'temporada') tab = 'temporada'; else { tab = 'semana'; modoMes = k === 'mes'; } pinta(); return; }
  const pt = e.target.closest('#fmPublicarTodo'); if (pt) { publica(pt); return; }
  const pm = e.target.closest('#fmPublicarMes'); if (pm) { publicaMes(pm); return; }
  const ct = e.target.closest('#fmConfirmarTodo'); if (ct) { confirmarSemana(ct); return; }
  const jg = e.target.closest('[data-jugada]'); if (jg) { hojaJugada(dataMia.sessions.find(s => s.sessionId === jg.dataset.jugada), +jg.dataset.i); return; }
  const volver = e.target.closest('[data-volver]');
  if (volver) {
    const c = dataDir.categories.find(x => x.categoryId === volver.dataset.volver);
    if (c?.removed?.primary) { const kind = c.usesChallenges ? 'reto' : 'mundo_baby'; borrador[c.categoryId] = { primary: c.removed.primary, secondary: '', behavior: conductaDe(concepto(kind, c.removed.primary)), propuesta: true }; aviso(`${c.category} vuelve a la semana. Falta publicar.`); pinta(); }
    return;
  }
  const cat = e.target.closest('[data-cat]'); if (cat) { hojaReto(dataDir.categories.find(c => c.categoryId === cat.dataset.cat)); return; }
  if (e.target.closest('[data-parches]')) { hojaParchesGrupo({ rpc, org }); return; }
  const hoy = e.target.closest('[data-hoy]'); if (hoy) { modoCancha(dataHoy.sessions.find(s => s.sessionId === hoy.dataset.hoy)); return; }
  const ses = e.target.closest('[data-ses]'); if (ses) { hojaSesion(dataMia.sessions.find(s => s.sessionId === ses.dataset.ses)); return; }
  const vi = e.target.closest('[data-vista]'); if (vi) { vistaSemana = vi.dataset.vista; try { localStorage.setItem('tos:fm:vista', vistaSemana); } catch {} pinta(); return; }
  if (e.target.closest('[data-practica]')) { practica(); return; }
  if (e.target.closest('[data-guiado]')) { modoGuiado(); return; }
  const bn = e.target.closest('[data-banco]'); if (bn) { album.banco = bn.dataset.banco; album.mundo = ''; album.nivel = 0; pinta(); return; }
  const mu = e.target.closest('[data-mundo]'); if (mu) { album.mundo = mu.dataset.mundo; pinta(); return; }
  const ni = e.target.closest('[data-nivel]'); if (ni) { album.nivel = +ni.dataset.nivel; pinta(); return; }
  const ca = e.target.closest('[data-carta]'); if (ca) { hojaCarta(catalogo.tasks.find(t => t.id === ca.dataset.carta)); return; }
});
// Plan del mes: tocar una semana abre sus Retos.
$('fmVista').addEventListener('click', e => {
  const s = e.target.closest('[data-mes-cat]'); if (!s || !mes?.cats) return;
  const k = mes.cats.find(x => x.c.categoryId === s.dataset.mesCat); if (k) hojaMes(k, +s.dataset.mesI);
});
// Buscar sin perder el teclado: sólo se repinta la cuadrícula.
$('fmVista').addEventListener('input', e => { if (e.target.id !== 'fmBusca') return; album.busca = e.target.value; const g = $('fmAlbum'); if (g) g.innerHTML = gridAlbum(); });

/* La propuesta de Dirección: lo que no tiene Semana trae el Reto que sigue al
   de la semana pasada, con su conducta. Es un borrador: nada se publica sin
   el toque de Dirección (o sin el piloto automático del viernes). */
function proponeSemana(previa) {
  for (const c of dataDir?.categories || []) {
    if (c.week || borrador[c.categoryId] || c.removed) continue;
    const kind = c.usesChallenges ? 'reto' : 'mundo_baby';
    const codes = catalogo.concepts.filter(x => x.kind === kind).map(x => x.code);
    const antes = (previa?.categories || []).find(x => x.categoryId === c.categoryId)?.week?.primary || null;
    let p = propuestaDeCategoria({ codes, previo: antes, conducta: code => conductaDe(concepto(kind, code)) });
    const cy = ciclo[c.categoryId];
    const tb = temporadaCiclo?.base?.[kind];
    if (cy && tb) {
      // h145: dentro de la temporada, la sugerencia es la base (el lugar que le toca en el semestre).
      const pos = cicloDe(semanasCiclo(c), dataDir.weekStart).pos, b = tb[pos];
      if (b && codes.includes(b) && !revisaReto(codes, semanasCiclo(c), dataDir.weekStart, b)) {
        borrador[c.categoryId] = { primary: b, secondary: '', behavior: conductaDe(concepto(kind, b)), propuesta: true, base: true };
        continue;
      }
    }
    if (cy) {
      const prim = sugiereReto(codes, semanasCiclo(c), dataDir.weekStart, { repetir: cy.repetir });
      const ult = cicloDe(semanasCiclo(c), dataDir.weekStart);
      const previo = ult.pos > 0 ? ult.lista[ult.pos - 1].primary : null;
      p = prim ? { primary: prim, secondary: '', behavior: conductaDe(concepto(kind, prim)), propuesta: true, repite: cy.repetir && prim === previo } : null;
    }
    if (p) borrador[c.categoryId] = p;
  }
}

async function carga() {
  try {
    const [mia, dir, hoy] = await Promise.all([
      rpc('v2_my_planning', { organization_id: org, week_start: semana }),
      esDireccion ? rpc('v2_direction_week', { organization_id: org, week_start: semana }) : Promise.resolve(null),
      rpc('v2_my_today', { organization_id: org }).catch(() => null)
    ]);
    // El ciclo de 12 semanas, para la semana que Dirección está viendo.
    const cy = dir ? await rpc('v2_reto_cycle', { organization_id: org, week_start: dir.weekStart }).catch(() => null) : null;
    ciclo = Object.fromEntries((cy?.categories || []).map(x => [x.categoryId, x]));
    temporadaCiclo = cy?.season || null;
    dataMia = mia; dataDir = dir; dataHoy = hoy; tz = mia?.settings?.tz || tz; semana = mia?.weekStart || semana;
    // 4 semanas: la semana del Formador, la de Dirección y su Plan del mes.
    const ini = dir?.weekStart || mia?.weekStart || semana;
    impactos = ini ? await rpc('v2_training_impacts', { organization_id: org, from_date: ini, to_date: masDias(ini, 27) }).catch(() => []) || [] : [];
    if (dir && (dir.categories || []).some(c => !c.week)) {
      const previa = await rpc('v2_direction_week', { organization_id: org, week_start: masDias(dir.weekStart, -7) }).catch(() => null);
      proponeSemana(previa);
    }
    const r = resumenSemana(mia?.sessions || []);
    setShellHealth(esDireccion
      ? { state: (dir?.categories || []).every(c => c.week?.status === 'published') ? 'ok' : 'attention', label: 'Semana Tanner' }
      : { state: r.completa || !r.total ? 'ok' : 'attention', label: r.total ? `${r.listas}/${r.total} listas` : 'Sin sesiones' });
    pinta();
  } catch (e) { $('fmVista').innerHTML = `<p class="fm-vacio">No se pudo cargar: ${esc(errorDe(e))}</p>`; setShellHealth({ state: 'attention', label: 'Sin conexión' }); }
}

catalogo = await rpc('v2_formation_catalog', { organization_id: org }).catch(() => ({ concepts: [], tasks: [] }));
botonAyuda();
await carga();
// Si todas sus sesiones son de Baby, el Álbum abre en Baby.
if ((dataMia?.sessions || []).length && dataMia.sessions.every(x => esBabyEtapa(x.stage))) album.banco = 'baby';
