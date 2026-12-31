/* Indicadores de Dinero (v2/dinero/indicadores.js), sin navegador.
 *
 * Presidencia (18/12/2026): "que todo cuadre... haz sus pruebas ISTQB de
 * valores frontera en cada uno".
 *
 * CAJA NEGRA
 *   · Valores frontera de 3 puntos (justo antes, en, justo después) en cada
 *     corte: el cero del resultado, la línea a superar, los semáforos de
 *     retención (60 y 80) y LTV÷CAC (1 y 3), los tramos de deuda (30/60/90
 *     días), el cupo, el 100% cobrado y los divisores en 0.
 *   · Partición de equivalencia: válido, vacío, negativo y basura.
 * CUADRE
 *   · Entró − salió = quedó al centavo; los % de un todo suman 100; los tramos
 *     de deuda suman el total; centavos sin error de punto flotante.
 */
import assert from 'node:assert/strict';
import {
  porcentaje, repartePorcentajes, cuadra, resumenMes, lineaASuperar, posesion, porTanner, margenPorTanner,
  cobradoDelMes, nominaVsIngreso, diasParaCobrar, antiguedadDeuda, retencion, costoPorAlta, valorDeVida,
  ocupacion, valorInventario, margenTienda, cierreEstimado, RETENCION, LTV_CAC,
  hoyHay, cuadreBanco, diferenciaBanco, montoParaCampo, avanceInscripciones,
} from '../v2/dinero/indicadores.js';

let fallos = 0, corridas = 0;
function prueba(nombre, fn) { corridas++; try { fn(); } catch (e) { fallos++; console.error(` - ${nombre}: ${e.message}`); } }
const sinNaN = (o) => JSON.stringify(o, (k, v) => { if (typeof v === 'number' && !Number.isFinite(v)) throw new Error(`${k} = ${v}`); return v; });

/* ===== Resumen del mes: frontera en quedó = 0 ===== */
prueba('resumen: los números de la captura de diciembre', () => {
  const r = resumenMes({ entro: 24250, salio: 36400 });
  assert.equal(r.quedo, -12150); assert.equal(r.estado, 'en_contra');
  assert.match(r.frase, /faltan \$12,150\.00 para empatar/);
});
prueba('resumen BVA: quedó −0.01 / 0 / +0.01', () => {
  assert.equal(resumenMes({ entro: 99.99, salio: 100 }).estado, 'en_contra');
  assert.equal(resumenMes({ entro: 100, salio: 100 }).estado, 'empate');
  assert.equal(resumenMes({ entro: 100.01, salio: 100 }).estado, 'a_favor');
});
prueba('resumen cuadra al centavo (0.10 + 0.20 − 0.30 = 0)', () => {
  const r = resumenMes({ entro: 0.1 + 0.2, salio: 0.3 });
  assert.equal(r.quedo, 0); assert.equal(r.estado, 'empate');
});
prueba('resumen vacío: todo en cero, empate, sin NaN', () => {
  const r = resumenMes(); assert.equal(r.quedo, 0); assert.equal(r.estado, 'empate'); sinNaN(r);
});

/* ===== Línea a superar ===== */
prueba('línea: captura de diciembre (21,200 vs 17,816.67)', () => {
  const l = lineaASuperar({ recurrente: 21200, costoFijo: 17816.67 });
  assert.equal(l.diferencia, 3383.33); assert.equal(l.estado, 'superada'); assert.equal(l.cobertura, 119);
});
prueba('línea BVA: recurrente = fijo − 0.01 / = / + 0.01', () => {
  assert.equal(lineaASuperar({ recurrente: 999.99, costoFijo: 1000 }).estado, 'abajo');
  assert.equal(lineaASuperar({ recurrente: 1000, costoFijo: 1000 }).estado, 'justa');
  assert.equal(lineaASuperar({ recurrente: 1000.01, costoFijo: 1000 }).estado, 'superada');
});
prueba('línea BVA: costo fijo 0 → cobertura null; 0.01 → número', () => {
  assert.equal(lineaASuperar({ recurrente: 5, costoFijo: 0 }).cobertura, null);
  assert.equal(lineaASuperar({ recurrente: 5, costoFijo: 0.01 }).cobertura, 50000);
});

