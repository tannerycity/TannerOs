/* Paquete familiar (v2/tanner/familia.js), sin navegador.
 *
 * Presidencia (23/12/2026): "que le pongamos cuánto paga cada niño y así ya
 * nosotros decidimos". Los Ibarra Acevedo: $1,100 entre los dos, mitad y mitad.
 *
 * VALORES FRONTERA
 *   · Hermanos: 1 / 2 / 8 / 9 → no / sí / sí / no.
 *   · Total: 0 / 0.01 / 100,000 / 100,000.01 → no / sí / sí / no.
 *   · Parte: −0.01 / 0 / vacía / texto → no / sí / no / no.
 *   · Suma: total − 0.01 / total / total + 0.01 → falta / cuadra / se pasa.
 *   · Reparto: total menor, igual y mayor que la suma de los precios normales.
 * CUADRE
 *   · Todo reparto que propone el sistema suma el total, al centavo.
 */
import assert from 'node:assert/strict';
import { repartoMayorCompleto, repartoIgual, sumaPartes, ahorro, validaReparto, nombreSugerido,
  deudaFamilia, ordenMayorPrimero, MAX_HERMANOS } from '../v2/tanner/familia.js';

let fallos = 0, corridas = 0;
function prueba(nombre, fn) { corridas++; try { fn(); } catch (e) { fallos++; console.error(` - ${nombre}: ${e.message}`); } }

const adan = { id: 'a', name: 'Adan', birthDate: '2016-03-05', normal: 800 };
const emilio = { id: 'e', name: 'Emilio', birthDate: '2020-06-01', normal: 400 };
const ibarra = [emilio, adan]; // desordenados a propósito

prueba('el mayor va primero, sin importar el orden en que llegan', () => {
  assert.deepEqual(ordenMayorPrimero(ibarra).map((m) => m.id), ['a', 'e']);
  assert.equal(ordenMayorPrimero([{ id: 'x' }, adan])[0].id, 'a', 'sin fecha va al final');
});

prueba('Ibarra Acevedo mitad y mitad: $1,100 → $550 + $550', () => {
  assert.deepEqual(repartoIgual(ibarra, 1100), { a: 550, e: 550 });
});
prueba('el mayor completo con $1,100: Adan $800 y Emilio $300', () => {
  assert.deepEqual(repartoMayorCompleto(ibarra, 1100), { a: 800, e: 300 });
});
prueba('total igual a la suma normal: nadie cambia', () => {
  assert.deepEqual(repartoMayorCompleto(ibarra, 1200), { a: 800, e: 400 });
});
prueba('total menor que el precio del mayor: el menor queda en $0', () => {
  assert.deepEqual(repartoMayorCompleto(ibarra, 799.99), { a: 799.99, e: 0 });
  assert.deepEqual(repartoMayorCompleto(ibarra, 800), { a: 800, e: 0 });
  assert.deepEqual(repartoMayorCompleto(ibarra, 800.01), { a: 800, e: 0.01 });
});
prueba('total mayor que la suma normal: lo que sobra lo paga el mayor', () => {
  assert.deepEqual(repartoMayorCompleto(ibarra, 1200.01), { a: 800.01, e: 400 });
});
prueba('partes iguales con centavos: $1,000 entre 3 cuadra al centavo', () => {
  const tres = [adan, emilio, { id: 'c', birthDate: '2022-01-01', normal: 300 }];
  const r = repartoIgual(tres, 1000);
  assert.deepEqual(r, { a: 333.34, e: 333.33, c: 333.33 });
  assert.equal(sumaPartes(r), 1000);
  assert.deepEqual(repartoIgual(tres, 0.01), { a: 0.01, e: 0, c: 0 });
  assert.deepEqual(repartoIgual(tres, 0.02), { a: 0.01, e: 0.01, c: 0 });
});
prueba('todo reparto propuesto suma el total (1,000 montos al azar)', () => {
  let semilla = 7;
  const azar = () => { semilla = (semilla * 48271) % 2147483647; return semilla / 2147483647; };
  for (let i = 0; i < 1000; i++) {
    const n = 2 + Math.floor(azar() * 7);
    const ms = Array.from({ length: n }, (_, k) => ({ id: `p${k}`, birthDate: `20${10 + k}-01-01`, normal: Math.round(azar() * 150000) / 100 }));
    const total = (Math.round(azar() * 400000) + 1) / 100;
    assert.equal(sumaPartes(repartoIgual(ms, total)), total, `igual ${total}`);
    assert.equal(sumaPartes(repartoMayorCompleto(ms, total)), total, `mayor ${total}`);
  }
});

