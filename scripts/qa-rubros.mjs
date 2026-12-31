// Valores frontera de los 10 rubros de egreso (v2/rubros.js).
import { rubrosEgreso, RUBROS_EGRESO, OTROS, ICONOS_RUBRO } from '../v2/rubros.js';
let ok = 0; const fallas = [];
const prueba = (n, c) => { if (c) ok++; else fallas.push(n); };
const suma = (r) => r.filas.reduce((s, f) => s + f.pct, 0);

prueba('son 10 rubros y cada uno (y Otros) tiene icono', RUBROS_EGRESO.length === 10 && [...RUBROS_EGRESO, OTROS].every((k) => ICONOS_RUBRO[k]));
let r = rubrosEgreso([]); prueba('vacío: total 0 y sin filas', r.total === 0 && r.filas.length === 0 && r.mayor === null);
r = rubrosEgreso(null); prueba('null no truena', r.total === 0);
r = rubrosEgreso([{ name: 'Utilería', total: 0 }, { name: 'Renta cancha', total: -5 }, { name: 'Administración', total: 'x' }]);
prueba('cero, negativo y basura no cuentan', r.total === 0 && r.filas.length === 0);
r = rubrosEgreso([{ name: 'Utilería', total: 0.01 }]);
prueba('un centavo cuenta y es el 100%', r.total === 0.01 && r.filas[0].pct === 100 && r.filas[0].ancho === 100);
r = rubrosEgreso([{ name: 'Renta cancha', total: 100 }, { name: 'Utilería', total: 100 }, { name: 'Administración', total: 100 }]);
prueba('tres iguales: los % suman 100 (34/33/33)', suma(r) === 100 && r.filas.map((f) => f.pct).join() === '34,33,33');
prueba('empate: va primero el que va antes en la lista', r.filas.map((f) => f.name).join('|') === 'Renta cancha|Utilería|Administración');
r = rubrosEgreso([{ name: 'Préstamo', total: 50 }, { name: 'Servicios', total: 25 }, { name: 'Utilería', total: 25 }]);
prueba('lo que no es rubro se junta en Otros', r.filas[0].name === OTROS && r.filas[0].total === 75 && r.filas[0].claves.join() === 'Préstamo,Servicios');
prueba('Otros sale con su %', r.filas[0].pct === 75 && r.filas[1].pct === 25);
r = rubrosEgreso([{ name: 'Utilería', total: 10 }, { name: 'Otra cosa', total: 10 }]);
prueba('empate con Otros: el rubro va primero', r.filas[0].name === 'Utilería');
r = rubrosEgreso([{ name: 'Renta cancha', total: 100000 }, { name: 'Administración', total: 1 }]);
prueba('el más chico tiene barra mínima de 3', r.filas[1].ancho === 3 && r.filas[1].pct === 0 && suma(r) === 100);
r = rubrosEgreso([{ name: ' Utilería ', total: 0.1 }, { name: 'Utilería', total: 0.2 }]);
prueba('suma en centavos sin error de punto flotante (0.1 + 0.2)', r.total === 0.3 && r.filas.length === 1);
const diez = RUBROS_EGRESO.map((name, i) => ({ name, total: 1000 + i * 7.77 }));
r = rubrosEgreso(diez);
prueba('los 10 rubros: los % suman 100 y van de mayor a menor', suma(r) === 100 && r.filas.length === 10 && r.filas.every((f, i, a) => !i || a[i - 1].total >= f.total));
prueba('mayor = el primero', r.mayor === r.filas[0]);

if (fallas.length) { console.error('qa-rubros FALLÓ:\n - ' + fallas.join('\n - ')); process.exit(1); }
console.log('qa-rubros: ' + ok + '/' + ok + ' pruebas');
