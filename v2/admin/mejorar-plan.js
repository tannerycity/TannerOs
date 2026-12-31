/* Mejorar plan (31/12/2026). Presidencia: "ok, sí, no, pues ya quiero pagar
   el plan... que pagaran y ya nomás yo me metiera y dijera, mira, una
   solicitud, sí, aceptar".

   El club arma su plan, sus extras y sus sedes y ve el total fijo. Recibe una
   referencia única y a dónde pagar, toca "Ya pagué" (con foto del comprobante
   si quiere) y queda "en revisión". Mi Club FC lo confirma desde su panel y
   el plan se prende solo. El precio lo vuelve a calcular el servidor
   (v2_request_plan_change, h217): esto sólo lo enseña. */

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pesos = n => new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 }).format(Number(n || 0));
const WA = '524772464659';
const CLIP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11.5 12.3 19.2a5 5 0 0 1-7.1-7.1l8-8a3.3 3.3 0 0 1 4.7 4.7l-8 8a1.7 1.7 0 0 1-2.4-2.4l7.3-7.3"/></svg>';
const RELOJ = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>';
const grupos4 = v => String(v || '').replace(/(\d{4})(?=\d)/g, '$1 ');

// Lo mismo que cobra el servidor: plan + extras que el plan no trae + sedes.
export function cotiza(op, planCode, extras = [], sedes = 0) {
  const plan = (op?.plans || []).find(p => p.code === planCode);
  if (!plan || plan.cotizar || plan.priceMxn == null) return null;
  const trae = new Set(plan.modules || []);
  const elegidos = (op.extras || []).filter(e => extras.includes(e.code) && !trae.has(e.code));
  const extrasMxn = elegidos.reduce((s, e) => s + Number(e.priceMxn || 0), 0);
  const sedesMxn = Math.max(0, Math.min(50, Number(sedes) || 0)) * Number(op.sedeMxn || 0);
  return { plan, elegidos, extrasMxn, sedesMxn, total: Number(plan.priceMxn) + extrasMxn + sedesMxn };
}

// Qué plan sugerir: el primero de paga donde caben sus jugadores.
export function planSugerido(op) {
  const activos = Number(op?.activePlayers || 0), actual = op?.current?.planCode;
  const venta = (op?.plans || []).filter(p => !p.cotizar && Number(p.priceMxn) > 0);
  return (venta.find(p => p.code !== actual && (p.maxPlayers == null || p.maxPlayers >= activos)) || venta[0] || {}).code || null;
}

export function textoDePago(payTo, referencia) {
  const f = [];
  if (payTo?.clabe) f.push({ t: 'Transferencia', v: grupos4(payTo.clabe), s: [payTo.bank, payTo.holder && `a nombre de ${payTo.holder}`].filter(Boolean).join(' · ') });
  if (payTo?.cashCode) f.push({ t: 'En OXXO, 7-Eleven y otras tiendas', v: grupos4(payTo.cashCode), s: 'Sin tarjeta, con este número' });
  if (payTo?.payUrl) f.push({ t: 'En línea', v: payTo.payUrl, s: 'Con tarjeta', liga: payTo.payUrl });
  return { formas: f, concepto: referencia ? `Pon en el concepto: ${referencia}` : '' };
}

