// Hoja de cobro: un solo cobro con varios conceptos, y si hace falta, de
// varios hermanos.
//
// Pedido del club (21/10/2026): "nos pagan 1,500: 1,000 de inscripción y 500
// de mensualidad; nos cuesta un huevo registrarlo por separado". Y después:
// "que sea bien fácil, que no tengan que dar tantos clics, todos puedan
// cobrar ahí y tenga trazabilidad".
//
// Cómo queda:
//   · Se toca lo que paga (meses, recargo, inscripción, uniforme, arbitraje)
//     y, si tiene hermanos, se agregan con un toque: un solo folio.
//   · El último toque ya dice cómo pagó: "Efectivo $X" o "Transferencia $X".
//     Así el método nunca se queda mal elegido y no hace falta un doble check.
//   · Quién cobra sale del usuario con el que se entró. En una cuenta
//     compartida (iPad, Presidencia) se elige una vez en ese aparato.
//   · Lo que casi no se usa (otra fecha, nota, referencia, tarjeta, dos
//     métodos) vive en "Más opciones".
//
// Rediseño (28/10/2026). Presidencia: "funciona, pero está bien difícil...
// debería arrancar con el primer pago, mensualidad tanto, y luego agregar
// inscripción, otra mensualidad, el uniforme...". Y el caso que no existía:
// "entra hoy, le cobro $200 de octubre, $800 de inscripción y ya paga
// noviembre". Ahora:
//   · Arriba, una sola lista con lo que va en este cobro; cada renglón con su
//     monto y un botón para quitarlo.
//   · "+ Agregar" abre todo lo demás, ordenado: lo que debe, mensualidades
//     (la de este mes con su proporcional y la siguiente por adelantado),
//     inscripción, arbitraje, otro ingreso, abono y hermanos.
//   · Una mensualidad que todavía no está en su cuenta nace en el cobro con la
//     misma llave que el cargo automático (h48): el día 1 no se carga doble.
//
// Pagos sin trabas (08/11/2026). Presidencia: "si yo quiero que pague 800 o
// pagó 800, no lo puedo registrar porque dice sólo debe 500"; "me pagó el
// viernes en la noche, lo registré después y ya me dice que está retrasado";
// "agregar otro método de pago se ve de la verga". Ahora:
//   · La fecha del pago va arriba, a la vista ("Pagó: hoy"). Si con la fecha
//     real el mes quedó pagado a tiempo, el recargo se quita solo al cobrar
//     (v2_waive_on_time_late_fees, h63).
//   · Se puede cobrar de más: lo que pase de lo que debe queda a favor (para
//     lo que siga) o como otro concepto (inscripción, torneo...). Se elige ahí.
//   · Dos formas de pago: dos renglones limpios, el segundo con el resto.
//
// La base hace el reparto en una sola transacción (v2_collect_ticket): o entra
// todo o nada. Cada parte es el pago de siempre, en la cuenta de su Tanner,
// ligado por folio: Conciliación y Contabilidad no cambian.
import { TARIFAS, aplicaPrecios } from '/costos/tarifas.js';
import { temporadaInscripcion } from '/costos/calculo.js';
import { supabase } from '/v2/shell.js';
import { getSignedPhotoUrl } from '/v2/photo-cache.js';

const money = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 2 });
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const METODOS = [['cash', 'Efectivo'], ['transfer', 'Transferencia'], ['card', 'Tarjeta']];
const nombreMetodo = m => (METODOS.find(x => x[0] === m) || [m, 'Otro'])[1];
// Las mismas categorías que "Otro ingreso" de Taquilla, para que Contabilidad
// las agrupe igual. Uniforme no va aquí: se cobra contra su pedido.
const OTROS = ['Mensualidad', 'Torneo', 'Curso de Verano', 'Renta de cancha', 'Patrocinio'];
/* "Mensualidad" en Otro ingreso (10/11/2026, Presidencia: "quiero que venga la
   opción de mensualidad"). Si el Tanner tiene una mensualidad que debe (o la
   del mes por cobrar), se cobra como ESA mensualidad: así se descuenta de lo
   que debe y no queda pagada "por fuera" con el mes todavía pendiente. Sólo
   si no tiene mensualidad que cobrar (no está inscrito a un horario, por
   ejemplo) queda como ingreso con categoría Mensualidad. */
export function mensualidadDe(op, yaVa = new Set()) {
  const libre = o => !yaVa.has(o.key);
  const debe = (op?.cargos || []).filter(c => c.type === 'monthly_fee' && libre(c)).sort((a, b) => String(a.period).localeCompare(String(b.period)));
  return debe[0] || (op?.meses || []).find(libre) || null;
}
const QUIEN = 'tos-cobro-quien', NOMBRES = 'tos-cobro-nombres';
const hoyLocal = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const llave = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);
const leeLocal = k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
const guardaLocal = (k, v) => { try { localStorage.setItem(k, v); } catch { /* sin almacenamiento: no pasa nada */ } };
// Un celular de 10 dígitos va con la lada de México; WhatsApp no lo abre sin ella.
const conLada = t => { const n = String(t || '').replace(/\D/g, ''); return n.length === 10 ? `52${n}` : n; };
export const folioTexto = n => `C-${String(n ?? '').padStart(4, '0')}`;
const num = v => { const n = Number(String(v ?? '').replace(/[^\d.]/g, '')); return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0; };
const primerNombre = n => String(n || '').trim().split(/\s+/)[0] || '';

// Una cuenta que usan varias personas no dice quién cobró: el iPad de
// taquilla. Ahí se pregunta una vez por aparato. La cuenta de Presidencia la
// usa una sola persona (Presidencia, 21/10/2026): no se le pregunta.
export function esCuentaCompartida(ctx) {
  return ctx?.role === 'Taquilla' || /^(ipad|taquilla|caja)$/i.test(String(ctx?.display_name || '').trim());
}

let s = null;

function cargaEstilos() {
  if (document.querySelector('link[href^="/v2/cobro/hoja.css"]')) return;
  const l = document.createElement('link');
  l.rel = 'stylesheet'; l.href = '/v2/cobro/hoja.css?v=20261229o';
  document.head.appendChild(l);
}

function asegura() {
  cargaEstilos();
  if (document.getElementById('cobroSheet')) return;
  document.body.insertAdjacentHTML('beforeend', '<div id="cobroBackdrop" class="pres-backdrop hidden"></div><section id="cobroSheet" class="pres-sheet cobro-sheet hidden" role="dialog" aria-modal="true" aria-labelledby="cobroTitle"><div class="pres-grab" aria-hidden="true"></div><div id="cobroBody"></div></section>');
  document.getElementById('cobroBackdrop').addEventListener('click', () => { if (!s?.enviando) cierra(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && s && !s.enviando) cierra(); });
  const b = document.getElementById('cobroBody');
  b.addEventListener('click', alClic);
  b.addEventListener('input', alEscribir);
  b.addEventListener('change', alCambiar);
  b.addEventListener('submit', e => { e.preventDefault(); envia(s?.metodo); });
}

function cierra() {
  const hecho = s?.hecho, fin = s?.alTerminar;
  s = null;
  document.getElementById('cobroSheet')?.classList.add('hidden');
  document.getElementById('cobroBackdrop')?.classList.add('hidden');
  document.body.style.overflow = '';
  if (hecho) aviso(`Cobro registrado · Folio ${folioTexto(hecho.folio)}`);
  if (hecho && fin) fin(hecho);
}
function aviso(t) {
  let el = document.getElementById('cobroToast');
  if (!el) { document.body.insertAdjacentHTML('beforeend', '<div id="cobroToast" class="pres-toast" role="status"></div>'); el = document.getElementById('cobroToast'); }
  el.textContent = t; el.classList.add('visible');
  clearTimeout(aviso.t); aviso.t = setTimeout(() => el.classList.remove('visible'), 3800);
}

