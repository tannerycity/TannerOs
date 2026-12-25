// Bodega y proveedores (24/12/2026, corte del viernes fase 2).
import { planDeBodega, porProveedor, hojaDeProveedor, nombreConProveedor, totalDeBodega, tallaDe } from '../v2/pedidos/bodega.js';

let fallos = 0, corridas = 0;
function revisa(nombre, ok, detalle) { corridas++; if (!ok) { fallos++; console.error(` - ${nombre}${detalle ? `\n   ${detalle}` : ''}`); } }

const gorra = (orderId, x = {}) => ({ orderId, productId: 'cap', talla: 'Universal', quantity: 1, ...x });
const jersey = (orderId, x = {}) => ({ orderId, productId: 'jer', talla: 'M', quantity: 1, manga: 'corta', ...x });

// planDeBodega
let p = planDeBodega(['a'], [gorra('a', { quantity: 2 })], { cap: { Universal: 3 } });
revisa('hay 3 gorras y piden 2: sale de bodega', p.deBodega.join() === 'a' && p.aProducir.length === 0);
revisa('la bodega se descuenta en el plan', p.queda.cap.Universal === 1);
p = planDeBodega(['a', 'b'], [gorra('a', { quantity: 2 }), gorra('b', { quantity: 2 })], { cap: { Universal: 3 } });
revisa('no se promete la misma pieza dos veces: el segundo va a producir', p.deBodega.join() === 'a' && p.aProducir.join() === 'b');
p = planDeBodega(['a'], [jersey('a', { nombrePers: 'LEO' })], { jer: { M: 5 } });
revisa('con nombre se estampa: va a producir aunque haya en bodega', p.aProducir.join() === 'a');
p = planDeBodega(['a'], [jersey('a', { numero: '10' })], { jer: { M: 5 } });
revisa('con número también va a producir', p.aProducir.join() === 'a');
p = planDeBodega(['a'], [jersey('a'), gorra('a')], { jer: { M: 5 } });
revisa('si una pieza no está, todo el pedido va a producir', p.aProducir.join() === 'a' && p.queda.jer.M === 5);
p = planDeBodega(['a'], [jersey('a', { talla: 'L' })], { jer: { M: 5 } });
revisa('otra talla no cuenta', p.aProducir.join() === 'a');
p = planDeBodega(['a'], [{ orderId: 'a', description: 'Algo suelto', quantity: 1 }], {});
revisa('pieza sin producto: a producir', p.aProducir.join() === 'a');
p = planDeBodega(['a'], [], { cap: { Universal: 3 } });
revisa('pedido sin piezas no sale de bodega', p.aProducir.join() === 'a');
p = planDeBodega(['a'], [{ orderId: 'a', productId: 'cap', quantity: 1 }], { cap: { 'Única': 1 } });
revisa('sin talla cuenta como "Única" (igual que la base)', p.deBodega.join() === 'a' && tallaDe({}) === 'Única');
p = planDeBodega(['a'], [gorra('a')], null);
revisa('sin bodega todo va a producir y no truena', p.aProducir.join() === 'a');
const stock = { cap: { Universal: 2 } };
planDeBodega(['a'], [gorra('a', { quantity: 2 })], stock);
revisa('no modifica la bodega original', stock.cap.Universal === 2);

// porProveedor
const items = [jersey('a'), gorra('a', { proveedor: 'Mockap' }), { orderId: 'b', productId: 'tee', talla: 'M', quantity: 2, proveedor: 'Estudio Nueve Uno' }, jersey('b', { proveedor: 'tremor' })];
const g = porProveedor(items, 'Tremor');
revisa('tres proveedores: el principal primero', g.map(x => x.proveedor).join('|') === 'Tremor|Estudio Nueve Uno|Mockap', g.map(x => x.proveedor).join('|'));
revisa('sin proveedor = el principal, y "tremor" es el mismo que "Tremor"', g[0].items.length === 2);
revisa('cuenta piezas por proveedor', g[1].piezas === 2 && g[2].piezas === 1);
revisa('todo del principal: un solo grupo', porProveedor([jersey('a')], 'Tremor').length === 1);
revisa('sin piezas: ningún grupo', porProveedor([], 'Tremor').length === 0);
const h = hojaDeProveedor({ batch: { folio: 'TC-0003', supplierName: 'Tremor' }, items }, g[2]);
revisa('la hoja de un proveedor sólo trae lo suyo y su nombre', h.items.length === 1 && h.batch.supplierName === 'Mockap' && h.batch.folio === 'TC-0003');
revisa('el PDF lleva el proveedor en el nombre cuando son varios', nombreConProveedor('Pedido-TC-0003.pdf', 'Estudio Nueve Uno', true) === 'Pedido-TC-0003-estudio-nueve-uno.pdf', nombreConProveedor('Pedido-TC-0003.pdf', 'Estudio Nueve Uno', true));
revisa('con uno solo, el nombre de siempre', nombreConProveedor('Pedido-TC-0003.pdf', 'Tremor', false) === 'Pedido-TC-0003.pdf');

// totalDeBodega
const t = totalDeBodega([{ stock: { M: 2, L: 1 } }, { stock: {} }, { stock: { Universal: 4 } }]);
revisa('total de bodega: piezas y productos con piezas', t.piezas === 7 && t.conPiezas === 2);

console.log(fallos ? `✗ ${fallos} de ${corridas} revisiones fallaron` : `✓ Bodega y proveedores: ${corridas} revisiones`);
process.exit(fallos ? 1 : 0);
