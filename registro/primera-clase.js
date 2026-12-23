// El día de la primera clase (23/12/2026). Presidencia: "sí, que elijan el
// día". Los días salen del horario de Formación (v2_public_trial_days), así
// que un entrenamiento cancelado no aparece. Es lo que la familia pide: el
// club lo confirma por WhatsApp.
const TZ = 'America/Mexico_City';
const parte = (iso, o) => new Intl.DateTimeFormat('es-MX', { timeZone: TZ, ...o }).format(new Date(iso));
const hora = iso => parte(iso, { hour: 'numeric', minute: '2-digit', hour12: true });
export const diaLargo = iso => `${parte(iso, { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '')}, ${hora(iso)}`;

export const bloqueDias = '<fieldset id="primeraClase" class="rg-dias span-2 hidden"><legend>¿Qué día vienes a tu primera clase? *</legend><div id="diasOpciones"></div><p>Te lo confirmamos por WhatsApp.</p></fieldset>';

// Sin día que ofrecer (visoría, academia, categoría sin horario) no se pregunta.
export function montaDias(dias) {
  const $ = id => document.getElementById(id), caja = $('primeraClase'), op = $('diasOpciones');
  const lista = () => (/visor|informaci/i.test($('purpose').value) || !$('purpose').value || $('registrationType').value === 'general') ? [] : (dias?.[$('category').value] || []);
  let pintada = '';
  const pinta = () => {
    const l = lista(), llave = l.join();
    caja.classList.toggle('hidden', !l.length);
    if (llave === pintada) return;
    pintada = llave;
    op.innerHTML = l.length ? l.map(iso => `<label><input type="radio" name="primeraClase" value="${iso}"><span><b>${parte(iso, { weekday: 'long' })}</b> ${parte(iso, { day: 'numeric', month: 'short' })}<small>${hora(iso)}</small></span></label>`).join('')
      + '<label class="rg-dia-nose"><input type="radio" name="primeraClase" value=""><span>Todavía no sé</span></label>' : '';
  };
  // La categoría también se elige sola con la fecha de nacimiento.
  for (const id of ['purpose', 'registrationType', 'category', 'birthDate']) for (const ev of ['change', 'input']) $(id).addEventListener(ev, () => setTimeout(pinta));
  caja.addEventListener('change', () => caja.classList.remove('rg-falta'));
  pinta();
  const elegido = () => caja.querySelector('input:checked');
  return {
    falta: () => { const f = !caja.classList.contains('hidden') && !elegido(); caja.classList.toggle('rg-falta', f); return f; },
    valor: () => (caja.classList.contains('hidden') ? null : elegido()?.value || null),
    caja
  };
}
