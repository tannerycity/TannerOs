/* TANNER CALENDAR · un solo calendario (28/12/2026).
 *
 * Presidencia: "que el calendario sea el mismo, el público y el interno, en el
 * diseño y todo; con sus filtros chidos, estilo Apple. Es nuestra vista
 * general". Oscuro para los dos. Este módulo es lo que comparten la agenda
 * pública (/agenda/) y el calendario del staff (/calendario/): el modelo del
 * mes, los filtros y el HTML de cada vista. Cada página solo pone lo suyo:
 * de dónde salen los datos y, en el staff, el +, editar el día y los Retos.
 *
 * Nada aquí toca la pantalla: se prueba en node (scripts/qa-tanner-cal.mjs).
 */
import { festivosMX } from './plan-logica.js';

const pad = (n) => String(n).padStart(2, '0');
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const claveDia = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hhmm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const WD_LUN = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const KIND = { tournament: 'Torneo', preseason: 'Pretemporada', event: 'Evento', anniversary: 'Aniversario', summer_camp: 'Curso de verano', activation: 'Activación', launch: 'Lanzamiento', jersey_sale: 'Venta de jerseys', uniform_sale: 'Uniformes', registration: 'Inscripciones', reenrollment: 'Reinscripción', payment_deadline: 'Fecha de pago', administrative: 'Aviso', meeting: 'Reunión', other: 'Otro' };

/* Los tipos que se prenden y apagan, en el orden de los chips. `staff`: solo
   en el calendario interno (los cumpleaños nunca salen en el público). */
export const TIPOS = [
  { key: 'entreno', label: 'Entrenos' },
  { key: 'partido', label: 'Partidos' },
  { key: 'evento', label: 'Eventos' },
  { key: 'fecha', label: 'Pagos' },
  { key: 'cumple', label: 'Cumpleaños', staff: true },
];

export function familiaDe(x) {
  if (x.family) return x.family;
  return ({ session: 'sport', match: 'sport', program: 'community', rule: 'admin', birthday: 'birthday', sin_entreno: 'closed' })[x.source] || 'community';
}
export function tipoDe(x) {
  if (x.source === 'session') return 'entreno';
  if (x.source === 'sin_entreno') return 'sin';
  if (x.source === 'match') return 'partido';
  if (x.source === 'birthday') return 'cumple';
  return familiaDe(x) === 'admin' ? 'fecha' : 'evento';
}
export function etiqueta(x) {
  if (x.source === 'session') return 'Entrenamiento';
  if (x.source === 'match') {
    const t = `${x.title || ''} ${x.detail || ''}`.toLowerCase();
    if (/semi/.test(t)) return 'Semifinal';
    if (/\bfinal\b/.test(t)) return 'Final';
    if (/amistos/.test(t)) return 'Amistoso';
    return 'Partido';
  }
  if (x.source === 'program') return 'Programa';
  if (x.source === 'sin_entreno') return 'Sin entrenamiento';
  if (x.source === 'birthday') return 'Cumpleaños';
  return KIND[x.kind] || 'Evento';
}
const esFinal = (x) => x.source === 'match' && etiqueta(x) === 'Final';

/* Categorías: las de los entrenamientos, en orden de edad (Baby, Mini,
   luego T6, T8, T10…). Un partido es de una categoría si su título empieza
   con ella ("T10 · vs Leones"). */
