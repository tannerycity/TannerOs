/* Tarjeta Familia · lo que abre la familia desde su WhatsApp (h186). Sin cuenta.
 * La vigencia la dice el servidor al abrirla. No trae datos del menor. */
import { supabase, esc, tf, escudoDe, pintaMarca, estado } from '/tarjeta/comun.js';
import { secretoDeLiga, ligaDeNegocio, apellidoDeFamilia, fechaCorta, quedan, noDisponible } from '/tarjeta/tarjeta.js';
import { colorTipo, dibujo } from '/tarjeta/tipos.js';
import { qrSvg } from '/v2/familias/gafete.js';

const token = secretoDeLiga(location.hash), de = new URLSearchParams(location.search).get('de');
const volver = de === 'portal' ? '<a class="tf-volver" href="/familias/">Volver a mi portal</a>' : de === 'club' ? '<p class="tf-caja" role="note">Así la ve la familia. Sólo es para revisarla.</p>' : '';
let ultima = '';
function pinta(r, qrcode) {
  pintaMarca(r.marca);
  const apellido = apellidoDeFamilia(r.marca), escudo = escudoDe(r.marca), club = r.club || 'Club', img = escudo ? `<img src="${esc(escudo)}" alt="">` : '';
  document.title = `Tarjeta Familia ${apellido}`;
  const b = r.beneficios || [], u = r.usos || [];
  tf.innerHTML = `${volver}<section class="tf-pase" aria-label="Tarjeta Familia ${esc(apellido)}"><div class="tf-top">${img}<strong>${esc(club)}</strong><div><small>Folio</small><b>${esc(r.folio)}</b></div></div>
    <div class="tf-franja">${img}<p>Familia <i>${esc(apellido)}</i></p></div>
    <div class="tf-campos"><div><small>Titular</small><b>${esc(r.nombre)}</b></div><div><small>Estado</small><b>Vigente</b></div></div>
    <div class="tf-qr">${qrSvg(qrcode, ligaDeNegocio(location.origin, r.codigo), { nivel: 'Q' }).replace('Código QR del gafete', 'Código de tu tarjeta')}Enséñalo antes de pagar, con el brillo alto</div></section>
    <section><h2>Tus beneficios</h2>${b.length ? `<ul class="tf-lista">${b.map(x => { const q = quedan(x); return `<li class="tf-ben${noDisponible(x) ? ' usado' : ''}" style="${colorTipo(x.tipo)}"><span class="tf-icono">${dibujo(x.tipo, x.titulo)}</span><div><small>${esc(x.marca)}</small><strong>${esc(x.titulo)}</strong>${x.condiciones ? `<p>${esc(x.condiciones)}</p>` : ''}${x.lugar ? `<p>${esc(x.lugar)}</p>` : ''}${x.hasta ? `<p>Hasta el ${esc(fechaCorta(x.hasta))}</p>` : ''}${q ? `<p class="quedan${noDisponible(x) ? ' agotado' : ''}">${q}</p>` : ''}</div></li>`; }).join('')}</ul>` : '<p class="tf-caja" style="margin-top:12px">Pronto habrá beneficios aquí. Guarda esta liga.</p>'}</section>
    ${u.length ? `<details><summary>Lo que has usado</summary><ul>${u.map(x => `<li><span>${esc(x.titulo)}<br>${esc(x.marca)}</span><span>${esc(fechaCorta(x.fecha))}</span></li>`).join('')}</ul></details>` : ''}
    <p class="tf-caja">Es personal: no compartas la liga. Guárdala fijando este chat de WhatsApp o agregándola a tu pantalla de inicio.</p>`;
}
async function carga() {
  if (!token) { tf.innerHTML = estado('mal', 'Esta liga no abre', 'Revisa que la copiaste completa o pide otra al club.'); return; }
  try {
    const [{ data, error }, { default: qrcode }] = await Promise.all([supabase.rpc('v2_public_tarjeta', { token }), import('/vendor/qrcode.mjs')]);
    if (error || !data) throw error || new Error('Sin respuesta');
    const firma = JSON.stringify(data); if (firma === ultima) return; ultima = firma;
    if (data.estado === 'vigente') pinta(data, qrcode);
    else if (data.estado === 'vencida') { pintaMarca(data.marca); tf.innerHTML = estado('', 'Tarjeta no vigente', `Escríbele a ${data.club || 'tu club'} para reactivarla.`); }
    else tf.innerHTML = estado('mal', 'Esta liga ya no sirve', 'Pide otra al club por WhatsApp.');
  } catch (e) {
    console.warn('Tarjeta:', e);
    if (!ultima) { tf.innerHTML = `${estado('', 'No se pudo abrir', 'Revisa tu internet e intenta otra vez.')}<button type="button" class="tf-btn" id="tfOtra">Intentar otra vez</button>`; document.getElementById('tfOtra').onclick = carga; }
  }
}
// Al volver a verla después de usarla en un negocio, sale lo que ya se registró.
document.addEventListener('visibilitychange', () => { if (!document.hidden && token) carga(); });
window.addEventListener('hashchange', () => location.reload());
await carga();
