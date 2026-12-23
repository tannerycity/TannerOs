/* Preventas (v2/preventa.js), sin navegador.
 *
 * Presidencia (22/12/2026): "un botón para que a todos les salga en su portal,
 * digan 'yo quiero' y desde ahí lo paguen"; "también la inscripción, un
 * torneo o arbitrajes por adelantado".
 *
 * VALORES FRONTERA (3 puntos)
 *   · Precio anticipado: hoy = hasta−1 / hasta / hasta+1 → anticipado / anticipado / normal.
 *   · Estado: hoy = abre−1 / abre / cierra / cierra+1 → por abrir / abierta / abierta / cerrada.
 *   · Cierra en: −1 / 0 / 1 / 2 días.
 *   · Mínimo: 49 / 50 / 51 piezas con mínimo 50 → faltan 1 / 0 / 0.
 *   · Anticipado vs normal: 1799.99 / 1800 / 1800.01 con normal 1800.
 *   · Mínimo de piezas: 0 / 1 / 10000 / 10001.
 *   · Precio: 0 / 0.01 / 100000 / 100000.01.
 *   · Nombre: 2 / 3 / 80 / 81 letras.
 * CUADRE
 *   · cobrado + por cobrar = total; deja = total − costo (en centavos).
 *   · Las tallas suman las piezas; las categorías nunca pasan de 100 %.
 */
import assert from 'node:assert/strict';
import { estado, cierraEn, precioHoy, textoPrecio, ahorro, validaPreventa, payload, marcador, frase,
  porTalla, porCategoria, rezagadas, botonCobro, faltanEnFamilia, pesos, dias, precioPartes } from '../v2/preventa.js';

let fallos = 0, corridas = 0;
function prueba(nombre, fn) { corridas++; try { fn(); } catch (e) { fallos++; console.error(` - ${nombre}: ${e.message}`); } }

const insc = { kind: 'charge', title: 'Inscripción 2027', amount: 1800, earlyAmount: 1500, earlyUntil: '2027-01-15',
  opensOn: '2026-12-22', closesOn: '2027-01-31', chargeType: 'registration', status: 'open' };
const gorra = { kind: 'product', title: 'Gorra Tanner 2027', productId: 'pr1', productPrice: 350, minUnits: 50,
  opensOn: '2026-12-22', closesOn: '2027-01-05', status: 'open' };

/* ---- Precio anticipado ---- */
prueba('anticipado un día antes', () => assert.equal(precioHoy(insc, '2027-01-14'), 1500));
prueba('anticipado el mismo día (incluido)', () => assert.equal(precioHoy(insc, '2027-01-15'), 1500));
prueba('normal al día siguiente', () => assert.equal(precioHoy(insc, '2027-01-16'), 1800));
prueba('sin anticipado: siempre normal', () => assert.equal(precioHoy({ ...insc, earlyAmount: null, earlyUntil: null }, '2026-12-22'), 1800));
prueba('un producto no tiene precio de cobro', () => assert.equal(precioHoy(gorra, '2026-12-22'), null));
prueba('texto con anticipado', () => assert.equal(textoPrecio(insc, '2027-01-15'), '$1,500 hasta el 15 ene · después $1,800'));
prueba('texto ya sin anticipado', () => assert.equal(textoPrecio(insc, '2027-01-16'), '$1,800'));
prueba('precio en dos partes: el día / al día siguiente', () => {
  assert.deepEqual(precioPartes(insc, '2027-01-15'), { grande: '$1,500', nota: 'Precio anticipado hasta el 15 ene · después $1,800' });
  assert.deepEqual(precioPartes(insc, '2027-01-16'), { grande: '$1,800', nota: '' });
  assert.deepEqual(precioPartes(gorra, '2027-01-16'), { grande: '$350', nota: '' });
});
prueba('ahorro antes / el día / después', () => {
  assert.equal(ahorro(insc, '2027-01-15'), 300);
  assert.equal(ahorro(insc, '2027-01-16'), 0);
});

