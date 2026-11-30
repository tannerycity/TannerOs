// Agenda pública del club (agenda/agenda.js), sin navegador.
import assert from 'node:assert/strict';
import { mesDeLaLiga, rangoDelMes, mesVecino, claveMes, tituloMes, seguro, tarjetas, marcasDelMes, etiqueta, diasDelMes } from '../agenda/agenda.js';

let fallos = 0, corridas = 0;
function prueba(nombre, fn) { corridas++; try { fn(); } catch (e) { fallos++; console.error(` - ${nombre}: ${e.message}`); } }
const at = (d, h = 12, m = 0) => new Date(2026, 11, d, h, m).toISOString();

const ITEMS = [
  { source: 'session', startsAt: at(2, 18), title: 'Entrenamiento', location: 'TC Park', family: 'sport' },
  { source: 'match', startsAt: at(5), allDay: true, title: 'Sub-13 · vs Leones', detail: 'Liga · J14', location: 'TC Park', family: 'sport' },
  { source: 'match', startsAt: at(20), allDay: true, title: 'Sub-13 · vs Tigres', detail: 'Liga · Final', family: 'sport' },
  { source: 'event', startsAt: at(19, 17), title: 'Posada', kind: 'event', family: 'community', location: 'Casa Amarilla' },
  { source: 'rule', startsAt: at(5, 9), allDay: true, title: 'Último día de pago', kind: 'payment_deadline', family: 'admin' },
  // Lo que nunca debe salir aunque llegara del servidor:
  { source: 'birthday', startsAt: at(3), title: 'Gilberto Muñoz', family: 'birthday' },
  { source: 'event', startsAt: at(10, 20), title: 'Junta de staff', kind: 'meeting', family: 'internal' },
  { source: 'event', startsAt: at(11), title: 'Cancelado', kind: 'event', family: 'community', status: 'cancelled' },
];

