// La Voz Tanner sin navegador: banco, motor de condiciones, KPIs, tamaños de
// las vistas y que el SQL pendiente salga del banco. La base tiene sus propias
// pruebas en supabase/tests/voz/ (necesitan Postgres local).
import assert from 'node:assert/strict';
import { CUESTIONARIO, BANCO_COMPLETO, VOLUNTARIAS } from './voz/banco.mjs';
import { ruta, limpia, marca, preocupa } from '../voz/motor.js';
import { nuevaBoleta, destapa, huella, potencia } from '../voz/boleta.js';
import { KPIS, AREAS, calcula, todos, conexion, participacion, duracion, reparto, formaDe, lectura, csv, siguiente, completa } from '../v2/encuestas/voz/kpis.js';

let n = 0; const prueba = async (t, f) => { try { await f(); n++; } catch (e) { console.error(`✗ ${t}\n  ${e.message}`); process.exitCode = 1; } };
const C = structuredClone(BANCO_COMPLETO), Q = c => C.preguntas.find(q => q.codigo === c);
Q('CORE-01').opciones = [{ v: 'T6', t: 'T6' }, { v: 'T10', t: 'T10' }];
const principal = r => ruta(C, r).principal.map(q => q.codigo), temas = r => ruta(C, r).temas.flatMap(t => t.preguntas.map(q => q.codigo));

await prueba('el banco trae 30 esenciales sin condición', () => { const c = C.preguntas.filter(q => q.nivel === 'core'); assert.equal(c.length, 30); assert.ok(c.every(q => !q.si)); });
await prueba('la edición usa 15 voluntarias y no pierde ninguna de las 90', () => { const l = CUESTIONARIO.preguntas, n = x => l.filter(q => q.nivel === x); assert.equal(l.length, 90); assert.deepEqual(n('insight').map(q => q.codigo).sort(), [...VOLUNTARIAS].sort()); assert.equal(n('insight').length, 15); assert.equal(n('banco').length, 35);
  for (const r of [{ 'CORE-13': 'entrenar' }, { 'CORE-13': 'alto', 'CORE-21': 'def_no', 'CORE-29': 'def_no', 'G-03': 'si', 'C-03': 'si' }]) { const t = ruta(CUESTIONARIO, r).temas.flatMap(x => x.preguntas).length; assert.ok(t >= 15 && t <= 17, t); } });
await prueba('sólo quiere entrenar: sin copas, viajes ni arbitrajes', () => { const r = { 'CORE-13': 'entrenar' }, l = [...principal(r), ...temas(r)]; for (const x of ['C-01', 'C-02', 'C-03', 'C-04', 'C-05', 'E-03', 'E-06']) assert.ok(!l.includes(x), x); });
await prueba('quiere competir: copas y presupuesto', () => assert.ok(['C-01', 'C-02', 'C-03'].every(x => principal({ 'CORE-13': 'regular' }).includes(x))));
await prueba('no viaja: sin destinos; sí viaja: destinos y anticipación', () => { assert.ok(!principal({ 'CORE-13': 'alto', 'C-03': 'no' }).includes('C-04')); const l = principal({ 'CORE-13': 'alto', 'C-03': 'si' }); assert.ok(l.includes('C-04') && l.includes('C-05')); });
await prueba('sin estacionamiento, uniformes, TannerOS o atención: no se evalúan', () => {
  assert.ok(!temas({ 'D-04': 'na' }).includes('E-02')); const u = temas({ 'E-01': 'na' }); assert.ok(!u.includes('E-04') && !u.includes('E-05'));
  assert.ok(!temas({ 'J-01': 'no' }).includes('J-02')); assert.ok(temas({ 'J-01': 'frecuente' }).includes('J-02')); assert.ok(!principal({ 'G-03': 'no' }).includes('G-04')); assert.ok(principal({ 'G-03': 'si' }).includes('G-05')); });
