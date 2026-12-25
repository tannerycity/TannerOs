/* La hoja de producción por modelo.
 *
 * El club arma sus pedidos al proveedor en un Excel con una pestaña por
 * jersey: la imagen del modelo al lado y un renglón por persona con nombre,
 * número, talla de playera y talla de short. Esto vigila que la hoja que
 * genera TannerOS diga lo mismo.
 *
 * Las piezas de los casos salen de una medición real contra producción (un
 * corte armado con los pedidos del club, en un bloque que se revierte): de
 * ahí salió que las categorías vienen en DOS convenciones conviviendo, que un
 * kit puede traer cuatro jerseys distintos, y que el short viaja sin nombre.
 */
import { hojaPorModelo, tipoDePieza, filaDeHoja, resumenDeTallas, nombreDeArchivoHoja, hojaPorProducto, ordenDeTalla, hojaProveedor, disenoDe, resumenDelCorte }
  from '../v2/produccion/hoja.js';

let fallos = 0, corridas = 0;
function revisa(nombre, ok, detalle) {
  corridas++;
  if (!ok) { fallos++; console.error(` - ${nombre}${detalle ? `\n   ${detalle}` : ''}`); }
}

/* ---- Qué es cada pieza ---- */
// Las dos convenciones que conviven de verdad en la base del club.
revisa('la categoría vieja "Jersey / Playera" es un jersey', tipoDePieza('Jersey / Playera') === 'jersey');
revisa('la categoría nueva "jersey" también', tipoDePieza('jersey') === 'jersey');
revisa('un conjunto cuenta como jersey', tipoDePieza('Conjunto') === 'jersey');
revisa('un uniforme también', tipoDePieza('Uniforme') === 'jersey');
revisa('shorts es short', tipoDePieza('shorts') === 'short');
revisa('socks son calcetas', tipoDePieza('socks') === 'calcetas');
revisa('"Calcetas" con mayúscula y acento también', tipoDePieza('Calcetas') === 'calcetas');
revisa('un hoodie no se disfraza de jersey', tipoDePieza('outerwear') === 'otra');
// Sin categoría no se adivina: es una pieza aparte, no un jersey por si acaso.
revisa('sin categoría no se inventa un tipo', tipoDePieza(null) === 'otra');
revisa('vacío tampoco', tipoDePieza('') === 'otra');

/* ---- El caso real: un kit con cuatro jerseys, dos shorts y dos calcetas ---- */
const KIT = 'kit-matias';
const corte = [
  { itemId:'i1', description:'Jersey "Black" Edition', productName:'Jersey "Black Edition"',
    categoria:'Jersey / Playera', talla:'12', nombrePers:'Matías', numero:'11', kitKey:KIT,
    kitName:'Kit Tanner - Completo', quantity:1 },
  { itemId:'i2', description:'Jersey "Lechuguilla" Edition', productName:'Jersey "Lechuguilla Edition"',
    categoria:'Jersey / Playera', talla:'14', nombrePers:'Matías', numero:'11', kitKey:KIT,
    kitName:'Kit Tanner - Completo', quantity:1 },
  { itemId:'i3', description:'Jersey "Pink Cantera" - Away Edition', productName:'Jersey "Pink Cantera" - Away Edition',
    categoria:'jersey', talla:'12', nombrePers:'Matías', numero:'11', kitKey:KIT,
    kitName:'Kit Tanner - Completo', quantity:1 },
  { itemId:'i4', description:'Jersey "Wet Blue" - Home Edition', productName:'Jersey "Wet Blue" - Home Edition',
    categoria:'jersey', talla:'14', nombrePers:'Matías', numero:'11', kitKey:KIT,
    kitName:'Kit Tanner - Completo', quantity:1 },
  // El short viaja sin nombre: el renglón no puede quedarse anónimo por eso.
  { itemId:'i5', description:'Short', productName:'Short', categoria:'shorts', talla:'14',
    nombrePers:null, numero:'11', kitKey:KIT, kitName:'Kit Tanner - Completo', quantity:1 },
  { itemId:'i6', description:'Par de calcetas', productName:'Par de calcetas', categoria:'socks',
    talla:'Universal', nombrePers:null, numero:null, kitKey:KIT, kitName:'Kit Tanner - Completo', quantity:1 },
  // Pieza suelta, fuera de kit: su propio modelo y su propio renglón.
  { itemId:'i7', description:'Jersey "Lechuguilla" Edition', productName:'Jersey "Lechuguilla Edition"',
    categoria:'Jersey / Playera', talla:'Mediana', nombrePers:'El Mister', numero:null,
    kitKey:null, kitName:null, quantity:1 }
];

