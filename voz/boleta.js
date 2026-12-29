/* LA BOLETA ANÓNIMA (29/12/2026). Firma ciega RSA de Chaum, en el teléfono.
 *
 * 1. El teléfono inventa un número al azar (la boleta) y lo tapa con otro.
 * 2. El club firma el número tapado: comprueba que la familia puede votar, pero
 *    no ve qué boleta es.
 * 3. El teléfono quita la tapa y le queda una boleta con la firma del club, que
 *    nadie puede relacionar con la familia que la pidió.
 * La otra mitad vive en la base (private.voz_firma y private.voz_h). */
const E = 65537n;
const mod = (a, n) => { const r = a % n; return r < 0n ? r + n : r; };
export function potencia(b, e, n) { let r = 1n; b = mod(b, n); while (e > 0n) { if (e & 1n) r = r * b % n; e >>= 1n; if (e) b = b * b % n; } return r; }
export function inverso(a, n) {
  let r0 = n, r1 = mod(a, n), t0 = 0n, t1 = 1n;
  while (r1 > 0n) { const q = r0 / r1; [r0, r1] = [r1, r0 - q * r1]; [t0, t1] = [t1, t0 - q * t1]; }
  if (r0 !== 1n) throw new Error('sin inverso');
  return mod(t0, n);
}
const aHex = b => [...b].map(x => x.toString(16).padStart(2, '0')).join('');
const alAzar = bytes => aHex(crypto.getRandomValues(new Uint8Array(bytes)));

export async function huella(boleta) {
  let h = '';
  for (let i = 0; i < 6; i++) h += aHex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`voz-tanner:${i}:${boleta}`))));
  return BigInt(`0x${h.slice(0, 382)}`); // 191 bytes: siempre menor que n
}
/* Lo que se guarda en el teléfono hasta que la boleta entra a la urna. */
export async function nuevaBoleta(llave) {
  const n = BigInt(llave), boleta = alAzar(32); let r, inv;
  do { r = mod(BigInt(`0x${alAzar(200)}`), n); try { inv = r > 1n ? inverso(r, n) : null; } catch { inv = null; } } while (!inv);
  return { boleta, tapa: inv.toString(), tapado: (await huella(boleta) * potencia(r, E, n) % n).toString() };
}
export async function destapa({ boleta, tapa }, firmaTapada, llave) {
  const n = BigInt(llave), firma = mod(BigInt(firmaTapada) * BigInt(tapa), n);
  if (potencia(firma, E, n) !== await huella(boleta)) throw new Error('El club no firmó bien la boleta. Intenta de nuevo.');
  return firma.toString();
}
