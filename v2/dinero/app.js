/* DINERO (18/12/2026): todo el dinero del club en una pantalla.
 * Presidencia: "que sea bien sencillo para el de contabilidad, que vea y sepa
 * cómo tiene que cobrar... no quiero que parezca sistema... que no se me
 * dupliquen pantallas ni información".
 *
 * Dos lugares para el dinero: Taquilla para HACER (cobrar, pagar, caja) y
 * Dinero para VER Y DECIDIR. De arriba hacia abajo:
 *   1. El marcador del mes: entró vs salió, la línea a superar y la posesión.
 *   2. Quién nos debe: tarjetas grandes, de la deuda más grande a la más chica.
 *      Tocas una y sale su ficha con Cobrar, WhatsApp y su estado de cuenta.
 *      Las bajas quedan como histórico ("se fue debiendo $X") y se cierran
 *      con un ajuste que autoriza Presidencia.
 *   3. Cómo entra el dinero: transferencia, efectivo, tarjeta, en línea.
 *   4. Análisis: mes a mes, a quién se le paga, nómina, proveedores (lo que
 *      antes vivía en Métricas › Dinero; ahora vive sólo aquí).
 * Cada número sale de indicadores.js / por-cobrar.js (probados en node). */
import { bootstrapProtectedShell, moduleAccess, rpc, $ } from '/v2/shell.js';
import { resumenMes, lineaASuperar, posesion, comoEntra, pesos, hoyHay, cuadreBanco, diferenciaBanco, montoParaCampo, avanceInscripciones } from '/v2/dinero/indicadores.js';
import { leeMonto } from '/v2/dinero.js?v=20261113a';
import { porCobrar, filtra, GRUPOS, ETAPA } from '/v2/dinero/por-cobrar.js';
import { preparaCobro } from '/v2/cobranza-whatsapp.js';
import { mensajeSegunEtapa, fechaCorta } from '/v2/cobranza-etapas.js';
import { conLigaDePago } from '/v2/liga-de-pago.js';

const boot = await bootstrapProtectedShell({ active: 'dinero', title: 'Dinero' });
if (!boot) throw new Error('No access');
const { ctx, navigation } = boot;
const org = ctx.organization_id;
const esPresidencia = Boolean(ctx.is_owner) || ctx.role === 'Presidencia';
const veDinero = moduleAccess(navigation, 'contabilidad') || moduleAccess(navigation, 'finanzas');

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safe = (p, f) => p.catch(() => f);
const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const hoyLocal = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const corto = (n) => pesos(n).replace(/\.00$/, '');

if (!veDinero) {
  $('dnDenied').classList.remove('hidden');
  document.querySelectorAll('.dn-hoy,.dn-marcador,.dn-cobrar,.dn-insc,.dn-entra').forEach((el) => { el.hidden = true; });
  throw new Error('Sin acceso a Dinero');
}