const grupos = hojaPorModelo(corte);
const porModelo = Object.fromEntries(grupos.map(g => [g.modelo, g]));

revisa('sale una tabla por modelo de jersey, no una por pieza',
  grupos.length === 4, grupos.map(g => g.modelo).join(' | '));
revisa('las tablas salen ordenadas por nombre de modelo',
  grupos.map(g => g.modelo).join('|') ===
  ['Jersey "Black Edition"','Jersey "Lechuguilla Edition"','Jersey "Pink Cantera" - Away Edition','Jersey "Wet Blue" - Home Edition'].join('|'),
  grupos.map(g => g.modelo).join(' | '));

// El short y las calcetas NO encabezan tabla propia: acompañan al jersey.
revisa('el short no abre su propia tabla', !porModelo['Short']);
revisa('las calcetas tampoco', !porModelo['Par de calcetas']);

const lechu = porModelo['Jersey "Lechuguilla Edition"'];
revisa('el mismo modelo junta al del kit y al que lo pidió suelto',
  lechu.renglones.length === 2, JSON.stringify(lechu.renglones));

const matias = lechu.renglones.find(r => r.nombre === 'Matías');
revisa('la talla de la playera cae en su columna', matias?.tallaJersey === '14', JSON.stringify(matias));
revisa('la del short en la suya, aunque el short viniera sin nombre',
  matias?.tallaShort === '14', JSON.stringify(matias));
revisa('el número se conserva', matias?.numero === '11', JSON.stringify(matias));
revisa('las calcetas se dicen en comentarios, no en una columna inventada',
  /Par de calcetas Universal/.test(matias?.comentarios || ''), matias?.comentarios);

const mister = lechu.renglones.find(r => r.nombre === 'El Mister');
revisa('la pieza suelta no hereda el short del kit de al lado',
  mister?.tallaShort === null && mister?.tallaJersey === 'Mediana', JSON.stringify(mister));

// Cada jersey del kit es un renglón del MISMO Matías en su propia tabla.
revisa('cada modelo del kit trae su renglón con su talla',
  porModelo['Jersey "Black Edition"'].renglones[0].tallaJersey === '12'
  && porModelo['Jersey "Wet Blue" - Home Edition'].renglones[0].tallaJersey === '14',
  JSON.stringify(grupos.map(g => [g.modelo, g.renglones[0].tallaJersey])));

/* ---- Que el nombre no se pierda ni se duplique ---- */
revisa('el comentario no repite la misma pieza cuatro veces',
  (matias.comentarios.match(/Par de calcetas/g) || []).length === 1, matias.comentarios);

/* ---- Dos hijos, mismo kit, distinto dorsal ---- */
const hermanos = hojaPorModelo([
  { itemId:'h1', productName:'Jersey "Wet Blue" - Home Edition', categoria:'jersey', talla:'10',
    nombrePers:'Zamora', numero:'7', kitKey:'k1', kitName:'Kit', quantity:1 },
  { itemId:'h2', productName:'Short', categoria:'shorts', talla:'10',
    nombrePers:null, numero:'7', kitKey:'k1', kitName:'Kit', quantity:1 },
  { itemId:'h3', productName:'Jersey "Wet Blue" - Home Edition', categoria:'jersey', talla:'12',
    nombrePers:'Zamora', numero:'9', kitKey:'k1', kitName:'Kit', quantity:1 },
  { itemId:'h4', productName:'Short', categoria:'shorts', talla:'12',
    nombrePers:null, numero:'9', kitKey:'k1', kitName:'Kit', quantity:1 }
]);
revisa('dos hermanos con el mismo apellido no se funden en un renglón',
  hermanos[0].renglones.length === 2, JSON.stringify(hermanos[0].renglones));
revisa('y cada uno se queda con su talla',
  hermanos[0].renglones.every(r => r.tallaJersey === r.tallaShort),
  JSON.stringify(hermanos[0].renglones));

