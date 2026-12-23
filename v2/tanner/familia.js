/* Paquete familiar (h159, 23/12/2026): las reglas, sin pantalla.

   Presidencia: "a mí se me hace más fácil que paguen por familia... que le
   pongamos cuánto paga cada niño y así ya nosotros decidimos". La familia
   tiene un total al mes y cada niño una parte. El sistema propone el reparto
   (el mayor paga lo de siempre, o partes iguales) y el club lo puede cambiar,
   siempre que sume el total. Todo se cuenta en centavos: $1,000 entre 3 da
   $333.34 + $333.33 + $333.33, nunca $999.99. */

const cent = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n * 100) : NaN;
};
const pesos = (c) => Math.round(c) / 100;
export const MAX_TOTAL = 100000;
export const MIN_HERMANOS = 2;
export const MAX_HERMANOS = 8;

// El mayor primero (fecha de nacimiento más antigua); sin fecha, al final.
export function ordenMayorPrimero(miembros = []) {
  return [...miembros].sort((a, b) => {
    const x = a.birthDate || '9999', y = b.birthDate || '9999';
    return x.localeCompare(y) || String(a.name || '').localeCompare(String(b.name || ''), 'es-MX');
  });
}

/* El mayor paga lo de siempre y el descuento cae en los menores.
   Cada niño, del mayor al menor, toma su precio normal mientras alcance el
   total; si el total es mayor que la suma de los precios, lo que sobra lo
   paga el mayor. Regresa { id: monto }. */
export function repartoMayorCompleto(miembros, total) {
  const t = cent(total);
  const out = {};
  if (!(t >= 0) || !miembros?.length) return out;
  const orden = ordenMayorPrimero(miembros);
  let resta = t;
  for (const m of orden) {
    const normal = Math.max(0, cent(m.normal) || 0);
    const parte = Math.min(normal, resta);
    out[m.id] = parte;
    resta -= parte;
  }
  if (resta > 0) out[orden[0].id] += resta;
  for (const k of Object.keys(out)) out[k] = pesos(out[k]);
  return out;
}

// Partes iguales; los centavos que sobran van del mayor al menor.
export function repartoIgual(miembros, total) {
  const t = cent(total);
  const out = {};
  if (!(t >= 0) || !miembros?.length) return out;
  const orden = ordenMayorPrimero(miembros);
  const base = Math.floor(t / orden.length);
  let sobra = t - base * orden.length;
  for (const m of orden) {
    out[m.id] = pesos(base + (sobra > 0 ? 1 : 0));
    if (sobra > 0) sobra -= 1;
  }
  return out;
}

export function sumaPartes(partes = {}) {
  return pesos(Object.values(partes).reduce((s, v) => s + (cent(v) || 0), 0));
}

// Lo que se ahorra la familia contra lo que pagarían por separado.
export function ahorro(miembros = [], total) {
  const normal = miembros.reduce((s, m) => s + Math.max(0, cent(m.normal) || 0), 0);
  return pesos(normal - (cent(total) || 0));
}

/* Revisa el reparto antes de guardar. Regresa el error en palabras o ''. */
export function validaReparto(ids = [], partes = {}, total) {
  if (ids.length < MIN_HERMANOS) return 'Elige al menos dos Tanners.';
  if (ids.length > MAX_HERMANOS) return `Son demasiados Tanners (máximo ${MAX_HERMANOS}).`;
  const t = cent(total);
  if (!(t > 0)) return 'Escribe cuánto paga la familia al mes.';
  if (t > MAX_TOTAL * 100) return 'El total es demasiado alto.';
  let suma = 0;
  for (const id of ids) {
    const raw = partes[id];
    if (raw === undefined || raw === null || String(raw).trim() === '') return 'Falta cuánto paga uno de los niños (puede ser $0).';
    const c = cent(raw);
    if (!Number.isFinite(c)) return 'Revisa los montos: sólo números.';
    if (c < 0) return 'Ninguna parte puede ser negativa.';
    suma += c;
  }
  if (suma !== t) {
    const dif = pesos(t - suma);
    return dif > 0
      ? `Faltan ${fmt(dif)} para llegar al total de ${fmt(pesos(t))}.`
      : `Se pasan ${fmt(-dif)} del total de ${fmt(pesos(t))}.`;
  }
  return '';
}

const fmt = (v) => new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(v);

// "Familia Ibarra Acevedo": los apellidos que comparten. Si no hay, el del primero.
export function nombreSugerido(apellidos = []) {
  const limpios = apellidos.map((a) => String(a || '').trim()).filter(Boolean);
  if (!limpios.length) return 'Familia';
  const cuenta = new Map();
  for (const a of limpios) cuenta.set(a, (cuenta.get(a) || 0) + 1);
  const comun = [...cuenta.entries()].sort((a, b) => b[1] - a[1])[0][0];
  return `Familia ${comun}`;
}

// Lo que debe la familia junta: la suma de lo que debe cada niño.
export function deudaFamilia(miembros = []) {
  return pesos(miembros.reduce((s, m) => s + Math.max(0, cent(m.balance) || 0), 0));
}