// ── 0. Hoy hay: efectivo y banco, cada uno desde su conteo (30/12/2026) ──
// Presidencia: "que cuadre lo que tenemos ahorita, el dinero en la cuenta y
// en efectivo". El efectivo se cuenta en Taquilla (corte); el banco, aquí.
let hoy = null, cuadre = null;
async function pintaHoy() {
  const pos = await safe(rpc('v2_money_position', { organization_id: org }), null);
  hoy = hoyHay(pos);
  $('dnHoy').hidden = !hoy;
  if (!hoy) return;
  $('dnHoyTotal').textContent = corto(hoy.total);
  $('dnTabHoy').textContent = corto(hoy.total);
  for (const [k, id] of [['efectivo', 'dnHoyEf'], ['banco', 'dnHoyBa']]) {
    $(id).textContent = corto(hoy[k].monto);
    $(id).closest('.dn-bolsa').dataset.alerta = String(hoy[k].alerta);
  }
  // Cuadrar con el banco (31/12/2026): discreto; una vez al mes avisa con un puntito.
  cuadre = cuadreBanco(pos.bank, hoyLocal());
  $('dnContarBanco').dataset.pendiente = String(cuadre.pendiente);
  $('dnCuadreAviso').textContent = cuadre.texto;
  $('dnContarBanco').setAttribute('aria-label', 'Cuadrar con el banco' + (cuadre.texto ? '. ' + cuadre.texto : ''));
  $('dnContarBanco').hidden = !pos.canCount || !$('dnContar').hidden;
  const abierta = document.querySelector('.dn-bolsa[aria-expanded="true"]');
  if (abierta) $('dnHoyExplica').textContent = hoy[abierta.dataset.bolsa].frase;
}
document.querySelectorAll('.dn-bolsa').forEach((b) => b.addEventListener('click', () => {
  const abrir = b.getAttribute('aria-expanded') !== 'true';
  document.querySelectorAll('.dn-bolsa').forEach((x) => x.setAttribute('aria-expanded', String(abrir && x === b)));
  $('dnHoyExplica').hidden = !abrir || !hoy;
  if (abrir && hoy) $('dnHoyExplica').textContent = hoy[b.dataset.bolsa].frase;
}));
const cierraContar = () => { $('dnContar').hidden = true; $('dnContarBanco').hidden = false; $('dnContarError').hidden = true; escondeDif(); };
const escondeDif = () => { $('dnContarDif').hidden = true; $('dnContarBotones').hidden = false; };
const esperado = () => hoy?.banco?.monto ?? 0;
const leeBanco = () => leeMonto($('dnContarMonto').value, { max: 100000000, que: 'Lo del banco' });
// El botón dice qué va a pasar: si el número es el del sistema, "Sí cuadra".
function textoContar() {
  const l = leeBanco();
  $('dnContarSi').textContent = l.ok && diferenciaBanco(esperado(), l.valor).tipo === 'igual' ? 'Sí cuadra' : 'Revisar con el sistema';
}
$('dnContarBanco').addEventListener('click', () => {
  $('dnContar').hidden = false; $('dnContarBanco').hidden = true; escondeDif();
  $('dnContarMonto').value = montoParaCampo(esperado());
  $('dnContarSistema').textContent = 'El sistema espera ' + pesos(esperado()) + '. Si el banco dice lo mismo, toca «Sí cuadra»; si no, escribe lo que dice el banco.';
  textoContar();
  setTimeout(() => { $('dnContarMonto').focus(); $('dnContarMonto').select(); }, 30);
});
$('dnContarMonto').addEventListener('input', () => { escondeDif(); $('dnContarError').hidden = true; textoContar(); });
$('dnContarNo').addEventListener('click', cierraContar);
let pendiente = null;
async function guardaBanco(monto, comision) {
  const err = $('dnContarError'), botones = [$('dnContarSi'), $('dnDifAsi'), $('dnDifComision')];
  botones.forEach((b) => { b.disabled = true; });
  try {
    if (comision > 0) {
      const dia = hoyLocal();
      await rpc('v2_post_expense', { organization_id: org, amount: comision, expense_date: dia, category: 'Administración', method: 'transfer', reference: null,
        concept: 'Comisiones bancarias (cuadre del banco)', metadata: { origen: 'cuadre-banco' }, supplier_name: 'Comisiones bancarias', paid_by_name: null,
        idempotency_key: `cuadre-banco-${dia}-${Math.round(comision * 100)}` });
    }
    await rpc('v2_bank_count', { organization_id: org, amount: monto, count_date: null, note: comision > 0 ? 'Cuadre del banco con comisión' : 'Cuadre del banco' });
    cierraContar();
    await pintaHoy();
  } catch (x) {
    err.textContent = /fecha|monto/i.test(x?.message || '') ? 'Revisa el monto.' : 'No se pudo guardar. Intenta de nuevo.'; err.hidden = false;
  } finally { botones.forEach((b) => { b.disabled = false; }); }
}
$('dnContar').addEventListener('submit', async (e) => {
  e.preventDefault();
  const l = leeBanco(), err = $('dnContarError');
  if (!l.ok) { err.textContent = l.error; err.hidden = false; return; }
  const d = diferenciaBanco(esperado(), l.valor);
  if (d.tipo === 'igual') { await guardaBanco(l.valor, 0); return; }
  // No cuadra: lo dice claro y ofrece registrar la comisión en un toque.
  pendiente = { monto: l.valor, dif: d };
  $('dnContarDifFrase').textContent = d.frase;
  $('dnDifComision').hidden = d.tipo !== 'menos';
  $('dnDifComision').textContent = 'Registrar comisión de ' + pesos(d.monto);
  $('dnDifAsi').className = d.tipo === 'menos' ? 'dn-contar-no' : 'dn-contar-si';
  $('dnContarDif').dataset.tipo = d.tipo;
  $('dnContarDif').hidden = false; $('dnContarBotones').hidden = true;
});
$('dnDifAsi').addEventListener('click', () => pendiente && guardaBanco(pendiente.monto, 0));
$('dnDifComision').addEventListener('click', () => pendiente && guardaBanco(pendiente.monto, pendiente.dif.monto));

// ── 1. El marcador del mes ───────────────────────────────────────────────
let mes = hoyLocal().slice(0, 7);
let explicaciones = {};
const mueveMes = (d) => { const [a, m] = mes.split('-').map(Number); const x = new Date(a, m - 1 + d, 1); mes = `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`; pintaMarcador(); };
$('dnMesAntes').addEventListener('click', () => mueveMes(-1));
$('dnMesDespues').addEventListener('click', () => mueveMes(1));
document.querySelectorAll('[data-explica]').forEach((b) => b.addEventListener('click', () => {
  const p = $('dnExplica'), t = explicaciones[b.dataset.explica];
  const igual = !p.hidden && p.dataset.k === b.dataset.explica;
  p.hidden = igual || !t; p.dataset.k = b.dataset.explica; p.textContent = t || '';
}));

