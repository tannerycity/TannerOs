/* Indicadores de Dinero (18/12/2026).
 *
 * Presidencia: "quiero un Business Intelligence bien verga... que todo cuadre...
 * haz sus pruebas ISTQB de valores frontera en cada uno".
 *
 * Aquí vive UNA sola forma de calcular cada número de la pantalla Dinero y de
 * su Análisis. La pantalla sólo pinta lo que sale de aquí, así un número nunca
 * dice una cosa en un lado y otra en otro.
 *
 * Reglas de la casa:
 *   · Todo se suma en centavos enteros: $0.10 + $0.20 da $0.30, no 0.30000000000000004.
 *   · Si no hay con qué dividir (0 Tanners, 0 cobrado, 0 cupo), el resultado es
 *     null y la pantalla dice "Sin datos", nunca "NaN" ni "Infinity".
 *   · Los porcentajes de un todo (posesión, cómo nos pagan) siempre suman 100.
 *   · Cada indicador trae `frase`: lo que pasa, en palabras, para cuando
 *     alguien le pica a la gráfica.
 *   · Los cortes de los semáforos están escritos aquí, con su fuente.
 *
 * Sin DOM ni imports, para probarlo en node (scripts/qa-dinero-indicadores.mjs). */

const pesosFmt = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
export const pesos = (n) => pesosFmt.format(n);
export const aCentavos = (n) => Math.round(Number(n || 0) * 100 + Number.EPSILON * Math.sign(Number(n || 0)));
const aPesos = (c) => c / 100;
const finito = (n) => typeof n === 'number' && Number.isFinite(n);
const redondea1 = (n) => Math.round(n * 10) / 10;

/* Parte ÷ total en %, con un decimal. total ≤ 0 → null. */
export function porcentaje(parte, total) {
  const p = aCentavos(parte), t = aCentavos(total);
  if (!(t > 0)) return null;
  return redondea1((100 * p) / t);
}

/* Reparte 100% entre partes enteras que SIEMPRE suman 100 (método del mayor residuo).
 * Sin total → todas null. */
export function repartePorcentajes(montos) {
  const c = (montos || []).map(aCentavos);
  const total = c.reduce((s, x) => s + Math.max(0, x), 0);
  if (!(total > 0)) return c.map(() => null);
  const exactos = c.map((x) => (100 * Math.max(0, x)) / total);
  const base = exactos.map(Math.floor);
  let falta = 100 - base.reduce((s, x) => s + x, 0);
  exactos.map((x, i) => ({ i, r: x - base[i] })).sort((a, b) => b.r - a.r || a.i - b.i)
    .forEach(({ i }) => { if (falta > 0) { base[i] += 1; falta -= 1; } });
  return base;
}

/* ¿Cuadra? La suma de las partes contra el total, al centavo. */
export function cuadra(total, partes) {
  const dif = aCentavos(total) - (partes || []).reduce((s, x) => s + aCentavos(x), 0);
  return { ok: dif === 0, diferencia: aPesos(dif) };
}

/* 1. ¿Cómo vamos? Entró − salió = quedó. */
export function resumenMes({ entro = 0, salio = 0 } = {}) {
  const e = aCentavos(entro), s = aCentavos(salio), q = e - s;
  const estado = q > 0 ? 'a_favor' : q < 0 ? 'en_contra' : 'empate';
  const frase = estado === 'a_favor' ? `Entró ${pesos(aPesos(e))} y salió ${pesos(aPesos(s))}: el mes va ${pesos(aPesos(q))} a favor.`
    : estado === 'en_contra' ? `Entró ${pesos(aPesos(e))} y salió ${pesos(aPesos(s))}: faltan ${pesos(aPesos(-q))} para empatar el mes.`
    : `Entró lo mismo que salió (${pesos(aPesos(e))}): el mes va empatado.`;
  return { entro: aPesos(e), salio: aPesos(s), quedo: aPesos(q), estado, frase };
}

