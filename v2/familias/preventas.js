/* Preventas en el portal de familias (22/12/2026, h150).
 * Presidencia: "que les salga en su portal de familias, ellos digan 'yo
 * quiero', y desde ahí lo paguen".
 *
 * Una tarjeta grande arriba del Inicio (y de la Tienda) por cada preventa
 * abierta. Dos caminos, según lo que se prevende:
 *   · Producto (gorra, parches, uniforme): «La quiero» → para cada Tanner, su
 *     talla (NUNCA viene puesta) y su nombre si se borda → la tienda de
 *     siempre, donde se paga y luego se sigue en «Mi pedido».
 *   · Cobro (inscripción, torneo, arbitrajes): «Me apunto» por Tanner → crea
 *     el cargo en su cuenta (con el precio anticipado si aún vale) → «Pagar»
 *     lleva a su cuenta, donde se paga como cualquier otro cargo.
 * Si la base aún no tiene preventas (h150 sin aplicar), no sale nada.
 * Las reglas (precio de hoy, cierre, botón) viven en /v2/preventa.js. */
import { cierraEn, precioPartes, precioHoy, ahorro, botonCobro, pesos, fechaCorta } from '/v2/preventa.js';
import { preparaLinea, tallasDe, tallaUnica, aceptaPersonalizacion } from '/v2/tienda.js';

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hoyLocal = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const nombreCorto = (j) => String(j?.name || '').trim().split(/\s+/)[0] || 'Tu Tanner';

const st = { lista: null, abierta: null, elegidos: {}, error: '' };

/* caja: el contenedor. deps: { rpc, productos: async () => [productos del
   catálogo del portal, con oferta y recargos], alaTienda(lineas),
   irACuenta(playerId), aviso(texto) } */
export async function pintaPreventas(caja, deps) {
  if (!caja) return;
  if (!st.lista) {
    try { st.lista = await deps.rpc('v2_portal_presales'); }
    catch (_) { st.lista = []; }
  }
  const lista = Array.isArray(st.lista) ? st.lista : [];
  if (!lista.length || !caja.isConnected) { caja.innerHTML = ''; return; }
  const hoy = hoyLocal();
  caja.innerHTML = lista.map((p) => tarjeta(p, hoy, deps)).join('');
  cablea(caja, deps);
}
export function olvidaPreventas() { st.lista = null; st.abierta = null; st.elegidos = {}; st.error = ''; }

function tarjeta(p, hoy, deps) {
  const prod = p.kind === 'product';
  const abierta = st.abierta === p.id;
  const ya = Number(p.count) || 0;
  const precio = precioPartes(p, hoy);
  const ahorra = prod ? 0 : ahorro(p, hoy);
  const jugadores = Array.isArray(p.players) ? p.players : [];
  const todosListos = !prod && jugadores.length && jugadores.every((j) => j.signed && j.paid);
  const cabeza = `<span class="fam-pv-sello">Preventa · ${esc(cierraEn(p, hoy))}</span>
    <h2>${esc(p.title)}</h2>
    ${p.description ? `<p class="fam-pv-desc">${esc(p.description)}</p>` : ''}
    <div class="fam-pv-precio"><b>${esc(precio.grande)}</b>${ahorra > 0 ? `<small>Te ahorras ${esc(pesos(ahorra))} si te apuntas hoy</small>` : ''}</div>
    ${precio.nota ? `<p class="fam-pv-ya">${esc(precio.nota)}</p>` : ''}
    ${ya ? `<p class="fam-pv-ya">${ya} Tanner${ya === 1 ? '' : 's'} ya ${prod ? (ya === 1 ? 'la apartó' : 'la apartaron') : (ya === 1 ? 'se apuntó' : 'se apuntaron')}</p>` : ''}
    ${prod && p.deliveryOn ? `<p class="fam-pv-ya">Llega aprox. el ${esc(fechaCorta(p.deliveryOn))}</p>` : ''}`;
  let cuerpo = '';
  if (prod) {
    cuerpo = abierta ? formaProducto(p) : `<button type="button" class="fam-pv-btn" data-pv-abre="${esc(p.id)}">La quiero</button>`;
  } else if (todosListos) {
    cuerpo = '<p class="fam-pv-listo">¡Listo! Ya está pagado.</p>';
  } else {
    cuerpo = `<ul class="fam-pv-tanners">${jugadores.map((j) => {
      const b = botonCobro(j);
      return `<li><span>${esc(nombreCorto(j))}${j.category ? ` <small>${esc(j.category)}</small>` : ''}</span>
        ${b.accion ? `<button type="button" class="fam-pv-btn${b.accion === 'pagar' ? ' fam-pv-btn-pagar' : ''}" data-pv-${b.accion}="${esc(p.id)}" data-player="${esc(j.playerId)}">${esc(b.texto)}</button>` : `<span class="fam-pv-ok">${esc(b.texto)}</span>`}</li>`;
    }).join('')}</ul>`;
  }
  return `<section class="fam-card fam-pv" aria-label="Preventa: ${esc(p.title)}">${cabeza}${cuerpo}
    ${st.error && abierta ? `<p class="fam-pv-error" role="alert">${esc(st.error)}</p>` : ''}</section>`;
}

