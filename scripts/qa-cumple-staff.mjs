/* CUMPLEAÑOS DEL STAFF · técnicas ISTQB sobre v2/usuarios/cumple.js
 *
 * Pedido (21/12/2026): "cuando pongo los cumpleaños de los profes, primero me
 * dice que no es la fecha y luego ya deja". Causa: el campo avisa con cada
 * tecla del año (0001, 0019, 0199, 1997) y se mandaba cada una.
 *
 *   · Particiones de equivalencia: vacío, escribiendo, inválida, antigua,
 *     futura y válida.
 *   · Valores frontera: 999/1000 (año a medias), 1919-12-31 / 1920-01-01 /
 *     1920-01-02, ayer / hoy / mañana, 28-29 de febrero y fin de mes.
 *   · Tabla de decisión: qué se guarda y qué se avisa en cada estado.
 */
import { revisaCumple, hoyLocal, CUMPLE_MIN } from '../v2/usuarios/cumple.js';

const HOY = '2026-12-21';
const casos = [
  // [descripción, valor, estado esperado, fecha esperada]
  ['vacío borra', '', 'vacio', null],
  ['solo espacios borra', '   ', 'vacio', null],
  ['null borra', null, 'vacio', null],
  // Año a medias: lo que manda el navegador tecla por tecla
  ['tecleando "1" → 0001', '0001-12-02', 'escribiendo'],
  ['tecleando "19" → 0019', '0019-12-02', 'escribiendo'],
  ['tecleando "199" → 0199', '0199-12-02', 'escribiendo'],
  ['frontera 999 sigue escribiendo', '0999-12-02', 'escribiendo'],
  ['frontera 1000 ya es año completo (y antigua)', '1000-12-02', 'antigua'],
  ['ya completo "1997" se guarda', '1997-12-02', 'ok', '1997-12-02'],
  // Límite inferior 1920-01-01
  ['1919-12-31 (min − 1) es antigua', '1919-12-31', 'antigua'],
  ['1920-01-01 (min) se guarda', '1920-01-01', 'ok', '1920-01-01'],
  ['1920-01-02 (min + 1) se guarda', '1920-01-02', 'ok', '1920-01-02'],
  // Límite superior: hoy
  ['ayer se guarda', '2026-12-20', 'ok', '2026-12-20'],
  ['hoy se guarda', '2026-12-21', 'ok', '2026-12-21'],
  ['mañana es futura', '2026-12-22', 'futura'],
  ['año 9999 es futura', '9999-01-01', 'futura'],
  // Calendario
  ['29 feb en bisiesto (2000) se guarda', '2000-02-29', 'ok', '2000-02-29'],
  ['29 feb en no bisiesto (1999) no existe', '1999-02-29', 'invalida'],
  ['29 feb en 1996 (bisiesto) se guarda', '1996-02-29', 'ok', '1996-02-29'],
  ['31 abr no existe', '1990-04-31', 'invalida'],
  ['30 abr (fin de mes) se guarda', '1990-04-30', 'ok', '1990-04-30'],
  ['mes 13 no existe', '1990-13-01', 'invalida'],
  ['mes 00 no existe', '1990-00-10', 'invalida'],
  ['día 00 no existe', '1990-05-00', 'invalida'],
  // Formato
  ['formato dd/mm/aaaa no se manda', '02/12/1997', 'invalida'],
  ['texto no se manda', 'mañana', 'invalida'],
  ['año de 5 cifras no se manda', '19970-12-02', 'invalida'],
];

let ok = 0; const fallas = [];
for (const [d, v, estado, fecha] of casos) {
  const r = revisaCumple(v, HOY);
  const bien = r.estado === estado && (fecha === undefined || r.fecha === fecha)
    && (['ok', 'vacio'].includes(estado) ? 'fecha' in r : !('fecha' in r))
    && (['invalida', 'antigua', 'futura'].includes(estado) ? typeof r.mensaje === 'string' && r.mensaje.length > 10 : true);
  bien ? ok++ : fallas.push(`${d}: ${JSON.stringify(r)}`);
}
// Tabla de decisión: solo "ok" y "vacio" mandan algo; "escribiendo" no regaña.
const manda = e => ['ok', 'vacio'].includes(revisaCumple(e, HOY).estado);
const tabla = [['1997-12-02', true], ['', true], ['0199-12-02', false], ['1919-12-31', false], ['2026-12-22', false], ['1999-02-29', false]];
for (const [v, esperado] of tabla) (manda(v) === esperado ? ok++ : fallas.push(`tabla ${v}: manda=${manda(v)}`));
const esc = revisaCumple('0019-01-01', HOY);
(!esc.mensaje ? ok++ : fallas.push('escribiendo no debe regañar'));
// Sin "hoy" no se bloquea por futura (la base tiene la última palabra).
(revisaCumple('2030-01-01').estado === 'ok' ? ok++ : fallas.push('sin hoy'));
// hoyLocal usa la fecha local, no UTC: a las 23:30 del 21 sigue siendo 21.
(hoyLocal(new Date(2026, 11, 21, 23, 30)) === '2026-12-21' ? ok++ : fallas.push('hoyLocal noche'));
(hoyLocal(new Date(2027, 0, 1, 0, 5)) === '2027-01-01' ? ok++ : fallas.push('hoyLocal año nuevo'));
(CUMPLE_MIN === '1920-01-01' ? ok++ : fallas.push('mínimo igual al de la base'));

const total = ok + fallas.length;
for (const f of fallas) console.error(` - ${f}`);
console.log(fallas.length ? `Cumpleaños staff FAILED · ${fallas.length} de ${total}`
  : `Cumpleaños staff OK · ${total} revisiones: particiones, fronteras (999/1000, 1919-12-31/1920-01-01, ayer/hoy/mañana, 29 de febrero) y tabla de decisión`);
process.exit(fallas.length ? 1 : 0);