/* ===== Porcentajes que suman 100 ===== */
prueba('posesión: diciembre 21,200 / 3,050 → 87 / 13', () => {
  const p = posesion({ recurrente: 21200, extraordinario: 3050 });
  assert.equal(p.recurrente, 87); assert.equal(p.extraordinario, 13);
});
prueba('reparto: tercios suman 100 (34/33/33)', () => {
  const r = repartePorcentajes([1, 1, 1]);
  assert.deepEqual(r, [34, 33, 33]); assert.equal(r.reduce((s, x) => s + x, 0), 100);
});
prueba('reparto: 7 partes desiguales siempre suman 100', () => {
  for (const caso of [[1, 2, 3, 4, 5, 6, 7], [0.01, 0.01, 999999], [33.33, 33.33, 33.34], [5, 0, 0]]) {
    assert.equal(repartePorcentajes(caso).reduce((s, x) => s + x, 0), 100, JSON.stringify(caso));
  }
});
prueba('reparto BVA: total 0 → null; total 0.01 → 100', () => {
  assert.deepEqual(repartePorcentajes([0, 0]), [null, null]);
  assert.deepEqual(repartePorcentajes([0.01, 0]), [100, 0]);
  assert.equal(posesion({}).recurrente, null);
});

/* ===== Porcentaje simple ===== */
prueba('porcentaje BVA: total −0.01 / 0 / 0.01', () => {
  assert.equal(porcentaje(1, -0.01), null);
  assert.equal(porcentaje(1, 0), null);
  assert.equal(porcentaje(0.01, 0.01), 100);
});

/* ===== Por Tanner ===== */
prueba('por Tanner BVA: activos 0 / 1 / 2', () => {
  assert.equal(porTanner(1000, 0), null);
  assert.equal(porTanner(1000, 1), 1000);
  assert.equal(porTanner(1000, 2), 500);
});
prueba('por Tanner: activos negativo o basura → null', () => {
  assert.equal(porTanner(1000, -1), null); assert.equal(porTanner(1000, 'x'), null);
});
prueba('margen por Tanner: 112 activos, cuadra entra − cuesta = deja', () => {
  const m = margenPorTanner({ entro: 24250, salio: 36400, activos: 112 });
  assert.equal(m.entra, 216.52); assert.equal(m.cuesta, 325);
  assert.equal(m.deja, Math.round((m.entra - m.cuesta) * 100) / 100);
  assert.match(m.frase, /cuesta \$108\.48 más/);
});

/* ===== Cobrado del mes: frontera en 100% ===== */
prueba('cobrado BVA: 99.99% / 100% / 100.01%', () => {
  assert.equal(cobradoDelMes({ facturado: 10000, cobrado: 9999 }).pct, 100); // 99.99 redondea a 100.0 a un decimal…
  assert.equal(cobradoDelMes({ facturado: 10000, cobrado: 9999 }).falta, 1); // …pero la falta sí se ve
  assert.match(cobradoDelMes({ facturado: 10000, cobrado: 9999 }).frase, /Faltan \$1\.00/); // y no dice "ya entró todo"
  assert.equal(cobradoDelMes({ facturado: 100, cobrado: 100 }).adelantado, false);
  assert.equal(cobradoDelMes({ facturado: 100, cobrado: 100.01 }).adelantado, true);
});
prueba('cobrado: lo que falta nunca es negativo', () => {
  assert.equal(cobradoDelMes({ facturado: 100, cobrado: 150 }).falta, 0);
});
prueba('cobrado: nada facturado → null y frase clara', () => {
  const c = cobradoDelMes({ facturado: 0, cobrado: 0 });
  assert.equal(c.pct, null); assert.match(c.frase, /no hay nada por cobrar/);
});
prueba('nómina vs ingreso: ingreso 0 → null', () => {
  assert.equal(nominaVsIngreso({ nomina: 500, ingreso: 0 }).pct, null);
  assert.equal(nominaVsIngreso({ nomina: 500, ingreso: 1000 }).pct, 50);
});

