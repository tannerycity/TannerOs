// Bodega y proveedores (24/12/2026, corte del viernes fase 2).
import { mangaDe, porPedir, sumaPiezas, renglonesDeBodega, stockDe, planDeBodega, porProveedor, hojaDeProveedor, nombreConProveedor, totalDeBodega, tallaDe } from '../v2/pedidos/bodega.js';
import { hojaProveedor, resumenDelCorte } from '../v2/produccion/hoja.js';

let fallos = 0, corridas = 0;
function revisa(nombre, ok, detalle) { corridas++; if (!ok) { fallos++; console.error(` - ${nombre}${detalle ? `\n   ${detalle}` : ''}`); } }

const gorra = (orderId, x = {}) => ({ orderId, productId: 'cap', talla: 'Universal', quantity: 1, ...x });
const jersey = (orderId, x = {}) => ({ orderId, productId: 'jer', productName: 'Jersey "Black"', talla: 'M', quantity: 1, manga: 'corta', ...x });

// planDeBodega
let p = planDeBodega(['a'], [gorra('a', { quantity: 2 })], { cap: { 'Universal|': 3 } });
revisa('hay 3 gorras y piden 2: sale de bodega', p.deBodega.join() === 'a' && p.aProducir.length === 0);
revisa('la bodega se descuenta en el plan', p.queda.cap['Universal|'] === 1);
p = planDeBodega(['a', 'b'], [gorra('a', { quantity: 2 }), gorra('b', { quantity: 2 })], { cap: { 'Universal|': 3 } });
revisa('no se promete la misma pieza dos veces: el segundo va a producir', p.deBodega.join() === 'a' && p.aProducir.join() === 'b');
p = planDeBodega(['a'], [jersey('a', { nombrePers: 'LEO' })], { jer: { 'M|corta': 5 } });
revisa('con nombre sale de bodega y queda por estampar', p.deBodega.join() === 'a' && p.porEstampar.join() === 'a');
p = planDeBodega(['a'], [jersey('a', { numero: '10' })], { jer: { 'M|corta': 5 } });
revisa('con número también', p.deBodega.join() === 'a' && p.porEstampar.join() === 'a');
p = planDeBodega(['a'], [jersey('a', { manga: 'larga', nombrePers: 'LEO' })], { jer: { 'M|corta': 5 } });
revisa('manga larga no sale de la corta', p.aProducir.join() === 'a' && !p.porEstampar.length);
p = planDeBodega(['a'], [jersey('a', { manga: null })], { jer: { 'M|corta': 5 } });
revisa('jersey sin manga definida no se adivina', p.aProducir.join() === 'a' && mangaDe(jersey('a', { manga: null })) === '?');
p = planDeBodega(['a'], [jersey('a')], { jer: { 'M|corta': 5 } });
revisa('liso sale y no se estampa', p.deBodega.join() === 'a' && !p.porEstampar.length);
p = planDeBodega(['a'], [jersey('a'), gorra('a')], { jer: { 'M|corta': 5 } });
revisa('si una pieza no está, todo el pedido va a producir', p.aProducir.join() === 'a' && p.queda.jer['M|corta'] === 5);
p = planDeBodega(['a'], [jersey('a', { talla: 'L' })], { jer: { 'M|corta': 5 } });
revisa('otra talla no cuenta', p.aProducir.join() === 'a');
p = planDeBodega(['a'], [{ orderId: 'a', description: 'Algo suelto', quantity: 1 }], {});
revisa('pieza sin producto: a producir', p.aProducir.join() === 'a');
p = planDeBodega(['a'], [], { cap: { 'Universal|': 3 } });
revisa('pedido sin piezas no sale de bodega', p.aProducir.join() === 'a');
p = planDeBodega(['a'], [{ orderId: 'a', productId: 'cap', quantity: 1 }], { cap: { 'Única|': 1 } });
revisa('sin talla cuenta como "Única" (igual que la base)', p.deBodega.join() === 'a' && tallaDe({}) === 'Única');
p = planDeBodega(['a'], [gorra('a')], null);
revisa('sin bodega todo va a producir y no truena', p.aProducir.join() === 'a');
const stock = { cap: { 'Universal|': 2 } };
planDeBodega(['a'], [gorra('a', { quantity: 2 })], stock);
revisa('no modifica la bodega original', stock.cap['Universal|'] === 2);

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
const t = totalDeBodega([{ celdas: [{ hay: 2 }, { hay: 1 }] }, { celdas: [] }, { celdas: [{ hay: 4 }] }]);
revisa('total de bodega: piezas y productos con piezas', t.piezas === 7 && t.conPiezas === 2);

// porPedir: siempre 3; con 1 o menos se pide lo que falta.
const prod = (...celdas) => [{ id: 'jer', name: 'Jersey "Black"', category: 'jersey', supplier: null, celdas: celdas.map(([talla, manga, hay, enCamino = 0, meta = 3]) => ({ talla, manga, hay, enCamino, meta })) }];
const pide = (...c) => porPedir(prod(...c)).map(x => x.cantidad).join();
revisa('quedan 3 o 2: no se pide', pide(['M', 'corta', 3], ['L', 'corta', 2]) === '');
revisa('queda 1: se piden 2', pide(['M', 'corta', 1]) === '2');
revisa('no queda: se piden 3', pide(['M', 'corta', 0]) === '3');
revisa('hay 5: no se pide', pide(['M', 'corta', 5]) === '');
revisa('lo que viene en camino cuenta: no se pide dos veces', pide(['M', 'corta', 1, 2]) === '' && pide(['M', 'corta', 0, 1]) === '2');
revisa('"Sin reponer" no se pide', pide(['M', 'corta', 0, 0, 0]) === '');
revisa('una talla nunca contada no se pide sola', porPedir([{ id: 'x', name: 'Short', celdas: [] }]).length === 0);
{
  const ps = prod(['M', 'corta', 3], ['M', 'larga', 3]), pl = planDeBodega(['a', 'b'], [jersey('a'), jersey('b')], stockDe(ps)), r = porPedir(ps, pl.queda);
  revisa('el corte aparta 2 de 3: queda 1 y se piden 2, sólo de esa manga', r.length === 1 && r[0].manga === 'corta' && r[0].hay === 1 && r[0].cantidad === 2, JSON.stringify(r));
  const f = renglonesDeBodega(r);
  revisa('en el PDF va liso y con sus piezas', sumaPiezas(f) === 2 && !f[0].nombrePers && !f[0].numero && /^Liso/.test(f[0].obs) && !JSON.stringify(f).match(/cost|price|precio/i));
  const h = resumenDelCorte(hojaProveedor([...f, jersey('c', { categoria: 'jersey', nombrePers: 'ANA' })]));
  revisa('el resumen suma pedidos + bodega', h.piezas === 3, JSON.stringify(h));
}

console.log(fallos ? `✗ ${fallos} de ${corridas} revisiones fallaron` : `✓ Bodega y proveedores: ${corridas} revisiones`);
process.exit(fallos ? 1 : 0);
