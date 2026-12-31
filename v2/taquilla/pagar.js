/* Pagar (egresos) en Taquilla: la lógica de la pantalla, sin DOM (24/12/2026).
 *
 * Presidencia: "no me gusta cómo se ve el 0.00... que diga la gente: está bien
 * verga aquí pagar". Las categorías van como botones grandes, primero las que
 * más se usan (datos de los últimos 120 días: nómina 46 %, porteros 12 %,
 * utilería 12 %), y el botón dice exactamente qué se va a pagar.
 */
import { leeMonto } from '../dinero.js';

// Las seis que se ven siempre, en el orden en que más se usan.
// Los 10 rubros de egreso (31/12/2026, limpieza del cierre 2026): las seis
// primeras salen como botones; las demás en "Más categorías".
export const CATEGORIAS_FRECUENTES = ['Nómina profesores', 'Profesor de porteros', 'Renta cancha', 'Uniformes y mercancía', 'Utilería', 'Torneos, eventos y premios'];
// Otro ingreso (lo que no es de un Tanner ni de la tienda): lo más cobrado.
// Uniforme y Tienda no van aquí: se cobran en Tienda para que quede el pedido.
export const INGRESOS_FRECUENTES = ['Torneo', 'Arbitraje', 'Patrocinio', 'Renta de cancha', 'Curso de Verano'];
export const OTRA = '__otra__';

// Separa las categorías del catálogo en las de siempre y "más". Las que no
// están en el catálogo no se inventan.
export function ordenaCategorias(catalogo, preferidas = CATEGORIAS_FRECUENTES) {
  const lista = (catalogo || []).filter(c => c && c !== OTRA);
  const frecuentes = preferidas.filter(c => lista.includes(c));
  const mas = lista.filter(c => !frecuentes.includes(c));
  return { frecuentes, mas };
}

const fmt = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });

// El monto escrito, o null si no sirve todavía (vacío, cero, negativo, letras).
export function montoValido(texto) {
  if (texto == null || String(texto).trim() === '') return null;
  const r = leeMonto(String(texto));
  return r.ok && r.valor > 0 ? r.valor : null;
}

// Lo que dice el botón: qué falta, o exactamente qué se va a pagar.
// verbo: 'Pagar' (salida) o 'Cobrar' (entrada).
// La nómina siempre lleva a quién (auditoría del cierre 2026: sin el nombre no
// se puede saber cuánto se le pagó a cada profe).
export const PIDE_QUIEN = Object.freeze(['Nómina profesores', 'Profesor de porteros']);
export const faltaQuien = (categoria, quien) => PIDE_QUIEN.includes(String(categoria || '').trim()) && !String(quien || '').trim();

export function textoBoton({ monto, categoria, otra = '', concepto = '', verbo = 'Pagar', quien = null }) {
  const hecho = verbo === 'Cobrar' ? 'cobraste' : 'pagaste';
  const m = montoValido(monto);
  if (m == null) return { listo: false, texto: `Escribe cuánto ${hecho}` };
  const cat = categoria === OTRA ? String(otra || '').trim() : String(categoria || '').trim();
  if (!cat) return { listo: false, texto: `${fmt.format(m)} · elige qué ${hecho}` };
  if (quien !== null && faltaQuien(cat, quien)) return { listo: false, texto: `${fmt.format(m)} · ¿a quién le pagaste?` };
  if (!String(concepto || '').trim()) return { listo: false, texto: `${fmt.format(m)} · di para qué fue` };
  return { listo: true, texto: `${verbo} ${fmt.format(m)} · ${cat}` };
}

// "Hoy" y "Ayer" en la fecha del club (YYYY-MM-DD), sin líos de zona horaria.
export function fechaDe(dia, hoyIso) {
  if (dia === 'hoy') return hoyIso;
  if (dia === 'ayer') {
    const [a, m, d] = hoyIso.split('-').map(Number);
    const f = new Date(Date.UTC(a, m - 1, d - 1));
    return f.toISOString().slice(0, 10);
  }
  return null;
}

// "Otro día" (26/12/2026): los días de antes de ayer como tarjetas que se
// tocan, sin abrir el calendario del teléfono. Del más reciente al más viejo.
const MESES = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
const DIAS = ['dom','lun','mar','mié','jue','vie','sáb'];
const dia0 = iso => { const [a, m, d] = String(iso).split('-').map(Number); return new Date(Date.UTC(a, m - 1, d)); };
const isoDe = f => f.toISOString().slice(0, 10);
export function diasAtras(hoyIso, n = 12) {
  const hoy = dia0(hoyIso);
  if (isNaN(hoy)) return [];
  return Array.from({ length: Math.max(0, n) }, (_, i) => {
    const f = new Date(hoy); f.setUTCDate(f.getUTCDate() - 2 - i);
    return { iso: isoDe(f), semana: DIAS[f.getUTCDay()], dia: f.getUTCDate(), mes: MESES[f.getUTCMonth()].slice(0, 3) };
  });
}

// La semana (lunes a domingo) en que cae un día: "semana del 21 al 27 dic".
export function semanaDe(iso) {
  const f = dia0(iso);
  if (isNaN(f)) return '';
  const lun = new Date(f); lun.setUTCDate(f.getUTCDate() - ((f.getUTCDay() + 6) % 7));
  const dom = new Date(lun); dom.setUTCDate(lun.getUTCDate() + 6);
  const mes = d => MESES[d.getUTCMonth()].slice(0, 3);
  const otroAno = lun.getUTCFullYear() !== dom.getUTCFullYear();
  const ini = lun.getUTCMonth() === dom.getUTCMonth() ? `${lun.getUTCDate()}` : `${lun.getUTCDate()} ${mes(lun)}${otroAno ? ` ${lun.getUTCFullYear()}` : ''}`;
  return `semana del ${ini} al ${dom.getUTCDate()} ${mes(dom)}${otroAno ? ` ${dom.getUTCFullYear()}` : ''}`;
}

// Una sugerencia de "para qué" cuando todavía no se escribió nada.
// La nómina se paga por semana: lleva la semana del día del pago.
const POR_SEMANA = new Set(['Nómina profesores', 'Profesor de porteros']);
export function conceptoSugerido(categoria, fechaIso) {
  const base = { 'Nómina profesores': 'Nómina', 'Profesor de porteros': 'Profe de porteros', 'Renta cancha': 'Renta de cancha',
    'Academia · Academia de porteros': 'Academia de porteros' }[categoria];
  if (!base) return '';
  if (POR_SEMANA.has(categoria)) { const s = semanaDe(fechaIso); return s ? `${base} · ${s}` : ''; }
  const mes = MESES[Number(String(fechaIso || '').slice(5, 7)) - 1] || '';
  return mes ? `${base} · ${mes}` : '';
}