const ordenCat = (c) => { const s = String(c); if (/baby/i.test(s)) return [0, 0]; if (/mini/i.test(s)) return [1, 0]; const m = /(\d+)/.exec(s); return [2, m ? +m[1] : 99]; };
export function categorias(items) {
  const set = new Set();
  (items || []).forEach((x) => { if (x && x.source === 'session' && String(x.detail || '').trim()) set.add(String(x.detail).trim()); });
  return [...set].sort((a, b) => { const A = ordenCat(a), B = ordenCat(b); return A[0] - B[0] || A[1] - B[1] || a.localeCompare(b); });
}
function catsDe(x, conocidas) {
  if (x.source === 'session') return x.detail ? [String(x.detail).trim()] : [];
  if (x.source === 'sin_entreno') return String(x.detail || '').split('·').map((s) => s.trim()).filter(Boolean);
  if (x.source === 'match') {
    const pre = String(x.title || '').split('·')[0].trim();
    return conocidas.includes(pre) ? [pre] : conocidas.filter((c) => new RegExp(`(^|\\s)${c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\s|$)`, 'i').test(String(x.title || ''))).slice(0, 1);
  }
  if (x.source === 'birthday') { const pre = String(x.detail || '').split('·')[0].trim(); return conocidas.includes(pre) ? [pre] : []; }
  return [];
}

/* Deja listos los items: sin cumpleaños en el público, sin lo interno y sin
   lo cancelado. Un entrenamiento cancelado (staff) se vuelve "Sin
   entrenamiento" del día si su categoría no tiene otro a esa hora. */
export function preparar(items, { publico = false } = {}) {
  const lista = (Array.isArray(items) ? items : []).filter((x) => x && x.startsAt && !Number.isNaN(new Date(x.startsAt).getTime()));
  const conocidas = categorias(lista.filter((x) => x.status !== 'cancelled' || x.source === 'session'));
  const visibles = lista.filter((x) => {
    if (publico && (x.source === 'birthday' || ['birthday', 'internal'].includes(familiaDe(x)))) return false;
    if (x.status === 'cancelled' && x.source !== 'session') return false;
    // Cancelada sin cancelación detrás = copia vieja de un horario que cambió
    // (el servidor manda exceptionId desde el 28/12/2026): no es "sin entreno".
    if (x.source === 'session' && x.status === 'cancelled' && 'exceptionId' in x && !x.exceptionId) return false;
    return true;
  });
  const vivos = visibles.filter((x) => !(x.source === 'session' && x.status === 'cancelled'));
  const sinPorDia = new Map();
  visibles.filter((x) => x.source === 'session' && x.status === 'cancelled').forEach((x) => {
    const gemelo = vivos.some((v) => v.source === 'session' && v.detail === x.detail && v.startsAt === x.startsAt);
    if (gemelo) return;
    const k = claveDia(new Date(x.startsAt));
    if (!sinPorDia.has(k)) sinPorDia.set(k, { cats: new Set(), motivos: new Set(), cancelados: [] });
    const g = sinPorDia.get(k), cat = String(x.detail || 'Entrenamiento').trim();
    g.cats.add(cat);
    if (x.reason) g.motivos.add(String(x.reason).trim());
    g.cancelados.push({ cat, exceptionId: x.exceptionId || '', reason: x.reason || '', todoElClub: !!x.exceptionAll });
  });
  const sinteticos = [...sinPorDia.entries()].map(([k, g]) => ({ source: 'sin_entreno', title: [...g.motivos].join(' · ') || 'Entrenamiento cancelado', detail: [...g.cats].join(' · '), allDay: true, startsAt: new Date(`${k}T12:00:00`).toISOString(), family: 'closed', cancelados: g.cancelados }));
  return [...vivos, ...sinteticos]
    .map((x) => ({ ...x, _d: new Date(x.startsAt), _tipo: tipoDe(x), _cats: catsDe(x, conocidas) }))
    .sort((a, b) => a._d - b._d);
}

/* Filtros: `cat` (una categoría o '' = todas) y `apagados` (tipos que no se
   ven). Lo que no es de ninguna categoría (eventos del club, pagos) se ve
   siempre con cualquier categoría. "Sin entrenamiento" va con Entrenos. */
export function filtrar(prep, { cat = '', apagados = [] } = {}) {
  const off = new Set(apagados);
  return (prep || []).filter((x) => {
    const tipo = x._tipo === 'sin' ? 'entreno' : x._tipo;
    if (off.has(tipo)) return false;
    if (cat && x._cats.length && !x._cats.includes(cat)) return false;
    return true;
  });
}

