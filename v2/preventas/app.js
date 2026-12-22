/* PREVENTAS (22/12/2026, h151).
 * Presidencia: "un botón para decir: todos tienen que hacer la preventa, que
 * les salga en su portal de familias, ellos digan 'yo quiero' y desde ahí lo
 * paguen". Y después: "la inscripción, un torneo o arbitrajes por adelantado".
 *
 * Una pantalla, tres momentos:
 *   1. Lanzar: producto del Catálogo o cobro (con precio anticipado), fechas,
 *      mínimo y a qué categorías les sale. A la derecha, cómo la ve la familia.
 *   2. En curso: el marcador (piezas o Tanners, cobrado, lo que deja), por
 *      talla y por categoría, y quién no ha entrado.
 *   3. Cerrada: el pedido al proveedor por talla y lo que dejó.
 * El pago y el pedido NO viven aquí: un producto se pide en la tienda de
 * siempre y un cobro es un cargo normal de la cuenta. Por eso todo entra a
 * Dinero sin capturar nada. Reglas y números: /v2/preventa.js (probado). */
import { bootstrapProtectedShell, rpc, $ } from '/v2/shell.js';
import { TIPOS, COBROS, estado, cierraEn, precioPartes, ahorro, validaPreventa, payload, marcador, frase,
  porTalla, porCategoria, rezagadas, pesos, fechaCorta } from '/v2/preventa.js';

const boot = await bootstrapProtectedShell({ active: 'preventas', title: 'Preventas' });
if (!boot) throw new Error('No access');
const { ctx } = boot;
const org = ctx.organization_id;

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hoyLocal = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const masDias = (iso, n) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const ESTADO = { abierta: 'Abierta', por_abrir: 'Por abrir', cerrada: 'Cerrada' };

const st = { datos: null, abierta: null, talla: null, form: null, guardando: false };

async function carga() {
  try {
    st.datos = await rpc('v2_presales', { organization_id: org });
  } catch (e) {
    if (/not authorized/i.test(String(e?.message || ''))) {
      $('pvDenied').classList.remove('hidden');
      document.querySelectorAll('.pv-head,.pv-lista').forEach((el) => { el.hidden = true; });
      return;
    }
    muestraError('No se pudieron cargar las preventas. Revisa tu conexión y vuelve a intentar.');
    $('pvLista').innerHTML = '';
    return;
  }
  $('pvNueva').hidden = !(st.datos?.canProduct || st.datos?.canCharge);
  pintaLista();
  if (st.abierta) pintaDetalle(st.abierta);
}
function muestraError(t) { const el = $('pvError'); el.textContent = t || ''; el.hidden = !t; }
const lista = () => (Array.isArray(st.datos?.presales) ? st.datos.presales : []);