await prueba('becas y continuidad', () => { assert.ok(temas({ 'K-03': Q('K-04').si.todas[0].en[0] }).includes('K-04')); assert.ok(principal({ 'CORE-29': 'prob_no' }).includes('L-03')); assert.ok(!principal({ 'CORE-29': 'def_si' }).includes('L-03')); assert.ok(principal({ 'CORE-21': 'no_seguro' }).includes('F-04')); });
await prueba('nunca más de 8 adicionales; las que sobran pasan a voluntarias', () => { const r = { 'CORE-13': 'alto', 'CORE-21': 'def_no', 'CORE-29': 'def_no', 'G-03': 'si', 'C-03': 'si' }, x = ruta(C, r); assert.equal(x.extras.length, 8); assert.equal(x.principal.length, 38); assert.ok(temas(r).includes('C-05')); });
await prueba('cambiar una respuesta borra lo que dejó de aplicar', () => { const r = limpia(C, { 'CORE-13': 'entrenar', 'C-03': 'si', 'C-04': ['nacional'] }); assert.deepEqual(Object.keys(r), ['CORE-13']); });
await prueba('"Ninguno" no convive con otras', () => { const q = Q('CORE-20'); assert.deepEqual(marca(q, ['16:00'], 'ninguno'), ['ninguno']); assert.deepEqual(marca(q, ['ninguno'], '17:00'), ['17:00']); assert.deepEqual(limpia(C, { 'CORE-20': ['16:00', 'ninguno'] })['CORE-20'], ['ninguno']); });
await prueba('seguridad preocupante enseña el canal; una baja calificación no agrega preguntas', () => { assert.ok(preocupa(Q('CORE-12'), { 'CORE-12': 'nunca' })); assert.ok(!preocupa(Q('CORE-12'), { 'CORE-12': 'siempre' })); assert.equal(principal({ 'CORE-08': '1', 'CORE-28': '1', 'CORE-12': 'nunca' }).length, principal({ 'CORE-08': '5', 'CORE-28': '5', 'CORE-12': 'siempre' }).length); });

