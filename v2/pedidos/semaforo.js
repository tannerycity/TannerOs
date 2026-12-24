/* El semáforo del corte (24/12/2026). Presidencia: "cuando tienen que mandar
   a producir no saben cómo está, si se mandó bien, si las cantidades están
   bien". Antes de mandar al proveedor, cada pedido dice si está listo o qué
   le falta, en palabras: "Falta la talla del short". Sin pantalla: se prueba
   con node (scripts/qa-semaforo-corte.mjs). */

const esJersey = d => /jersey/i.test(d || '');
const esShort = d => /\bshorts?\b/i.test(d || '');
// Ropa con talla: si no la trae, el taller no la puede cortar.
const esRopa = d => /jersey|playera|uniforme|kit oficial|\bshorts?\b|sudadera|hoodie|chamarra|\btee\b/i.test(d || '');
const nombreCorto = d => String(d || 'pieza').replace(/^jersey\s+/i, '').replace(/["“”]/g, '').replace(/\s+-\s+.*$/, '').trim() || 'pieza';

/* Qué le falta a un pedido para producirse. Sólo lo que el taller necesita:
   la talla de la ropa, la manga del jersey y que el número sea número. El nombre y el número
   son opcionales: si no vienen, se hace sin ellos. */
export function faltantesDePedido(items = []) {
  const faltas = [];
  for (const i of Array.isArray(items) ? items : []) {
    const d = i?.description || i?.productName || '';
    if (esRopa(d) && !String(i?.talla || '').trim()) faltas.push(esShort(d) && !esJersey(d) ? 'Falta la talla del short' : esJersey(d) ? `Falta la talla del jersey ${nombreCorto(d)}` : `Falta la talla de ${String(d).trim() || 'una pieza'}`);
    if (esJersey(d) && !i?.manga) faltas.push(`Falta la manga del jersey ${nombreCorto(d)}`);
    // Un número que no es número ("no a", "?") se estampa mal: que lo vean antes.
    const num = String(i?.numero ?? '').trim();
    if (num && !/^\d{1,3}$/.test(num)) faltas.push(`El número «${num}» no es un número`);
  }
  return [...new Set(faltas)];
}

/* Separa los pedidos del corte en listos y con faltantes. */
export function semaforoDelCorte(pedidos = [], itemsDe = () => []) {
  const listos = [], conFaltas = [];
  for (const o of pedidos) {
    const faltas = faltantesDePedido(itemsDe(o));
    (faltas.length ? conFaltas : listos).push({ pedido: o, faltas });
  }
  return { listos, conFaltas, todoListo: !conFaltas.length };
}
