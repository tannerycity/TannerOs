/* Las reglas de una PREVENTA (22/12/2026).
 *
 * Presidencia: "un botón para decir: todos tienen que hacer la preventa, que
 * les salga en su portal, ellos digan 'yo quiero' y desde ahí lo paguen". Y
 * después: "la inscripción, un torneo o arbitrajes por adelantado".
 *
 * Dos tipos:
 *   product · un producto del Catálogo. La familia lo pide en la tienda de
 *             siempre (talla, nombre, pago, «Mi pedido»).
 *   charge  · un cobro sin talla. «Me apunto» crea el cargo en su cuenta y lo
 *             paga en el portal como cualquier otro. Puede tener precio
 *             anticipado: X hasta tal fecha (incluida), después el normal.
 *
 * Es OPCIONAL: sólo paga quien toca el botón. Lo obligatorio para una
 * categoría sigue siendo Cargo a varios.
 *
 * Sin DOM y sin llamadas: lo comparten la pantalla del club (/preventas/) y el
 * portal de familias, y se prueba en node (scripts/qa-preventa.mjs). El
 * dinero se suma en centavos: 0.1 + 0.2 no puede dar 0.30000000000000004. */

export const TIPOS = Object.freeze({ product: 'Producto', charge: 'Cobro' });
export const COBROS = Object.freeze({ registration: 'Inscripción', other: 'Otro cobro (torneo, arbitrajes…)' });
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

const cent = (n) => Math.round(Number(n || 0) * 100);
const deCent = (c) => c / 100;
const esFecha = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) && !Number.isNaN(Date.parse(`${s}T12:00:00Z`));

export function pesos(n) {
  const c = cent(n);
  const s = (Math.abs(c) / 100).toLocaleString('es-MX', { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 });
  return `${c < 0 ? '−' : ''}$${s}`;
}
export function fechaCorta(iso) {
  if (!esFecha(iso)) return '';
  const [, m, d] = String(iso).split('-').map(Number);
  return `${d} ${MESES[m - 1]}`;
}
// Días entre dos fechas ISO (b − a), sin que la hora de verano mueva nada.
export function dias(a, b) {
  if (!esFecha(a) || !esFecha(b)) return null;
  return Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000);
}

/* ---- Estado ---- */
export function estado(p, hoy) {
  if (!p) return 'cerrada';
  if (p.status === 'closed') return 'cerrada';
  if (esFecha(p.opensOn) && hoy < p.opensOn) return 'por_abrir';
  if (esFecha(p.closesOn) && hoy > p.closesOn) return 'cerrada';
  return 'abierta';
}
export function cierraEn(p, hoy) {
  const n = dias(hoy, p?.closesOn);
  if (n == null) return '';
  if (n < 0) return 'Ya cerró';
  if (n === 0) return 'Cierra hoy';
  if (n === 1) return 'Cierra mañana';
  return `Cierra en ${n} días`;
}

/* ---- Precio de un cobro (espejo de private.presale_price) ---- */
export function precioHoy(p, hoy) {
  if (!p || p.kind !== 'charge') return null;
  const anticipado = Number(p.earlyAmount);
  if (anticipado > 0 && esFecha(p.earlyUntil) && hoy <= p.earlyUntil) return anticipado;
  return Number(p.amount) || 0;
}
// "$1,500 hasta el 15 ene · después $1,800", o sólo el precio.
export function textoPrecio(p, hoy) {
  if (!p) return '';
  if (p.kind === 'product') return p.productPrice ? pesos(p.productPrice) : '';
  const hoyP = precioHoy(p, hoy);
  if (Number(p.earlyAmount) > 0 && esFecha(p.earlyUntil) && hoy <= p.earlyUntil) {
    return `${pesos(hoyP)} hasta el ${fechaCorta(p.earlyUntil)} · después ${pesos(p.amount)}`;
  }
  return pesos(hoyP);
}
// Para una tarjeta: el precio de hoy grande y la regla en chico, para que
// "$1,500 hasta el 15 ene · después $1,800" no ocupe tres renglones.
export function precioPartes(p, hoy) {
  if (!p) return { grande: '', nota: '' };
  if (p.kind === 'product') return { grande: p.productPrice ? pesos(p.productPrice) : '', nota: '' };
  const enAnticipado = Number(p.earlyAmount) > 0 && esFecha(p.earlyUntil) && hoy <= p.earlyUntil;
  return { grande: pesos(precioHoy(p, hoy)), nota: enAnticipado ? `Precio anticipado hasta el ${fechaCorta(p.earlyUntil)} · después ${pesos(p.amount)}` : '' };
}
// Lo que se ahorra quien se apunta hoy (0 si ya no hay precio anticipado).
export function ahorro(p, hoy) {
  if (!p || p.kind !== 'charge') return 0;
  return Math.max(0, deCent(cent(p.amount) - cent(precioHoy(p, hoy))));
}

