/* La bandeja del panel (h217, 31/12/2026). Presidencia: "que se inscribieran
   y que pagaran y ya nomás yo me metiera y dijera, mira, una solicitud, sí,
   aceptar".

   · Pagos por confirmar: el club ya pagó (o va a pagar) su plan. Ver
     comprobante, Confirmar (se prende el plan solo) o Rechazar con motivo.
   · Clubes nuevos: los que se registraron solos en los últimos 30 días, con
     su WhatsApp para saludarlos.
   Todo lo decide el servidor (v2_platform_inbox, v2_platform_decide_plan_request). */

import { getRawSignedPhotoUrl } from '/v2/photo-cache.js';

const pesos = n => new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 }).format(Number(n || 0));
const hace = v => {
  const m = Math.floor((Date.now() - new Date(v).getTime()) / 60000);
  if (m < 60) return m <= 1 ? 'hace un momento' : `hace ${m} min`;
  const h = Math.floor(m / 60); if (h < 24) return `hace ${h} h`;
  const d = Math.floor(h / 24); return d === 1 ? 'ayer' : `hace ${d} días`;
};
const wa = (tel, texto) => `https://wa.me/52${String(tel || '').replace(/\D/g, '').slice(-10)}?text=${encodeURIComponent(texto)}`;

export function htmlBandeja(b, esc) {
  const pagos = b?.payments || [], nuevos = b?.newClubs || [];
  if (!pagos.length && !nuevos.length) return '';
  const tarjetaPago = p => `<article class="bj-tarjeta" data-tono="${p.status === 'paid' ? 'pagado' : 'espera'}">
      <div class="bj-cab"><span class="bj-chip">${p.status === 'paid' ? 'Dice que ya pagó' : 'Esperando su pago'}</span><small>${esc(hace(p.paidAt || p.createdAt))}</small></div>
      <b class="bj-club">${esc(p.club)}</b>
      <p class="bj-linea">${esc(p.currentPlan || '')} → <strong>${esc(p.planName || p.planCode)}</strong>${p.extras?.length ? ` + ${p.extras.length} extra${p.extras.length > 1 ? 's' : ''}` : ''}${p.extraBranches ? ` + ${p.extraBranches} sede${p.extraBranches > 1 ? 's' : ''}` : ''}</p>
      <p class="bj-monto">${pesos(p.totalMxn)}<small>/mes</small> · <span>${esc(p.reference)}</span></p>
      ${p.paymentNote ? `<p class="bj-nota">“${esc(p.paymentNote)}”</p>` : ''}
      <div class="bj-acciones">
        ${p.proofPath ? `<button type="button" class="bj-sec" data-bj-comprobante="${esc(p.proofPath)}">Ver comprobante</button>` : ''}
        ${p.whatsapp ? `<a class="bj-sec" target="_blank" rel="noopener" href="${esc(wa(p.whatsapp, `Hola, soy de Mi Club FC. Vi tu solicitud del plan ${p.planName} (${p.reference}).`))}">WhatsApp</a>` : ''}
        <button type="button" class="bj-no" data-bj-rechazar="${esc(p.id)}" data-club="${esc(p.club)}">Rechazar</button>
        <button type="button" class="bj-si" data-bj-confirmar="${esc(p.id)}" data-club="${esc(p.club)}" data-plan="${esc(p.planName || p.planCode)}" data-total="${esc(p.totalMxn)}">Confirmar pago</button>
      </div></article>`;
  const tarjetaNuevo = c => `<article class="bj-tarjeta bj-nuevo">
      <div class="bj-cab"><span class="bj-chip bj-chip-nuevo">Club nuevo</span><small>${esc(hace(c.createdAt))}</small></div>
      <b class="bj-club">${esc(c.name)}</b>
      <p class="bj-linea">${esc([c.city, c.plan, `${c.players || 0} jugadores`].filter(Boolean).join(' · '))}</p>
      <p class="bj-linea">${esc([c.ownerName, c.ownerEmail].filter(Boolean).join(' · '))}</p>
      <div class="bj-acciones">
        <a class="bj-sec" target="_blank" rel="noopener" href="https://miclubfc.mx/${esc(c.slug)}">miclubfc.mx/${esc(c.slug)}</a>
        ${c.whatsapp ? `<a class="bj-si" target="_blank" rel="noopener" href="${esc(wa(c.whatsapp, `¡Hola${c.ownerName ? ` ${String(c.ownerName).split(' ')[0]}` : ''}! Soy de Mi Club FC. Vi que creaste ${c.name}. ¿Te ayudo a cargar a tus jugadores?`))}">Saludar por WhatsApp</a>` : ''}
      </div></article>`;
  return `<div class="pf-bloque-cab"><h2 id="pfBandejaTitulo">Bandeja</h2><span class="bj-cuenta">${pagos.filter(p => p.status === 'paid').length ? `${pagos.filter(p => p.status === 'paid').length} por confirmar` : ''}</span></div>`
    + (pagos.length ? `<h3 class="bj-h3">Pagos de planes</h3><div class="bj-lista">${pagos.map(tarjetaPago).join('')}</div>` : '')
    + (nuevos.length ? `<h3 class="bj-h3">Clubes nuevos · últimos 30 días</h3><div class="bj-lista">${nuevos.map(tarjetaNuevo).join('')}</div>` : '');
}

export async function montaBandeja({ rpc, supabase, esc, aviso, alCambiar, caja = document.getElementById('pfBandeja') }) {
  if (!caja) return null;
  async function pinta() {
    let b = null;
    try { b = await rpc('v2_platform_inbox'); } catch { caja.classList.add('hidden'); return null; }
    const html = htmlBandeja(b, esc);
    caja.innerHTML = html; caja.classList.toggle('hidden', !html);
    return b;
  }
  caja.addEventListener('click', async e => {
    const t = e.target.closest('button'); if (!t) return;
    try {
      if (t.dataset.bjComprobante) {
        const url = await getRawSignedPhotoUrl(supabase, 'tanneros-private', t.dataset.bjComprobante).catch(() => null);
        if (!url) throw new Error('No se pudo abrir el comprobante');
        window.open(url, '_blank', 'noopener'); return;
      }
      if (t.dataset.bjConfirmar) {
        if (!window.confirm(`¿Confirmas el pago de ${t.dataset.club}? Se prende su plan ${t.dataset.plan} (${pesos(t.dataset.total)}/mes).`)) return;
        t.disabled = true;
        await rpc('v2_platform_decide_plan_request', { request_id: t.dataset.bjConfirmar, approve: true, note: null });
        aviso?.(`Listo: ${t.dataset.club} ya tiene su plan ${t.dataset.plan}.`, 'success');
        await pinta(); await alCambiar?.(); return;
      }
      if (t.dataset.bjRechazar) {
        const motivo = window.prompt(`¿Por qué no se confirma el pago de ${t.dataset.club}? (lo verá el club)`, 'No encontramos tu pago');
        if (motivo === null) return;
        t.disabled = true;
        await rpc('v2_platform_decide_plan_request', { request_id: t.dataset.bjRechazar, approve: false, note: motivo });
        aviso?.(`Avisamos a ${t.dataset.club} que su pago no se confirmó.`, 'success');
        await pinta(); return;
      }
    } catch (err) { t.disabled = false; aviso?.(err?.message || 'No se pudo completar.', 'error'); }
  });
  return pinta();
}