/* El mes: una entrada por día con todo lo de ese día ya acomodado. */
export function diasDelMes(prep, { year, month }) {
  const lista = (prep || []).filter((x) => x._d.getFullYear() === year && x._d.getMonth() === month - 1);
  const fest = Object.fromEntries(festivosMX(year).map((f) => [f.date, f.name]));
  const offset = (new Date(year, month - 1, 1).getDay() + 6) % 7;
  const n = new Date(year, month, 0).getDate();
  const dias = [];
  for (let d = 1; d <= n; d++) {
    const del = lista.filter((x) => x._d.getDate() === d);
    const porHora = new Map();
    del.filter((x) => x._tipo === 'entreno').forEach((x) => {
      const h = hhmm(x._d), c = String(x.detail || x.title || 'Entrenamiento').trim();
      if (!porHora.has(h)) porHora.set(h, []);
      if (!porHora.get(h).includes(c)) porHora.get(h).push(c);
    });
    const clave = `${year}-${pad(month)}-${pad(d)}`, dow = (offset + d - 1) % 7;
    const orden = { sin: 0, partido: 1, evento: 2, entreno: 3, fecha: 4, cumple: 5 };
    dias.push({
      dia: d, clave, dow, wd: WD_LUN[dow], festivo: fest[clave] || null,
      items: [...del].sort((a, b) => (orden[a._tipo] - orden[b._tipo]) || (a._d - b._d)),
      entrenos: [...porHora.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([hora, cats]) => ({ hora, cats })),
      partidos: del.filter((x) => x._tipo === 'partido').map((x) => ({ etiqueta: etiqueta(x), final: esFinal(x), titulo: x.title || 'Partido', lugar: x.location || '', detalle: x.detail || '' })),
      sin: del.filter((x) => x._tipo === 'sin').map((x) => ({ motivo: String(x.title || 'Sin entrenamiento'), cats: String(x.detail || '').trim() })),
      eventos: del.filter((x) => x._tipo === 'evento').map((x) => ({ etiqueta: etiqueta(x), titulo: x.title || 'Evento', familia: familiaDe(x), hora: x.timeTbd ? 'Horario por confirmar' : x.allDay ? '' : hhmm(x._d), lugar: x.location || '', oculto: x.visibility === 'staff' })),
      fechas: del.filter((x) => x._tipo === 'fecha').map((x) => ({ titulo: x.title || etiqueta(x) })),
      cumples: del.filter((x) => x._tipo === 'cumple').length,
      vacio: !del.length,
    });
  }
  return { offset, dias };
}

/* La semana (lunes a domingo) que contiene `clave`, recortada al mes. */
export function semanaDe(dias, clave) {
  const i = Math.max(0, dias.findIndex((d) => d.clave === clave));
  const ini = i - dias[i].dow;
  return Array.from({ length: 7 }, (_, k) => dias[ini + k] || null);
}

// ===== HTML =====

/* Vistas, como el segmentado de Apple Calendar. */
export function htmlVistas(vistas, actual) {
  return vistas.map(([k, label]) => `<button type="button" data-vista="${k}" aria-pressed="${k === actual}">${esc(label)}</button>`).join('');
}

/* Filtros: categorías (una a la vez, como un segmentado que se desliza) y
   tipos (se prenden y apagan, con su color). */
export function htmlFiltros({ cats = [], cat = '', apagados = [], staff = false } = {}) {
  const c = cats.length > 1 ? `<div class="tcal-cats" role="group" aria-label="Categoría"><button type="button" data-cat="" aria-pressed="${!cat}">Todas</button>${cats.map((x) => `<button type="button" data-cat="${esc(x)}" aria-pressed="${cat === x}">${esc(x)}</button>`).join('')}</div>` : '';
  const t = TIPOS.filter((x) => staff || !x.staff).map((x) => `<button type="button" class="tcal-tipo" data-tipo="${x.key}" aria-pressed="${!apagados.includes(x.key)}"><i aria-hidden="true"></i>${esc(x.label)}</button>`).join('');
  return `${c}<div class="tcal-tipos" role="group" aria-label="Qué ver">${t}</div>`;
}