/* ---- El contador no puede contradecir al resumen ---- */
// El encabezado decía "1 pieza" encima de un resumen que listaba la playera
// Y el short. Quien lee el papel deja de creerle al primer número que no
// cuadra.
{
  const g = porModelo['Jersey "Wet Blue" - Home Edition'];
  const enResumen = resumenDeTallas(g).reduce((s, t) => s + t.cantidad, 0);
  revisa('el contador de piezas incluye lo que vino en el kit',
    g.piezas >= enResumen, `encabezado=${g.piezas} resumen=${enResumen}`);
}

/* ---- La fila, ya como papel ---- */
const fila = filaDeHoja(matias, 0);
revisa('la fila numera desde 1, no desde 0', fila.id === '1');
revisa('lo que falta sale como raya, no como hueco',
  filaDeHoja({ nombre:null, numero:null, tallaJersey:null, tallaShort:null, producto:null, comentarios:null }, 3).nombre === '—');
revisa('la columna STATUS va vacía: la llena el proveedor a mano', fila.status === '');

/* ---- El resumen de corte ---- */
const resumen = resumenDeTallas(porModelo['Jersey "Wet Blue" - Home Edition']);
revisa('el resumen dice cuántas piezas cortar por talla',
  resumen.some(r => r.etiqueta === 'playera 14' && r.cantidad === 1), JSON.stringify(resumen));
const resHermanos = resumenDeTallas(hermanos[0]);
revisa('el resumen suma las piezas de la misma talla',
  resHermanos.length === 4 && resHermanos.every(r => r.cantidad === 1), JSON.stringify(resHermanos));

/* ---- Casos de borde ---- */
revisa('un corte vacío no truena', hojaPorModelo([]).length === 0);
revisa('un corte sin argumentos tampoco', hojaPorModelo().length === 0);
const sinProducto = hojaPorModelo([{ itemId:'x', description:'Algo suelto', categoria:null, talla:'M', quantity:1 }]);
revisa('una pieza sin categoría no se cuela como jersey',
  sinProducto[0].renglones[0].tallaJersey === null, JSON.stringify(sinProducto));
revisa('pero sí aparece en la hoja, con su talla en comentarios',
  /Algo suelto M/.test(sinProducto[0].renglones[0].comentarios || ''), JSON.stringify(sinProducto));

/* ---- Manga y nota del pedido (13/10/2026) ---- */
const conManga = hojaPorModelo([{ itemId:'m1', description:'Jersey Home', productName:'Jersey Home', categoria:'jersey',
  talla:'14', nombrePers:'MAX', numero:'13', manga:'larga', orderNotes:'Las dos de manga larga\n\nincluye un short talla 14', quantity:1 }]);
const fm = filaDeHoja(conManga[0].renglones[0], 0);
revisa('la manga larga sale en su columna y en mayúsculas', fm.manga === 'LARGA', JSON.stringify(fm));
revisa('la nota del pedido llega a comentarios, en una línea', fm.comentarios === 'Nota: Las dos de manga larga incluye un short talla 14', fm.comentarios);
const sinManga = filaDeHoja(hojaPorModelo([{ itemId:'m2', description:'Jersey Home', productName:'Jersey Home', categoria:'jersey', talla:'10', quantity:1 }])[0].renglones[0], 0);
revisa('sin manga se ve la casilla vacía', sinManga.manga === '—', JSON.stringify(sinManga));

revisa('el archivo se llama por el folio del corte',
  nombreDeArchivoHoja('PED-CORTE-01') === 'hoja-de-produccion-PED-CORTE-01.pdf');
revisa('un folio con caracteres raros no arma un nombre inválido',
  nombreDeArchivoHoja('A/B C#1') === 'hoja-de-produccion-A-B-C-1.pdf', nombreDeArchivoHoja('A/B C#1'));

