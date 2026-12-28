/* Agenda pública del club (fase 3 del Tanner Calendar, 29/11/2026).
   Lo que no toca la pantalla, para probarlo en node (scripts/qa-agenda-publica.mjs).
   El servidor (v2_public_calendar) ya deja fuera cumpleaños, notas y lo
   interno; aquí se vuelve a filtrar por si acaso: una página pública no debe
   confiar en que el dato llegó limpio. */

import { preparar, diasDelMes as diasTanner } from '../v2/calendario/tanner-cal.js';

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

/* El mes en tarjetas por día. Desde el 28/12/2026 lo arma el Tanner Calendar
   compartido (v2/calendario/tanner-cal.js), el mismo del staff; aquí solo se
   deja la forma que ya usaban la agenda y sus pruebas (`cierres`). */
export function diasDelMes(items, { year, month }) {
  const { offset, dias } = diasTanner(preparar(items, { publico: true }), { year, month });
  return { offset, dias: dias.map(({ items: _i, sin, cumples: _c, ...d }) => ({ ...d, cierres: sin, vacio: d.vacio })) };
}
