/* Bodega y proveedores (24/12/2026, corte del viernes fase 2).
   Presidencia: "pidieron 10 playeras, ¿tenemos en stock, sí o no? ... o
   necesitamos mandar pedir tantos" y "todo va a Tremor, un 80-90%; lo demás
   con otros proveedores".

   - planDeBodega: qué pedidos del corte ya se pueden entregar con lo que hay
     en bodega y cuáles van a producción.
   - porProveedor: las piezas del corte separadas por quién las hace, para
     armar un PDF por proveedor.
   - abreBodega: la pantalla para contar la bodega (+/− por talla) y elegir
     el proveedor de cada producto. */

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const limpio = v => String(v ?? '').trim();

/* La talla de un renglón, igual que la base (private.talla_de_renglon). */
export const tallaDe = it => limpio(it?.talla) || 'Única';
const piezasDe = it => Math.max(1, Math.round(Number(it?.quantity) || 1));
export const llevaEstampado = it => !!(limpio(it?.nombrePers) || limpio(it?.numero));
/* La manga con la que se busca en la bodega (igual que private.manga_de_renglon).
   '?' = jersey sin manga definida: no se adivina. */
export function mangaDe(it) {
  const n = limpio(it?.productName) || limpio(it?.description);
  if (!/jersey|uniforme|playera/i.test(n)) return '';
  if (it?.manga === 'corta' || it?.manga === 'larga') return it.manga;
  return /jersey/i.test(n) ? '?' : 'corta';
}
/* Una celda de la bodega: talla y manga ("M|corta", "Universal|"). */
export const celda = (talla, manga = '') => `${talla}|${manga || ''}`;

/* Un pedido sale de bodega sólo si TODAS sus piezas están en bodega, en su
   talla y su manga. Con nombre o número también sale (29/12/2026: "me los van
   a dar todos sin nombre y sin número, ya yo se los voy a estampar"): va en
   porEstampar. La bodega se va gastando en el orden de los pedidos, para no
   prometer la misma pieza dos veces. stock: { productId: { "M|corta": n } } */
export function planDeBodega(orderIds, items, stock) {
  const queda = {};
  for (const [p, tallas] of Object.entries(stock || {})) queda[p] = { ...tallas };
  const dePedido = new Map();
  for (const it of items || []) {
    if (!dePedido.has(it.orderId)) dePedido.set(it.orderId, []);
    dePedido.get(it.orderId).push(it);
  }
  const deBodega = [], aProducir = [], porEstampar = [];
  for (const id of orderIds || []) {
    const suyos = dePedido.get(id) || [];
    const pide = {};
    let sePuede = suyos.length > 0;
    for (const it of suyos) {
      if (!it.productId || mangaDe(it) === '?') { sePuede = false; break; }
      const k = `${it.productId}\u0000${celda(tallaDe(it), mangaDe(it))}`;
      pide[k] = (pide[k] || 0) + piezasDe(it);
    }
    if (sePuede) sePuede = Object.entries(pide).every(([k, n]) => { const [p, t] = k.split('\u0000'); return (queda[p]?.[t] || 0) >= n; });
    if (sePuede) {
      for (const [k, n] of Object.entries(pide)) { const [p, t] = k.split('\u0000'); queda[p][t] -= n; }
      deBodega.push(id);
      if (suyos.some(llevaEstampado)) porEstampar.push(id);
    } else aProducir.push(id);
  }
  return { deBodega, aProducir, porEstampar, queda };
}

/* Las piezas por proveedor: el principal primero (el que se escribe al
   mandar; un producto sin proveedor es del principal), luego los demás por
   nombre. Mismo nombre con otras mayúsculas = mismo proveedor. */
