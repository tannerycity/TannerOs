/* PLANIFICACIÓN ANUAL (29/12/2026) — la lógica, sin pantalla.
 *
 * Presidencia: "Una sola fuente de información, múltiples vistas y cero
 * duplicidad". Todo sale de v2_annual_plan, que lee el mismo calendario del
 * club (app.club_events), las suspensiones (schedule_exceptions) y los
 * Pendientes de Marketing (app.ideas). Aquí sólo se acomoda para verlo.
 *
 * Las fechas son de calendario (YYYY-MM-DD, hora de México ya resuelta en la
 * base): nunca pasan por new Date() local, así no se corren un día por UTC. */

export const TIPOS = [
  ['institutional', 'Evento institucional'], ['anniversary', 'Aniversario'], ['launch', 'Lanzamiento'],
  ['evaluation', 'Evaluación deportiva'], ['tournament', 'Actividad deportiva'], ['campaign', 'Campaña comercial'],
  ['registration', 'Inscripciones'], ['summer_camp', 'Curso de verano'], ['meeting', 'Actividad interna']
];
const NOMBRE_TIPO = Object.fromEntries(TIPOS);
const GRUPO = { institutional: 'evento', anniversary: 'evento', launch: 'evento', event: 'evento', activation: 'evento',
  evaluation: 'evaluacion', tournament: 'deportiva', preseason: 'deportiva',
  campaign: 'campana', registration: 'campana', summer_camp: 'campana', jersey_sale: 'campana', uniform_sale: 'campana' };
export const grupoDe = (tipo) => GRUPO[tipo] || 'interna';
export const nombreTipo = (tipo) => NOMBRE_TIPO[tipo] || ({ event: 'Evento', activation: 'Activación', preseason: 'Pretemporada',
  administrative: 'Administrativo', payment_deadline: 'Fecha de pago', reenrollment: 'Reinscripción', jersey_sale: 'Venta',
  uniform_sale: 'Venta', other: 'Actividad interna' }[tipo] || 'Actividad');

export const PREP = [['sin_iniciar', 'Sin iniciar'], ['en_preparacion', 'En preparación'], ['aprobado', 'Aprobado'], ['listo', 'Listo'], ['ejecutado', 'Ejecutado']];
export const nombrePrep = (p) => Object.fromEntries(PREP)[p] || '';
export const IMPACTOS = [['none', 'Sin afectación'], ['modified', 'Modifica el entrenamiento'], ['suspended', 'Suspende el entrenamiento']];
export const nombreImpacto = (i) => Object.fromEntries(IMPACTOS)[i] || '';

export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MES_CORTO = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const DIAS_LARGOS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

