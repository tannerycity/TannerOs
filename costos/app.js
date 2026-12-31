/* /costos: precios de la Academia y calculadora del primer pago (20/10/2026).
 * Pública, sin sesión y sin pedirle nada al servidor: los precios viven en
 * costos/tarifas.js y las cuentas en costos/calculo.js. Esta capa sólo pinta
 * y escucha. */
import { SUPABASE_LLAVE, SUPABASE_URL } from '../v2/config-supabase.js';
import '/v2/tema.js';
import { TARIFAS, aplicaPrecios, nombreOpcion, porClase } from '/costos/tarifas.js';
import { MESES as MESES_INSC, cotiza, dinero, textoCotizacion, ligaWhatsApp, fechaLarga, fechaCorta, mesDe, mesSiguiente, leeFecha } from '/costos/calculo.js';
import { cuidaTelefonos, telefonosListos, numeroDe } from '/v2/telefono.js';

const $ = id => document.getElementById(id);
// Modo staff (?para=familia, 21/10/2026): "a veces no estoy o no está quien
// dice los costos". Cualquiera del club cotiza aquí y se lo manda al papá por
// WhatsApp con el link de registro. No se guarda nada: si el papá se inscribe,
// entra por el registro de siempre.
const STAFF = new URLSearchParams(location.search).get('para') === 'familia';
const registroUrl = () => `${location.origin}/registro/`;
const telPapa = () => { const n = numeroDe($('coTelPapa')); return n.length === 10 && !n.startsWith('+') ? `52${n}` : n.replace('+', ''); };
const ligaAlPapa = texto => `https://wa.me/${telPapa()}?text=${encodeURIComponent(`Hola, te comparto la cotización de Tannery City.\n\n${texto}\n\nPara inscribirlo: ${registroUrl()}`)}`;
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
let T = TARIFAS, CAT = T.categorias;

const hoyISO = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
const estado = { n: 0, hijos: [], fecha: hoyISO(), nueva: null };
const ajustaHijos = n => { estado.n = n; estado.hijos = Array.from({ length: n }, (_, i) => estado.hijos[i] || { categoria: null, opcion: null }); };
const catDe = clave => CAT.find(c => c.clave === clave);

/* ---------- Precios ---------- */
// Cada opción: días por semana, mensualidad y el precio por clase (calculado).
function tarjetaCategoria(c) {
  const filas = c.opciones.map(o => `<tr><th scope="row">${esc(nombreOpcion(o))}<small>${dinero(porClase(o))} por clase</small></th><td>${dinero(o.mensualidad)}<small>al mes</small></td></tr>`).join('');
  return `<article class="co-plan" data-plan="${esc(c.clave)}"><header><h3 class="cond">${esc(c.nombre)}</h3><small>${esc([c.edades, c.lema].filter(Boolean).join(' · '))}</small></header>
    <table><tbody>${filas}<tr class="co-insc"><th scope="row">Inscripción</th><td>${dinero(c.inscripcion)}</td></tr></tbody></table>
    ${T.incluyeInscripcion ? `<p class="co-incluye">La inscripción incluye ${esc(T.incluyeInscripcion.toLowerCase())}.</p>` : ''}</article>`;
}
// "1 Tanner de 4 días + 1 Baby Tanner de 3 días": lo que lleva un paquete del tarifario.
function lleva(x) {
  if (!Array.isArray(x.miembros)) return '';
  const cuenta = new Map();
  x.miembros.forEach(m => { const k = `${m.categoria}:${m.dias}`; cuenta.set(k, (cuenta.get(k) || 0) + 1); });
  return [...cuenta].map(([k, n]) => { const [cl, d] = k.split(':'); const c = catDe(cl);
    return `${n} ${esc(c ? c.nombre.replace(/s$/, n === 1 ? '' : 's') : cl)} de ${d} días`; }).join(' + ');
}
/* Inscripción según el mes de ingreso (Presidencia, 31/12/2026). */
function tablaInscripcion() {
  const t = Array.isArray(T.inscripcionPorTemporada) ? T.inscripcionPorTemporada : [];
  const base = T.inscripcion?.individual;
  if (!t.length || base == null) return '';
  const rango = (d, h) => `${MESES_INSC[d - 1].replace(/^./, x => x.toUpperCase())} a ${MESES_INSC[h - 1]}`;
  const primero = Math.min(...t.map(x => x.desde));
  const filas = [...(primero > 1 ? [[rango(1, primero - 1), base]] : []), ...t.map(x => [rango(x.desde, x.hasta), x.monto])];
  return `<section class="co-sec" aria-labelledby="coInscT"><p class="co-eyebrow">Tu lugar en el club</p><h2 id="coInscT" class="co-h2 cond">Inscripción</h2>
    <table class="co-tabla" id="coInscTabla"><thead><tr><th scope="col">Ingreso nuevo</th><th scope="col">Por niño</th></tr></thead><tbody>
    ${filas.map(([n, m]) => `<tr><th scope="row">${esc(n)}</th><td>${dinero(m)}</td></tr>`).join('')}
    ${T.reinscripcion != null ? `<tr class="co-insc"><th scope="row">Reinscripción<small>Familias actuales</small></th><td>${dinero(T.reinscripcion)}</td></tr>` : ''}
    </tbody></table></section>`;
}
function tablaPaquetes() {
  const p = T.paquetes;
  return `<section class="co-sec" aria-labelledby="coPaquetesT"><p class="co-eyebrow">Hermanos</p><h2 id="coPaquetesT" class="co-h2 cond">Paquetes familiares</h2>
    ${p.confirmado ? '' : '<p class="co-aviso" id="coPaqAviso"><b>Por confirmar.</b> Son tarifas que el club ha manejado; la administración las valida al inscribir. Si tu combinación no aparece, solicita una cotización.</p>'}
    <table class="co-tabla"><thead><tr><th scope="col">Combinación</th><th scope="col">Mensualidad</th></tr></thead><tbody>
    ${p.lista.map(x => `<tr><th scope="row">${esc(x.nombre)}${lleva(x) ? `<small>${lleva(x)}</small>` : ''}</th><td>${dinero(x.mensualidad)}${p.confirmado ? '' : ' <span class="co-pill">Por confirmar</span>'}</td></tr>`).join('')}
    ${T.inscripcion?.hermanos != null ? `<tr class="co-insc"><th scope="row">Inscripción de dos hermanos<small>Individual: ${dinero(T.inscripcion.individual)}</small></th><td>${dinero(T.inscripcion.hermanos)}</td></tr>` : ''}
    </tbody></table>
    ${T.reglas?.length ? `<ul class="co-reglas" id="coReglas">${T.reglas.map(r => `<li>${esc(r)}</li>`).join('')}</ul>` : ''}</section>`;
}