/* ---- Estado y cierre ---- */
prueba('estado alrededor de la ventana', () => {
  assert.equal(estado(insc, '2026-12-21'), 'por_abrir');
  assert.equal(estado(insc, '2026-12-22'), 'abierta');
  assert.equal(estado(insc, '2027-01-31'), 'abierta');
  assert.equal(estado(insc, '2027-02-01'), 'cerrada');
});
prueba('cerrada a mano aunque siga en fechas', () => assert.equal(estado({ ...insc, status: 'closed' }, '2027-01-01'), 'cerrada'));
prueba('cierra en −1 / 0 / 1 / 2 días', () => {
  assert.equal(cierraEn(gorra, '2027-01-06'), 'Ya cerró');
  assert.equal(cierraEn(gorra, '2027-01-05'), 'Cierra hoy');
  assert.equal(cierraEn(gorra, '2027-01-04'), 'Cierra mañana');
  assert.equal(cierraEn(gorra, '2027-01-03'), 'Cierra en 2 días');
});
prueba('días cruzando año y horario de verano', () => {
  assert.equal(dias('2026-12-31', '2027-01-01'), 1);
  assert.equal(dias('2027-04-03', '2027-04-05'), 2);
});

/* ---- Validar ---- */
const hoy = '2026-12-22';
const ok = (f) => validaPreventa(f, hoy);
prueba('cobro válido', () => assert.equal(ok(insc).ok, true));
prueba('producto válido', () => assert.equal(ok(gorra).ok, true));
prueba('nombre 2 / 3 / 80 / 81 letras', () => {
  assert.equal(ok({ ...gorra, title: 'ab' }).ok, false);
  assert.equal(ok({ ...gorra, title: 'abc' }).ok, true);
  assert.equal(ok({ ...gorra, title: 'a'.repeat(80) }).ok, true);
  assert.equal(ok({ ...gorra, title: 'a'.repeat(81) }).ok, false);
});
prueba('anticipado 1799.99 / 1800 / 1800.01 con normal 1800', () => {
  assert.equal(ok({ ...insc, earlyAmount: 1799.99 }).ok, true);
  assert.equal(ok({ ...insc, earlyAmount: 1800 }).ok, false);
  assert.equal(ok({ ...insc, earlyAmount: 1800.01 }).ok, false);
});
prueba('anticipado que dura más que la preventa', () => {
  assert.equal(ok({ ...insc, earlyUntil: '2027-01-31' }).ok, true);
  assert.equal(ok({ ...insc, earlyUntil: '2027-02-01' }).ok, false);
});
prueba('anticipado sin fecha', () => assert.equal(ok({ ...insc, earlyUntil: '' }).ok, false));
prueba('precio 0 / 0.01 / 100000 / 100000.01', () => {
  const sin = { ...insc, earlyAmount: null, earlyUntil: null };
  assert.equal(ok({ ...sin, amount: 0 }).ok, false);
  assert.equal(ok({ ...sin, amount: 0.01 }).ok, true);
  assert.equal(ok({ ...sin, amount: 100000 }).ok, true);
  assert.equal(ok({ ...sin, amount: 100000.01 }).ok, false);
});
prueba('mínimo 0 / 1 / 10000 / 10001 / 2.5', () => {
  assert.equal(ok({ ...gorra, minUnits: 0 }).ok, false);
  assert.equal(ok({ ...gorra, minUnits: 1 }).ok, true);
  assert.equal(ok({ ...gorra, minUnits: 10000 }).ok, true);
  assert.equal(ok({ ...gorra, minUnits: 10001 }).ok, false);
  assert.equal(ok({ ...gorra, minUnits: 2.5 }).ok, false);
  assert.equal(ok({ ...gorra, minUnits: '' }).ok, true);
});
prueba('fechas: cierra antes de abrir / mismo día / ya pasó', () => {
  assert.equal(ok({ ...gorra, opensOn: '2026-12-22', closesOn: '2026-12-21' }).ok, false);
  assert.equal(ok({ ...gorra, opensOn: '2026-12-22', closesOn: '2026-12-22' }).ok, true);
  assert.equal(ok({ ...gorra, opensOn: '2026-12-01', closesOn: '2026-12-21' }).ok, false);
});
prueba('producto sin elegir', () => assert.equal(ok({ ...gorra, productId: '' }).ok, false));
prueba('payload de producto no lleva precio de cobro', () => {
  const p = payload({ ...gorra, amount: 99, categories: ['Sub-8', ' Sub-8 ', ''] });
  assert.equal(p.amount, undefined);
  assert.deepEqual(p.categories, ['Sub-8']);
});
prueba('payload de cobro sin anticipado manda nulos', () => {
  const p = payload({ ...insc, earlyAmount: '', earlyUntil: '2027-01-10' });
  assert.equal(p.earlyAmount, null);
  assert.equal(p.earlyUntil, null);
  assert.equal(p.chargeType, 'registration');
});

