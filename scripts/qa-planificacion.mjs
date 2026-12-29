// Planificación anual (v2/marketing/planificacion/plan.js): la lógica de la
// pantalla del roadmap, sin navegador. Fechas de calendario sin zona horaria.
import assert from 'node:assert/strict';
import { diaSemana, textoFecha, textoRango, avisoDelDia, porMes, proximos, pendientes, leeCarga, aGuardar, anoInicial, grupoDe, sumaDias, esFecha } from '../v2/marketing/planificacion/plan.js';

let fallos = 0, corridas = 0;
function prueba(nombre, fn) { corridas++; try { fn(); } catch (e) { fallos++; console.error(` - ${nombre}: ${e.message}`); } }
const E = (id, date, extra = {}) => ({ id, title: id, date, type: 'institutional', categoryIds: [], status: 'scheduled', visibility: 'staff', prepStatus: 'sin_iniciar', ...extra });
const DATOS = { year: 2027, events: [
  E('copa', '2027-10-13', { type: 'anniversary', planDeadline: '2027-09-08' }),
  E('nino', '2027-04-28', { planDeadline: '2027-03-17' }),
  E('verano', '2027-07-12', { type: 'summer_camp', endDate: '2027-08-06', planDeadline: '2027-06-09' }),
  E('eval', '2027-02-02', { type: 'evaluation', endDate: '2027-02-04', planDeadline: '2027-01-04', prepStatus: 'aprobado' }),
  E('cancelado', '2027-03-03', { status: 'cancelled', planDeadline: '2027-02-01' })
], suspensions: [
  { date: '2027-03-22', reason: 'Semana Santa', allClub: true }, { date: '2027-03-25', reason: 'Semana Santa', allClub: true },
  { date: '2027-02-01', reason: 'Constitución', allClub: false, category: 'T10' }, { date: '2027-02-01', reason: 'Constitución', allClub: false, category: 'T12' }
], tasks: [
  { id: 't1', title: 'Roadmap enero', status: 'todo', dueDate: '2027-01-31', checklist: [{ text: 'a', done: true }, { text: 'b', done: false }] },
  { id: 't2', title: 'Viejo', status: 'todo', dueDate: '2026-12-01', checklist: [] },
  { id: 't3', title: 'Hecho', status: 'done', dueDate: '2027-01-10', checklist: [] }
] };