/* La línea a superar: lo recurrente contra los costos fijos (nómina, renta, servicios). */
export function lineaASuperar({ recurrente = 0, costoFijo = 0 } = {}) {
  const r = aCentavos(recurrente), f = aCentavos(costoFijo), d = r - f;
  const estado = d > 0 ? 'superada' : d < 0 ? 'abajo' : 'justa';
  const cobertura = f > 0 ? redondea1((100 * r) / f) : null;
  const frase = estado === 'superada' ? `Lo recurrente ya paga los fijos y sobran ${pesos(aPesos(d))}.`
    : estado === 'abajo' ? `Faltan ${pesos(aPesos(-d))} de ingreso recurrente para pagar los fijos.`
    : 'Lo recurrente paga los fijos justo: no sobra nada.';
  return { diferencia: aPesos(d), estado, cobertura, frase };
}

/* Posesión del ingreso: recurrente vs extraordinario (suman 100). */
export function posesion({ recurrente = 0, extraordinario = 0 } = {}) {
  const [rec, ext] = repartePorcentajes([recurrente, extraordinario]);
  const frase = rec === null ? 'Este mes no ha entrado dinero.'
    : `De cada $100 que entran, $${rec} son de mensualidades y academias (se repiten cada mes).`;
  return { recurrente: rec, extraordinario: ext, frase };
}

/* Algo ÷ Tanners activos (entra por Tanner, cuesta cada Tanner). */
export function porTanner(monto, activos) {
  const a = Math.floor(Number(activos));
  if (!(a > 0)) return null;
  return aPesos(Math.round(aCentavos(monto) / a));
}

/* Margen por Tanner: lo que deja cada uno. */
export function margenPorTanner({ entro = 0, salio = 0, activos = 0 } = {}) {
  const ent = porTanner(entro, activos), cue = porTanner(salio, activos);
  if (ent === null) return { entra: null, cuesta: null, deja: null, frase: 'Sin Tanners activos: no hay con qué dividir.' };
  const deja = aPesos(aCentavos(ent) - aCentavos(cue));
  const frase = deja >= 0 ? `Cada Tanner deja ${pesos(deja)} al mes.` : `Cada Tanner cuesta ${pesos(-deja)} más de lo que paga.`;
  return { entra: ent, cuesta: cue, deja, frase };
}

/* % cobrado de lo que se cobró en el mes. Puede pasar de 100 (pagos adelantados). */
export function cobradoDelMes({ facturado = 0, cobrado = 0 } = {}) {
  const pct = porcentaje(cobrado, facturado);
  // Se decide en centavos, no con el % redondeado: 99.99% se ve "100.0" y
  // todavía falta dinero (lo encontró la prueba de valores frontera).
  const dif = aCentavos(facturado) - aCentavos(cobrado);
  const falta = Math.max(0, dif);
  const frase = pct === null ? 'Este mes no hay nada por cobrar.'
    : falta === 0 ? 'Ya entró todo lo del mes.' : `Ya entró el ${pct}%. Faltan ${pesos(aPesos(falta))}.`;
  return { pct, falta: aPesos(falta), adelantado: pct !== null && dif < 0, frase };
}

/* Cuánto del ingreso se va en nómina de profes. */
export function nominaVsIngreso({ nomina = 0, ingreso = 0 } = {}) {
  const pct = porcentaje(nomina, ingreso);
  const frase = pct === null ? 'Sin ingresos este periodo.' : `De cada $100 que entran, $${Math.round(pct)} se van en nómina.`;
  return { pct, frase };
}

/* Días para cobrar: promedio de días entre que vence y que pagan.
 * Pagar antes o el mismo día cuenta 0 (no premia ni castiga). */
const dia = (iso) => Date.UTC(+String(iso).slice(0, 4), +String(iso).slice(5, 7) - 1, +String(iso).slice(8, 10));
export function diasParaCobrar(pagos) {
  const v = (pagos || []).filter((p) => p && p.vence && p.pagado)
    .map((p) => Math.max(0, Math.round((dia(p.pagado) - dia(p.vence)) / 86400000)));
  if (!v.length) return { dias: null, frase: 'Sin pagos para medir.' };
  const dias = redondea1(v.reduce((s, x) => s + x, 0) / v.length);
  return { dias, frase: dias === 0 ? 'Pagan a tiempo.' : `En promedio pagan ${dias} días después de que vence.` };
}