export function porProveedor(items, principal) {
  const base = limpio(principal) || 'Proveedor';
  const grupos = new Map();
  for (const it of items || []) {
    const nombre = limpio(it.proveedor) || base;
    const k = nombre.toLowerCase();
    if (!grupos.has(k)) grupos.set(k, { proveedor: nombre, items: [], piezas: 0 });
    const g = grupos.get(k);
    g.items.push(it); g.piezas += piezasDe(it);
  }
  const lista = [...grupos.values()];
  const kb = base.toLowerCase();
  return lista.sort((a, b) => (a.proveedor.toLowerCase() === kb ? -1 : b.proveedor.toLowerCase() === kb ? 1 : a.proveedor.localeCompare(b.proveedor, 'es')));
}

/* La hoja del corte de un solo proveedor, para su propio PDF. */
export function hojaDeProveedor(sheet, grupo) {
  return {
    ...sheet,
    items: grupo.items,
    batch: { ...(sheet?.batch || {}), supplierName: grupo.proveedor }
  };
}
/* "Pedido-TC-0003.pdf" → "Pedido-TC-0003-mockap.pdf" cuando hay varios. */
export function nombreConProveedor(nombre, proveedor, varios) {
  if (!varios) return nombre;
  const slug = limpio(proveedor).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'proveedor';
  return String(nombre || 'pedido.pdf').replace(/\.pdf$/i, '') + `-${slug}.pdf`;
}

/* Lo que hay que pedir para bodega (29/12/2026). Presidencia: "siempre voy a
   tratar de tener tres... siempre que ya nomás tengamos uno, hay que mandar
   a pedir". Una talla se cuida desde que se cuenta (meta 3; 0 = no reponer).
   Con 1 o menos, contando lo que ya viene en camino, se pide lo que falta
   para la meta. queda: la bodega después de apartar los pedidos del corte. */
export const META = 3, MINIMO = 1;
export function porPedir(productos, queda = null) {
  const lista = [];
  for (const p of productos || []) for (const c of p.celdas || []) {
    const meta = Number(c.meta) || 0; if (!meta) continue;
    const k = celda(c.talla, c.manga), hay = queda ? Number(queda[p.id]?.[k] || 0) : Number(c.hay) || 0;
    const cuenta = hay + (Number(c.enCamino) || 0);
    if (cuenta > Math.min(MINIMO, meta - 1)) continue;
    lista.push({ productId: p.id, productName: p.name, categoria: p.category || null, proveedor: limpio(p.supplier) || null,
      photoPath: p.photoPath || null, photoBucket: p.photoBucket || null, talla: c.talla, manga: c.manga || '', hay, cantidad: meta - cuenta });
  }
  return lista;
}
export const sumaPiezas = l => (l || []).reduce((n, x) => n + (Number(x.cantidad ?? x.quantity) || 0), 0);
/* Como renglones del PDF: lisas, sin nombre ni número. */
export function renglonesDeBodega(lista) {
  return (lista || []).map((x, i) => ({ itemId: `bodega-${i}`, orderId: 'bodega', orderFolio: 'BODEGA', customerName: 'Bodega', description: x.productName,
    productName: x.productName, productId: x.productId, categoria: x.categoria, talla: x.talla, manga: x.manga || null, quantity: x.cantidad ?? x.quantity,
    proveedor: x.proveedor, photoPath: x.photoPath, photoBucket: x.photoBucket, obs: 'Liso (bodega)' }));
}

/* La bodega en un número: piezas en total y productos con piezas. */
export function totalDeBodega(productos) {
  let piezas = 0, conPiezas = 0;
  for (const p of productos || []) {
    const n = (p.celdas || []).reduce((s, c) => s + (Number(c.hay) || 0), 0);
    piezas += n; if (n) conPiezas++;
  }
  return { piezas, conPiezas };
}

/* La bodega en la forma que pide planDeBodega. */
export function stockDe(productos) {
  const stock = {};
  for (const p of productos || []) for (const c of p.celdas || []) if (Number(c.hay) > 0) (stock[p.id] ||= {})[celda(c.talla, c.manga)] = Number(c.hay);
  return stock;
}
export async function leeBodega(rpc, organizationId) {
  const l = await rpc('v2_store_stock', { organization_id: organizationId });
  return Array.isArray(l) ? l : [];
}