/* ===== Días para cobrar ===== */
prueba('días BVA: paga un día antes / el día / un día después', () => {
  assert.equal(diasParaCobrar([{ vence: '2026-12-05', pagado: '2026-12-04' }]).dias, 0);
  assert.equal(diasParaCobrar([{ vence: '2026-12-05', pagado: '2026-12-05' }]).dias, 0);
  assert.equal(diasParaCobrar([{ vence: '2026-12-05', pagado: '2026-12-06' }]).dias, 1);
});
prueba('días: promedio y sin pagos', () => {
  assert.equal(diasParaCobrar([{ vence: '2026-11-05', pagado: '2026-11-15' }, { vence: '2026-12-05', pagado: '2026-12-05' }]).dias, 5);
  assert.equal(diasParaCobrar([]).dias, null);
  assert.equal(diasParaCobrar([{ vence: '2026-12-05' }]).dias, null);
});
prueba('días: cruza fin de año sin brincarse', () => {
  assert.equal(diasParaCobrar([{ vence: '2026-12-31', pagado: '2027-01-01' }]).dias, 1);
});

/* ===== Antigüedad de la deuda: fronteras 0/30/60/90 ===== */
const hoy = '2026-12-31';
const venceHace = (d) => new Date(Date.UTC(2026, 11, 31) - d * 86400000).toISOString().slice(0, 10);
prueba('antigüedad BVA: 0 → por vencer; 1 → 1-30', () => {
  assert.equal(antiguedadDeuda([{ saldo: 100, vence: venceHace(0) }], hoy).porVencer, 100);
  assert.equal(antiguedadDeuda([{ saldo: 100, vence: venceHace(1) }], hoy).d0_30, 100);
});
for (const [d, k] of [[30, 'd0_30'], [31, 'd31_60'], [60, 'd31_60'], [61, 'd61_90'], [90, 'd61_90'], [91, 'd90']]) {
  prueba(`antigüedad BVA: ${d} días → ${k}`, () => assert.equal(antiguedadDeuda([{ saldo: 100, vence: venceHace(d) }], hoy)[k], 100));
}
prueba('antigüedad cuadra: los tramos suman el total', () => {
  const a = antiguedadDeuda([0, 1, 30, 31, 60, 61, 90, 91, 400].map((d, i) => ({ saldo: 100 + i + 0.1, vence: venceHace(d) })), hoy);
  assert.ok(cuadra(a.total, [a.porVencer, a.d0_30, a.d31_60, a.d61_90, a.d90]).ok);
});
prueba('antigüedad: saldo 0 o negativo no suma', () => {
  assert.equal(antiguedadDeuda([{ saldo: 0, vence: venceHace(5) }, { saldo: -50, vence: venceHace(5) }], hoy).total, 0);
});

/* ===== Retención: fronteras 60 y 80 ===== */
prueba('retención BVA en 80: 79.9 / 80 / 80.1', () => {
  assert.equal(retencion({ alInicio: 1000, bajas: 201 }).semaforo, 'ojo'); // 79.9
  assert.equal(retencion({ alInicio: 1000, bajas: 200 }).semaforo, 'bien'); // 80
  assert.equal(retencion({ alInicio: 1000, bajas: 199 }).semaforo, 'bien'); // 80.1
  assert.equal(RETENCION.bien, 80);
});
prueba('retención BVA en 60: 59.9 / 60 / 60.1', () => {
  assert.equal(retencion({ alInicio: 1000, bajas: 401 }).semaforo, 'alerta');
  assert.equal(retencion({ alInicio: 1000, bajas: 400 }).semaforo, 'ojo');
  assert.equal(retencion({ alInicio: 1000, bajas: 399 }).semaforo, 'ojo');
});
prueba('retención: 0 al inicio, bajas = inicio, bajas > inicio', () => {
  assert.equal(retencion({ alInicio: 0, bajas: 0 }).pct, null);
  assert.equal(retencion({ alInicio: 10, bajas: 10 }).pct, 0);
  assert.equal(retencion({ alInicio: 10, bajas: 11 }).pct, null);
});

