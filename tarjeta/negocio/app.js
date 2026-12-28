/* Tarjeta Familia · lo que abre el negocio al leer el código (h186).
 * 1. Dice si está vigente. 2. Pide su clave una vez por celular. 3. Registra el
 * beneficio que dio. La clave la revisa el servidor en cada registro. */
import { supabase, esc, tf, escudoDe, pintaMarca, estado } from '/tarjeta/comun.js';
import { secretoDeLiga, noDisponible } from '/tarjeta/tarjeta.js';
import { colorTipo, dibujo } from '/tarjeta/tipos.js';

const code = secretoDeLiga(location.hash), LLAVE = 'tos:tarjeta:clave';
const lee = () => { try { return localStorage.getItem(LLAVE) || ''; } catch { return ''; } };
const guarda = v => { try { v ? localStorage.setItem(LLAVE, v) : localStorage.removeItem(LLAVE); } catch { /* igual sirve */ } };
let pin = lee();
const pide = async (p = {}) => { const { data, error } = await supabase.rpc('v2_public_tarjeta_negocio', { code, ...p }); if (error || !data) throw error || new Error('Sin respuesta'); return data; };

const AVISO = { mal: 'Esa clave no es correcta. Revísala con el club.', espera: 'Demasiados intentos con esta tarjeta. Espera una hora o llama al club.' };
const cabeza = r => { const e = escudoDe(r.marca, true); return `<header class="tf-club">${e ? `<img src="${esc(e)}" alt="">` : ''}<span>${esc(r.club || 'Club')}</span></header>`; };
function pinta(r) {
  pintaMarca(r.marca);
  if (r.estado !== 'vigente') { tf.innerHTML = r.estado === 'vencida' ? cabeza(r) + estado('mal', 'No está vigente', 'Esta tarjeta ya no tiene beneficios.') : estado('mal', 'Tarjeta no válida', 'Este código no corresponde a ninguna tarjeta.'); return; }
  if (r.registro === 'ok') {
    tf.innerHTML = `${cabeza(r)}${estado('bien', 'Registrado', `${r.registrado}, para ${r.nombre}. Folio ${r.folio.replace('-', '\u2011')}.`)}<button type="button" class="tf-liga" data-otro>Registrar otro beneficio</button>`;
    tf.querySelector('[data-otro]').onclick = () => pinta({ ...r, registro: '' }); return;
  }
  const alerta = r.registro === 'limite' ? 'Esta familia ya usó ese beneficio.' : r.registro === 'agotado' ? 'Ese beneficio ya se agotó.' : r.registro === 'no_disponible' ? 'Ese beneficio ya no está activo.' : '';
  tf.innerHTML = `${cabeza(r)}${estado('bien', 'Tarjeta vigente', `${r.nombre} · ${r.folio}`)}<p class="tf-aviso" role="alert">${alerta || AVISO[r.clave] || ''}</p>`
    + (r.clave === 'ok' ? `<section><h2>¿Qué le diste?</h2>${r.beneficios.length ? `<ul class="tf-lista">${r.beneficios.map(b => { const ya = noDisponible(b); return `<li class="tf-ben" style="${colorTipo(b.tipo)}"><span class="tf-icono">${dibujo(b.tipo, b.titulo)}</span><div><strong>${esc(b.titulo)}</strong>${b.condiciones ? `<p>${esc(b.condiciones)}</p>` : ''}</div><button type="button" class="tf-btn" data-b="${esc(b.id)}"${ya ? ' disabled' : ''}>${ya ? (b.limite && b.usados >= b.limite ? (b.periodo === 'siempre' ? 'Ya lo usó' : 'Ya lo usó este mes') : 'Se agotó') : 'Registrar'}</button></li>`; }).join('')}</ul>` : '<p class="tf-caja">Tu marca no tiene beneficios activos. Habla con el club.</p>'}</section>
        <p>Entraste como <b>${esc(r.negocio)}</b>. <button type="button" class="tf-liga" data-salir>Cambiar clave</button></p>`
      : `<form class="tf-caja"><label for="tfClave">Clave de tu negocio</label><input id="tfClave" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="off" required><button class="tf-btn">Ver qué le toca</button><p style="margin-top:12px">Te la dio el club. Sólo se escribe una vez en este celular.</p></form>`);
  tf.querySelector('form')?.addEventListener('submit', async e => { e.preventDefault(); pin = tf.querySelector('#tfClave').value.trim(); await va(e.target.querySelector('button'), { pin }); });
  tf.querySelector('[data-salir]')?.addEventListener('click', () => { pin = ''; guarda(''); pinta({ ...r, clave: '' }); tf.querySelector('#tfClave').focus(); });
  tf.querySelectorAll('[data-b]').forEach(b => { b.onclick = () => va(b, { pin, benefit_id: b.dataset.b }); });
}
async function va(boton, p) {
  const antes = boton.textContent; boton.disabled = true; boton.textContent = 'Un momento…';
  try { const r = await pide(p); if (r.clave === 'ok') guarda(pin); else if (r.clave === 'mal') { pin = ''; guarda(''); } pinta(r); scrollTo(0, 0); }
  catch (e) { console.warn('Tarjeta:', e); boton.disabled = false; boton.textContent = antes; tf.querySelector('.tf-aviso').textContent = 'No hay conexión. No se registró; intenta otra vez.'; }
}
async function carga() {
  if (!code) { tf.innerHTML = estado('mal', 'Código incompleto', 'Vuelve a leer el código de la tarjeta.'); return; }
  try { const r = await pide(pin ? { pin } : {}); if (r.clave === 'mal') { pin = ''; guarda(''); } pinta(r); }
  catch (e) { console.warn('Tarjeta:', e); tf.innerHTML = `${estado('', 'No se pudo verificar', 'Revisa tu internet e intenta otra vez.')}<button type="button" class="tf-btn" id="tfOtra">Intentar otra vez</button>`; document.getElementById('tfOtra').onclick = carga; }
}
window.addEventListener('hashchange', () => location.reload());
await carga();
