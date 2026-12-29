// /pagar/?t=<token> — la liga de pago que Cobranza manda por WhatsApp (h115).
//
// Tres pasos y ya: abre la liga → ve cuánto y de quién → "Pagar". El correo
// sólo se pide si Mercado Pago lo necesita y no lo tenemos (y se recuerda).
// La pantalla de regreso NO cree en ?estado=ok: lo confirma el servidor.
//
// Qué ve quien tenga la liga: el nombre de pila del Tanner, los conceptos que
// debe y el total. Nada más. El token vale 30 días y sólo paga esa cuenta.
import { SUPABASE_LLAVE, SUPABASE_URL } from '../v2/config-supabase.js';
import { createClient } from '/v2/supabase-client.js';
import { verificaPagoConRecibo, mensajeDeRecibo } from '/v2/pago-verificado.js';
import { aplicaMarcaPublica } from '/v2/marca-publica.js';
import { dibujaComprobante, comoPng, comoPdf, descarga, nombreDeArchivo } from '/pagar/comprobante.js';

const supabase = createClient(SUPABASE_URL, SUPABASE_LLAVE);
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
  if (club) { $('pgClub').textContent = club; document.title = `Pagar · ${club}`; aplicaMarcaPublica({ brand: club }); }
  if (!info?.ok) {
    if (info?.motivo === 'apagado') estado('mal', 'Por ahora no hay pago con tarjeta', 'Paga por transferencia o en la caja del club.');
    else estado('mal', 'Esta liga ya venció', 'Pide una nueva al club por WhatsApp. Duran 30 días.');
    return;
  }
  if (!(Number(info.total) > 0.004)) { estado('ok', '¡Todo pagado!', `${info.tanner ? esc(info.tanner) + ' no' : 'No'} tiene saldo pendiente. Gracias.`); return; }
  pinta();
}

function elegidos() { return [...document.querySelectorAll('[data-cargo]')].filter((x) => x.checked); }
let eligiendo = false;

