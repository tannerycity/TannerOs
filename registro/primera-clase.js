// El día de la primera clase (23/12/2026). Presidencia: "que siempre cada
// semana sea lunes, martes y miércoles y ya nomás confirmar por WhatsApp".
// Son los de la semana SIGUIENTE (de lunes a domingo) y salen del calendario,
// no del horario publicado: nunca se queda sin días. La hora sale sólo si su
// categoría ya tiene entrenamiento ese día.
const fecha = (dia, o) => new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', ...o }).format(new Date(`${dia}T12:00:00Z`));
export const diaLargo = dia => fecha(dia, { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '');

// '17:30' -> '5:30 pm'; con artículo, 'las 5:30 pm' o 'la 1:00 pm'.
export function hora12(h, articulo = false) {
  const [H, m] = String(h).split(':').map(Number), n = H % 12 || 12;
  return `${articulo ? (n === 1 ? 'la ' : 'las ') : ''}${n}:${String(m).padStart(2, '0')} ${H < 12 ? 'am' : 'pm'}`;
}

// "Hoy" es el de León, no el del teléfono ni el de UTC.
export function diasPrimeraClase(ahora = new Date()) {
  const hoy = new Date(`${new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City', year: 'numeric', month: '2-digit', day: '2-digit' }).format(ahora)}T12:00:00Z`);
  const alLunes = 8 - (hoy.getUTCDay() || 7); // lunes 7 … domingo 1
  return [0, 1, 2].map(n => new Date(hoy.getTime() + (alLunes + n) * 864e5).toISOString().slice(0, 10));
}

export const bloqueDias = '<fieldset id="primeraClase" class="rg-dias span-2 hidden"><legend>¿Qué día vienes a tu primera clase? *</legend><div id="diasOpciones"></div><p>Lo confirmamos por WhatsApp.</p></fieldset>';

// A visoría o por información no se pregunta.
export function montaDias(pideHoras = null) {
  const $ = id => document.getElementById(id), caja = $('primeraClase');
  const aplica = () => $('purpose').value && !/visor|informaci/i.test($('purpose').value) && $('registrationType').value !== 'general';
  const elegido = () => caja.querySelector('input:checked');
  let pintada = '', horas = {}, vuelta = 0;
  const ponHoras = () => caja.querySelectorAll('[data-hora]').forEach(e => { const h = horas[e.dataset.hora]; e.textContent = h ? hora12(h) : ''; });
  // La hora depende de su categoría (o de su edad). Si no llega, el día se elige igual.
  const buscaHoras = async () => {
    const yo = ++vuelta; let r = {};
    if (pideHoras && ($('category').value || $('birthDate').value)) r = await pideHoras($('category').value || null, $('birthDate').value || null).catch(() => ({}));
    if (yo === vuelta) { horas = r || {}; ponHoras(); }
  };
  const pinta = () => {
    caja.classList.toggle('hidden', !aplica());
    const dias = diasPrimeraClase();
    if (dias.join() === pintada) return;
    pintada = dias.join();
    $('diasOpciones').innerHTML = dias.map(d => `<label><input type="radio" name="primeraClase" value="${d}"><span><b>${fecha(d, { weekday: 'long' })}</b> ${fecha(d, { day: 'numeric', month: 'short' })}<small data-hora="${d}"></small></span></label>`).join('')
      + '<label class="rg-dia-nose"><input type="radio" name="primeraClase" value=""><span>Todavía no sé</span></label>';
    ponHoras();
  };
  for (const id of ['purpose', 'registrationType']) $(id).addEventListener('change', pinta);
  for (const id of ['category', 'birthDate']) $(id).addEventListener('change', buscaHoras);
  caja.addEventListener('change', () => caja.classList.remove('rg-falta'));
  pinta();
  return {
    // Repinta antes de mandar: si dejó la página abierta y cambió la semana, vuelve a elegir.
    falta: () => { pinta(); const f = !caja.classList.contains('hidden') && !elegido(); caja.classList.toggle('rg-falta', f); return f; },
    valor: () => (caja.classList.contains('hidden') ? null : elegido()?.value || null),
    hora: () => horas[elegido()?.value] || null,
    caja
  };
}