/* ===== CAC y LTV: fronteras 1 y 3 ===== */
prueba('CAC BVA: altas 0 / 1 / 2', () => {
  assert.equal(costoPorAlta({ marketing: 3000, altas: 0 }).cac, null);
  assert.match(costoPorAlta({ marketing: 3000, altas: 0 }).frase, /no hubo altas/);
  assert.equal(costoPorAlta({ marketing: 3000, altas: 1 }).cac, 3000);
  assert.equal(costoPorAlta({ marketing: 3000, altas: 2 }).cac, 1500);
});
prueba('LTV÷CAC BVA en 3: 2.9 / 3 / 3.1', () => {
  assert.equal(valorDeVida({ porMes: 290, mesesPromedio: 10, cac: 1000 }).semaforo, 'justo');
  assert.equal(valorDeVida({ porMes: 300, mesesPromedio: 10, cac: 1000 }).semaforo, 'sano');
  assert.equal(valorDeVida({ porMes: 310, mesesPromedio: 10, cac: 1000 }).semaforo, 'sano');
  assert.equal(LTV_CAC.sano, 3);
});
prueba('LTV÷CAC BVA en 1: 0.9 / 1 / 1.1', () => {
  assert.equal(valorDeVida({ porMes: 90, mesesPromedio: 10, cac: 1000 }).semaforo, 'pierde');
  assert.equal(valorDeVida({ porMes: 100, mesesPromedio: 10, cac: 1000 }).semaforo, 'justo');
  assert.equal(valorDeVida({ porMes: 110, mesesPromedio: 10, cac: 1000 }).semaforo, 'justo');
});
prueba('LTV: meses 0 → null; sin CAC → LTV sin razón', () => {
  assert.equal(valorDeVida({ porMes: 800, mesesPromedio: 0 }).ltv, null);
  const v = valorDeVida({ porMes: 800, mesesPromedio: 18 });
  assert.equal(v.ltv, 14400); assert.equal(v.razon, null);
});

/* ===== Ocupación: frontera en el cupo ===== */
prueba('ocupación BVA: cupo − 1 / cupo / cupo + 1', () => {
  assert.equal(ocupacion({ inscritos: 19, cupo: 20 }).estado, 'con_lugares');
  assert.equal(ocupacion({ inscritos: 19, cupo: 20 }).libres, 1);
  assert.equal(ocupacion({ inscritos: 20, cupo: 20 }).estado, 'lleno');
  assert.equal(ocupacion({ inscritos: 21, cupo: 20 }).estado, 'sobrecupo');
  assert.equal(ocupacion({ inscritos: 21, cupo: 20 }).libres, 0);
});
prueba('ocupación BVA: cupo 0 / 1', () => {
  assert.equal(ocupacion({ inscritos: 5, cupo: 0 }).pct, null);
  assert.equal(ocupacion({ inscritos: 1, cupo: 1 }).pct, 100);
});

/* ===== Inventario ===== */
prueba('inventario BVA: stock −1 / 0 / 1', () => {
  const v = valorInventario([{ nombre: 'Jersey', stock: -1, costo: 300 }, { nombre: 'Short', stock: 0, costo: 150 }, { nombre: 'Balón', stock: 1, costo: 450.5 }]);
  assert.equal(v.valor, 450.5); assert.equal(v.piezas, 1); assert.deepEqual(v.errores, ['Jersey']);
});
prueba('inventario cuadra al centavo: 3 × $0.10 = $0.30', () => {
  assert.equal(valorInventario([{ stock: 3, costo: 0.1 }]).valor, 0.3);
});

/* ===== Tienda ===== */
prueba('tienda BVA: vendido 0 / 0.01; costo = vendido', () => {
  assert.equal(margenTienda({ vendido: 0, costo: 10 }).pct, null);
  assert.equal(margenTienda({ vendido: 0.01, costo: 0 }).pct, 100);
  assert.equal(margenTienda({ vendido: 500, costo: 500 }).pct, 0);
  assert.match(margenTienda({ vendido: 500, costo: 600 }).frase, /por debajo/);
});

/* ===== Cierre estimado ===== */
prueba('cierre: cuadra con el resumen más lo pendiente', () => {
  const c = cierreEstimado({ entro: 24250, salio: 36400, porCobrar: 15000.5, porPagar: 2000.25 });
  assert.equal(c.cierre, 24250 + 15000.5 - 36400 - 2000.25);
});
prueba('cierre BVA: −0.01 / 0 / +0.01', () => {
  assert.match(cierreEstimado({ entro: 99.99, salio: 100 }).frase, /en contra/);
  assert.match(cierreEstimado({ entro: 100, salio: 100 }).frase, /a favor/);
  assert.match(cierreEstimado({ entro: 100.01, salio: 100 }).frase, /a favor/);
});

