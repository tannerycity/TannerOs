/* Los teléfonos, en todos los formularios (28/12/2026).
 *
 * Presidencia: "que puedas poner un chingo de números se me hace raro... casi
 * siempre son 10". México: 10 dígitos exactos. De otro país: empieza con + y su
 * lada (8 a 15 dígitos). Nunca se recorta en silencio un número pegado: se dice
 * qué le falta o le sobra.
 *
 * En la página: cuidaTelefonos() una vez, data-tel en cada campo, y antes de
 * guardar telefonosListos(form). */

const DE_FUERA = 'Si es de otro país, empieza con + y su lada.';
const soloDigitos = v => String(v ?? '').replace(/\D/g, '');
const bonito = d => [d.slice(0, 3), d.slice(3, 6), d.slice(6)].filter(Boolean).join(' ');
const conMas = v => /^\s*(\+|00[1-9])/.test(String(v ?? ''));
const digitosDeFuera = v => soloDigitos(v).replace(/^00/, '');

/** Quita el 52, 521, 01, 044 o 045 que traen los contactos guardados. */
export function sinLada(digitos) {
  const d = soloDigitos(digitos), m = /^(?:521?|01|044|045)(\d{10})$/.exec(d);
  return m ? m[1] : d;
}

/** ¿Está bien este teléfono? numero: 10 dígitos si es de México, +lada si no. */
export function revisaTelefono(valor) {
  if (!String(valor ?? '').trim()) return { ok: true, vacio: true, numero: '', error: '' };
  const no = error => ({ ok: false, vacio: false, numero: '', error });
  let d = soloDigitos(valor);
  if (conMas(valor)) {
    d = digitosDeFuera(valor);
    if (!d.startsWith('52')) {
      if (d.startsWith('0') || d.length < 8 || d.length > 15) return no('Escribe +, la lada del país y el número completo.');
      if (d.startsWith('1') && d.length !== 11) return no('Con lada +1 son 10 dígitos más.');
      return { ok: true, vacio: false, numero: `+${d}`, error: '' };
    }
    d = sinLada(d) === d ? d.slice(2) : sinLada(d);
  } else d = sinLada(d);
  if (d.length < 10) return no(`${10 - d.length === 1 ? 'Te falta 1 dígito' : `Te faltan ${10 - d.length} dígitos`}: son 10. ${DE_FUERA}`);
  if (d.length > 10) return no(`${d.length - 10 === 1 ? 'Sobra 1 dígito' : `Sobran ${d.length - 10} dígitos`}: son 10. ${DE_FUERA}`);
  if (/^[01]/.test(d)) return no(`Revisa el número: son 10 dígitos con tu lada. ${DE_FUERA}`);
  return { ok: true, vacio: false, numero: d, error: '' };
}

/** Lo que queda en el campo. antes: cuántos dígitos tenía. tope: no cupo la tecla. */
export function mascara(valor, antes = 0) {
  if (conMas(valor)) {
    const d = digitosDeFuera(valor), mx = /^521?\d{10}$/.test(d) && d.length - antes !== 1 ? sinLada(d) : null;
    if (mx) return { valor: bonito(mx), tope: false };
    const max = d.startsWith('52') ? 12 : 15;
    return d.length > max && d.length - antes === 1 ? { valor: `+${d.slice(0, max)}`, tope: true } : { valor: `+${d}`, tope: false };
  }
  const d = sinLada(valor);
  if (d.length <= 10) return { valor: bonito(d), tope: false };
  // Una tecla de más no entra. Un número pegado se deja completo, para corregirlo.
  return d.length - antes === 1 ? { valor: bonito(d.slice(0, 10)), tope: true } : { valor: d, tope: false };
}

/* Los campos con selector de país (registro, programas, tienda). Un contacto
   guardado con lada elige su país; en México, 10 dígitos. */