/* ---- Validar antes de lanzar ---- */
export function validaPreventa(f = {}, hoy) {
  const errores = [];
  const titulo = String(f.title || '').trim();
  if (titulo.length < 3) errores.push('Ponle un nombre (mínimo 3 letras).');
  if (titulo.length > 80) errores.push('El nombre es muy largo (máximo 80).');
  if (!['product', 'charge'].includes(f.kind)) errores.push('Elige si es un producto o un cobro.');
  const abre = f.opensOn || hoy;
  if (!esFecha(abre)) errores.push('La fecha en que abre no es válida.');
  if (!esFecha(f.closesOn)) errores.push('Elige cuándo cierra.');
  else {
    if (esFecha(abre) && f.closesOn < abre) errores.push('Cierra antes de abrir: revisa las fechas.');
    if (f.closesOn < hoy) errores.push('La fecha de cierre ya pasó.');
  }
  if (f.deliveryOn && !esFecha(f.deliveryOn)) errores.push('La fecha de entrega no es válida.');
  if (f.minUnits !== undefined && f.minUnits !== null && f.minUnits !== '') {
    const m = Number(f.minUnits);
    if (!Number.isInteger(m) || m < 1 || m > 10000) errores.push('El mínimo va de 1 a 10,000.');
  }
  if (f.kind === 'product' && !f.productId) errores.push('Elige el producto del Catálogo.');
  if (f.kind === 'charge') {
    const monto = Number(f.amount);
    if (!(monto > 0)) errores.push('El precio debe ser mayor a cero.');
    else if (monto > 100000) errores.push('El precio es demasiado alto (máximo $100,000).');
    const tieneAnt = f.earlyAmount !== undefined && f.earlyAmount !== null && f.earlyAmount !== '';
    if (tieneAnt || f.earlyUntil) {
      const ant = Number(f.earlyAmount);
      if (!(ant > 0)) errores.push('El precio anticipado debe ser mayor a cero.');
      else if (monto > 0 && cent(ant) >= cent(monto)) errores.push('El precio anticipado tiene que ser menor que el normal.');
      if (!esFecha(f.earlyUntil)) errores.push('Elige hasta qué día vale el precio anticipado.');
      else if (esFecha(f.closesOn) && f.earlyUntil > f.closesOn) errores.push('El precio anticipado no puede durar más que la preventa.');
    }
  }
  return { ok: errores.length === 0, errores };
}
// Lo que se manda a v2_upsert_presale: sólo los campos de su tipo.
export function payload(f = {}) {
  const base = {
    kind: f.kind, title: String(f.title || '').trim(), description: String(f.description || '').trim() || null,
    opensOn: f.opensOn || null, closesOn: f.closesOn, deliveryOn: f.deliveryOn || null,
    minUnits: f.minUnits === '' || f.minUnits == null ? null : Number(f.minUnits),
    categories: [...new Set((f.categories || []).map((c) => String(c).trim()).filter(Boolean))]
  };
  if (f.kind === 'product') return { ...base, productId: f.productId };
  const ant = f.earlyAmount === '' || f.earlyAmount == null ? null : Number(f.earlyAmount);
  return { ...base, chargeType: f.chargeType === 'registration' ? 'registration' : 'other', amount: Number(f.amount),
    earlyAmount: ant, earlyUntil: ant ? f.earlyUntil : null };
}