/* ---- Marcador ---- */
const conStats = (s, extra = {}) => ({ ...gorra, ...extra, stats: s });
prueba('mínimo 49 / 50 / 51', () => {
  assert.deepEqual([49, 50, 51].map((u) => marcador(conStats({ units: u })).faltan), [1, 0, 0]);
  assert.deepEqual([49, 50, 51].map((u) => marcador(conStats({ units: u })).llegoAlMinimo), [false, true, true]);
  assert.equal(marcador(conStats({ units: 75 })).pctMeta, 100);
});
prueba('sin mínimo no hay meta', () => {
  const m = marcador(conStats({ units: 10 }, { minUnits: null }));
  assert.equal(m.pctMeta, null);
  assert.equal(m.faltan, 0);
});
prueba('cuadre en centavos: cobrado + por cobrar = total; deja = total − costo', () => {
  const m = marcador(conStats({ units: 3, total: 0.3, collected: 0.1, cost: 0.2 }));
  assert.equal(m.porCobrar, 0.2);
  assert.equal(m.deja, 0.1);
  const g = marcador(conStats({ units: 38, total: 13750, collected: 13750, cost: 5700 }));
  assert.equal(g.cobrado + g.porCobrar, g.total);
  assert.equal(g.deja, 8050);
});
prueba('tanners sin decidir', () => {
  const m = marcador(conStats({ units: 38, players: 31, eligible: 84 }));
  assert.equal(m.sinDecidir, 53);
  assert.equal(m.pctTanners, 37);
});
prueba('frase del marcador', () => {
  assert.equal(frase(conStats({ units: 38, total: 13300, collected: 12950 }), '2026-12-30'),
    '38 piezas apartadas · faltan 12 para el mínimo de 50 · $350 sin pagar todavía · cierra en 6 días');
  assert.equal(frase({ ...insc, stats: { units: 1 } }, '2027-02-02'), '1 Tanner apuntado');
});

/* ---- Tallas y categorías ---- */
prueba('tallas en orden y suman las piezas', () => {
  const t = porTalla({ M: 5, 10: 3, CH: 2, 8: 1, 'Sin talla': 1, G: 0 });
  assert.deepEqual(t.map((x) => x.talla), ['8', '10', 'CH', 'M', 'Sin talla']);
  assert.equal(t.reduce((s, x) => s + x.n, 0), 12);
  assert.equal(t.find((x) => x.talla === 'M').pct, 100);
});
prueba('categorías en orden y nunca pasan de 100 %', () => {
  const c = porCategoria({ eligibleByCategory: { 'Sub-12': 15, 'Sub-8': 11, 'Sub-10': 14 }, byCategory: { 'Sub-8': 9, 'Sub-12': 20 } });
  assert.deepEqual(c.map((x) => x.cat), ['Sub-8', 'Sub-10', 'Sub-12']);
  assert.equal(c[1].n, 0);
  assert.equal(c[2].pct, 100);
});
prueba('rezagadas: las que menos han entrado', () => {
  const r = rezagadas({ eligibleByCategory: { 'Sub-8': 11, 'Sub-14': 19, 'Sub-16': 25 }, byCategory: { 'Sub-8': 9, 'Sub-14': 4, 'Sub-16': 3 } });
  assert.deepEqual(r.map((x) => x.cat), ['Sub-16', 'Sub-14']);
});

/* ---- Portal ---- */
prueba('botón por Tanner', () => {
  assert.equal(botonCobro({ signed: false }).accion, 'apuntar');
  assert.equal(botonCobro({ signed: true, paid: false, amount: 1500 }).texto, 'Pagar $1,500');
  assert.equal(botonCobro({ signed: true, paid: true }).accion, null);
});
prueba('faltan por apuntarse en la familia', () => assert.equal(faltanEnFamilia({ players: [{ signed: true }, { signed: false }] }), 1));
prueba('pesos', () => {
  assert.equal(pesos(1500), '$1,500');
  assert.equal(pesos(0.1 + 0.2), '$0.30');
  assert.equal(pesos(-7800), '−$7,800');
});

if (fallos) { console.error(`Preventa: ${fallos} de ${corridas} fallaron`); process.exit(1); }
console.log(`Preventa OK · ${corridas} pruebas (valores frontera y cuadre)`);
