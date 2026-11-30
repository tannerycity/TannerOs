// Póster del mes (v2/calendario/poster.js), sin navegador.
import assert from 'node:assert/strict';
import { posterData, posterSize } from '../v2/calendario/poster.js';

let fallos = 0, corridas = 0;
function prueba(nombre, fn) { corridas++; try { fn(); } catch (e) { fallos++; console.error(` - ${nombre}: ${e.message}`); } }

// Fechas locales: el póster pinta lo que ve el navegador del club.
const at = (d, h = 12, m = 0) => new Date(2026, 11, d, h, m).toISOString();
const DIC = { year: 2026, month: 12 };
const ITEMS = [
  { source: 'session', startsAt: at(2, 18), location: 'TC Park', family: 'sport' },
  { source: 'session', startsAt: at(4, 18), location: 'TC Park', family: 'sport' },
  { source: 'session', startsAt: at(7, 18), location: 'TC Park', family: 'sport' },
  { source: 'session', startsAt: at(9, 19, 30), location: 'Cancha 2', family: 'sport' },
  { source: 'match', startsAt: at(5), allDay: true, title: 'Sub-13 · vs Leones', detail: 'Liga · J14', location: 'TC Park', family: 'sport' },
  { source: 'match', startsAt: at(12), allDay: true, title: 'Sub-13 · vs Pumas', detail: 'Liga · Semifinal', family: 'sport' },
  { source: 'match', startsAt: at(20), allDay: true, title: 'Sub-13 · vs Tigres', detail: 'Liga · Final', family: 'sport' },
  { source: 'match', startsAt: at(9), allDay: true, title: 'Sub-11 · vs Halcones', detail: 'Amistoso', family: 'sport' },
  { source: 'event', startsAt: at(19, 17), title: 'Posada Tanner', kind: 'event', family: 'community', location: 'Casa Amarilla' },
  { source: 'event', startsAt: at(15, 10), title: 'Lanzamiento jersey 2027', kind: 'launch', family: 'store' },
  { source: 'event', startsAt: at(10, 20), title: 'Junta de staff', kind: 'meeting', family: 'internal' },
  { source: 'event', startsAt: at(11, 20), title: 'Torneo cancelado', kind: 'tournament', family: 'sport', status: 'cancelled' },
  { source: 'birthday', startsAt: at(3), allDay: true, title: 'Gilberto Muñoz', family: 'birthday' },
  { source: 'rule', startsAt: at(5, 9), allDay: true, title: 'Último día de pago', kind: 'payment_deadline', family: 'admin' },
  { source: 'rule', startsAt: at(18, 9), allDay: true, title: 'Último día de reinscripción', kind: 'reenrollment', family: 'admin' },
  { source: 'match', startsAt: new Date(2027, 0, 3, 12).toISOString(), allDay: true, title: 'Enero', family: 'sport' },
];

const d = posterData(ITEMS, DIC);
const todo = JSON.stringify(d);