/* ===== Cuadre ===== */
prueba('cuadra: diferencia de un centavo se detecta', () => {
  assert.equal(cuadra(100, [50, 50]).ok, true);
  const c = cuadra(100, [50, 49.99]); assert.equal(c.ok, false); assert.equal(c.diferencia, 0.01);
});
prueba('ningún indicador regresa NaN ni Infinity con entradas vacías', () => {
  for (const r of [resumenMes(), lineaASuperar(), posesion(), margenPorTanner(), cobradoDelMes(), nominaVsIngreso(),
    diasParaCobrar(), antiguedadDeuda([], hoy), retencion(), costoPorAlta(), valorDeVida(), ocupacion(), valorInventario(), margenTienda(), cierreEstimado()]) sinNaN(r);
});

// ── Hoy hay: efectivo y banco desde su conteo (30/12/2026) ─────────────────
const cierre = { cash:{ expected:3500, countDate:'2026-12-30', countAmount:3500, cashIn:0, cashOut:0, deposits:0, withdrawals:0 },
  bank:{ expected:50000, countDate:'2026-12-30', countAmount:50000, countNote:'Cierre de año 2026', bankIn:0, bankOut:0, fromCash:0 } };
prueba('hoy hay: efectivo + banco = total', () => {
  const h = hoyHay(cierre);
  assert.equal(h.total, 53500); assert.equal(h.efectivo.monto, 3500); assert.equal(h.banco.monto, 50000);
  assert.match(h.banco.frase, /Contaste \$50,000\.00 el 30 dic; desde entonces no se ha movido/);
});
prueba('hoy hay: lo que entra y sale después del conteo se explica', () => {
  const h = hoyHay({ ...cierre, bank:{ ...cierre.bank, expected:50800, bankIn:1500, bankOut:700 } });
  assert.match(h.banco.frase, /entró \$1,500\.00, salió \$700\.00\. Hoy debe haber \$50,800\.00/);
});
prueba('hoy hay: el efectivo que se lleva al banco aparece en los dos', () => {
  const h = hoyHay({ cash:{ ...cierre.cash, expected:2500, withdrawals:1000 }, bank:{ ...cierre.bank, expected:51000, fromCash:1000 } });
  assert.equal(h.total, 53500); assert.match(h.efectivo.frase, /salió \$1,000\.00/); assert.match(h.banco.frase, /llegó \$1,000\.00 de la caja/);
});
prueba('hoy hay: frontera del cero (−0.01 alerta, 0 y 0.01 no)', () => {
  const con = (v) => hoyHay({ cash:{ expected:v }, bank:{ expected:0 } }).efectivo.alerta;
  assert.equal(con(-0.01), true); assert.equal(con(0), false); assert.equal(con(0.01), false);
});
prueba('hoy hay: sin conteo lo dice; sin datos, nada', () => {
  assert.match(hoyHay({ cash:{ expected:-120.5, cashIn:1000, cashOut:1120.5 }, bank:{} }).efectivo.frase, /no puede ser/);
  assert.match(hoyHay({ cash:{ expected:10, cashIn:10 }, bank:{} }).efectivo.frase, /Todavía no se ha contado/);
  assert.equal(hoyHay(null), null);
});
prueba('hoy hay: centavos sin residuo (0.1 + 0.2)', () => {
  assert.equal(hoyHay({ cash:{ expected:0.1 }, bank:{ expected:0.2 } }).total, 0.3);
});

