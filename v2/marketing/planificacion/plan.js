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

/* Prepárate (30/12/2026): Presidencia quiere que cada evento "te mande 60 o
   30 días antes para planearlo y terminarlo", no una lista. Cada evento vivo
   tiene su etapa según los días que faltan. */
const entreFechas = (a, b) => { const [y1, m1, d1] = partes(a), [y2, m2, d2] = partes(b); return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 864e5); };
export const ETAPAS = {
  lejos: 'Todavía no toca',
  preparar: 'Toca prepararlo',
  cerrar: 'Ciérralo: proveedores, diseño y staff',
  semana: 'Última semana: confirma la logística',
  hoy: '¡Es hoy!',
  curso: 'En curso'
};
/** Etapa de un evento: días que faltan, desde cuándo prepararlo y cerrarlo, y
    qué tanto de los 60 días ya pasó (0 a 1) para la línea de tiempo. */
export function etapa(e, hoy) {
  const dias = entreFechas(hoy, e.date), prepara = sumaDias(e.date, -60), cierra = sumaDias(e.date, -30);
  const k = dias > 60 ? 'lejos' : dias > 30 ? 'preparar' : dias > 7 ? 'cerrar' : dias > 0 ? 'semana' : dias === 0 ? 'hoy' : 'curso';
  const avanzado = Math.min(1, Math.max(0, (60 - dias) / 60));
  const atrasada = Boolean(e.planDeadline && e.planDeadline < hoy && !listo(e) && dias >= 0);
  return { k, texto: ETAPAS[k], dias, prepara, cierra, avanzado, atrasada };
}
/** Lo que toca ahora (60 días o menos, o en curso), lo que viene después y la
    tarea del mes del roadmap. Lo ya pasado o cancelado no aparece. */
export function preparate(datos, hoy) {
  const ev = (datos?.events || []).filter((e) => vivo(e) && fin(e) >= hoy && e.prepStatus !== 'ejecutado')
    .sort((a, b) => a.date.localeCompare(b.date)).map((e) => ({ e, et: etapa(e, hoy) }));
  // Las tareas sueltas (las del roadmap de cada mes) que tocan este mes o ya se pasaron.
  const ligadas = new Set((datos?.events || []).flatMap((e) => (e.tasks || []).map((t) => t.id)));
  const finMes = sumaDias(`${hoy.slice(0, 7)}-01`, 40).slice(0, 7);
  const delMes = (datos?.tasks || []).filter((t) => !ligadas.has(t.id) && t.status !== 'done' && t.dueDate && t.dueDate.slice(0, 7) < finMes)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate)).map((t) => ({ ...t, atrasada: t.dueDate < hoy }));
  return { ahora: ev.filter((x) => x.et.k !== 'lejos'), despues: ev.filter((x) => x.et.k === 'lejos'), delMes };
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
