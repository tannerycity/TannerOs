/* Recibir el corte talla por talla (25/12/2026, corte del viernes fase 3).
   Presidencia: al llegar el corte, revisar contra lo pedido. "¿Llegaron 3 M?
   · ¿2 L? falta 1". Lo que llegó completo pasa a "Para entregar"; lo que
   faltó se queda con el proveedor, a la vista, hasta que llegue. */

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const limpio = v => String(v ?? '').trim();
const piezasDe = it => Math.max(1, Math.round(Number(it?.quantity) || 1));

/* Quién es la pieza: el nombre y número del jersey, o la familia. */
export function quienDe(it) {
  const n = limpio(it?.nombrePers), num = limpio(it?.numero);
  if (n || num) return [n, num ? `#${num}` : ''].filter(Boolean).join(' ');
  return limpio(it?.customerName) || limpio(it?.orderFolio) || 'Pedido';
}

/* Las piezas que siguen esperando, por prenda y talla. Las de pedidos que ya
   se recibieron (o que no traen estado, en hojas viejas: todas) se cuentan
   sólo si su pedido sigue con el proveedor. */
export function gruposDeRecepcion(items) {
  const grupos = new Map();
  for (const it of items || []) {
    if (it?.orderStatus && it.orderStatus !== 'in_production') continue;
    const prenda = (limpio(it.productName) || limpio(it.description) || 'Pieza').toUpperCase();
    const talla = limpio(it.talla) || 'Única';
    const k = `${prenda}\u0000${talla}`;
    if (!grupos.has(k)) grupos.set(k, { clave: k, prenda, talla, pedidas: 0, piezas: [] });
    const g = grupos.get(k);
    g.pedidas += piezasDe(it);
    g.piezas.push({ itemId: it.itemId, orderId: it.orderId, quien: quienDe(it), cantidad: piezasDe(it), faltaba: !!it.falto });
  }
  return [...grupos.values()].sort((a, b) => a.prenda.localeCompare(b.prenda, 'es') || a.talla.localeCompare(b.talla, 'es', { numeric: true }));
}

/* Con lo que se marcó como "no llegó": cuántas piezas llegaron y faltan, y
   cuántos pedidos quedan completos o esperando. */
export function cuentaRecepcion(grupos, faltan) {
  const f = faltan instanceof Set ? faltan : new Set(faltan || []);
  let llegaron = 0, faltanPiezas = 0;
  const pedidos = new Map();
  for (const g of grupos || []) for (const p of g.piezas) {
    if (f.has(p.itemId)) { faltanPiezas += p.cantidad; pedidos.set(p.orderId, false); }
    else { llegaron += p.cantidad; if (!pedidos.has(p.orderId)) pedidos.set(p.orderId, true); }
  }
  const completos = [...pedidos.values()].filter(Boolean).length;
  return { llegaron, faltan: faltanPiezas, completos, esperan: pedidos.size - completos };
}

/* El renglón de una prenda y talla: "3 de 3" o "2 de 3 · falta 1". */
export function estadoDeGrupo(g, faltan) {
  const f = faltan instanceof Set ? faltan : new Set(faltan || []);
  const falta = g.piezas.filter(p => f.has(p.itemId)).reduce((s, p) => s + p.cantidad, 0);
  return { llegaron: g.pedidas - falta, falta, completo: falta === 0 };
}