function formaProducto(p) {
  const jugadores = Array.isArray(p.players) ? p.players : [];
  const prod = { id: p.productId, name: p.productName, sizes: p.productSizes, personalizable: p.productPersonalizable };
  const tallas = tallasDe(prod), unica = tallaUnica(prod), borda = aceptaPersonalizacion(prod);
  const sel = st.elegidos[p.id] || {};
  const filas = jugadores.map((j) => {
    const e = sel[j.playerId] || {};
    return `<li class="fam-pv-fila${e.on ? ' on' : ''}">
      <label class="fam-pv-quien"><input type="checkbox" data-pv-quien="${esc(j.playerId)}" ${e.on ? 'checked' : ''}> ${esc(nombreCorto(j))}${j.category ? ` <small>${esc(j.category)}</small>` : ''}</label>
      ${e.on && !unica && tallas.length ? `<label>Talla<select data-pv-talla="${esc(j.playerId)}"><option value="">Elige…</option>${tallas.map((t) => `<option ${t === e.talla ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>` : ''}
      ${e.on && borda ? `<label>Nombre <small>(opcional)</small><input data-pv-nombre="${esc(j.playerId)}" maxlength="14" value="${esc(e.nombre || '')}" placeholder="${esc(nombreCorto(j).toUpperCase())}"></label>` : ''}
    </li>`;
  }).join('');
  const otra = sel.__yo || {};
  return `<p class="fam-pv-pregunta">¿Para quién es?</p>
    <ul class="fam-pv-filas">${filas}
      <li class="fam-pv-fila${otra.on ? ' on' : ''}"><label class="fam-pv-quien"><input type="checkbox" data-pv-quien="__yo" ${otra.on ? 'checked' : ''}> Una para mí</label>
      ${otra.on && !unica && tallas.length ? `<label>Talla<select data-pv-talla="__yo"><option value="">Elige…</option>${tallas.map((t) => `<option ${t === otra.talla ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>` : ''}</li>
    </ul>
    <div class="fam-pv-acciones"><button type="button" class="fam-pv-btn" data-pv-tienda="${esc(p.id)}">Agregar y pagar</button>
    <button type="button" class="fam-link" data-pv-cierra>Ahora no</button></div>`;
}

function cablea(caja, deps) {
  const repinta = () => pintaPreventas(caja, deps);
  const p = (id) => (st.lista || []).find((x) => x.id === id);
  caja.querySelectorAll('[data-pv-abre]').forEach((b) => b.addEventListener('click', () => {
    st.abierta = b.dataset.pvAbre; st.error = '';
    const pre = p(st.abierta);
    // Si sólo hay un Tanner, ya viene marcado (la talla no).
    if (pre && (pre.players || []).length === 1 && !st.elegidos[pre.id]) st.elegidos[pre.id] = { [pre.players[0].playerId]: { on: true } };
    repinta();
  }));
  caja.querySelector('[data-pv-cierra]')?.addEventListener('click', () => { st.abierta = null; st.error = ''; repinta(); });
  const sel = () => (st.elegidos[st.abierta] ||= {});
  caja.querySelectorAll('[data-pv-quien]').forEach((c) => c.addEventListener('change', () => {
    const s = sel(); s[c.dataset.pvQuien] = { ...(s[c.dataset.pvQuien] || {}), on: c.checked }; st.error = ''; repinta();
  }));
  caja.querySelectorAll('[data-pv-talla]').forEach((c) => c.addEventListener('change', () => {
    const s = sel(); s[c.dataset.pvTalla] = { ...(s[c.dataset.pvTalla] || {}), talla: c.value }; st.error = '';
  }));
  caja.querySelectorAll('[data-pv-nombre]').forEach((c) => c.addEventListener('input', () => {
    const s = sel(); s[c.dataset.pvNombre] = { ...(s[c.dataset.pvNombre] || {}), nombre: c.value };
  }));
  caja.querySelector('[data-pv-tienda]')?.addEventListener('click', async (e) => {
    const pre = p(e.currentTarget.dataset.pvTienda); if (!pre) return;
    const s = st.elegidos[pre.id] || {};
    const quienes = Object.entries(s).filter(([, v]) => v.on);
    if (!quienes.length) { st.error = 'Marca para quién es.'; repinta(); return; }
    let productos = [];
    try { productos = await deps.productos(); } catch (_) { productos = []; }
    const producto = productos.find((x) => x.id === pre.productId);
    if (!producto) { st.error = 'Este producto ya no está en la tienda. Pregunta en el club.'; repinta(); return; }
    const lineas = [];
    for (const [pid, v] of quienes) {
      const r = preparaLinea(producto, { talla: v.talla, cantidad: 1, nombre: v.nombre });
      if (!r.ok) {
        const j = (pre.players || []).find((x) => x.playerId === pid);
        st.error = `${pid === '__yo' ? 'La tuya' : nombreCorto(j)}: ${r.motivo}`; repinta(); return;
      }
      lineas.push(r.linea);
    }
    deps.alaTienda(lineas);
  });
  caja.querySelectorAll('[data-pv-apuntar]').forEach((b) => b.addEventListener('click', async () => {
    const pre = p(b.dataset.pvApuntar), j = (pre?.players || []).find((x) => x.playerId === b.dataset.player);
    if (!pre || !j) return;
    const precio = pesos(precioHoy(pre, hoyLocal()));
    const ok = await window.tosConfirm({ title: pre.title, message: `Se agrega ${precio} a la cuenta de ${nombreCorto(j)} y lo pagas desde ahí. ¿Lo apuntamos?`, confirmText: 'Sí, apuntar' });
    if (!ok) return;
    b.disabled = true; b.textContent = 'Apuntando…';
    try {
      await deps.rpc('v2_portal_presale_signup', { presale_id: pre.id, player_id: j.playerId });
      st.lista = null; st.abierta = pre.id; st.error = '';
      deps.aviso?.(`${nombreCorto(j)} quedó apuntado. Ya puedes pagarlo.`);
      deps.alCambiar?.();
      await repinta();
    } catch (err) {
      st.abierta = pre.id; st.error = String(err?.message || 'No se pudo apuntar. Intenta de nuevo.'); await repinta();
    }
  }));
  caja.querySelectorAll('[data-pv-pagar]').forEach((b) => b.addEventListener('click', () => deps.irACuenta(b.dataset.player)));
}
