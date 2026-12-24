/* El día de su clase (Presidencia, 24/12/2026): "que siempre sea el siguiente
   lunes... y si no, que sea bien fácil cambiarlo". El calendario del teléfono se
   veía ajeno: aquí van dos semanas a la vista, el lunes ya puesto y un toque
   para cambiar. La hora sale del horario real de su categoría.
   El valor vive en un <input type="datetime-local">, como antes. */
const dos = n => String(n).padStart(2, '0');
export const clave = d => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
const fecha = k => new Date(`${k}T12:00:00`);
const suma = (k, n) => { const d = fecha(k); d.setDate(d.getDate() + n); return clave(d); };
const lunesDe = k => suma(k, -((fecha(k).getDay() + 6) % 7));
// Siempre el que sigue: si hoy es lunes, el de la otra semana.
export const siguienteLunes = (hoy = new Date()) => suma(lunesDe(clave(hoy)), 7);
export const horaBonita = h => { const [a, b] = h.split(':').map(Number); return `${a % 12 || 12}:${dos(b)} ${a < 12 ? 'a. m.' : 'p. m.'}`; };
export function horaPara(dia, clases = {}) {
  if (clases[dia]) return clases[dia];
  const igual = Object.keys(clases).sort().find(k => fecha(k).getDay() === fecha(dia).getDay());
  return clases[igual] || Object.keys(clases).sort().map(k => clases[k])[0] || '17:00';
}
export const diaLargo = k => new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }).format(fecha(k)).replace(',', '');
export const diaCorto = k => new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric' }).format(fecha(k)).replace(',', '');

export function montaCita(caja, input, alCambiar) {
  let dia = '', hora = '', desde = '', clases = {}, categoria = '', pidio = '', aMano = false, vuelta = 0;
  const guarda = () => { input.value = `${dia}T${hora}`; pinta(); alCambiar?.(); };
  const ponDia = k => { dia = k; if (!aMano) hora = horaPara(k, clases); if (k < desde || k > suma(desde, 13)) desde = lunesDe(k); guarda(); };
  function pinta() {
    const hoy = clave(new Date()), dias = Array.from({ length: 14 }, (_, i) => suma(desde, i)), hay = Object.keys(clases).length > 0;
    const mes = k => new Intl.DateTimeFormat('es-MX', { month: 'long' }).format(fecha(k)), m = [...new Set([mes(dias[0]), mes(dias[13])])].join(' y ');
    const horas = []; for (let x = 8 * 60; x <= 21 * 60; x += 30) horas.push(`${dos(Math.floor(x / 60))}:${dos(x % 60)}`);
    if (!horas.includes(hora)) { horas.push(hora); horas.sort(); }
    const ultima = Object.keys(clases).sort().at(-1);
    const nota = clases[dia] ? `Ese día entrena ${categoria || 'su categoría'}.` : hay && dia <= ultima ? `Ojo: ese día no entrena ${categoria || 'su categoría'}.` : '';
    caja.innerHTML = `<div class="ci-mes"><button type="button" data-mueve="-14" aria-label="Semanas anteriores"${desde <= lunesDe(hoy) ? ' disabled' : ''}>‹</button><b>${m}</b><button type="button" data-mueve="14" aria-label="Semanas siguientes">›</button></div>
      <div class="ci-dias"><i>L</i><i>M</i><i>M</i><i>J</i><i>V</i><i>S</i><i>D</i>${dias.map(k => `<button type="button" data-dia="${k}" aria-label="${diaLargo(k)}${clases[k] ? ', hay entrenamiento' : ''}" aria-pressed="${k === dia}"${k < hoy ? ' disabled' : ''}${clases[k] ? ' class="clase"' : ''}>${fecha(k).getDate()}</button>`).join('')}</div>
      <label class="ci-hora"><span>A las</span><select data-native-select aria-label="Hora de su clase">${horas.map(h => `<option value="${h}"${h === hora ? ' selected' : ''}>${horaBonita(h)}</option>`).join('')}</select></label>
      ${pidio >= hoy && pidio !== dia ? `<button type="button" class="ci-pidio" data-dia="${pidio}">Su familia pidió el ${diaCorto(pidio)}</button>` : ''}
      ${nota ? `<p class="fp-nota" role="status">${nota.replace(/[<>&]/g, '')}</p>` : ''}`;
  }
  caja.addEventListener('click', e => {
    const d = e.target.closest('[data-dia]'), m = e.target.closest('[data-mueve]');
    if (d) { ponDia(d.dataset.dia); caja.querySelector(`[data-dia="${dia}"]`)?.focus({ preventScroll: true }); }
    if (m) { desde = suma(desde, Number(m.dataset.mueve)); const min = lunesDe(clave(new Date())); if (desde < min) desde = min; pinta(); caja.querySelector(`[data-mueve="${m.dataset.mueve}"]:not(:disabled)`)?.focus({ preventScroll: true }); }
  });
  caja.addEventListener('change', e => { if (e.target.matches('select')) { aMano = true; hora = e.target.value; guarda(); caja.querySelector('select').focus({ preventScroll: true }); } });
  return {
    // Con cita puesta la respeta; sin cita, el siguiente lunes.
    async abre({ horario, nombre = '', pidio: p = '' } = {}) {
      const v = ++vuelta, [d0, h0] = String(input.value || '').split('T'), hoy = clave(new Date());
      categoria = nombre; pidio = p || ''; clases = {}; aMano = Boolean(h0 && d0 >= hoy);
      dia = d0 >= hoy ? d0 : siguienteLunes(); hora = aMano ? h0.slice(0, 5) : horaPara(dia);
      desde = lunesDe(dia); guarda();
      let r = null; try { r = await horario?.(); } catch { /* sin horario se escoge igual */ }
      if (v !== vuelta || !r || typeof r !== 'object') return;
      clases = r; if (!aMano) hora = horaPara(dia, clases); guarda();
    },
    cierra() { vuelta++; caja.innerHTML = ''; }
  };
}
