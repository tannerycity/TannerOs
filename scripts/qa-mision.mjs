/* MISIONES · configurar el club como videojuego (v2/admin/mision.js)
 *
 * Lógica pura, sin navegador. Técnicas ISTQB:
 *   · Particiones de arranque: todos listos → tablero; falta el primero, uno
 *     de en medio o el último → recorrido desde ese paso; un "listo" que
 *     truena cuenta como pendiente (no tumba la pantalla).
 *   · Huecos del aviso "[PENDIENTE: …]": cero, uno, el mismo en dos
 *     documentos (se pregunta una sola vez), espacios raros.
 *   · Rellenar: con respuesta se reemplaza; sin respuesta se queda la marca.
 *   · Valores frontera del dato: vacío, 300 y 301 letras, corchetes; correo
 *     válido e inválido (sin arroba, sin dominio, dominio de 1 letra).
 */
import { arranque, cuantosListos } from '../v2/admin/juego.js';
import { huecosDe, rellena, problemaDeHueco } from '../v2/admin/centro-tanner/huecos.js';

let ok = 0; const fallas = [];
const revisa = (n, c, d = '') => (c ? ok++ : fallas.push(`${n}${d ? ` · ${d}` : ''}`));
const pasos = (...listos) => listos.map((l, i) => ({ id: `p${i}`, listo: typeof l === 'function' ? l : () => l }));
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Arranque
revisa('[arranque] todo listo → tablero', igual(arranque(pasos(true, true, true)), { vista: 'tablero', paso: 0 }));
revisa('[arranque] falta el primero → recorrido en 0', igual(arranque(pasos(false, true, true)), { vista: 'recorrido', paso: 0 }));
revisa('[arranque] falta el de en medio → recorrido en 1', igual(arranque(pasos(true, false, true)), { vista: 'recorrido', paso: 1 }));
revisa('[arranque] falta el último → recorrido en 2', igual(arranque(pasos(true, true, false)), { vista: 'recorrido', paso: 2 }));
revisa('[arranque] un listo que truena cuenta como pendiente', igual(arranque(pasos(true, () => { throw new Error('x'); })), { vista: 'recorrido', paso: 1 }));
revisa('[arranque] paso sin listo cuenta como pendiente', igual(arranque([{ id: 'a' }]), { vista: 'recorrido', paso: 0 }));
revisa('[arranque] sin pasos → tablero vacío', igual(arranque([]), { vista: 'tablero', paso: 0 }));
revisa('[cuenta] 2 de 3 listos', cuantosListos(pasos(true, false, true)) === 2);
revisa('[cuenta] el que truena no suma', cuantosListos(pasos(true, () => { throw 0; })) === 1);

// Huecos del aviso
const docs = [
  { code: 'privacidad', body: 'Domicilio: [PENDIENTE: calle, número, colonia y código postal]. Correo: [PENDIENTE: correo de contacto del club].' },
  { code: 'reglamento', body: 'Dudas a [PENDIENTE:   correo de contacto del club  ].' },
  { code: 'limpio', body: 'Sin nada pendiente.' },
];
const h = huecosDe(docs);
revisa('[huecos] dos huecos distintos (el correo se pregunta una vez)', h.length === 2, JSON.stringify(h.map(x => x.texto)));
revisa('[huecos] el correo sale en los dos documentos', igual(h.find(x => x.tipo === 'email')?.docs, ['privacidad', 'reglamento']));
revisa('[huecos] el domicilio es texto y el correo es email', h[0].tipo === 'texto' && h[1].tipo === 'email');
revisa('[huecos] sin documentos → ninguno', huecosDe([]).length === 0 && huecosDe(null).length === 0 && huecosDe([{ code: 'x' }]).length === 0);
revisa('[huecos] documento limpio → ninguno', huecosDe([docs[2]]).length === 0);

// Rellenar
const resp = { 'calle, número, colonia y código postal': 'Av. Siempre Viva 742, Centro, 37000', 'correo de contacto del club': 'hola@club.mx' };
revisa('[rellena] reemplaza los dos huecos', rellena(docs[0].body, resp) === 'Domicilio: Av. Siempre Viva 742, Centro, 37000. Correo: hola@club.mx.');
revisa('[rellena] el hueco con espacios raros también', rellena(docs[1].body, resp) === 'Dudas a hola@club.mx.');
revisa('[rellena] sin respuesta se queda la marca', rellena(docs[0].body, { 'correo de contacto del club': 'hola@club.mx' }).includes('[PENDIENTE: calle'));
revisa('[rellena] respuesta en blanco no borra la marca', rellena(docs[1].body, { 'correo de contacto del club': '   ' }) === docs[1].body);
revisa('[rellena] texto sin huecos no cambia', rellena('Hola', resp) === 'Hola' && rellena(null, resp) === '');

// Validación del dato (fronteras)
const dom = h[0], mail = h[1];
revisa('[dato] vacío → pide escribirlo', !!problemaDeHueco(dom, '') && !!problemaDeHueco(dom, '   ') && !!problemaDeHueco(dom, undefined));
revisa('[dato] 300 letras pasa', problemaDeHueco(dom, 'a'.repeat(300)) === null);
revisa('[dato] 301 letras no pasa', !!problemaDeHueco(dom, 'a'.repeat(301)));
revisa('[dato] corchetes no pasan (romperían el aviso)', !!problemaDeHueco(dom, 'Calle [x]'));
revisa('[correo] válido pasa', problemaDeHueco(mail, 'hola@club.mx') === null);
for (const malo of ['hola', 'hola@', 'hola@club', 'hola@club.m', 'ho la@club.mx'])
  revisa(`[correo] "${malo}" no pasa`, !!problemaDeHueco(mail, malo));
revisa('[correo] un domicilio sin arroba sí pasa como texto', problemaDeHueco(dom, 'Centro 12') === null);

if (fallas.length) { console.error(`Misiones FALLA · ${fallas.length} de ${ok + fallas.length}\n - ${fallas.join('\n - ')}`); process.exit(1); }
console.log(`Misiones OK · ${ok} revisiones: arranque en el paso que falta, huecos del aviso una sola vez, rellenar sin perder la marca y fronteras del dato (300/301, correo)`);