/* ---------- Lista ---------- */
function tarjeta(p, hoy) {
  const m = marcador(p), e = estado(p, hoy);
  const cosa = p.kind === 'charge' ? (m.unidades === 1 ? 'Tanner apuntado' : 'Tanners apuntados') : (m.unidades === 1 ? 'pieza apartada' : 'piezas apartadas');
  const barra = m.pctMeta != null ? m.pctMeta : m.pctTanners;
  const meta = m.minimo ? (m.llegoAlMinimo ? `Pasó el mínimo de ${m.minimo}` : `Faltan ${m.faltan} para ${m.minimo}`) : `${m.tanners} de ${m.elegibles} Tanners`;
  return `<button type="button" class="pv-card" data-id="${esc(p.id)}" data-estado="${e}">
    <span class="pv-card-top"><span class="pv-chip">${esc(TIPOS[p.kind])}</span><span class="pv-chip pv-chip-${e}">${esc(e === 'abierta' ? cierraEn(p, hoy) : ESTADO[e])}</span></span>
    <strong class="pv-card-t">${esc(p.title)}</strong>
    <span class="pv-card-num"><b>${m.unidades}</b> ${esc(cosa)}</span>
    <span class="pv-pista" aria-hidden="true"><i style="width:${barra}%"></i></span>
    <span class="pv-card-pie"><span>${esc(meta)}</span><span>${esc(pesos(m.cobrado))} cobrado</span></span>
  </button>`;
}
function pintaLista() {
  const hoy = hoyLocal(), l = lista();
  $('pvLista').setAttribute('aria-busy', 'false');
  if (!l.length) {
    $('pvLista').innerHTML = `<div class="pv-vacio"><b>Todavía no hay preventas.</b><span>Lanza una gorra, un uniforme, la inscripción o un torneo: a las familias les sale en su portal.</span></div>`;
    return;
  }
  const abiertas = l.filter((p) => estado(p, hoy) !== 'cerrada'), cerradas = l.filter((p) => estado(p, hoy) === 'cerrada');
  $('pvLista').innerHTML = (abiertas.length ? `<h2 class="pv-h2">En curso</h2><div class="pv-grid">${abiertas.map((p) => tarjeta(p, hoy)).join('')}</div>` : '')
    + (cerradas.length ? `<h2 class="pv-h2">Cerradas</h2><div class="pv-grid">${cerradas.map((p) => tarjeta(p, hoy)).join('')}</div>` : '');
}
$('pvLista').addEventListener('click', (e) => {
  const b = e.target.closest('.pv-card'); if (!b) return;
  st.abierta = b.dataset.id; st.talla = null; pintaDetalle(st.abierta);
});

