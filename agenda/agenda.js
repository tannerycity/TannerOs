/* Agenda pública del club (fase 3 del Tanner Calendar, 29/11/2026).
   Lo que no toca la pantalla, para probarlo en node (scripts/qa-agenda-publica.mjs).
   El servidor (v2_public_calendar) ya deja fuera cumpleaños, notas y lo
   interno; aquí se vuelve a filtrar por si acaso: una página pública no debe
   confiar en que el dato llegó limpio. */

import { festivosMX } from '../v2/calendario/plan-logica.js';

const WD = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const KIND = { tournament: 'Torneo', preseason: 'Pretemporada', event: 'Evento', anniversary: 'Aniversario', summer_camp: 'Curso de verano', activation: 'Activación', launch: 'Lanzamiento', jersey_sale: 'Venta de jerseys', uniform_sale: 'Uniformes', registration: 'Inscripciones', reenrollment: 'Reinscripción', payment_deadline: 'Fecha de pago', administrative: 'Aviso' };
const pad = (n) => String(n).padStart(2, '0');

// ?mes=2026-12 → { year, month } (month 1-12). Sin mes válido: el de hoy.
export function mesDeLaLiga(search, hoy = new Date()) {
  const m = /^(\d{4})-(\d{2})$/.exec(new URLSearchParams(search || '').get('mes') || '');
  if (m && +m[2] >= 1 && +m[2] <= 12 && +m[1] >= 2020 && +m[1] <= 2100) return { year: +m[1], month: +m[2] };
  return { year: hoy.getFullYear(), month: hoy.getMonth() + 1 };
}
export function rangoDelMes({ year, month }) {
  return { from: new Date(year, month - 1, 1), to: new Date(year, month, 1) };
}
export function mesVecino({ year, month }, delta) {
  const d = new Date(year, month - 1 + delta, 1);
  return { year: d.getFullYear(), month: d.getMonth() + 1 };
}
export const claveMes = ({ year, month }) => `${year}-${pad(month)}`;
export const tituloMes = ({ year, month }) => `${MESES[month - 1]} ${year}`;
export const claveDia = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function familiaDe(x) {
  if (x.family) return x.family;
  return ({ session: 'sport', match: 'sport', program: 'community', rule: 'admin', birthday: 'birthday' })[x.source] || 'community';
}
export function seguro(items) {
  return (Array.isArray(items) ? items : []).filter((x) => x && x.source !== 'birthday' && !['birthday', 'internal'].includes(familiaDe(x)) && x.status !== 'cancelled');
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
  return KIND[x.kind] || 'Evento';
}

/* Una tarjeta por cosa del mes. Los entrenamientos NO van en la lista general
   (serían 18 tarjetas iguales): van resumidos arriba y aparecen al tocar su día. */
export function tarjetas(items, { dia = '' } = {}) {
  return seguro(items)
    .map((x) => ({ ...x, _d: new Date(x.startsAt) }))
    .filter((x) => !Number.isNaN(x._d.getTime()))
    .filter((x) => (dia ? claveDia(x._d) === dia : x.source !== 'session'))
    .sort((a, b) => a._d - b._d)
    .map((x) => ({
      dia: x._d.getDate(), wd: WD[x._d.getDay()], clave: claveDia(x._d),
      etiqueta: etiqueta(x), familia: familiaDe(x), final: etiqueta(x) === 'Final',
      titulo: x.title || etiqueta(x),
      hora: x.allDay ? '' : `${pad(x._d.getHours())}:${pad(x._d.getMinutes())}`,
      lugar: x.location || '', detalle: x.detail || '',
    }));
}

// Qué familias hay cada día, para pintar el mes.
export function marcasDelMes(items) {
  const m = {};
  seguro(items).forEach((x) => {
    const d = new Date(x.startsAt); if (Number.isNaN(d.getTime())) return;
    const k = claveDia(d); (m[k] = m[k] || new Set()).add(x.source === 'match' && /\bfinal\b/i.test(`${x.title} ${x.detail}`) ? 'final' : familiaDe(x));
  });
  return Object.fromEntries(Object.entries(m).map(([k, s]) => [k, [...s]]));
}

/* El mes en tarjetas por día (30/11/2026). Presidencia: "que en el día veas qué
   hay, porque los Baby Tanners entrenan en un horario y los Tanners en otro;
   tarjetas grandes en los números". Por día: entrenamientos agrupados por hora
   con sus categorías, partidos, eventos, fechas de pago y el festivo. */
const WD_LUN = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
export function diasDelMes(items, { year, month }) {
  const lista = seguro(items).map((x) => ({ ...x, _d: new Date(x.startsAt) }))
    .filter((x) => !Number.isNaN(x._d.getTime()) && x._d.getFullYear() === year && x._d.getMonth() === month - 1)
    .sort((a, b) => a._d - b._d);
  const fest = Object.fromEntries(festivosMX(year).map((f) => [f.date, f.name]));
  const offset = (new Date(year, month - 1, 1).getDay() + 6) % 7;
  const n = new Date(year, month, 0).getDate();
  const hhmm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const dias = [];
  for (let d = 1; d <= n; d++) {
    const del = lista.filter((x) => x._d.getDate() === d);
    const porHora = new Map();
    del.filter((x) => x.source === 'session').forEach((x) => {
      const h = hhmm(x._d), c = String(x.detail || x.title || 'Entrenamiento').trim();
      if (!porHora.has(h)) porHora.set(h, []);
      if (!porHora.get(h).includes(c)) porHora.get(h).push(c);
    });
    const entrenos = [...porHora.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([hora, cats]) => ({ hora, cats }));
    const partidos = del.filter((x) => x.source === 'match').map((x) => ({ etiqueta: etiqueta(x), final: etiqueta(x) === 'Final', titulo: x.title || 'Partido', lugar: x.location || '' }));
    // Días sin entrenamiento (Plan del mes): el motivo y a quién aplica (sin categorías = todo el club).
    const cierres = del.filter((x) => x.source === 'sin_entreno').map((x) => ({ motivo: String(x.title || 'Sin entrenamiento'), cats: String(x.detail || '').trim() }));
    const eventos = del.filter((x) => !['session', 'match', 'sin_entreno'].includes(x.source) && familiaDe(x) !== 'admin')
      .map((x) => ({ etiqueta: etiqueta(x), titulo: x.title || 'Evento', familia: familiaDe(x), hora: x.allDay ? '' : hhmm(x._d), lugar: x.location || '' }));
    const fechas = del.filter((x) => familiaDe(x) === 'admin' && x.source !== 'sin_entreno').map((x) => ({ titulo: x.title || etiqueta(x) }));
    const clave = `${year}-${pad(month)}-${pad(d)}`;
    dias.push({ dia: d, clave, dow: (offset + d - 1) % 7, wd: WD_LUN[(offset + d - 1) % 7], entrenos, partidos, eventos, fechas, cierres,
      festivo: fest[clave] || null, vacio: !entrenos.length && !partidos.length && !eventos.length && !fechas.length && !cierres.length });
  }
  return { offset, dias };
}