// h116: lo que se paga SIEMPRE a la vista ("¿por qué me cobran esto?"), como
// un ticket. "Elegir" pone casillas para pagar sólo una parte.
function pinta(mensaje = '', pideCorreo = false) {
  const cargos = info.cargos || [];
  const sel = new Set(elegidos().length || document.querySelector('[data-cargo]') ? elegidos().map((x) => x.dataset.cargo) : cargos.map((c) => c.chargeId));
  const varios = cargos.length > 1;
  const credito = Math.round((cargos.reduce((t, c) => t + Number(c.amount || 0), 0) - Number(info.total || 0)) * 100) / 100;
  card(`<p class="pg-quien">${info.tanner ? `Cuenta de <b>${esc(info.tanner)}</b>` : 'Tu cuenta'}</p>
    <p class="pg-monto" id="pgMonto">${money.format(info.total)}</p>
    <section class="pg-ticket" aria-label="Lo que pagas">
      <header class="pg-ticket-head"><span>Lo que pagas</span>${varios ? `<button type="button" class="pg-elegir" id="pgElegir" aria-pressed="${eligiendo}">${eligiendo ? 'Listo' : 'Pagar sólo una parte'}</button>` : ''}</header>
      <ul class="pg-lista${eligiendo ? ' eligiendo' : ''}">
        ${cargos.map((c) => `<li><label><input type="checkbox" data-cargo="${esc(c.chargeId)}" data-monto="${Number(c.amount)}"${sel.has(c.chargeId) ? ' checked' : ''}${eligiendo ? '' : ' tabindex="-1"'}><span>${esc(c.label)}</span><b>${money.format(c.amount)}</b></label></li>`).join('')}
      </ul>
      ${credito > 0.004 ? `<p class="pg-credito">Saldo a favor <b>− ${money.format(credito)}</b></p>` : ''}
      <p class="pg-ticket-total"><span id="pgSub">${varios ? `${cargos.length} conceptos` : '1 concepto'}</span><b id="pgTotal">${money.format(info.total)}</b></p>
    </section>
    ${pideCorreo ? `<div class="pg-correo"><label for="pgCorreo">Tu correo, para mandarte el comprobante</label>
      <input id="pgCorreo" type="email" inputmode="email" autocomplete="email" placeholder="nombre@correo.com" value="${esc(lee(LLAVE_CORREO))}" required></div>` : ''}
    <button type="button" class="pg-btn" id="pgPagar">Pagar ${money.format(info.total)}</button>
    <p class="pg-msg" id="pgMsg" role="alert"${mensaje ? '' : ' hidden'}>${esc(mensaje)}</p>`);
  document.querySelectorAll('[data-cargo]').forEach((x) => x.addEventListener('change', actualiza));
  $('pgElegir')?.addEventListener('click', () => { eligiendo = !eligiendo; pinta(mensaje, pideCorreo); });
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
  $('pgTotal').textContent = money.format(monto);
  const n = (info.cargos || []).length;
  $('pgSub').textContent = ids ? `${ids.length} de ${n} conceptos` : n > 1 ? `${n} conceptos` : '1 concepto';
  document.querySelector('.pg-credito')?.toggleAttribute('hidden', !!ids);
  document.querySelectorAll('.pg-lista li').forEach((li) => li.classList.toggle('fuera', !li.querySelector('input').checked));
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

const ICONO_WA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3Z"/></svg>';
const fechaLarga = (iso) => iso ? new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`)) : '';

// El recibo, con la marca del club: escudo dorado, qué se pagó, folio, y
// mandárselo al club por WhatsApp en un toque (h116).
function pintaRecibo(r) {
  document.body.classList.add('pg-pagado');
  if (r.club) $('pgClub').textContent = r.club;
  const texto = mensajeDeRecibo(r, money);
  const wa = r.whatsapp ? `https://wa.me/${encodeURIComponent(r.whatsapp)}?text=${encodeURIComponent(texto)}` : '';
  card(`<div class="pg-recibo">
    <div class="pg-hero">
      <img src="/brand/crest-gold.png" alt="" width="58" height="58">
      <div class="pg-hero-ok" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></div>
      <h1>¡Pago recibido!</h1>
      <p class="pg-hero-monto">${money.format(r.total)}</p>
      <p class="pg-hero-sub">${r.tanner ? `Cuenta de ${esc(r.tanner)} · ` : ''}quedó registrado</p>
    </div>
    <div class="pg-ticket pg-ticket-recibo">
      <header class="pg-ticket-head"><span>Recibo ${esc(r.folio || '')}</span><span>${esc(fechaLarga(r.fecha))}</span></header>
      <ul class="pg-lista">${(r.conceptos || []).map((c) => `<li><label><span>${esc(c.label)}</span><b>${money.format(c.amount)}</b></label></li>`).join('')}</ul>
      <p class="pg-ticket-total"><span>Pagado con tarjeta</span><b>${money.format(r.total)}</b></p>
      ${r.operacion ? `<p class="pg-operacion">Mercado Pago · ${esc(r.operacion)}</p>` : ''}
    </div>
    ${wa ? `<a class="pg-btn pg-wa" id="pgWa" href="${esc(wa)}" target="_blank" rel="noopener">${ICONO_WA}Enviar al club por WhatsApp</a>` : ''}
    <button type="button" class="pg-btn pg-descarga" id="pgDescarga" data-formato="png"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11m0 0 4.5-4.5M12 15l-4.5-4.5M5 19.5h14"/></svg>Descargar comprobante</button>
    <button type="button" class="pg-pdf" id="pgPdf" data-formato="pdf">o descárgalo en PDF</button>
    <p class="pg-msg-desc" id="pgDescargaMsg" role="alert" hidden>No se pudo armar el archivo. Toma una captura de esta pantalla: también vale como comprobante.</p>
    <p class="pg-nota">No necesitas mandar comprobante: el club ya lo tiene. También te llega a tu correo.</p>
  </div>`);
  // Descargar comprobante (13/12/2026): PNG para Fotos o WhatsApp; PDF para Archivos.
  const baja = async (btn) => {
    const formato = btn.dataset.formato, antes = btn.innerHTML;
    btn.disabled = true; btn.textContent = 'Armando tu comprobante…';
    try {
      const lienzo = await dibujaComprobante(r);
      const blob = formato === 'pdf' ? await comoPdf(lienzo) : await comoPng(lienzo);
      if (!blob) throw new Error('sin archivo');
      descarga(blob, nombreDeArchivo(r, formato));
      btn.innerHTML = antes; btn.classList.add('listo');
      setTimeout(() => btn.classList.remove('listo'), 2500);
    } catch {
      btn.innerHTML = antes;
      $('pgDescargaMsg').hidden = false;
    } finally { btn.disabled = false; }
  };
  $('pgDescarga').addEventListener('click', (e) => baja(e.currentTarget));
  $('pgPdf').addEventListener('click', (e) => baja(e.currentTarget));
}

async function vuelta() {
  history.replaceState(null, '', `/pagar/?t=${encodeURIComponent(TOKEN)}`);
  card('<div class="pg-cargando"><span class="pg-spinner" aria-hidden="true"></span><p>Confirmando tu pago con Mercado Pago…</p></div>');
  const { estado: real, recibo } = await verificaPagoConRecibo((n, o) => supabase.functions.invoke(n, o), { attemptId: INTENTO, clave: TOKEN });
  const otra = '<button type="button" class="pg-btn" data-recarga>Intentar otra vez</button>';
  if (real === 'ok' && recibo) pintaRecibo(recibo);
  else if (real === 'ok') estado('ok', '¡Pago recibido!', 'Quedó registrado en la cuenta. Mercado Pago te manda el comprobante a tu correo.');
  else if (real === 'revision') estado('ok', 'Recibimos tu pago', 'El club lo está confirmando. No tienes que hacer nada más.');
  else if (real === 'pendiente') estado('espera', 'Tu pago está en proceso', 'En cuanto Mercado Pago lo acredite, queda registrado solo. Si pagaste en OXXO, paga tu ficha antes de que venza.');
  else if (real === 'devuelto') estado('mal', 'Este pago se devolvió', 'Mercado Pago regresó el dinero a tu tarjeta.');
  else estado('mal', 'El pago no se completó', 'No se hizo ningún cargo.', otra);
}

// Sin handlers en línea (la CSP no los deja): "Reintentar" recarga la liga.
document.addEventListener('click', (e) => { if (e.target.closest('[data-recarga]')) location.href = `/pagar/?t=${encodeURIComponent(TOKEN)}`; });

if (VUELTA && INTENTO) vuelta(); else carga();