/* ===== Cuadrar con el banco: una vez al mes (frontera en el día 1) ===== */
prueba('cuadre: contado el último día del mes pasado -> toca; el día 1 -> ya no', () => {
  assert.equal(cuadreBanco({ countDate:'2026-12-31' }, '2027-01-01').pendiente, true);
  assert.equal(cuadreBanco({ countDate:'2027-01-01' }, '2027-01-01').pendiente, false);
  assert.equal(cuadreBanco({ countDate:'2027-01-02' }, '2027-01-15').pendiente, false);
});
prueba('cuadre: dice qué mes toca, con el año cuando cambia', () => {
  assert.equal(cuadreBanco({ countDate:'2026-12-31' }, '2027-01-05').texto, 'Toca cuadrar diciembre 2026');
  assert.equal(cuadreBanco({ countDate:'2026-10-02' }, '2026-12-01').texto, 'Toca cuadrar noviembre');
  assert.equal(cuadreBanco({ countDate:'2026-12-30' }, '2026-12-31').texto, 'Cuadrado el 30 dic');
});
prueba('cuadre: sin conteo nunca -> toca; fecha basura -> no avisa', () => {
  assert.equal(cuadreBanco({}, '2026-12-31').pendiente, true);
  assert.equal(cuadreBanco(null, '2026-12-31').pendiente, true);
  assert.equal(cuadreBanco({ countDate:'ayer' }, '2026-12-31').pendiente, true);
  assert.equal(cuadreBanco({ countDate:'2026-12-01' }, 'hoy').pendiente, false);
});
prueba('diferencia: frontera del centavo (−0.01, 0, +0.01)', () => {
  assert.equal(diferenciaBanco(12345, 12344.99).tipo, 'menos');
  assert.equal(diferenciaBanco(12345, 12345).tipo, 'igual');
  assert.equal(diferenciaBanco(12345, 12345.01).tipo, 'mas');
  assert.equal(diferenciaBanco(12345, 12344.99).monto, 0.01);
});
prueba('diferencia: el monto y la frase, sin error de punto flotante', () => {
  const d = diferenciaBanco(0.3, 0.1 + 0.2);
  assert.equal(d.tipo, 'igual');
  const m = diferenciaBanco(12345, 12045);
  assert.equal(m.monto, 300); assert.match(m.frase, /\$300\.00 menos.*comisión/);
  assert.match(diferenciaBanco(100, 150.5).frase, /\$50\.50 más.*Taquilla/);
});
prueba('campo: lo que espera el sistema, listo para editar', () => {
  assert.equal(montoParaCampo(12345), '12,345');
  assert.equal(montoParaCampo(12345.5), '12,345.50');
  assert.equal(montoParaCampo(0.01), '0.01');
  assert.equal(montoParaCampo(0), '');
  assert.equal(montoParaCampo(-5), '');
  assert.equal(montoParaCampo('basura'), '');
});

// ── Inscripciones del año (31/12/2026) ──
const T = (id, estado, debe, pagado, categoria = 'T10') => ({ id, nombre: 'Tanner ' + id, categoria, estado, debe, pagado });
prueba('inscripciones: vacío o basura -> todo en cero y sin %', () => {
  for (const v of [[], null, undefined, 'x', [null, {}]]) {
    const r = avanceInscripciones(v);
    assert.equal(r.total, 0); assert.equal(r.pct, null); assert.equal(r.falta, 0); assert.deepEqual(r.pendientes, []);
  }
});
prueba('inscripciones: frontera debe 0 / 0.01 y estados', () => {
  const r = avanceInscripciones([T('a', 'pagado', 0, 800), T('b', 'parcial', 0.01, 799.99), T('c', 'falta', 800, 0), T('d', 'sin_cargo', 0, 0)]);
  assert.equal(r.total, 4); assert.equal(r.pagados, 1); assert.equal(r.parciales, 1); assert.equal(r.faltan, 2);
  assert.equal(r.pct, 25); assert.equal(r.cobrado, 1599.99); assert.equal(r.falta, 800.01);
  assert.deepEqual(r.pendientes.map((x) => x.id), ['c', 'b', 'd']);
});
prueba('inscripciones: todos pagaron -> 100% y nadie pendiente; negativos no restan', () => {
  const r = avanceInscripciones([T('a', 'pagado', -5, 800), T('b', 'pagado', 0, 1000)]);
  assert.equal(r.pct, 100); assert.equal(r.falta, 0); assert.equal(r.pendientes.length, 0); assert.equal(r.cobrado, 1800);
});
prueba('inscripciones: por categoría, primero la más atrasada', () => {
  const r = avanceInscripciones([T('a', 'pagado', 0, 800, 'T10'), T('b', 'falta', 800, 0, 'T10'), T('c', 'falta', 800, 0, 'T12'), T('d', 'pagado', 0, 800, 'T8')]);
  assert.deepEqual(r.porCategoria.map((g) => g.categoria + ':' + g.pct), ['T12:0', 'T10:50', 'T8:100']);
  assert.equal(r.porCategoria[1].falta, 800);
});

if (fallos) { console.error(`qa-dinero-indicadores: ${fallos} de ${corridas} pruebas fallaron`); process.exit(1); }
console.log(`qa-dinero-indicadores: ${corridas} pruebas OK`);