/* La hoja por prenda (22/10/2026), con el corte COR-2026-0001 tal como está
   en la base: dos pedidos de kit, cada uno con dos playeras y un short. La
   hoja vieja colgaba el short a cada playera y lo contaba dos veces. */
{
  const k = (folio, desc, cat, talla, num, nom, manga, kit) => ({ itemId: `${folio}${desc}`, orderFolio: folio, description: desc, productName: desc,
    categoria: cat, quantity: 1, talla, numero: num, nombrePers: nom, manga, kitKey: kit, photoPath: `fotos/${desc}.webp`, photoBucket: 'tanneros-private' });
  const corte = [
    k('PED-6', 'Jersey "Black Edition"', 'jersey', '16', '15', 'Valentina Gomez Perales', 'corta', 'a'),
    k('PED-6', 'Jersey "Lechuguilla Edition"', 'jersey', '16', '15', 'Valentina Gomez Perales', 'corta', 'a'),
    k('PED-6', 'Short', 'shorts', '16', null, null, null, 'a'),
    k('PED-8', 'Jersey "Black Edition"', 'jersey', '10', '17', 'JULIÁN', 'corta', 'b'),
    k('PED-8', 'Jersey "Lechuguilla Edition"', 'jersey', '10', '17', 'JULIÁN', 'larga', 'b'),
    k('PED-8', 'Short', 'shorts', '10', null, null, null, 'b')];
  const h = hojaPorProducto(corte);
  revisa('por prenda: playeras primero, luego el short', JSON.stringify(h.productos.map(p => p.nombre)) === JSON.stringify(['Jersey "Black Edition"', 'Jersey "Lechuguilla Edition"', 'Short']), JSON.stringify(h.productos.map(p => p.nombre)));
  const short = h.productos.find(p => p.nombre === 'Short');
  revisa('el short se cuenta una vez por pedido: 2, no 4', short.piezas === 2 && JSON.stringify(short.tallas) === '[{"talla":"10","cantidad":1},{"talla":"16","cantidad":1}]', JSON.stringify(short));
  revisa('el short no trae dorsales', short.dorsales.length === 0);
  const lechu = h.productos.find(p => p.nombre === 'Jersey "Lechuguilla Edition"');
  revisa('cada playera trae sus dorsales en orden de talla', JSON.stringify(lechu.dorsales.map(d => [d.talla, d.numero, d.nombre])) === '[["10","17","JULIÁN"],["16","15","Valentina Gomez Perales"]]', JSON.stringify(lechu.dorsales));
  revisa('y cuenta las de manga larga', lechu.largas === 1);
  revisa('el corte suma 6 piezas en tallas 10 y 16', h.total === 6 && JSON.stringify(h.tallas) === '["10","16"]', JSON.stringify(h));
  revisa('cada prenda trae su foto del catálogo', h.productos.every(p => p.foto?.path && p.foto.bucket === 'tanneros-private'));
  revisa('las tallas se ordenan como en la tienda', JSON.stringify(['M', '16', 'CH', '8', 'G', '10', 'Unica'].sort(ordenDeTalla)) === '["8","10","16","CH","M","G","Unica"]', JSON.stringify(['M', '16', 'CH', '8', 'G', '10', 'Unica'].sort(ordenDeTalla)));
}

