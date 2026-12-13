/* EL UNIFORME DEL TANNER (10/12/2026), sin DOM: se prueba en Node
   (scripts/qa-familias-uniforme.mjs).

   Mich: "En apartar rápido me gustaría ... un formulario chido no larguísimo
   que se pueda prellenar con los datos del Tanner que tienen elegido para que
   sólo escoja cosas rápido y le ponga aceptar ... la idea es que todo pedido
   se termine en la tienda ... los que ya tienen sus uniformes no tienen una
   alerta". Decisiones de Presidencia:
     1. Tallas: las del último pedido; si no hay, se le preguntan a la familia
        (y el teléfono las recuerda).
     2. Apartar desde el portal se quita: todo termina en la tienda oficial.
     3. Uniformado = 2 jerseys. "Literal". El Kit Dúo cuenta 2.

   Aquí: el semáforo, el kit ya lleno para ESE Tanner, y el carrito que se le
   deja a la tienda (/tienda lo restaura del teléfono, pedido/carrito.js). */
import { ranurasDeKit, ranuraElegida, tallaValida, tiersDeKit, preparaKit, agregaAlCarrito, TIER_NINO, TIER_ADULTO } from '/v2/tienda.js';

export const META_JERSEYS = 2;

/* ---------- El semáforo ----------
   j = v2_portal_uniforme: { entregados, enCamino, porPagar, meta }.
   alerta: sólo los que NO tienen sus 2 en ningún paso. Quien ya los tiene,
   o los tiene pedidos, no recibe ninguna alerta. */
export function estadoUniforme(j = {}, nombre = 'Tu Tanner') {
  const meta = Number(j?.meta) > 0 ? Number(j.meta) : META_JERSEYS;
  const e = Math.max(0, Number(j?.entregados) || 0), c = Math.max(0, Number(j?.enCamino) || 0), p = Math.max(0, Number(j?.porPagar) || 0);
  const tiene = Math.min(meta, e + c + p);
  if (e >= meta) return { clave: 'uniformado', color: 'verde', tiene, meta, alerta: false, pide: false,
    titulo: `${nombre} ya tiene sus ${meta} uniformes`, detalle: '¿Le falta algo más? En la tienda oficial hay piezas sueltas y entrenamiento.' };
  if (e + c >= meta) return { clave: 'en_camino', color: 'amarillo', tiene, meta, alerta: false, pide: false,
    titulo: 'Sus uniformes vienen en camino', detalle: 'Te avisamos cuando estén listos para recoger. El avance está en Inicio, en "Tus pedidos".' };
  if (e + c + p >= meta) return { clave: 'por_pagar', color: 'naranja', tiene, meta, alerta: true, pide: false,
    titulo: 'Falta tu pago para producirlos', detalle: 'En cuanto quede pagado, entra al siguiente envío al proveedor.' };
  if (tiene > 0) return { clave: 'le_falta', color: 'rojo', tiene, meta, alerta: true, pide: true,
    titulo: `A ${nombre} le falta ${meta - tiene} uniforme${meta - tiene === 1 ? '' : 's'}`, detalle: 'Con dos uniformes siempre tiene uno limpio para entrenar y jugar.' };
  return { clave: 'sin', color: 'rojo', tiene: 0, meta, alerta: true, pide: true,
    titulo: `Arma el uniforme de ${nombre}`, detalle: 'Ya llenamos lo que sabemos de tu Tanner: tú sólo confirmas.' };
}

/* ---------- ¿Niño o Adulto? ----------
   Por la edad (hasta 14 años, niño); sin fecha, por la categoría Sub-N. Si
   el kit sólo tiene un precio, ese. */
export function edadDe(nacimiento, hoy = new Date()) {
  const d = nacimiento ? new Date(`${String(nacimiento).slice(0, 10)}T12:00:00`) : null;
  if (!d || Number.isNaN(d.getTime())) return null;
  let a = hoy.getFullYear() - d.getFullYear();
  const m = hoy.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && hoy.getDate() < d.getDate())) a--;
  return a;
}
export function tierDelTanner(kit, player = {}, hoy = new Date()) {
  const tiers = tiersDeKit(kit);
  if (tiers.length === 1) return tiers[0];
  const edad = edadDe(player.birth_date, hoy);
  if (edad !== null) return edad <= 14 ? TIER_NINO : TIER_ADULTO;
  // Sin fecha, la categoría: Sub-12, T10, Baby Tanner.
  const cat = String(player.category || '').trim();
  if (/baby|pre[\s-]?escolar|infantil/i.test(cat)) return TIER_NINO;
  const sub = cat.match(/^(?:sub|t)[\s-]*(\d{1,2})\b/i);
  if (sub) return Number(sub[1]) <= 15 ? TIER_NINO : TIER_ADULTO;
  return null; // que la familia lo elija
}

/* ---------- Qué tipo de pieza es ----------
   La talla se pregunta por tipo, no por pieza: "Jersey" y "Short", no
   "Jersey a elegir 1", "Jersey a elegir 2" y "Short". */
export function tipoDePieza(nombre = '') {
  const n = String(nombre);
  if (/jersey|uniforme|playera/i.test(n)) return 'Jersey';
  if (/short/i.test(n)) return 'Short';
  if (/calcet/i.test(n)) return 'Calcetas';
  if (/sudadera|chamarra|pants/i.test(n)) return 'Abrigo';
  return n.replace(/\s+\d+$/, '').trim() || 'Pieza';
}
const tipoDeRanura = r => tipoDePieza(r?.pool ? (r.base || r.nombre) : (r?.producto?.name || r?.nombre));

