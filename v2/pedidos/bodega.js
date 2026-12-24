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
const llevaEstampado = it => !!(limpio(it?.nombrePers) || limpio(it?.numero));

/* Un pedido sale de bodega sólo si TODAS sus piezas están en bodega y ninguna
   lleva nombre o número (ésas se estampan: van a producción). La bodega se
   va gastando en el orden de los pedidos, para no prometer la misma pieza
   dos veces. stock: { productId: { talla: piezas } } */
export function planDeBodega(orderIds, items, stock) {
  const queda = {};
  for (const [p, tallas] of Object.entries(stock || {})) queda[p] = { ...tallas };
  const dePedido = new Map();
  for (const it of items || []) {
    if (!dePedido.has(it.orderId)) dePedido.set(it.orderId, []);
    dePedido.get(it.orderId).push(it);
  }
  const deBodega = [], aProducir = [];
  for (const id of orderIds || []) {
    const suyos = dePedido.get(id) || [];
    const pide = {};
    let sePuede = suyos.length > 0;
    for (const it of suyos) {
      if (!it.productId || llevaEstampado(it)) { sePuede = false; break; }
      const k = `${it.productId}\u0000${tallaDe(it)}`;
      pide[k] = (pide[k] || 0) + piezasDe(it);
    }
    if (sePuede) sePuede = Object.entries(pide).every(([k, n]) => { const [p, t] = k.split('\u0000'); return (queda[p]?.[t] || 0) >= n; });
    if (sePuede) {
      for (const [k, n] of Object.entries(pide)) { const [p, t] = k.split('\u0000'); queda[p][t] -= n; }
      deBodega.push(id);
    } else aProducir.push(id);
  }
  return { deBodega, aProducir, queda };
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

/* La bodega en un número: piezas en total y productos con piezas. */
export function totalDeBodega(productos) {
  let piezas = 0, conPiezas = 0;
  for (const p of productos || []) {
    const n = Object.values(p.stock || {}).reduce((s, x) => s + (Number(x) || 0), 0);
    piezas += n; if (n) conPiezas++;
  }
  return { piezas, conPiezas };
}

/* ---------- La pantalla ---------- */
let hoja = null, op = null, productos = [], abierto = null;

function pinta() {
  const c = hoja.querySelector('#bodCuerpo');
  if (!productos.length) { c.innerHTML = '<p class="bod-vacio">No hay productos activos en Catálogo.</p>'; return; }
  const t = totalDeBodega(productos);
  hoja.querySelector('#bodTotal').textContent = t.piezas ? `${t.piezas} ${t.piezas === 1 ? 'pieza' : 'piezas'} en bodega` : 'La bodega está vacía: cuéntala una vez';
  const provs = [...new Set(productos.map(p => limpio(p.supplier)).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
  c.innerHTML = productos.map(p => {
    const n = Object.values(p.stock || {}).reduce((s, x) => s + (Number(x) || 0), 0);
    const abre = abierto === p.id;
    const tallas = abre ? `<div class="bod-tallas">${(p.sizes || ['Única']).map(tl => {
      const q = Number(p.stock?.[tl] || 0);
      return `<div class="bod-talla${q ? ' con' : ''}"><b>${esc(tl)}</b>
        <button type="button" class="bod-menos" data-menos="${esc(p.id)}" data-talla="${esc(tl)}" aria-label="Una menos de talla ${esc(tl)}"${!op.canManage || !q ? ' disabled' : ''}>−</button>
        <output aria-live="polite">${q}</output>
        <button type="button" class="bod-mas" data-mas="${esc(p.id)}" data-talla="${esc(tl)}" aria-label="Una más de talla ${esc(tl)}"${!op.canManage ? ' disabled' : ''}>+</button></div>`;
    }).join('')}</div>
      <label class="bod-prov"><span>¿Quién lo hace?</span>
        <input type="text" list="bodProvs" data-prov="${esc(p.id)}" value="${esc(p.supplier || '')}" placeholder="${esc(op.principal || 'Tremor')} (el principal)"${!op.canManage ? ' disabled' : ''} maxlength="80"></label>` : '';
    return `<article class="bod-prod${abre ? ' abierto' : ''}">
      <button type="button" class="bod-cabeza" data-abre="${esc(p.id)}" aria-expanded="${abre}">
        <span class="bod-nombre"><b>${esc(p.name)}</b><small>${esc(limpio(p.supplier) || op.principal || 'Proveedor principal')}</small></span>
        <span class="bod-n${n ? ' con' : ''}">${n}</span></button>${tallas}</article>`;
  }).join('') + `<datalist id="bodProvs">${[op.principal, ...provs].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).map(v => `<option value="${esc(v)}">`).join('')}</datalist>`;
}

async function cambia(id, talla, delta) {
  const p = productos.find(x => x.id === id); if (!p) return;
  const antes = Number(p.stock?.[talla] || 0), ahora = Math.max(0, antes + delta);
  if (ahora === antes) return;
  p.stock = { ...(p.stock || {}), [talla]: ahora };
  pinta();
  try { await op.rpc('v2_set_store_stock', { organization_id: op.organizationId, product_id: id, talla, quantity: ahora }); }
  catch (e) { p.stock[talla] = antes; pinta(); aviso(e.message || 'No se pudo guardar.'); }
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

export async function abreBodega({ rpc, organizationId, canManage = false, principal = '' }) {
  op = { rpc, organizationId, canManage, principal: limpio(principal) };
  if (!hoja) {
    hoja = document.createElement('div');
    hoja.id = 'bodegaHoja';
    hoja.innerHTML = `<div class="v-fondo" data-cierra></div><section class="v-hoja bod-hoja" role="dialog" aria-modal="true" aria-labelledby="bodTitulo">
      <header><div><small class="bod-kicker">Tienda</small><h2 id="bodTitulo">Bodega</h2><p id="bodTotal" class="v-rango"></p></div><button type="button" class="v-cerrar" data-cierra aria-label="Cerrar">✕</button></header>
      <p class="bod-ayuda">Toca un producto y cuenta lo que hay con <b>+</b> y <b>−</b>. En el corte del viernes, lo que ya está en bodega se entrega sin mandarlo a producir.</p>
      <div id="bodCuerpo" aria-live="polite"></div><p id="bodAviso" class="bod-aviso" role="status" hidden></p></section>`;
    document.body.appendChild(hoja);
    hoja.addEventListener('click', e => {
      if (e.target.closest('[data-cierra]')) { hoja.classList.add('hidden'); op.alCerrar?.(); return; }
      const a = e.target.closest('[data-abre]'); if (a) { abierto = abierto === a.dataset.abre ? null : a.dataset.abre; pinta(); return; }
      const m = e.target.closest('[data-mas]'); if (m) return cambia(m.dataset.mas, m.dataset.talla, 1);
      const n = e.target.closest('[data-menos]'); if (n) return cambia(n.dataset.menos, n.dataset.talla, -1);
    });
    hoja.addEventListener('change', e => { const i = e.target.closest('[data-prov]'); if (i) cambiaProveedor(i.dataset.prov, i.value); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && hoja && !hoja.classList.contains('hidden')) hoja.classList.add('hidden'); });
  }
  hoja.classList.remove('hidden');
  hoja.querySelector('#bodCuerpo').innerHTML = '<p class="bod-vacio">Cargando la bodega…</p>';
  try { productos = await rpc('v2_store_stock', { organization_id: organizationId }) || []; }
  catch (e) { hoja.querySelector('#bodCuerpo').innerHTML = `<p class="bod-vacio">${esc(e.message || 'No se pudo leer la bodega.')}</p>`; return; }
  pinta();
}

/* Lo que hay en bodega, en la forma que pide planDeBodega. */
export async function leeBodega(rpc, organizationId) {
  const lista = await rpc('v2_store_stock', { organization_id: organizationId }) || [];
  const stock = {};
  for (const p of lista) if (p.stock && Object.keys(p.stock).length) stock[p.id] = { ...p.stock };
  return stock;
}
