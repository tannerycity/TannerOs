/* CONTABILIDAD (31/12/2026), estilo app.
 * Presidencia: "parece un pinche sistema... imagínate que la ve cualquier
 * persona... los contadores luego no saben de programas... todo sencillo,
 * Apple, nada de ajustar, nada de sincronizar... un botón, un pago, una card,
 * y ya... quieres ver lo de este mes, paro".
 *
 * De arriba hacia abajo:
 *   1. El mes (‹ ›): cuánto gastamos y en qué. Tocas un rubro y la lista se
 *      queda con ese rubro.
 *   2. Registrar un gasto: un solo botón, lleva a Taquilla › Pagar (un solo
 *      lugar para pagar).
 *   3. Lo que espera una decisión, en tarjetas (o "Todo en orden").
 *   4. Los gastos del mes en tarjetas. Tocas una: su hoja con Corregir y
 *      Cancelar este gasto. El historial nunca se borra.
 *   5. Perdonar o descontar (Presidencia) y Patrocinios: hojas paso a paso.
 * Los números salen de vista.js (probado en node). Mismas RPCs de siempre. */
import { bootstrapProtectedShell, moduleAccess, rpc, $ } from '/v2/shell.js';
import { pegaSelector } from '/v2/beneficiarios.js';
import { RUBROS_EGRESO, ICONOS_RUBRO, OTROS } from '/v2/rubros.js';
import * as V from '/v2/contabilidad/vista.js';