prueba('título y año del mes', () => { assert.equal(d.title, 'DICIEMBRE'); assert.equal(d.year, 2026); });
prueba('nunca salen cumpleaños', () => assert.ok(!/GILBERTO|Gilberto/.test(todo)));
prueba('nunca sale lo interno ni lo cancelado', () => { assert.ok(!/JUNTA/.test(todo)); assert.ok(!/CANCELADO/.test(todo)); });
prueba('solo el mes pedido', () => assert.ok(!/ENERO"/.test(JSON.stringify(d.rows)) && !d.rows.some((r) => r.title === 'ENERO')));
prueba('los entrenamientos se resumen, no se listan', () => {
  assert.equal(d.rows.filter((r) => r.chip === 'ENTRENAMIENTO').length, 0);
  assert.equal(d.training.days, 'LUN · MIÉ · VIE');
  assert.equal(d.training.time, '18:00');
  assert.equal(d.training.place, 'TC Park');
});
prueba('partidos, eventos y tienda en orden de fecha', () => {
  assert.deepEqual(d.rows.map((r) => r.day), ['05', '09', '12', '15', '19', '20']);
});
prueba('el partido se pinta según su fase', () => {
  const byDay = Object.fromEntries(d.rows.map((r) => [r.day, r]));
  assert.equal(byDay['05'].chip, 'PARTIDO');
  assert.equal(byDay['09'].chip, 'AMISTOSO');
  assert.equal(byDay['12'].chip, 'SEMIFINAL');
  assert.equal(byDay['20'].chip, 'FINAL');
  assert.equal(byDay['20'].tone, 'final');
});
prueba('el día de la semana es el correcto (1/12/2026 es martes)', () => {
  assert.equal(d.rows.find((r) => r.day === '05').wd, 'SÁB');
  assert.equal(d.rows.find((r) => r.day === '20').wd, 'DOM');
});
prueba('evento con hora; partido sin hora no inventa una', () => {
  assert.equal(d.rows.find((r) => r.day === '19').time, '17:00');
  assert.equal(d.rows.find((r) => r.day === '05').time, '');
});
prueba('la tienda sale como lanzamiento', () => assert.equal(d.rows.find((r) => r.day === '15').chip, 'LANZAMIENTO'));
prueba('pagos y reinscripción van a fechas importantes, no a la lista', () => {
  assert.deepEqual(d.keyDates, [
    { label: 'Último día de pago', date: 'SÁB 5 DIC' },
    { label: 'Último día de reinscripción', date: 'VIE 18 DIC' },
  ]);
  assert.ok(!d.rows.some((r) => /PAGO|REINSCRIP/.test(r.title)));
});
prueba('todos los días del mes, cada uno con lo suyo', () => {
  assert.equal(d.days.length, 31); assert.equal(d.offset, 1); // 1/12/2026 es martes
  const dia = (n) => d.days[n - 1];
  assert.equal(dia(2).trainings[0].time, '18:00');
  assert.equal(dia(9).trainings.map((t) => t.time).join(), '19:30');
  assert.equal(dia(5).matches[0].chip, 'PARTIDO');
  assert.equal(dia(20).matches[0].final, true);
  assert.equal(dia(5).admin[0].title, 'ÚLTIMO DÍA DE PAGO');
  assert.equal(dia(19).events[0].title, 'POSADA TANNER');
  assert.equal(dia(15).events[0].store, true);
  assert.equal(dia(25).holiday, 'NAVIDAD');
  assert.equal(dia(26).empty, true);
  assert.ok(!JSON.stringify(d.days).includes('GILBERTO') && !JSON.stringify(d.days).includes('JUNTA'));
});
prueba('entrenamientos del mismo día y hora se juntan por categoría', () => {
  const x = posterData([
    { source: 'session', startsAt: at(2, 17), detail: 'T10', family: 'sport' },
    { source: 'session', startsAt: at(2, 17), detail: 'T12', family: 'sport' },
    { source: 'session', startsAt: at(2, 17, 30), detail: 'Baby Tanner', family: 'sport' },
  ], DIC).days[1].trainings;
  assert.deepEqual(x, [{ time: '17:00', cats: ['T10', 'T12'] }, { time: '17:30', cats: ['BABY'] }]);
});
prueba('mes vacío no truena', () => {
  const v = posterData([], DIC);
  assert.deepEqual(v.rows, []); assert.equal(v.training, null); assert.deepEqual(v.keyDates, []);
  assert.deepEqual(posterData(null, DIC).rows, []);
});
prueba('formatos de post e historia', () => {
  assert.deepEqual(posterSize('post'), { w: 1080, h: 1350 });
  assert.deepEqual(posterSize('story'), { w: 1080, h: 1920 });
  assert.deepEqual(posterSize('otro'), { w: 1080, h: 1350 });
});

if (fallos) { console.error(`Póster del mes: ${fallos} de ${corridas} pruebas fallaron`); process.exit(1); }
console.log(`Póster del mes OK · ${corridas} pruebas: sin cumpleaños, sin lo interno, entrenamientos resumidos y fechas importantes`);
