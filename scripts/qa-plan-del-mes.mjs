// Plan del mes (v2/calendario/plan-logica.js), sin navegador.
import assert from 'node:assert/strict';
import { festivosMX, diasDelPlan, revisionAntesDePublicar, plazo, nombreMes, mesesParaPlanear } from '../v2/calendario/plan-logica.js';

let fallos = 0, corridas = 0;
function prueba(nombre, fn) { corridas++; try { fn(); } catch (e) { fallos++; console.error(` - ${nombre}: ${e.message}`); } }

const T10 = 'c-t10', T12 = 'c-t12';
const PLAN = {
  month: '2026-12-01', status: 'draft', deadline: '2026-11-24', canPlan: true,
  categories: [{ id: T10, name: 'T10' }, { id: T12, name: 'T12' }],
  sessions: [
    { categoryId: T10, date: '2026-12-01', start: '17:00', end: '18:30', slotId: 's1', origin: 'horario' },
    { categoryId: T12, date: '2026-12-01', start: '17:00', end: '18:30', slotId: 's2', origin: 'horario' },
    { categoryId: T10, date: '2026-12-02', start: '17:30', end: '19:00', slotId: 's3', origin: 'horario_con_cambio' },
    { categoryId: T10, date: '2026-12-24', start: '17:00', end: '18:30', slotId: 's4', origin: 'horario' },
    { categoryId: T12, date: '2026-12-24', start: '17:00', end: '18:30', slotId: 's5', origin: 'horario' },
  ],
  exceptions: [
    { id: 'x1', date: '2026-12-08', kind: 'cancelacion', categoryId: T12, reason: 'Cancha ocupada' },
    { id: 'x2', date: '2026-12-25', kind: 'cancelacion', categoryId: null, reason: 'Navidad' },
    { id: 'x3', date: '2026-12-10', kind: 'partido', categoryId: T10, replacesSession: true, reason: 'Partido vs Leones' },
    { id: 'x4', date: '2026-12-02', kind: 'cambio_hora', categoryId: T10, reason: 'Clima' },
  ],
  matches: [{ id: 'm1', date: '2026-12-10', category: 'T10', opponent: 'Leones' }, { id: 'm2', date: '2026-12-12', category: 'T12', opponent: 'Pumas' }],
  events: [{ id: 'e1', date: '2026-12-19', title: 'Posada', time: '17:00' }],
};

prueba('festivos de México: fijos y móviles bien calculados', () => {
  const f26 = Object.fromEntries(festivosMX(2026).map((x) => [x.name, x.date]));
  assert.equal(f26['Navidad'], '2026-12-25');
  assert.equal(f26['Día de la Constitución'], '2026-02-02');      // primer lunes de febrero
  assert.equal(f26['Natalicio de Benito Juárez'], '2026-03-16');  // tercer lunes de marzo
  assert.equal(f26['Día de la Revolución'], '2026-11-16');        // tercer lunes de noviembre
  assert.equal(f26['Viernes Santo'], '2026-04-03');               // Pascua 2026: 5 de abril
  assert.equal(f26['Jueves Santo'], '2026-04-02');
  const f27 = Object.fromEntries(festivosMX(2027).map((x) => [x.name, x.date]));
  assert.equal(f27['Viernes Santo'], '2027-03-26');               // Pascua 2027: 28 de marzo
  assert.equal(f27['Día de la Constitución'], '2027-02-01');
  assert.ok(festivosMX(2026).find((x) => x.name === 'Navidad').oficial);
  assert.ok(!festivosMX(2026).find((x) => x.name === 'Nochebuena').oficial);
});

const dias = diasDelPlan(PLAN);
const dia = (n) => dias[n - 1];

