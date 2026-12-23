/* El mes de un Tanner y "Condonar varios" (v2/tanner/mes.js), sin navegador.
 *
 * Presidencia (23/12/2026): "si le das clic al mes, que puedas ver cuándo se
 * hizo ese pago y que tenga el botón de condonar".
 *
 * VALORES FRONTERA
 *   · Saldo: 0 / 0.004 / 0.005 / 0.01 → no debe / no debe / debe / debe.
 *   · Mover: monto 0 / 0.01 / cubre / cubre+0.01; saldo destino −0.01 / igual / +0.01.
 *   · Motivo: 4 / 5 letras (con espacios alrededor que no cuentan).
 *   · Selección: 0 / 1 / todos; sólo recargos con 0 y 2 recargos.
 * CUADRE
 *   · cargado = pagado + quitado + saldo, al centavo.
 */
import assert from 'node:assert/strict';
import { debe, resumenMes, estadoCargo, seleccionRapida, totalSeleccion, maximoMover, validaMover,
  MOTIVOS_CONDONAR, MOTIVOS_MOVER } from '../v2/tanner/mes.js';

let fallos = 0, corridas = 0;
function prueba(nombre, fn) { corridas++; try { fn(); } catch (e) { fallos++; console.error(` - ${nombre}: ${e.message}`); } }

// Octubre de Daniel: academia sin pagar + recargo; mensualidad pagada.
const oct = [
  { id: 'm', type: 'monthly_fee', amount: 500, balance: 0, adjusted: 0, payments: [{ amount: 500, date: '2026-10-04', method: 'transfer' }] },
  { id: 'a', type: 'academy_fee', amount: 500, balance: 500, adjusted: 0, payments: [] },
  { id: 'r', type: 'late_fee', amount: 100, balance: 100, adjusted: 0, payments: [] },
  { id: 'r0', type: 'late_fee', amount: 100, balance: 0, adjusted: 100, payments: [] }
];

prueba('saldo frontera 0 / 0.004 / 0.005 / 0.01', () => {
  assert.deepEqual([0, 0.004, 0.005, 0.01, -1].map(debe), [false, false, true, true, false]);
});
prueba('resumen del mes cuadra al centavo', () => {
  const r = resumenMes(oct);
  assert.deepEqual([r.cargado, r.pagado, r.quitado, r.saldo], [1200, 500, 100, 600]);
  assert.equal(r.cargado, Math.round((r.pagado + r.quitado + r.saldo) * 100) / 100);
  assert.equal(r.estado, 'parcial');
  assert.deepEqual(r.porCondonar, ['a', 'r']);
});
prueba('mes pagado, debido, quitado y vacío', () => {
  assert.equal(resumenMes([oct[0]]).estado, 'pagado');
  assert.equal(resumenMes([oct[1]]).estado, 'debe');
  assert.equal(resumenMes([oct[3]]).estado, 'quitado');
  assert.equal(resumenMes([]).estado, 'quitado');
  assert.equal(resumenMes([]).saldo, 0);
});
prueba('centavos: 0.1 + 0.2 no deja basura', () => {
  const r = resumenMes([{ id: 'x', amount: 0.3, balance: 0, adjusted: 0, payments: [{ amount: 0.1 }, { amount: 0.2 }] }]);
  assert.equal(r.pagado, 0.3); assert.equal(r.estado, 'pagado');
});
prueba('estado de cada cargo', () => {
  assert.deepEqual(oct.map(estadoCargo), ['pagado', 'debe', 'debe', 'quitado']);
  assert.equal(estadoCargo({ amount: 800, balance: 300, adjusted: 0, payments: [{ amount: 500 }] }), 'parcial');
  assert.equal(estadoCargo({ amount: 800, balance: 300, adjusted: 500, payments: [] }), 'parcial');
});

const abiertos = [
  { id: 'a', tipo: 'academy_fee', saldo: 500 }, { id: 'r', tipo: 'late_fee', saldo: 100 },
  { id: 'r2', tipo: 'late_fee', saldo: 100 }, { id: 'p', tipo: 'monthly_fee', saldo: 0 }, { id: 'c', tipo: 'late_fee', saldo: 0.004 }
];
prueba('selección rápida: todo / recargos / nada', () => {
  assert.deepEqual(seleccionRapida(abiertos, 'todo'), ['a', 'r', 'r2']);
  assert.deepEqual(seleccionRapida(abiertos, 'recargos'), ['r', 'r2']);
  assert.deepEqual(seleccionRapida(abiertos, 'nada'), []);
  assert.deepEqual(seleccionRapida([{ id: 'a', tipo: 'academy_fee', saldo: 500 }], 'recargos'), []);
  assert.deepEqual(seleccionRapida([], 'todo'), []);
});
prueba('total de la selección: 0, 1 y todos; ignora lo liquidado', () => {
  assert.deepEqual(totalSeleccion(abiertos, []), { n: 0, total: 0 });
  assert.deepEqual(totalSeleccion(abiertos, ['r']), { n: 1, total: 100 });
  assert.deepEqual(totalSeleccion(abiertos, ['a', 'r', 'r2', 'p', 'c', 'zzz']), { n: 3, total: 700 });
});
prueba('máximo a mover: lo menor entre lo que cubre y lo que debe el otro', () => {
  assert.equal(maximoMover(500, 800), 500);
  assert.equal(maximoMover(800, 500), 500);
  assert.equal(maximoMover(500, 0), 0);
  assert.equal(maximoMover(500, -10), 0);
  assert.equal(maximoMover(499.995, 1000), 500);
});
const base = { cubre: 500, saldoDestino: 500, desde: 'a', hacia: 'b', motivo: 'Era de octubre' };
prueba('mover: monto 0 / 0.01 / 500 / 500.01', () => {
  assert.match(validaMover({ ...base, monto: 0 }), /mayor a cero/);
  assert.equal(validaMover({ ...base, monto: 0.01 }), '');
  assert.equal(validaMover({ ...base, monto: 500 }), '');
  assert.match(validaMover({ ...base, monto: 500.01 }), /sólo cubre/);
  assert.match(validaMover({ ...base, monto: '' }), /mayor a cero/);
  assert.match(validaMover({ ...base, monto: -1 }), /mayor a cero/);
});
prueba('mover: el otro cargo debe 499.99 / 500 / 500.01', () => {
  assert.match(validaMover({ ...base, cubre: 800, saldoDestino: 499.99, monto: 500 }), /sólo debe/);
  assert.equal(validaMover({ ...base, cubre: 800, saldoDestino: 500, monto: 500 }), '');
  assert.equal(validaMover({ ...base, cubre: 800, saldoDestino: 500.01, monto: 500 }), '');
});
prueba('mover: destino vacío o el mismo cargo', () => {
  assert.match(validaMover({ ...base, hacia: '', monto: 1 }), /Elige a qué cargo/);
  assert.match(validaMover({ ...base, hacia: 'a', monto: 1 }), /distinto/);
});
prueba('mover: motivo de 4 / 5 letras', () => {
  assert.match(validaMover({ ...base, monto: 1, motivo: '  abcd  ' }), /motivo/);
  assert.equal(validaMover({ ...base, monto: 1, motivo: 'abcde' }), '');
});
prueba('los motivos de un toque son válidos (5+ letras)', () => {
  for (const m of [...MOTIVOS_CONDONAR, ...MOTIVOS_MOVER]) assert.ok(m.trim().length >= 5, m);
});

console.log(`qa-mes-condonar: ${corridas - fallos}/${corridas} pruebas`);
if (fallos) process.exit(1);