prueba('el mes sale de la liga y si no, el de hoy', () => {
  assert.deepEqual(mesDeLaLiga('?mes=2026-12&club=x'), { year: 2026, month: 12 });
  assert.deepEqual(mesDeLaLiga('?mes=2026-13', new Date(2026, 4, 3)), { year: 2026, month: 5 });
  assert.deepEqual(mesDeLaLiga('?mes=<script>', new Date(2026, 4, 3)), { year: 2026, month: 5 });
  assert.deepEqual(mesDeLaLiga('', new Date(2027, 0, 9)), { year: 2027, month: 1 });
});
prueba('rango, vecinos y títulos', () => {
  const r = rangoDelMes({ year: 2026, month: 12 });
  assert.equal(r.from.getDate(), 1); assert.equal(r.to.getMonth(), 0); assert.equal(r.to.getFullYear(), 2027);
  assert.deepEqual(mesVecino({ year: 2026, month: 12 }, 1), { year: 2027, month: 1 });
  assert.deepEqual(mesVecino({ year: 2026, month: 1 }, -1), { year: 2025, month: 12 });
  assert.equal(claveMes({ year: 2026, month: 3 }), '2026-03');
  assert.equal(tituloMes({ year: 2026, month: 12 }), 'diciembre 2026');
});
prueba('nunca cumpleaños, interno ni cancelado', () => {
  const s = JSON.stringify(seguro(ITEMS));
  assert.ok(!/Gilberto/.test(s)); assert.ok(!/Junta/.test(s)); assert.ok(!/Cancelado/.test(s));
  assert.ok(!JSON.stringify(marcasDelMes(ITEMS)).includes('2026-12-03'));
});
prueba('la lista del mes no repite entrenamientos; el día sí los trae', () => {
  const mes = tarjetas(ITEMS);
  assert.deepEqual(mes.map((t) => t.dia), [5, 5, 19, 20]);
  assert.ok(!mes.some((t) => t.etiqueta === 'Entrenamiento'));
  const d2 = tarjetas(ITEMS, { dia: '2026-12-02' });
  assert.equal(d2.length, 1); assert.equal(d2[0].etiqueta, 'Entrenamiento'); assert.equal(d2[0].hora, '18:00');
});
prueba('la final se distingue y el partido sin hora no inventa una', () => {
  const t = tarjetas(ITEMS);
  const final = t.find((x) => x.dia === 20);
  assert.equal(final.etiqueta, 'Final'); assert.equal(final.final, true); assert.equal(final.hora, '');
  assert.equal(marcasDelMes(ITEMS)['2026-12-20'][0], 'final');
});
prueba('etiquetas por tipo', () => {
  assert.equal(etiqueta({ source: 'event', kind: 'launch' }), 'Lanzamiento');
  assert.equal(etiqueta({ source: 'rule', kind: 'payment_deadline' }), 'Fecha de pago');
  assert.equal(etiqueta({ source: 'match', title: 'x', detail: 'Amistoso' }), 'Amistoso');
});
prueba('el mes en tarjetas: cada día con sus horarios por categoría', () => {
  const extra = [
    { source: 'session', startsAt: at(2, 17), detail: 'Baby Tanner', family: 'sport' },
    { source: 'session', startsAt: at(2, 17), detail: 'T6', family: 'sport' },
    { source: 'session', startsAt: at(2, 17, 30), detail: 'T10', family: 'sport' },
    { source: 'session', startsAt: at(2, 17, 30), detail: 'T10', family: 'sport' },
  ];
  const { offset, dias } = diasDelMes([...ITEMS, ...extra], { year: 2026, month: 12 });
  assert.equal(offset, 1); assert.equal(dias.length, 31);
  assert.equal(dias[0].wd, 'Mar');
  assert.deepEqual(dias[1].entrenos, [{ hora: '17:00', cats: ['Baby Tanner', 'T6'] }, { hora: '17:30', cats: ['T10'] }, { hora: '18:00', cats: ['Entrenamiento'] }]);
  assert.equal(dias[4].partidos[0].etiqueta, 'Partido');
  assert.equal(dias[19].partidos[0].final, true);
  assert.equal(dias[4].fechas[0].titulo, 'Último día de pago');
  assert.equal(dias[18].eventos[0].titulo, 'Posada');
  assert.equal(dias[24].festivo, 'Navidad'); assert.equal(dias[24].vacio, true);
  const todo = JSON.stringify(dias);
  assert.ok(!/Gilberto|Junta|Cancelado/.test(todo));
});
prueba('día sin entrenamiento: motivo y categorías, no cuenta como evento ni como vacío', () => {
  const at = (d) => new Date(2026, 11, d, 12).toISOString();
  const { dias } = diasDelMes([
    { source: 'sin_entreno', startsAt: at(24), title: 'Nochebuena', detail: 'T10 · T12', family: 'closed', allDay: true },
    { source: 'sin_entreno', startsAt: at(31), title: 'Fin de año', detail: null, family: 'closed', allDay: true },
  ], { year: 2026, month: 12 });
  assert.deepEqual(dias[23].cierres, [{ motivo: 'Nochebuena', cats: 'T10 · T12' }]);
  assert.equal(dias[23].eventos.length, 0); assert.equal(dias[23].vacio, false);
  assert.deepEqual(dias[30].cierres, [{ motivo: 'Fin de año', cats: '' }]);
});
prueba('datos raros no truenan', () => {
  assert.deepEqual(tarjetas(null), []); assert.deepEqual(marcasDelMes(undefined), {});
  assert.deepEqual(tarjetas([{ source: 'event', startsAt: 'no-fecha' }]), []);
});

if (fallos) { console.error(`Agenda pública: ${fallos} de ${corridas} pruebas fallaron`); process.exit(1); }
console.log(`Agenda pública OK · ${corridas} pruebas: nunca cumpleaños ni lo interno, mes de la liga y entrenamientos sin repetir`);
