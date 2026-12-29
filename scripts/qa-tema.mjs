/* MODO CLARO / OSCURO (29/12/2026): la lógica del botón, sin navegador.
 * De entrada "Auto" sigue al celular; Claro y Oscuro mandan sobre el celular;
 * un valor raro guardado no rompe nada (vuelve a Auto). */
import assert from 'node:assert/strict';

const guardado = new Map();
globalThis.localStorage = { getItem: k => guardado.has(k) ? guardado.get(k) : null, setItem: (k, v) => guardado.set(k, String(v)), removeItem: k => guardado.delete(k) };
const { temaElegido, temaQueToca, LLAVE_TEMA, TEMAS } = await import('../v2/tema.js');

let n = 0; const prueba = (nombre, fn) => { fn(); n++; };

prueba('de entrada es Auto', () => assert.equal(temaElegido(), 'auto'));
prueba('Auto sigue al celular', () => { assert.equal(temaQueToca('auto', true), 'oscuro'); assert.equal(temaQueToca('auto', false), 'claro'); });
prueba('Claro y Oscuro mandan sobre el celular', () => { assert.equal(temaQueToca('claro', true), 'claro'); assert.equal(temaQueToca('oscuro', false), 'oscuro'); });
prueba('lo guardado se respeta', () => { localStorage.setItem(LLAVE_TEMA, 'oscuro'); assert.equal(temaElegido(), 'oscuro'); });
prueba('un valor raro vuelve a Auto', () => { localStorage.setItem(LLAVE_TEMA, 'morado'); assert.equal(temaElegido(), 'auto'); });
prueba('sólo hay tres opciones', () => assert.deepEqual(TEMAS, ['auto', 'claro', 'oscuro']));
prueba('sin localStorage (modo privado) es Auto', () => { const ls = globalThis.localStorage; globalThis.localStorage = { getItem() { throw new Error('privado'); } }; assert.equal(temaElegido(), 'auto'); globalThis.localStorage = ls; });

console.log(`Tema OK · ${n} pruebas: Auto sigue al celular, Claro y Oscuro mandan, valores raros vuelven a Auto`);
