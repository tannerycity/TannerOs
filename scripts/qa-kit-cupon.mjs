/* KIT DEL CUPÓN (30/11/2026): la parte sin DOM de la historia de Instagram.
 *   · el titular dice el beneficio en grande (%, pesos, regalo, nombre y número);
 *   · las condiciones sólo dicen lo que aplica;
 *   · el archivo lleva el código y el QR muestra la tienda sin "https://".
 */
import { titularDe, condicionesDe, nombreArchivo, dominioDe, HISTORIA } from '../v2/catalogo/kit-cupon.js';

const casos = [];
const revisa = (n, ok, d = '') => casos.push({ n, ok, d });

revisa('porcentaje: "10% DE DESCUENTO"', titularDe({ kind: 'descuento', discountType: 'pct', discountValue: 10 }).grande === '10% DE DESCUENTO');
revisa('pesos: "$200 DE DESCUENTO"', titularDe({ kind: 'descuento', discountType: 'amount', discountValue: 200 }).grande === '$200 DE DESCUENTO', titularDe({ kind: 'descuento', discountType: 'amount', discountValue: 200 }).grande);
revisa('regalo con su nombre', (t => t.grande === 'REGALO' && /Gorra Tanner gratis/.test(t.chico))(titularDe({ kind: 'regalo', giftName: 'Gorra Tanner' })));
revisa('nombre y número gratis', titularDe({ kind: 'personalizacion' }).grande === 'NOMBRE Y NÚMERO GRATIS');
revisa('condiciones completas', condicionesDe({ minPurchase: 1500, endsOn: '2026-12-31', maxUsesPerCustomer: 1 }) === 'En compras desde $1,500 · Válido hasta el 31 de diciembre · Una vez por persona', condicionesDe({ minPurchase: 1500, endsOn: '2026-12-31', maxUsesPerCustomer: 1 }));
revisa('sin condiciones, nada', condicionesDe({}) === '');
revisa('el archivo lleva el código', nombreArchivo({ code: 'MICHEL2026' }, 'pdf') === 'Cupon-MICHEL2026.pdf' && nombreArchivo({ code: 'MICHEL2026' }, 'png') === 'Cupon-MICHEL2026.png');
revisa('el QR muestra la tienda sin https', dominioDe('https://app.tannerycity.com/tienda/?codigo=MICHEL2026') === 'app.tannerycity.com/tienda');
revisa('formato historia 1080 × 1920', HISTORIA.w === 1080 && HISTORIA.h === 1920);

const fallas = casos.filter(c => !c.ok);
for (const c of casos) console.log(`${c.ok ? 'OK   ' : 'FALLA'} ${c.n}${c.ok ? '' : ` · ${c.d}`}`);
if (fallas.length) { console.error(`\nKit del cupón FALLÓ · ${fallas.length} de ${casos.length}`); process.exit(1); }
console.log(`\nKit del cupón OK · ${casos.length} casos: titular, condiciones, archivo y QR`);
