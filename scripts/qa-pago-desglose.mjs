// ¿De qué es este pago? — valores frontera de v2/tanner/pago-desglose.js
import assert from 'node:assert/strict';
import { desglosePago, cargoDeLinea } from '../v2/tanner/pago-desglose.js';
let n = 0; const t = (nombre, f) => { f(); n++; };

const jose = { id: 'p', date: '2026-12-01', amount: 800, inAccount: true, concept: 'Abono a su cuenta · Mensualidad dic',
  covers: [{ type: 'late_fee', amount: 100, period: '2026-10-01', concept: 'Recargo · Mensualidad 2026-10' },
           { type: 'monthly_fee', amount: 500, period: '2026-12-01', concept: 'Mensualidad 2026-12' }] };

t('el caso real: $800 → recargo oct, mensualidad dic y $200 a favor', () => {
  assert.deepEqual(desglosePago(jose).map(({ tipo, titulo, monto }) => ({ tipo, titulo, monto })), [
    { tipo: 'late_fee', titulo: 'Recargo oct', monto: 100 },
    { tipo: 'monthly_fee', titulo: 'Mensualidad dic', monto: 500 },
    { tipo: 'favor', titulo: 'Saldo a favor', monto: 200 }]);
});
t('pago exacto: no sale saldo a favor (frontera 0)', () => {
  const d = { date: '2026-11-05', amount: 500, covers: [{ type: 'monthly_fee', amount: 500, period: '2026-11-01' }] };
  assert.deepEqual(desglosePago(d).map(x => x.tipo), ['monthly_fee']);
});
t('sobra un centavo: sí sale $0.01 a favor', () => {
  const d = { date: '2026-11-05', amount: 500.01, covers: [{ type: 'monthly_fee', amount: 500, period: '2026-11-01' }] };
  assert.deepEqual(desglosePago(d).at(-1), { tipo: 'favor', titulo: 'Saldo a favor', monto: 0.01 });
});
t('flotantes: 0.1 + 0.2 contra 0.3 no deja residuo', () => {
  const d = { date: '2026-11-05', amount: 0.3, covers: [{ type: 'other', amount: 0.1, concept: 'A' }, { type: 'other', amount: 0.2, concept: 'B' }] };
  assert.equal(desglosePago(d).length, 2);
});
t('dos conceptos: se nombran los dos', () => {
  const d = { date: '2026-08-02', amount: 1500, covers: [{ type: 'registration', amount: 1000, period: null }, { type: 'monthly_fee', amount: 500, period: '2026-08-01' }] };
  assert.deepEqual(desglosePago(d).map(x => x.titulo), ['Inscripción', 'Mensualidad ago']);
});
t('otro año: el mes lleva el año', () => {
  const d = { date: '2027-01-03', amount: 500, covers: [{ type: 'monthly_fee', amount: 500, period: '2026-12-01' }] };
  assert.deepEqual(desglosePago(d).map(x => x.titulo), ['Mensualidad dic 2026']);
});
t('cargo suelto: se llama por su concepto, sin la fecha técnica', () => {
  const d = { date: '2026-12-10', amount: 300, covers: [{ type: 'other', amount: 300, period: '2026-12-01', concept: 'Torneo Navidad · 2026-12' }] };
  assert.deepEqual(desglosePago(d).map(x => x.titulo), ['Torneo Navidad dic']);
});
t('sin cargos (abono puro): todo es saldo a favor', () => {
  assert.deepEqual(desglosePago({ date: '2026-12-01', amount: 400, covers: [] }).map(x => [x.tipo, x.monto]), [['favor', 400]]);
});
t('pago de tienda que no va a la cuenta: el concepto, sin "saldo a favor"', () => {
  const d = { date: '2026-12-01', amount: 900, covers: [], inAccount: false, concept: 'Pedido Tienda · Uniforme' };
  assert.deepEqual(desglosePago(d), []);
});
t('recargo + saldo a favor: el favor va al final aunque sea mayor', () => {
  assert.deepEqual(desglosePago({ date: '2026-12-01', amount: 600, covers: [{ type: 'late_fee', amount: 100, period: '2026-10-01' }] }).map(x => x.tipo), ['late_fee', 'favor']);
});
t('sin datos: nada', () => { assert.deepEqual(desglosePago(null), []); });
t('cargos en cero se ignoran', () => {
  const d = { date: '2026-12-01', amount: 500, covers: [{ type: 'late_fee', amount: 0, period: '2026-10-01' }, { type: 'monthly_fee', amount: 500, period: '2026-12-01' }] };
  assert.deepEqual(desglosePago(d).map(x => x.tipo), ['monthly_fee']);
});
const LEDGER = [
  { kind: 'charge', id: 'c-dic', subtype: 'monthly_fee', period: '2026-12-01' },
  { kind: 'charge', id: 'c-rec', subtype: 'late_fee', period: '2026-10-01' },
  { kind: 'charge', id: 'c-nov', subtype: 'monthly_fee', period: '2026-11-01' },
  { kind: 'charge', id: 'c-t1', subtype: 'other', period: '2026-12-01', concept: 'Torneo Navidad' },
  { kind: 'charge', id: 'c-t2', subtype: 'other', period: '2026-12-01', concept: 'Arbitraje' },
  { kind: 'payment', id: 'p-x', subtype: 'monthly_fee', period: '2026-12-01' }];
t('cambiar: cada renglón encuentra su cargo por tipo y mes', () => {
  const l = desglosePago(jose);
  assert.deepEqual(l.map(x => cargoDeLinea(x, LEDGER)), ['c-rec', 'c-dic', null]);
});
t('cambiar: el saldo a favor no es un cargo', () => assert.equal(cargoDeLinea({ tipo: 'favor' }, LEDGER), null));
t('cambiar: un cargo suelto se distingue por su concepto', () => {
  const [l] = desglosePago({ date: '2026-12-10', amount: 300, covers: [{ type: 'other', amount: 300, period: '2026-12-01', concept: 'Torneo Navidad · 2026-12' }] });
  assert.equal(cargoDeLinea(l, LEDGER), 'c-t1');
});
t('cambiar: si hay dos iguales no adivina', () => {
  const dup = [...LEDGER, { kind: 'charge', id: 'c-dic2', subtype: 'monthly_fee', period: '2026-12-15' }];
  assert.equal(cargoDeLinea(desglosePago(jose)[1], dup), null);
});
t('cambiar: un cargo cancelado no cuenta, y sin cargo no hay botón', () => {
  assert.equal(cargoDeLinea(desglosePago(jose)[1], LEDGER.map(m => m.id === 'c-dic' ? { ...m, status: 'cancelled' } : m)), null);
  assert.equal(cargoDeLinea(desglosePago(jose)[1], []), null);
});
console.log(`qa-pago-desglose: ${n}/${n} pruebas`);
