/* Tarjeta Familia · el negocio (h186-h188). Dos entradas a la misma página:
 *   #m=<liga>   su escáner: botón grande, sus beneficios y sus números.
 *   #<código>   leyó la tarjeta con la cámara normal del celular.
 * La liga se recuerda en el celular, así la cámara normal también sirve. La clave
 * de 6 dígitos queda de respaldo. Con un solo beneficio, escanear lo registra. */
import { supabase, esc, tf, escudoDe, pintaMarca, estado } from '/tarjeta/comun.js';
import { secretoDeLiga, codigoDeQR, noDisponible, quedan, fechaCorta, fechaHora } from '/tarjeta/tarjeta.js';
import { colorTipo, dibujo } from '/tarjeta/tipos.js';

const LLAVE = 'tos:tarjeta:clave';
const lee = () => { try { return localStorage.getItem(LLAVE) || ''; } catch { return ''; } };
const guarda = v => { try { v ? localStorage.setItem(LLAVE, v) : localStorage.removeItem(LLAVE); } catch { /* igual sirve */ } };
const mia = /^#m=/.test(location.hash) ? secretoDeLiga(location.hash.slice(3)) : '';
let pin = mia || lee(), code = mia ? '' : secretoDeLiga(location.hash), camara = null, buscando = 0, ocupado = false;
/* La sucursal se elige una vez por celular; quién atiende, en cada escaneo (h196). */
const LLAVE_SUC = 'tos:tarjeta:sucursal';
const hay = r => (r.sucursales || []).length > 0;
const guardaSuc = id => { sucId = id; try { localStorage.setItem(LLAVE_SUC, id); } catch { /* igual sirve */ } };
let sucId = ''; try { sucId = localStorage.getItem(LLAVE_SUC) || ''; } catch { /* sin almacenamiento */ }
const miSucursal = r => r.sucursales?.length === 1 ? r.sucursales[0] : (r.sucursales || []).find(s => s.id === sucId);
const PIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s7-6.2 7-11.5a7 7 0 0 0-14 0C5 14.8 12 21 12 21Z"/><circle cx="12" cy="9.5" r="2.5"/></svg>';
const donde = r => { const s = miSucursal(r); return r.sucursales?.length === 1 ? '' : `<button type="button" class="tf-donde${s ? '' : ' falta'}" data-donde>${PIN}<span>${s ? `Sucursal <b>${esc(s.nombre)}</b>` : '<b>Elige tu sucursal</b>'}</span>${s ? '<i>Cambiar</i>' : ''}</button>`; };
const conLiga = () => pin.length >= 20;
const llama = async (f, p) => { const { data, error } = await supabase.rpc(f, p); if (error || data === null || data === undefined) throw error || new Error('Sin respuesta'); return data; };
const pide = (p = {}) => llama('v2_public_tarjeta_negocio', { code, ...p });

const cabeza = r => { const e = escudoDe(r.marca, true); return `<header class="tf-club">${e ? `<img src="${esc(e)}" alt="">` : ''}<span>${esc(r.club || 'Club')}</span></header>`; };
const ESCANEA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M7 12h10"/></svg>';
const botonEscanea = t => `<button type="button" class="tf-btn tf-escanea" data-escanea>${ESCANEA}${t}</button>`;
// Botones secundarios parejos, con dibujo, debajo del principal.
const ICONO = { inicio: '<path d="m4 11 8-7 8 7v9h-5.500v-6h-5v6H4z"/>', deshace: '<path d="M8.500 5 4 9.500 8.500 14M4 9.500h10a5.250 5.250 0 0 1 0 10.500H9"/>', otro: '<path d="M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7C9 7 7 6 7 4.500S8.500 2.500 10 3.500 12 7 12 7ZM12 7c3 0 5-1 5-2.500S15.500 2.500 14 3.500 12 7 12 7Z"/>' };
const boton2 = (data, i, t) => `<button type="button" class="tf-sec" ${data}>${i ? `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONO[i]}</svg>` : ''}${t}</button>`;
const alInicio = () => conLiga() ? boton2('data-inicio', 'inicio', 'Ir al inicio') : '';
const acciones = (...l) => l.some(Boolean) ? `<div class="tf-acciones">${l.filter(Boolean).join('')}</div>` : '';
const otra = (...mas) => `${conLiga() ? botonEscanea('Escanear otra') : ''}${acciones(alInicio(), ...mas)}`;
const falla = (t, d, f) => { tf.innerHTML = `${estado('', t, d)}<button type="button" class="tf-btn" data-otra-vez>Intentar otra vez</button>${acciones(alInicio())}`; tf.querySelector('[data-otra-vez]').onclick = f; };
const avisa = t => { const a = tf.querySelector('.tf-aviso'); if (a) a.textContent = t; };