async function pintaMarcador() {
  const [a, m] = mes.split('-').map(Number);
  $('dnMesT').textContent = `${MESES[m - 1]} ${a}`;
  $('dnMesDespues').disabled = mes >= hoyLocal().slice(0, 7);
  $('dnExplica').hidden = true;
  const ov = await safe(rpc('v2_accounting_overview', { p_organization_id: org, p_period: `${mes}-01` }), null);
  if (!ov) { $('dnResultado').textContent = 'No se pudo leer el mes. Intenta de nuevo.'; return; }
  const mo = ov.month || {}, q = ov.quality || {}, be = ov.breakEven || {};
  const r = resumenMes({ entro: Number(mo.income || 0), salio: Number(mo.expense || 0) });
  $('dnEntro').textContent = corto(r.entro);
  $('dnSalio').textContent = corto(r.salio);
  const res = $('dnResultado');
  res.dataset.estado = r.estado;
  res.innerHTML = r.estado === 'a_favor' ? `<b>Mes a favor +${esc(corto(r.quedo))}</b>` : r.estado === 'en_contra' ? `<b>Mes en contra −${esc(corto(Math.abs(r.quedo)))}</b> · faltan ${esc(corto(Math.abs(r.quedo)))} para empatar` : '<b>Empate</b> · entró lo mismo que salió';
  const l = lineaASuperar({ recurrente: Number(be.recurrentMonth || 0), costoFijo: Number(be.fixedMonthly || 0) });
  const cob = l.cobertura == null ? 0 : Math.min(100, l.cobertura);
  $('dnLineaFill').style.width = `${cob}%`;
  $('dnLineaFill').dataset.estado = l.estado;
  $('dnLineaV').textContent = l.cobertura == null ? 'Sin datos' : `${l.cobertura}%`;
  $('dnLineaF').textContent = l.frase;
  const po = posesion({ recurrente: Number(q.recurrent || 0), extraordinario: Number(q.extraordinary || 0) });
  $('dnPosFill').style.width = `${po.recurrente ?? 0}%`;
  $('dnPosV').textContent = po.recurrente == null ? 'Sin datos' : `${po.recurrente}% recurrente`;
  $('dnPosF').textContent = po.frase;
  explicaciones = {
    entro: r.frase || `Este mes entraron ${pesos(r.entro)}.`,
    salio: `Este mes salieron ${pesos(r.salio)}: nómina, renta, proveedores y lo demás. El detalle está abajo, en Análisis.`,
    linea: `La línea a superar es el costo fijo del mes (${pesos(Number(be.fixedMonthly || 0))}). Si las mensualidades y academias la cubren, el club no depende de torneos ni tienda para sobrevivir.`,
    posesion: 'Recurrente es lo que entra cada mes (mensualidades y academias). Entre más alto, más estable el club.',
  };
  pintaComoEntra(ov, Number(mo.income || 0));
}

// ── 3. Cómo entra el dinero ──────────────────────────────────────────────
const ICONO = { transferencia: '⇄', efectivo: '$', tarjeta: '▭', en_linea: '◎', otro: '·' };
function pintaComoEntra(ov, ingreso) {
  const items = (ov.incomeByCategory || []).flatMap((x) => x.items || []);
  const e = comoEntra(items, ingreso);
  $('dnEntraTotal').textContent = corto(e.total);
  $('dnMetodos').innerHTML = e.metodos.map((m) => `<button type="button" class="dn-metodo" data-k="${m.k}" aria-pressed="false"><span class="dn-metodo-ico" aria-hidden="true">${ICONO[m.k]}</span><span class="dn-metodo-t">${esc(m.t)}</span><strong>${esc(corto(m.monto))}</strong><span class="dn-metodo-pista"><i style="width:${m.pct ?? 0}%"></i></span><small>${m.pct == null ? 'Sin movimientos' : `${m.pct}% · ${m.movimientos} ${m.movimientos === 1 ? 'pago' : 'pagos'}`}</small></button>`).join('');
  const dif = Math.round((ingreso - e.total) * 100) / 100;
  $('dnEntraF').textContent = e.frase + (e.cuadra === false && dif > 0 ? ` Hay ${pesos(dif)} sin forma de pago registrada.` : '');
  $('dnMetodos').querySelectorAll('.dn-metodo').forEach((b) => b.addEventListener('click', () => {
    const m = e.metodos.find((x) => x.k === b.dataset.k);
    $('dnMetodos').querySelectorAll('.dn-metodo').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    $('dnEntraF').textContent = m.monto > 0 ? `${m.t}: ${pesos(m.monto)} en ${m.movimientos} ${m.movimientos === 1 ? 'pago' : 'pagos'}, el ${m.pct}% de lo que entró en el mes.` : `Este mes no entró nada por ${m.t.toLowerCase()}.`;
  }));
}

