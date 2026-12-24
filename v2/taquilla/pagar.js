/* Pagar (egresos) en Taquilla: la lógica de la pantalla, sin DOM (24/12/2026).
 *
 * Presidencia: "no me gusta cómo se ve el 0.00... que diga la gente: está bien
 * verga aquí pagar". Las categorías van como botones grandes, primero las que
 * más se usan (datos de los últimos 120 días: nómina 46 %, porteros 12 %,
 * utilería 12 %), y el botón dice exactamente qué se va a pagar.
 */
import { leeMonto } from '../dinero.js';

// Las seis que se ven siempre, en el orden en que más se usan.
export const CATEGORIAS_FRECUENTES = ['Nómina profesores', 'Profesor de porteros', 'Utilería', 'Renta cancha', 'Proveedor', 'Merchandising'];
// Otro ingreso (lo que no es de un Tanner ni de la tienda): lo más cobrado.
// Uniforme y Tienda no van aquí: se cobran en Tienda para que quede el pedido.
export const INGRESOS_FRECUENTES = ['Torneo', 'Academia · Academia de porteros', 'Arbitraje', 'Patrocinio', 'Renta de cancha', 'Curso de Verano'];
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
export function textoBoton({ monto, categoria, otra = '', concepto = '', verbo = 'Pagar' }) {
  const hecho = verbo === 'Cobrar' ? 'cobraste' : 'pagaste';
  const m = montoValido(monto);
  if (m == null) return { listo: false, texto: `Escribe cuánto ${hecho}` };
  const cat = categoria === OTRA ? String(otra || '').trim() : String(categoria || '').trim();
  if (!cat) return { listo: false, texto: `${fmt.format(m)} · elige qué ${hecho}` };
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

// Una sugerencia de "para qué" cuando todavía no se escribió nada.
const MESES = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
export function conceptoSugerido(categoria, fechaIso) {
  const mes = MESES[Number(String(fechaIso || '').slice(5, 7)) - 1] || '';
  const base = { 'Nómina profesores': 'Nómina', 'Profesor de porteros': 'Profe de porteros', 'Renta cancha': 'Renta de cancha',
    'Academia · Academia de porteros': 'Academia de porteros' }[categoria];
  return base && mes ? `${base} · ${mes}` : '';
}