/* ---------- La pantalla ---------- */
let hoja = null, op = null, productos = [], enCamino = [], abierto = null, vista = 'cuenta', pide = null, llega = null;
const pz = n => `${n} ${n === 1 ? 'pieza' : 'piezas'}`;
const conManga = x => `${x.talla}${x.manga ? ` · manga ${x.manga}` : ''}`;
const dia = v => new Intl.DateTimeFormat('es-MX', { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(v)).replace('.', '');
const celdaDe = (p, talla, manga) => (p.celdas || []).find(c => c.talla === talla && (c.manga || '') === manga) || { talla, manga, hay: 0, meta: 0, enCamino: 0, nueva: true };
const PALOMA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
const paso = (id, n, max, que) => `<span class="bod-paso"><button type="button" class="bod-menos" data-baja="${esc(id)}" aria-label="Una menos: ${esc(que)}"${n <= 0 ? ' disabled' : ''}>−</button><output>${n}</output><button type="button" class="bod-mas" data-sube="${esc(id)}" aria-label="Una más: ${esc(que)}"${n >= max ? ' disabled' : ''}>+</button></span>`;

function pintaCuenta() {
  const faltan = porPedir(productos), n = sumaPiezas(faltan), t = totalDeBodega(productos);
  hoja.querySelector('#bodTotal').textContent = t.piezas ? `${pz(t.piezas)} en bodega` : 'La bodega está vacía: cuéntala una vez';
  const provs = [...new Set(productos.map(p => limpio(p.supplier)).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
  const alerta = n ? `<div class="bod-alerta"><div><b>${faltan.length === 1 ? 'Se está acabando 1 talla' : `Se están acabando ${faltan.length} tallas`}</b><small>Queda 1 o ninguna. Pídelas ya: el proveedor tarda.</small></div>${op.canManage ? `<button type="button" class="t-grande oro" data-ver-pedir>Pedir ${pz(n)}</button>` : ''}</div>` : '';
  const camino = enCamino.map(o => { const f = o.items.reduce((s, i) => s + i.quantity - i.received, 0);
    return `<div class="t-envio"><div><b>${esc(o.proveedor)} · ${pz(f)}</b><span>En camino para bodega · pedido el ${esc(dia(o.pedidoEl))}</span></div>${op.canManage ? `<div class="t-envio-acc"><button type="button" class="t-grande azul" data-ver-llega="${esc(o.id)}">Ya llegó</button></div>` : ''}</div>`; }).join('');
  const lista = productos.map(p => {
    const total = (p.celdas || []).reduce((s, c) => s + (Number(c.hay) || 0), 0), abre = abierto === p.id, mangas = p.mangas?.length ? p.mangas : [''], tallas = p.sizes?.length ? p.sizes : ['Única'];
    const bajo = porPedir([p]).length;
    const grupo = m => `${m ? `<h3 class="bod-manga">Manga ${m}</h3>` : ''}<div class="bod-tallas">${tallas.map(tl => {
      const c = celdaDe(p, tl, m), q = Number(c.hay) || 0, que = `${p.name}, talla ${tl}${m ? `, manga ${m}` : ''}`, d = `data-p="${esc(p.id)}" data-talla="${esc(tl)}" data-manga="${m}"`, poco = c.meta && q + c.enCamino <= Math.min(MINIMO, c.meta - 1);
      return `<div class="bod-talla${q ? ' con' : ''}${poco ? ' poco' : ''}"><b>${esc(tl)}</b>
        <button type="button" class="bod-menos" ${d} data-delta="-1" aria-label="Una menos de ${esc(que)}"${!op.canManage || !q ? ' disabled' : ''}>−</button>
        <output aria-live="polite">${q}</output>
        <button type="button" class="bod-mas" ${d} data-delta="1" aria-label="Una más de ${esc(que)}"${!op.canManage ? ' disabled' : ''}>+</button>
        <button type="button" class="bod-meta" ${d} data-meta="${c.meta ? 0 : META}" aria-pressed="${!!c.meta}" aria-label="Siempre tener ${META} de ${esc(que)}"${!op.canManage ? ' disabled' : ''}>${c.meta ? `Siempre ${c.meta}` : 'Sin reponer'}</button>
        ${c.enCamino ? `<small class="bod-viene">Vienen ${c.enCamino}</small>` : ''}</div>`;
    }).join('')}</div>`;
    const sin = tallas.length * mangas.length - (p.celdas || []).filter(c => c.meta).length;
    const dentro = abre ? `${mangas.map(grupo).join('')}
      ${op.canManage && sin > 0 ? `<button type="button" class="bod-todas" data-todas="${esc(p.id)}">Siempre ${META} en todas las tallas</button>` : ''}
      <label class="bod-prov"><span>¿Quién lo hace?</span>
        <input type="text" list="bodProvs" data-prov="${esc(p.id)}" value="${esc(p.supplier || '')}" placeholder="${esc(op.principal || 'Tremor')} (el principal)"${!op.canManage ? ' disabled' : ''} maxlength="80"></label>` : '';
    return `<article class="bod-prod${abre ? ' abierto' : ''}">
      <button type="button" class="bod-cabeza" data-abre="${esc(p.id)}" aria-expanded="${abre}">
        <span class="bod-nombre"><b>${esc(p.name)}</b><small${bajo ? ' class="poco"' : ''}>${bajo ? `${bajo} ${bajo === 1 ? 'talla por pedir' : 'tallas por pedir'}` : esc(limpio(p.supplier) || op.principal || 'Proveedor principal')}</small></span>
        <span class="bod-n${total ? ' con' : ''}">${total}</span></button>${dentro}</article>`;
  }).join('');
  return `${alerta}${camino}<p class="bod-ayuda">Cuenta lo que hay con <b>+</b> y <b>−</b>. Lo que cuentas se cuida solo: al quedar 1, te avisa para pedir hasta tener ${META}.</p>
    ${lista || '<p class="bod-vacio">No hay productos activos en Catálogo.</p>'}
    <datalist id="bodProvs">${[op.principal, ...provs].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).map(v => `<option value="${esc(v)}">`).join('')}</datalist>`;
}
function pintaPedir() {
  const n = sumaPiezas(pide.lista);
  hoja.querySelector('#bodTotal').textContent = pide.listo ? '' : `${pz(n)} para bodega`;
  if (pide.listo) return `<div class="envio-listo"><div class="envio-palomita">${PALOMA}</div><h2>Pedido listo</h2><p>${pz(n)} para bodega. Mándale su PDF a cada proveedor.</p></div>
    <div class="envio-provs">${pide.pdfs.map((x, i) => `<div class="envio-prov"><span><b>${esc(x.proveedor)}</b><small>${pz(x.piezas)}</small></span><button type="button" class="envio-prov-wa" data-pdf-wa="${i}">WhatsApp</button><button type="button" class="envio-prov-pdf" data-pdf-baja="${i}" aria-label="Descargar PDF de ${esc(x.proveedor)}">PDF</button></div>`).join('')}</div>
    ${pide.error ? `<div class="pres-error" role="alert">${esc(pide.error)}</div>` : ''}<button type="button" class="envio-link" data-regresa>Listo</button>`;
  const grupos = porProveedor(pide.lista, op.principal || 'Tremor');
  return `<p class="bod-ayuda">Van <b>lisos</b>, sin nombre ni número. Cambia las cantidades si quieres.</p>
    ${grupos.map(g => `<section class="bod-grupo"><h3><span>${esc(g.proveedor)}</span><em>${pz(sumaPiezas(g.items))}</em></h3>${g.items.map(x => { const i = pide.lista.indexOf(x);
      return `<div class="bod-fila${x.cantidad ? '' : ' cero'}"><span><b>${esc(x.productName)}</b><small>${esc(conManga(x))} · ${x.hay ? `queda ${x.hay}` : 'no queda'}</small></span>${paso(i, x.cantidad, 200, `${x.productName} ${conManga(x)}`)}</div>`; }).join('')}</section>`).join('')}
    ${pide.error ? `<div class="pres-error" role="alert">${esc(pide.error)}</div>` : ''}
    <div class="bod-pie"><button type="button" class="t-grande oro" data-pide${!n || pide.enviando ? ' disabled' : ''}>${pide.enviando ? 'Pidiendo…' : `Pedir ${pz(n)}`}</button><button type="button" class="envio-link" data-regresa>Ahora no</button></div>`;
}
function pintaLlega() {
  const n = llega.items.reduce((s, i) => s + i.llegaron, 0), falta = llega.items.reduce((s, i) => s + i.quantity - i.received - i.llegaron, 0);
  hoja.querySelector('#bodTotal').textContent = `${llega.proveedor} · para bodega`;
  return `<p class="bod-ayuda">Cuenta lo que llegó. Baja con <b>−</b> lo que no vino: se queda en camino.</p>
    <section class="bod-grupo">${llega.items.map((x, i) => `<div class="bod-fila${x.llegaron ? '' : ' cero'}"><span><b>${esc(x.productName)}</b><small>${esc(conManga(x))} · ${x.quantity - x.received === 1 ? 'se pidió 1' : `se pidieron ${x.quantity - x.received}`}</small></span>${paso(i, x.llegaron, x.quantity - x.received, `${x.productName} ${conManga(x)}`)}</div>`).join('')}</section>
    ${llega.error ? `<div class="pres-error" role="alert">${esc(llega.error)}</div>` : ''}
    <div class="bod-pie"><button type="button" class="t-grande oro" data-recibe${!n || llega.enviando ? ' disabled' : ''}>${llega.enviando ? 'Guardando…' : falta ? `Sumar ${n} · faltan ${falta}` : `Llegó todo · sumar ${n}`}</button>
      <button type="button" class="envio-link" data-regresa>Todavía no</button><button type="button" class="envio-link peligro" data-no-viene>Ya no viene lo que falta</button></div>`;
}
function pinta() {
  hoja.querySelector('#bodTitulo').textContent = vista === 'pedir' ? 'Pedir para bodega' : vista === 'llega' ? '¿Qué llegó?' : 'Bodega';
  hoja.querySelector('#bodCuerpo').innerHTML = vista === 'pedir' ? pintaPedir() : vista === 'llega' ? pintaLlega() : pintaCuenta();
}
function ve(v) { vista = v; pinta(); hoja.querySelector('.bod-hoja').scrollTop = 0; }
async function recarga() {
  const [l, c] = await Promise.all([leeBodega(op.rpc, op.organizationId), op.rpc('v2_stock_orders', { organization_id: op.organizationId })]);
  productos = l; enCamino = Array.isArray(c) ? c : [];
}

/* Contar manda la diferencia, no el total: si dos cuentan a la vez o sale un
   pedido mientras, no se pisan. La base contesta cuánto quedó. */
async function cuenta(id, talla, manga, delta, meta = null) {
  const p = productos.find(x => x.id === id); if (!p) return;
  let c = celdaDe(p, talla, manga); const antes = { ...c };
  if (c.nueva) { c = { talla, manga, hay: 0, meta: META, enCamino: 0 }; (p.celdas ||= []).push(c); }
  c.hay = Math.max(0, c.hay + delta); if (meta !== null) c.meta = meta;
  c.vuelo = (c.vuelo || 0) + 1; pinta();
  try {
    const r = await op.rpc('v2_count_store_stock', { organization_id: op.organizationId, product_id: id, talla, manga, delta, meta });
    c.vuelo--; if (!c.vuelo && r) { c.hay = Number(r.hay); c.meta = Number(r.meta); }
  } catch (e) { c.vuelo--; c.hay = Math.max(0, c.hay - delta); if (meta !== null) c.meta = antes.meta; aviso(e.message || 'No se pudo guardar.'); }
  if (vista === 'cuenta') pinta();
}
async function pideYa() {
  if (pide.enviando) return; const items = pide.lista.filter(x => x.cantidad > 0); if (!items.length) return;
  pide.enviando = true; pide.error = ''; pinta();
  try {
    const orden = await op.rpc('v2_create_stock_orders', { organization_id: op.organizationId, request_id: pide.llave, supplier: op.principal || 'Tremor', items: items.map(x => ({ productId: x.productId, talla: x.talla, manga: x.manga, cantidad: x.cantidad })) });
    // El PDF sale de lo que quedó guardado, no de lo que hay en pantalla.
    pide.pdfs = await op.pdfsDeBodega(orden); pide.lista = items; pide.listo = true;
    await recarga().catch(() => {});
  } catch (e) { pide.error = e.message || 'No se pudo pedir.'; }
  pide.enviando = false; pinta();
}
async function recibeYa() {
  if (llega.enviando) return; llega.enviando = true; llega.error = ''; pinta();
  try {
    const r = await op.rpc('v2_receive_stock_order', { organization_id: op.organizationId, stock_order_id: llega.id, items: llega.items.filter(i => i.llegaron).map(i => ({ itemId: i.itemId, llegaron: i.llegaron })) });
    await recarga(); ve('cuenta'); aviso(`Listo: ${pz(Number(r?.llegaron || 0))} más en bodega${r?.faltan ? `, faltan ${r.faltan}` : ''}`);
  } catch (e) { llega.enviando = false; llega.error = e.message || 'No se pudo guardar.'; pinta(); }
}
async function cambiaProveedor(id, valor) {
  const p = productos.find(x => x.id === id); if (!p) return;
  const nuevo = limpio(valor), antes = p.supplier || '';
  if (nuevo === limpio(antes)) return;
  p.supplier = nuevo || null; pinta();
  try { await op.rpc('v2_set_product_supplier', { organization_id: op.organizationId, product_id: id, supplier: nuevo || null }); aviso(nuevo ? `Listo: lo hace ${nuevo}` : 'Listo: lo hace el proveedor principal'); }
  catch (e) { p.supplier = antes || null; pinta(); aviso(e.message || 'No se pudo guardar.'); }
}
function aviso(t) { const a = hoja.querySelector('#bodAviso'); a.textContent = t; a.hidden = !t; clearTimeout(aviso.t); aviso.t = setTimeout(() => { a.hidden = true; }, 3200); }
function cierra() { if (pide?.enviando || llega?.enviando) return; hoja.classList.add('hidden'); op.alCerrar?.(); }

function veLlega(id) {
  const o = enCamino.find(x => x.id === id); if (!o) return pinta();
  llega = { ...o, items: o.items.filter(i => i.quantity > i.received).map(i => ({ ...i, llegaron: i.quantity - i.received })) }; ve('llega');
}
async function clic(e) {
  const t = s => e.target.closest(s); let b;
  if (t('[data-cierra]')) return cierra();
  if (t('[data-regresa]')) return ve('cuenta');
  if ((b = t('[data-abre]'))) { abierto = abierto === b.dataset.abre ? null : b.dataset.abre; return pinta(); }
  if ((b = t('[data-delta]'))) return cuenta(b.dataset.p, b.dataset.talla, b.dataset.manga, Number(b.dataset.delta));
  if ((b = t('[data-meta]'))) return cuenta(b.dataset.p, b.dataset.talla, b.dataset.manga, 0, Number(b.dataset.meta));
  if ((b = t('[data-todas]'))) {
    const p = productos.find(x => x.id === b.dataset.todas); if (!p) return;
    const faltan = (p.mangas?.length ? p.mangas : ['']).flatMap(m => (p.sizes?.length ? p.sizes : ['Única']).filter(tl => !celdaDe(p, tl, m).meta).map(tl => [tl, m]));
    await Promise.all(faltan.map(([tl, m]) => cuenta(p.id, tl, m, 0, META))); return;
  }
  if (t('[data-ver-pedir]')) { pide = { lista: porPedir(productos), llave: crypto.randomUUID() }; return ve('pedir'); }
  if ((b = t('[data-ver-llega]'))) return veLlega(b.dataset.verLlega);
  if ((b = t('[data-sube],[data-baja]'))) { const d = b.dataset.sube !== undefined ? 1 : -1, i = Number(b.dataset.sube ?? b.dataset.baja);
    if (vista === 'pedir') pide.lista[i].cantidad = Math.max(0, Math.min(200, pide.lista[i].cantidad + d));
    else { const x = llega.items[i]; x.llegaron = Math.max(0, Math.min(x.quantity - x.received, x.llegaron + d)); }
    return pinta(); }
  if (t('[data-pide]')) return pideYa();
  if (t('[data-recibe]')) return recibeYa();
  if (t('[data-no-viene]')) {
    if (!await window.tosConfirm({ kicker: 'BODEGA', title: 'Ya no viene', message: `Lo que falta de ${llega.proveedor} deja de contar como en camino. No suma nada a la bodega.`, confirmText: 'Sí, quitarlo', danger: true })) return;
    try { await op.rpc('v2_cancel_stock_order', { organization_id: op.organizationId, stock_order_id: llega.id }); await recarga(); ve('cuenta'); } catch (err) { llega.error = err.message; pinta(); }
    return;
  }
  if ((b = t('[data-pdf-wa],[data-pdf-baja]'))) { const x = pide.pdfs[Number(b.dataset.pdfWa ?? b.dataset.pdfBaja)]; pide.error = '';
    if (b.dataset.pdfBaja !== undefined) return op.descarga(x.doc, x.nombre);
    try { if (await op.comparte(x.doc, x.nombre, `Pedido para bodega · ${x.proveedor}`) === 'descargado') pide.error = 'En la compu se descarga: adjúntalo en WhatsApp Web o Business.'; } catch (err) { pide.error = err.message || 'No se pudo compartir.'; }
    pinta(); }
}

/* deps: pdfsDeBodega(pedidos) → [{proveedor, piezas, doc, nombre}], comparte, descarga */
export async function abreBodega({ rpc, organizationId, canManage = false, principal = '', pedir = false, llega: abreLlega = null, ...deps }) {
  op = { rpc, organizationId, canManage, principal: limpio(principal), ...deps };
  if (!hoja) {
    hoja = document.createElement('div');
    hoja.id = 'bodegaHoja';
    hoja.innerHTML = `<div class="v-fondo" data-cierra></div><section class="v-hoja bod-hoja" role="dialog" aria-modal="true" aria-labelledby="bodTitulo">
      <header><div><small class="bod-kicker">Tienda</small><h2 id="bodTitulo">Bodega</h2><p id="bodTotal" class="v-rango"></p></div><button type="button" class="v-cerrar" data-cierra aria-label="Cerrar">✕</button></header>
      <div id="bodCuerpo"></div><p id="bodAviso" class="bod-aviso" role="status" hidden></p></section>`;
    document.body.appendChild(hoja);
    hoja.addEventListener('click', clic);
    hoja.addEventListener('change', e => { const i = e.target.closest('[data-prov]'); if (i) cambiaProveedor(i.dataset.prov, i.value); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && hoja && !hoja.classList.contains('hidden')) cierra(); });
  }
  hoja.classList.remove('hidden'); vista = 'cuenta'; pide = llega = null;
  hoja.querySelector('#bodCuerpo').innerHTML = '<p class="bod-vacio">Cargando la bodega…</p>';
  try { await recarga(); }
  catch (e) { hoja.querySelector('#bodCuerpo').innerHTML = `<p class="bod-vacio">${esc(e.message || 'No se pudo leer la bodega.')}</p>`; return; }
  if (abreLlega) return veLlega(abreLlega);
  const l = pedir ? porPedir(productos) : [];
  if (l.length) { pide = { lista: l, llave: crypto.randomUUID() }; ve('pedir'); } else pinta();
}
