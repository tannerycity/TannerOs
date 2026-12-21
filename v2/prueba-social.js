/* PRUEBA SOCIAL DE LA TIENDA (21/12/2026, h137), sin DOM (se prueba con node).
 *
 * Presidencia: "más de 100 jerseys sí se han vendido... y lo más pedido, que
 * se le pueda ir agregando, quitando". Sin "visto 41,780 veces": sólo lo que
 * sí se vendió.
 *   - cifraPublica: lo mismo que private.cifra_publica. Redondea hacia abajo
 *     (15 → 10, 115 → 100, 1,234 → 1,200) y debajo de 10 no dice nada, para
 *     que nunca salga "Ya lo usan 2".
 *   - textoLoUsan: "Ya lo usan +100 Tanners".
 */
export const MINIMO = 10;

export function cifraPublica(n) {
  const v = Math.floor(Number(n) || 0);
  if (v < MINIMO) return null;
  if (v < 100) return Math.floor(v / 10) * 10;
  if (v < 1000) return Math.floor(v / 50) * 50;
  return Math.floor(v / 100) * 100;
}

const miles = (n) => Number(n).toLocaleString('es-MX');

export function textoLoUsan(cifra) {
  return cifra ? `Ya lo usan +${miles(cifra)} Tanners` : '';
}

/* El pie del campo en Catálogo: qué va a decir la tienda con lo que lleva. */
export function pieDeCatalogo(fuera, enLinea) {
  const f = Math.max(0, Math.floor(Number(fuera) || 0)), l = Math.max(0, Math.floor(Number(enLinea) || 0));
  const total = f + l, cifra = cifraPublica(total);
  const lleva = `${miles(l)} en línea${f ? ` + ${miles(f)} fuera = ${miles(total)}` : ''}`;
  return cifra
    ? `En la tienda dice "${textoLoUsan(cifra)}" (${lleva}).`
    : `Sale a partir de ${MINIMO} vendidos. Llevas ${lleva}.`;
}