const boot = await bootstrapProtectedShell({ active: 'contabilidad', title: 'Contabilidad' });
if (!boot) throw new Error('No access');
const { ctx, navigation } = boot;
const org = ctx.organization_id;
const esPresidencia = Boolean(ctx.is_owner) || ctx.role === 'Presidencia';
const puedeEscribir = moduleAccess(navigation, 'contabilidad', true);

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const dinero = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 2 });
const pesos = (n) => dinero.format(Number(n || 0)).replace(/\.00$/, '');
const hoy = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const idem = (p) => `${p}:${org}:${globalThis.crypto?.randomUUID?.() || `${Date.now()}:${Math.random()}`}`;
const svg = (trazo) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${trazo || ICONOS_RUBRO[OTROS]}</svg>`;
const FRASES = {
  'Not authorized': 'Tu cuenta no puede hacer esto.',
  'Expense amount must be greater than zero': 'El monto debe ser mayor a cero.',
  'Expense concept required': 'Escribe qué se pagó.',
  'Void reason required': 'Escribe por qué se cancela.',
  'Only Presidencia can authorize debt adjustments': 'Sólo Presidencia puede perdonar o descontar una deuda.',
  'Accounting permission required': 'Se necesita permiso de Contabilidad.',
  'Adjustment exceeds outstanding balance': 'Es más de lo que debe.',
  'Authorized amount now exceeds outstanding balance': 'Ya debe menos que eso. Revisa el monto.',
};
const amable = (e) => { const t = String(e?.message || e || 'Error'); return FRASES[t] || 'No se pudo. Intenta de nuevo.'; };

if (!moduleAccess(navigation, 'contabilidad')) {
  document.querySelectorAll('#ctPage > section:not(#ctDenied), #ctRegistrar').forEach((el) => { el.hidden = true; });
  $('ctDenied').hidden = false;
  throw new Error('Sin acceso a Contabilidad');
}
$('ctDescuentos').hidden = !esPresidencia;

let mes = hoy().slice(0, 7), gastos = [], rubroVer = null, todos = false;
let jugadores = [], cargos = [], ajustes = [], creditos = [];

/* ── La hoja (abajo, como en el iPhone) ─────────────────────────────────── */
const hoja = $('ctHoja'), cuerpo = $('ctHojaCuerpo');
function abreHoja(html, alMontar) {
  cuerpo.innerHTML = `<button type="button" class="dn-hoja-cerrar" aria-label="Cerrar">×</button>${html}`;
  cuerpo.querySelector('.dn-hoja-cerrar').addEventListener('click', cierraHoja);
  alMontar?.(cuerpo);
  if (!hoja.open) { if (typeof hoja.showModal === 'function') hoja.showModal(); else hoja.setAttribute('open', ''); }
  cuerpo.scrollTop = 0;
}
function cierraHoja() { if (typeof hoja.close === 'function') hoja.close(); else hoja.removeAttribute('open'); }
hoja.addEventListener('click', (e) => { if (e.target === hoja) cierraHoja(); });
const pasos = (i, n) => `<p class="ct-pasos" aria-label="Paso ${i} de ${n}">${Array.from({ length: n }, (_, k) => `<i data-hecho="${k < i}"></i>`).join('')}<span>Paso ${i} de ${n}</span></p>`;
const atras = '<button type="button" class="ct-atras" data-atras>‹ Atrás</button>';
const avisa = (box, t, tipo = 'error') => { const p = box.querySelector('[data-aviso]'); if (!p) return; p.textContent = t; p.dataset.tipo = tipo; p.hidden = !t; };
// Al tocar o escribir otra cosa, el aviso rojo se va.
cuerpo.addEventListener('input', () => { const p = cuerpo.querySelector('[data-aviso]'); if (p && p.dataset.tipo !== 'ok') p.hidden = true; });
cuerpo.addEventListener('click', (e) => { if (e.target.closest('.ct-opciones [data-v], .ct-gran')) { const p = cuerpo.querySelector('[data-aviso]'); if (p && p.dataset.tipo !== 'ok') p.hidden = true; } });

/* ── 1. El mes ──────────────────────────────────────────────────────────── */
async function cargaMes() {
  $('ctMesT').textContent = V.etiquetaMes(mes);
  $('ctMesDespues').disabled = mes >= hoy().slice(0, 7);
  $('ctTotal').textContent = '…';
  try { gastos = (await rpc('v2_expenses', { organization_id: org, period: `${mes}-01` })) || []; }
  catch { gastos = []; $('ctTotalF').textContent = 'No se pudo leer el mes. Jala hacia abajo para intentar de nuevo.'; }
  pintaMes();
}
function pintaMes() {
  const r = V.resumenGastos(gastos);
  $('ctTotal').textContent = pesos(r.total);
  $('ctTotalF').textContent = r.cuantos ? `en ${r.cuantos} ${r.cuantos === 1 ? 'pago' : 'pagos'}${r.cancelados ? ` · ${r.cancelados} ${r.cancelados === 1 ? 'cancelado' : 'cancelados'}` : ''}` : 'Sin gastos este mes';
  if (rubroVer && !r.rubros.some((x) => x.rubro === rubroVer)) rubroVer = null;
  $('ctBarra').innerHTML = r.rubros.map((x, i) => `<i style="flex:${x.total};--c:var(--ct-c${Math.min(i, 4)})"></i>`).join('');
  $('ctBarra').hidden = !r.rubros.length;
  $('ctRubros').innerHTML = r.rubros.map((x, i) => `<button type="button" class="ct-rubro" data-rubro="${esc(x.rubro)}" aria-pressed="${rubroVer === x.rubro}" style="--c:var(--ct-c${Math.min(i, 4)})">
    <span class="ct-rubro-ico">${svg(ICONOS_RUBRO[x.rubro])}</span><b>${esc(x.rubro)}</b><strong>${esc(pesos(x.total))}</strong><small>${x.pct}%</small></button>`).join('');
  $('ctRubros').querySelectorAll('[data-rubro]').forEach((b) => b.addEventListener('click', () => {
    rubroVer = rubroVer === b.dataset.rubro ? null : b.dataset.rubro; todos = false; pintaMes();
    $('ctListaT').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }));
  pintaLista();
}
$('ctMesAntes').addEventListener('click', () => { mes = V.moverMes(mes, -1); rubroVer = null; todos = false; cargaMes(); });
$('ctMesDespues').addEventListener('click', () => { if (mes < hoy().slice(0, 7)) { mes = V.moverMes(mes, 1); rubroVer = null; todos = false; cargaMes(); } });

/* ── 4. Los gastos en tarjetas ──────────────────────────────────────────── */
const CORTA = 10;
function pintaLista() {
  const lista = V.listaGastos(gastos, rubroVer);
  $('ctListaT').textContent = rubroVer ? `${rubroVer} en ${V.nombreMes(mes)}` : `Gastos de ${V.nombreMes(mes)}`;
  const q = $('ctQuitaFiltro'); q.hidden = !rubroVer; q.textContent = 'Ver todos';
  if (!lista.length) { $('ctLista').innerHTML = '<p class="ct-vacio">No hubo gastos en este mes.</p>'; return; }
  const ver = todos ? lista : lista.slice(0, CORTA);
  $('ctLista').innerHTML = ver.map((x, i) => {
    const r = V.rubroDe(x.category), cancelado = x.status === 'void';
    return `<button type="button" class="ct-gasto" data-i="${i}" data-cancelado="${cancelado}" style="--i:${Math.min(i, 12)}">
      <span class="ct-gasto-ico">${svg(ICONOS_RUBRO[r])}</span>
      <span class="ct-gasto-txt"><b>${esc(x.concept || x.category || 'Gasto')}</b><small>${esc([x.supplier_name, V.fechaCorta(x.expense_date), x.method].filter(Boolean).join(' · '))}</small></span>
      <strong>${cancelado ? '<em>Cancelado</em>' : ''}${esc(pesos(x.amount))}</strong></button>`;
  }).join('') + (lista.length > ver.length ? `<button type="button" class="dn-vertodos" data-vertodos>Ver los ${lista.length}</button>` : '');
  $('ctLista').querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => abreGasto(ver[Number(b.dataset.i)])));
  $('ctLista').querySelector('[data-vertodos]')?.addEventListener('click', () => { todos = true; pintaLista(); });
}
$('ctQuitaFiltro').addEventListener('click', () => { rubroVer = null; todos = false; pintaMes(); });

function abreGasto(x) {
  const cancelado = x.status === 'void';
  const fila = (t, v) => (v ? `<li><span>${t}</span><b>${esc(v)}</b></li>` : '');
  abreHoja(`<p class="dn-hoja-etapa">${esc(V.rubroDe(x.category) === OTROS ? (x.category || OTROS) : x.category)}</p>
    <h2 id="ctHojaT">${esc(x.concept || 'Gasto')}</h2>
    <div class="dn-hoja-debe"><strong>${esc(pesos(x.amount))}</strong></div>
    ${cancelado ? `<p class="dn-hoja-aviso">Cancelado${x.void_reason ? `: ${esc(x.void_reason)}` : ''}. Se queda en el historial.</p>` : ''}
    <ul class="dn-hoja-lineas">${fila('A quién', x.supplier_name || 'Sin anotar')}${fila('Cuándo', V.fechaCorta(x.expense_date))}${fila('Cómo se pagó', x.method)}${fila('Folio', x.reference)}</ul>
    <div class="dn-hoja-acciones">
      ${!cancelado && esPresidencia ? '<button type="button" class="dn-btn dn-btn-oro" data-corregir>Corregir</button>' : ''}
      ${!cancelado && puedeEscribir ? '<button type="button" class="dn-btn ct-btn-rojo" data-cancelar>Cancelar este gasto</button>' : ''}
    </div>`, (c) => {
    c.querySelector('[data-corregir]')?.addEventListener('click', () => corrigeGasto(x));
    c.querySelector('[data-cancelar]')?.addEventListener('click', () => cancelaGasto(x));
  });
}
async function cancelaGasto(x) {
  cierraHoja();
  const motivo = await window.tosPrompt({ kicker: 'CONTABILIDAD', title: '¿Por qué se cancela?', message: `${x.concept || 'Este gasto'} de ${pesos(x.amount)} se queda en el historial, marcado como cancelado.`, required: true, requiredText: 'Escribe por qué.', maxlength: 200, confirmText: 'Cancelar el gasto', danger: true });
  if (motivo === null) return;
  try { await rpc('v2_void_expense', { organization_id: org, expense_id: x.id, reason: motivo }); await cargaMes(); }
  catch (e) { await window.tosAlert({ kicker: 'CONTABILIDAD', title: 'No se pudo cancelar', message: amable(e) }); }
}
function corrigeGasto(x) {
  const rubros = RUBROS_EGRESO.includes(x.category) || !x.category ? RUBROS_EGRESO : [...RUBROS_EGRESO, x.category];
  const metodos = ['Efectivo', 'Transferencia', 'Tarjeta'];
  const id = x.id;
  abreHoja(`<p class="dn-hoja-etapa">Corregir</p><h2 id="ctHojaT">${esc(x.concept || 'Gasto')}</h2>
    <form class="ct-form" id="ctCorrige" novalidate>
      <label class="ct-campo"><span>¿Cuánto fue?</span><input id="eeAmount-${esc(id)}" inputmode="decimal" value="${esc(Number(x.amount || 0))}" autocomplete="off"></label>
      <label class="ct-campo"><span>¿Qué se pagó?</span><input id="eeConcept-${esc(id)}" value="${esc(x.concept || '')}" maxlength="200"></label>
      <label class="ct-campo"><span>¿A quién?</span><input id="eeWho-${esc(id)}" value="${esc(x.supplier_name || '')}" autocomplete="off"></label>
      <fieldset class="ct-campo"><legend>¿En qué?</legend><div class="ct-opciones" data-grupo="rubro">${rubros.map((r) => `<button type="button" data-v="${esc(r)}" aria-pressed="${r === x.category}">${esc(r)}</button>`).join('')}</div></fieldset>
      <fieldset class="ct-campo"><legend>¿Cómo se pagó?</legend><div class="ct-opciones ct-opciones-3" data-grupo="metodo">${metodos.map((m) => `<button type="button" data-v="${m}" aria-pressed="${m === x.method}">${m}</button>`).join('')}</div></fieldset>
      <label class="ct-campo"><span>¿Cuándo?</span><input id="eeDate-${esc(id)}" type="date" value="${esc(x.expense_date || hoy())}" max="${hoy()}"></label>
      <label class="ct-campo"><span>Folio <small>(si hay)</small></span><input id="eeReference-${esc(id)}" value="${esc(x.reference || '')}" maxlength="160"></label>
      <p class="ct-aviso" data-aviso role="alert" hidden></p>
      <button type="submit" class="dn-btn dn-btn-oro ct-grande">Guardar cambios</button>
    </form>`, (c) => {
    pegaSelector(document.getElementById(`eeWho-${id}`), { rpc, org, puedeAgregar: puedeEscribir });
    c.querySelectorAll('.ct-opciones').forEach((g) => g.addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (!b) return; g.querySelectorAll('[data-v]').forEach((o) => o.setAttribute('aria-pressed', String(o === b))); }));
    c.querySelector('#ctCorrige').addEventListener('submit', async (e) => {
      e.preventDefault();
      const monto = V.leeMonto(document.getElementById(`eeAmount-${id}`).value);
      const concepto = document.getElementById(`eeConcept-${id}`).value.trim();
      if (!monto) return avisa(c, 'Escribe cuánto fue, mayor a cero.');
      if (!concepto) return avisa(c, 'Escribe qué se pagó.');
      const elegido = (g) => c.querySelector(`[data-grupo="${g}"] [aria-pressed="true"]`)?.dataset.v;
      const btn = e.target.querySelector('[type="submit"]'); btn.disabled = true; btn.textContent = 'Guardando…';
      try {
        await rpc('v2_update_expense', { organization_id: org, expense_id: id, amount: monto, method: elegido('metodo') || x.method || 'Efectivo', category: elegido('rubro') || x.category || OTROS, concept: concepto, supplier_name: document.getElementById(`eeWho-${id}`).value.trim() || null, expense_date: document.getElementById(`eeDate-${id}`).value || null, reference: document.getElementById(`eeReference-${id}`).value.trim() || null });
        cierraHoja(); await cargaMes();
      } catch (err) { avisa(c, amable(err)); btn.disabled = false; btn.textContent = 'Guardar cambios'; }
    });
  });
}

/* ── 3. Lo que espera una decisión ──────────────────────────────────────── */
async function cargaPendientes() {
  const [c, a, r] = await Promise.all([
    rpc('v2_unresolved_credit', { organization_id: org }).catch(() => []),
    rpc('v2_adjustment_authorizations', { organization_id: org, status_filter: null }).catch(() => []),
    esPresidencia ? rpc('v2_open_receivables', { organization_id: org }).catch(() => []) : Promise.resolve([]),
  ]);
  creditos = Array.isArray(c) ? c : []; ajustes = Array.isArray(a) ? a : []; cargos = Array.isArray(r) ? r : [];
  pintaPendientes();
}
function pintaPendientes() {
  const p = V.pendientes(creditos, ajustes);
  const tarjetas = [];
  if (p.pagos) tarjetas.push(`<button type="button" class="ct-pend-card" data-tono="aviso" data-abre="pagos"><strong>${esc(pesos(p.montoPagos))}</strong><b>${p.pagos === 1 ? 'Un pago' : `${p.pagos} pagos`} sin acomodar</b><small>Entró y no pagó ninguna deuda</small><i class="ct-chev" aria-hidden="true">›</i></button>`);
  if (p.descuentos) tarjetas.push(`<button type="button" class="ct-pend-card" data-tono="aviso" data-abre="descuentos"><strong>${esc(pesos(p.montoDescuentos))}</strong><b>${p.descuentos === 1 ? 'Un descuento espera' : `${p.descuentos} descuentos esperan`}</b><small>Presidencia ya dijo que sí</small><i class="ct-chev" aria-hidden="true">›</i></button>`);
  $('ctPend').innerHTML = tarjetas.length ? tarjetas.join('') : '<div class="ct-pend-card" data-tono="ok"><span class="ct-palomita" aria-hidden="true"></span><b>Todo en orden</b><small>No hay pagos ni descuentos pendientes.</small></div>';
  $('ctPend').querySelector('[data-abre="pagos"]')?.addEventListener('click', abrePagos);
  $('ctPend').querySelector('[data-abre="descuentos"]')?.addEventListener('click', abreDescuentosPorAplicar);
}
const SIT = {
  sin_tanner: 'No se sabe de quién es este pago.',
  aplicable: 'Este Tanner debe: su propio dinero puede pagar su deuda.',
  tanner_de_baja: 'Ya no está en el club: se le devuelve o se da por cerrado.',
  a_favor: 'Está al corriente. Se usa en su próximo cobro.',
};
function abrePagos() {
  const lista = creditos.filter((x) => Number(x.held_credit) > 0);
  abreHoja(`<p class="dn-hoja-etapa">Sin acomodar</p><h2 id="ctHojaT">Pagos sin acomodar</h2>
    <p class="dn-hoja-frase">Es dinero de familias que entró pero no pagó ninguna deuda.</p>
    <div class="ct-tarjetas">${lista.map((x, i) => `<article class="ct-mini" data-i="${i}"><strong>${esc(pesos(x.held_credit))}</strong><b>${esc(x.player_name || 'Sin Tanner')}</b><small>${esc(SIT[x.situation] || SIT.a_favor)}</small>
      ${x.situation === 'aplicable' && puedeEscribir ? '<button type="button" class="dn-btn dn-btn-oro" data-usar>Usarlo en lo que debe</button>' : ''}
      ${x.situation === 'sin_tanner' && esPresidencia ? '<button type="button" class="dn-btn" data-dueno>¿De quién es?</button>' : ''}</article>`).join('') || '<p class="ct-vacio">Nada por acomodar.</p>'}</div>
    <p class="ct-aviso" data-aviso role="status" hidden></p>`, (c) => {
    c.querySelectorAll('[data-usar]').forEach((b) => b.addEventListener('click', async () => {
      const x = lista[Number(b.closest('[data-i]').dataset.i)]; b.disabled = true; b.textContent = 'Un momento…';
      try { const n = await rpc('v2_apply_player_credit', { organization_id: org, player_id: x.player_id }); await cargaPendientes(); avisa(c, `Listo: ${pesos(n)} pagaron su deuda.`, 'ok'); b.closest('.ct-mini').remove(); }
      catch (e) { avisa(c, amable(e)); b.disabled = false; b.textContent = 'Usarlo en lo que debe'; }
    }));
    c.querySelectorAll('[data-dueno]').forEach((b) => b.addEventListener('click', () => eligeTanner({
      titulo: '¿De quién es este pago?', lista: jugadores.map((j) => ({ id: j.player_id, nombre: j.player_name })),
      alElegir: async (j) => {
        const x = lista[Number(b.closest('[data-i]').dataset.i)];
        try { const n = await rpc('v2_assign_payment_player', { organization_id: org, payment_id: x.payment_id, player_id: j.id }); await cargaPendientes(); cierraHoja(); await window.tosAlert({ kicker: 'LISTO', title: `Es de ${j.nombre}`, message: Number(n) > 0 ? `Se usaron ${pesos(n)} en lo que debía.` : 'No debía nada: se usa en su próximo cobro.' }); }
        catch (e) { await window.tosAlert({ kicker: 'CONTABILIDAD', title: 'No se pudo', message: amable(e) }); }
      },
    })));
  });
}
function abreDescuentosPorAplicar() {
  const lista = ajustes.filter((a) => a.status === 'approved');
  abreHoja(`<p class="dn-hoja-etapa">Por aplicar</p><h2 id="ctHojaT">Descuentos que esperan</h2>
    <p class="dn-hoja-frase">Presidencia ya los autorizó. El cobro original se queda en el historial.</p>
    <div class="ct-tarjetas">${lista.map((a, i) => `<article class="ct-mini" data-i="${i}"><strong>${esc(pesos(a.amount))}</strong><b>${esc(a.player_name || 'Sin Tanner')}</b><small>${esc(a.charge_concept || 'Cargo')} · ${esc(a.reason || '')}</small>
      <div class="ct-mini-btns">${puedeEscribir ? '<button type="button" class="dn-btn dn-btn-oro" data-aplica>Ya no se cobra</button>' : ''}${esPresidencia ? '<button type="button" class="dn-btn" data-revoca>Siempre sí se cobra</button>' : ''}</div></article>`).join('')}</div>
    <p class="ct-aviso" data-aviso role="status" hidden></p>`, (c) => {
    const de = (b) => lista[Number(b.closest('[data-i]').dataset.i)];
    c.querySelectorAll('[data-aplica]').forEach((b) => b.addEventListener('click', async () => {
      b.disabled = true;
      try { await rpc('v2_post_authorized_adjustment', { organization_id: org, authorization_id: de(b).id }); b.closest('.ct-mini').remove(); avisa(c, 'Listo: ya no se le cobra.', 'ok'); await cargaPendientes(); }
      catch (e) { avisa(c, amable(e)); b.disabled = false; }
    }));
    c.querySelectorAll('[data-revoca]').forEach((b) => b.addEventListener('click', async () => {
      const motivo = await window.tosPrompt({ kicker: 'CONTABILIDAD', title: '¿Por qué sí se cobra?', message: 'El descuento se cancela y la deuda sigue igual.', required: true, requiredText: 'Escribe por qué.', maxlength: 200, confirmText: 'Sí se cobra' });
      if (motivo === null) return;
      try { await rpc('v2_revoke_charge_adjustment_authorization', { organization_id: org, authorization_id: de(b).id, reason: motivo }); b.closest('.ct-mini').remove(); await cargaPendientes(); }
      catch (e) { avisa(c, amable(e)); }
    }));
  });
}

/* Elegir un Tanner: buscador + tarjetas (lo usan los pasos). */
function eligeTanner({ titulo, lista, alElegir, paso = '', sub = (x) => '', vacio = 'Nadie con ese nombre.' }) {
  abreHoja(`${paso}<h2 id="ctHojaT">${esc(titulo)}</h2>
    <label class="ct-busca"><span class="tos-icon tos-icon-search" aria-hidden="true"></span><input type="search" placeholder="Escribe su nombre" autocomplete="off" data-busca></label>
    <div class="ct-tarjetas" data-lista></div>`, (c) => {
    const pinta = () => {
      const hits = V.busca(lista, c.querySelector('[data-busca]').value).slice(0, 30);
      c.querySelector('[data-lista]').innerHTML = hits.map((x, i) => `<button type="button" class="ct-elige" data-i="${i}"><b>${esc(x.nombre)}</b>${sub(x) ? `<small>${esc(sub(x))}</small>` : ''}<span aria-hidden="true">›</span></button>`).join('') || `<p class="ct-vacio">${esc(vacio)}</p>`;
      c.querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => alElegir(hits[Number(b.dataset.i)])));
    };
    c.querySelector('[data-busca]').addEventListener('input', pinta); pinta();
  });
}

/* ── 5a. Perdonar o descontar (Presidencia), en 4 pasos ─────────────────── */
function abreDescontar(estado = {}) {
  const lista = V.deudores(cargos);
  if (!lista.length) { abreHoja('<h2 id="ctHojaT">Perdonar o descontar</h2><p class="ct-vacio">Nadie debe nada. Todo al corriente.</p>'); return; }
  eligeTanner({ paso: pasos(1, 4), titulo: '¿A quién?', lista, sub: (d) => `Debe ${pesos(d.total)}${d.baja ? ' · ya no viene' : ''}`, vacio: 'Nadie con ese nombre debe.',
    alElegir: (d) => descPaso2({ ...estado, d }) });
}
function descPaso2(s) {
  if (s.d.cargos.length === 1 && !s.volvio) return descPaso3({ ...s, cargo: s.d.cargos[0] });
  abreHoja(`${pasos(2, 4)}${atras}<h2 id="ctHojaT">¿Qué le perdonas a ${esc(s.d.nombre)}?</h2>
    <div class="ct-tarjetas">${s.d.cargos.map((c, i) => `<button type="button" class="ct-elige" data-i="${i}"><b>${esc(V.nombreCargo(c))}</b><small>Debe ${esc(pesos(c.balance_due))}</small><span aria-hidden="true">›</span></button>`).join('')}</div>`, (c) => {
    c.querySelector('[data-atras]').addEventListener('click', () => abreDescontar());
    c.querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => descPaso3({ ...s, cargo: s.d.cargos[Number(b.dataset.i)] })));
  });
}
function descPaso3(s) {
  const saldo = Number(s.cargo.balance_due);
  abreHoja(`${pasos(3, 4)}${atras}<h2 id="ctHojaT">¿Cuánto?</h2><p class="dn-hoja-frase">${esc(V.nombreCargo(s.cargo))} · debe ${esc(pesos(saldo))}</p>
    <div class="ct-grandes"><button type="button" class="ct-gran" data-todo><b>Todo</b><strong>${esc(pesos(saldo))}</strong><small>Ya no debe nada de esto</small></button>
    <button type="button" class="ct-gran" data-parte><b>Una parte</b><strong>$ …</strong><small>Tú dices cuánto</small></button></div>
    <form class="ct-form" data-forma hidden novalidate><label class="ct-campo"><span>¿Cuánto le descuentas?</span><input inputmode="decimal" data-monto placeholder="Máximo ${esc(pesos(saldo))}" autocomplete="off"></label>
    <p class="ct-aviso" data-aviso role="alert" hidden></p><button type="submit" class="dn-btn dn-btn-oro ct-grande">Siguiente</button></form>`, (c) => {
    c.querySelector('[data-atras]').addEventListener('click', () => descPaso2({ ...s, volvio: true }));
    c.querySelector('[data-todo]').addEventListener('click', () => descPaso4({ ...s, monto: saldo }));
    c.querySelector('[data-parte]').addEventListener('click', () => { c.querySelector('[data-forma]').hidden = false; c.querySelector('[data-monto]').focus(); });
    c.querySelector('[data-forma]').addEventListener('submit', (e) => {
      e.preventDefault();
      const m = V.leeMonto(c.querySelector('[data-monto]').value, saldo);
      if (!m) return avisa(c, `Escribe un monto entre $0.01 y ${pesos(saldo)}.`);
      descPaso4({ ...s, monto: m });
    });
  });
}
const MOTIVOS = ['Beca', 'Acuerdo con la familia', 'Error del sistema', 'Ya no viene'];
function descPaso4(s) {
  abreHoja(`${pasos(4, 4)}${atras}<h2 id="ctHojaT">¿Por qué?</h2>
    <div class="ct-opciones" data-grupo="motivo">${MOTIVOS.map((m) => `<button type="button" data-v="${esc(m)}" aria-pressed="false">${esc(m)}</button>`).join('')}</div>
    <form class="ct-form" novalidate><label class="ct-campo"><span>Cuéntalo en corto</span><input data-motivo maxlength="300" placeholder="Ej. le dimos media beca"></label>
    <div class="ct-resumen"><strong>${esc(pesos(s.monto))}</strong><span>se le ${s.monto >= Number(s.cargo.balance_due) ? 'perdonan' : 'descuentan'} a <b>${esc(s.d.nombre)}</b> de ${esc(V.nombreCargo(s.cargo))}.</span><small>El cobro original se queda en el historial.</small></div>
    <p class="ct-aviso" data-aviso role="alert" hidden></p>
    <button type="submit" class="dn-btn dn-btn-oro ct-grande">${s.monto >= Number(s.cargo.balance_due) ? 'Perdonar' : 'Descontar'} ${esc(pesos(s.monto))}</button></form>`, (c) => {
    c.querySelector('[data-atras]').addEventListener('click', () => descPaso3(s));
    const inp = c.querySelector('[data-motivo]');
    c.querySelector('[data-grupo="motivo"]').addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (!b) return; c.querySelectorAll('[data-grupo="motivo"] [data-v]').forEach((o) => o.setAttribute('aria-pressed', String(o === b))); if (!inp.value.trim() || MOTIVOS.includes(inp.value.trim())) inp.value = b.dataset.v; });
    c.querySelector('form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const motivo = inp.value.trim();
      if (!motivo) return avisa(c, 'Toca un motivo o escríbelo.');
      const tipo = V.tipoDescuento(s.cargo.balance_due, s.monto);
      if (!tipo) return avisa(c, 'Es más de lo que debe. Regresa y revisa el monto.');
      const btn = e.target.querySelector('[type="submit"]'); btn.disabled = true; btn.textContent = 'Un momento…';
      try {
        const id = await rpc('v2_authorize_charge_adjustment', { organization_id: org, charge_id: s.cargo.charge_id, adjustment_type: tipo, amount: s.monto, reason: motivo, idempotency_key: idem('adjustment-auth') });
        // Quien autoriza y también lleva Contabilidad lo deja listo de una vez.
        let aplicado = false;
        if (puedeEscribir && id) { try { await rpc('v2_post_authorized_adjustment', { organization_id: org, authorization_id: id }); aplicado = true; } catch { aplicado = false; } }
        await cargaPendientes();
        abreHoja(`<div class="ct-listo"><span class="ct-palomita" aria-hidden="true"></span><h2 id="ctHojaT">Listo</h2>
          <p>${aplicado ? `A ${esc(s.d.nombre)} ya no se le cobran ${esc(pesos(s.monto))}.` : `Autorizado. Contabilidad lo deja listo con un toque.`}</p>
          <button type="button" class="dn-btn dn-btn-oro ct-grande" data-otro>Otro descuento</button><button type="button" class="dn-btn ct-grande" data-fin>Terminar</button></div>`, (k) => {
          k.querySelector('[data-otro]').addEventListener('click', () => abreDescontar());
          k.querySelector('[data-fin]').addEventListener('click', cierraHoja);
        });
      } catch (err) { avisa(c, amable(err)); btn.disabled = false; btn.textContent = 'Intentar de nuevo'; }
    });
  });
}
$('ctDescuentos').addEventListener('click', () => abreDescontar());

/* ── 5b. Patrocinios ────────────────────────────────────────────────────── */
async function cargaJugadores() {
  jugadores = (await rpc('v2_billing_players', { organization_id: org }).catch(() => [])) || [];
  const n = V.patrocinados(jugadores).length;
  $('ctPatroF').textContent = n ? `${n} ${n === 1 ? 'Tanner tiene' : 'Tanners tienen'} patrocinio` : 'Quién le paga a un Tanner';
}
function abrePatrocinios() {
  const lista = V.patrocinados(jugadores);
  abreHoja(`<p class="dn-hoja-etapa">Patrocinios</p><h2 id="ctHojaT">Quién le paga a un Tanner</h2>
    <div class="ct-tarjetas">${lista.map((p, i) => `<button type="button" class="ct-elige" data-i="${i}"><b>${esc(p.nombre)}</b><small>${p.paga == null ? `${esc(p.quien)} · falta decir cuánto` : `${esc(p.quien)} paga ${esc(pesos(p.paga))} · la familia ${esc(pesos(p.familia))}`}</small><span aria-hidden="true">›</span></button>`).join('') || '<p class="ct-vacio">Ningún Tanner tiene patrocinio todavía.</p>'}</div>
    ${puedeEscribir ? '<button type="button" class="dn-btn dn-btn-oro ct-grande" data-nuevo>Agregar un patrocinio</button>' : ''}`, (c) => {
    c.querySelector('[data-nuevo]')?.addEventListener('click', () => patroPaso1());
    c.querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => { if (!puedeEscribir) return; const j = jugadores.find((x) => x.player_id === lista[Number(b.dataset.i)].id); if (j) patroPaso2({ j, desdeLista: true }); }));
  });
}
function patroPaso1() {
  eligeTanner({ paso: pasos(1, 3), titulo: '¿A qué Tanner?', lista: jugadores.map((j) => ({ id: j.player_id, nombre: j.player_name, j })), sub: (x) => `Mensualidad ${pesos(x.j.base_monthly_fee)}${x.j.sponsor_source ? ` · ya lo apoya ${x.j.sponsor_source}` : ''}`,
    alElegir: (x) => patroPaso2({ j: x.j }) });
}
function patroPaso2(s) {
  const m = Number(s.j.base_monthly_fee || 0), ya = V.pagaPatrocinador(s.j);
  abreHoja(`${pasos(2, 3)}${atras}<h2 id="ctHojaT">¿Cuánto paga el patrocinador al mes?</h2><p class="dn-hoja-frase">${esc(s.j.player_name)} · mensualidad ${esc(pesos(m))}</p>
    <div class="ct-opciones ct-opciones-2" data-grupo="monto"><button type="button" data-v="${m}">Todo · ${esc(pesos(m))}</button><button type="button" data-v="${m / 2}">La mitad · ${esc(pesos(m / 2))}</button></div>
    <form class="ct-form" novalidate><label class="ct-campo"><span>O escribe cuánto</span><input inputmode="decimal" data-monto value="${ya != null ? esc(ya) : ''}" placeholder="Ej. 500" autocomplete="off"></label>
    <div class="ct-resumen" data-reparto></div><p class="ct-aviso" data-aviso role="alert" hidden></p>
    <button type="submit" class="dn-btn dn-btn-oro ct-grande">Siguiente</button></form>`, (c) => {
    c.querySelector('[data-atras]').addEventListener('click', () => (s.desdeLista ? abrePatrocinios() : patroPaso1()));
    const inp = c.querySelector('[data-monto]');
    const pinta = () => { const v = V.leeMonto(inp.value, m); const r = V.reparto(m, v || 0); c.querySelector('[data-reparto]').innerHTML = v ? `<span>Patrocinador <b>${esc(pesos(r.patrocinador))}</b></span><span>Familia <b>${esc(pesos(r.familia))}</b></span>` : '<small>El patrocinador paga una parte y la familia el resto.</small>'; };
    c.querySelector('[data-grupo="monto"]').addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (!b) return; inp.value = String(Number(b.dataset.v)); pinta(); });
    inp.addEventListener('input', pinta); pinta();
    c.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); const v = V.leeMonto(inp.value, m); if (!v) return avisa(c, `Escribe un monto entre $0.01 y ${pesos(m)}.`); patroPaso3({ ...s, monto: v }); });
  });
}
function patroPaso3(s) {
  const conocidos = V.patrocinadores(jugadores), r = V.reparto(s.j.base_monthly_fee, s.monto);
  abreHoja(`${pasos(3, 3)}${atras}<h2 id="ctHojaT">¿Quién lo patrocina?</h2>
    ${conocidos.length ? `<div class="ct-opciones" data-grupo="quien">${conocidos.map((q) => `<button type="button" data-v="${esc(q)}" aria-pressed="${q === s.j.sponsor_source}">${esc(q)}</button>`).join('')}</div>` : ''}
    <form class="ct-form" novalidate><label class="ct-campo"><span>${conocidos.length ? 'U otro' : 'Nombre del patrocinador'}</span><input data-quien maxlength="120" value="${esc(s.j.sponsor_source || '')}" placeholder="Ej. Curtibrother"></label>
    <div class="ct-resumen"><strong>${esc(pesos(r.patrocinador))}</strong><span>al mes paga el patrocinador por <b>${esc(s.j.player_name)}</b>. La familia paga ${esc(pesos(r.familia))}.</span></div>
    <p class="ct-aviso" data-aviso role="alert" hidden></p><button type="submit" class="dn-btn dn-btn-oro ct-grande">Guardar</button></form>`, (c) => {
    c.querySelector('[data-atras]').addEventListener('click', () => patroPaso2(s));
    const inp = c.querySelector('[data-quien]');
    c.querySelector('[data-grupo="quien"]')?.addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (!b) return; c.querySelectorAll('[data-grupo="quien"] [data-v]').forEach((o) => o.setAttribute('aria-pressed', String(o === b))); inp.value = b.dataset.v; });
    c.querySelector('form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const quien = inp.value.trim();
      if (!quien) return avisa(c, 'Escribe quién lo patrocina.');
      const btn = e.target.querySelector('[type="submit"]'); btn.disabled = true; btn.textContent = 'Guardando…';
      try {
        await rpc('v2_configure_sponsor_funding', { organization_id: org, player_id: s.j.player_id, benefit_id: s.j.sponsor_benefit_id || null, funding_source_name: quien, monthly_total: Number(s.j.base_monthly_fee || 0), funding_mode: 'fixed_amount', sponsor_value: s.monto, starts_on: hoy(), ends_on: null, notes: null });
        await cargaJugadores(); abrePatrocinios();
      } catch (err) { avisa(c, amable(err)); btn.disabled = false; btn.textContent = 'Guardar'; }
    });
  });
}
$('ctPatro').addEventListener('click', abrePatrocinios);

/* ── Arranque ───────────────────────────────────────────────────────────── */
await Promise.allSettled([cargaMes(), cargaPendientes(), cargaJugadores()]);
$('ctPage').setAttribute('aria-busy', 'false');
// Las ligas de Dinero: #ajustes (una baja con deuda) y #saldoAFavor.
if (location.hash === '#ajustes') { if (esPresidencia) abreDescontar(); else if (ajustes.some((a) => a.status === 'approved')) abreDescuentosPorAplicar(); }
else if (location.hash === '#saldoAFavor' && creditos.length) abrePagos();
// Jalar para actualizar (v2/jalar.js).
window.tosAlActualizar = () => Promise.allSettled([cargaMes(), cargaPendientes(), cargaJugadores()]);
