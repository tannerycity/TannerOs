/* El mes de un Tanner, en números (23/12/2026).

   Presidencia: "si le das clic al mes, que puedas ver cuándo se hizo ese pago
   y que tenga el botón de condonar". Aquí vive la cuenta, sin pantalla, para
   que se pruebe sola (scripts/qa-mes-condonar.mjs): qué se cargó, qué se
   pagó, qué se quitó y qué se debe; qué se condona de un jalón; y cuánto se
   puede pasar de un cargo a otro. La base vuelve a revisar todo. */

const centavos = v => Math.round(Number(v || 0) * 100) / 100;
const pesos = v => new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(centavos(v));
// Menos de medio centavo es cero: el saldo de la vista viene en numeric.
export const debe = v => centavos(v) >= 0.01;

/** Cargado, pagado, quitado (condonado, descuento…) y lo que se debe. */
export function resumenMes(cargos = []) {
  let cargado = 0, pagado = 0, quitado = 0, saldo = 0;
  for (const c of cargos) {
    cargado += Number(c.amount || 0);
    pagado += (c.payments || []).reduce((s, p) => s + Number(p.amount || 0), 0);
    quitado += Number(c.adjusted || 0);
    saldo += Math.max(0, Number(c.balance || 0));
  }
  [cargado, pagado, quitado, saldo] = [cargado, pagado, quitado, saldo].map(centavos);
  const estado = debe(saldo) ? (pagado > 0 || quitado > 0 ? 'parcial' : 'debe')
    : cargado < 0.005 || (quitado >= cargado - 0.005 && pagado < 0.005) ? 'quitado' : 'pagado';
  return { cargado, pagado, quitado, saldo, estado, porCondonar: cargos.filter(c => debe(c.balance)).map(c => c.id) };
}

/** Cómo se lee un cargo dentro del mes. */
export function estadoCargo(c) {
  const saldo = centavos(c.balance), pagado = (c.payments || []).reduce((s, p) => s + Number(p.amount || 0), 0);
  if (debe(saldo)) return pagado > 0 || Number(c.adjusted || 0) > 0 ? 'parcial' : 'debe';
  if (pagado < 0.005 && Number(c.adjusted || 0) > 0) return 'quitado';
  return 'pagado';
}

/** Botones rápidos de "Condonar varios": todo, sólo recargos o nada. */
export function seleccionRapida(cargos = [], cual = 'todo') {
  const abiertos = cargos.filter(c => debe(c.saldo));
  if (cual === 'recargos') return abiertos.filter(c => c.tipo === 'late_fee').map(c => c.id);
  if (cual === 'nada') return [];
  return abiertos.map(c => c.id);
}

/** Lo que se condona con la selección: sólo cuenta lo que de verdad se debe. */
export function totalSeleccion(cargos = [], ids = []) {
  const set = new Set(ids);
  const elegidos = cargos.filter(c => set.has(c.id) && debe(c.saldo));
  return { n: elegidos.length, total: centavos(elegidos.reduce((s, c) => s + Number(c.saldo || 0), 0)) };
}

/** Lo más que se puede pasar: lo que ese pago cubre y lo que el otro debe. */
export const maximoMover = (cubre, saldoDestino) => centavos(Math.max(0, Math.min(Number(cubre || 0), Number(saldoDestino || 0))));

/** Revisa un movimiento antes de mandarlo. Devuelve el error o ''. */
export function validaMover({ monto, cubre, saldoDestino, desde, hacia, motivo }) {
  const m = String(monto ?? '').trim() === '' ? NaN : centavos(monto);
  if (!hacia) return 'Elige a qué cargo va el pago.';
  if (hacia === desde) return 'Elige un cargo distinto.';
  if (!(m > 0)) return 'Escribe un monto mayor a cero.';
  if (m > centavos(cubre) + 0.004) return `Ese pago sólo cubre ${pesos(cubre)} de este cargo.`;
  if (m > centavos(saldoDestino) + 0.004) return `El otro cargo sólo debe ${pesos(saldoDestino)}.`;
  if (String(motivo || '').trim().length < 5) return 'Escribe el motivo (al menos 5 letras): queda en el registro.';
  return '';
}

/** Motivos de un toque; si no es ninguno, se escribe abajo. */
export const MOTIVOS_CONDONAR = [
  'Error del sistema anterior',
  'Recargo por error: pagó a tiempo',
  'Mal configurado (paquete o academia)',
  'Acuerdo con Presidencia'
];
export const MOTIVOS_MOVER = [
  'El pago era de otro mes',
  'Se aplicó a la academia y era la mensualidad',
  'Error del sistema anterior'
];