/* ── Inicio: su escáner y sus números ── */
async function inicio() {
  apaga(); code = '';
  let r; try { r = await llama('v2_public_negocio', { token: pin }); } catch (e) { console.warn('Tarjeta:', e); falla('No se pudo abrir', 'Revisa tu internet e intenta otra vez.', inicio); return; }
  if (r.estado !== 'ok') { pin = ''; guarda(''); tf.innerHTML = estado('mal', 'Esta liga ya no sirve', 'Pide otra al club por WhatsApp.'); return; }
  guarda(pin); pintaMarca(r.marca); document.title = `${r.negocio} · Escáner`;
  const m = r.mes || {}, b = r.beneficios || [], u = r.usos || [];
  tf.innerHTML = `${cabeza(r)}<h1 class="tf-negocio">${esc(r.negocio)}</h1>${hay(r) ? donde(r) : ''}${botonEscanea('Escanear tarjeta')}<p class="tf-aviso" role="alert"></p>
    <section class="tf-numeros" aria-label="Este mes">${[[m.usos, m.usos === 1 ? 'uso' : 'usos'], [m.familias, m.familias === 1 ? 'familia' : 'familias'], [m.nuevos, m.nuevos === 1 ? 'cliente nuevo' : 'clientes nuevos']].map(([n, t]) => `<div><strong>${n || 0}</strong>${t}</div>`).join('')}<p>Este mes</p></section>
    <section><h2>Lo que das</h2>${b.length ? `<ul class="tf-lista">${b.map(x => `<li class="tf-ben" style="${colorTipo(x.tipo)}"><span class="tf-icono">${dibujo(x.tipo, x.titulo)}</span><div><strong>${esc(x.titulo)}</strong>${x.condiciones ? `<p>${esc(x.condiciones)}</p>` : ''}<p class="quedan">${x.total ? `${x.usos} de ${x.total} usados` : x.usos === 1 ? '1 uso' : `${x.usos} usos`}</p></div></li>`).join('')}</ul>` : '<p class="tf-caja" style="margin-top:12px">No tienes beneficios activos. Habla con el club.</p>'}</section>
    ${r.por_sucursal?.length ? `<details><summary>Por sucursal, este mes</summary><ul>${r.por_sucursal.map(x => `<li><span>${esc(x.nombre)}</span><span>${x.usos === 1 ? '1 uso' : `${x.usos} usos`}${x.nuevos ? `, ${x.nuevos === 1 ? '1 nuevo' : `${x.nuevos} nuevos`}` : ''}</span></li>`).join('')}</ul></details>` : ''}
    ${u.length ? `<details><summary>Últimos usos</summary><ul>${u.map(x => `<li><span>${esc(x.nombre)} · ${esc(x.folio)}<br>${esc(x.titulo)}${x.sucursal ? `<br>${esc(x.sucursal)}${x.atendio ? `, atendió ${esc(x.atendio)}` : ''}` : ''}</span><span>${esc(fechaHora(x.fecha))}</span></li>`).join('')}</ul></details>` : ''}
    <p class="tf-caja">Esta liga es sólo para tu equipo. Agrégala a tu pantalla de inicio para tenerla a la mano.</p>`;
  tf.querySelector('[data-donde]')?.addEventListener('click', () => eligeSucursal(r, inicio));
}

