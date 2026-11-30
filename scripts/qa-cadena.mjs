// La cadena del club (v2/cadena.js), sin navegador.
import assert from 'node:assert/strict';
import { eslabones, htmlCadena } from '../v2/cadena.js';

let fallos = 0, corridas = 0;
function prueba(nombre, fn) { corridas++; try { fn(); } catch (e) { fallos++; console.error(` - ${nombre}: ${e.message}`); } }

// Lo que respondió la base real el 30/11/2026.
const HOY = {
  today: '2026-11-30', weekStart: '2026-11-30', requirePlan: true,
  plan: { current: { month: '2026-11-01', name: 'noviembre', published: false }, next: { month: '2026-12-01', name: 'diciembre', published: true, deadline: '2026-11-24' } },
  retos: { esta: { total: 4, published: 4 }, siguiente: { total: 4, published: 0 } },
  planes: { esta: { total: 10, ready: 0 }, siguiente: { total: 10, ready: 0 }, pendientes: [{ category: 'T10', missing: 6, coaches: 'Brandon, Braulio' }, { category: 'T6', missing: 4, coaches: 'Christian' }] },
  listas: { total: 0, taken: 0 },
};
const porKey = (d) => Object.fromEntries(eslabones(d).map((e) => [e.key, e]));

prueba('los eslabones van en orden: plan, retos, planes, listas', () => {
  assert.deepEqual(eslabones({ ...HOY, listas: { total: 3, taken: 1 } }).map((e) => e.key), ['plan', 'retos', 'planes', 'listas']);
});
prueba('el 30 de noviembre lo que cuenta es diciembre (publicado), no noviembre', () => {
  const p = porKey(HOY).plan;
  assert.equal(p.estado, 'ok'); assert.equal(p.resumen, 'Diciembre publicado'); assert.deepEqual(p.detalle, []);
});
prueba('mes siguiente sin publicar: pendiente desde el 15 y atrasado después del límite', () => {
  const sin = (today) => porKey({ ...HOY, today, plan: { current: { name: 'diciembre', published: true }, next: { name: 'enero', published: false, deadline: '2026-12-24' } } }).plan;
  assert.equal(sin('2026-12-10').estado, 'ok');
  assert.equal(sin('2026-12-16').estado, 'pendiente'); assert.match(sin('2026-12-16').resumen, /Enero sin publicar · vence el 24/);
  assert.equal(sin('2026-12-26').estado, 'tarde'); assert.match(sin('2026-12-26').resumen, /venció el 24/);
});
prueba('mes en curso sin publicar en sus primeros días: atrasado', () => {
  const p = porKey({ ...HOY, today: '2026-12-03', plan: { current: { name: 'diciembre', published: false }, next: { name: 'enero', published: false, deadline: '2026-12-24' } } }).plan;
  assert.equal(p.estado, 'tarde'); assert.equal(p.resumen, 'Diciembre sin publicar');
});
prueba('retos: los de esta semana completos y la siguiente pendiente', () => {
  const r = porKey(HOY).retos;
  assert.equal(r.estado, 'pendiente'); assert.equal(r.resumen, 'Esta semana 4/4 · la siguiente 0/4');
});
prueba('planes de los profes: atrasado y dice quién debe', () => {
  const p = porKey(HOY).planes;
  assert.equal(p.estado, 'tarde'); assert.equal(p.resumen, 'Esta semana 0/10 · la siguiente 0/10');
  assert.deepEqual(p.detalle, ['T10: 6 sin plan · Brandon, Braulio', 'T6: 4 sin plan · Christian']);
});
prueba('sin entrenamientos terminados no sale el eslabón de listas', () => assert.ok(!porKey(HOY).listas));
prueba('listas: atrasado si ya pasaron sin lista', () => {
  const l = porKey({ ...HOY, listas: { total: 5, taken: 3 } }).listas;
  assert.equal(l.estado, 'tarde'); assert.match(l.detalle[0], /2 entrenamientos ya pasaron sin lista/);
  assert.equal(porKey({ ...HOY, listas: { total: 2, taken: 1 } }).listas.detalle[0], '1 entrenamiento ya pasó sin lista.');
});
prueba('todo al día', () => {
  const d = { ...HOY, retos: { esta: { total: 4, published: 4 }, siguiente: { total: 4, published: 4 } }, planes: { esta: { total: 2, ready: 2 }, siguiente: { total: 2, ready: 2 }, pendientes: [] }, listas: { total: 2, taken: 2 } };
  assert.ok(eslabones(d).every((e) => e.estado === 'ok'));
  assert.match(htmlCadena(d), /Todo al día/);
});
prueba('sin plan obligatorio no sale el eslabón del plan', () => assert.ok(!porKey({ ...HOY, requirePlan: false }).plan));
prueba('sin datos (rol sin permiso) no hay tarjeta', () => { assert.equal(htmlCadena(null), ''); assert.deepEqual(eslabones(undefined), []); });
prueba('el HTML escapa los nombres', () => {
  const h = htmlCadena({ ...HOY, planes: { ...HOY.planes, pendientes: [{ category: '<b>T10</b>', missing: 1, coaches: 'Ana & Luis' }] } });
  assert.ok(!h.includes('<b>T10</b>')); assert.ok(h.includes('&lt;b&gt;T10&lt;/b&gt;')); assert.ok(h.includes('Ana &amp; Luis'));
});

if (fallos) { console.error(`Cadena del club: ${fallos} de ${corridas} pruebas fallaron`); process.exit(1); }
console.log(`Cadena del club OK · ${corridas} pruebas: plan del mes, retos, planes de los profes con quién debe y listas`);