/* Antigüedad de la deuda: cuánto lleva cada peso sin pagar. */
export const TRAMOS = Object.freeze([
  { k: 'd0_30', t: '1 a 30 días', max: 30 },
  { k: 'd31_60', t: '31 a 60 días', max: 60 },
  { k: 'd61_90', t: '61 a 90 días', max: 90 },
  { k: 'd90', t: 'Más de 90 días', max: Infinity },
]);
export function antiguedadDeuda(cargos, hoyIso) {
  const hoy = dia(hoyIso);
  const tramos = Object.fromEntries(TRAMOS.map((t) => [t.k, 0]));
  let porVencer = 0;
  for (const c of cargos || []) {
    const saldo = aCentavos(c && c.saldo);
    if (!(saldo > 0)) continue;
    const dias = Math.round((hoy - dia(c.vence)) / 86400000);
    if (dias <= 0) { porVencer += saldo; continue; }
    tramos[TRAMOS.find((t) => dias <= t.max).k] += saldo;
  }
  const total = porVencer + Object.values(tramos).reduce((s, x) => s + x, 0);
  return { porVencer: aPesos(porVencer), ...Object.fromEntries(Object.entries(tramos).map(([k, v]) => [k, aPesos(v)])), total: aPesos(total) };
}

/* Retención: de los que había al empezar, cuántos siguen.
 * Corte (fuente: plantillas de academias juveniles; 70–80% se considera fuerte,
 * cerca de 50% pone en duda al club): ≥80 bien · 60 a <80 ojo · <60 alerta. */
export const RETENCION = Object.freeze({ bien: 80, ojo: 60 });
export function retencion({ alInicio = 0, bajas = 0 } = {}) {
  const ini = Math.floor(Number(alInicio)), b = Math.max(0, Math.floor(Number(bajas)));
  if (!(ini > 0)) return { pct: null, semaforo: null, frase: 'Sin Tanners al inicio del periodo.' };
  if (b > ini) return { pct: null, semaforo: null, frase: 'Revisar: hay más bajas que Tanners al inicio.' };
  const pct = redondea1((100 * (ini - b)) / ini);
  const semaforo = pct >= RETENCION.bien ? 'bien' : pct >= RETENCION.ojo ? 'ojo' : 'alerta';
  return { pct, semaforo, frase: `De cada 10 Tanners, se quedan ${redondea1(pct / 10)}.` };
}

/* Costo de conseguir un Tanner (CAC) = marketing + comisiones por captación ÷ altas. */
export function costoPorAlta({ marketing = 0, altas = 0 } = {}) {
  const a = Math.floor(Number(altas));
  if (!(a > 0)) return { cac: null, frase: aCentavos(marketing) > 0 ? 'Se invirtió en marketing y no hubo altas.' : 'Sin altas ni inversión este periodo.' };
  const cac = aPesos(Math.round(aCentavos(marketing) / a));
  return { cac, frase: `Conseguir cada Tanner nuevo costó ${pesos(cac)}.` };
}

/* Valor de vida (LTV) = lo que deja al mes × meses que se queda.
 * LTV ÷ CAC: ≥3 sano · 1 a <3 justo · <1 pierde (regla 3:1 de negocios por suscripción). */
export const LTV_CAC = Object.freeze({ sano: 3, justo: 1 });
export function valorDeVida({ porMes = 0, mesesPromedio = 0, cac = null } = {}) {
  const m = Number(mesesPromedio);
  if (!(m > 0) || !finito(Number(porMes))) return { ltv: null, razon: null, semaforo: null, frase: 'Sin datos para calcular cuánto deja un Tanner.' };
  const ltv = aPesos(Math.round(aCentavos(porMes) * m));
  if (!(cac > 0)) return { ltv, razon: null, semaforo: null, frase: `Un Tanner deja ${pesos(ltv)} en todo su tiempo en el club.` };
  const razon = redondea1(ltv / cac);
  const semaforo = razon >= LTV_CAC.sano ? 'sano' : razon >= LTV_CAC.justo ? 'justo' : 'pierde';
  return { ltv, razon, semaforo, frase: `Por cada $1 que cuesta conseguir un Tanner, deja $${razon}.` };
}