const ids = ['a', 'e'];
prueba('hermanos: 1 no, 2 sí, 8 sí, 9 no', () => {
  assert.match(validaReparto(['a'], { a: 100 }, 100), /al menos dos/);
  assert.equal(validaReparto(ids, { a: 550, e: 550 }, 1100), '');
  const ocho = Array.from({ length: MAX_HERMANOS }, (_, k) => `h${k}`);
  assert.equal(validaReparto(ocho, Object.fromEntries(ocho.map((h) => [h, 100])), 800), '');
  const nueve = [...ocho, 'h9'];
  assert.match(validaReparto(nueve, Object.fromEntries(nueve.map((h) => [h, 100])), 900), /demasiados/);
});
prueba('total: 0 no, 0.01 sí, 100,000 sí, 100,000.01 no', () => {
  assert.match(validaReparto(ids, { a: 0, e: 0 }, 0), /cuánto paga la familia/);
  assert.equal(validaReparto(ids, { a: 0.01, e: 0 }, 0.01), '');
  assert.equal(validaReparto(ids, { a: 50000, e: 50000 }, 100000), '');
  assert.match(validaReparto(ids, { a: 50000.01, e: 50000 }, 100000.01), /demasiado alto/);
});
prueba('parte: −0.01 no, 0 sí, vacía no, texto no', () => {
  assert.match(validaReparto(ids, { a: 1100.01, e: -0.01 }, 1100), /negativa/);
  assert.equal(validaReparto(ids, { a: 1100, e: 0 }, 1100), '');
  assert.match(validaReparto(ids, { a: 1100, e: '' }, 1100), /Falta cuánto paga/);
  assert.match(validaReparto(ids, { a: 1100 }, 1100), /Falta cuánto paga/);
  assert.match(validaReparto(ids, { a: 1100, e: 'gratis' }, 1100), /sólo números/);
});
prueba('suma: un centavo menos, exacta, un centavo más', () => {
  assert.equal(validaReparto(ids, { a: 550, e: 549.99 }, 1100), 'Faltan $0.01 para llegar al total de $1,100.00.');
  assert.equal(validaReparto(ids, { a: 550, e: 550 }, 1100), '');
  assert.equal(validaReparto(ids, { a: 550, e: 550.01 }, 1100), 'Se pasan $0.01 del total de $1,100.00.');
});
prueba('los montos con texto numérico cuentan (lo que llega de un input)', () => {
  assert.equal(validaReparto(ids, { a: '550', e: '550.00' }, '1100'), '');
});

prueba('ahorro: $1,200 normales con paquete de $1,100 → ahorran $100', () => {
  assert.equal(ahorro(ibarra, 1100), 100);
  assert.equal(ahorro(ibarra, 1200), 0);
  assert.equal(ahorro(ibarra, 1300), -100);
});
prueba('deuda de la familia: suma lo que debe cada niño, sin negativos', () => {
  assert.equal(deudaFamilia([{ balance: 1800 }, { balance: 1000 }]), 2800);
  assert.equal(deudaFamilia([{ balance: 0.01 }, { balance: -50 }, {}]), 0.01);
});
prueba('nombre sugerido: el apellido que comparten', () => {
  assert.equal(nombreSugerido(['Ibarra Acevedo', 'Ibarra Acevedo']), 'Familia Ibarra Acevedo');
  assert.equal(nombreSugerido(['López', 'Pérez', 'López']), 'Familia López');
  assert.equal(nombreSugerido(['', null]), 'Familia');
});

console.log(`qa-familia: ${corridas - fallos}/${corridas} pruebas`);
if (fallos) process.exit(1);