// Edad cumplida a hoy; null si no hay fecha.
function edad(fecha) {
  if (!fecha) return null;
  const n = new Date(`${String(fecha).slice(0, 10)}T12:00:00`), h = new Date();
  if (Number.isNaN(n.getTime())) return null;
  let a = h.getFullYear() - n.getFullYear();
  if (h.getMonth() < n.getMonth() || (h.getMonth() === n.getMonth() && h.getDate() < n.getDate())) a--;
  return a;
}
// Las categorías de Costos con su inscripción. Se propone la que corresponde
// a la edad del Tanner; si no se sabe, la primera. Siempre se puede cambiar.
// Ingreso nuevo según el mes de hoy (31/12/2026): enero-junio la de su
// categoría; julio-septiembre y octubre-diciembre la de su temporada.
function inscripciones() {
  const t = aplicaPrecios(TARIFAS, principal()?.col?.prices || null);
  const temp = temporadaInscripcion(Number(hoyLocal().slice(5, 7)), t);
  return (t.categorias || []).filter(c => Number(c.inscripcion) > 0).map(c => {
    const n = String(c.edades || '').match(/\d+/g)?.map(Number) || [];
    return { clave: c.clave, nombre: c.nombre, precio: temp ? temp.monto : Number(c.inscripcion), min: n[0] ?? 0, max: n[1] ?? n[0] ?? 99 };
  });
}
function inscripcionSugerida(nacimiento) {
  const cats = inscripciones(), a = edad(nacimiento);
  if (!cats.length) return null;
  const caben = a == null ? [] : cats.filter(c => a >= c.min && a <= c.max).sort((x, y) => y.min - x.min);
  return caben[0] || cats[0];
}
/* Un solo botón de Inscripción (31/12/2026, Presidencia: "que solamente haya
   un botón de inscripción"). Se reinscribe quien ya estuvo en el club: tiene
   mensualidades de meses anteriores o empezó a pagar antes de este mes. Si no,
   es ingreso nuevo. Siempre se puede cambiar con Nuevo | Reinscripción. */
function esReinscripcion(cuenta) {
  const m = cuenta?.col?.monthly || {}, mes = String(cuenta?.col?.today || hoyLocal()).slice(0, 7);
  const antes = (Array.isArray(m.charged) ? m.charged : []).some(x => String(x).slice(0, 7) < mes);
  return antes || (!!m.start && String(m.start).slice(0, 7) < mes);
}
// Reinscripción de familias actuales: la del tarifario.
const reinscripcionSugerida = () => { const r = Number(aplicaPrecios(TARIFAS, principal()?.col?.prices || null).reinscripcion); return r > 0 ? r : ''; };