/* Las ranuras del kit agrupadas por tipo, con las tallas que existen en
   TODAS las piezas de ese tipo (una talla que un jersey no tiene no se
   ofrece). Las que no piden talla no salen. */
export function gruposDeTalla(kit, elegidos = {}) {
  const grupos = new Map();
  for (const r0 of ranurasDeKit(kit)) {
    const r = ranuraElegida(r0, elegidos);
    if (r.unica || (!r.tallas.length && !r.pool)) continue;
    const tipo = tipoDeRanura(r);
    const g = grupos.get(tipo) || { tipo, ranuras: [], tallas: null };
    g.ranuras.push(r.id);
    if (r.tallas.length) g.tallas = g.tallas ? g.tallas.filter(t => r.tallas.includes(t)) : [...r.tallas];
    grupos.set(tipo, g);
  }
  return [...grupos.values()].map(g => ({ ...g, tallas: g.tallas || [] }));
}

/* Las tallas que ya conocemos de este Tanner, por tipo: primero las que la
   familia eligió en este teléfono, luego las de su último pedido. */
export function tallasConocidas(ultimo, productos = [], guardadas = {}) {
  const porId = new Map(productos.map(p => [String(p.id), p]));
  const out = {};
  for (const i of (ultimo?.items || [])) {
    if (!i?.talla) continue;
    const tipo = tipoDePieza(porId.get(String(i.productId))?.name || i.description || '');
    if (!out[tipo]) out[tipo] = String(i.talla);
  }
  for (const [tipo, t] of Object.entries(guardadas || {})) if (t) out[tipo] = String(t);
  return out;
}

/* ---------- El kit ya lleno ----------
   Kit, Niño/Adulto, los jerseys a elegir (los primeros distintos), las
   tallas que se conocen y la espalda (nombre y número del Tanner). Lo que
   falte queda vacío y la tarjeta lo pregunta. */
export function kitDelTanner(kit, { player = {}, conocidas = {}, hoy = new Date() } = {}) {
  const elegidos = {};
  const usados = new Set();
  for (const r of ranurasDeKit(kit)) {
    if (!r.pool) continue;
    const ops = (r.opciones || []).map(o => String(o.id ?? o.product_id));
    const sig = ops.find(id => !usados.has(id)) || ops[0];
    if (sig) { elegidos[r.id] = sig; usados.add(sig); }
  }
  const tallas = {};
  for (const g of gruposDeTalla(kit, elegidos)) {
    const t = conocidas[g.tipo];
    if (t && (!g.tallas.length || g.tallas.includes(t))) for (const id of g.ranuras) tallas[id] = t;
  }
  const nombre = String(player.first_name || '').trim().split(/\s+/)[0] || '';
  const numero = String(player.jersey_number ?? '').trim();
  return { tier: tierDelTanner(kit, player, hoy), elegidos, tallas, nombre, numero: /^\d{1,3}$/.test(numero) ? numero : '' };
}

/* Qué le falta por contestar a la familia (para pintar sólo eso abierto). */
export function faltantes(kit, opciones = {}) {
  const f = [];
  if (!opciones.tier) f.push('tier');
  for (const g of gruposDeTalla(kit, opciones.elegidos)) if (g.ranuras.some(id => !opciones.tallas?.[id])) f.push(`talla:${g.tipo}`);
  return f;
}

/* Elegir una talla para un tipo la pone en todas sus ranuras. */
export function conTallaDeTipo(kit, opciones = {}, tipo, talla) {
  const g = gruposDeTalla(kit, opciones.elegidos).find(x => x.tipo === tipo);
  if (!g) return opciones;
  const tallas = { ...(opciones.tallas || {}) };
  for (const id of g.ranuras) tallas[id] = talla;
  return { ...opciones, tallas };
}

/* Cambiar un jersey a elegir: si la talla que traía no existe en el nuevo,
   se borra (igual que la tarjeta de kit de siempre). */
export function conJersey(kit, opciones = {}, ranura, productId) {
  const elegidos = { ...(opciones.elegidos || {}), [ranura]: String(productId) };
  const tallas = { ...(opciones.tallas || {}) };
  const r = ranuraElegida(ranurasDeKit(kit).find(x => x.id === ranura), elegidos);
  if (tallas[ranura] && r && r.tallas.length && !tallaValida(r.producto, tallas[ranura])) delete tallas[ranura];
  return { ...opciones, elegidos, tallas };
}

export const linea = (kit, opciones = {}) => preparaKit(kit, opciones);

/* ---------- A la tienda ----------
   La tienda guarda su carrito en el teléfono con esta forma
   (pedido/carrito.js serializaCarrito) y lo restaura al abrir. Se SUMA a lo
   que ya tuviera: nada de lo que la familia dejó en la tienda se pierde. */
export function carritoParaTienda(guardado, lineas = [], ahora = Date.now()) {
  let previo = {};
  try {
    const d = JSON.parse(guardado || '');
    if (d && d.v === 1 && d.lineas && typeof d.lineas === 'object' && ahora - Number(d.at || 0) < 14 * 86400000) previo = d.lineas;
  } catch { /* nada guardado */ }
  let carrito = { ...previo };
  for (const l of lineas) if (l) carrito = agregaAlCarrito(carrito, l);
  return JSON.stringify({ v: 1, at: ahora, lineas: carrito });
}