/* ---------- Cotizador de 3 toques (24/12/2026) ----------
   Presidencia: "un cotizador sencillo, súper sencillo... intuitivo 100%, no
   tanto texto". Antes eran un folleto y una calculadora pegados: portada,
   precios, avisos, tabla, 4 pasos (cuántos hijos, categoría, días, nuevo) y
   una cotización de 9 bloques. Ahora: un toque por hijo (categoría y días
   juntos), "¿es nuevo?" y el total siempre a la vista en una barra abajo. El
   desglose y la tabla de precios quedan plegados para quien los quiera. */
const opcion = (name, value, texto, sub, checked) => `<label class="co-op"><input type="radio" name="${name}" value="${value}"${checked ? ' checked' : ''}><span><b>${texto}</b>${sub ? `<small>${sub}</small>` : ''}</span></label>`;
function pintaHijos() {
  const box = $('coHijos');
  box.innerHTML = estado.hijos.map((h, i) => {
    const sel = h.categoria && h.opcion ? `${h.categoria}|${h.opcion}` : '';
    const quita = estado.n > 1 ? `<button type="button" class="co-quita" data-quita="${i}" aria-label="Quitar a hijo ${i + 1}">Quitar</button>` : '';
    // Por categoría: su nombre y edades arriba, y sus días como tarjetas cortas.
    const grupos = CAT.map(c => `<p class="co-cat-t">${esc(c.nombre)}${c.edades ? ` <small>${esc(c.edades.replace(/^De /, ''))}</small>` : ''}</p>
      <div class="co-ops dos">${c.opciones.map(o => { const valor = `${c.clave}|${o.clave}`; return opcion(`coPlan${i}`, esc(valor), `${o.dias} día${o.dias === 1 ? '' : 's'}`, `${dinero(o.mensualidad)} al mes`, sel === valor); }).join('')}</div>`).join('');
    return `<fieldset class="co-hijo" data-hijo="${i}"><legend><span>${estado.n > 1 ? `Hijo ${i + 1}` : 'Tu hijo'}</span>${quita}</legend>${grupos}</fieldset>`;
  }).join('');
  const mas = $('coAgregar');
  if (mas) mas.classList.toggle('hidden', estado.n >= T.maxHijos);
}
function calculadora() {
  return `<section class="co-calc" id="calculadora" aria-label="Cotizador">
    <form id="coForm" novalidate>
      <div id="coHijos"></div>
      <button type="button" class="co-agregar" id="coAgregar">+ Agregar otro hijo</button>
      <fieldset class="co-paso"><legend>¿Es nuevo en el club?</legend><div class="co-ops dos">
        ${opcion('coNueva', 'si', 'Sí, es nuevo', 'Inscripción + primer mes', estado.nueva === true)}
        ${opcion('coNueva', 'no', 'Ya está inscrito', 'Sólo mensualidad', estado.nueva === false)}
      </div></fieldset>
      <div class="co-paso${estado.nueva === true ? '' : ' hidden'}" id="coPasoFecha"><label class="co-fecha-fila" for="coFecha"><span>Entra el</span><b id="coFechaTxt">Elige la fecha</b><input id="coFecha" type="date" value="${estado.fecha}" required aria-label="Fecha de ingreso"></label></div>
    </form>
    <div id="coPaquete"></div>
    <details class="co-mas" id="coDesgloseBox"><summary>Ver desglose</summary><div id="coDesglose"></div></details>
  </section>
  <div id="coResultado" class="co-barra" aria-live="polite"></div>`;
}
function pintaResultado() {
  const box = $('coResultado'), des = $('coDesglose'), paqBox = $('coPaquete');
  const f = leeFecha(estado.fecha);
  $('coFechaTxt').textContent = f ? fechaLarga(f) : 'Elige la fecha';
  // La fecha sólo importa en nuevo ingreso: quien ya está inscrito paga el mes completo.
  $('coPasoFecha').classList.toggle('hidden', estado.nueva !== true);
  const c = cotiza({ hijos: estado.hijos, fechaIngreso: estado.fecha, nuevaInscripcion: estado.nueva ?? undefined }, T);
  if (c.error) {
    // Sin todas las respuestas no hay números: nada de totales de ejemplo.
    box.innerHTML = `<div class="co-pendiente"><b>Tu cotización aparece aquí</b><span>${esc(c.error)}</span></div>`;
    des.innerHTML = ''; paqBox.innerHTML = ''; $('coDesgloseBox').classList.add('hidden');
    return;
  }
  $('coDesgloseBox').classList.remove('hidden');
  const filas = [];
  filas.push(c.fecha ? [`Mensualidad de ${mesDe(c.fecha)}`, c.completo ? 'Mes completo' : `Proporcional: ${c.semanas} de ${c.base} semanas`, dinero(c.proporcionalIndividual)]
    : ['Mensualidad', 'Completa, la que acordaste al inscribirte', dinero(c.proporcionalIndividual)]);
  if (c.nuevaInscripcion) filas.push([`Inscripción`, `${c.detalle.length === 1 ? '1 alumno' : T.inscripcion?.hermanos != null ? `${c.detalle.length} hermanos` : `${c.detalle.length} alumnos`}${c.temporada ? ` · ingreso de ${MESES_INSC[c.temporada.desde - 1]} a ${MESES_INSC[c.temporada.hasta - 1]}` : ''}${T.incluyeInscripcion ? ` · incluye ${T.incluyeInscripcion.toLowerCase()}` : ''}`, dinero(c.inscripcion)]);
  if (c.paquete.estado === 'aplica') filas.push(['Ajuste familiar', c.paquete.paquete.nombre, dinero(c.ajusteFamiliar)]);
  paqBox.innerHTML = c.paquete.estado === 'referencia'
    ? `<p class="co-nota-paq" data-paquete="referencia"><b>Paquete ${esc(c.paquete.paquete.nombre)}: ${dinero(c.paquete.paquete.mensualidad)} al mes, por confirmar.</b> No está sumado.</p>`
    : c.paquete.estado === 'sin_tarifa'
      ? `<p class="co-nota-paq" data-paquete="sin_tarifa"><b>Paquete familiar: pide tu cotización.</b> El total va sin paquete.</p>`
      : c.paquete.motivo === 'tarifa_individual'
        ? `<p class="co-nota-paq" data-paquete="individual"><b>Sin paquete familiar:</b> con esos días cada hijo paga su tarifa.</p>`
        : c.paquete.estado === 'aplica' ? `<p class="co-nota-paq bien" data-paquete="aplica"><b>Paquete ${esc(c.paquete.paquete.nombre)}</b> ya va sumado.</p>` : '';
  des.innerHTML = `<p class="co-fecha-r">${c.fecha ? `Nuevo ingreso · entra el <b>${esc(fechaLarga(c.fecha))}</b>` : '<b>Alumno ya inscrito</b>'}</p>
    <ul class="co-hijos-r">${c.detalle.map(d => `<li><span>${estado.n > 1 ? `Hijo ${d.n}: ` : ''}${esc(d.categoria)}, ${esc(d.modalidad)}</span><b>${dinero(d.mensualidad)}/mes</b></li>`).join('')}</ul>
    <table class="co-desglose"><tbody>
    ${filas.map(([a, b, v]) => `<tr><th scope="row">${esc(a)}<small>${esc(b)}</small></th><td>${v}</td></tr>`).join('')}
    </tbody><tfoot><tr><th scope="row">${c.fecha ? 'Total del primer pago' : 'Total a pagar cada mes'}</th><td>${dinero(c.primerPago)}</td></tr></tfoot></table>
    ${c.fecha ? `<p class="co-desde">Desde ${esc(mesSiguiente(c.fecha))}: <b>${dinero(c.mensualidadRegular)}</b> al mes</p>` : ''}
    ${c.recargo ? `<p class="co-recargo" data-recargo>Si pagas después del día ${T.recargo.diaLimite}: <b id="coConRecargo">${dinero(c.mensualidadRegular + c.recargo)}</b> <small>(+${dinero(T.recargo.monto)}${c.detalle.length > 1 ? ' por cada hijo' : ''})</small></p>` : ''}
    <p class="co-nota" data-importante>${c.fecha ? 'Proporcional sólo en el primer mes de nuevo ingreso. ' : ''}${c.estimacion ? '<b>Estimación.</b> ' : ''}${esc(T.nota)}</p>`;
  box.innerHTML = `<div class="co-barra-in">
      <div class="co-barra-num"><small>${c.fecha ? 'Primer pago' : 'Cada mes'}</small><strong id="coTotal">${dinero(c.primerPago)}</strong>
        ${c.fecha ? `<span class="co-regular">luego <b id="coRegular">${dinero(c.mensualidadRegular)} ${T.moneda}</b> al mes</span>` : `<span class="co-regular hidden"><b id="coRegular">${dinero(c.mensualidadRegular)} ${T.moneda}</b></span>`}</div>
      ${STAFF
        ? `<div class="co-acciones co-staff"><input id="coTelPapa" data-tel type="tel" maxlength="24" inputmode="tel" autocomplete="off" placeholder="WhatsApp del papá" aria-label="WhatsApp del papá" value="${esc(estado.tel || '')}">
            <a class="co-btn wa" id="coWhats" href="#" target="_blank" rel="noopener" aria-disabled="true">Mandar</a><button type="button" class="co-btn sec" id="coCopiar">Copiar</button></div>`
        : `<div class="co-acciones"><a class="co-btn wa" id="coWhats" href="${esc(ligaWhatsApp(textoCotizacion(c, T), T, c.detalle.length))}" target="_blank" rel="noopener">Pedir info por WhatsApp</a><button type="button" class="co-btn sec" id="coCopiar" aria-label="Copiar mi cotización">Copiar</button></div>`}
    </div><p class="co-copiado hidden" id="coCopiado" role="status">Cotización copiada.</p>`;
  $('coCopiar').addEventListener('click', () => copia(STAFF ? `${textoCotizacion(c, T)}\n\nPara inscribirlo: ${registroUrl()}` : textoCotizacion(c, T)));
  if (STAFF) {
    cuidaTelefonos();
    const texto = textoCotizacion(c, T), wa = $('coWhats');
    const listo = () => { const ok = Boolean(telPapa()); wa.setAttribute('aria-disabled', String(!ok)); wa.href = ok ? ligaAlPapa(texto) : '#'; };
    $('coTelPapa').addEventListener('input', e => { estado.tel = e.target.value; listo(); });
    wa.addEventListener('click', e => { if (!telPapa()) { e.preventDefault(); if (telefonosListos($('coTelPapa'))) $('coTelPapa').focus(); } });
    listo();
  }
}
async function copia(texto) {
  let ok = false;
  try { await navigator.clipboard.writeText(texto); ok = true; } catch (_) {
    // Navegadores sin portapapeles moderno: el camino viejo.
    const ta = Object.assign(document.createElement('textarea'), { value: texto });
    ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.append(ta); ta.select();
    try { ok = document.execCommand('copy'); } catch (_) { ok = false; }
    ta.remove();
  }
  const aviso = $('coCopiado');
  aviso.textContent = ok ? 'Cotización copiada. Pégala donde quieras.' : 'No se pudo copiar. Mantén presionado el texto para copiarlo.';
  aviso.classList.remove('hidden');
  clearTimeout(copia.t); copia.t = setTimeout(() => aviso.classList.add('hidden'), 4000);
}