/* ── Cámara ── */
function apaga() { cancelAnimationFrame(buscando); buscando = 0; camara?.getTracks().forEach(t => t.stop()); camara = null; }
async function escanea() {
  const SIN = 'Permite usar la cámara en esta página. O lee el código con la cámara normal de tu celular: también funciona.';
  if (!navigator.mediaDevices?.getUserMedia) { falla('Sin cámara', SIN, escanea); return; }
  tf.innerHTML = '<section class="tf-camara"><video playsinline muted></video><i aria-hidden="true"></i></section><p class="tf-apunta" role="status">Apunta al código de la tarjeta</p><p class="tf-caja tf-ayuda" role="status" hidden></p><button type="button" class="tf-btn claro" data-inicio>Cancelar</button>';
  scrollTo(0, 0); const video = tf.querySelector('video');
  try {
    const [{ jsQR }, stream] = await Promise.all([import('/vendor/jsqr.mjs'), navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false })]);
    if (!video.isConnected) { stream.getTracks().forEach(t => t.stop()); return; }
    camara = stream; video.srcObject = stream; await video.play();
    setTimeout(() => { const a = tf.querySelector('.tf-ayuda'); if (!a || !video.isConnected) return; a.hidden = false; a.textContent = '¿No lo lee? Pide que le suba el brillo a su celular y evita reflejos. También puedes leerlo con la cámara normal de tu teléfono.'; }, 7000);
    const lienzo = document.createElement('canvas'), g = lienzo.getContext('2d', { willReadFrequently: true }); let ultimo = 0;
    const mira = t => {
      if (!camara) return; buscando = requestAnimationFrame(mira);
      if (t - ultimo < 160 || video.readyState < 2) return; ultimo = t;
      const lado = Math.min(video.videoWidth, video.videoHeight), px = Math.min(lado, 720); if (!lado) return;
      lienzo.width = px; lienzo.height = px; g.drawImage(video, (video.videoWidth - lado) / 2, (video.videoHeight - lado) / 2, lado, lado, 0, 0, px, px);
      const qr = jsQR(g.getImageData(0, 0, px, px).data, px, px, { inversionAttempts: 'dontInvert' }); if (!qr?.data) return;
      code = codigoDeQR(qr.data); apaga(); navigator.vibrate?.(60);
      if (code) lector(); else { tf.innerHTML = `${estado('mal', 'No es una Tarjeta Familia', 'Pídele que abra su tarjeta y enseñe el código.')}${otra()}`; }
    };
    buscando = requestAnimationFrame(mira);
  } catch (e) { console.warn('Tarjeta:', e); apaga(); if (video.isConnected) falla('Sin cámara', SIN, escanea); }
}

/* ── Una tarjeta leída ── */
async function lector() {
  tf.innerHTML = '<p role="status">Revisando la tarjeta…</p>';
  try {
    const r = await pide(pin ? { pin } : {});
    if (r.clave === 'mal') { pin = ''; guarda(''); }
    // Sólo con la liga del negocio, y se borra el código de la dirección antes:
    // recargar la página no debe registrar otra vez.
    if (r.clave === 'ok' && conLiga()) { history.replaceState(null, '', `#m=${pin}`); if (r.beneficios.length === 1) { if (puede(r.beneficios[0]) > 1) cuantos(r, r.beneficios[0]); else if (hay(r) && !noDisponible(r.beneficios[0])) atiende(r, r.beneficios[0], 1); else pinta(await pide({ pin, benefit_id: r.beneficios[0].id })); return; } }
    pinta(r);
  } catch (e) { console.warn('Tarjeta:', e); falla('No se registró', 'Revisa tu internet e intenta otra vez.', lector); }
}
/* Beneficio por niño: con hermanos presentes se registran juntos, en un escaneo.
 * Sólo se dice cuántos puede dar; nunca quiénes son. */