/* Ocupación: inscritos ÷ cupo de la categoría. Más de 100 es sobrecupo. */
export function ocupacion({ inscritos = 0, cupo = 0 } = {}) {
  const c = Math.floor(Number(cupo)), i = Math.max(0, Math.floor(Number(inscritos)));
  if (!(c > 0)) return { pct: null, libres: null, estado: null, frase: 'La categoría no tiene cupo definido.' };
  const pct = redondea1((100 * i) / c);
  const estado = i > c ? 'sobrecupo' : i === c ? 'lleno' : 'con_lugares';
  const libres = Math.max(0, c - i);
  const frase = estado === 'sobrecupo' ? `Hay ${i - c} Tanners de más.` : estado === 'lleno' ? 'Está llena.' : `Quedan ${libres} lugares.`;
  return { pct, libres, estado, frase };
}

/* Valor del inventario: piezas × costo. Stock negativo es un error de captura y no suma. */
export function valorInventario(items) {
  let total = 0, piezas = 0; const errores = [];
  for (const it of items || []) {
    const s = Math.floor(Number(it && it.stock));
    if (!Number.isFinite(s)) continue;
    if (s < 0) { errores.push(it.nombre || 'sin nombre'); continue; }
    total += s * aCentavos(it.costo); piezas += s;
  }
  return { valor: aPesos(total), piezas, errores, frase: `Hay ${piezas} piezas guardadas que costaron ${pesos(aPesos(total))}.` };
}

/* Tienda: lo que deja. Margen = (vendido − costo) ÷ vendido. */
export function margenTienda({ vendido = 0, costo = 0 } = {}) {
  const v = aCentavos(vendido), c = aCentavos(costo), g = v - c;
  if (!(v > 0)) return { ganancia: aPesos(g), pct: null, frase: 'No hubo ventas en la tienda.' };
  const pct = redondea1((100 * g) / v);
  return { ganancia: aPesos(g), pct, frase: g >= 0 ? `De cada $100 vendidos, quedan $${Math.round(pct)} para el club.` : 'La tienda vendió por debajo de lo que costó.' };
}

/* Cierre estimado: si se cobra lo que falta y se paga lo que toca. */
export function cierreEstimado({ entro = 0, salio = 0, porCobrar = 0, porPagar = 0 } = {}) {
  const c = aCentavos(entro) + aCentavos(porCobrar) - aCentavos(salio) - aCentavos(porPagar);
  return { cierre: aPesos(c), frase: c >= 0 ? `Si se cobra y se paga todo, el mes cierra ${pesos(aPesos(c))} a favor.` : `Aun cobrando todo, el mes cierra ${pesos(aPesos(-c))} en contra.` };
}

/* Cómo entra el dinero: el ingreso del mes por forma de pago.
 * items: movimientos con { method, amount } (incomeByCategory[].items de
 * v2_accounting_overview). Los nombres de método se agrupan en 4 + "Otro".
 * Los % suman 100 y `cuadra` dice si la suma coincide con el ingreso del mes. */