// ── 2. Quién nos debe ────────────────────────────────────────────────────
let resumen = null, grupo = 'todos', club = null, telefonos = {}, padron = [];
// Listas cortas (31/12/2026, Presidencia: "es una lista interminable").
const CORTA = 8;
let tilesTodos = false, inscTodos = false;
const verTodos = (n, k) => `<button type="button" class="dn-vertodos" data-vertodos="${k}">Ver los ${n}</button>`;
async function cargaDeben() {
  const [rec, idx, conc, cred, cfg, ajustes, snap, lista, fams] = await Promise.all([
    safe(rpc('v2_open_receivables', { organization_id: org }), []),
    safe(rpc('v2_search_index', { organization_id: org }), []),
    safe(rpc('v2_payments_to_reconcile', { organization_id: org, status_filter: null, from_date: null, to_date: null }), null),
    safe(rpc('v2_unresolved_credit', { organization_id: org }), []),
    safe(rpc('v2_club_config', { organization_id: org }), null),
    safe(rpc('v2_adjustment_authorizations', { organization_id: org, status_filter: null }), []),
    safe(rpc('v2_collection_snapshot', { organization_id: org, billing_period: `${hoyLocal().slice(0, 7)}-01` }), null),
    ctx.role !== 'Taquilla' ? safe(rpc('v2_billing_players', { organization_id: org }), []) : [],
    // Paquete familiar (h159): los hermanos que pagan juntos salen en un renglón.
    safe(rpc('v2_family_groups', { organization_id: org }), []),
  ]);
  padron = Array.isArray(lista) ? lista : [];
  pintaRitmo(snap);
  club = cfg;
  telefonos = {};
  (idx || []).forEach((x) => { if (x?.id && x.phones) telefonos[x.id] = String(x.phones).split(' ')[0]; });
  resumen = porCobrar(rec, hoyLocal(), { telefonos, porConciliar: conc?.rows || [], saldosAFavor: cred || [], familias: Array.isArray(fams) ? fams : [] });
  // Lo que espera una decisión: ajustes autorizados sin aplicar y saldo a favor sin resolver.
  const pendientes = (ajustes || []).filter((x) => x.status === 'approved').length + (cred || []).length;
  const pill = $('dnPorAutorizar');
  pill.hidden = !pendientes;
  pill.textContent = `Por autorizar · ${pendientes}`;
  $('dnTabDeben').textContent = corto(resumen.total);
  pintaDeben();
}

// El ritmo de cobro del mes (v2_collection_snapshot, la misma regla del
// portal): qué % va al corriente contra el objetivo, y lo de meses anteriores.
const OBJETIVO = 85;
function pintaRitmo(c) {
  const box = $('dnRitmo');
  if (!c) { box.hidden = true; return; }
  const tasa = Math.max(0, Math.min(100, Number(c.collection_rate || 0)));
  const residual = Number(c.residual_receivable || 0), rp = Number(c.residual_players || 0);
  box.hidden = false;
  box.innerHTML = `<div class="dn-anillo" style="--p:${tasa}" data-bajo="${tasa < OBJETIVO}"><b>${tasa}%</b></div>`
    + `<div class="dn-ritmo-t"><b>Al corriente este mes</b><small>${Number(c.covered || 0)} de ${Number(c.collection_population || 0)} Tanners · objetivo ${OBJETIVO}%</small></div>`
    + (residual > 0 ? `<div class="dn-ritmo-t dn-ritmo-viejo"><b>${esc(corto(residual))} de meses anteriores</b><small>${rp} ${rp === 1 ? 'Tanner' : 'Tanners'} · es lo más viejo, cóbralo primero</small></div>` : '');
}

function pintaDeben() {
  const r = resumen;
  $('dnDeben').textContent = corto(r.total);
  $('dnDebenF').textContent = r.frase + (r.grupos.bajas.cuantos ? ` Más ${corto(r.grupos.bajas.monto)} de bajas, aparte.` : '');
  // El mapa: una barra con las etapas, del tamaño de su deuda. Tocar = filtrar.
  const partes = [['dos_meses', r.grupos.dos_meses], ['vencido', r.grupos.vencido], ['por_vencer', r.grupos.por_vencer]].filter(([, g]) => g.monto > 0);
  $('dnMapa').innerHTML = partes.length ? partes.map(([k, g]) => `<button type="button" class="dn-mapa-parte" data-tono="${ETAPA[k].tono}" data-grupo="${k}" style="flex:${g.monto}"><b>${esc(corto(g.monto))}</b><span>${esc(ETAPA[k].t)} · ${g.cuantos}</span></button>`).join('') : '';
  $('dnMapa').querySelectorAll('[data-grupo]').forEach((b) => b.addEventListener('click', () => { grupo = b.dataset.grupo; pintaTiles(); }));
  pintaTiles();
}