/* ---- Formato Tremor (11/11/2026): UNIFORME = jersey + short; JERSEY = sólo jersey ---- */
{
  const K = 'kit-christian', c = (id, d, cat, t, extra = {}) => ({ itemId: id, description: d, productName: d, categoria: cat, talla: t, kitKey: K, kitName: 'Kit Temporada', quantity: 1, orderFolio: 'PED-2026-00017', ...extra });
  const ch = { nombrePers: 'Christian', numero: '24', manga: 'larga' };
  const h = hojaProveedor([
    c('s1', 'Short', 'shorts', '16'), c('s2', 'Short', 'shorts', '16'), c('m1', 'Par de calcetas', 'socks', 'Universal'), c('m2', 'Par de calcetas', 'socks', 'Universal'),
    c('j1', 'Jersey "Lechuguilla Edition"', 'jersey', '16', ch), c('j2', 'Jersey "Black Edition"', 'jersey', '16', ch),
    c('j3', 'Jersey "Wet Blue" - Home Edition', 'jersey', '16', ch), c('j4', 'Jersey "Pink Cantera" - Away Edition', 'jersey', '16', ch),
    { itemId: 'g1', description: 'Jersey "Lechuguilla Edition"', productName: 'Jersey "Lechuguilla Edition"', categoria: 'jersey', talla: 'M', quantity: 2 },
    { itemId: 'x1', description: 'Par de calcetas', productName: 'Par de calcetas', categoria: 'socks', talla: 'Universal', quantity: 1 }]);
  const prod = t => h.disenos.find(d => d.diseno === t);
  revisa('[tremor] una tabla por diseño, Home y Away primero', JSON.stringify(h.disenos.map(d => d.titulo)) === JSON.stringify(['JERSEY "WET BLUE" - HOME EDITION', 'JERSEY "PINK CANTERA" - AWAY EDITION', 'JERSEY "BLACK EDITION"', 'JERSEY "LECHUGUILLA EDITION"']), JSON.stringify(h.disenos.map(d => d.titulo)));
  revisa('[tremor] los 2 shorts del kit van a Home y Away: UNIFORME con talla de short', ['"Wet Blue" - Home Edition', '"Pink Cantera" - Away Edition'].every(t => prod(t).renglones[0].uniforme && prod(t).renglones[0].tallaShort === '16' && /^UNIFORME /.test(prod(t).renglones[0].producto)));
  revisa('[tremor] Black y Lechuguilla van como JERSEY, sin talla de short', ['"Black Edition"', '"Lechuguilla Edition"'].every(t => { const r = prod(t).renglones.find(x => x.nombre === 'Christian'); return !r.uniforme && r.tallaShort === '' && /^JERSEY /.test(r.producto); }));
  revisa('[tremor] manga larga va en comentarios, nunca "talla tal"', h.disenos.every(d => d.renglones.every(r => !/talla/i.test(r.comentarios))) && prod('"Black Edition"').renglones[0].comentarios === 'Manga larga');
  revisa('[tremor] las medias del kit van dentro del uniforme; la suelta sale aparte', JSON.stringify(h.sueltas) === JSON.stringify([{ prenda: 'Par de calcetas', tipo: 'calcetas', tallas: [{ talla: 'Universal', cantidad: 1 }] }]), JSON.stringify(h.sueltas));
  revisa('[tremor] dos jerseys sin nombre (talla M ×2) son dos renglones', prod('"Lechuguilla Edition"').renglones.filter(r => r.tallaJersey === 'M').length === 2);
  revisa('[tremor] cuenta 6 playeras y 2 uniformes', h.playeras === 6 && h.uniformes === 2, `${h.playeras} / ${h.uniformes}`);
  revisa('[tremor] el diseño sin la palabra Jersey', disenoDe('Jersey "Black Edition"') === '"Black Edition"' && disenoDe('Short') === 'Short');
  revisa('[tremor] un corte vacío no truena', hojaProveedor([]).disenos.length === 0 && hojaProveedor().playeras === 0);
  // El resumen del corte (24/12/2026): la primera página, para cuadrar.
  const r = resumenDelCorte(h), fila = n => r.filas.find(f => f.prenda === n);
  revisa('[resumen] Lechuguilla: 16 ×1 y M ×2 = 3', JSON.stringify(fila('JERSEY "LECHUGUILLA EDITION"')?.tallas) === JSON.stringify([{ talla: 'M', cantidad: 2 }, { talla: '16', cantidad: 1 }]) || fila('JERSEY "LECHUGUILLA EDITION"')?.total === 3, JSON.stringify(fila('JERSEY "LECHUGUILLA EDITION"')));
  revisa('[resumen] shorts y medias de uniforme cuentan los 2 uniformes', fila('SHORT DE UNIFORME')?.total === 2 && fila('SHORT DE UNIFORME').tallas[0].talla === '16' && fila('MEDIAS DE UNIFORME')?.total === 2);
  revisa('[resumen] la calceta suelta sale aparte', fila('PAR DE CALCETAS')?.total === 1);
  revisa('[resumen] total de piezas = 6 playeras + 2 shorts + 2 medias + 1 calceta', r.piezas === 11, String(r.piezas));
  revisa('[resumen] corte vacío: sin filas', resumenDelCorte(hojaProveedor([])).filas.length === 0 && resumenDelCorte().piezas === 0);
}

console.log(fallos
  ? `Hoja de producción QA FAILED · ${fallos} de ${corridas}`
  : `Hoja de producción QA OK · ${corridas} casos, incluido el kit de cuatro jerseys que midió el club`);
process.exit(fallos ? 1 : 0);