/* ---------- Detalle ---------- */
function puedeEditar(p) { return p.kind === 'product' ? !!st.datos?.canProduct : !!st.datos?.canCharge; }
function pintaDetalle(id) {
  const p = lista().find((x) => x.id === id);
  if (!p) { cierraDetalle(); return; }
  const hoy = hoyLocal(), m = marcador(p), e = estado(p, hoy), prod = p.kind === 'product';
  const tallas = prod ? porTalla(p.stats?.bySize) : [];
  const cats = porCategoria(p.stats || {});
  const tarde = rezagadas(p.stats || {});
  const kpis = prod
    ? [['Cobrado', pesos(m.cobrado), `${m.pagadas} de ${m.unidades} piezas pagadas`], ['Por cobrar', pesos(m.porCobrar), 'Apartado y sin pagar'],
       ['Deja al club', pesos(m.deja), `Costo ${pesos(m.costo)}`], ['Tanners', `${m.tanners} de ${m.elegibles}`, `${m.pctTanners}% ya entró`]]
    : [['Cobrado', pesos(m.cobrado), `${m.pagadas} de ${m.unidades} ya pagaron`], ['Por cobrar', pesos(m.porCobrar), 'Apuntados sin pagar'],
       ['Precio hoy', esc(precioPartes(p, hoy).grande) || '—', precioPartes(p, hoy).nota || (p.chargeType === 'registration' ? 'Entra como Inscripción' : 'Entra como Otros cargos')], ['Tanners', `${m.tanners} de ${m.elegibles}`, `${m.pctTanners}% ya se apuntó`]];
  const cosa = prod ? 'piezas apartadas' : 'Tanners apuntados';
  const tSel = tallas.find((t) => t.talla === st.talla);
  const det = $('pvDetalle');
  det.hidden = false; $('pvLista').hidden = true; $('pvNueva').hidden = true;
  det.innerHTML = `<button type="button" class="pv-volver" id="pvVolver">‹ Preventas</button>
  <section class="pv-marcador">
    <div class="pv-m-izq">
      <p class="pv-eyebrow pv-oro">${esc(TIPOS[p.kind])} · ${esc(e === 'abierta' ? cierraEn(p, hoy) : ESTADO[e])}</p>
      <h1>${esc(p.title)}</h1>
      <p class="pv-m-num"><b>${m.unidades}</b> <span>${cosa}</span></p>
      ${m.minimo ? `<div class="pv-pista pv-pista-g" role="img" aria-label="${m.unidades} de ${m.minimo} del mínimo"><i style="width:${m.pctMeta}%"></i></div>
      <p class="pv-m-meta">${m.llegoAlMinimo ? `Ya pasó el mínimo de ${m.minimo} para pedir al proveedor.` : `Mínimo para pedir al proveedor: ${m.minimo}. <b>Faltan ${m.faltan}.</b>`}</p>` : ''}
      <p class="pv-m-frase">${esc(frase(p, hoy))}</p>
    </div>
    <div class="pv-kpis">${kpis.map(([k, v, s]) => `<div class="pv-kpi"><span>${esc(k)}</span><b>${v}</b><small>${esc(s)}</small></div>`).join('')}</div>
  </section>
  <div class="pv-dos">
    ${prod ? `<section class="pv-panel"><header><h2>Por talla</h2><span>Toca una talla</span></header>
      ${tallas.length ? `<div class="pv-tallas">${tallas.map((t) => `<button type="button" class="pv-talla" data-talla="${esc(t.talla)}" aria-pressed="${t.talla === st.talla}"><b>${t.n}</b><span class="pv-col" style="height:${Math.max(6, t.pct)}%"></span><small>${esc(t.talla)}</small></button>`).join('')}</div>
      <p class="pv-nota">${tSel ? `${tSel.n} de talla ${esc(tSel.talla)}: el ${tSel.deTotal}% de lo apartado.` : `${m.unidades} piezas${m.conNombre ? `, ${m.conNombre} con nombre` : ''}.`}</p>`
      : '<p class="pv-nota">Todavía nadie la aparta.</p>'}</section>` : ''}
    <section class="pv-panel"><header><h2>Por categoría</h2><span>${prod ? 'Tanners que ya pidieron' : 'Tanners apuntados'}</span></header>
      ${cats.length ? cats.map((c) => `<div class="pv-cat"><span>${esc(c.cat)}</span><span class="pv-pista"><i style="width:${c.pct}%"></i></span><small>${c.n} de ${c.de}</small></div>`).join('') : '<p class="pv-nota">Sin categorías activas.</p>'}
      ${e === 'abierta' && m.sinDecidir > 0 ? `<p class="pv-aviso-suave">${m.sinDecidir} Tanner${m.sinDecidir === 1 ? '' : 's'} todavía no ${prod ? 'piden' : 'se apuntan'}.${tarde.length ? ` Las que menos han entrado: ${esc(tarde.map((c) => c.cat).join(' y '))}.` : ''} Mándales un aviso desde Mensajes.</p>` : ''}
    </section>
  </div>
  ${e === 'cerrada' && prod ? `<section class="pv-panel pv-cierre"><header><h2>Pedido al proveedor</h2><span>Sale sólo de lo apartado</span></header>
    <div class="pv-piezas">${tallas.map((t) => `<div><b>${t.n}</b><span>${esc(t.talla)}</span></div>`).join('')}<div class="pv-total"><b>${m.unidades}</b><span>Total</span></div></div>
    <p class="pv-nota">${m.conNombre ? `${m.conNombre} llevan nombre. ` : ''}Los pedidos ya están en Tienda: de ahí salen a Envíos y cada familia ve «Mi pedido».</p>
    <a class="pv-btn" href="/pedidos/">Ver los pedidos en Tienda</a></section>` : ''}
  ${puedeEditar(p) ? `<nav class="pv-acciones" aria-label="Acciones">
    <button type="button" class="pv-btn" id="pvEditar">Editar</button>
    ${e !== 'cerrada' ? `<button type="button" class="pv-btn" id="pvExtender">Extender 1 semana</button>
    <button type="button" class="pv-btn pv-btn-azul" id="pvCerrar">Cerrar preventa</button>` : ''}
  </nav>` : ''}`;
  $('pvVolver').onclick = cierraDetalle;
  det.querySelectorAll('[data-talla]').forEach((b) => b.addEventListener('click', () => { st.talla = st.talla === b.dataset.talla ? null : b.dataset.talla; pintaDetalle(id); }));
  $('pvEditar')?.addEventListener('click', () => abreForm(p));
  $('pvExtender')?.addEventListener('click', () => extiende(p));
  $('pvCerrar')?.addEventListener('click', () => cierra(p));
}
function cierraDetalle() {
  st.abierta = null; $('pvDetalle').hidden = true; $('pvDetalle').innerHTML = '';
  $('pvLista').hidden = false; $('pvNueva').hidden = !(st.datos?.canProduct || st.datos?.canCharge);
}
async function extiende(p) {
  const f = formDe(p); f.closesOn = masDias(p.closesOn < hoyLocal() ? hoyLocal() : p.closesOn, 7);
  await guarda(p.id, f, `Se extendió al ${fechaCorta(f.closesOn)}.`);
}
async function cierra(p) {
  const ok = await window.tosConfirm({ title: 'Cerrar la preventa', message: `«${p.title}» deja de salir en el portal de las familias. Lo apartado y lo cobrado se queda igual.`, confirmText: 'Cerrar' });
  if (!ok) return;
  try { await rpc('v2_close_presale', { organization_id: org, presale_id: p.id }); muestraError(''); await carga(); }
  catch (e) { muestraError(e?.message || 'No se pudo cerrar.'); }
}

