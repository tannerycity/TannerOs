/* Por cobrar (v2/dinero/por-cobrar.js) y Cómo entra el dinero
 * (comoEntra en v2/dinero/indicadores.js), sin navegador.
 *
 * Presidencia (18/12/2026): "el que va a cobrar nomás va a ver: debe este y
 * este, tanto"; "las bajas con saldo, que quede como un histórico: cuando te
 * fuiste debías tanto, y que lo pueda ajustar".
 *
 * VALORES FRONTERA (3 puntos)
 *   · Vence hoy-1 / hoy / hoy+1 → vencido / por vencer / por vencer.
 *   · Saldo 0.00 / 0.01 → no sale / sí sale (centavo exacto).
 *   · 1 / 2 / 3 meses vencidos → vencido / 2 meses / 2 meses.
 *   · Hermanos: 1 / 2 Tanners con el mismo teléfono; teléfono de 9 / 10 dígitos.
 *   · Paquete familiar: 1 / 2 hermanos debiendo → no se junta / un renglón.
 * CUADRE
 *   · total = suma de tarjetas activas = suma de grupos (sin bajas).
 *   · Las bajas nunca suman a "nos deben".
 *   · comoEntra: % suman 100 y la suma por método = ingreso del mes.
 */
import assert from 'node:assert/strict';
import { porCobrar, filtra } from '../v2/dinero/por-cobrar.js';
import { comoEntra, metodoDe } from '../v2/dinero/indicadores.js';

let fallos = 0, corridas = 0;
function prueba(nombre, fn) { corridas++; try { fn(); } catch (e) { fallos++; console.error(` - ${nombre}: ${e.message}`); } }

const hoy = '2026-12-18';
let n = 0;
const cargo = (o) => ({
  charge_id: 'c' + (++n), player_id: o.id || 'p1', player_name: o.nombre || 'Ana', player_status: o.status || 'active',
  charge_type: o.tipo || 'monthly_fee', concept: o.concepto || 'Mensualidad', billing_period: o.periodo || o.vence || '2026-12-01',
  due_date: o.vence || '2026-12-05', payer_type: o.pagador || 'guardian', balance_due: o.saldo ?? 1200,
});
const unico = (rows, opc) => porCobrar(rows, hoy, opc).activos[0];

// ── Vencimiento: hoy-1 / hoy / hoy+1 ─────────────────────────────────────
prueba('vence ayer (hoy-1) → vencido', () => assert.equal(unico([cargo({ vence: '2026-12-17' })]).etapa, 'vencido'));
prueba('vence hoy → todavía por vencer', () => assert.equal(unico([cargo({ vence: '2026-12-18' })]).etapa, 'por_vencer'));
prueba('vence mañana (hoy+1) → por vencer', () => assert.equal(unico([cargo({ vence: '2026-12-19' })]).etapa, 'por_vencer'));

// ── Saldo: 0.00 / 0.01 / negativo ────────────────────────────────────────
prueba('saldo $0.00 → no aparece', () => assert.equal(porCobrar([cargo({ saldo: 0 })], hoy).tanners, 0));
prueba('saldo $0.01 → sí aparece, por un centavo exacto', () => {
  const r = porCobrar([cargo({ saldo: 0.01 })], hoy);
  assert.equal(r.tanners, 1); assert.equal(r.total, 0.01);
});
prueba('saldo $0.004 (redondea a 0) → no aparece', () => assert.equal(porCobrar([cargo({ saldo: 0.004 })], hoy).tanners, 0));
prueba('saldo negativo → no aparece', () => assert.equal(porCobrar([cargo({ saldo: -50 })], hoy).tanners, 0));

// ── Meses vencidos: 1 / 2 / 3 ────────────────────────────────────────────
const meses = (k) => ['2026-09', '2026-10', '2026-11'].slice(0, k).map((m) => cargo({ periodo: m + '-01', vence: m + '-05' }));
prueba('1 mes vencido → vencido', () => assert.equal(unico(meses(1)).etapa, 'vencido'));
prueba('2 meses vencidos → 2 meses o más', () => { const t = unico(meses(2)); assert.equal(t.etapa, 'dos_meses'); assert.equal(t.meses, 2); });
prueba('3 meses vencidos → 2 meses o más, dice 3', () => { const t = unico(meses(3)); assert.equal(t.etapa, 'dos_meses'); assert.match(t.frase, /3 meses/); });
prueba('recargo suma y la frase lo dice', () => {
  const t = unico([cargo({ vence: '2026-12-05' }), cargo({ tipo: 'late_fee', concepto: 'Recargo', saldo: 100, vence: '2026-12-06' })]);
  assert.equal(t.monto, 1300); assert.equal(t.recargo, 100); assert.match(t.frase, /recargo/);
});