export function instalaMejorarPlan({ supabase, ctx, boton, abrir = false }) {
  const org = ctx.organization_id;
  let op = null, sel = { plan: null, extras: [], sedes: 0 }, enviando = false;
  const dlg = document.createElement('dialog');
  dlg.className = 'mp-hoja'; dlg.setAttribute('aria-labelledby', 'mpTitulo');
  document.body.appendChild(dlg);
  const llama = async (n, p) => { const { data, error } = await supabase.rpc(n, p); if (error) throw error; return data; };

  async function carga() {
    dlg.innerHTML = '<div class="mp-cargando">Cargando planes…</div>';
    try { op = await llama('v2_my_plan_options', { organization_id: org }); }
    catch (e) { dlg.innerHTML = `<div class="mp-cargando">${esc(e.message || 'No se pudieron cargar los planes')}<button type="button" class="mp-cerrar" data-cerrar>Cerrar</button></div>`; return; }
    if (!sel.plan) sel.plan = planSugerido(op);
    pinta();
  }

  function cab(titulo, sub) {
    return `<header class="mp-cab"><button type="button" class="mp-x" data-cerrar aria-label="Cerrar">×</button>
      <p class="mp-eyebrow">TU PLAN · ${esc(op?.current?.planName || '')}</p><h2 id="mpTitulo">${titulo}</h2>${sub ? `<p class="mp-sub">${sub}</p>` : ''}</header>`;
  }

  function pinta() {
    const r = op?.request;
    if (r?.status === 'paid') return pintaRevision(r);
    if (r?.status === 'pending') return pintaPago(r);
    pintaElegir(r?.status === 'rejected' ? r : null);
  }

  function pintaElegir(rechazada) {
    const c = cotiza(op, sel.plan, sel.extras, sel.sedes);
    const trae = new Set(c?.plan?.modules || []);
    const planes = (op.plans || []).filter(p => Number(p.priceMxn) > 0 || p.cotizar).map(p => {
      const actual = p.code === op.current?.planCode;
      if (p.cotizar) return `<a class="mp-plan mp-plan-cotizar" href="https://wa.me/${WA}?text=${encodeURIComponent(`Hola, quiero cotizar el plan ${p.name} de Mi Club FC para ${ctx.organization_name || 'mi club'}`)}" target="_blank" rel="noopener">
        <b>${esc(p.name)}</b><span>Más de ${esc(op.plans.filter(x => x.maxPlayers).slice(-1)[0]?.maxPlayers || 250)} jugadores</span><strong>Cotízalo</strong></a>`;
      return `<button type="button" class="mp-plan" data-plan="${esc(p.code)}" aria-pressed="${p.code === sel.plan}"${actual ? ' disabled' : ''}>
        <b>${esc(p.name)}</b><span>${p.maxPlayers ? `Hasta ${p.maxPlayers} jugadores` : 'Sin límite'}</span><strong>${actual ? 'Tu plan' : `${pesos(p.priceMxn)}<small>/mes</small>`}</strong></button>`;
    }).join('');
    const extras = (op.extras || []).filter(e => !trae.has(e.code)).map(e =>
      `<label class="mp-extra"><input type="checkbox" data-extra="${esc(e.code)}"${sel.extras.includes(e.code) ? ' checked' : ''}><span>${esc(e.name)}</span><b>+${pesos(e.priceMxn)}</b></label>`).join('');
    dlg.innerHTML = cab('Mejora tu plan.', `Tienes ${op.activePlayers} jugadores. Precios fijos, sin contrato.`)
      + (rechazada ? `<p class="mp-aviso">Tu pago anterior no se pudo confirmar${rechazada.decisionNote ? `: ${esc(rechazada.decisionNote)}` : ''}. Arma tu plan otra vez o escríbenos.</p>` : '')
      + `<div class="mp-cuerpo"><h3>1. Elige tu plan</h3><div class="mp-planes">${planes}</div>`
      + (extras ? `<h3>2. Agrega lo que quieras</h3><div class="mp-extras">${extras}</div>` : '')
      + `<h3>${extras ? '3' : '2'}. ¿Tienes otra sede?</h3><div class="mp-sedes"><button type="button" data-sede="-1" aria-label="Una sede menos">−</button><span><b>${sel.sedes}</b> sede${sel.sedes === 1 ? '' : 's'} extra · ${pesos(op.sedeMxn)} c/u</span><button type="button" data-sede="1" aria-label="Una sede más">+</button></div></div>`
      + `<footer class="mp-pie"><div><small>Total al mes</small><strong>${c ? pesos(c.total) : '—'}</strong></div>
        <button type="button" class="mp-boton" data-pedir${c ? '' : ' disabled'}>Quiero este plan</button></footer><p class="mp-error" role="alert"></p>`;
  }

  function pintaPago(r) {
    const { formas, concepto } = textoDePago(op.payTo, r.reference);
    const nombre = esc(r.planName || r.planCode);
    dlg.innerHTML = cab(`Paga ${pesos(r.totalMxn)} y listo.`, `Plan ${nombre}${r.extras?.length ? ` + ${r.extras.length} extra${r.extras.length > 1 ? 's' : ''}` : ''}${r.extraBranches ? ` + ${r.extraBranches} sede${r.extraBranches > 1 ? 's' : ''}` : ''} · al mes`)
      + `<div class="mp-cuerpo"><div class="mp-ref"><small>Tu referencia</small><b>${esc(r.reference)}</b><button type="button" class="mp-copiar" data-copiar="${esc(r.reference)}">Copiar</button></div>`
      + (formas.length ? formas.map(f => `<div class="mp-forma"><small>${esc(f.t)}</small>${f.liga ? `<a href="${esc(f.liga)}" target="_blank" rel="noopener">${esc(f.v)}</a>` : `<b>${esc(f.v)}</b>`}${f.s ? `<span>${esc(f.s)}</span>` : ''}${f.liga ? '' : `<button type="button" class="mp-copiar" data-copiar="${esc(String(f.v).replace(/\s/g, ''))}">Copiar</button>`}</div>`).join('')
        : `<p class="mp-aviso">Escríbenos y te mandamos a dónde pagar.</p>`)
      + `<p class="mp-nota">${esc(concepto)}</p>
        <label class="mp-foto"><input type="file" accept="image/jpeg,image/png,application/pdf" data-foto>${CLIP}<span data-foto-texto>Sube la foto de tu comprobante (opcional)</span></label></div>`
      + `<footer class="mp-pie mp-pie-col"><button type="button" class="mp-boton" data-pague>Ya pagué</button>
        <a class="mp-liga" href="https://wa.me/${WA}?text=${encodeURIComponent(`Hola, ya quiero mi plan ${r.planName} de Mi Club FC. Referencia ${r.reference}`)}" target="_blank" rel="noopener">¿Dudas? Escríbenos por WhatsApp</a>
        <button type="button" class="mp-liga" data-cambiar>Cambiar mi plan</button></footer><p class="mp-error" role="alert"></p>`;
  }

  function pintaRevision(r) {
    dlg.innerHTML = cab('Tu pago está en revisión.', `Plan ${esc(r.planName || r.planCode)} · ${pesos(r.totalMxn)}/mes · ${esc(r.reference)}`)
      + `<div class="mp-cuerpo mp-revision"><div class="mp-reloj">${RELOJ}</div><p>En cuanto lo confirmemos se prende tu plan solo. Normalmente es el mismo día.</p></div>`
      + `<footer class="mp-pie mp-pie-col"><a class="mp-boton" href="https://wa.me/${WA}?text=${encodeURIComponent(`Hola, ya pagué mi plan de Mi Club FC. Referencia ${r.reference}`)}" target="_blank" rel="noopener">Avisar por WhatsApp</a>
        <button type="button" class="mp-liga" data-cerrar>Listo</button></footer>`;
  }

  async function accion(fn) {
    if (enviando) return; enviando = true;
    const err = dlg.querySelector('.mp-error'); if (err) err.textContent = '';
    try { await fn(); } catch (e) { const x = dlg.querySelector('.mp-error'); if (x) x.textContent = e?.message || 'Algo salió mal. Intenta otra vez.'; }
    finally { enviando = false; }
  }

  dlg.addEventListener('click', e => {
    const t = e.target.closest('button,[data-cerrar]'); if (!t) { if (e.target === dlg) dlg.close(); return; }
    if (t.dataset.cerrar !== undefined) { dlg.close(); return; }
    if (t.dataset.plan) { sel.plan = t.dataset.plan; const trae = new Set((op.plans.find(p => p.code === sel.plan) || {}).modules || []); sel.extras = sel.extras.filter(x => !trae.has(x)); pinta(); return; }
    if (t.dataset.sede) { sel.sedes = Math.max(0, Math.min(50, sel.sedes + Number(t.dataset.sede))); pinta(); return; }
    if (t.dataset.copiar) { navigator.clipboard?.writeText(t.dataset.copiar).then(() => { t.textContent = 'Copiado'; }, () => {}); return; }
    if (t.dataset.pedir !== undefined) return accion(async () => {
      op.request = await llama('v2_request_plan_change', { organization_id: org, plan_code: sel.plan, extras: sel.extras, extra_branches: sel.sedes }); pinta();
    });
    if (t.dataset.cambiar !== undefined) return accion(async () => {
      await llama('v2_cancel_plan_request', { organization_id: org, request_id: op.request.id }); op.request = null; pinta();
    });
    if (t.dataset.pague !== undefined) return accion(async () => {
      const archivo = dlg.querySelector('[data-foto]')?.files?.[0];
      let ruta = null;
      if (archivo) {
        if (archivo.size > 10 * 1024 * 1024) throw new Error('La foto pesa más de 10 MB. Manda una captura de pantalla.');
        const ext = ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'application/pdf': 'pdf' })[archivo.type];
        if (!ext) throw new Error('Sube una foto (JPG, PNG) o un PDF.');
        ruta = `organizations/${org}/admin/comprobantes-plan/${op.request.reference}-${Date.now()}.${ext}`;
        const { error } = await supabase.storage.from('tanneros-private').upload(ruta, archivo, { contentType: archivo.type, upsert: false });
        if (error) throw new Error('No se pudo subir la foto. Intenta otra vez o toca «Ya pagué» sin foto.');
      }
      op.request = await llama('v2_mark_plan_request_paid', { organization_id: org, request_id: op.request.id, proof_path: ruta, note: null }); pinta();
    });
  });
  dlg.addEventListener('change', e => {
    if (e.target.dataset.extra) { const c = e.target.dataset.extra; sel.extras = e.target.checked ? [...new Set([...sel.extras, c])] : sel.extras.filter(x => x !== c); pinta(); }
    if (e.target.dataset.foto !== undefined) { const f = e.target.files?.[0]; const s = dlg.querySelector('[data-foto-texto]'); if (s) s.textContent = f ? `✓ ${f.name}` : 'Sube la foto de tu comprobante (opcional)'; }
  });

  const abre = () => { if (!dlg.open) dlg.showModal(); carga(); };
  boton?.addEventListener('click', abre);
  if (abrir) abre();
  return { abre, dialogo: dlg };
}
