/* PRUEBA SOCIAL (21/12/2026, h137): lo que dice la tienda de lo vendido.
 *   · redondea hacia abajo igual que private.cifra_publica;
 *   · debajo de 50 no dice nada; luego hitos redondos (h141);
 *   · el pie de Catálogo suma lo de fuera y lo de en línea.
 */
import { cifraPublica, textoLoUsan, pieDeCatalogo } from '../v2/prueba-social.js';

const casos = [];
const revisa = (n, ok, d = '') => casos.push({ n, ok, d });

revisa('debajo de 50 no dice nada (ni +10 ni +20)', cifraPublica(49) === null && cifraPublica(15) === null && cifraPublica(0) === null && cifraPublica(null) === null);
revisa('50 a 99 → +50', cifraPublica(50) === 50 && cifraPublica(99) === 50);
revisa('115 → +100 y 199 → +100', cifraPublica(115) === 100 && cifraPublica(199) === 100);
revisa('de 100 en 100 hasta 499', cifraPublica(250) === 200 && cifraPublica(499) === 400);
revisa('500 a 999 → +500', cifraPublica(500) === 500 && cifraPublica(999) === 500);
revisa('de mil en mil', cifraPublica(1234) === 1000 && cifraPublica(2345) === 2000);
revisa('texto con miles', textoLoUsan(2000) === 'Ya lo usan +2,000 Tanners', textoLoUsan(2000));
revisa('texto de +100', textoLoUsan(100) === 'Ya lo usan +100 Tanners');
revisa('sin cifra, sin texto', textoLoUsan(null) === '');
revisa('pie: suma lo de fuera y lo de en línea', pieDeCatalogo(100, 15) === 'En la tienda dice "Ya lo usan +100 Tanners" (15 en línea + 100 fuera = 115).', pieDeCatalogo(100, 15));
revisa('pie: aún no llega a 50', pieDeCatalogo('', 15) === 'Sale a partir de 50 vendidos. Llevas 15 en línea.', pieDeCatalogo('', 15));

const fallas = casos.filter(c => !c.ok);
for (const c of casos) console.log(`${c.ok ? 'OK   ' : 'FALLA'} ${c.n}${c.ok ? '' : ` · ${c.d}`}`);
if (fallas.length) { console.error(`\nPrueba social FALLÓ · ${fallas.length} de ${casos.length}`); process.exit(1); }
console.log(`\nPrueba social OK · ${casos.length} casos: hitos, mínimo de 50 y el pie de Catálogo`);
