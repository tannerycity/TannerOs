// /pagar/?t=<token> — la liga de pago que Cobranza manda por WhatsApp (h115).
//
// Tres pasos y ya: abre la liga → ve cuánto y de quién → "Pagar". El correo
// sólo se pide si Mercado Pago lo necesita y no lo tenemos (y se recuerda).
// La pantalla de regreso NO cree en ?estado=ok: lo confirma el servidor.
//
// Qué ve quien tenga la liga: el nombre de pila del Tanner, los conceptos que
// debe y el total. Nada más. El token vale 30 días y sólo paga esa cuenta.
import { createClient } from '/v2/supabase-client.js';
import { verificaPago } from '/v2/pago-verificado.js';

const supabase = createClient('https://pacnegivzgxpanphrnwp.supabase.co', 'sb_publishable_XG-mi_NVeit5BSco9t9AaQ_pk8CU0QG');
const $ = (id) => document.getElementById(id);
const money = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LLAVE_CORREO = 'tanneros.correoPago';
const lee = (k) => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
const guarda = (k, v) => { try { localStorage.setItem(k, v); } catch { /* privado */ } };

const q = new URLSearchParams(location.search);
const TOKEN = (q.get('t') || '').trim();
const INTENTO = q.get('i') || '';
const VUELTA = q.get('estado') || '';

const ICONO = {
  ok: '<div class="pg-icono"><svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></div>',
  espera: '<div class="pg-icono"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg></div>',
  mal: '<div class="pg-icono mal"><svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7 7 17"/></svg></div>',
};
const card = (html) => { $('pgCard').innerHTML = html; };
const estado = (icono, h, p, extra = '') => card(`<div class="pg-estado">${ICONO[icono]}<h1>${h}</h1><p>${p}</p>${extra}</div>`);

let info = null;

async function carga() {
  if (!/^[A-Za-z0-9_-]{20,40}$/.test(TOKEN)) { estado('mal', 'Esta liga no funciona', 'Revisa que la copiaste completa o pide una nueva al club.'); return; }
  const { data, error } = await supabase.rpc('v2_public_payment_link', { token: TOKEN });
  if (error) { estado('mal', 'No pudimos abrir tu liga', 'Intenta en unos minutos.', '<button type="button" class="pg-btn sec" data-recarga>Reintentar</button>'); return; }
  info = data;
  // El club llega como texto (pago_en_linea_club); se acepta también {name}.
  const club = typeof info?.club === 'string' ? info.club : info?.club?.name;
  if (club) { $('pgClub').textContent = club; document.title = `Pagar · ${club}`; }
  if (!info?.ok) {
    if (info?.motivo === 'apagado') estado('mal', 'Por ahora no hay pago con tarjeta', 'Paga por transferencia o en la caja del club.');
    else estado('mal', 'Esta liga ya venció', 'Pide una nueva al club por WhatsApp. Duran 30 días.');
    return;
  }
  if (!(Number(info.total) > 0.004)) { estado('ok', '¡Todo pagado!', `${info.tanner ? esc(info.tanner) + ' no' : 'No'} tiene saldo pendiente. Gracias.`); return; }
  pinta();
}

function elegidos() { return [...document.querySelectorAll('[data-cargo]')].filter((x) => x.checked); }

function pinta(mensaje = '', pideCorreo = false) {
  const cargos = info.cargos || [];
  const sel = new Set((elegidos().length ? elegidos() : null)?.map((x) => x.dataset.cargo) || cargos.map((c) => c.chargeId));
  const varios = cargos.length > 1;
  card(`<p class="pg-quien">${info.tanner ? `Cuenta de <b>${esc(info.tanner)}</b>` : 'Tu cuenta'}</p>
    <p class="pg-monto" id="pgMonto">${money.format(info.total)}</p>
    <p class="pg-sub" id="pgSub">${varios ? `${cargos.length} conceptos` : esc(cargos[0]?.label || '')}</p>
    ${pideCorreo ? `<div class="pg-correo"><label for="pgCorreo">Tu correo, para mandarte el comprobante</label>
      <input id="pgCorreo" type="email" inputmode="email" autocomplete="email" placeholder="nombre@correo.com" value="${esc(lee(LLAVE_CORREO))}" required></div>` : ''}
    <button type="button" class="pg-btn" id="pgPagar">Pagar ${money.format(info.total)}</button>
    <p class="pg-msg" id="pgMsg" role="alert"${mensaje ? '' : ' hidden'}>${esc(mensaje)}</p>
    ${varios ? `<details class="pg-detalle"><summary>Ver detalle o pagar sólo una parte</summary><ul class="pg-lista">
      ${cargos.map((c) => `<li><label><input type="checkbox" data-cargo="${esc(c.chargeId)}" data-monto="${Number(c.amount)}"${sel.has(c.chargeId) ? ' checked' : ''}><span>${esc(c.label)}</span><b>${money.format(c.amount)}</b></label></li>`).join('')}
    </ul></details>` : ''}`);
  document.querySelectorAll('[data-cargo]').forEach((x) => x.addEventListener('change', actualiza));
  $('pgPagar').addEventListener('click', paga);
  if (pideCorreo) $('pgCorreo')?.focus();
  actualiza();
}

