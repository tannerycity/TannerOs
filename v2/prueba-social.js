/* PRUEBA SOCIAL DE LA TIENDA (21/12/2026, h137), sin DOM (se prueba con node).
 *
 * Presidencia: "más de 100 jerseys sí se han vendido... y lo más pedido, que
 * se le pueda ir agregando, quitando". Sin "visto 41,780 veces": sólo lo que
 * sí se vendió.
 *   - cifraPublica: lo mismo que private.cifra_publica (h141). "Se me haría
 *     bien chafa que diga más de 10 Tanners": el número sólo sale cuando
 *     presume. Debajo de 50, nada; luego hitos redondos: +50, +100…+400,
 *     +500, +1,000, +2,000…
 *   - textoLoUsan: "Ya lo usan +100 Tanners".
 */
export const MINIMO = 50;

export function cifraPublica(n) {
  const v = Math.floor(Number(n) || 0);
  if (v < MINIMO) return null;
  if (v < 100) return 50;
  if (v < 500) return Math.floor(v / 100) * 100;
  if (v < 1000) return 500;
  return Math.floor(v / 1000) * 1000;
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
