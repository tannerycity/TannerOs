/* AHORRO DEL KIT (24/12/2026): "Ahorras hasta $X vs. por separado".
 *   · cada pieza cuenta con su precio suelto de hoy;
 *   · la pieza a elegir cuenta con su opción más barata (nunca se infla);
 *   · niño contra niño y adulto contra adulto, se dice el mayor;
 *   · sin precio o con menos de $50, no se dice nada.
 */
import { ahorroDeKit } from '../v2/tienda.js';

const casos = [];
const revisa = (n, ok, d = '') => casos.push({ n, ok, d });
const P = [{ id:'j', price:799, priceKid:599 }, { id:'j2', price:699 }, { id:'s', price:350 }, { id:'c', price:200 }];

revisa('suma de piezas menos el kit', ahorroDeKit({ price_adult:1200, pieces:[{ product_id:'j' }, { product_id:'s' }, { product_id:'c' }] }, P) === 149);
revisa('a elegir cuenta con la más barata y respeta la cantidad', ahorroDeKit({ price_adult:1299, pieces:[{ pool:['j','j2'], qty:2 }, { product_id:'s' }] }, P) === 449);
revisa('niño y adulto: dice el mayor', ahorroDeKit({ price_adult:1000, price_kid:800, pieces:[{ product_id:'j' }, { product_id:'s' }] }, P) === 149, String(ahorroDeKit({ price_adult:1000, price_kid:800, pieces:[{ product_id:'j' }, { product_id:'s' }] }, P)));
revisa('niño: 599+350 contra 800 = 149', ahorroDeKit({ price_adult:1149, price_kid:800, pieces:[{ product_id:'j' }, { product_id:'s' }] }, P) === 149);
revisa('menos de $50 no se dice', ahorroDeKit({ price_adult:1340, pieces:[{ product_id:'j' }, { product_id:'s' }, { product_id:'c' }] }, P) === null);
revisa('una pieza sin precio: no se dice', ahorroDeKit({ price_adult:500, pieces:[{ product_id:'zz' }] }, P) === null);
revisa('kit más caro que sus piezas: no se dice', ahorroDeKit({ price_adult:2000, pieces:[{ product_id:'j' }] }, P) === null);

const fallas = casos.filter(c => !c.ok);
for (const c of casos) console.log(`${c.ok ? 'OK   ' : 'FALLA'} ${c.n}${c.ok ? '' : ` · ${c.d}`}`);
if (fallas.length) { console.error(`\nAhorro del kit FALLÓ · ${fallas.length} de ${casos.length}`); process.exit(1); }
console.log(`\nAhorro del kit OK · ${casos.length} casos: piezas sueltas, la opción más barata, niño y adulto, y el mínimo de $50`);
