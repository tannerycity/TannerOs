/* Precio de un club desde el panel (31/12/2026, h215).
   Presidencia: "tiene este club más la sucursal y eso tiene un costo de
   tanto. Y le ponemos así como descuento... el motivo, pues es de que fue el
   fundador... pero eso a la interna".
   Desglose: plan + sedes extra + extras = precio de lista; menos el
   descuento (con su motivo, que sólo ves tú) = lo que paga. Lo que se ve aquí
   es lo que el cobro del día 1 emite: lo calcula el servidor. */
import { rpc } from '/v2/shell.js';
import { SEDE_EXTRA } from '/v2/precios-mcfc.js';

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pesos = n => new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 }).format(Number(n || 0));
const ERRORES = { 'Not authorized': 'Tu cuenta no puede cambiar precios.' };

export function htmlDesglose(p) {
  if (!p) return '<p class="pm-resumen">Sin plan.</p>';
  const filas = [[`Plan ${p.planName || ''}`, p.planMxn]];
  if (Number(p.extraPlayers) > 0) filas.push([`${p.extraPlayers} jugadores de más`, p.extraPlayersMxn]);
  if (Number(p.extraBranches) > 0) filas.push([`${p.extraBranches === 1 ? '1 sede extra' : `${p.extraBranches} sedes extra`}`, p.branchesMxn]);
  for (const m of p.modules || []) filas.push([m.name, m.priceMxn]);
  return `<dl class="pp-desglose">
    ${filas.map(([t, v]) => `<div><dt>${esc(t)}</dt><dd>${pesos(v)}</dd></div>`).join('')}
    <div class="pp-lista"><dt>Precio de lista</dt><dd>${pesos(p.listMxn)}</dd></div>
    ${Number(p.discountMxn) > 0 ? `<div class="pp-desc"><dt>Descuento${p.reason ? ` · <em>${esc(p.reason)}</em>` : ''}</dt><dd>−${pesos(p.discountMxn)}</dd></div>` : ''}
    <div class="pp-total"><dt>Paga al mes</dt><dd>${pesos(p.totalMxn)}</dd></div>
  </dl>`;
}

export async function abrePrecio({ id, nombre, precio, clubes = [] }) {
  document.getElementById('ppFondo')?.remove();
  const fondo = document.createElement('div');
  fondo.id = 'ppFondo'; fondo.className = 'pi-fondo';
  let p = precio;
  const otros = clubes.filter(c => c.id !== id && !c.demo);
  fondo.innerHTML = `<section class="pi" role="dialog" aria-modal="true" aria-labelledby="ppTitulo">
    <header class="pi-cab"><div><p class="pf-eyebrow">Precio</p><h2 id="ppTitulo">${esc(nombre)}</h2></div>
      <button type="button" class="az-cerrar" data-pp="cerrar" aria-label="Cerrar">&times;</button></header>
    <div class="pi-cuerpo">
      <div id="ppDesglose"></div>
      <form id="ppForm" class="pp-form">
        <label>Sedes extra <small>${pesos(SEDE_EXTRA)} cada una</small><input id="ppSedes" type="number" min="0" max="50" inputmode="numeric"></label>
        <label>Descuento al mes <small>En pesos</small><span class="az-pesos">$<input id="ppDescuento" type="number" min="0" step="1" inputmode="numeric" placeholder="0"></span></label>
        <label class="pp-ancho">Motivo <small>Sólo lo ves tú</small><input id="ppMotivo" maxlength="120" placeholder="Fundador: de los primeros clubes"></label>
        <label class="pp-ancho">Se cobra junto con <small>Para una sucursal que paga su club principal</small>
          <select id="ppCobraCon"><option value="">Se cobra sola</option>${otros.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}</select></label>
        <p class="pp-ayuda" id="ppAyuda"></p>
        <button type="submit" class="pf-cta pp-ancho">Guardar precio</button>
      </form>
    </div>
    <p id="ppMsg" class="inline-message hidden" role="alert" style="margin:0 20px 16px"></p>
  </section>`;
  document.body.appendChild(fondo);
  const $ = s => fondo.querySelector(s);
  const msg = (t, tipo = 'error') => { const e = $('#ppMsg'); e.textContent = t; e.dataset.type = tipo; e.classList.toggle('hidden', !t); };
  const llena = () => {
    $('#ppDesglose').innerHTML = htmlDesglose(p);
    $('#ppSedes').value = p?.extraBranches || 0;
    $('#ppDescuento').value = Number(p?.discountMxn) > 0 ? p.discountMxn : '';
    $('#ppMotivo').value = p?.reason || '';
    $('#ppCobraCon').value = p?.billedWith || '';
    ayuda();
  };
  // Para llegar a un precio redondo: escribe lo que quieres que pague.
  const ayuda = () => {
    const lista = Number(p?.listMxn || 0) - Number(p?.branchesMxn || 0) + Number($('#ppSedes').value || 0) * SEDE_EXTRA;
    const queda = Math.max(0, lista - Number($('#ppDescuento').value || 0));
    $('#ppAyuda').textContent = `Con esto paga ${pesos(queda)} al mes (lista ${pesos(lista)}).`;
  };
  fondo.addEventListener('input', e => { if (e.target.matches('#ppSedes,#ppDescuento')) ayuda(); });
  fondo.addEventListener('click', e => { if (e.target === fondo || e.target.closest('[data-pp="cerrar"]')) fondo.remove(); });
  $('#ppForm').addEventListener('submit', async e => {
    e.preventDefault(); msg('');
    const b = $('#ppForm button[type=submit]'); b.disabled = true;
    try {
      p = await rpc('v2_platform_set_club_deal', { organization_id: id, extra_branches: Number($('#ppSedes').value || 0),
        discount_mxn: Number($('#ppDescuento').value || 0), reason: $('#ppMotivo').value.trim() || null, billed_with: $('#ppCobraCon').value || null });
      llena(); msg(`Listo: ${nombre} paga ${pesos(p?.totalMxn)} al mes.`, 'success');
      fondo.dispatchEvent(new CustomEvent('precio-guardado', { bubbles: true, detail: { id, precio: p } }));
    } catch (err) { msg(ERRORES[err?.message] || err?.message || 'No se pudo guardar.'); }
    b.disabled = false;
  });
  llena();
  return fondo;
}