/* ---------- La hoja ---------- */
let capa = null;
export function abreRecepcion({ rpc, organizationId, batchId, folio = '', proveedor = '', incompleto = false }) {
  return new Promise(async fin => {
    capa?.remove();
    capa = document.createElement('div');
    capa.className = 't-pdf-capa rec-capa'; capa.setAttribute('role', 'dialog'); capa.setAttribute('aria-modal', 'true'); capa.setAttribute('aria-label', 'Recibir el corte');
    capa.innerHTML = '<div class="t-pdf-hoja rec-hoja"><p class="rec-cargando">Leyendo lo que se pidió…</p></div>';
    document.body.appendChild(capa);
    const hoja = capa.querySelector('.rec-hoja');
    let grupos = [], faltan = new Set(), estado = 'contando', resultado = null, error = '';
    const cierra = r => { capa?.remove(); capa = null; document.removeEventListener('keydown', tecla); fin(r || null); };
    const tecla = e => { if (e.key === 'Escape' && estado !== 'guardando') cierra(resultado); };
    document.addEventListener('keydown', tecla);

    const pinta = () => {
      const c = cuentaRecepcion(grupos, faltan);
      if (estado === 'listo') {
        const r = resultado;
        hoja.innerHTML = `<div class="envio-listo"><div class="envio-palomita"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></div>
          <h2>${r.completo ? '¡Corte completo!' : 'Recibido por partes'}</h2>
          <p>${r.listos ? `<b>${r.listos} ${r.listos === 1 ? 'pedido pasa' : 'pedidos pasan'}</b> a «Para entregar».` : 'Ningún pedido quedó completo todavía.'}${r.esperan ? `<br><b>${r.esperan}</b> ${r.esperan === 1 ? 'espera' : 'esperan'} lo que faltó: siguen en «Recibir».` : ''}</p></div>
          ${r.listos ? '<button type="button" class="pres-primary envio-btn" data-rec="avisar">Avisar a las familias</button>' : ''}
          <button type="button" class="envio-link" data-rec="cerrar">Listo</button>`;
        return;
      }
      if (!grupos.length) {
        hoja.innerHTML = `<small class="t-pdf-kicker">LLEGÓ EL CORTE</small><h2>No hay piezas por recibir</h2><p>${esc(error || 'Todos los pedidos de este corte ya se recibieron.')}</p><button type="button" class="t-pdf-btn liga" data-rec="cerrar">Cerrar</button>`;
        return;
      }
      const filas = grupos.map(g => {
        const e = estadoDeGrupo(g, faltan);
        return `<section class="rec-grupo${e.completo ? '' : ' falta'}"><header><span><b>${esc(g.prenda)}</b><i>${esc(g.talla)}</i></span>
          <em>${e.completo ? `${g.pedidas} de ${g.pedidas} · completo` : `${e.llegaron} de ${g.pedidas} · falta ${e.falta}`}</em></header>
          <div class="rec-piezas">${g.piezas.map(p => `<button type="button" class="rec-pieza${faltan.has(p.itemId) ? ' no' : ''}" data-pieza="${esc(p.itemId)}" aria-pressed="${faltan.has(p.itemId)}" aria-label="${esc(p.quien)}: ${faltan.has(p.itemId) ? 'no llegó' : 'llegó'}">${faltan.has(p.itemId) ? 'No llegó · ' : ''}${esc(p.quien)}${p.cantidad > 1 ? ` ×${p.cantidad}` : ''}${p.faltaba && !faltan.has(p.itemId) ? ' <small>faltaba</small>' : ''}</button>`).join('')}</div></section>`;
      }).join('');
      const texto = !c.faltan ? `Todo llegó · ${c.completos} ${c.completos === 1 ? 'pedido' : 'pedidos'} a entregar` : `Recibir ${c.llegaron} · faltan ${c.faltan}`;
      hoja.innerHTML = `<button type="button" class="pres-close rec-x" data-rec="cerrar" aria-label="Cerrar">×</button>
        <small class="t-pdf-kicker">${incompleto ? 'LO QUE FALTABA' : 'LLEGÓ EL CORTE'}</small>
        <h2>${incompleto ? '¿Ya llegó lo que faltaba?' : 'Revisa lo que llegó'}</h2>
        <p class="rec-sub">${esc([proveedor, folio ? `folio ${folio}` : ''].filter(Boolean).join(' · '))}</p>
        <div class="rec-barra" aria-hidden="true"><span style="width:${Math.round(c.llegaron / Math.max(1, c.llegaron + c.faltan) * 100)}%"></span></div>
        <p class="rec-ayuda">Cuenta talla por talla. <b>Toca una pieza si no llegó</b>; lo demás pasa a entregar.</p>
        ${filas}
        ${c.faltan ? `<p class="rec-nota">${c.completos ? `${c.completos} ${c.completos === 1 ? 'pedido completo pasa' : 'pedidos completos pasan'} a entregar. ` : ''}${c.esperan} ${c.esperan === 1 ? 'pedido espera' : 'pedidos esperan'} lo que falta, con el proveedor.</p>` : ''}
        ${error ? `<div class="pres-error" role="alert">${esc(error)}</div>` : ''}
        <button type="button" class="pres-primary envio-btn" data-rec="recibir"${estado === 'guardando' ? ' disabled' : ''}>${estado === 'guardando' ? 'Guardando…' : esc(texto)}</button>`;
    };

    capa.addEventListener('click', async e => {
      if (e.target === capa && estado !== 'guardando') return cierra(resultado);
      const p = e.target.closest('[data-pieza]');
      if (p && estado === 'contando') { const id = p.dataset.pieza; faltan.has(id) ? faltan.delete(id) : faltan.add(id); pinta(); return; }
      const a = e.target.closest('[data-rec]')?.dataset.rec; if (!a) return;
      if (a === 'cerrar') { if (estado !== 'guardando') cierra(resultado); return; }
      if (a === 'avisar') return cierra({ ...resultado, avisar: true });
      if (a === 'recibir' && estado === 'contando') {
        estado = 'guardando'; error = ''; pinta();
        try {
          resultado = await rpc('v2_receive_production_batch_parts', { organization_id: organizationId, batch_id: batchId, missing_item_ids: [...faltan] }) || { listos: 0, esperan: 0, completo: true };
          estado = 'listo';
        } catch (err) { estado = 'contando'; error = err.message || String(err); }
        pinta();
      }
    });

    try { const sheet = await rpc('v2_production_batch_sheet', { organization_id: organizationId, batch_id: batchId }); grupos = gruposDeRecepcion(sheet?.items || []); }
    catch (err) { error = err.message || 'No se pudo leer el corte.'; }
    pinta();
  });
}