/* Las marcas de un día en el mes: aviso rojo, partido, hasta 2 horas, +N y
   puntos de evento, pago y cumpleaños. */
function marcas(d) {
  const out = [];
  if (d.sin.length) out.push('<i class="tcal-mk sin" title="Sin entrenamiento">Sin ent.</i>');
  d.partidos.forEach((m) => out.push(`<i class="tcal-mk par${m.final ? ' final' : ''}">${m.final ? 'Final' : 'Partido'}</i>`));
  d.entrenos.slice(0, 2).forEach((t) => out.push(`<i class="tcal-mk ent">${esc(t.hora)}</i>`));
  if (d.entrenos.length > 2) out.push(`<i class="tcal-mk mas">+${d.entrenos.length - 2}</i>`);
  const puntos = [d.eventos.length && 'evento', d.fechas.length && 'fecha', d.cumples && 'cumple'].filter(Boolean);
  if (puntos.length) out.push(`<span class="tcal-puntos">${puntos.map((p) => `<i class="tcal-pt ${p}"></i>`).join('')}</span>`);
  return out.join('');
}
function resumenAria(d) {
  return [d.sin.length && 'sin entrenamiento', d.partidos.length && `${d.partidos.length} partido${d.partidos.length === 1 ? '' : 's'}`, d.entrenos.length && `${d.entrenos.length} horario${d.entrenos.length === 1 ? '' : 's'} de entrenamiento`, d.eventos.length && 'evento', d.fechas.length && 'fecha de pago', d.cumples && 'cumpleaños'].filter(Boolean).join(', ') || d.festivo || 'sin actividad';
}