// ── Bajas: histórico, nunca suman ────────────────────────────────────────
prueba('baja con saldo → va a bajas y NO suma a nos deben', () => {
  const r = porCobrar([cargo({ id: 'a', saldo: 500 }), cargo({ id: 'b', nombre: 'Beto', status: 'inactive', saldo: 2200 })], hoy);
  assert.equal(r.total, 500); assert.equal(r.tanners, 1);
  assert.equal(r.bajas.length, 1); assert.equal(r.grupos.bajas.monto, 2200);
  assert.match(r.bajas[0].frase, /se fue debiendo \$2,200\.00/);
  assert.match(r.bajas[0].frase, /Presidencia/);
});
prueba('chip Todos no muestra bajas; chip Bajas sólo bajas', () => {
  const r = porCobrar([cargo({ id: 'a' }), cargo({ id: 'b', nombre: 'Beto', status: 'withdrawn' })], hoy);
  assert.deepEqual(filtra(r, 'todos').map((t) => t.nombre), ['Ana']);
  assert.deepEqual(filtra(r, 'bajas').map((t) => t.nombre), ['Beto']);
});

// ── Quién paga ──────────────────────────────────────────────────────────
prueba('lo que paga alguien más (patrocinador) no se le cobra a la familia', () => {
  const r = porCobrar([cargo({ saldo: 650 }), cargo({ pagador: 'sponsor', saldo: 550 })], hoy);
  assert.equal(r.total, 650); assert.equal(r.otroPaga, 550);
});

// ── Hermanos por teléfono ────────────────────────────────────────────────
prueba('2 Tanners con el mismo teléfono → familia junta', () => {
  const r = porCobrar([cargo({ id: 'a', nombre: 'Ana', saldo: 3500 }), cargo({ id: 'b', nombre: 'Beto', saldo: 1100 })], hoy,
    { telefonos: { a: '+52 33 1234 5678', b: '3312345678' } });
  assert.equal(r.activos[0].familia.monto, 4600); assert.equal(r.familias, 1); assert.equal(r.tanners, 2);
});
prueba('1 Tanner por teléfono → sin familia', () => {
  const r = porCobrar([cargo({ id: 'a' }), cargo({ id: 'b', nombre: 'Beto' })], hoy, { telefonos: { a: '3312345678', b: '3399999999' } });
  assert.equal(r.activos[0].familia, undefined); assert.equal(r.familias, 2);
});
prueba('teléfono de 9 dígitos no junta (no se adivina)', () => {
  const r = porCobrar([cargo({ id: 'a' }), cargo({ id: 'b', nombre: 'Beto' })], hoy, { telefonos: { a: '331234567', b: '331234567' } });
  assert.equal(r.familias, 2);
});

// ── Avisos para no cobrar dos veces ──────────────────────────────────────
prueba('transferencia en revisión → la tarjeta lo avisa', () => {
  const t = unico([cargo({ id: 'a' })], { porConciliar: [{ playerId: 'a', status: 'pending', amount: 1200 }, { playerId: 'a', status: 'approved', amount: 99 }] });
  assert.equal(t.enRevision, 1200);
});
prueba('saldo a favor → la tarjeta lo avisa', () => assert.equal(unico([cargo({ id: 'a' })], { saldosAFavor: [{ player_id: 'a', held_credit: 300 }] }).aFavor, 300));

// ── Orden y búsqueda ─────────────────────────────────────────────────────
prueba('de la deuda más grande a la más chica; empate por nombre', () => {
  const r = porCobrar([cargo({ id: 'a', nombre: 'Zoe', saldo: 600 }), cargo({ id: 'b', nombre: 'Ana', saldo: 600 }), cargo({ id: 'c', nombre: 'Luis', saldo: 3500 })], hoy);
  assert.deepEqual(r.activos.map((t) => t.nombre), ['Luis', 'Ana', 'Zoe']);
});
prueba('buscar sin acentos ni mayúsculas', () => {
  const r = porCobrar([cargo({ id: 'a', nombre: 'Íker Pérez' }), cargo({ id: 'b', nombre: 'Ana' })], hoy);
  assert.deepEqual(filtra(r, 'todos', 'iker per').map((t) => t.nombre), ['Íker Pérez']);
});

// ── Cuadre ───────────────────────────────────────────────────────────────
prueba('total = suma de tarjetas = suma de grupos, al centavo', () => {
  const rows = [cargo({ id: 'a', saldo: 0.1 }), cargo({ id: 'b', nombre: 'B', saldo: 0.2, vence: '2026-12-30' }), ...meses(2).map((x) => ({ ...x, player_id: 'c', player_name: 'C', balance_due: 333.33 })), cargo({ id: 'd', nombre: 'D', status: 'inactive', saldo: 9 })];
  const r = porCobrar(rows, hoy);
  const cent = (v) => Math.round(v * 100);
  assert.equal(cent(r.total), r.activos.reduce((s, t) => s + cent(t.monto), 0));
  assert.equal(cent(r.total), cent(r.grupos.dos_meses.monto) + cent(r.grupos.vencido.monto) + cent(r.grupos.por_vencer.monto));
  assert.equal(r.total, 666.96);
  assert.equal(cent(r.urge), cent(r.total) - cent(r.grupos.por_vencer.monto));
});
prueba('sin datos → nadie debe, sin errores', () => {
  const r = porCobrar(null, hoy);
  assert.equal(r.total, 0); assert.equal(r.frase, 'Nadie debe. Todo al corriente.');
});

