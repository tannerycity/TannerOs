// Fecha de nacimiento en tres listas: día, mes y año (23/12/2026).
// Presidencia: "esos calendarios se me hacen difíciles en la fecha de
// nacimiento... si no existen, pues que no existan. El 29 de febrero sí puede
// llegar a existir". Va en todos los formularios.
//
// El <input type="date"> sigue ahí, escondido, y es el que guarda el valor
// (AAAA-MM-DD): lo que lo lee, lo llena o le pone tope no cambia. Las listas
// sólo se escriben encima. Mientras falte una de las tres, el valor es ''.
export const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const dos = n => String(n).padStart(2, '0');
const parte = f => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(f || ''); return m ? { a: +m[1], m: +m[2], d: +m[3] } : null; };

// Sin año todavía, febrero ofrece 29: puede ser de un bisiesto.
export function diasDelMes(mes, anio) {
  if (!mes) return 31;
  return new Date(Date.UTC(anio || 2000, mes, 0)).getUTCDate();
}
// Hasta qué mes y qué día se puede elegir: nadie nace mañana.
export function topes({ mes, anio }, max) {
  const x = parte(max), mismoAnio = !!x && anio === x.a;
  return { meses: mismoAnio ? x.m : 12, dias: Math.min(diasDelMes(mes, anio), mismoAnio && mes === x.m ? x.d : 31) };
}
export function motivo({ dia, mes, anio }, max) {
  if (dia > diasDelMes(mes, 0)) return `El ${dia} de ${MESES[mes - 1].toLowerCase()} no existe. Elige otro día.`;
  if (dia > diasDelMes(mes, anio)) return `En ${anio} no hubo 29 de febrero. Revisa el día o el año.`;
  const t = topes({ mes, anio }, max);
  return mes > t.meses || dia > t.dias ? 'Esa fecha todavía no llega. Revísala.' : '';
}

const hoy = () => { const d = new Date(); return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`; };
const nativo = Object.getOwnPropertyDescriptor(globalThis.HTMLInputElement?.prototype || {}, 'value');

export function fechaNacimiento(campo) {
  if (!campo || campo.dataset.tresListas) return campo;
  campo.dataset.tresListas = '1';
  if (!document.getElementById('fnEstilo')) document.head.insertAdjacentHTML('beforeend', '<link id="fnEstilo" rel="stylesheet" href="/v2/fecha-nacimiento.css">');
  const caja = document.createElement('div');
  caja.className = 'fn'; caja.setAttribute('role', 'group'); caja.setAttribute('aria-label', 'Fecha de nacimiento');
  caja.innerHTML = ['Día', 'Mes', 'Año'].map(t => `<select class="fn-${t === 'Día' ? 'dia' : t === 'Mes' ? 'mes' : 'anio'}" aria-label="${t} de nacimiento"></select>`).join('') + '<small class="fn-aviso" role="alert" hidden></small>';
  const [dia, mes, anio] = caja.querySelectorAll('select'), aviso = caja.querySelector('.fn-aviso');
  for (const s of [dia, mes, anio]) s.required = campo.required;
  campo.required = false; campo.tabIndex = -1; campo.classList.add('fn-real'); campo.setAttribute('aria-hidden', 'true');
  campo.before(caja);
  // Un <label> con varios controles reenvía el toque al primero: aquí no.
  campo.closest('label')?.addEventListener('click', e => { if (!e.target.closest('select')) e.preventDefault(); });

  const tope = () => campo.max || hoy();
  const llena = (s, titulo, ops, valor) => {
    if (valor && !ops.some(([v]) => v === valor)) ops.push([valor, s === mes ? MESES[valor - 1] : valor]);
    s.innerHTML = `<option value="">${titulo}</option>` + ops.map(([v, t]) => `<option value="${v}">${t}</option>`).join('');
    s.value = valor || '';
  };
  const lee = () => ({ dia: +dia.value, mes: +mes.value, anio: +anio.value });
  const pinta = v => {
    const max = parte(tope()).a, min = parte(campo.min)?.a || max - 100, t = topes(v, tope());
    llena(anio, 'Año', Array.from({ length: max - min + 1 }, (_, i) => [max - i, max - i]), v.anio);
    llena(mes, 'Mes', MESES.slice(0, t.meses).map((x, i) => [i + 1, x]), v.mes);
    llena(dia, 'Día', Array.from({ length: t.dias }, (_, i) => [i + 1, i + 1]), v.dia);
    for (const s of [dia, mes, anio]) { s.disabled = campo.disabled; s.classList.toggle('fn-vacio', !s.value); }
  };
  const avisa = t => { aviso.textContent = t; aviso.hidden = !t; };
  let mio = false;
  const desdeCampo = () => { if (mio) return; const f = parte(nativo.get.call(campo)); avisa(''); pinta(f ? { dia: f.d, mes: f.m, anio: f.a } : { dia: 0, mes: 0, anio: 0 }); };

  caja.addEventListener('change', e => {
    e.stopPropagation();
    let v = lee();
    const no = motivo(v, tope());
    // Lo que no existe se quita: el día, y el mes si todavía no llega.
    if (no) { if (v.mes > topes(v, tope()).meses) v.mes = 0; v.dia = 0; }
    pinta(v); avisa(no);
    const completa = v.dia && v.mes && v.anio, antes = nativo.get.call(campo);
    const ahora = completa ? `${v.anio}-${dos(v.mes)}-${dos(v.dia)}` : '';
    if (ahora === antes) return;
    mio = true; nativo.set.call(campo, ahora);
    campo.dispatchEvent(new Event('input', { bubbles: true }));
    // 'change' es "ya terminó": a medias no, o se guardaría como borrada.
    if (completa || !(v.dia || v.mes || v.anio)) campo.dispatchEvent(new Event('change', { bubbles: true }));
    mio = false;
  });
  caja.addEventListener('input', e => e.stopPropagation());
  for (const ev of ['input', 'change']) campo.addEventListener(ev, desdeCampo);
  campo.addEventListener('focus', () => dia.focus());
  campo.form?.addEventListener('reset', () => setTimeout(desdeCampo));
  Object.defineProperty(campo, 'value', { configurable: true, get: () => nativo.get.call(campo), set: v => { nativo.set.call(campo, v); desdeCampo(); } });
  new MutationObserver(desdeCampo).observe(campo, { attributes: true, attributeFilter: ['disabled', 'min', 'max'] });
  desdeCampo();
  return campo;
}