export function conPais(valor, pais, antes, { AsYouType, parsePhoneNumberFromString }) {
  const d = soloDigitos(valor);
  if (conMas(valor)) {
    const p = parsePhoneNumberFromString(`+${digitosDeFuera(valor)}`);
    if (p?.isValid?.() && p.country && p.nationalNumber) return { pais: p.country, valor: new AsYouType(p.country).input(String(p.nationalNumber)) };
    return { pais, valor: `+${digitosDeFuera(valor).slice(0, 15)}` };
  }
  const n = pais === 'MX' ? sinLada(d) : d, max = ['MX', 'US', 'CA', 'AR'].includes(pais) ? 10 : 15;
  if (n.length > max && n.length - antes !== 1) return { pais, valor: n };
  return { pais, valor: new AsYouType(pais).input(n.slice(0, max)) };
}
/** Por qué no pasa, cuando es de México y no son 10. '' si no es por eso. */
export function cuantosFaltan(valor, pais) {
  if (pais !== 'MX' || conMas(valor)) return '';
  const n = sinLada(valor).length;
  return n === 10 ? '' : n < 10 ? `Te falta${10 - n === 1 ? ' 1 dígito' : `n ${10 - n} dígitos`}: son 10.` : `Sobra${n === 11 ? ' 1 dígito' : `n ${n - 10} dígitos`}: son 10.`;
}

// ---- En la pantalla ----
const cuenta = new WeakMap();
export const numeroDe = campo => revisaTelefono(campo?.value).numero;

function nota(campo, texto) {
  let n = campo.nextElementSibling;
  if (!n?.classList.contains('tel-nota')) {
    if (!texto) { campo.removeAttribute('aria-invalid'); return; }
    n = document.createElement('small');
    n.className = 'tel-nota'; n.setAttribute('role', 'status');
    n.style.cssText = 'display:block;margin:6px 0 0;font-size:13px;font-weight:600;line-height:1.35;letter-spacing:0;text-transform:none;color:var(--tel-nota,var(--tos-peligro))';
    campo.after(n);
  }
  n.textContent = texto; n.hidden = !texto; n.style.display = texto ? 'block' : 'none';
  if (texto) campo.setAttribute('aria-invalid', 'true'); else campo.removeAttribute('aria-invalid');
}

/** Dice si todos los teléfonos a la vista están completos; si no, lleva al primero. */
export function telefonosListos(raiz = document) {
  const campos = raiz.matches?.('[data-tel]') ? [raiz] : [...raiz.querySelectorAll('[data-tel]')];
  for (const campo of campos) {
    if (!campo.offsetParent) continue;
    const r = revisaTelefono(campo.value);
    if (!r.ok) { nota(campo, r.error); campo.focus(); return false; }
  }
  return true;
}

export function cuidaTelefonos(doc = document) {
  if (cuenta.has(doc)) return;
  cuenta.set(doc, true);
  const suyo = e => e.target?.matches?.('input[data-tel]') ? e.target : null;
  doc.addEventListener('focusin', e => { const c = suyo(e); if (c) cuenta.set(c, soloDigitos(c.value).length); }, true);
  // En captura: lo que la página lea del campo ya viene arreglado.
  doc.addEventListener('input', e => {
    const c = suyo(e); if (!c) return;
    const hasta = c.selectionStart ?? c.value.length, izquierda = soloDigitos(c.value.slice(0, hasta)).length, alFinal = hasta === c.value.length;
    // Pegar o autollenar no es teclear: ahí nunca se recorta.
    const tecla = e.inputType === 'insertCompositionText' || (e.inputType === 'insertText' && (e.data?.length ?? 0) <= 2);
    const { valor, tope } = mascara(c.value, tecla ? cuenta.get(c) ?? 0 : -99);
    if (c.value !== valor) {
      c.value = valor;
      if (!alFinal && document.activeElement === c) {
        let i = 0; for (let n = 0; i < valor.length && n < izquierda; i++) if (/\d/.test(valor[i])) n++;
        c.setSelectionRange(i, i);
      }
    }
    cuenta.set(c, soloDigitos(valor).length);
    nota(c, tope && !conMas(valor) ? `Son 10 dígitos. ${DE_FUERA}` : '');
  }, true);
  // La nota espera un momento: si saliera al soltar el campo, el botón que están
  // tocando se movería debajo del dedo.
  doc.addEventListener('focusout', e => {
    const c = suyo(e); if (!c) return;
    setTimeout(() => { if (c.isConnected && doc.activeElement !== c) nota(c, revisaTelefono(c.value).error); }, 350);
  }, true);
}