// ── Cómo entra el dinero ─────────────────────────────────────────────────
prueba('nombres de método se agrupan bien', () => {
  assert.equal(metodoDe('Efectivo'), 'efectivo'); assert.equal(metodoDe('Transferencia SPEI'), 'transferencia');
  assert.equal(metodoDe('Tarjeta'), 'tarjeta'); assert.equal(metodoDe('Mercado Pago'), 'en_linea');
  assert.equal(metodoDe('En línea'), 'en_linea'); assert.equal(metodoDe(''), 'otro');
});
prueba('cómo entra: % suman 100 y cuadra con el ingreso del mes', () => {
  const r = comoEntra([{ method: 'Transferencia', amount: 13600 }, { method: 'Efectivo', amount: 6450 }, { method: 'Tarjeta', amount: 2750 }, { method: 'Mercado Pago', amount: 1450 }], 24250);
  assert.equal(r.total, 24250); assert.equal(r.cuadra, true);
  assert.equal(r.metodos.reduce((s, m) => s + (m.pct || 0), 0), 100);
  assert.match(r.frase, /transferencia/);
});
prueba('cómo entra: ingreso del mes ±$0.01 → no cuadra', () => {
  const items = [{ method: 'Efectivo', amount: 100 }];
  assert.equal(comoEntra(items, 99.99).cuadra, false);
  assert.equal(comoEntra(items, 100).cuadra, true);
  assert.equal(comoEntra(items, 100.01).cuadra, false);
});
prueba('cómo entra: vacío → sin NaN y frase clara', () => {
  const r = comoEntra([], 0);
  assert.equal(r.total, 0); assert.equal(r.cuadra, true); assert.match(r.frase, /todavía no entra/);
  assert.ok(r.metodos.every((m) => m.pct === null));
});

// ── Paquete familiar (h159): un renglón por familia ──────────────────────
const ibarra = [
  cargo({ id: 'adan', nombre: 'Adan Ibarra', vence: '2026-11-05', periodo: '2026-11-01', saldo: 900 }),
  cargo({ id: 'adan', nombre: 'Adan Ibarra', vence: '2026-12-05', saldo: 900 }),
  cargo({ id: 'emi', nombre: 'Emilio Ibarra', vence: '2026-12-19', saldo: 500 }),
  cargo({ id: 'otro', nombre: 'Beto Ruiz', vence: '2026-12-17', saldo: 800 }),
];
const fam = [{ id: 'f1', name: 'Familia Ibarra Acevedo', members: ['adan', 'emi'] }];
prueba('familia: los dos hermanos salen en un solo renglón con la suma', () => {
  const r = porCobrar(ibarra, hoy, { familias: fam });
  const f = r.activos.find((t) => t.esFamilia);
  assert.equal(r.activos.length, 2);
  assert.equal(f.nombre, 'Familia Ibarra Acevedo');
  assert.equal(f.monto, 2300);
  assert.deepEqual(f.tanners, ['Adan Ibarra', 'Emilio Ibarra']);
  assert.deepEqual(f.ids, ['adan', 'emi']);
  assert.equal(f.cargos.length, 3);
  assert.match(f.cargos[0].concepto, /^Adan · /);
});
prueba('familia: manda la etapa del más atrasado (2 meses aunque el menor esté por vencer)', () => {
  const f = porCobrar(ibarra, hoy, { familias: fam }).activos.find((t) => t.esFamilia);
  assert.equal(f.etapa, 'dos_meses');
});
prueba('familia: el total y los Tanners no cambian al juntarlos', () => {
  const sin = porCobrar(ibarra, hoy), con = porCobrar(ibarra, hoy, { familias: fam });
  assert.equal(con.total, sin.total);
  assert.equal(con.tanners, 3);
  assert.equal(con.grupos.dos_meses.cuantos + con.grupos.vencido.cuantos + con.grupos.por_vencer.cuantos, 3);
  assert.equal(con.familias, 2);
});
prueba('familia: con un solo hermano debiendo no se junta nada', () => {
  const r = porCobrar(ibarra.filter((x) => x.player_id !== 'emi'), hoy, { familias: fam });
  assert.ok(!r.activos.some((t) => t.esFamilia));
  assert.equal(r.activos.find((t) => t.id === 'adan').nombre, 'Adan Ibarra');
});
prueba('familia: se encuentra por el nombre de cualquiera de sus niños', () => {
  const r = porCobrar(ibarra, hoy, { familias: fam });
  assert.equal(filtra(r, 'todos', 'emilio').length, 1);
  assert.equal(filtra(r, 'todos', 'ibarra acevedo').length, 1);
  assert.equal(filtra(r, 'todos', 'beto').length, 1);
});

if (fallos) { console.error(`qa-dinero-por-cobrar: ${fallos} de ${corridas} pruebas fallaron`); process.exit(1); }
console.log(`qa-dinero-por-cobrar: ${corridas} pruebas OK`);