function pintaTiles() {
  const r = resumen;
  const cuenta = (k) => (k === 'todos' ? r.tanners : r.grupos[k]?.cuantos || 0);
  $('dnChips').innerHTML = GRUPOS.map((g) => `<button type="button" role="tab" class="dn-chip" data-grupo="${g.k}" aria-selected="${g.k === grupo}">${esc(g.t)} <small>${cuenta(g.k)}</small></button>`).join('');
  $('dnChips').querySelectorAll('[data-grupo]').forEach((b) => b.addEventListener('click', () => { grupo = b.dataset.grupo; tilesTodos = false; pintaTiles(); }));
  const lista = filtra(r, grupo, $('dnBusca').value);
  const corta = !tilesTodos && !$('dnBusca').value.trim() && lista.length > CORTA;
  const aviso = $('dnAviso');
  aviso.hidden = grupo === 'bajas' ? false : !r.enRevision;
  aviso.textContent = grupo === 'bajas'
    ? 'Ya no vienen al club. Se quedan como histórico: cuánto debían al irse. Se cierran con un ajuste que autoriza Presidencia; el cargo nunca se borra.'
    : `${r.enRevision} ${r.enRevision === 1 ? 'Tanner tiene' : 'Tanners tienen'} una transferencia por revisar: antes de cobrarles, revisa Taquilla › Por conciliar.`;
  if (!lista.length) {
    $('dnTiles').innerHTML = `<p class="dn-vacio">${grupo === 'bajas' ? 'Ninguna baja con saldo.' : $('dnBusca').value ? 'Nadie con ese nombre debe.' : 'Nadie debe aquí. Todo al corriente.'}</p>`;
    return;
  }
  $('dnTiles').innerHTML = (corta ? lista.slice(0, CORTA) : lista).map((t, i) => {
    const e = ETAPA[t.etapa] || ETAPA.vencido;
    const sub = t.etapa === 'baja' ? `Se fue debiendo · desde ${fechaCorta(t.desde)}`
      : t.etapa === 'por_vencer' ? `Vence el ${fechaCorta(t.vence)}`
      : t.etapa === 'dos_meses' ? `${t.meses} meses sin pagar` : `Debe desde el ${fechaCorta(t.vencidoDesde)}`;
    const marcas = [t.enRevision > 0 ? '<i class="dn-marca">Transferencia por revisar</i>' : '', t.aFavor > 0 ? '<i class="dn-marca">Tiene saldo a favor</i>' : '', t.esFamilia ? `<i class="dn-marca">${t.tanners.length} hermanos</i>` : t.familia ? `<i class="dn-marca">Familia: ${esc(corto(t.familia.monto))}</i>` : ''].join('');
    return `<button type="button" class="dn-tile${i === 0 && grupo !== 'bajas' ? ' dn-tile-grande' : ''}" data-tono="${e.tono}" data-i="${i}" style="--i:${Math.min(i, 12)}"><span class="dn-tile-etapa">${esc(e.t)}</span><strong>${esc(corto(t.monto))}</strong><b>${esc(t.nombre)}</b><small>${esc(sub)}</small>${marcas ? `<span class="dn-marcas">${marcas}</span>` : ''}</button>`;
  }).join('');
  if (corta) $('dnTiles').insertAdjacentHTML('beforeend', verTodos(lista.length, 'tiles'));
  $('dnTiles').querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => abreFicha(lista[Number(b.dataset.i)])));
  $('dnTiles').querySelector('[data-vertodos]')?.addEventListener('click', () => { tilesTodos = true; pintaTiles(); });
}
// El mismo buscador abre el estado de cuenta de cualquier Tanner, deba o no.
function pintaPadron() {
  const box = $('dnPadron');
  const q = $('dnBusca').value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  const conDeuda = new Set([...resumen.activos, ...resumen.bajas].flatMap((t) => t.ids || [t.id]));
  const hits = q.length < 2 ? [] : padron.filter((p) => !conDeuda.has(p.player_id) && String(p.player_name || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(q)).slice(0, 6);
  box.hidden = !hits.length;
  box.innerHTML = hits.length ? `<p class="dn-eyebrow">Al corriente · su estado de cuenta</p>${hits.map((p) => `<a class="dn-padron-fila" href="/tanner/?id=${encodeURIComponent(p.player_id)}"><b>${esc(p.player_name)}</b><small>${p.last_payment_date ? `Último pago: ${esc(fechaCorta(p.last_payment_date))}` : 'Sin pagos registrados'}</small></a>`).join('')}` : '';
}
$('dnBusca').addEventListener('input', () => { pintaTiles(); pintaPadron(); });
if (esPresidencia) {
  $('dnCargoVarios').hidden = false;
  $('dnCargoVarios').addEventListener('click', () => import('/v2/cargo-masivo.js').then((m) => m.abrirCargoMasivo({ org })));
}

function ligaWhatsApp(t) {
  const c = preparaCobro(t.id ? telefonos[t.id] : '', club?.whatsapp || '');
  if (c.estado !== 'ok') return null;
  const etapa = { etapa: t.etapa, monto: t.monto, recargo: t.recargo, meses: t.meses, vence: t.vence, desde: t.vencidoDesde };
  const texto = mensajeSegunEtapa(etapa, { club: club?.name || '', tanner: t.esFamilia ? t.tanners.map((n) => n.split(' ')[0]).join(' y ') : t.nombre, pesos: (n) => pesos(n) });
  return texto ? `https://wa.me/${c.numero}?text=${encodeURIComponent(texto)}` : null;
}

function abreFicha(t) {
  const e = ETAPA[t.etapa] || ETAPA.vencido;
  const baja = t.etapa === 'baja';
  const wa = baja ? null : ligaWhatsApp(t);
  const lineas = t.cargos.map((x) => `<li><span>${esc(x.concepto)}<small>${x.periodo ? esc(fechaCorta(x.periodo)) : ''}${x.vence && x.vence !== x.periodo ? ` · vence ${esc(fechaCorta(x.vence))}` : ''}</small></span><b>${esc(pesos(x.saldo))}</b></li>`).join('');
  const avisos = [
    t.enRevision > 0 ? `<p class="dn-hoja-aviso">Tiene una transferencia de ${esc(pesos(t.enRevision))} por revisar. Revísala en Taquilla › Por conciliar antes de cobrar: no le cobres dos veces.</p>` : '',
    t.aFavor > 0 ? `<p class="dn-hoja-aviso">Tiene ${esc(pesos(t.aFavor))} a favor sin aplicar. Aplícalo antes de cobrar.</p>` : '',
    t.esFamilia ? `<p class="dn-hoja-nota">Paquete familiar: ${esc(t.tanners.join(' y '))}. Se cobra junto, en un solo folio.</p>`
      : t.familia ? `<p class="dn-hoja-nota">Familia: ${esc(t.familia.tanners.join(' y '))} deben ${esc(pesos(t.familia.monto))} entre todos.</p>` : '',
  ].join('');
  const cobrar = !baja && t.id ? `<a class="dn-btn dn-btn-oro" href="/taquilla/?action=cobrar&player=${encodeURIComponent(t.id)}&amount=${Math.round(t.monto)}&name=${encodeURIComponent(t.nombre)}">Cobrar ${esc(corto(t.monto))}</a>` : '';
  const whats = wa ? `<a class="dn-btn dn-btn-wa" target="_blank" rel="noopener" data-liga-pago="${esc(t.id)}" href="${esc(wa)}">${t.etapa === 'por_vencer' ? 'Recordar por WhatsApp' : 'Cobrar por WhatsApp'}</a>`
    : baja ? '' : `<a class="dn-btn" href="${t.id ? `/tanner/?id=${encodeURIComponent(t.id)}#perfil` : '/jugadores/'}">Sin WhatsApp: agregar teléfono</a>`;
  const ajustar = baja ? `<a class="dn-btn dn-btn-oro" href="/contabilidad/#ajustes">${esPresidencia ? 'Ajustar (autorizas tú)' : 'Pedir ajuste a Presidencia'}</a>` : '';
  const estado = t.id ? `<a class="dn-btn" href="/tanner/?id=${encodeURIComponent(t.id)}">Estado de cuenta</a>` : '';
  $('dnHojaCuerpo').innerHTML = `
    <button type="button" class="dn-hoja-cerrar" aria-label="Cerrar">×</button>
    <p class="dn-hoja-etapa" data-tono="${e.tono}">${esc(e.t)}</p>
    <h2 id="dnHojaNombre">${esc(t.nombre)}</h2>
    <p class="dn-hoja-debe"><span>${baja ? 'Se fue debiendo' : 'Debe'}</span><strong>${esc(pesos(t.monto))}</strong></p>
    <p class="dn-hoja-frase">${esc(t.frase)}</p>
    ${avisos}
    <ul class="dn-hoja-lineas">${lineas}</ul>
    <div class="dn-hoja-acciones">${cobrar}${ajustar}${whats}${estado}</div>`;
  const hoja = $('dnHoja');
  hoja.querySelector('.dn-hoja-cerrar').addEventListener('click', () => hoja.close());
  if (typeof hoja.showModal === 'function') hoja.showModal(); else hoja.setAttribute('open', '');
}
$('dnHoja').addEventListener('click', (ev) => { if (ev.target === $('dnHoja')) $('dnHoja').close(); });

// ── 3b. Inscripciones del año (31/12/2026) ──────────────────────────────
// Presidencia: "cuánto tengo de inscripciones... quién falta de pagar". Un
// anillo con el % que ya pagó, la barra pagaron/abonaron/faltan (tocar =
// filtrar), cada categoría con su avance y la lista con Cobrar.
let insc = null, inscRows = [], inscVer = 'faltan', inscCat = null;
async function cargaInscripciones() {
  const r = await safe(rpc('v2_inscripciones', { p_organization_id: org, p_anio: null }), null);
  inscRows = Array.isArray(r?.tanners) ? r.tanners : [];
  if (!inscRows.length) { $('dnInsc').hidden = true; document.querySelector('#dnTabs [data-tab="insc"]').hidden = true; return; }
  insc = avanceInscripciones(inscRows);
  $('dnInsc').hidden = false;
  $('dnInscAnio').textContent = String(r.anio || '');
  $('dnTabInsc').textContent = `${Math.round(insc.pct ?? 0)}% pagó`;
  pintaInscripciones();
}
function pintaInscripciones() {
  const a = insc;
  $('dnInscPagados').textContent = String(a.pagados);
  $('dnInscDe').textContent = `de ${a.total} ya pagaron`;
  $('dnInscPct').textContent = `${Math.round(a.pct ?? 0)}%`;
  requestAnimationFrame(() => $('dnInscAnillo').style.setProperty('--p', String(a.pct ?? 0)));
  $('dnInscF').textContent = `Entró ${corto(a.cobrado)} · falta ${corto(a.falta)}`
    + (a.parciales ? ` · ${a.parciales} ${a.parciales === 1 ? 'ya abonó' : 'ya abonaron'}` : '');
  const partes = [['pagaron', a.pagados, 'ok', a.pagados === 1 ? 'pagó' : 'pagaron'], ['abonaron', a.parciales, 'aviso', a.parciales === 1 ? 'abonó' : 'abonaron'], ['faltan', a.faltan, 'peligro', a.faltan === 1 ? 'falta' : 'faltan']].filter(([, n]) => n > 0);
  $('dnInscBarra').innerHTML = partes.map(([k, n, tono, txt]) => `<button type="button" class="dn-insc-parte" data-tono="${tono}" data-ver="${k}" aria-pressed="${inscVer === k}" style="flex:${n}"><b>${n}</b><span>${txt}</span></button>`).join('');
  $('dnInscBarra').querySelectorAll('[data-ver]').forEach((b) => b.addEventListener('click', () => { inscVer = b.dataset.ver; inscTodos = false; pintaInscripciones(); $('dnInscLista').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }));
  $('dnInscCats').innerHTML = a.porCategoria.map((g) => `<button type="button" class="dn-insc-cat" data-cat="${esc(g.categoria)}" aria-pressed="${inscCat === g.categoria}" aria-label="${esc(g.categoria)}: ${g.pagados} de ${g.total} pagaron"><span>${esc(g.categoria)}</span><i style="--avance:${g.pct ?? 0}"></i><small>${g.pagados}/${g.total}</small></button>`).join('');
  $('dnInscCats').querySelectorAll('[data-cat]').forEach((b) => b.addEventListener('click', () => { inscCat = inscCat === b.dataset.cat ? null : b.dataset.cat; inscTodos = false; if (inscVer === 'pagaron') inscVer = 'faltan'; pintaInscripciones(); }));
  const cuenta = { faltan: a.faltan + a.parciales, pagaron: a.pagados };
  $('dnInscChips').innerHTML = [['faltan', 'Les falta'], ['pagaron', 'Ya pagaron']].map(([k, t]) => `<button type="button" class="dn-chip" role="tab" data-ver="${k}" aria-selected="${inscVer === k || (k === 'faltan' && inscVer === 'abonaron')}">${t}<small>${cuenta[k]}</small></button>`).join('')
    + (inscCat ? `<button type="button" class="dn-chip" data-quita-cat aria-selected="true">${esc(inscCat)} ✕</button>` : '');
  $('dnInscChips').querySelectorAll('[data-ver]').forEach((b) => b.addEventListener('click', () => { inscVer = b.dataset.ver; inscTodos = false; pintaInscripciones(); }));
  $('dnInscChips').querySelector('[data-quita-cat]')?.addEventListener('click', () => { inscCat = null; pintaInscripciones(); });
  let filas;
  if (inscVer === 'pagaron') filas = inscRows.filter((t) => t.estado === 'pagado').map((t) => ({ ...t, debe: 0 }));
  else filas = a.pendientes.filter((t) => inscVer !== 'abonaron' || t.estado === 'parcial');
  if (inscCat) filas = filas.filter((t) => (t.categoria || 'Sin categoría') === inscCat);
  if (!filas.length) { $('dnInscLista').innerHTML = `<p class="dn-insc-vacio">${inscVer === 'pagaron' ? 'Nadie ha pagado todavía.' : '¡Todos pagaron!'}</p>`; return; }
  const cortaI = !inscTodos && filas.length > CORTA, todas = filas;
  if (cortaI) filas = filas.slice(0, CORTA);
  $('dnInscLista').innerHTML = filas.map((t, i) => {
    const pagado = Number(t.pagado || 0), debe = Number(t.debe || 0);
    const nota = t.estado === 'pagado' ? (t.via === 'al_entrar' ? 'Pagó al entrar' : 'Pagada') : pagado > 0 ? `Abonó ${corto(pagado)}` : 'No ha pagado';
    const accion = debe > 0 ? `<a class="dn-btn dn-btn-oro" href="/taquilla/?action=cobrar&player=${encodeURIComponent(t.id)}&amount=${Math.round(debe)}&name=${encodeURIComponent(t.nombre)}">Cobrar ${esc(corto(debe))}</a>`
      : `<a class="dn-btn" href="/tanner/?id=${encodeURIComponent(t.id)}">Estado de cuenta</a>`;
    return `<article class="dn-insc-fila" style="--i:${Math.min(i, 20)}"><small>${esc(t.categoria || 'Sin categoría')} · ${esc(nota)}</small><b>${esc(t.nombre)}</b>${debe > 0 ? `<strong>${esc(corto(debe))}</strong>` : ''}${accion}</article>`;
  }).join('');
  if (cortaI) {
    $('dnInscLista').insertAdjacentHTML('beforeend', verTodos(todas.length, 'insc'));
    $('dnInscLista').querySelector('[data-vertodos]').addEventListener('click', () => { inscTodos = true; pintaInscripciones(); });
  }
}

// ── 4. Análisis (lo que era Métricas › Dinero) ───────────────────────────
async function montaAnalisis() {
  const m = await import('/v2/metricas/dinero.js');
  const ok = await m.montaDinero({ ctx, canWrite: moduleAccess(navigation, 'contabilidad', true) });
  $('secDinero').hidden = !ok;
}

/* Pestañas (31/12/2026). Presidencia: "es una pantalla infinita... que lo
   separaras: ¿quién nos debe? arriba, y así". Una sección a la vez:
   Hoy · Nos deben · Inscripciones · Análisis (con Resumen, Ingresos, Gastos
   y Deuda). ?ver= deja la liga directa; #cobrar abre Nos deben. */
const PESTANAS = ['hoy', 'deben', 'insc', 'analisis'], SUBS = ['resumen', 'ingresos', 'gastos', 'deuda'];
const pagina = document.querySelector('.dn-page');
function ponPestana(t, { guarda = true } = {}) {
  if (!PESTANAS.includes(t)) t = 'hoy';
  pagina.dataset.ver = t;
  $('dnTabs').querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === t)));
  if (guarda) { const u = new URL(location.href); u.hash = ''; if (t === 'hoy') u.searchParams.delete('ver'); else u.searchParams.set('ver', t); history.replaceState(null, '', u); }
  window.scrollTo({ top: 0 });
}
function ponSub(sub) {
  if (!SUBS.includes(sub)) sub = 'resumen';
  $('secDinero').dataset.subver = sub;
  $('dnSubtabs').querySelectorAll('[data-sub]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.sub === sub)));
}
$('dnTabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) ponPestana(b.dataset.tab); });
$('dnSubtabs').addEventListener('click', (e) => { const b = e.target.closest('[data-sub]'); if (b) ponSub(b.dataset.sub); });
// Los números de arriba del Análisis llevan a su gráfica: primero su sub-pestaña.
document.querySelector('.gr-kpis')?.addEventListener('click', (e) => {
  const b = e.target.closest('[data-ir]'); const sub = b && $(b.dataset.ir)?.closest('[data-sub]')?.dataset.sub;
  if (sub) ponSub(sub);
});
const pedida = new URLSearchParams(location.search).get('ver');
ponPestana(location.hash === '#cobrar' ? 'deben' : pedida || 'hoy', { guarda: false });
ponSub('resumen');
// La pestaña queda pegada debajo de la barra de arriba.
const barra = document.querySelector('.tos-topbar');
const altoBarra = () => pagina.style.setProperty('--dn-barra', `${barra?.offsetHeight || 0}px`);
altoBarra(); addEventListener('resize', altoBarra);

conLigaDePago(rpc);
await Promise.allSettled([pintaHoy(), pintaMarcador(), cargaDeben(), cargaInscripciones(), montaAnalisis()]);
