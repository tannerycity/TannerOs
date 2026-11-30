// Etapas de cobro y lo que se le dice a la familia (v2/cobranza-etapas.js), sin navegador.
import assert from 'node:assert/strict';
import { etapaDeCobro, cargosDelEstado, cargosDeCobranza, avisoParaFamilia, mensajeSegunEtapa, fechaCorta } from '../v2/cobranza-etapas.js';
import { pendientesDe } from '../v2/familias/inicio.js';

let fallos = 0, corridas = 0;
function prueba(nombre, fn) { corridas++; try { fn(); } catch (e) { fallos++; console.error(` - ${nombre}: ${e.message}`); } }
const pesos = (n) => `$${n}`;

const dic = { tipo: 'monthly_fee', periodo: '2026-12-01', vence: '2026-12-05', saldo: 800 };
const nov = { tipo: 'monthly_fee', periodo: '2026-11-01', vence: '2026-11-05', saldo: 800 };
const oct = { tipo: 'monthly_fee', periodo: '2026-10-01', vence: '2026-10-05', saldo: 800 };
const recNov = { tipo: 'late_fee', periodo: '2026-11-01', vence: '2026-11-06', saldo: 100 };

prueba('sin saldo: al día y sin aviso', () => {
  const e = etapaDeCobro([{ ...dic, saldo: 0 }], '2026-12-03');
  assert.equal(e.etapa, 'al_dia');
  assert.equal(avisoParaFamilia(e, 'Jorge'), null);
  assert.equal(mensajeSegunEtapa(e, { club: 'X', tanner: 'Jorge' }), null);
});

prueba('antes del 5: recuerda, evita recargos', () => {
  const e = etapaDeCobro([dic], '2026-12-03');
  assert.equal(e.etapa, 'por_vencer'); assert.equal(e.vence, '2026-12-05'); assert.equal(e.monto, 800);
  const a = avisoParaFamilia(e, 'Jorge', pesos);
  assert.equal(a.titulo, 'Recuerda: el 5 dic es el último día de pago');
  assert.match(a.detalle, /evita recargos/);
  assert.match(mensajeSegunEtapa(e, { club: 'Tannery City FC', tanner: 'Jorge', pesos }), /el 5 dic es el último día de pago de la mensualidad de Jorge en Tannery City FC \(\$800\)\. Pague a tiempo y evite recargos/);
});

prueba('el mero día 5 todavía no está vencido', () => assert.equal(etapaDeCobro([dic], '2026-12-05').etapa, 'por_vencer'));

prueba('después del 5 con recargo: dice cuánto y que se quita al pagar', () => {
  const e = etapaDeCobro([nov, recNov], '2026-11-10');
  assert.equal(e.etapa, 'vencido'); assert.equal(e.recargo, 100); assert.equal(e.monto, 900); assert.equal(e.desde, '2026-11-05');
  const a = avisoParaFamilia(e, 'Jorge', pesos);
  assert.equal(a.titulo, 'Pago vencido de Jorge');
  assert.match(a.detalle, /recargo de \$100 por no pagar a tiempo/);
  assert.match(a.detalle, /se quita en cuanto quede pagado/);
  const m = mensajeSegunEtapa(e, { club: 'Tannery City FC', tanner: 'Jorge', pesos });
  assert.match(m, /vencido desde el 5 nov/); assert.match(m, /recargo de \$100/); assert.match(m, /Saldo: \$900/);
});

prueba('vencido sin recargo (acuerdo, primer mes) no inventa recargo', () => {
  const e = etapaDeCobro([nov], '2026-11-10');
  assert.equal(e.etapa, 'vencido'); assert.equal(e.recargo, 0);
  assert.ok(!/recargo de/.test(avisoParaFamilia(e, 'Jorge', pesos).detalle));
  assert.ok(!/recargo/.test(mensajeSegunEtapa(e, { club: 'C', tanner: 'Jorge', pesos })));
});

prueba('dos mensualidades vencidas: acércate o solicita la baja', () => {
  const e = etapaDeCobro([oct, nov, recNov, dic], '2026-12-10');
  assert.equal(e.etapa, 'dos_meses'); assert.equal(e.meses, 3);
  const a = avisoParaFamilia(e, 'Jorge', pesos);
  assert.equal(a.titulo, 'Jorge lleva 3 meses sin pagar');
  assert.match(a.detalle, /ponerte al corriente o, si lo prefieres, solicitar la baja/);
  assert.match(mensajeSegunEtapa(e, { club: 'C', tanner: 'Jorge', pesos }), /3 meses sin pagar en C .*solicitar la baja/);
});

prueba('un recargo o un pedido no cuentan como mes sin pagar', () => {
  const e = etapaDeCobro([nov, recNov, { tipo: 'order', periodo: '2026-10-01', vence: '2026-10-10', saldo: 500 }], '2026-12-01');
  assert.equal(e.meses, 1); assert.equal(e.etapa, 'vencido');
});

prueba('dos cargos del mismo mes (hermano/academia) son un mes', () => {
  const e = etapaDeCobro([nov, { ...nov, tipo: 'academy_fee' }], '2026-11-20');
  assert.equal(e.meses, 1); assert.equal(e.etapa, 'vencido');
});

prueba('adaptador del estado de cuenta del portal', () => {
  const c = cargosDelEstado({ ledger: [
    { kind: 'charge', subtype: 'monthly_fee', period: '2026-11-01', date: '2026-11-05', charge_balance: 800 },
    { kind: 'payment', subtype: 'billing', amount: -800 },
  ] });
  assert.deepEqual(c, [{ tipo: 'monthly_fee', periodo: '2026-11-01', vence: '2026-11-05', saldo: 800 }]);
  assert.deepEqual(cargosDelEstado(null), []);
});

prueba('adaptador de la cobranza del staff', () => {
  assert.deepEqual(cargosDeCobranza([{ charge_type: 'late_fee', billing_period: '2026-11-01', due_date: null, balance_due: '100' }]),
    [{ tipo: 'late_fee', periodo: '2026-11-01', vence: '2026-11-01', saldo: 100 }]);
});

prueba('nombres de club y Tanner nunca vacíos', () => {
  const m = mensajeSegunEtapa(etapaDeCobro([dic], '2026-12-01'), { club: '', tanner: '' });
  assert.match(m, /de su hijo en el club/);
});

prueba('fecha corta', () => { assert.equal(fechaCorta('2026-12-05'), '5 dic'); assert.equal(fechaCorta(''), ''); });

prueba('el inicio del portal usa la etapa y se va al pagar', () => {
  const P = { id: 'p1', first_name: 'Jorge Alfonso' };
  const st = (saldo) => ({ summary: { balance: saldo }, ledger: [{ kind: 'charge', subtype: 'monthly_fee', period: '2026-11-01', date: '2026-11-05', charge_balance: saldo }] });
  const r = pendientesDe([P], { p1: st(800) }, {}, '2026-11-10', pesos);
  assert.equal(r[0].tipo, 'pago'); assert.equal(r[0].titulo, 'Pago vencido de Jorge'); assert.equal(r[0].monto, 800);
  assert.match(r[0].detalle, /se quita en cuanto quede pagado/);
  assert.equal(pendientesDe([P], { p1: st(0) }, {}, '2026-11-10', pesos).filter((x) => x.tipo === 'pago').length, 0);
});

if (fallos) { console.error(`Etapas de cobro: ${fallos} de ${corridas} pruebas fallaron`); process.exit(1); }
console.log(`Etapas de cobro OK · ${corridas} pruebas: recuerda el 5, recargo, 2 meses y el aviso que se quita al pagar`);