const puede = b => b.por === 'nino' && b.limite ? Math.min(b.limite - b.usados, b.quedan ?? 99, 10) : 1;
function cuantos(r, b) {
  const n = puede(b);
  tf.innerHTML = `${cabeza(r)}${estado('bien', 'Tarjeta vigente', `${r.nombre}, folio ${r.folio.replace('-', '\u2011')}.`)}<p class="tf-aviso" role="alert"></p><section class="tf-caja tf-cuantos"><h2>¿Para cuántos niños?</h2><p>${esc(b.titulo)}. Es uno por niño y a esta familia le quedan ${n}.</p><div>${Array.from({ length: n }, (_, i) => `<button type="button" class="tf-btn" data-n="${i + 1}">${i + 1}</button>`).join('')}</div></section>${acciones(conLiga() && boton2('data-inicio', '', 'Cancelar'))}`;
  scrollTo(0, 0);
  tf.querySelectorAll('[data-n]').forEach(x => { x.onclick = () => { const k = Number(x.dataset.n); if (hay(r)) atiende(r, b, k); else va(x, { pin, benefit_id: b.id, cuantos: k }); }; });
}
function eligeSucursal(r, luego) {
  const s = miSucursal(r);
  tf.innerHTML = `${cabeza(r)}<h1 class="tf-negocio">¿En qué sucursal estás?</h1><p>Se queda guardada en este celular.</p><div class="tf-sucs">${r.sucursales.map(x => `<button type="button" data-suc="${esc(x.id)}" aria-pressed="${x.id === s?.id}">${PIN}<span><b>${esc(x.nombre)}</b>${x.direccion ? `<small>${esc(x.direccion)}</small>` : ''}</span></button>`).join('')}</div>${acciones(alInicio())}`;
  scrollTo(0, 0); tf.querySelectorAll('[data-suc]').forEach(b => { b.onclick = () => { guardaSuc(b.dataset.suc); luego(); }; });
}
/* Todavía no se registra nada: al tocar a quien atiende queda todo junto. */
function atiende(r, b, n) {
  const s = miSucursal(r), otra = () => atiende(r, b, n); if (!s) { eligeSucursal(r, otra); return; }
  const g = (s.gente || []).slice(0, 6);
  tf.innerHTML = `${cabeza(r)}${estado('bien', 'Tarjeta vigente', `${r.nombre}. ${b.titulo}${n > 1 ? `, para ${n} niños` : ''}.`)}${donde(r)}
    <section class="tf-caja tf-atiende"><h2>¿Quién lo atiende?</h2>${g.length ? `<div>${g.map(x => `<button type="button" class="tf-btn" data-quien="${esc(x)}">${esc(x)}</button>`).join('')}</div>` : ''}
      <form><label for="tfQuien">${g.length ? 'Otra persona' : 'Nombre de quien atiende'}</label><input id="tfQuien" class="texto" maxlength="60" autocomplete="off" autocapitalize="words" placeholder="Ana Ruiz"><button class="tf-btn${g.length ? ' claro' : ''}">Registrar</button></form><p class="tf-aviso" role="alert"></p></section>${acciones(conLiga() && boton2('data-inicio', '', 'Cancelar'))}`;
  scrollTo(0, 0);
  const manda = (boton, quien) => va(boton, { pin, benefit_id: b.id, cuantos: n, branch_id: s.id, attended_by: quien });
  tf.querySelector('[data-donde]')?.addEventListener('click', () => eligeSucursal(r, otra));
  tf.querySelectorAll('[data-quien]').forEach(x => { x.onclick = () => manda(x, x.dataset.quien); });
  tf.querySelector('form').onsubmit = e => { e.preventDefault(); const c = tf.querySelector('#tfQuien'), v = c.value.trim().replace(/\s+/g, ' '); if (v.length < 2) { avisa('Escribe quién lo atiende.'); c.focus(); return; } manda(e.target.querySelector('button'), v); };
}
const AVISO = { mal: 'Esa clave no es correcta. Revísala con el club.', espera: 'Demasiados intentos con esta tarjeta. Usa tu liga de escáner o espera una hora.' };
function registrado(r) {
  // Otra vez la misma tarjeta en 2 minutos: puede ser una captura. No sale en verde.
  if (r.repetido) { tf.innerHTML = `${cabeza(r)}${estado('ojo', 'Ya está registrado', `${r.registrado}. ${r.nombre}, hace un momento. No lo entregues otra vez.`)}${otra((r.beneficios || []).length > 1 && boton2('data-otro', 'otro', 'Dar otro'))}`; tf.querySelector('[data-otro]')?.addEventListener('click', () => pinta({ ...r, registro: '' })); return; }
  tf.innerHTML = `${cabeza(r)}${estado('bien', r.cuantos > 1 ? `Listo, dale ${r.cuantos}` : 'Listo, dale su beneficio', `${r.registrado}. ${r.nombre}, folio ${r.folio.replace('-', '\u2011')}.${r.sucursal ? ` ${r.sucursal}${r.atendio ? `, atiende ${r.atendio}` : ''}.` : ''}`)}<p class="tf-aviso" role="alert"></p>
    ${r.uso ? '<section class="tf-caja tf-nuevo"><strong>¿Es cliente nuevo?</strong><div><button type="button" class="tf-btn claro" data-uso="nuevo">Sí, es nuevo</button><button type="button" class="tf-btn claro" data-uso="ya_venia">Ya venía</button></div></section>' : ''}
    ${otra((r.beneficios || []).length > 1 && boton2('data-otro', 'otro', 'Dar otro'), r.uso && boton2('data-uso="deshace"', 'deshace', 'Deshacer'))}`;
  tf.querySelector('[data-otro]')?.addEventListener('click', () => pinta({ ...r, registro: '' }));
  tf.querySelectorAll('[data-uso]').forEach(b => { b.onclick = async () => {
    const accion = b.dataset.uso; b.disabled = true;
    try {
      if (!await llama('v2_public_negocio_uso', { token: pin, use_id: r.uso, accion })) { avisa('Ya pasó mucho tiempo. Pídele al club que lo corrija.'); return; }
      if (accion === 'deshace') tf.innerHTML = `${cabeza(r)}${estado('', 'Se deshizo', 'Ese uso ya no cuenta. La familia puede usarlo después.')}${otra()}`;
      else tf.querySelector('.tf-nuevo').innerHTML = '<strong role="status">Anotado, gracias.</strong>';
    } catch (e) { console.warn('Tarjeta:', e); b.disabled = false; avisa('No hay conexión. Intenta otra vez.'); }
  }; });
}
function pinta(r) {
  pintaMarca(r.marca); scrollTo(0, 0);
  if (r.estado !== 'vigente') { tf.innerHTML = (r.estado === 'vencida' ? cabeza(r) + estado('mal', 'No está vigente', 'Esta tarjeta ya no tiene beneficios.') : estado('mal', 'Tarjeta no válida', 'Este código no corresponde a ninguna tarjeta.')) + otra(); return; }
  if (r.registro === 'ok') { registrado(r); return; }
  if (r.registro && (r.beneficios || []).length < 2) {
    const b = r.beneficios?.[0];
    tf.innerHTML = `${cabeza(r)}${r.registro === 'limite' ? estado('mal', 'Ya lo usó', `${r.nombre} ya usó ${b?.titulo || 'este beneficio'}${b?.por === 'nino' && b.limite > 1 ? ' para todos sus niños' : ''}${b?.periodo === 'mes' ? ' este mes' : ''}${r.ultimo ? `, el ${fechaCorta(r.ultimo)}` : ''}.`) : r.registro === 'agotado' ? estado('mal', 'Se agotó', 'Ya se entregaron todos. Habla con el club si quieres dar más.') : estado('mal', 'No está activo', 'Ese beneficio está apagado o ya terminó. Habla con el club.')}${otra()}`; return;
  }
  const alerta = r.registro === 'limite' ? 'Esta familia ya usó ese beneficio.' : r.registro === 'agotado' ? 'Ese beneficio ya se agotó.' : r.registro === 'no_disponible' ? 'Ese beneficio ya no está activo.' : '';
  tf.innerHTML = `${cabeza(r)}${estado('bien', 'Tarjeta vigente', `${r.nombre} · ${r.folio}`)}<p class="tf-aviso" role="alert">${alerta || AVISO[r.clave] || ''}</p>`
    + (r.clave === 'ok' ? `<section><h2>¿Qué le vas a dar?</h2>${r.beneficios.length ? `<ul class="tf-lista">${r.beneficios.map(b => { const ya = noDisponible(b); return `<li class="tf-ben${ya ? ' usado' : ''}" style="${colorTipo(b.tipo)}"><span class="tf-icono">${dibujo(b.tipo, b.titulo)}</span><div><strong>${esc(b.titulo)}</strong>${b.condiciones ? `<p>${esc(b.condiciones)}</p>` : ''}</div><button type="button" class="tf-btn" data-b="${esc(b.id)}"${ya ? ' disabled' : ''}>${ya ? quedan(b).replace('usaste', 'usó') : 'Dar este'}</button></li>`; }).join('')}</ul>` : '<p class="tf-caja" style="margin-top:12px">Tu marca no tiene beneficios activos. Habla con el club.</p>'}</section>
        ${conLiga() ? otra() : `<p>Entraste como <b>${esc(r.negocio)}</b>. <button type="button" class="tf-liga" data-salir>Cambiar clave</button></p>`}`
      : `<form class="tf-caja"><label for="tfClave">Clave de tu negocio</label><input id="tfClave" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="off" required><button class="tf-btn">Continuar</button><p style="margin-top:12px">¿Tienes la liga de tu escáner? Ábrela una vez en este celular y ya no te pedirá la clave.</p></form>`);
  tf.querySelector('form')?.addEventListener('submit', async e => { e.preventDefault(); pin = tf.querySelector('#tfClave').value.trim(); await va(e.target.querySelector('button'), { pin }); });
  tf.querySelector('[data-salir]')?.addEventListener('click', () => { pin = ''; guarda(''); pinta({ ...r, clave: '' }); tf.querySelector('#tfClave').focus(); });
  tf.querySelectorAll('[data-b]').forEach(b => { b.onclick = () => { const x = r.beneficios.find(y => y.id === b.dataset.b); if (puede(x) > 1) cuantos(r, x); else if (hay(r)) atiende(r, x, 1); else va(b, { pin, benefit_id: x.id }); }; });
}
async function va(boton, p) {
  if (ocupado) return; ocupado = true;
  const antes = boton.textContent; boton.disabled = true; boton.textContent = 'Un momento…';
  try { const r = await pide(p); if (r.clave === 'ok') guarda(pin); else if (r.clave === 'mal') { pin = ''; guarda(''); } pinta(r); }
  catch (e) { console.warn('Tarjeta:', e); boton.disabled = false; boton.textContent = antes; avisa('No hay conexión. No se registró; intenta otra vez.'); }
  finally { ocupado = false; }
}

tf.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if ('escanea' in b.dataset) escanea(); if ('inicio' in b.dataset) inicio(); });
addEventListener('pagehide', apaga);
addEventListener('hashchange', () => location.reload());
if (code) await lector(); else if (conLiga()) await inicio(); else tf.innerHTML = estado('mal', 'Código incompleto', 'Vuelve a leer el código, o pide la liga de tu escáner al club.');