// Todo marcado = el total con saldo a favor; una parte = la suma de lo elegido.
function montoElegido() {
  const todos = document.querySelectorAll('[data-cargo]');
  const marcados = elegidos();
  if (!todos.length || marcados.length === todos.length) return { monto: Number(info.total), ids: null };
  return { monto: marcados.reduce((t, x) => t + Number(x.dataset.monto || 0), 0), ids: marcados.map((x) => x.dataset.cargo) };
}
function actualiza() {
  const { monto, ids } = montoElegido();
  $('pgMonto').textContent = money.format(monto);
  $('pgSub').textContent = ids ? `${ids.length} de ${(info.cargos || []).length} conceptos` : (info.cargos || []).length > 1 ? `${info.cargos.length} conceptos` : (info.cargos?.[0]?.label || '');
  const b = $('pgPagar');
  b.disabled = monto <= 0.004;
  b.textContent = monto > 0.004 ? `Pagar ${money.format(monto)}` : 'Elige qué pagar';
}

async function paga() {
  const b = $('pgPagar'), { ids } = montoElegido();
  const input = $('pgCorreo');
  const email = input ? input.value.trim() : '';
  if (input && !input.checkValidity()) { input.reportValidity(); return; }
  b.disabled = true; b.innerHTML = '<span class="pg-spinner" aria-hidden="true" style="width:20px;height:20px;border-width:2px;border-color:rgba(255,255,255,.35);border-top-color:#fff"></span> Abriendo Mercado Pago…';
  const body = { action: 'liga', token: TOKEN, origen: location.origin, ...(ids ? { chargeIds: ids } : {}), ...(input ? { email } : lee(LLAVE_CORREO) ? { email: lee(LLAVE_CORREO) } : {}) };
  try {
    const { data, error } = await supabase.functions.invoke('pago-en-linea', { body });
    let r = data;
    if (error) { try { r = await error.context?.json?.(); } catch { r = null; } }
    if (r?.url) { if (body.email) guarda(LLAVE_CORREO, body.email); location.href = r.url; return; }
    if (r?.falta === 'correo') { pinta(input ? r.error : '', true); return; }
    throw new Error(r?.error || 'No se pudo abrir el pago.');
  } catch (e) {
    const m = $('pgMsg'); m.textContent = `${e.message || 'No se pudo abrir el pago.'} Intenta otra vez.`; m.hidden = false;
    actualiza();
  }
}

async function vuelta() {
  history.replaceState(null, '', `/pagar/?t=${encodeURIComponent(TOKEN)}`);
  card('<div class="pg-cargando"><span class="pg-spinner" aria-hidden="true"></span><p>Confirmando tu pago con Mercado Pago…</p></div>');
  const real = await verificaPago((n, o) => supabase.functions.invoke(n, o), { attemptId: INTENTO, clave: TOKEN });
  const otra = '<button type="button" class="pg-btn" data-recarga>Intentar otra vez</button>';
  if (real === 'ok') estado('ok', '¡Pago recibido!', 'Quedó registrado en la cuenta. Mercado Pago te manda el comprobante a tu correo.');
  else if (real === 'revision') estado('ok', 'Recibimos tu pago', 'El club lo está confirmando. No tienes que hacer nada más.');
  else if (real === 'pendiente') estado('espera', 'Tu pago está en proceso', 'En cuanto Mercado Pago lo acredite, queda registrado solo. Si pagaste en OXXO, paga tu ficha antes de que venza.');
  else if (real === 'devuelto') estado('mal', 'Este pago se devolvió', 'Mercado Pago regresó el dinero a tu tarjeta.');
  else estado('mal', 'El pago no se completó', 'No se hizo ningún cargo.', otra);
}

// Sin handlers en línea (la CSP no los deja): "Reintentar" recarga la liga.
document.addEventListener('click', (e) => { if (e.target.closest('[data-recarga]')) location.href = `/pagar/?t=${encodeURIComponent(TOKEN)}`; });

if (VUELTA && INTENTO) vuelta(); else carga();
