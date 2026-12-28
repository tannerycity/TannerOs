/* Tarjeta Familia · lo que abre la familia desde su WhatsApp (h186). Sin cuenta.
 * La vigencia la dice el servidor al abrirla. No trae datos del menor. */
import { supabase, tf, pintaMarca, estado } from '/tarjeta/comun.js';
import { secretoDeLiga, apellidoDeFamilia } from '/tarjeta/tarjeta.js';
import { paseHtml } from '/tarjeta/pase.js';

const token = secretoDeLiga(location.hash), de = new URLSearchParams(location.search).get('de');
const nota = de === 'club' ? '<p class="tf-caja" role="note">Así la ve la familia. Sólo es para revisarla.</p>' : '';
let ultima = '';
function pinta(r, qrcode) {
  pintaMarca(r.marca);
  document.title = `Tarjeta Familia ${apellidoDeFamilia(r.marca)}`;
  tf.innerHTML = `${nota}${paseHtml(r, qrcode)}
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
