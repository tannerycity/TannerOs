// El tablero de Métricas: sus cuentas, sin navegador (29/12/2026).
import assert from 'node:assert/strict';
import { serieRedes, numeroRedes, porRed, porDiaDeSemana, porTramos, conteo, activos, masDias } from '../v2/metricas/tablero-calculo.js';
import { acomoda, enPartes, tope } from '../v2/metricas/graficas.js';
import { avanceMeta, motivoClaro } from '../v2/metricas/decidir-calculo.js';
import { rango } from '../v2/metricas/metricas.js';
const F = (fuente, negocio, metrica, dia, valor) => ({ fuente, negocio, metrica, dia, valor });
const r = rango(7, '2026-12-29');
// Un día que le falta a una red no se dibuja a medias
let f = [F('instagram', 'club', 'alcance', '2026-12-22', 10), F('facebook', 'club', 'visualizaciones', '2026-12-22', 5), F('instagram', 'club', 'alcance', '2026-12-23', 10)];
let s = serieRedes(f, 'club', 'vistas', '2026-12-22', '2026-12-23');
assert.deepEqual(s.map(p => p.valor), [15, null]);
assert.deepEqual(serieRedes(f, 'tcp', 'vistas', '2026-12-22', '2026-12-23'), []);
assert.deepEqual(serieRedes(f, 'club', 'vistas', '2026-12-22', '2026-12-23', 'instagram').map(p => p.valor), [10, 10]);
// Sin medir es null; sin periodo anterior completo no hay cambio
const D = filas => ({ filas, cuentas: [{ fuente: 'instagram', negocio: 'club' }, { fuente: 'facebook', negocio: 'club' }] });
assert.equal(numeroRedes(D([]), 'club', 'vistas', r).valor, null);
assert.equal(numeroRedes(D(f), 'club', 'vistas', r).cambio, null);
const dos = Array.from({ length: 14 }, (_, i) => F('instagram', 'club', 'alcance', masDias(r.antesDesde, i), i < 7 ? 10 : 20));
assert.deepEqual([numeroRedes(D(dos), 'club', 'vistas', r).valor, numeroRedes(D(dos), 'club', 'vistas', r).cambio], [140, 100]);
// Si el periodo anterior midió otra cantidad de redes, no se compara
assert.equal(numeroRedes(D([...dos, ...Array.from({ length: 7 }, (_, i) => F('facebook', 'club', 'visualizaciones', masDias(r.desde, i), 5))]), 'club', 'vistas', r).cambio, null);
// Seguidores: el último de cada red
f = [F('instagram', 'club', 'seguidores', '2026-12-28', 100), F('facebook', 'club', 'seguidores', '2026-12-27', 50)];
assert.equal(numeroRedes(D(f), 'club', 'seguidores', r).valor, 150);
assert.deepEqual(porRed(D(f), ['club'], r).map(x => x.valor), [100, 50, 0]);
// Día de la semana: con menos de 3 semanas no se opina
const sem = n => Array.from({ length: n }, (_, i) => ({ dia: masDias('2026-12-07', i), valor: i % 7 === 5 ? 90 : 10 }));
assert.equal(porDiaDeSemana([sem(20)]), null);
assert.equal(porDiaDeSemana([sem(28)]).find(x => x.fuerte).t, 'Sábado');
assert.equal(porDiaDeSemana([sem(28), sem(28)])[5].valor, 180);
// Tramos: cubren el periodo exacto y suman lo mismo
const r28 = rango(28, '2026-12-29'), l = [{ dia: r28.desde, n: 2 }, { dia: r28.hasta, n: 3 }, { dia: r28.antesHasta, n: 9 }], t = porTramos(l, r28);
assert.deepEqual([t.length, t[0].desde, t.at(-1).hasta, t.reduce((n, x) => n + x.valor, 0), conteo(l, r28.desde, r28.hasta)], [4, r28.desde, r28.hasta, 5, 5]);
assert.equal(porTramos(l, r).length, 7);
{ const r90 = rango(90, '2026-12-29'), t90 = porTramos([{ dia: r90.desde, n: 4 }], r90); assert.equal(t90[0].desde, r90.desde); assert.equal(t90.reduce((n, x) => n + x.valor, 0), 4); }
const ya = new Date('2026-12-29T12:00:00Z');
assert.equal(activos([{ ultima: '2026-12-28T00:00:00Z' }, { ultima: '2026-12-01T00:00:00Z' }, { ultima: null }], ya), 1);
// Mosaico: el área es proporcional y nada se encima ni se sale
const v = [156, 48, 39, 10, 5, 1], c = acomoda(v), total = v.reduce((a, b) => a + b);
c.forEach((q, i) => { assert.ok(Math.abs(q.w * q.h / 1e4 - v[i] / total) < 1e-6); assert.ok(q.x > -1e-6 && q.y > -1e-6 && q.x + q.w < 100.001 && q.y + q.h < 100.001); });
c.forEach((a, i) => c.slice(i + 1).forEach(b => assert.ok(a.x + a.w <= b.x + 1e-6 || b.x + b.w <= a.x + 1e-6 || a.y + a.h <= b.y + 1e-6 || b.y + b.h <= a.y + 1e-6)));
assert.deepEqual(acomoda([]), []);
// Dona: nunca más de 5 partes y no se pierde nada
const p = enPartes([9, 8, 7, 6, 5, 4, 0].map((valor, i) => ({ k: `${i}`, t: `${i}`, valor })));
assert.deepEqual([p.length, p.at(-1).t, p.reduce((n, x) => n + x.valor, 0)], [5, 'Otros', 39]);
assert.deepEqual([tope(850), tope(1003), tope(13), tope(0), tope(1000)], [1000, 1200, 16, 4, 1000]);
// La meta: con fecha dice cuántos al mes, sin fecha no inventa, y nunca pasa de 100%
const M = (x = {}) => ({ activos: 66, meta: 100, para: null, meses: [{ mes: '2026-12-01', entraron: 0, seFueron: 7 }], ...x });
assert.deepEqual([avanceMeta(M(), '2026-12-29').faltan, avanceMeta(M(), '2026-12-29').alMes, avanceMeta(M(), '2026-12-29').pierde], [34, null, true]);
assert.equal(avanceMeta(M({ para: '2027-06-30' }), '2026-12-29').alMes, 6);
assert.equal(avanceMeta(M({ para: '2026-12-01' }), '2026-12-29').vencio, true);
assert.deepEqual([avanceMeta(M({ activos: 130 }), '2026-12-29').porCien, avanceMeta(M({ activos: 130, para: '2027-06-30' }), '2026-12-29').alMes, avanceMeta(M({ meta: null }), '2026-12-29'), avanceMeta(null)], [100, null, null, null]);
assert.deepEqual([motivoClaro({ kind: 'red' }), motivoClaro({ kind: 'js', reason: 'algo raro' })], ['Se cortó el internet a media carga', 'Error de la app']);
console.log('Tablero OK · cuentas de Métricas: huecos, comparaciones, días, tramos, mosaico y dona');