prueba('el mes completo, con el día de la semana correcto', () => {
  assert.equal(dias.length, 31);
  assert.equal(dia(1).dow, 1); // 1/12/2026 es martes (0 = lunes)
  assert.equal(dia(1).sesiones.length, 2);
});
prueba('los cambios de hora se marcan', () => assert.equal(dia(2).sesiones[0].cambiada, true));
prueba('lo quitado trae su motivo; sin categoría es todo el club y cierra el día', () => {
  assert.deepEqual(dia(8).quitadas.map((x) => [x.categoria, x.reason]), [['T12', 'Cancha ocupada']]);
  assert.equal(dia(8).cerrado, false);
  assert.equal(dia(25).quitadas[0].categoria, 'Todo el club');
  assert.equal(dia(25).cerrado, true);
  const viejo = diasDelPlan({ ...PLAN, sessions: [...PLAN.sessions, { categoryId: T10, date: '2026-12-25', start: '17:00', end: '18:30', slotId: 's9', origin: 'horario' }] });
  assert.equal(viejo[24].sesiones.length, 0);
});
prueba('un partido que reemplaza cuenta como quitado; un cambio de hora no', () => {
  assert.equal(dia(10).quitadas.length, 1);
  assert.equal(dia(2).quitadas.length, 0);
  assert.equal(dia(10).partidos.length, 1);
});
prueba('festivos marcados en su día', () => { assert.equal(dia(25).festivo.name, 'Navidad'); assert.equal(dia(24).festivo.name, 'Nochebuena'); assert.equal(dia(3).festivo, null); });
prueba('filtrar por categoría', () => {
  const t12 = diasDelPlan(PLAN, { categoria: T12 });
  assert.equal(t12[0].sesiones.length, 1);
  assert.equal(t12[9].quitadas.length, 0);            // el partido era de T10
  assert.equal(t12[9].partidos.length, 0);
  assert.equal(t12[11].partidos.length, 1);           // Pumas es de T12
  assert.equal(t12[24].quitadas.length, 1);           // el cierre del club aplica a todas
});
prueba('antes de publicar: avisa festivos con entrenamiento', () => {
  const r = revisionAntesDePublicar(PLAN);
  assert.equal(r.entrenamientos, 5); assert.equal(r.quitados, 3); assert.equal(r.partidos, 2); assert.equal(r.eventos, 1);
  assert.deepEqual(r.festivosConEntreno, [{ date: '2026-12-24', name: 'Nochebuena', sesiones: 2 }]);
});
prueba('el plazo: faltan, hoy, vencido, publicado', () => {
  const p = { ...PLAN, month: '2027-01-01', deadline: '2026-12-24' };
  assert.equal(plazo(p, '2026-12-21').texto, 'Vence el 24 dic · faltan 3 días');
  assert.equal(plazo(p, '2026-12-23').estado, 'urgente');
  assert.equal(plazo(p, '2026-12-24').texto, 'Vence hoy, 24 dic');
  assert.equal(plazo(p, '2026-12-26').estado, 'vencido');
  assert.match(plazo(p, '2026-12-26').texto, /hace 2 días/);
  assert.equal(plazo({ ...p, status: 'published' }, '2026-12-26').texto, 'Publicado');
});
prueba('meses para planear y nombres', () => {
  assert.deepEqual(mesesParaPlanear('2026-12-21'), ['2026-12-01', '2027-01-01']);
  assert.deepEqual(mesesParaPlanear('2026-11-30'), ['2026-11-01', '2026-12-01']);
  assert.equal(nombreMes('2027-01-01'), 'enero 2027');
});
prueba('plan vacío o raro no truena', () => {
  assert.deepEqual(diasDelPlan(null), []);
  assert.equal(diasDelPlan({ month: '2027-02-01' }).length, 28);
  assert.equal(revisionAntesDePublicar({ month: '2027-02-01' }).entrenamientos, 0);
});

if (fallos) { console.error(`Plan del mes: ${fallos} de ${corridas} pruebas fallaron`); process.exit(1); }
console.log(`Plan del mes OK · ${corridas} pruebas: festivos de México, quitados con motivo, cierres del club, partidos y plazo del 24`);