/* ---------- Lanzar / editar ---------- */
function formDe(p) {
  return { id: p?.id || null, kind: p?.kind || (st.datos?.canProduct ? 'product' : 'charge'), title: p?.title || '', description: p?.description || '',
    productId: p?.productId || '', chargeType: p?.chargeType || 'registration', amount: p?.amount ?? '', earlyAmount: p?.earlyAmount ?? '',
    earlyUntil: p?.earlyUntil || '', opensOn: p?.opensOn || hoyLocal(), closesOn: p?.closesOn || masDias(hoyLocal(), 14),
    deliveryOn: p?.deliveryOn || '', minUnits: p?.minUnits ?? '', categories: Array.isArray(p?.categories) ? [...p.categories] : [], errores: [] };
}
function abreForm(p) { st.form = formDe(p); pintaForm(); const h = $('pvHoja'); if (!h.open) h.showModal(); }
function vistaFamilia(f, hoy) {
  const prod = (st.datos?.products || []).find((x) => x.id === f.productId);
  const partes = f.kind === 'product' ? { grande: prod ? pesos(prod.price) : '$—', nota: '' }
    : precioPartes({ kind: 'charge', amount: Number(f.amount) || 0, earlyAmount: Number(f.earlyAmount) || null, earlyUntil: f.earlyUntil }, hoy);
  const precio = Number(f.amount) > 0 || f.kind === 'product' ? partes.grande : '$—';
  const dias = f.closesOn ? cierraEn({ closesOn: f.closesOn }, hoy) : '';
  return `<div class="pv-vista"><span class="pv-vista-sello">Preventa${dias ? ` · ${esc(dias)}` : ''}</span>
    <strong>${esc(f.title || (prod?.name) || 'Nombre de la preventa')}</strong>
    <p>${esc(f.description || (f.kind === 'product' ? 'Se hace sólo lo que se aparte.' : 'Apúntate y págalo desde tu cuenta.'))}</p>
    <div class="pv-vista-pie"><b>${esc(precio)}</b><span>${f.kind === 'product' ? 'La quiero' : 'Me apunto'}</span></div>
    ${partes.nota && Number(f.amount) > 0 ? `<p>${esc(partes.nota)}</p>` : ''}</div>`;
}
function pintaForm() {
  const f = st.form, hoy = hoyLocal(), d = st.datos || {}, editando = !!f.id;
  const tipos = [['product', 'Producto', 'Gorra, parches, uniforme', d.canProduct], ['charge', 'Cobro', 'Inscripción, torneo, arbitrajes', d.canCharge]];
  const prods = d.products || [], cats = d.categories || [];
  $('pvForm').innerHTML = `<header class="pv-form-head"><h2 id="pvHojaT">${editando ? 'Editar preventa' : 'Lanzar preventa'}</h2><button type="button" class="pv-x" data-cerrar aria-label="Cerrar">×</button></header>
  <div class="pv-form-cols"><div class="pv-form-campos">
    ${editando ? '' : `<fieldset class="pv-tipos"><legend>¿Qué vas a prevender?</legend>${tipos.map(([k, t, s, ok]) => `<button type="button" class="pv-tipo" data-kind="${k}" aria-pressed="${f.kind === k}" ${ok ? '' : 'disabled'}><b>${t}</b><small>${ok ? s : 'Sin permiso'}</small></button>`).join('')}</fieldset>`}
    ${f.kind === 'product'
      ? `<label>Producto del Catálogo<select name="productId"><option value="">Elige un producto…</option>${prods.map((x) => `<option value="${esc(x.id)}" ${x.id === f.productId ? 'selected' : ''}>${esc(x.name)} · ${esc(pesos(x.price))}</option>`).join('')}</select></label>
         ${prods.length ? '' : '<p class="pv-nota">No hay productos activos. Agrégalo primero en Catálogo.</p>'}
         <p class="pv-nota">Las tallas, el nombre y el precio salen del Catálogo; la familia lo pide en la tienda.</p>`
      : `<label>Tipo de cobro<select name="chargeType">${Object.entries(COBROS).map(([k, t]) => `<option value="${k}" ${k === f.chargeType ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>
         <div class="pv-fila"><label>Precio<input name="amount" type="number" inputmode="decimal" min="0.01" max="100000" step="0.01" value="${esc(f.amount)}" placeholder="1800"></label>
         <label>Precio anticipado <small>(opcional)</small><input name="earlyAmount" type="number" inputmode="decimal" min="0.01" step="0.01" value="${esc(f.earlyAmount)}" placeholder="1500"></label>
         <label>Vale hasta<input name="earlyUntil" type="date" value="${esc(f.earlyUntil)}"></label></div>
         <p class="pv-nota pv-ok" id="pvAhorro" hidden></p>`}
    <label>Nombre que ven las familias<input name="title" maxlength="80" value="${esc(f.title)}" placeholder="${f.kind === 'product' ? 'Gorra Tanner 2027' : 'Inscripción 2027'}"></label>
    <label>Descripción <small>(opcional)</small><textarea name="description" maxlength="400" rows="2" placeholder="Qué incluye, para qué es">${esc(f.description)}</textarea></label>
    <div class="pv-fila"><label>Abre<input name="opensOn" type="date" value="${esc(f.opensOn)}"></label>
      <label>Cierra<input name="closesOn" type="date" value="${esc(f.closesOn)}"></label>
      ${f.kind === 'product' ? `<label>Entrega aprox.<input name="deliveryOn" type="date" value="${esc(f.deliveryOn)}"></label>` : ''}</div>
    ${f.kind === 'product' ? `<label>Mínimo de piezas para pedir al proveedor <small>(opcional)</small><input name="minUnits" type="number" min="1" max="10000" step="1" value="${esc(f.minUnits)}" placeholder="50"></label>` : ''}
    <fieldset class="pv-cats"><legend>¿A quién le sale? <small>${f.categories.length ? '' : '· a todas las categorías'}</small></legend>
      ${cats.map((c) => `<button type="button" class="pv-catb" data-cat="${esc(c)}" aria-pressed="${f.categories.includes(c)}">${esc(c)}</button>`).join('')}</fieldset>
    <ul class="pv-errores" id="pvErrores" role="alert" hidden></ul>
  </div>
  <aside class="pv-form-vista"><p class="pv-eyebrow">Así la ven las familias</p><div id="pvVista"></div>
    <p class="pv-nota">Sale arriba de su Inicio mientras esté abierta. Nadie paga si no toca el botón.</p></aside></div>
  <footer class="pv-form-pie"><button type="button" class="pv-btn" data-cerrar>Cancelar</button>
    <button type="submit" class="pv-btn pv-btn-oro" id="pvGuardar">${editando ? 'Guardar cambios' : 'Lanzar preventa'}</button></footer>`;
  pintaVivo();
}
/* Lo que cambia mientras se escribe: la vista de la familia, el ahorro, los
   errores y el botón. Sin volver a dibujar los campos (se perdería lo que
   se está escribiendo). */
function pintaVivo() {
  const f = st.form, hoy = hoyLocal();
  const v = $('pvVista'); if (v) v.innerHTML = vistaFamilia(f, hoy);
  const a = $('pvAhorro');
  if (a) {
    const n = ahorro({ kind: 'charge', amount: Number(f.amount) || 0, earlyAmount: Number(f.earlyAmount) || null, earlyUntil: f.earlyUntil }, hoy);
    a.hidden = !(n > 0); a.textContent = n > 0 ? `Quien se apunte hoy se ahorra ${pesos(n)}.` : '';
  }
  const e = $('pvErrores');
  if (e) { e.hidden = !f.errores.length; e.innerHTML = f.errores.map((x) => `<li>${esc(x)}</li>`).join(''); }
  const g = $('pvGuardar');
  if (g) { g.disabled = st.guardando; g.textContent = st.guardando ? 'Guardando…' : f.id ? 'Guardar cambios' : 'Lanzar preventa'; }
}
function leeForm() {
  const el = $('pvForm').elements, f = st.form;
  for (const k of ['title', 'description', 'productId', 'chargeType', 'amount', 'earlyAmount', 'earlyUntil', 'opensOn', 'closesOn', 'deliveryOn', 'minUnits']) {
    if (el[k]) f[k] = el[k].value;
  }
}
$('pvForm').addEventListener('click', (e) => {
  if (e.target.closest('[data-cerrar]')) { $('pvHoja').close(); return; }
  const t = e.target.closest('[data-kind]');
  if (t && !t.disabled) { leeForm(); st.form.kind = t.dataset.kind; st.form.errores = []; pintaForm(); return; }
  const c = e.target.closest('[data-cat]');
  if (c) { leeForm(); const cs = new Set(st.form.categories); cs.has(c.dataset.cat) ? cs.delete(c.dataset.cat) : cs.add(c.dataset.cat); st.form.categories = [...cs]; pintaForm(); }
});
const alCambiar = (e) => {
  leeForm();
  st.form.errores = [];  // un error viejo no se queda cuando ya se corrigió
  if (e.type === 'change' && e.target.name === 'productId' && !st.form.title) {
    const prod = (st.datos?.products || []).find((x) => x.id === st.form.productId);
    if (prod) { st.form.title = prod.name; const t = $('pvForm').elements.title; if (t) t.value = prod.name; }
  }
  pintaVivo();
};
$('pvForm').addEventListener('input', alCambiar);
$('pvForm').addEventListener('change', alCambiar);
$('pvForm').addEventListener('submit', async (e) => {
  e.preventDefault(); if (st.guardando) return;
  leeForm();
  const id = st.form.id;
  await guarda(id, st.form, id ? 'Se guardaron los cambios.' : 'Preventa lanzada: ya les sale a las familias.');
});
async function guarda(id, f, aviso) {
  const hoy = hoyLocal();
  const v = validaPreventa({ ...f, opensOn: f.opensOn || hoy }, id ? (f.closesOn < hoy ? f.closesOn : hoy) : hoy);
  if (!v.ok) {
    if ($('pvHoja').open) { st.form.errores = v.errores; pintaVivo(); } else muestraError(v.errores.join(' '));
    return;
  }
  st.guardando = true; if ($('pvHoja').open) pintaVivo();
  try {
    const r = await rpc('v2_upsert_presale', { organization_id: org, presale_id: id, data: payload(f) });
    if ($('pvHoja').open) $('pvHoja').close();
    muestraError('');
    if (r?.id) st.abierta = r.id;
    await carga();
    window.tosAlert({ title: 'Listo', message: aviso });
  } catch (e) {
    const t = e?.message || 'No se pudo guardar.';
    if ($('pvHoja').open) { st.form.errores = [t]; } else muestraError(t);
  } finally { st.guardando = false; if ($('pvHoja').open) pintaVivo(); }
}
$('pvNueva').addEventListener('click', () => abreForm(null));

await carga();
