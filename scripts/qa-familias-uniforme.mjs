// El uniforme del Tanner (h120, 10/12/2026), sin navegador.
//
// Presidencia: tallas del último pedido (si no hay, se preguntan y se
// recuerdan); apartar se quita, todo termina en la tienda; uniformado = 2
// jerseys, "literal". Revisa v2/familias/uniforme.js con un Kit Dúo como el
// de producción: 2 jerseys a elegir + short.
import { register } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const RAIZ = path.resolve(new URL('..', import.meta.url).pathname);
// Los módulos del navegador importan con rutas absolutas del sitio (/v2/...).
register('data:text/javascript,' + encodeURIComponent(`
  export async function resolve(s, c, n) {
    if (s.startsWith('/v2/') || s.startsWith('/pedido/')) return n(${JSON.stringify(pathToFileURL(RAIZ).href)} + s, c);
    return n(s, c);
  }`));
const U = await import('/v2/familias/uniforme.js');
const T = await import('/v2/tienda.js');
const C = await import('/pedido/carrito.js');

let corridas = 0, fallos = 0;
const revisa = (n, ok, d = '') => { corridas++; if (!ok) { fallos++; console.error(` - ${n}${d ? ` :: ${d}` : ''}`); } };

// ---------- Semáforo ----------
const e = (j) => U.estadoUniforme(j, 'Ana');
revisa('sin pedidos: rojo, pide, con alerta', e({}).clave === 'sin' && e({}).pide && e({}).alerta && e({}).tiene === 0);
revisa('1 jersey entregado: le falta 1', e({ entregados: 1 }).clave === 'le_falta' && /le falta 1 uniforme$/.test(e({ entregados: 1 }).titulo));
revisa('2 entregados: uniformado, SIN alerta y sin formulario', e({ entregados: 2 }).clave === 'uniformado' && !e({ entregados: 2 }).alerta && !e({ entregados: 2 }).pide);
revisa('Kit Dúo en producción (2 en camino): en camino, sin alerta', e({ enCamino: 2 }).clave === 'en_camino' && !e({ enCamino: 2 }).alerta);
revisa('1 entregado + 1 en camino: en camino', e({ entregados: 1, enCamino: 1 }).clave === 'en_camino');
revisa('pedido sin pagar: por pagar, con alerta, sin formulario', e({ porPagar: 2 }).clave === 'por_pagar' && e({ porPagar: 2 }).alerta && !e({ porPagar: 2 }).pide);
revisa('más de 2 no rompe la cuenta', e({ entregados: 5 }).tiene === 2 && e({ entregados: 5 }).clave === 'uniformado');
revisa('basura del servidor = sin uniforme', e({ entregados: 'x', enCamino: -3 }).clave === 'sin');

// ---------- Niño o Adulto ----------
const HOY = new Date('2026-12-10T12:00:00');
const kit = {
  id: 'kit-duo', name: 'Kit Dúo', price_adult: 1500, price_kid: 1299,
  pieces: [
    { pool: ['j-wet', 'j-black', 'j-lech'], poolName: 'Jersey a elegir', qty: 2 },
    { product_id: 'short', name: 'Short', qty: 1, sizes: ['8', '10', '12', '14', 'S', 'M'] }
  ]
};
const productos = [
  { id: 'j-wet', name: 'Jersey "Wet Blue" - Home Edition', sizes: ['8', '10', '12', '14', 'S', 'M'], personalizable: true, price: 699 },
  { id: 'j-black', name: 'Jersey "Black Edition"', sizes: ['8', '10', '12', '14', 'S', 'M'], personalizable: true, price: 699 },
  { id: 'j-lech', name: 'Jersey "Lechuguilla Edition"', sizes: ['10', '12', '14'], personalizable: true, price: 699 },
  { id: 'short', name: 'Short', sizes: ['8', '10', '12', '14', 'S', 'M'], price: 350 }
];
const K = T.conOpcionesDeKit(kit, productos);
revisa('10 años: Niño', U.tierDelTanner(K, { birth_date: '2016-05-01' }, HOY) === 'Niño');
revisa('16 años: Adulto', U.tierDelTanner(K, { birth_date: '2010-01-01' }, HOY) === 'Adulto');
revisa('sin fecha, T10: Niño', U.tierDelTanner(K, { category: 'T10' }, HOY) === 'Niño');
revisa('sin fecha, Sub-17: Adulto', U.tierDelTanner(K, { category: 'Sub-17' }, HOY) === 'Adulto');
revisa('sin fecha, Baby Tanner: Niño', U.tierDelTanner(K, { category: 'Baby Tanner' }, HOY) === 'Niño');
revisa('sin fecha ni categoría: la familia elige', U.tierDelTanner(K, {}, HOY) === null);
revisa('kit de un solo precio: ese', U.tierDelTanner({ ...K, price_kid: 0 }, { birth_date: '2016-05-01' }, HOY) === 'Adulto');

// ---------- Tallas por tipo ----------
const grupos = U.gruposDeTalla(K, { 'elige0#0': 'j-wet', 'elige0#1': 'j-lech' });
revisa('la talla se pregunta por tipo: Jersey y Short', grupos.map(g => g.tipo).join(',') === 'Jersey,Short', JSON.stringify(grupos));
revisa('el grupo Jersey cubre los 2 jerseys a elegir', grupos[0].ranuras.length === 2);
revisa('sólo tallas que existen en TODOS los jerseys elegidos', grupos[0].tallas.join(',') === '10,12,14', grupos[0].tallas.join(','));

