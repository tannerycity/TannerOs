/* Día de la primera clase: valores frontera (23/12/2026).
 * Regla: lunes, martes y miércoles de la semana siguiente, con el día de León.
 */
import { diasPrimeraClase, diaLargo } from '../registro/primera-clase.js';
import { consejo } from '../registro/revisa-foto.js';
const errores = []; let n = 0;
const igual = (a, b, m) => { n++; if (String(a) !== String(b)) errores.push(`${m}: esperaba ${b}, salió ${a}`); };
// [hora de León (UTC-6), lunes esperado, qué frontera es]
for (const [leon, lunes, m] of [
  ['2026-12-20T23:59:59', '2026-12-21', 'domingo 23:59: el lunes es mañana'],
  ['2026-12-21T00:00:00', '2026-12-28', 'lunes 00:00: ya es la semana siguiente'],
  ['2026-12-21T23:59:59', '2026-12-28', 'lunes 23:59'],
  ['2026-12-23T12:00:00', '2026-12-28', 'miércoles a mediodía'],
  ['2026-12-23T18:00:00', '2026-12-28', 'miércoles 6 pm: en UTC ya es jueves'],
  ['2026-12-26T23:59:59', '2026-12-28', 'sábado 23:59'],
  ['2026-12-27T00:00:00', '2026-12-28', 'domingo 00:00'],
  ['2026-12-27T18:30:00', '2026-12-28', 'domingo 6:30 pm: en UTC ya es lunes'],
  ['2026-12-28T00:00:00', '2027-01-04', 'cambia de año'],
  ['2028-02-21T10:00:00', '2028-02-28', 'año bisiesto: el martes es 29 de febrero'],
  ['2027-02-22T10:00:00', '2027-03-01', 'cambia de mes, año normal'],
]) igual(diasPrimeraClase(new Date(`${leon}-06:00`))[0], lunes, m);
igual(diasPrimeraClase(new Date('2028-02-21T16:00:00Z')), '2028-02-28,2028-02-29,2028-03-01', 'bisiesto completo');
igual(diaLargo('2026-12-28'), 'lunes 28 de diciembre', 'nombre del día');
// Todos los días de dos años: siempre lunes, martes y miércoles, de 1 a 9 días adelante.
let mal = 0;
for (let t = Date.UTC(2026, 11, 1, 18); t < Date.UTC(2028, 11, 1); t += 864e5) {
  const d = diasPrimeraClase(new Date(t)), hoy = Date.parse(`${new Date(t).toISOString().slice(0, 10)}T12:00:00Z`);
  d.forEach((x, i) => { const f = new Date(`${x}T12:00:00Z`), dif = Math.round((f - hoy) / 864e5); if (f.getUTCDay() !== i + 1 || dif < 1 || dif > 9) mal++; });
}
igual(mal, 0, 'dos años completos');
// La foto: justo en el límite no avisa; un punto abajo, sí.
igual(consejo({ ancho: 400, alto: 400, luz: 48 }), '', 'foto en el límite');
igual(/chica/.test(consejo({ ancho: 399, alto: 900, luz: 48 })), true, 'foto de 399');
igual(/oscura/.test(consejo({ ancho: 900, alto: 900, luz: 47.9 })), true, 'foto con luz 47.9');
if (errores.length) { console.error(`Primera clase FALLÓ (${errores.length} de ${n}):\n- ${errores.join('\n- ')}`); process.exit(1); }
console.log(`Primera clase OK · ${n} revisiones: valores frontera de semana, medianoche, mes, año y bisiesto; límites del consejo de foto`);
