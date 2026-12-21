/* PRUEBA SOCIAL (21/12/2026, h137): lo que dice la tienda de lo vendido.
 *   · redondea hacia abajo igual que private.cifra_publica;
 *   · debajo de 10 no dice nada;
 *   · el pie de Catálogo suma lo de fuera y lo de en línea.
 */
import { cifraPublica, textoLoUsan, pieDeCatalogo } from '../v2/prueba-social.js';

const casos = [];
const revisa = (n, ok, d = '') => casos.push({ n, ok, d });

revisa('debajo de 10 no dice nada', cifraPublica(9) === null && cifraPublica(0) === null && cifraPublica(null) === null);
revisa('15 → 10', cifraPublica(15) === 10);
revisa('99 → 90', cifraPublica(99) === 90);
revisa('115 → 100', cifraPublica(115) === 100);
revisa('149 → 100 y 150 → 150', cifraPublica(149) === 100 && cifraPublica(150) === 150);
revisa('1,234 → 1,200', cifraPublica(1234) === 1200);
revisa('texto con miles', textoLoUsan(1200) === 'Ya lo usan +1,200 Tanners', textoLoUsan(1200));
revisa('texto de +100', textoLoUsan(100) === 'Ya lo usan +100 Tanners');
revisa('sin cifra, sin texto', textoLoUsan(null) === '');
revisa('pie: suma lo de fuera y lo de en línea', pieDeCatalogo(100, 15) === 'En la tienda dice "Ya lo usan +100 Tanners" (15 en línea + 100 fuera = 115).', pieDeCatalogo(100, 15));
revisa('pie: aún no llega a 10', pieDeCatalogo('', 4) === 'Sale a partir de 10 vendidos. Llevas 4 en línea.', pieDeCatalogo('', 4));

const fallas = casos.filter(c => !c.ok);
for (const c of casos) console.log(`${c.ok ? 'OK   ' : 'FALLA'} ${c.n}${c.ok ? '' : ` · ${c.d}`}`);
if (fallas.length) { console.error(`\nPrueba social FALLÓ · ${fallas.length} de ${casos.length}`); process.exit(1); }
console.log(`\nPrueba social OK · ${casos.length} casos: redondeo, mínimo de 10 y el pie de Catálogo`);
