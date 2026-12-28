/* Pase de muestra (28/12/2026). Presidencia: estacionamiento gratis en su
   semana muestra, "de Baby Tanner son 3 días y de los Tanner son 4", que no
   sirva pasado a otro coche. Por eso se pide la placa: el pase es del coche,
   el QR sólo lo abre más rápido. Los días y los candados los pone la base (h184). */
import { edadEnAnios } from '/v2/categoria-edad.js';
import { ligaDeGafete } from '/v2/gafete/verifica.js';

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const dia = (d, o) => new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', ...o }).format(new Date(`${d}T12:00:00Z`)).replace('.', '');
export const placaLimpia = v => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
export const placaVale = v => { const n = placaLimpia(v).length; return n >= 5 && n <= 12; };

// Lo mismo que private.trial_days_allowed: Baby Tanner y T6, 3; los demás, 4.
export function diasDeMuestra(categoria, nace) {
  if (/baby|^T6$/i.test(categoria || '')) return 3;
  if (/^T\d+$/i.test(categoria || '')) return 4;
  const e = nace ? edadEnAnios(nace) : null;
  return e == null ? null : e <= 6 ? 3 : 4;
}

export const bloquePase = '<div id="paseMuestra" class="rg-pase span-2 hidden"><p class="rg-pase-t"><b id="paseDias"></b><span>Sin pagar entrada en su semana muestra. Es sólo para el coche con esta placa.</span></p><label>Placa de tu coche (si vienes en coche)<input id="placa" maxlength="12" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="GTO-123-A"></label></div>';

export function montaPase() {
  const $ = id => document.getElementById(id), caja = $('paseMuestra');
  const aplica = () => Boolean($('purpose').value) && !/visor|informaci/i.test($('purpose').value);
  const pinta = () => {
    caja.classList.toggle('hidden', !aplica());
    const n = diasDeMuestra($('category').value, $('birthDate').value);
    $('paseDias').textContent = n ? `${n} días de estacionamiento gratis` : 'Estacionamiento gratis';
  };
  for (const id of ['purpose', 'category', 'birthDate']) $(id).addEventListener('change', pinta);
  $('birthDate').addEventListener('input', () => setTimeout(pinta));
  $('placa').addEventListener('change', () => { $('placa').value = $('placa').value.trim().toUpperCase(); });
  pinta();
  return { valor: () => (aplica() && placaLimpia($('placa').value) ? $('placa').value.trim().toUpperCase() : null), campo: $('placa') };
}

// Se pinta en la pantalla final, junto a su ficha Tanner.
export async function pintaPase(caja, p) {
  if (!caja || !p) return;
  const despues = '<p class="rg-pase-club"><b>¿Te gustó?</b> Al pagar su inscripción ya van incluidos tu Pase Tanner, un año sin pagar estacionamiento, y su seguro. Un coche extra cuesta $500 al año.</p>';
  if (!p.token) {
    caja.innerHTML = `<h3>Estacionamiento</h3><p class="wc-hint">${p.estado === 'ya_tuvo' ? 'Este coche o este teléfono ya tuvo su pase de muestra. Se da una sola vez.' : 'No pudimos crear tu pase de estacionamiento. Tu registro sí quedó: pídelo por WhatsApp.'}</p>${despues}`;
    caja.classList.remove('hidden'); return;
  }
  const [{ qrSvg }, { default: qrcode }] = await Promise.all([import('/v2/familias/gafete.js'), import('/vendor/qrcode.mjs')]);
  const liga = ligaDeGafete(location.origin, p.token), dias = p.dias || [];
  caja.innerHTML = `<h3>${p.total} días de estacionamiento gratis</h3>
    <div class="rg-pase-tarjeta"><div class="rg-pase-qr">${qrSvg(qrcode, liga)}</div><div><small>Sólo para la placa</small><strong>${esc(p.placas)}</strong></div>
    ${dias.length ? `<ol>${dias.map(d => `<li><b>${dia(d.dia, { weekday: 'short' })}</b>${dia(d.dia, { day: 'numeric', month: 'short' })}</li>`).join('')}</ol>` : '<p>Empieza el primer día que venga a entrenar.</p>'}</div>
    <a class="secondary rg-pase-abre" href="${esc(liga)}" target="_blank" rel="noopener">Abrir mi pase</a>
    <p class="wc-hint">En la entrada enseña este QR o di tu placa. Vale una entrada por día.</p>${despues}`;
  caja.classList.remove('hidden');
}