// La mensualidad que le toca: la de su ficha y, si aún no tiene, la de Costos
// por su edad (la primera opción de su categoría).
function mensualidadSugerida(cuenta) {
  const fija = Number(cuenta.col?.monthly?.fee);
  if (fija > 0) return fija;
  const t = aplicaPrecios(TARIFAS, principal()?.col?.prices || null), c = inscripcionSugerida(cuenta.nacimiento);
  const cat = (t.categorias || []).find(x => x.clave === c?.clave);
  return Number(cat?.opciones?.[0]?.mensualidad) || 0;
}
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const mesMas = (ym, k) => { const [a, m] = ym.split('-').map(Number), d = new Date(a, m - 1 + k, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
const nombreMes = ym => MESES[Number(ym.slice(5, 7)) - 1] || ym;
// Las mensualidades que todavía no están en su cuenta: este mes (con su
// proporcional si entró este mes) y los dos siguientes, por adelantado.
// Sin el dato de la base (antes de h48) no se ofrecen.
export function mesesSugeridos(cuenta, hoy = hoyLocal()) {
  const m = cuenta?.col?.monthly; if (!m) return [];
  const yaHay = new Set(m.charged || []), base = String(cuenta.col.today || hoy).slice(0, 7), cuota = mensualidadSugerida(cuenta);
  const out = [];
  for (let k = 0; k < 3 && out.length < 2; k++) {
    const ym = mesMas(base, k);
    if (yaHay.has(ym)) continue;
    // Si no tiene fecha de inicio, se toma que entra hoy.
    const inicio = String(m.start || (k === 0 ? (cuenta.col.today || hoy) : '')).slice(0, 10);
    const dia = inicio.slice(0, 7) === ym ? Number(inicio.slice(8, 10)) : 0;
    const semanas = dia && (m.proration || 'weekly_quarters') === 'weekly_quarters' ? (dia <= 7 ? 4 : dia <= 14 ? 3 : dia <= 21 ? 2 : 1) : 4;
    const monto = cuota ? Math.round(cuota * semanas / 4) : null;
    const detalle = semanas < 4 ? `Proporcional: entró el ${dia} · ${semanas} de 4 semanas` : ym === base ? 'Este mes' : 'Por adelantado';
    out.push({ key: `m:${cuenta.id}:${ym}`, kind: 'month', player: cuenta.id, period: `${ym}-01`, sugerido: monto, detalle,
      label: etiqueta(`Mensualidad ${nombreMes(ym)}`, cuenta) });
  }
  return out;
}

const principal = () => s?.cuentas.get(s.playerId);
const variasCuentas = () => s.cuentas.size > 1;
const etiqueta = (label, cuenta) => (variasCuentas() ? `${label} · ${primerNombre(cuenta.nombre)}` : label);

// Lo que se puede tocar de cada Tanner. Los cargos que paga un patrocinador no
// entran: se cobran aparte, con su nombre.
// Un recargo dice por qué está ahí (09/11/2026, h68). Presidencia: "falta el
// concepto de debe mensualidad noviembre"; noviembre ya estaba pagado (el 6,
// el límite era el 5) y sólo quedaba su recargo.
const DIA = d => Number(String(d || '').slice(8, 10));
function porQueRecargo(c) {
  const pa = c?.parent;
  if (c?.type !== 'late_fee' || !pa) return '';
  const mes = c.period ? new Intl.DateTimeFormat('es-MX', { month: 'long' }).format(new Date(`${String(c.period).slice(0, 7)}-15T12:00:00`)) : 'la mensualidad';
  const Mes = mes.charAt(0).toUpperCase() + mes.slice(1);
  if (Number(pa.balance) <= 0.004) return `${Mes} ya está pagada${pa.paidOn ? ` (pagó el ${DIA(pa.paidOn)}, el límite era el ${DIA(pa.due)})` : ''}`;
  // 09/11/2026: "a veces siento que me cobran cosas que no entiendo". Se dice
  // qué pasó: abonó tarde una parte, o no ha pagado y ya pasó el día límite.
  if (pa.paidOn) return `Abonó el ${DIA(pa.paidOn)}, después del día ${DIA(pa.due)}, y quedó saldo`;
  return `${Mes} no se pagó antes del día ${DIA(pa.due)}`;
}
function opcionesDe(cuenta) {
  const col = cuenta.col || {};
  const cargos = (col.charges || []).filter(c => !c.sponsor).map(c => ({ key: `c:${c.id}`, kind: 'charge', id: c.id, player: cuenta.id,
    label: etiqueta(c.label, cuenta), max: Number(c.balance), period: String(c.period || '').slice(0, 7), type: c.type, porque: porQueRecargo(c),
    vale: c.amount != null ? Number(c.amount) : null, abonado: Number(c.paid || 0), abonoEl: c.paidOn || null }));
  const pedidos = col.canOrders ? (col.orders || []).map(o => ({ key: `o:${o.id}`, kind: 'order', id: o.id, player: cuenta.id,
    label: etiqueta(`Uniforme ${o.folio}`, cuenta), max: Number(o.balance) })) : [];
  const reg = !cargos.some(c => c.type === 'registration') && inscripciones().length
    ? [{ key: `reg:${cuenta.id}`, kind: 'registration', player: cuenta.id, nacimiento: cuenta.nacimiento, label: etiqueta('Inscripción', cuenta) }] : [];
  return { cargos, pedidos, reg, meses: mesesSugeridos(cuenta) };
}
function extras() {
  const p = s.playerId;
  return [{ key: 'arb', kind: 'income', category: 'Arbitraje', label: 'Arbitraje', player: p },
          { key: 'reins', kind: 'income', category: 'Reinscripción', label: 'Reinscripción', player: p },
          { key: 'otro', kind: 'income', category: '', label: 'Otro ingreso', player: p },
          { key: 'abono', kind: 'abono', label: 'Abono a cuenta', player: p }];
}
function todasLasOpciones() {
  const out = [];
  for (const c of s.cuentas.values()) { const o = opcionesDe(c); out.push(...o.cargos, ...o.pedidos, ...o.meses, ...o.reg); }
  return [...out, ...extras()];
}

function agrega(o) {
  if (s.sel.has(o.key)) return;
  const item = { ...o };
  if (o.kind === 'charge' || o.kind === 'order') item.amount = o.max;
  else if (o.kind === 'month') item.amount = o.sugerido ?? '';
  else if (o.kind === 'registration') { const c = inscripcionSugerida(o.nacimiento); item.cat = c?.clave || ''; item.total = c?.precio || ''; item.amount = c?.precio || ''; }
  else if (o.key === 'reins') item.amount = reinscripcionSugerida();
  else item.amount = '';
  s.sel.set(o.key, item);
}

function total() { let t = 0; for (const i of s.sel.values()) t += num(i.amount); return Math.round(t * 100) / 100; }
const nombres = () => [...s.cuentas.values()].map(c => c.nombre).join(' y ');

function pinta() {
  const b = document.getElementById('cobroBody'); if (!b || !s) return;
  const cab = (t, sub) => `<header class="pres-head cobro-head">${caraHtml()}<div><h2 id="cobroTitle">${esc(t)}</h2><p>${esc(sub)}</p></div><button type="button" class="pres-close" data-cobro-cerrar aria-label="Cerrar">×</button></header>`;
  if (s.cargando) { b.innerHTML = `${cab('Cobrar', s.nombre)}<p class="pres-nota">Cargando lo que debe…</p>`; return; }
  if (s.fallo) { b.innerHTML = `${cab('Cobrar', s.nombre)}<div class="pres-error" role="alert">${esc(s.fallo)}</div>`; return; }
  if (s.hecho) { b.innerHTML = cab('Cobro registrado', nombres()) + hechoHtml(); return; }
  const lineas = [...s.sel.values()];
  const t = total();
  const err = s.error ? `<div class="pres-error" role="alert">${esc(s.error)}</div>` : '';
  const info = s.info ? `<p class="cobro-info" role="status">${esc(s.info)}</p>` : '';
  // Cobro por familia (h128): los hermanos van juntos; cada uno se quita con un toque.
  const familia = variasCuentas() ? `<div class="cobro-familia" role="group" aria-label="Familia en este cobro"><span>Cobro de la familia · ${money.format(t)}</span>
      ${[...s.cuentas.values()].map(c => c.id === s.playerId ? `<b class="cobro-familia-chip">${esc(primerNombre(c.nombre))}</b>`
        : `<button type="button" class="cobro-familia-chip" data-sin-hermano="${esc(c.id)}" aria-label="Quitar a ${esc(primerNombre(c.nombre))} de este cobro">${esc(primerNombre(c.nombre))} <i aria-hidden="true">×</i></button>`).join('')}</div>` : '';
  const lista = lineas.length ? familia + porMes(lineas)
    : `<p class="cobro-vacio">${debeAlgo() ? 'Toca Agregar y elige qué paga.' : 'No debe nada. Agrega la mensualidad, la inscripción o lo que vaya a pagar.'}</p>`;
  b.innerHTML = `${cab('Cobrar', nombres())}<form class="pres-form cobro-form" novalidate>
    ${quienHtml()}${fechaHtml()}
    <section class="cobro-bloque" aria-label="Lo que paga"><span class="cobro-titulo">Va en este cobro</span>${info}${lista}
      <button type="button" class="cobro-agregar" data-agregar aria-expanded="${!!s.panel}"><i aria-hidden="true">+</i> ${lineas.length ? 'Agregar otro concepto' : 'Agregar qué paga'}</button>
      ${s.panel ? panelHtml() : ''}</section>
    <div class="cobro-total"><span>Total${desglose()}</span><strong id="cobroTotal">${money.format(t)}</strong></div>
    ${pagoHtml(t)}
    ${err}${botonHtml(t)}
  </form>`;
}
/* La cara del Tanner (09/11/2026). Presidencia: "que salga una miniatura de
   la cara del Tanner que está pagando... que te lo enseñen: sí, sí es". Se
   pinta con iniciales y la foto entra encima cuando llega; tocarla la abre
   grande. Fotos de menores: URL firmada de una hora, como en todo TannerOS. */
const iniciales = n => String(n || 'T').trim().split(/\s+/).filter(Boolean).slice(0, 2).map(x => x[0]).join('').toUpperCase() || 'T';
function caraHtml() {
  const f = s?.cara;
  return `<button type="button" class="cobro-cara" data-cobro-cara aria-label="Ver la foto de ${esc(s?.nombre || 'este Tanner')}"${f?.thumb ? '' : ' disabled'}>
    ${f?.thumb ? `<img src="${esc(f.thumb)}" alt="">` : `<b aria-hidden="true">${esc(iniciales(s?.nombre))}</b>`}</button>`;
}
async function cargaCara(yo, foto) {
  let f = foto;
  // Si la pantalla que abrió la hoja no dice nada de la foto (foto = null),
  // se pide su ficha: la misma que ve quien cobra en el estado de cuenta. Si
  // la pantalla la mandó vacía, es que no tiene foto: no se vuelve a pedir.
  if (f == null) {
    try { const st = await yo.rpc('v2_player_account_statement', { organization_id: yo.org, player_id: yo.playerId });
      const p = st?.player || {}; f = { bucket: p.photo_bucket, path: p.photo_path, thumbPath: p.photo_thumb_path }; } catch { return; }
  }
  const bucket = f?.bucket || 'tanneros-private', chica = f?.thumbPath || f?.path;
  if (!chica || s !== yo) return;
  let url = ''; try { url = await getSignedPhotoUrl(supabase, bucket, chica) || ''; } catch { url = ''; }
  if (!url || s !== yo) return;
  yo.cara = { thumb: url, bucket, path: f.path || chica };
  const vieja = document.querySelector('#cobroBody .cobro-cara');
  if (vieja) vieja.outerHTML = caraHtml();
}
async function abreCara() {
  const f = s?.cara; if (!f) return;
  let url = f.thumb;
  if (f.path) { try { url = await getSignedPhotoUrl(supabase, f.bucket, f.path) || url; } catch { /* se queda la miniatura */ } }
  document.getElementById('cobroCaraGrande')?.remove();
  document.body.insertAdjacentHTML('beforeend', `<div id="cobroCaraGrande" class="cobro-cara-grande" role="dialog" aria-modal="true" aria-label="Foto de ${esc(s?.nombre || 'Tanner')}">
    <img src="${esc(url)}" alt="Foto de ${esc(s?.nombre || 'Tanner')}"><p>${esc(s?.nombre || '')}</p><button type="button" aria-label="Cerrar foto">×</button></div>`);
  const g = document.getElementById('cobroCaraGrande');
  g.addEventListener('click', () => g.remove());
}

// "Total · mensualidades $900 + recargos $200": un recargo nunca se cuela
// sin que se vea cuánto es del total.
function desglose() {
  let rec = 0, resto = 0;
  for (const i of s.sel.values()) { if (i.type === 'late_fee') rec += num(i.amount); else resto += num(i.amount); }
  return rec > 0 && resto > 0 ? `<small class="cobro-desglose">${money.format(resto)} + ${money.format(rec)} de recargo${rec > 100.004 ? 's' : ''}</small>` : '';
}
/* Agrupado por mes (09/11/2026). Presidencia: "agrupar por mes". Octubre con
   su recargo, noviembre con el suyo, y cada mes con lo que suma. Lo que no es
   de un mes (uniforme, arbitraje, inscripción) va al final en "Otros". Con un
   solo grupo no se pone encabezado: no hace falta. */
const MESES_LARGOS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
function porMes(lineas) {
  const grupos = new Map();
  for (const i of lineas) {
    const k = ['charge', 'month'].includes(i.kind) && i.period ? String(i.period).slice(0, 7) : 'zz';
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(i);
  }
  const llaves = [...grupos.keys()].sort();
  if (llaves.length === 1) return `<ul class="cobro-va">${lineas.map(lineaHtml).join('')}</ul>`;
  return llaves.map(k => {
    const items = grupos.get(k), suma = items.reduce((t, i) => t + num(i.amount), 0);
    const anio = k.slice(0, 4), mes = MESES_LARGOS[Number(k.slice(5, 7)) - 1] || '';
    const titulo = k === 'zz' ? 'Otros' : `${mes.charAt(0).toUpperCase()}${mes.slice(1)}${anio !== hoyLocal().slice(0, 4) ? ` ${anio}` : ''}`;
    return `<div class="cobro-mes" data-mes="${esc(k)}"><p class="cobro-mes-tit"><span>${esc(titulo)}</span><b>${money.format(Math.round(suma * 100) / 100)}</b></p>
      <ul class="cobro-va">${items.map(lineaHtml).join('')}</ul></div>`;
  }).join('');
}
const debeAlgo = () => [...s.cuentas.values()].some(c => { const o = opcionesDe(c); return o.cargos.length || o.pedidos.length; });

// "+ Agregar": todo lo que se puede cobrar, en el orden en que se piensa.
// Lo que ya va en el cobro no se repite aquí.
function panelHtml() {
  const libre = o => !s.sel.has(o.key);
  const fila = (o, monto, detalle = '') => `<button type="button" class="cobro-op" data-chip="${esc(o.key)}"><span><strong>${esc(o.label)}</strong>${detalle ? `<small>${esc(detalle)}</small>` : ''}</span>${monto != null && monto !== '' ? `<b>${money.format(monto)}</b>` : '<i aria-hidden="true">›</i>'}</button>`;
  const grupo = (titulo, filas) => filas.length ? `<div class="cobro-grupo"><span class="cobro-grupo-tit">${esc(titulo)}</span>${filas.join('')}</div>` : '';
  const cuentas = [...s.cuentas.values()].map(c => ({ c, o: opcionesDe(c) }));
  const quien = c => (variasCuentas() ? ` · ${primerNombre(c.nombre)}` : '');
  const debe = cuentas.flatMap(({ c, o }) => [...o.cargos, ...o.pedidos].filter(libre).map(x => fila(x, x.max, x.kind === 'order' ? 'Uniforme pendiente' : x.porque ? `${x.porque}${quien(c)}` : `Debe${quien(c)}`)));
  const meses = cuentas.flatMap(({ o }) => o.meses.filter(libre).map(x => fila(x, x.sugerido, x.detalle)));
  const otros = [
    ...cuentas.flatMap(({ o }) => o.reg.filter(libre).map(x => fila(x, inscripcionSugerida(x.nacimiento)?.precio, 'Se carga y se paga hoy'))),
    ...extras().filter(libre).map(x => fila(x, null, x.kind === 'abono' ? 'Queda a favor para lo que siga' : x.key === 'arb' ? 'Partido o torneo' : x.key === 'reins' ? 'Vuelve este ciclo' : 'Torneo, curso, renta…'))
  ];
  const hermanos = (s.familia || []).filter(h => !s.cuentas.has(h.id)).map(h => `<button type="button" class="cobro-op" data-hermano="${esc(h.id)}"><span><strong>${esc(h.name)}</strong><small>Agregar a su hermano al mismo cobro</small></span>${Number(h.balance) > 0 ? `<b>${money.format(Number(h.balance))}</b>` : '<i aria-hidden="true">+</i>'}</button>`);
  return `<div class="cobro-panel" role="group" aria-label="Agregar al cobro">
    ${grupo('Lo que debe', debe)}${grupo('Mensualidades', meses)}${grupo('Otros conceptos', otros)}${grupo('Hermanos', hermanos)}
    <button type="button" class="cobro-link cobro-panel-cierra" data-agregar>Cerrar</button></div>`;
}

// Quién cobra. Con cuenta personal es el usuario y no se pregunta; con una
// cuenta compartida se elige una vez y el aparato lo recuerda.
function quienHtml() {
  if (!s.compartida) return '';
  if (s.quien && !s.cambiaQuien) return `<p class="cobro-cobra">Cobra <b>${esc(s.quien)}</b> <button type="button" class="cobro-link" data-cambia-quien>Cambiar</button></p>`;
  let vistos = [];
  try { vistos = JSON.parse(leeLocal(NOMBRES) || '[]'); } catch { vistos = []; }
  // Sólo los nombres que ya se eligieron en este aparato. Los del historial
  // tecleado traían basura ("Pago en Transferencia", "Michel" y "Michel
  // Enriquez" como dos personas): era el error que esto vino a quitar.
  const lista = [...new Set(vistos)].filter(Boolean).slice(0, 8);
  return `<div class="cobro-bloque cobro-quien"><span class="cobro-titulo">¿Quién está cobrando? <small>esta cuenta la usan varias personas</small></span>
    ${lista.length ? `<div class="cobro-chips">${lista.map(n => `<button type="button" class="cobro-chip" data-quien="${esc(n)}">${esc(n)}</button>`).join('')}</div>` : ''}
    <div class="cobro-quien-fila"><input type="text" id="cobroQuienNuevo" maxlength="60" autocomplete="off" placeholder="Tu nombre"><button type="button" class="cobro-listo" data-quien-listo>Listo</button></div></div>`;
}

function lineaHtml(i) {
  const monto = () => `<span class="cobro-peso"><input type="text" inputmode="decimal" data-monto="${esc(i.key)}" value="${esc(String(i.amount ?? ''))}" placeholder="0" aria-label="Monto de ${esc(i.label)}"></span>`;
  const quita = `<button type="button" class="cobro-quita" data-quita="${esc(i.key)}" aria-label="Quitar ${esc(i.label)}"><span aria-hidden="true"></span></button>`;
  // El recargo se resalta (no es un cargo normal, para que se note de un
  // vistazo que es un extra por pago tarde y no un error de captura).
  const esRecargo = i.type === 'late_fee';
  const renglon = (titulo, nota, abajo = '') => `<li class="cobro-linea${esRecargo ? ' cobro-linea--recargo' : ''}" data-linea="${esc(i.key)}">${quita}
    <div class="cobro-linea-txt"><strong>${esc(titulo)}</strong>${esRecargo ? '<span class="cobro-tag-recargo">Cargo extra por atraso</span>' : ''}${nota ? `<small class="cobro-nota">${nota}</small>` : ''}</div>${monto()}${abajo ? `<div class="cobro-linea-mas">${abajo}</div>` : ''}</li>`;
  // Nuevo | Reinscripción: sólo si no debe ya un cargo de inscripción.
  const tipoInsc = (i.kind === 'registration' || i.key === 'reins') && opcionesDe(principal()).reg.length
    ? `<div class="pres-seg cobro-seg2" role="radiogroup" aria-label="Tipo de inscripción">
        <button type="button" role="radio" aria-checked="${i.kind === 'registration'}" data-tipoinsc="nuevo" data-de="${esc(i.key)}">Nuevo</button>
        <button type="button" role="radio" aria-checked="${i.key === 'reins'}" data-tipoinsc="reins" data-de="${esc(i.key)}">Reinscripción</button></div>` : '';
  if (i.key === 'reins') return renglon('Reinscripción', 'Ya estuvo en el club', tipoInsc);
  if (i.kind === 'registration') {
    const cats = inscripciones();
    const elige = cats.length > 1 ? `<div class="cobro-mini">${cats.map(c => `<button type="button" data-cat="${esc(c.clave)}" data-reg="${esc(i.key)}" aria-pressed="${i.cat === c.clave}">${esc(c.nombre)} ${money.format(c.precio)}</button>`).join('')}</div>` : '';
    const abono = num(i.amount) > 0 && num(i.total) > num(i.amount) ? `Queda a deber ${money.format(num(i.total) - num(i.amount))} de inscripción.` : 'Paga completa';
    return renglon(i.label, esc(abono), `${tipoInsc}${elige}<label class="cobro-precio">Precio de la inscripción<span class="cobro-peso"><input type="text" inputmode="decimal" data-total="${esc(i.key)}" value="${esc(String(i.total ?? ''))}" placeholder="0"></span></label>`);
  }
  if (i.kind === 'income' && i.key === 'otro') {
    const opts = ['', ...OTROS].map(c => `<option value="${esc(c)}"${c === i.category ? ' selected' : ''}>${c ? esc(c) : 'Elige…'}</option>`).join('');
    return renglon('Otro ingreso', '', `<div class="cobro-dos"><label>Categoría<select data-categoria="otro">${opts}</select></label>
      <label><span>Concepto <span class="cobro-opt">· opcional</span></span><input type="text" data-concepto="otro" maxlength="80" value="${esc(i.concept || '')}" placeholder="Ej. Torneo de Navidad"></label></div>`);
  }
  // Paga de más: lo que pasa de lo que debe queda a favor o es otro concepto.
  if (i.max != null) i.sobraPintado = num(i.amount) > i.max + 0.004;
  if (i.max != null && num(i.amount) > i.max + 0.004) {
    const extra = Math.round((num(i.amount) - i.max) * 100) / 100, va = i.extra || 'favor';
    const opts = ['', ...OTROS, 'Inscripción'].map(c => `<option value="${esc(c)}"${c === (i.extraCat || '') ? ' selected' : ''}>${c ? esc(c) : 'Elige…'}</option>`).join('');
    return renglon(i.label, `Debe ${money.format(i.max)} · <b>${money.format(extra)} de más</b>`,
      `<div class="cobro-extra"><span>Los ${money.format(extra)} de más:</span>
        <div class="pres-seg cobro-seg2" role="radiogroup" aria-label="A dónde van los de más">
          <button type="button" role="radio" aria-checked="${va === 'favor'}" data-extra="favor" data-linea2="${esc(i.key)}">Quedan a favor</button>
          <button type="button" role="radio" aria-checked="${va === 'otro'}" data-extra="otro" data-linea2="${esc(i.key)}">Otro concepto</button></div>
        ${va === 'otro' ? `<div class="cobro-dos"><label>Categoría<select data-extracat="${esc(i.key)}">${opts}</select></label>
          <label><span>Concepto <span class="cobro-opt">· opcional</span></span><input type="text" data-extraconcepto="${esc(i.key)}" maxlength="80" value="${esc(i.extraConcept || '')}" placeholder="Ej. Torneo de Navidad"></label></div>`
          : '<small class="cobro-nota">Se usan solos en lo próximo que deba (la siguiente mensualidad).</small>'}</div>`);
  }
  // El monto ya se ve en la caja: repetir "Debe $X" cuando paga completo sólo
  // estorba. Se avisa nada más cuando deja algo pendiente.
  const nota = i.max != null ? (num(i.amount) > 0 && num(i.amount) < i.max ? `Queda a deber ${money.format(i.max - num(i.amount))}` : '')
    : i.kind === 'month' ? esc(i.detalle || '') : i.kind === 'abono' ? 'Se aplica a lo más antiguo; si sobra, queda a favor.' : '';
  return renglon(i.label, nota || (i.porque ? esc(i.porque) : '') || yaAbono(i));
}
// 09/11/2026 (h79): una mensualidad a medio pagar dice de cuánto era y cuánto
// ya se abonó; así $350 junto a $550 no parece otro precio.
const diaMes = f => new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short' }).format(new Date(`${String(f).slice(0, 10)}T12:00:00`)).replace('.', '');
function yaAbono(i) {
  if (i.kind !== 'charge' || !(i.abonado > 0.004) || !(i.vale > i.max + 0.004)) return '';
  return `De ${money.format(i.vale)} · ya abonó ${money.format(i.abonado)}${i.abonoEl ? ` el ${esc(diaMes(i.abonoEl))}` : ''}`;
}

// La fecha del pago, a la vista: "Pagó hoy". Si se cambia a un día anterior,
// se avisa que el recargo se quita solo cuando el mes quedó a tiempo.
function fechaHtml() {
  const hoy = hoyLocal(), atrasada = s.fecha && s.fecha < hoy;
  const bonita = s.fecha === hoy ? 'Hoy' : new Intl.DateTimeFormat('es-MX', { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(`${s.fecha}T12:00:00`));
  return `<div class="cobro-fecha"><label for="cobroFecha"><span>Pagó</span><b>${esc(bonita)}</b><input id="cobroFecha" type="date" value="${esc(s.fecha)}" max="${hoy}" aria-label="Fecha en que pagó"></label>
    ${atrasada ? '<small>Si con esa fecha el mes quedó pagado a tiempo, el recargo se quita solo.</small>' : '<small>¿Pagó otro día? Toca la fecha.</small>'}</div>`;
}

/* Cómo paga, estilo Ajustes del iPhone (08/11/2026). Presidencia: "menos
   botones y que se vea más Apple". Un selector de método, un solo botón
   "Cobrar" y lo raro (dos formas, referencia, nota) en renglones de una
   lista agrupada, no en ligas subrayadas. */
function pagoHtml(t) {
  const seg = `<div class="pres-seg cobro-metodos" role="radiogroup" aria-label="Cómo paga">${METODOS.map(([v, l]) => `<button type="button" role="radio" aria-checked="${s.metodo === v}" data-metodo="${v}">${l}</button>`).join('')}</div>`;
  let dos = '';
  if (s.dos) {
    const m1 = num(s.monto1), resto = Math.max(0, Math.round((t - m1) * 100) / 100);
    const otros = METODOS.filter(([v]) => v !== s.metodo);
    dos = `<div class="cobro-fila cobro-fila--sub"><span>${esc(nombreMetodo(s.metodo))}</span><span class="cobro-peso"><input type="text" inputmode="decimal" id="cobroMonto1" value="${esc(s.monto1)}" placeholder="0" aria-label="Cuánto en ${esc(nombreMetodo(s.metodo).toLowerCase())}"></span></div>
      <div class="cobro-fila cobro-fila--sub"><span class="cobro-mini" role="radiogroup" aria-label="Segunda forma de pago">${otros.map(([v, l]) => `<button type="button" role="radio" data-metodo2="${v}" aria-pressed="${v === s.metodo2}">${l}</button>`).join('')}</span><b class="cobro-forma-resto" id="cobroResto">${money.format(resto)}</b></div>`;
  }
  const resumen = [s.ref.trim() && 'Referencia', s.obs.trim() && 'Nota'].filter(Boolean).join(' y ');
  const detalle = s.mas ? `<div class="cobro-fila cobro-fila--campo"><input id="cobroRef" type="text" maxlength="80" value="${esc(s.ref)}" placeholder="Referencia (folio SPEI, últimos 4)" aria-label="Referencia"></div>
      <div class="cobro-fila cobro-fila--campo"><input id="cobroObs" type="text" maxlength="300" placeholder="Nota (pagó la abuela…)" value="${esc(s.obs)}" aria-label="Nota"></div>` : '';
  return `<section class="cobro-como" aria-label="Cómo paga">${seg}
    <div class="cobro-lista">
      <button type="button" class="cobro-fila cobro-switch" data-dos role="switch" aria-checked="${!!s.dos}"><span>Pagó con dos formas</span><i aria-hidden="true"></i></button>${dos}
      <button type="button" class="cobro-fila" data-mas aria-expanded="${!!s.mas}"><span>Referencia y nota</span><span class="cobro-fila-valor">${esc(resumen || 'Opcional')}<span class="cobro-chev" aria-hidden="true">›</span></span></button>${detalle}
    </div></section>`;
}

// Un solo botón, grande, que dice cuánto y cómo.
function botonHtml(t) {
  const dis = t > 0 && !s.enviando ? '' : ' disabled';
  const como = s.dos ? 'en dos formas' : `en ${nombreMetodo(s.metodo).toLowerCase()}`;
  return `<button type="submit" class="pres-primary cobro-cobrar" id="cobroEnviar"${dis}>${s.enviando ? 'Un momento…' : t > 0 ? `Cobrar ${money.format(t)} <small>${esc(como)}</small>` : 'Elige qué paga'}</button>`;
}

function hechoHtml() {
  const h = s.hecho;
  const partes = h.lineas.map(l => `<li><span>${esc(l.label)}</span><b>${money.format(l.amount)}</b></li>`).join('');
  const metodos = h.metodos.map(m => `${nombreMetodo(m.method)} ${money.format(m.amount)}`).join(' + ');
  return `<div class="cobro-hecho"><div class="cobro-palomita" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></div>
    <strong>${money.format(h.total)}</strong><span>Folio ${esc(folioTexto(h.folio))} · ${esc(metodos)}${h.quien ? ` · cobró ${esc(h.quien)}` : ''}</span>
    <ul class="cobro-recibo">${partes}</ul>${h.recargos ? `<p class="cobro-recargo-quitado">Se quitó el recargo de ${money.format(h.recargos)}: con esa fecha pagó a tiempo.</p>` : ''}
    <div class="cobro-recibo-pdf" role="group" aria-label="Recibo en PDF">
      ${s.telefono ? `<button type="button" class="pres-primary cobro-wa" data-recibo="familia">Enviar a la familia por WhatsApp</button>
      <button type="button" class="cobro-recibo-btn" data-recibo="enviar">Compartir PDF</button>` : `<button type="button" class="pres-primary cobro-wa" data-recibo="enviar">Enviar recibo por WhatsApp</button>`}
      <button type="button" class="cobro-recibo-btn" data-recibo="ver">Ver recibo</button>
      <button type="button" class="cobro-recibo-btn" data-recibo="descargar">Descargar recibo</button></div>
    <p class="cobro-recibo-msg" id="cobroReciboMsg" role="status" aria-live="polite">${esc(s.reciboMsg || '')}</p>
    <button type="button" class="cobro-listo" data-cobro-cerrar>Listo</button></div>`;
}

/* El recibo en PDF (13/11/2026): verlo, descargarlo o mandarlo por WhatsApp.
   En el teléfono, "Enviar" abre la hoja de compartir con el PDF adjunto
   (WhatsApp sale ahí). En la compu no se puede adjuntar solo: se descarga y se
   abre el chat con el mensaje listo, para arrastrarlo. */
/* Recibo al número registrado (02/12/2026, opción D). Presidencia: "no lo
   envía al número de nadie; que se envíe al número registrado". WhatsApp no
   deja abrir el chat de un número con un archivo adjunto, así que el chat de
   la familia se abre con el desglose y la liga a su portal, donde ya está el
   recibo en PDF (Movimientos · Ver recibo). Un toque: Enviar. */
export function reciboParaFamilia(origen = (typeof location !== 'undefined' ? location.origin : '')) {
  const base = reciboTexto(); if (!base) return '';
  return `${base}\n\nTu recibo en PDF está en tu portal, en Movimientos: ${origen}/familias`;
}
async function recibo(que) {
  if (que === 'familia') {
    if (!s?.hecho || !s.telefono) return;
    window.open(`https://wa.me/${conLada(s.telefono)}?text=${encodeURIComponent(reciboParaFamilia())}`, '_blank');
    s.reciboMsg = 'Se abrió el chat de la familia con el mensaje listo: sólo dale Enviar.';
    const e = document.getElementById('cobroReciboMsg'); if (e) e.textContent = s.reciboMsg;
    return;
  }
  const yo = s, h = s.hecho; if (!h || s.reciboOcupado) return;
  const dice = t => { if (s === yo) { s.reciboMsg = t; const e = document.getElementById('cobroReciboMsg'); if (e) e.textContent = t; } };
  s.reciboOcupado = true; dice('Preparando el recibo…');
  // La ventana se abre en el mismo toque: si se abre después de armar el PDF,
  // el navegador la bloquea por no venir de un gesto.
  const puedeAdjuntar = (() => { try { return !!navigator.canShare && navigator.canShare({ files: [new File(['%PDF'], 'r.pdf', { type: 'application/pdf' })] }); } catch { return false; } })();
  const ventana = que === 'ver' || (que === 'enviar' && !puedeAdjuntar) ? window.open('', '_blank') : null;
  try {
    const { datosDeRecibo, reciboPdf, nombreDelRecibo, marcaDelClub } = await import('/v2/cobro/recibo-pdf.js?v=20261113a');
    const marca = await marcaDelClub();
    const datos = datosDeRecibo({ club: s.club || marca.nombre, folio: folioTexto(h.folio), fecha: h.fecha, tanners: [...s.cuentas.values()].map(c => c.nombre),
      lineas: h.lineas, metodos: h.metodos, total: h.total, cobro: h.quien, referencia: s.ref });
    const doc = await reciboPdf(datos, { marca }), nombre = nombreDelRecibo(datos);
    if (que === 'ver') {
      const url = URL.createObjectURL(doc.output('blob'));
      setTimeout(() => URL.revokeObjectURL(url), 120000);
      if (ventana) { ventana.location.href = url; dice(''); }
      else { const { descargaPdf } = await import('/v2/produccion/pdf.js'); descargaPdf(doc, nombre); dice('El navegador no dejó abrirlo: se descargó.'); }
    } else if (que === 'descargar') {
      const { descargaPdf } = await import('/v2/produccion/pdf.js');
      descargaPdf(doc, nombre); dice('Recibo descargado.');
    } else {
      const archivo = new File([doc.output('blob')], nombre, { type: 'application/pdf' });
      if (puedeAdjuntar) {
        try { await navigator.share({ files: [archivo], title: nombre, text: reciboTexto() }); dice('Recibo compartido.'); }
        catch (e) { dice(e?.name === 'AbortError' ? '' : 'No se pudo compartir. Usa Descargar recibo.'); }
      } else {
        const { descargaPdf } = await import('/v2/produccion/pdf.js');
        descargaPdf(doc, nombre);
        const chat = `https://wa.me/${s.telefono ? conLada(s.telefono) : ''}?text=${encodeURIComponent(reciboTexto())}`;
        if (ventana) ventana.location.href = chat;
        dice(ventana ? 'El recibo se descargó: adjúntalo en el chat de WhatsApp que se abrió.' : 'El recibo se descargó: mándalo por WhatsApp.');
      }
    }
  } catch (e) { console.warn('recibo', e); try { ventana?.close(); } catch { /* ya no está */ } dice('No se pudo armar el recibo. Intenta de nuevo.'); }
  finally { if (s === yo) s.reciboOcupado = false; }
}

export function reciboTexto() {
  const h = s?.hecho; if (!h) return '';
  const lineas = h.lineas.map(l => `• ${l.label}: ${money.format(l.amount)}`).join('\n');
  const metodos = h.metodos.map(m => `${nombreMetodo(m.method)} ${money.format(m.amount)}`).join(' + ');
  return `Hola, recibimos el pago de ${nombres()}. ¡Gracias!\n\n${lineas}\nTotal: ${money.format(h.total)} (${metodos})\nFolio ${folioTexto(h.folio)} · ${h.fecha}`;
}

function eligeQuien(nombre) {
  const n = String(nombre || '').trim(); if (!n) return;
  s.quien = n; s.cambiaQuien = false;
  guardaLocal(QUIEN, n);
  let vistos = [];
  try { vistos = JSON.parse(leeLocal(NOMBRES) || '[]'); } catch { vistos = []; }
  guardaLocal(NOMBRES, JSON.stringify([n, ...vistos.filter(x => x !== n)].slice(0, 8)));
  s.error = ''; pinta();
}

async function sumaHermano(id) {
  const h = (s.familia || []).find(x => x.id === id); if (!h || s.cuentas.has(id)) return;
  const yo = s;
  s.cuentas.set(id, { id, nombre: h.name, nacimiento: h.birthDate, col: null });
  pinta();
  let col = null;
  try { col = await s.rpc('v2_player_collection', { organization_id: s.org, player_id: id }); } catch { col = null; }
  if (s !== yo) return;
  if (!col) { s.cuentas.delete(id); s.error = `No pudimos cargar la cuenta de ${primerNombre(h.name)}.`; pinta(); return; }
  s.cuentas.get(id).col = col;
  for (const c of opcionesDe(s.cuentas.get(id)).cargos) agrega(c);
  pinta();
}

function alClic(e) {
  /* 23/12/2026, Presidencia: "no puedo darle click a la fecha para cambiar el
     día de pago". El campo de fecha va invisible encima del renglón; en Chrome
     de computadora un clic en él no abre el calendario (sólo en el iPhone), y
     aquí se saltaba justo cuando el clic caía en el campo. Ahora se abre con
     cualquier clic en el renglón. */
  if (e.target.closest?.('.cobro-fecha label')) { try { document.getElementById('cobroFecha')?.showPicker?.(); } catch { /* el navegador abre el suyo */ } }
  const t = e.target.closest('button,a'); if (!t || !s) return;
  if (t.matches('[data-cobro-cerrar]')) { if (!s.enviando) cierra(); return; }
  if (t.dataset.recibo) { recibo(t.dataset.recibo); return; }
  if (t.closest('[data-cobro-cara]')) { abreCara(); return; }
  if (s.enviando) return;
  if (t.hasAttribute('data-agregar')) { s.panel = !s.panel; pinta(); if (s.panel) document.querySelector('#cobroBody .cobro-panel button')?.focus(); return; }
  if (t.dataset.chip) {
    const o = todasLasOpciones().find(x => x.key === t.dataset.chip); if (!o) return;
    if (s.sel.has(o.key)) s.sel.delete(o.key); else agrega(o);
    s.error = ''; s.panel = false; pinta();
    // Lo que no trae monto se escribe de una vez.
    const i = s.sel.get(o.key);
    if (i && !(num(i.amount) > 0)) document.querySelector(`[data-linea="${CSS.escape(o.key)}"] [data-monto]`)?.focus();
  } else if (t.dataset.hermano) { s.panel = false; sumaHermano(t.dataset.hermano); }
  else if (t.dataset.quita) { s.sel.delete(t.dataset.quita); pinta(); }
  else if (t.dataset.sinHermano) {
    const id = t.dataset.sinHermano;
    for (const [k, i] of [...s.sel]) if (i.player === id) s.sel.delete(k);
    s.cuentas.delete(id); pinta();
  }
  else if (t.dataset.cat) {
    const c = inscripciones().find(x => x.clave === t.dataset.cat), i = s.sel.get(t.dataset.reg);
    if (c && i) { i.cat = c.clave; i.total = c.precio; i.amount = c.precio; pinta(); }
  } else if (t.dataset.tipoinsc) {
    const de = s.sel.get(t.dataset.de);
    const otro = t.dataset.tipoinsc === 'reins' ? extras().find(x => x.key === 'reins') : opcionesDe(principal()).reg[0];
    if (de && otro && de.key !== otro.key) { s.sel.delete(de.key); agrega(otro); pinta(); }
  } else if (t.dataset.metodo) {
    s.metodo = t.dataset.metodo;
    if (s.metodo2 === s.metodo) s.metodo2 = METODOS.find(([v]) => v !== s.metodo)[0];
    pinta();
  } else if (t.dataset.metodo2) { s.metodo2 = t.dataset.metodo2; pinta(); }
  else if (t.hasAttribute('data-dos')) { s.dos = !s.dos; pinta(); }
  else if (t.dataset.extra) { const i = s.sel.get(t.dataset.linea2); if (i) { i.extra = t.dataset.extra; pinta(); } }
  else if (t.hasAttribute('data-mas')) { s.mas = !s.mas; pinta(); }
  else if (t.dataset.quien) eligeQuien(t.dataset.quien);
  else if (t.hasAttribute('data-quien-listo')) eligeQuien(document.getElementById('cobroQuienNuevo')?.value);
  else if (t.hasAttribute('data-cambia-quien')) { s.cambiaQuien = true; pinta(); }
}

function alEscribir(e) {
  const x = e.target; if (!s) return;
  if (x.dataset.monto) { const i = s.sel.get(x.dataset.monto); if (i) i.amount = x.value; }
  else if (x.dataset.total) { const i = s.sel.get(x.dataset.total); if (i) { i.total = x.value; i.cat = ''; } }
  else if (x.dataset.concepto) { const i = s.sel.get('otro'); if (i) i.concept = x.value; }
  else if (x.dataset.extraconcepto) { const i = s.sel.get(x.dataset.extraconcepto); if (i) i.extraConcept = x.value; return; }
  else if (x.id === 'cobroMonto1') s.monto1 = x.value;
  else if (x.id === 'cobroRef') s.ref = x.value;
  else if (x.id === 'cobroObs') s.obs = x.value;
  else if (x.id === 'cobroFecha') s.fecha = x.value;
  else return;
  recalcula();
}
function alCambiar(e) {
  const x = e.target; if (!s) return;
  if (x.dataset.categoria) {
    const i = s.sel.get('otro'); if (!i) return;
    i.category = x.value;
    const cuenta = s.cuentas.get(i.player) || principal();
    const m = x.value === 'Mensualidad' && cuenta ? mensualidadDe(opcionesDe(cuenta), new Set(s.sel.keys())) : null;
    if (m) {
      const escrito = num(i.amount);
      s.sel.delete('otro'); agrega(m);
      const nueva = s.sel.get(m.key);
      if (escrito > 0) nueva.amount = m.kind === 'charge' ? Math.min(escrito, m.max) : escrito;
      const sobra = m.kind === 'charge' && escrito > m.max + 0.004;
      s.info = `Se cobra como ${m.label}${m.kind === 'charge' ? ', para que se descuente de lo que debe' : ''}.${sobra ? ` Debía ${money.format(m.max)}: agrega el resto como otro concepto.` : ''}`;
      pinta();
    }
  }
  else if (x.dataset.extracat) { const i = s.sel.get(x.dataset.extracat); if (i) i.extraCat = x.value; }
  else if (x.id === 'cobroMetodo2') s.metodo2 = x.value;
  else if (x.id === 'cobroFecha') { s.fecha = x.value || hoyLocal(); pinta(); }
  // Al salir de un monto se vuelve a pintar: si pasa de lo que debe, aparece
  // a dónde van los de más.
  // Sólo si cambia de lado: repintar siempre se come el siguiente toque.
  else if (x.dataset.monto) { const i = s.sel.get(x.dataset.monto); if (i && i.max != null && (num(i.amount) > i.max + 0.004) !== !!i.sobraPintado) pinta(); }
}
// Al teclear no se repinta la hoja (se perdería el cursor): sólo las cifras.
function recalcula() {
  const t = total();
  // El aviso de error era de lo que estaba escrito antes: al corregir se va.
  if (s.error) { s.error = ''; document.querySelector('#cobroBody .pres-error')?.remove(); }
  const el = document.getElementById('cobroTotal'); if (el) el.textContent = money.format(t);
  const ds = document.querySelector('#cobroBody .cobro-total > span'); if (ds) ds.innerHTML = `Total${desglose()}`;
  document.querySelectorAll('#cobroBody .cobro-mes').forEach(g => {
    let suma = 0; g.querySelectorAll('[data-linea]').forEach(li => { suma += num(s.sel.get(li.dataset.linea)?.amount); });
    const b = g.querySelector('.cobro-mes-tit b'); if (b) b.textContent = money.format(Math.round(suma * 100) / 100);
  });
  const r = document.getElementById('cobroResto'); if (r) r.textContent = money.format(Math.max(0, Math.round((t - num(s.monto1)) * 100) / 100));
  const btn = document.getElementById('cobroEnviar');
  if (btn && !s.enviando) { btn.disabled = t <= 0; btn.innerHTML = t > 0 ? `Cobrar ${money.format(t)} <small>${s.dos ? 'en dos formas' : `en ${nombreMetodo(s.metodo).toLowerCase()}`}</small>` : 'Elige qué paga'; }
}

function valida() {
  if (s.compartida && !s.quien) return 'Elige quién está cobrando.';
  const items = [...s.sel.values()];
  if (!items.length) return 'Toca lo que paga.';
  for (const i of items) {
    const a = num(i.amount);
    if (!(a > 0)) return `Escribe cuánto paga de ${i.kind === 'income' && i.key === 'otro' ? 'otro ingreso' : i.label.toLowerCase()}.`;
    if (i.max != null && a > i.max + 0.004 && i.extra === 'otro' && !i.extraCat) return `Elige a qué concepto van los ${money.format(a - i.max)} de más.`;
    if (i.kind === 'registration' && !(num(i.total) >= a)) return 'Lo que paga hoy no puede ser más que el precio de la inscripción.';
    if (i.key === 'otro' && !i.category) return 'Elige la categoría del otro ingreso.';
  }
  const t = total();
  if (s.dos) {
    const m1 = num(s.monto1);
    if (!(m1 > 0) || m1 >= t) return `Escribe cuánto pagó en ${nombreMetodo(s.metodo).toLowerCase()} (menos de ${money.format(t)}).`;
  }
  if (!s.fecha) return 'Falta la fecha.';
  return '';
}

function cuerpo() {
  const t = total();
  const items = [...s.sel.values()].map(i => {
    const a = num(i.amount), p = i.player || s.playerId;
    if (i.kind === 'charge') return { kind: 'charge', player_id: p, charge_id: i.id, amount: Math.min(a, i.max) };
    if (i.kind === 'order') return { kind: 'order', player_id: p, order_id: i.id, amount: Math.min(a, i.max) };
    if (i.kind === 'registration') return { kind: 'registration', player_id: p, total: num(i.total), amount: a };
    if (i.kind === 'month') return { kind: 'month', player_id: p, period: i.period, total: a, amount: a };
    if (i.kind === 'income') return { kind: 'income', player_id: p, category: i.category, concept: (i.concept || '').trim() || i.category, amount: a };
    return { kind: 'abono', player_id: p, amount: a };
  });
  // Lo de más de un cargo o pedido: a favor (abono) o como otro concepto.
  for (const i of s.sel.values()) {
    const a = num(i.amount);
    if (i.max == null || a <= i.max + 0.004) continue;
    const extra = Math.round((a - i.max) * 100) / 100, p = i.player || s.playerId;
    if (i.extra === 'otro' && i.extraCat === 'Inscripción') items.push({ kind: 'registration', player_id: p, total: extra, amount: extra });
    else if (i.extra === 'otro') items.push({ kind: 'income', player_id: p, category: i.extraCat, concept: (i.extraConcept || '').trim() || i.extraCat, amount: extra });
    else items.push({ kind: 'abono', player_id: p, amount: extra });
  }
  const ref = s.ref.trim() || null;
  const metodos = s.dos
    ? [{ method: s.metodo, amount: num(s.monto1), reference: s.metodo === 'cash' ? null : ref },
       { method: s.metodo2, amount: Math.round((t - num(s.monto1)) * 100) / 100, reference: s.metodo2 === 'cash' ? null : ref }]
    : [{ method: s.metodo, amount: t, reference: s.metodo === 'cash' ? null : ref }];
  return { items, metodos, t };
}

const ERRORES = {
  'Not authorized': 'Tu usuario no puede cobrar. Pídeselo a Presidencia.',
  'Payment exceeds order balance': 'El abono es mayor a lo que falta del uniforme.',
  'Order is not open for payment': 'Ese pedido ya no acepta pagos.'
};
const amable = e => { const m = String(e?.message || e || ''); return ERRORES[m] || m.replace(/^.*?:\s*/, '') || 'No se pudo cobrar. Intenta de nuevo.'; };

async function envia(metodo) {
  if (!s || s.enviando) return;
  if (metodo) s.metodo = metodo;
  s.error = valida();
  if (s.error) { pinta(); return; }
  const { items, metodos, t } = cuerpo();
  const etq = i => (i.key === 'otro' ? (i.category || 'Otro ingreso') : i.label);
  const lineas = [...s.sel.values()].flatMap(i => {
    const a = num(i.amount);
    if (i.max == null || a <= i.max + 0.004) return [{ label: etq(i), amount: a }];
    const extra = Math.round((a - i.max) * 100) / 100;
    return [{ label: etq(i), amount: i.max }, { label: i.extra === 'otro' ? (i.extraConcept || i.extraCat || 'Otro concepto') : 'A favor (para lo que siga)', amount: extra }];
  });
  s.enviando = true; pinta();
  try {
    const r = await s.rpc('v2_collect_ticket', { organization_id: s.org, player_id: s.playerId, payment_date: s.fecha, items, methods: metodos,
      collected_by_name: s.quien.trim() || null, observations: s.obs.trim() || null, idempotency_key: s.llave });
    s.hecho = { folio: r?.folio, ticketId: r?.ticketId, payments: r?.payments || [], total: t, lineas, metodos, quien: s.quien.trim(),
      fecha: new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${s.fecha}T12:00:00`)) };
    // Con la fecha real del pago: si un mes quedó pagado a tiempo, su recargo
    // se va. La regla vive en la base; si falla, el cobro ya quedó.
    let quitados = 0;
    for (const id of new Set(items.map(x => x.player_id))) {
      try { const q = await s.rpc('v2_waive_on_time_late_fees', { organization_id: s.org, player_id: id }); quitados += Number(q?.amount || 0); } catch { /* sin permiso o sin red */ }
    }
    if (quitados > 0) s.hecho.recargos = quitados;
    s.enviando = false; pinta();
  } catch (e) {
    if (!s) return;
    s.enviando = false; s.error = amable(e); pinta();
  }
}

// Abre la hoja.
//   preseleccion: 'todo' (lo que debe), 'YYYY-MM' (ese mes) o nada.
//   quien: el nombre del usuario (cuenta personal). compartida: si la cuenta
//   la usan varias personas, se pregunta quién cobra (una vez por aparato).
//   alTerminar(hecho): corre al cerrar, sólo si se cobró.
export async function abrirCobro({ rpc, org, playerId, nombre, telefono = '', nacimiento = null, preseleccion = null, alTerminar = null,
  quien = '', compartida = false, foto = null, club = '' }) {
  asegura();
  s = { rpc, org, playerId, nombre: nombre || 'este Tanner', telefono, alTerminar, club, cargando: true, fallo: '',
    cuentas: new Map([[playerId, { id: playerId, nombre: nombre || 'este Tanner', nacimiento, col: null }]]), familia: [], sel: new Map(),
    mas: false, panel: false, metodo: 'cash', metodo2: 'transfer', dos: false, monto1: '', ref: '', fecha: hoyLocal(), obs: '',
    compartida, quien: compartida ? leeLocal(QUIEN) : String(quien || '').trim(), cambiaQuien: false,
    llave: llave(), enviando: false, error: '', hecho: null };
  const yo = s;
  pinta();
  cargaCara(yo, foto);
  document.getElementById('cobroSheet').classList.remove('hidden');
  document.getElementById('cobroBackdrop').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
  let col = null;
  try {
    const [c, fam] = await Promise.all([
      rpc('v2_player_collection', { organization_id: org, player_id: playerId }),
      rpc('v2_player_family', { organization_id: org, player_id: playerId }).catch(() => [])
    ]);
    col = c; yo.familia = Array.isArray(fam) ? fam : [];
  } catch { yo.fallo = 'No pudimos cargar lo que debe. Revisa tus permisos o vuelve a intentar.'; }
  if (s !== yo) return;
  s.cargando = false;
  if (col) {
    principal().col = col;
    if (!col.canCollect) s.fallo = 'Tu usuario puede ver la cuenta, pero no cobrar.';
    for (const c of opcionesDe(principal()).cargos) if (preseleccion === 'todo' || (preseleccion && c.period === preseleccion)) agrega(c);
    // Desde un pedido de Tienda (21/10/2026): 'o:<id>' deja ese pedido ya elegido.
    for (const o of opcionesDe(principal()).pedidos) if (preseleccion === o.key) agrega(o);
    // Desde Taquilla (13/11/2026): se elige primero QUÉ se cobra y la hoja abre con eso.
    //   'mensualidad'   el mes más viejo que debe (con su recargo) o el que le toca.
    //   'inscripcion'   la inscripción que debe o, si no hay cargo, una nueva.
    //   'reinscripcion' un renglón de Reinscripción para ponerle el importe.
    if (preseleccion === 'mensualidad') {
      const o = opcionesDe(principal()), mes = o.cargos.find(c => c.type === 'monthly_fee');
      if (mes) { agrega(mes); o.cargos.filter(c => c.type === 'late_fee' && c.period === mes.period).forEach(agrega); }
      else if (o.meses[0]) agrega(o.meses[0]);
    } else if (preseleccion === 'inscripcion') {
      const o = opcionesDe(principal()), debe = o.cargos.filter(c => c.type === 'registration');
      if (debe.length) debe.forEach(agrega);
      else if (esReinscripcion(principal())) agrega(extras().find(x => x.key === 'reins'));
      else if (o.reg[0]) agrega(o.reg[0]);
    } else if (preseleccion === 'reinscripcion') {
      agrega(extras().find(x => x.key === 'reins'));
    }
    // Desde una reactivación (04/11/2026): 'reg:<id>' deja la inscripción ya elegida.
    for (const r of opcionesDe(principal()).reg) if (preseleccion === r.key) agrega(r);
    // Arranca con el primer pago: lo más antiguo que debe o, si no debe nada,
    // la mensualidad que le toca. Lo demás se agrega.
    // Si se pidió algo en concreto y no hay de eso, no se pone otra cosa en su
    // lugar: se abre la lista para elegir.
    const pidio = ['mensualidad', 'inscripcion', 'reinscripcion'].includes(preseleccion);
    if (!s.sel.size && col.canCollect && !pidio) {
      const o = opcionesDe(principal()), primero = o.cargos[0] || o.meses[0];
      if (primero) agrega(primero);
    }
    if (!s.sel.size && pidio) s.panel = true;
  }
  pinta();
  // Hermanos Tanner (h128, 15/12/2026): si cobras lo que debe y su hermano
  // también debe, entra solo al mismo cobro y se ve el total de la familia.
  if (col?.canCollect && (preseleccion === 'todo' || preseleccion == null)) {
    for (const h of yo.familia) if (Number(h.balance) > 0.004 && s === yo) await sumaHermano(h.id);
  }
  setTimeout(() => document.querySelector('#cobroBody #cobroQuienNuevo, #cobroBody [data-agregar]')?.focus(), 60);
}