prueba('[fechas] día de la semana sin zona horaria (criterio 12)', () => {
  assert.equal(diaSemana('2027-10-13'), 3); assert.equal(diaSemana('2027-04-28'), 3); assert.equal(diaSemana('2027-07-01'), 4);
  assert.equal(diaSemana('2027-12-24'), 5); assert.equal(diaSemana('2028-01-01'), 6); assert.equal(diaSemana('2027-11-02'), 2);
  assert.equal(textoFecha('2027-10-13'), 'mié 13 oct'); assert.equal(textoRango('2027-02-02', '2027-02-04'), '2–4 feb');
  assert.equal(textoRango('2027-07-12', '2027-08-06'), '12 jul – 6 ago'); assert.equal(sumaDias('2027-12-31', 1), '2028-01-01');
  assert.ok(!esFecha('2027-02-30') && esFecha('2028-02-29'));
});
prueba('[regla] evento general en jueves/viernes/fin avisa; miércoles no; por categoría no', () => {
  assert.equal(avisoDelDia(E('x', '2027-10-13')), '');
  assert.match(avisoDelDia(E('x', '2027-10-14')), /jueves.*Baby/);
  assert.match(avisoDelDia(E('x', '2027-10-16')), /sábado/);
  assert.equal(avisoDelDia(E('x', '2027-10-14', { categoryIds: ['c1'] })), '');
  assert.equal(avisoDelDia(E('x', '2027-10-14', { type: 'evaluation' })), '');
});
prueba('[año] cada cosa en su mes; suspensiones juntas por motivo y día', () => {
  const m = porMes(DATOS);
  assert.deepEqual(m[9].items.map((x) => x.e?.id), ['copa']);
  assert.equal(m[2].items.filter((x) => x.k === 'suspension').length, 2);
  const feb = m[1].items.find((x) => x.k === 'suspension');
  assert.deepEqual(feb.s.categorias, ['T10', 'T12']);
  assert.equal(m[1].items[0].k, 'suspension', 'la suspensión del 1 de feb va antes que la evaluación del 2');
});
prueba('[próximos] este mes, 60 días y atrasado; lo aprobado y lo cancelado no estorban', () => {
  const p = proximos(DATOS, '2027-03-20');
  assert.deepEqual(p.esteMes.map((e) => e.id), []);
  assert.deepEqual(p.preparar.map((e) => e.id), ['nino'], 'Día del Niño (28 abr); el curso (límite 9 jun) queda fuera de 60 días');
  assert.deepEqual(proximos(DATOS, '2027-04-20').preparar.map((e) => e.id), ['nino', 'verano']);
  assert.deepEqual(p.atrasados.map((e) => e.id), ['nino'], 'su fecha límite (17 mar) ya pasó');
  assert.ok(!p.atrasados.some((e) => e.id === 'cancelado'));
  const j = proximos(DATOS, '2027-07-20');
  assert.deepEqual(j.esteMes.map((e) => e.id), ['verano'], 'el curso de varios días cuenta en julio');
  assert.ok(!proximos(DATOS, '2027-01-10').atrasados.some((e) => e.id === 'eval'), 'aprobado no es atrasado');
});
prueba('[pendientes] atrasados, este mes, después y hechos', () => {
  const p = pendientes(DATOS, '2027-01-15');
  assert.deepEqual(p.atrasados.map((t) => t.id), ['t2']); assert.deepEqual(p.esteMes.map((t) => t.id), ['t1']);
  assert.deepEqual(p.hechas.map((t) => t.id), ['t3']);
});
prueba('[carga] formatos, rangos, tipos y errores con vista previa', () => {
  const f = leeCarga('2027-04-28 Día del Niño\n28/04 Torneo relámpago | deportiva\n2027-07-12 a 2027-08-06 Curso de verano | campaña\n31/02/2027 Malo\nhola', 2027);
  assert.equal(f.length, 5);
  assert.deepEqual([f[0].date, f[0].title, f[0].type, f[0].ok], ['2027-04-28', 'Día del Niño', 'institutional', true]);
  assert.deepEqual([f[1].date, f[1].type], ['2027-04-28', 'tournament']);
  assert.deepEqual([f[2].endDate, f[2].type], ['2027-08-06', 'campaign']);
  assert.ok(!f[3].ok && /no existe/.test(f[3].error)); assert.ok(!f[4].ok);
});
prueba('[carga] lo que ya existe o se repite no se vuelve a cargar (criterio 10)', () => {
  const f = leeCarga('2027-10-13 copa\n2027-05-05 Nuevo\n2027-05-05 nuevo', 2027, DATOS.events);
  assert.deepEqual(f.map((x) => x.ok), [false, true, false]); assert.ok(f[0].dup && f[2].dup);
});
prueba('[carga] avisa del jueves pero deja cargar', () => {
  const [f] = leeCarga('2027-10-14 Kermés', 2027); assert.ok(f.ok && /jueves/.test(f.aviso));
});
prueba('[guardar] sin hora no se inventa: va vacía; fin igual al inicio se quita', () => {
  const g = aGuardar({ title: ' Copa ', date: '2027-10-13', endDate: '2027-10-13', time: '', allDay: false, categoryIds: ['c1'] });
  assert.equal(g.time, ''); assert.equal(g.endDate, ''); assert.equal(g.title, 'Copa'); assert.equal(g.allDay, false);
  assert.equal(aGuardar({ title: 'x', date: '2027-01-01', time: '18:00', allDay: true }).allDay, false);
});
prueba('[año inicial] en diciembre se abre el año que viene', () => {
  assert.equal(anoInicial('2026-12-29'), 2027); assert.equal(anoInicial('2027-03-01'), 2027);
});
prueba('[tipos] los siete tipos del roadmap caen en su grupo', () => {
  assert.deepEqual(['institutional', 'tournament', 'evaluation', 'campaign', 'meeting'].map(grupoDe), ['evento', 'deportiva', 'evaluacion', 'campana', 'interna']);
});

if (fallos) { console.error(`Planificación anual: ${fallos} de ${corridas} pruebas fallaron`); process.exit(1); }
console.log(`Planificación anual OK · ${corridas} pruebas: fechas, regla del miércoles, año, próximos, pendientes y carga múltiple`);