/* El mes: 7 columnas, una celda por día (también sirve `.day[data-day]`). */
export function htmlMes({ offset, dias }, { sel = '', hoy = '' } = {}) {
  let h = ['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((x) => `<span class="tcal-wd" aria-hidden="true">${x}</span>`).join('');
  for (let i = 0; i < offset; i++) h += '<span class="tcal-blank day blank" aria-hidden="true"></span>';
  h += dias.map((d) => {
    const cls = ['tcal-dia', 'day', d.vacio ? 'vacio' : '', d.dow >= 5 ? 'finde' : '', d.clave === hoy ? 'hoy today' : '', d.clave === sel ? 'sel selected' : '', d.sin.length ? 'cerrado' : '', d.partidos.some((m) => m.final) ? 'con-final' : ''].filter(Boolean).join(' ');
    return `<button type="button" class="${cls}" data-day="${d.clave}" aria-pressed="${d.clave === sel}"${d.clave === hoy ? ' aria-current="date"' : ''} aria-label="${esc(d.wd)} ${d.dia}: ${esc(resumenAria(d))}"><b>${d.dia}</b><span class="tcal-mks">${marcas(d)}</span></button>`;
  }).join('');
  return h;
}

/* La semana: la tira de 7 días arriba (tocar cambia de día) y cada día con
   lo suyo abajo, como la vista de semana de la app de Apple en el celular. */
export function htmlSemana(semana, { sel = '', hoy = '', cosas } = {}) {
  const tira = semana.map((d, i) => d
    ? `<button type="button" class="tcal-sd day${d.clave === sel ? ' sel selected' : ''}${d.clave === hoy ? ' hoy today' : ''}${d.vacio ? ' vacio' : ''}${d.sin.length ? ' cerrado' : ''}" data-day="${d.clave}" aria-pressed="${d.clave === sel}"><span>${WD_LUN[i].charAt(0)}</span><b>${d.dia}</b><i class="tcal-sd-pt${d.vacio ? '' : ' si'}" aria-hidden="true"></i></button>`
    : `<span class="tcal-sd fuera" aria-hidden="true"><span>${WD_LUN[i].charAt(0)}</span><b>·</b></span>`).join('');
  const lista = semana.filter(Boolean).map((d) => htmlTarjetaDia(d, { hoy, cosas, id: `sem-${d.clave}` })).join('');
  return `<div class="tcal-semtira">${tira}</div><div class="tcal-semlista">${lista}</div>`;
}

/* Lo de un día, como renglones (público). `cosas(d)` lo reemplaza (staff). */
export function htmlCosas(d) {
  const p = (cls, html) => `<p class="${cls}">${html}</p>`;
  const out = [
    ...d.sin.map((c) => p('tcal-c tcal-c-sin', `<em>Sin entrenamiento</em><b>${esc(c.motivo)}</b><small>${esc(c.cats || 'Todo el club')}</small>`)),
    ...d.partidos.map((m) => p(`tcal-c tcal-c-par${m.final ? ' final' : ''}`, `<em>${esc(m.etiqueta)}</em><b>${esc(m.titulo)}</b>${m.lugar ? `<small>${esc(m.lugar)}</small>` : ''}`)),
    ...d.eventos.map((e) => p(`tcal-c tcal-c-ev fam-${esc(e.familia)}${e.oculto ? ' oculto' : ''}`, `<em>${esc(e.etiqueta)}${e.oculto ? ' · Oculto para familias' : ''}</em><b>${esc(e.titulo)}</b>${e.hora || e.lugar ? `<small>${esc([e.hora, e.lugar].filter(Boolean).join(' · '))}</small>` : ''}`)),
    ...d.entrenos.map((t) => p('tcal-c tcal-c-ent', `<span class="tcal-hora">${esc(t.hora)}</span><span>${esc(t.cats.join(' · '))}</span>`)),
    ...d.fechas.map((f) => p('tcal-c tcal-c-fecha', esc(f.titulo))),
  ];
  if (!out.length) out.push(p('tcal-c tcal-c-nada', esc(d.festivo || 'Sin actividad')));
  return out.join('');
}

/* Una tarjeta de día (Lista, Semana y el detalle bajo el mes). */
export function htmlTarjetaDia(d, { hoy = '', cosas, id = '', extra = '' } = {}) {
  const cls = ['tcal-tdia', d.vacio ? 'vacio' : '', d.dow >= 5 ? 'finde' : '', d.clave === hoy ? 'hoy' : '', d.sin.length ? 'cerrado' : '', d.partidos.some((m) => m.final) ? 'con-final' : ''].filter(Boolean).join(' ');
  return `<article class="${cls}"${id ? ` id="${esc(id)}"` : ''} aria-label="${esc(d.wd)} ${d.dia}"><div class="tcal-num"><b>${d.dia}</b><span>${esc(d.wd)}</span>${d.clave === hoy ? '<i>Hoy</i>' : ''}</div><div class="tcal-cosas">${(cosas || htmlCosas)(d)}${d.festivo && !d.vacio ? `<p class="tcal-c tcal-c-fest">${esc(d.festivo)}</p>` : ''}</div>${extra}</article>`;
}

/* Filtros que se recuerdan por persona (no es dato del club: si el
   navegador no deja guardar, simplemente no se recuerda). */
export function leeFiltros(llave) {
  try { const v = JSON.parse(localStorage.getItem(llave) || '{}'); return { cat: typeof v.cat === 'string' ? v.cat : '', apagados: Array.isArray(v.apagados) ? v.apagados.filter((x) => typeof x === 'string') : [], vista: typeof v.vista === 'string' ? v.vista : '' }; }
  catch { return { cat: '', apagados: [], vista: '' }; }
}
export function guardaFiltros(llave, f) {
  try { localStorage.setItem(llave, JSON.stringify({ cat: f.cat || '', apagados: f.apagados || [], vista: f.vista || '' })); } catch { /* sin almacenamiento */ }
}