const P = (n, dist, x = {}) => ({ n, dist, na: 0, sin: 0, omitidas: 0, ...x });
await prueba('todos los KPIs tienen fórmula, pregunta real y opciones que existen', () => { for (const k of KPIS) { assert.ok(k.formula, k.k); const q = Q(k.q); assert.ok(q, k.q); for (const b of k.buenas || []) assert.ok(q.opciones.some(o => o.v === b), `${k.k}:${b}`); } });
await prueba('CSAT: 4 y 5 entre válidas', () => assert.equal(calcula(KPIS[0], { 'CORE-28': P(10, { 5: 6, 4: 2, 3: 1, 1: 1 }, { sin: 7 }) }).valor, 80));
await prueba('NPS: promotores menos detractores', () => { const x = calcula(KPIS[1], { 'CORE-30': P(10, { 10: 4, 9: 2, 8: 1, 7: 1, 6: 1, 0: 1 }) }); assert.deepEqual([x.pro, x.pas, x.det, x.valor], [6, 2, 2, 40]); });
await prueba('con menos de 5 no hay número, y no se vuelve cero', () => { assert.equal(calcula(KPIS[0], { 'CORE-28': P(null, {}) }).valor, null); assert.equal(calcula(KPIS[0], {}).valor, null); });
await prueba('Conexión: promedio de cuatro, o nada si falta uno', () => { const p = { 'CORE-23': P(10, { 5: 10 }), 'CORE-24': P(10, { siempre: 8, nunca: 2 }), 'CORE-25': P(10, { 4: 6, 1: 4 }), 'CORE-26': P(10, { 5: 4, 2: 6 }) }; assert.equal(conexion(todos(p)).valor, 70); delete p['CORE-26']; assert.equal(conexion(todos(p)).valor, null); });
await prueba('participación, finalización y duración', () => { const x = participacion({ elegibles: 80, participaron: 60, iniciadas: 64, completas: 60, duracion: { 210: 30, 240: 24, 390: 6 } }); assert.deepEqual([x.valor, x.termino, x.mediana, x.p90], [75, 93.75, 240, 270]); assert.equal(duracion({}).mediana, null); });
await prueba('cada pregunta con gráfica vive en al menos un área', () => { const l = AREAS.flatMap(a => a.de); for (const q of C.preguntas) if (formaDe(q)) assert.ok(l.includes(q.codigo), q.codigo); for (const x of l) assert.ok(Q(x), `${x} no existe`); });
await prueba('el reparto va de la peor a la mejor', () => assert.deepEqual(reparto(Q('CORE-24'), P(5, { siempre: 5 })).map(x => x.v), ['nunca', 'casi_nunca', 'a_veces', 'casi_siempre', 'siempre']));
await prueba('lectura: fuertes arriba, por atender debajo de 80', () => { const l = lectura(todos({ 'CORE-28': P(10, { 5: 10 }), 'CORE-08': P(10, { 5: 9, 1: 1 }), 'CORE-15': P(10, { 5: 3, 1: 7 }) })); assert.equal(l.fuertes[0].k, 'csat'); assert.deepEqual(l.atender.map(x => x.k), ['limpieza']); });
await prueba('el CSV no deja fórmulas de Excel y calla lo de menos de 5', () => { const t = csv({ preguntas: [{ codigo: 'A-1', texto: '=1+1', nivel: 'core', opciones: [{ v: '1', t: 'x' }] }, { codigo: 'A-2', texto: 'z', nivel: 'core', opciones: [] }] }, { 'A-1': P(5, { 1: 5 }), 'A-2': P(null, {}) }); assert.ok(t.includes(`"'=1+1"`) && t.includes('Menos de 5')); });
await prueba('firma ciega: el club firma sin ver la boleta y la firma vale', async () => {
  // Llave chica de prueba (no es la del club): p y q primos conocidos.
  const p = 2n ** 521n - 1n, q = 2n ** 1279n - 1n, m = p * q, e = 65537n, inv = (a, b) => { let [x, y, u, v] = [a % b, b, 1n, 0n]; while (x > 1n) { const c = x / y; [x, y] = [y, x % y]; [u, v] = [v, u - c * v]; } return (u % b + b) % b; };
  const d = inv(e, (p - 1n) * (q - 1n)), llave = String(m), b = await nuevaBoleta(llave), f = await destapa(b, String(potencia(BigInt(b.tapado), d, m)), llave);
  assert.equal(potencia(BigInt(f), e, m), await huella(b.boleta)); assert.notEqual(b.tapado, String(await huella(b.boleta))); });
assert.deepEqual([siguiente('Apertura 2026'), siguiente('Clausura 2027'), siguiente('', new Date(2027, 1, 1)), siguiente('Otra', new Date(2027, 8, 1))], ['Clausura 2027', 'Apertura 2027', 'Clausura 2027', 'Apertura 2027']); n++;
await prueba('Clausura 2027 sale completa: las guardadas pasan a voluntarias y nada más cambia', () => {
  const C = CUESTIONARIO, g = C.preguntas.filter(q => q.nivel === 'banco').length, r = completa('Clausura 2027', C), sin = l => l.map(({ nivel, ...q }) => q);
  assert.equal(r.n, g); assert.equal(r.cuestionario.preguntas.filter(q => q.nivel === 'banco').length, 0); assert.deepEqual(sin(r.cuestionario.preguntas), sin(C.preguntas));
  assert.deepEqual(r.cuestionario.preguntas.filter(q => ['core', 'extra'].includes(q.nivel)), C.preguntas.filter(q => ['core', 'extra'].includes(q.nivel)));
  assert.equal(completa('Apertura 2027', C), null); assert.equal(completa('Clausura 2027', r.cuestionario), null);
  console.log(`  Clausura 2027: ${g} guardadas suben, ${r.cuestionario.preguntas.filter(q => q.nivel === 'insight').length} voluntarias`); });
if (!process.exitCode) console.log(`La Voz Tanner OK · ${n} pruebas`);