const partes = (iso) => String(iso || '').slice(0, 10).split('-').map(Number);
export const esFecha = (iso) => /^\d{4}-\d{2}-\d{2}$/.test(String(iso || '')) && (() => {
  const [y, m, d] = partes(iso); const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
})();
/** Día de la semana (0 = domingo) de una fecha de calendario, sin zona horaria. */
export const diaSemana = (iso) => { const [y, m, d] = partes(iso); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); };
export const sumaDias = (iso, n) => { const [y, m, d] = partes(iso); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
export const mesDe = (iso) => partes(iso)[1] - 1;
export function textoFecha(iso, { dia = true } = {}) {
  if (!esFecha(iso)) return '';
  const [, m, d] = partes(iso);
  return `${dia ? DIAS[diaSemana(iso)] + ' ' : ''}${d} ${MES_CORTO[m - 1]}`;
}
export function textoRango(desde, hasta) {
  if (!hasta || hasta === desde) return textoFecha(desde);
  return mesDe(desde) === mesDe(hasta) ? `${partes(desde)[2]}–${partes(hasta)[2]} ${MES_CORTO[mesDe(desde)]}` : `${textoFecha(desde, { dia: false })} – ${textoFecha(hasta, { dia: false })}`;
}

/* Regla del club: los eventos de todas las categorías van de preferencia en
 * miércoles (lunes y martes también). Jueves, viernes y fin de semana chocan con
 * Baby Tanners y con partidos: se avisa, no se prohíbe. */
const TIPOS_GENERALES = new Set(['institutional', 'event', 'anniversary', 'launch', 'activation']);
export function avisoDelDia(ev) {
  if (!ev || !esFecha(ev.date) || !TIPOS_GENERALES.has(ev.type) || (ev.categoryIds || []).length) return '';
  const d = diaSemana(ev.date);
  if (d >= 1 && d <= 3) return '';
  return `Cae en ${DIAS_LARGOS[d]}. Los eventos de todo el club van de preferencia en miércoles (lunes y martes también sirven): `
    + (d === 4 ? 'el jueves no entrenan Baby Tanners.' : 'viernes y fin de semana chocan con partidos y competencias.');
}

const vivo = (e) => e.status !== 'cancelled';
const fin = (e) => e.endDate || e.date;

/** El año en 12 meses: eventos (por el mes en que empiezan) y suspensiones. */
export function porMes(datos) {
  const meses = MESES.map((nombre, i) => ({ i, nombre, items: [] }));
  for (const e of datos?.events || []) if (esFecha(e.date) && Number(e.date.slice(0, 4)) === datos.year) meses[mesDe(e.date)].items.push({ k: 'evento', fecha: e.date, e });
  // Un evento que empezó el año pasado y sigue en éste, en enero.
  for (const e of datos?.events || []) if (esFecha(e.date) && Number(e.date.slice(0, 4)) < datos.year) meses[0].items.push({ k: 'evento', fecha: `${datos.year}-01-01`, e });
  const susp = new Map();
  for (const s of datos?.suspensions || []) {
    const k = `${s.date}|${s.reason || ''}`;
    if (!susp.has(k)) susp.set(k, { k: 'suspension', fecha: s.date, s: { ...s, categorias: [] } });
    if (!s.allClub && s.category) susp.get(k).s.categorias.push(s.category);
  }
  for (const x of susp.values()) meses[mesDe(x.fecha)].items.push(x);
  for (const m of meses) m.items.sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.k === 'suspension' ? -1 : 1));
  return meses;
}

const listo = (e) => ['aprobado', 'listo', 'ejecutado'].includes(e.prepStatus);
/** Qué ejecutar este mes, qué preparar en 60 días y qué va atrasado. */
export function proximos(datos, hoy) {
  const ev = (datos?.events || []).filter(vivo);
  const mes = hoy.slice(0, 7), en60 = sumaDias(hoy, 60);
  const esteMes = ev.filter((e) => e.date.slice(0, 7) <= mes && fin(e).slice(0, 7) >= mes);
  const preparar = ev.filter((e) => !listo(e) && fin(e) >= hoy && (
    (e.planDeadline && e.planDeadline >= hoy && e.planDeadline <= en60) || (e.date >= hoy && e.date <= en60)))
    .sort((a, b) => (a.planDeadline || a.date).localeCompare(b.planDeadline || b.date));
  const atrasados = ev.filter((e) => !listo(e) && e.planDeadline && e.planDeadline < hoy && fin(e) >= hoy);
  const tareasAtrasadas = (datos?.tasks || []).filter((t) => t.status !== 'done' && t.dueDate && t.dueDate < hoy);
  return { esteMes, preparar, atrasados, tareasAtrasadas };
}

/** Avance de un checklist: { hechos, total }. */
export const avance = (lista) => ({ hechos: (lista || []).filter((x) => x.done).length, total: (lista || []).length });

/** Pendientes del roadmap agrupados: atrasados, este mes y después. */
export function pendientes(datos, hoy) {
  const abiertas = (datos?.tasks || []).filter((t) => t.status !== 'done');
  const mes = hoy.slice(0, 7);
  return {
    atrasados: abiertas.filter((t) => t.dueDate && t.dueDate < hoy),
    esteMes: abiertas.filter((t) => (!t.dueDate || t.dueDate >= hoy) && (t.dueDate || '').slice(0, 7) === mes),
    despues: abiertas.filter((t) => !t.dueDate || (t.dueDate >= hoy && t.dueDate.slice(0, 7) !== mes)),
    hechas: (datos?.tasks || []).filter((t) => t.status === 'done')
  };
}