export const METODOS = Object.freeze([
  { k: 'transferencia', t: 'Transferencia' },
  { k: 'efectivo', t: 'Efectivo' },
  { k: 'tarjeta', t: 'Tarjeta' },
  { k: 'en_linea', t: 'En línea (Mercado Pago)' },
  { k: 'otro', t: 'Otro' },
]);
export function metodoDe(nombre) {
  const n = String(nombre || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (/mercado|en linea|online|link|liga/.test(n)) return 'en_linea';
  if (/transf|spei|deposito/.test(n)) return 'transferencia';
  if (/efect|cash/.test(n)) return 'efectivo';
  if (/tarj|terminal|card|debito|credito/.test(n)) return 'tarjeta';
  return 'otro';
}
export function comoEntra(items, ingresoDelMes = null) {
  const suma = new Map(METODOS.map((m) => [m.k, 0]));
  const cuenta = new Map(METODOS.map((m) => [m.k, 0]));
  for (const it of items || []) {
    const v = aCentavos(it && it.amount);
    if (!(v > 0)) continue;
    const k = metodoDe(it.method);
    suma.set(k, suma.get(k) + v);
    cuenta.set(k, cuenta.get(k) + 1);
  }
  const total = [...suma.values()].reduce((s, x) => s + x, 0);
  const pcts = repartePorcentajes(METODOS.map((m) => aPesos(suma.get(m.k))));
  const metodos = METODOS.map((m, i) => ({ ...m, monto: aPesos(suma.get(m.k)), movimientos: cuenta.get(m.k), pct: pcts[i] }))
    .filter((m) => m.monto > 0 || m.k !== 'otro');
  const lider = [...metodos].sort((a, b) => b.monto - a.monto)[0];
  return {
    total: aPesos(total),
    metodos,
    cuadra: ingresoDelMes == null ? null : aCentavos(ingresoDelMes) === total,
    frase: total > 0 ? `La mayor parte entra por ${lider.t.toLowerCase()}: ${pesos(lider.monto)} (${lider.pct}%).` : 'Este mes todavía no entra dinero.',
  };
}

// ── Hoy hay (30/12/2026) ─────────────────────────────────────────────────
// Dos números, efectivo y banco, cada uno desde su último conteo (h176, h216).
// pos = v2_money_position: { cash:{expected,countDate,countAmount,cashIn,cashOut,deposits,withdrawals},
//                            bank:{expected,countDate,countAmount,countNote,bankIn,bankOut,fromCash} }
const MES3 = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const diaCorto = (iso) => { const [, m, d] = String(iso || '').split('-').map(Number); return m && d ? `${d} ${MES3[m - 1]}` : ''; };
function bolsa(x, entra, sale, extra, nombre) {
  const v = aCentavos(x?.expected) / 100;
  const desde = x?.countDate ? `Contaste ${pesos(Number(x.countAmount || 0))} el ${diaCorto(x.countDate)}` : 'Todavía no se ha contado: suma todo desde el primer día';
  const mov = [entra > 0 ? `entró ${pesos(entra)}` : '', sale > 0 ? `salió ${pesos(sale)}` : '', extra].filter(Boolean).join(', ');
  return {
    monto: v,
    contado: Boolean(x?.countDate),
    alerta: v < 0,
    frase: v < 0
      ? `${nombre} sale en ${pesos(v)}: no puede ser. Falta registrar algo o hay que contarlo de nuevo.`
      : `${desde}${mov ? `; desde entonces ${mov}` : '; desde entonces no se ha movido'}. Hoy debe haber ${pesos(v)}.`,
  };
}
export function hoyHay(pos) {
  if (!pos) return null;
  const c = pos.cash || {}, b = pos.bank || {};
  const efectivo = bolsa(c, Number(c.cashIn || 0) + Number(c.deposits || 0), Number(c.cashOut || 0) + Number(c.withdrawals || 0), '', 'El efectivo');
  const banco = bolsa(b, Number(b.bankIn || 0), Number(b.bankOut || 0), Number(b.fromCash || 0) > 0 ? `llegó ${pesos(Number(b.fromCash))} de la caja` : '', 'El banco');
  return { efectivo, banco, total: (aCentavos(efectivo.monto) + aCentavos(banco.monto)) / 100 };
}

/* Cuadrar con el banco (31/12/2026). Presidencia: "¿para qué tenemos ese
 * botón si ya todo cuadra?". Se queda, discreto, porque el banco es lo único
 * que no se equivoca: comisiones, transferencias sin registrar. Una vez al
 * mes avisa con un puntito, y si no cuadra dice cuánto y ofrece registrarlo. */
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

// ¿Ya se cuadró este mes? Si el último conteo es de antes del día 1 (o no hay),
// toca cuadrar el mes que acaba de cerrar.
export function cuadreBanco(banco, hoyISO) {
  const h = ISO.exec(String(hoyISO || ''));
  if (!h) return { pendiente: false, mes: '', texto: '' };
  const [a, m] = [Number(h[1]), Number(h[2])];
  const inicio = `${h[1]}-${h[2]}-01`;
  const conteo = ISO.test(String(banco?.countDate || '')) ? banco.countDate : null;
  const mes = MESES[(m + 10) % 12] + (m === 1 ? ` ${a - 1}` : '');
  if (conteo && conteo >= inicio) {
    const [, cm, cd] = conteo.split('-').map(Number);
    return { pendiente: false, mes, texto: `Cuadrado el ${cd} ${MES3[cm - 1]}` };
  }
  return { pendiente: true, mes, texto: `Toca cuadrar ${mes}` };
}

// El banco contra el sistema, en centavos. "menos": falta un gasto (casi
// siempre comisión); "mas": falta registrar un cobro.
export function diferenciaBanco(esperado, real) {
  const e = aCentavos(esperado), r = aCentavos(real), d = r - e, monto = Math.abs(d) / 100;
  if (d === 0) return { tipo: 'igual', monto: 0, frase: 'Cuadra al centavo con el sistema.' };
  if (d < 0) return { tipo: 'menos', monto, frase: `El banco tiene ${pesos(monto)} menos que el sistema. ¿Fue comisión del banco o de Mercado Pago?` };
  return { tipo: 'mas', monto, frase: `El banco tiene ${pesos(monto)} más que el sistema: falta registrar un cobro. Guárdalo así y después regístralo en Taquilla.` };
}

// Lo que el sistema espera, listo para el campo: 12345 -> "12,345"; 0.5 -> "0.50".
export function montoParaCampo(v) {
  const c = aCentavos(v);
  if (!Number.isFinite(c) || c <= 0) return '';
  const ent = Math.floor(c / 100), dec = c % 100;
  return ent.toLocaleString('en-US') + (dec ? '.' + String(dec).padStart(2, '0') : '');
}

// Inscripciones del año (31/12/2026): cuántos Tanners activos ya pagaron, cuánto
// entró, cuánto falta y por categoría. Viene de v2_inscripciones. "parcial" es
// quien ya abonó algo; "sin_cargo" es quien no tiene cargo ni pago (falta).
export function avanceInscripciones(tanners) {
  const xs = (Array.isArray(tanners) ? tanners : []).filter((t) => t && t.id);
  const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
  const estado = (t) => (t.estado === 'pagado' ? 'pagado' : t.estado === 'parcial' ? 'parcial' : 'falta');
  const cats = new Map();
  let pagados = 0, parciales = 0, faltan = 0, cobrado = 0, falta = 0;
  for (const t of xs) {
    const e = estado(t), debe = Math.max(0, num(t.debe));
    if (e === 'pagado') pagados += 1; else if (e === 'parcial') parciales += 1; else faltan += 1;
    cobrado += Math.max(0, num(t.pagado)); falta += debe;
    const c = String(t.categoria || 'Sin categoría');
    const g = cats.get(c) || { categoria: c, total: 0, pagados: 0, falta: 0 };
    g.total += 1; if (e === 'pagado') g.pagados += 1; g.falta += debe; cats.set(c, g);
  }
  const total = xs.length;
  const pendientes = xs.filter((t) => estado(t) !== 'pagado')
    .map((t) => ({ id: t.id, nombre: String(t.nombre || ''), categoria: String(t.categoria || 'Sin categoría'), debe: Math.max(0, num(t.debe)), pagado: Math.max(0, num(t.pagado)), estado: estado(t) }))
    .sort((a, b) => b.debe - a.debe || a.nombre.localeCompare(b.nombre, 'es'));
  return {
    total, pagados, parciales, faltan,
    cobrado: Math.round(cobrado * 100) / 100, falta: Math.round(falta * 100) / 100,
    pct: porcentaje(pagados, total),
    porCategoria: [...cats.values()].map((g) => ({ ...g, pct: porcentaje(g.pagados, g.total) }))
      .sort((a, b) => (a.pct ?? 0) - (b.pct ?? 0) || b.total - a.total || a.categoria.localeCompare(b.categoria, 'es')),
    pendientes,
  };
}