/* ---------- Página ---------- */
function pinta() {
  $('contenido').innerHTML = `<header class="co-hero co-hero-corto"><a class="co-volver" href="${STAFF ? '/taquilla/' : '/'}">${STAFF ? '‹ Taquilla' : '‹ Inicio'}</a>
      <img class="co-escudo" src="/brand/crest-gold.png" alt="" width="52" height="52">
      <h1 class="co-titulo cond">¿Cuánto pagarías?</h1>
      <p class="co-bajada">${STAFF ? 'Cotiza y mándaselo al papá por WhatsApp.' : 'Elige el plan de tu hijo y listo.'}</p>
      ${T.nombre ? `<p class="co-vigencia" id="coVigencia">${esc(T.nombre)}${T.vigenteDesde ? ` · desde ${esc(mesDe(leeFecha(T.vigenteDesde)))}` : ''}</p>` : ''}</header>
    <main class="co-main">
      ${calculadora()}
      <details class="co-mas co-precios"><summary>Ver tabla de precios y paquetes</summary>
        <section class="co-sec" aria-labelledby="coPreciosT"><h2 id="coPreciosT" class="co-h2 cond">Precios</h2>
          <div class="co-planes">${CAT.map(tarjetaCategoria).join('')}</div>
          <p class="co-importante claro" id="coImportante">${esc(T.notaProporcional)}</p>
          ${T.recargo ? `<p class="co-importante claro rojo" id="coRecargoNota"><b>Importante:</b> paga a más tardar el día ${T.recargo.diaLimite} de cada mes. Después del día ${T.recargo.diaLimite} se cobra un recargo de ${dinero(T.recargo.monto)}${T.recargo.porAlumno ? ' por cada mensualidad' : ''}.</p>` : ''}</section>
        ${tablaPaquetes()}
        ${tablaInscripcion()}
      </details>
      <p class="co-pie">¿Dudas? <a href="https://wa.me/${T.whatsapp.numero}" target="_blank" rel="noopener">${T.whatsapp.visible}</a> · <a href="/registro/">Inscribe a tu hijo</a></p>
    </main>`;
  if (!estado.n) ajustaHijos(1);
  pintaHijos(); pintaResultado();
  const form = $('coForm');
  form.addEventListener('change', e => {
    const t = e.target, name = t.name || '';
    if (name.startsWith('coPlan')) { const [cat, op] = t.value.split('|'), h = estado.hijos[Number(name.slice(6))]; h.categoria = cat; h.opcion = op; }
    else if (name === 'coNueva') estado.nueva = t.value === 'si';
    pintaResultado();
  });
  form.addEventListener('click', e => {
    const q = e.target.closest('[data-quita]');
    if (q) { estado.hijos.splice(Number(q.dataset.quita), 1); estado.n = estado.hijos.length; pintaHijos(); pintaResultado(); return; }
    if (e.target.closest('#coAgregar') && estado.n < T.maxHijos) {
      ajustaHijos(estado.n + 1); pintaHijos(); pintaResultado();
      form.querySelector(`[name="coPlan${estado.n - 1}"]`)?.focus();
    }
  });
  // La fecha recalcula al momento: nunca queda un importe de la fecha anterior.
  $('coFecha').addEventListener('input', e => { estado.fecha = e.target.value; pintaResultado(); });
  $('coFecha').addEventListener('click', e => { try { e.currentTarget.showPicker?.(); } catch (_) { /* el navegador abre el suyo */ } });
  $('cargando').classList.add('hidden'); $('contenido').classList.remove('hidden');
}
/* Los precios que Presidencia edita en Club › Costos públicos (h22). Una
   sola llamada, pública y sin sesión; si tarda o falla, se quedan los de
   costos/tarifas.js y la página sale igual. */
const SUPABASE = SUPABASE_URL;
const LLAVE_PUBLICA = SUPABASE_LLAVE;
async function preciosGuardados() {
  const corta = new AbortController(), t = setTimeout(() => corta.abort(), 3500);
  try {
    const r = await fetch(`${SUPABASE}/rest/v1/rpc/v2_public_costos`, { method: 'POST', signal: corta.signal,
      headers: { 'content-type': 'application/json', apikey: LLAVE_PUBLICA }, body: JSON.stringify({ club_key: 'tannery-city-fc' }) });
    return r.ok ? await r.json() : null;
  } catch (_) { return null; } finally { clearTimeout(t); }
}
T = aplicaPrecios(TARIFAS, await preciosGuardados()); CAT = T.categorias;
pinta();