/* Carga múltiple: una actividad por renglón.
 *   2027-04-28 Día del Niño
 *   28/04/2027 Día del Niño
 *   28/04 Día del Niño            (usa el año que se está viendo)
 *   2027-07-12 a 2027-08-06 Curso de verano | campaña
 * Al final, opcional: "| evento", "| evaluación", "| deportiva", "| campaña" o "| interna". */
const PALABRA_TIPO = [[/evaluaci/i, 'evaluation'], [/deport|torneo|partido/i, 'tournament'], [/campa|comercial|venta/i, 'campaign'],
  [/intern|junta|reuni/i, 'meeting'], [/inscrip/i, 'registration'], [/verano/i, 'summer_camp'], [/aniversario/i, 'anniversary'],
  [/lanzamiento/i, 'launch'], [/evento|institucional/i, 'institutional']];
const FECHA = String.raw`(\d{4}-\d{1,2}-\d{1,2}|\d{1,2}\/\d{1,2}(?:\/\d{4})?)`;
const RENGLON = new RegExp(String.raw`^\s*${FECHA}(?:\s*(?:a|al|-|–)\s*${FECHA})?\s+(.+?)\s*$`, 'i');
function aIso(txt, ano) {
  if (txt.includes('-')) { const [y, m, d] = txt.split('-').map(Number); return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`; }
  const [d, m, y] = txt.split('/').map(Number);
  return `${y || ano}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
export function leeCarga(texto, ano, existentes = []) {
  const ya = new Set(existentes.map((e) => `${e.date}|${String(e.title || '').trim().toLowerCase()}`));
  const vistos = new Set();
  return String(texto || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((linea) => {
    const m = linea.match(RENGLON);
    if (!m) return { linea, ok: false, error: 'No entiendo la fecha. Empieza el renglón con 2027-04-28 o 28/04/2027.' };
    let [, f1, f2, resto] = m; let tipo = 'institutional';
    const barra = resto.lastIndexOf('|');
    if (barra >= 0) {
      const t = resto.slice(barra + 1).trim(); resto = resto.slice(0, barra).trim();
      const hall = PALABRA_TIPO.find(([re]) => re.test(t)); if (hall) tipo = hall[1];
    }
    const date = aIso(f1, ano), endDate = f2 ? aIso(f2, ano) : null, title = resto.replace(/\s+/g, ' ');
    if (!esFecha(date) || (endDate && !esFecha(endDate))) return { linea, ok: false, error: 'Esa fecha no existe.' };
    if (endDate && endDate < date) return { linea, ok: false, error: 'La fecha final va antes del inicio.' };
    if (title.length < 2 || title.length > 160) return { linea, ok: false, error: 'Falta el nombre de la actividad.' };
    const k = `${date}|${title.toLowerCase()}`;
    const dup = ya.has(k) || vistos.has(k); vistos.add(k);
    const fila = { linea, ok: !dup, dup, date, endDate, title, type: tipo };
    fila.aviso = avisoDelDia({ ...fila, categoryIds: [] });
    if (dup) fila.error = 'Ya existe: no se vuelve a cargar.';
    return fila;
  });
}

/** Lo que se manda a guardar desde el editor (sin inventar hora). */
export function aGuardar(f) {
  return {
    id: f.id || '', title: String(f.title || '').trim(), description: String(f.description || '').trim(), type: f.type || 'institutional',
    date: f.date, endDate: f.endDate && f.endDate !== f.date ? f.endDate : '', time: f.time || '', allDay: Boolean(f.allDay) && !f.time,
    location: String(f.location || '').trim(), categoryIds: f.categoryIds || [], area: String(f.area || '').trim(), ownerId: f.ownerId || '',
    prepStatus: f.prepStatus || '', planDeadline: f.planDeadline || '', impact: f.impact || 'none',
    impactNote: String(f.impactNote || '').trim(), recurring: Boolean(f.recurring), year: f.year || ''
  };
}

/** El año que se abre por defecto: en diciembre ya se planea el que viene. */
export const anoInicial = (hoy) => Number(hoy.slice(0, 4)) + (hoy.slice(5, 7) === '12' ? 1 : 0);