/* ---- El marcador ---- */
export function marcador(p) {
  const s = p?.stats || {};
  const unidades = Number(s.units) || 0;
  const minimo = Number(p?.minUnits) || 0;
  const totalC = cent(s.total), cobradoC = cent(s.collected), costoC = cent(s.cost);
  const elegibles = Number(s.eligible) || 0, familias = Number(s.players) || 0;
  return {
    unidades, pagadas: Number(s.paidUnits) || 0, minimo,
    faltan: minimo ? Math.max(0, minimo - unidades) : 0,
    pctMeta: minimo ? Math.min(100, Math.round((unidades / minimo) * 100)) : null,
    llegoAlMinimo: minimo ? unidades >= minimo : null,
    total: deCent(totalC), cobrado: deCent(cobradoC), porCobrar: deCent(Math.max(0, totalC - cobradoC)),
    costo: deCent(costoC), deja: deCent(totalC - costoC),
    tanners: familias, elegibles, sinDecidir: Math.max(0, elegibles - familias),
    pctTanners: elegibles ? Math.round((familias / elegibles) * 100) : 0,
    conNombre: Number(s.named) || 0
  };
}
export function frase(p, hoy) {
  const m = marcador(p);
  const cosa = p?.kind === 'charge' ? (m.unidades === 1 ? 'Tanner apuntado' : 'Tanners apuntados') : (m.unidades === 1 ? 'pieza apartada' : 'piezas apartadas');
  const partes = [`${m.unidades} ${cosa}`];
  if (m.minimo) partes.push(m.llegoAlMinimo ? `ya pasó el mínimo de ${m.minimo}` : `faltan ${m.faltan} para el mínimo de ${m.minimo}`);
  if (m.porCobrar > 0) partes.push(`${pesos(m.porCobrar)} sin pagar todavía`);
  if (estado(p, hoy) === 'abierta') partes.push(cierraEn(p, hoy).toLowerCase());
  return partes.join(' · ');
}

/* ---- Por talla y por categoría ---- */
const ORDEN_LETRAS = ['XCH', 'XS', 'CH', 'S', 'M', 'G', 'L', 'XG', 'XL', 'XXG', 'XXL'];
function pesoTalla(t) {
  const s = String(t).trim().toUpperCase();
  if (/^\d+$/.test(s)) return [0, Number(s)];
  const i = ORDEN_LETRAS.indexOf(s);
  if (i >= 0) return [1, i];
  if (s === 'SIN TALLA') return [3, 0];
  return [2, s];
}
export function porTalla(bySize = {}) {
  const filas = Object.entries(bySize || {}).map(([talla, n]) => ({ talla, n: Number(n) || 0 })).filter((x) => x.n > 0);
  filas.sort((a, b) => {
    const [ga, va] = pesoTalla(a.talla), [gb, vb] = pesoTalla(b.talla);
    return ga - gb || (va < vb ? -1 : va > vb ? 1 : 0);
  });
  const max = Math.max(0, ...filas.map((x) => x.n));
  const total = filas.reduce((s, x) => s + x.n, 0);
  return filas.map((x) => ({ ...x, pct: max ? Math.round((x.n / max) * 100) : 0, deTotal: total ? Math.round((x.n / total) * 100) : 0 }));
}
const numCat = (c) => { const m = String(c).match(/(\d+)/); return m ? Number(m[1]) : 999; };
export function porCategoria(stats = {}) {
  const elig = stats.eligibleByCategory || {}, si = stats.byCategory || {};
  const cats = [...new Set([...Object.keys(elig), ...Object.keys(si)])];
  cats.sort((a, b) => numCat(a) - numCat(b) || a.localeCompare(b, 'es'));
  return cats.map((cat) => {
    const de = Number(elig[cat]) || 0, n = Number(si[cat]) || 0;
    return { cat, n, de, pct: de ? Math.min(100, Math.round((n / de) * 100)) : 0 };
  });
}
// Las categorías que menos han entrado (para el recordatorio), mínimo 1 elegible.
export function rezagadas(stats = {}, cuantas = 2) {
  return porCategoria(stats).filter((c) => c.de > 0 && c.pct < 100).sort((a, b) => a.pct - b.pct || b.de - a.de).slice(0, cuantas);
}

/* ---- Portal de familias ---- */
// Qué botón ve la familia para un Tanner en una preventa de cobro.
export function botonCobro(jugador) {
  if (!jugador) return { accion: null, texto: '' };
  if (jugador.signed && jugador.paid) return { accion: null, texto: 'Pagado' };
  if (jugador.signed) return { accion: 'pagar', texto: `Pagar ${pesos(jugador.amount)}` };
  return { accion: 'apuntar', texto: 'Me apunto' };
}
// Cuántos Tanners de esta familia faltan por apuntarse.
export function faltanEnFamilia(p) {
  return (p?.players || []).filter((j) => !j.signed).length;
}