const ultimo = { createdAt: '2026-03-01T12:00:00Z', items: [
  { productId: 'j-black', talla: '12' }, { productId: 'short', talla: '12' }, { productId: 'gorra', talla: 'U', description: 'Gorra' }] };
const conocidas = U.tallasConocidas(ultimo, productos, {});
revisa('del último pedido: jersey 12 y short 12', conocidas.Jersey === '12' && conocidas.Short === '12', JSON.stringify(conocidas));
revisa('lo que la familia eligió en el teléfono manda sobre el pedido viejo', U.tallasConocidas(ultimo, productos, { Jersey: '14' }).Jersey === '14');

// ---------- El kit ya lleno ----------
const tanner = { first_name: 'Ana Sofía', jersey_number: 7, birth_date: '2015-02-02' };
const op = U.kitDelTanner(K, { player: tanner, conocidas, hoy: HOY });
revisa('jerseys a elegir: 2 distintos, ya elegidos', op.elegidos['elige0#0'] && op.elegidos['elige0#1'] && op.elegidos['elige0#0'] !== op.elegidos['elige0#1'], JSON.stringify(op.elegidos));
revisa('espalda: primer nombre y su número', op.nombre === 'Ana' && op.numero === '7');
revisa('Niño por su edad', op.tier === 'Niño');
revisa('con tallas conocidas no falta nada', U.faltantes(K, op).length === 0, JSON.stringify(U.faltantes(K, op)));
const r = U.linea(K, op);
revisa('el kit sale listo para la tienda', r.ok && r.linea.kind === 'bundle' && r.linea.tier === 'Niño' && r.linea.piezas.length === 3, JSON.stringify(r));
revisa('con nombre, número y las tallas del último pedido', r.ok && r.linea.personalizationName && r.linea.numero === '7' && r.linea.piezas.every(p => p.talla === '12'), JSON.stringify(r.linea?.piezas));

const nuevo = U.kitDelTanner(K, { player: { first_name: 'Leo' }, conocidas: {}, hoy: HOY });
revisa('sin historia: pregunta las tallas (y niño/adulto)', JSON.stringify(U.faltantes(K, nuevo)) === JSON.stringify(['tier', 'talla:Jersey', 'talla:Short']), JSON.stringify(U.faltantes(K, nuevo)));
revisa('sin tallas no deja pasar, y dice qué falta', !U.linea(K, { ...nuevo, tier: 'Niño' }).ok && /talla/i.test(U.linea(K, { ...nuevo, tier: 'Niño' }).motivo));
const conT = U.conTallaDeTipo(K, U.conTallaDeTipo(K, { ...nuevo, tier: 'Niño' }, 'Jersey', '10'), 'Short', '10');
revisa('una talla por tipo llena todas sus piezas', U.linea(K, conT).ok && U.linea(K, conT).linea.piezas.every(p => p.talla === '10'));
revisa('número que no es número: se ignora, no se estampa mal', U.kitDelTanner(K, { player: { jersey_number: 'abc' } }).numero === '');

// Cambiar a un jersey que no tiene la talla elegida la borra.
const conS = U.conTallaDeTipo(K, { ...op, elegidos: { 'elige0#0': 'j-wet', 'elige0#1': 'j-black' } }, 'Jersey', 'S');
const aLech = U.conJersey(K, conS, 'elige0#1', 'j-lech');
revisa('cambiar a un jersey sin esa talla borra la talla, no la inventa', aLech.elegidos['elige0#1'] === 'j-lech' && !aLech.tallas['elige0#1'] && aLech.tallas['elige0#0'] === 'S');

// ---------- A la tienda ----------
const ahora = Date.parse('2026-12-10T12:00:00Z');
const previo = JSON.stringify({ v: 1, at: ahora - 3600e3, lineas: { 'x|y': { kind: 'product', productId: 'short', cantidad: 1, precioUnitario: 350, total: 350 } } });
const deja = JSON.parse(U.carritoParaTienda(previo, [r.linea], ahora));
revisa('se deja con la forma que la tienda restaura (v1)', deja.v === 1 && deja.at === ahora);
revisa('se SUMA a lo que ya estaba en la tienda', Object.keys(deja.lineas).length === 2 && deja.lineas['x|y']);
revisa('con la llave que la tienda usa para ese kit', !!deja.lineas[T.llaveDeCarrito(r.linea)]);
// La prueba que importa: la tienda, al abrir, se queda con el kit.
const restaurado = C.restauraCarrito(U.carritoParaTienda(previo, [r.linea], Date.now()), { products: productos, bundles: [kit] }, Date.now());
revisa('la tienda, al abrir, restaura el kit (pedido/carrito.js)', Object.values(restaurado).some(l => l.kind === 'bundle' && l.bundleId === 'kit-duo'), JSON.stringify(Object.keys(restaurado)));
const viejo = JSON.stringify({ v: 1, at: ahora - 20 * 86400e3, lineas: { a: { kind: 'product' } } });
revisa('un carrito de hace 3 semanas no se arrastra', Object.keys(JSON.parse(U.carritoParaTienda(viejo, [r.linea], ahora)).lineas).length === 1);
revisa('lo guardado roto no truena', Object.keys(JSON.parse(U.carritoParaTienda('{roto', [r.linea], ahora)).lineas).length === 1);

if (fallos) { console.error(`Uniforme del Tanner FAILED · ${fallos} de ${corridas}`); process.exit(1); }
console.log(`Uniforme del Tanner OK · ${corridas} revisiones: semáforo de 2 jerseys, Niño/Adulto, tallas del último pedido, kit ya lleno y carrito a la tienda`);
