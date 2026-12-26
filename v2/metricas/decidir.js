/* MÉTRICAS · REGISTRO, TIENDA Y EQUIPO (26/12/2026, h177). Presidencia: "arma
   las 6 cosas" y "quién del staff cuándo fue la última vez que entró y cuántas
   veces entró en el mes". Registro y Tienda son totales anónimos; las entradas
   del staff van con nombre y sólo las recibe Presidencia. */
import { rpc, $, navItems } from '/v2/shell.js';
import { esc } from '/v2/metricas/crecimiento.js';
import { ligaPublica } from '/v2/club-publico.js';
import { suma, de100, pasosDelRegistro, dondeSeSalen, origenes, productosDeTienda, haceCuanto, segundos } from '/v2/metricas/decidir-calculo.js';

const num = n => new Intl.NumberFormat('es-MX').format(n || 0);
const fecha = d => new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short' }).format(new Date(`${d}T12:00:00`)).replace('.', '');
const cuando = x => new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'America/Mexico_City' }).format(new Date(x));
const kpi = (t, ayuda, valor, nota = '') => `<article class="met-kpi"><header><h3>${t}</h3><p>${ayuda}</p></header><strong class="met-valor">${valor}</strong>${nota ? `<p class="met-kpi-nota">${nota}</p>` : ''}</article>`;
const bloque = (id, titulo, sub, cuerpo) => `<section class="met-bloque" aria-labelledby="${id}T"><h2 id="${id}T">${titulo}</h2>${sub ? `<p class="met-bloque-sub">${sub}</p>` : ''}${cuerpo}</section>`;
const fila = (t, valor, ancho, nota, clase = '') => `<li${clase ? ` class="${clase}"` : ''}><span>${t}</span><strong>${valor}</strong><i aria-hidden="true"><em style="width:${Math.min(100, ancho || 0)}%"></em></i>${nota ? `<small>${nota}</small>` : ''}</li>`;
const lista = (id, filas) => `<ol class="met-home-lista" id="${id}">${filas.join('')}</ol>`;
const nadaAun = t => `<p class="met-vacio">${t}</p>`;
const medida = d => `<p class="met-nota">Se mide desde el ${fecha(d.midiendoDesde)}. Son visitas, no personas, y nunca se guarda lo que escriben.</p>`;

/* Cada sección: su periodo, su carga y su dibujo. */
function seccion({ el, periodo, cuerpo, pide, pinta }) {
  let dias = 28, vuelta = 0;
  const botones = () => { $(periodo).innerHTML = [7, 28, 90].map(d => `<button type="button" data-dias="${d}" aria-pressed="${d === dias}">${d} días</button>`).join(''); };
  const carga = async () => {
    const mia = ++vuelta; botones();
    try { const datos = await pide(dias); if (mia === vuelta) $(cuerpo).innerHTML = pinta(datos, dias); return true; }
    catch (e) {
      if (/not authorized/i.test(e?.message || '')) return false;
      console.warn(cuerpo, e); if (mia === vuelta) $(cuerpo).innerHTML = nadaAun('No se pudieron cargar estos números. Intenta de nuevo en un momento.'); return true;
    }
  };
  $(el).addEventListener('click', e => { const b = e.target.closest('[data-dias]'); if (b && Number(b.dataset.dias) !== dias) { dias = Number(b.dataset.dias); carga(); } });
  return carga;
}

/* ---- Registro ---- */
const LIGAS = [['instagram', 'Instagram'], ['facebook', 'Facebook'], ['tiktok', 'TikTok'], ['whatsapp', 'WhatsApp'], ['qr', 'Lona o volante'], ['patrocinador', 'Patrocinador']];
function pintaRegistro([d, c]) {
  const abrio = suma(d, 'abrio'), empezo = suma(d, 'empezo'), intento = suma(d, 'intento'), termino = suma(d, 'termino'), peor = dondeSeSalen(d), pct = (n, b) => de100(n, b) == null ? '' : `${de100(n, b)} de cada 100`;
  const medido = d.midiendoDesde ? `
    ${peor ? `<p class="met-aviso"><strong>Donde más se atoran: ${peor.t}.</strong> ${num(peor.sinLlenar)} de ${num(peor.base)} que empezaron no lo llenaron.</p>` : ''}
    <ol class="met-embudo" id="regEmbudo">${[['Abrieron el registro', abrio, ''], ['Empezaron a llenarlo', empezo, pct(empezo, abrio)], ['Tocaron Enviar', intento, pct(intento, abrio)], ['Terminaron', termino, pct(termino, abrio)]]
      .map(([t, n, s], i) => `<li><span class="met-paso-n">${i + 1}</span><div><p>${t}</p><strong>${num(n)}</strong><small>${s}</small></div></li>`).join('')}</ol>
    ${suma(d, 'fallo') ? `<p class="met-aviso">${num(suma(d, 'fallo'))} ${suma(d, 'fallo') === 1 ? 'vez falló' : 'veces falló'} al enviarse. Avísanos si sigue subiendo.</p>` : ''}
    ${bloque('regCampos', 'Qué llenan y qué dejan', 'De cada 100 que empezaron, cuántos llenaron cada dato.', empezo ? lista('regCamposL', pasosDelRegistro(d).map(p => fila(p.t, `${p.porCien}%`, p.porCien, p.falta ? `${num(p.falta)} tocaron Enviar sin llenarlo` : '', peor?.k === p.k ? 'peor' : ''))) : nadaAun('Todavía nadie lo ha empezado en este periodo.'))}
    ${bloque('regOrigen', 'De dónde llegan', 'Cuántos abrieron el registro y cuántos lo terminaron, según la liga que tocaron.', lista('regOrigenL', origenes(d).map(o => fila(o.t, num(o.abrio), de100(o.abrio, abrio), `${num(o.termino)} ${o.termino === 1 ? 'terminó' : 'terminaron'}`))))}
    ${medida(d)}` : nadaAun('Todavía no hay visitas contadas. Empieza en cuanto alguien abra el registro.');
  const dias = c.medianaDias == null ? null : Math.round(c.medianaDias);
  return `${medido}
    ${bloque('regLigas', 'Ligas para compartir', 'Usa una distinta en cada lugar y aquí verás cuál trae gente.', `<div class="met-ligas">${LIGAS.map(([k, t]) => `<button type="button" data-liga="${k}">${t}</button>`).join('')}</div><div id="regLigaCaja" class="met-liga" aria-live="polite" hidden></div>`)}
    ${bloque('regCancha', 'Del registro a la cancha', `Quienes se registraron en los últimos ${c.dias} días y qué pasó después.`, `<ol class="met-embudo" id="regCanchaE">${[['Se registraron', c.registros, ''], ['Vinieron', c.vinieron, pct(c.vinieron, c.registros)], ['Se inscribieron', c.inscritos, pct(c.inscritos, c.registros)]]
      .map(([t, n, s], i) => `<li><span class="met-paso-n">${i + 1}</span><div><p>${t}</p><strong>${num(n)}</strong><small>${s}</small></div></li>`).join('')}</ol>
      ${c.sinMover ? `<p class="met-aviso"><strong>${num(c.sinMover)} ${c.sinMover === 1 ? 'sigue' : 'siguen'} como «Nuevo» desde hace más de 2 días.</strong> Escríbeles o muévelos en Fichajes. <a href="/prospectos/">Abrir Fichajes</a></p>` : ''}
      ${dias == null ? '' : `<p class="met-nota">${dias === 0 ? 'La mayoría queda de alta el mismo día que se registra: casi siempre llenan el formulario cuando ya decidieron entrar.' : `Lo normal: ${dias} ${dias === 1 ? 'día' : 'días'} entre registrarse y quedar de alta.`}</p>`}
      ${c.canales.length ? '<p class="met-bloque-sub">Lo que contestaron en «¿Cómo nos conociste?»</p>' + lista('regCanales', c.canales.map(x => fila(esc(x.canal), num(x.registros), de100(x.registros, c.registros), `${num(x.inscritos)} ${x.inscritos === 1 ? 'se inscribió' : 'se inscribieron'}`))) : ''}`)}`;
}
async function enseñaLiga(k, ctx) {
  const caja = $('regLigaCaja'), liga = ligaPublica('/registro/', ctx, { utm_source: k });
  document.querySelectorAll('[data-liga]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.liga === k)));
  caja.hidden = false; caja.innerHTML = `<input readonly aria-label="Liga del registro" value="${esc(liga)}"><button type="button" data-copia>Copiar liga</button>`;
  if (k !== 'qr' && k !== 'patrocinador') return;
  try {
    const { default: qrcode } = await import('/vendor/qrcode.mjs'), q = qrcode(0, 'M'); q.addData(liga); q.make();
    if (caja.querySelector('input')?.value !== liga) return;
    caja.insertAdjacentHTML('beforeend', `<img alt="Código QR del registro" src="${q.createDataURL(12, 48)}"><a class="met-liga-baja" download="qr-registro-${k}.gif" href="${q.createDataURL(24, 96)}">Descargar QR</a>`);
  } catch (e) { console.warn('qr', e); }
}

/* ---- Tienda ---- */
function pintaTienda(d) {
  if (!d.midiendoDesde) return nadaAun('Todavía no hay visitas contadas. Empieza en cuanto alguien abra la tienda.');
  const abrio = suma(d, 'abrio'), pct = n => de100(n, abrio) == null ? '' : `${de100(n, abrio)} de cada 100`, prods = productosDeTienda(d), max = Math.max(1, ...prods.map(p => p.ver)), sin = prods.filter(p => p.alerta);
  return `<ol class="met-embudo">${[['Abrieron la tienda', abrio, ''], ['Agregaron algo', suma(d, 'agrego'), pct(suma(d, 'agrego'))], ['Fueron a pedir', suma(d, 'pagar'), pct(suma(d, 'pagar'))], ['Levantaron su pedido', suma(d, 'pidio'), pct(suma(d, 'pidio'))]]
      .map(([t, n, s], i) => `<li><span class="met-paso-n">${i + 1}</span><div><p>${t}</p><strong>${num(n)}</strong><small>${s}</small></div></li>`).join('')}</ol>
    ${sin.length ? `<p class="met-aviso"><strong>Lo ven y nadie lo pide:</strong> ${sin.slice(0, 5).map(p => esc(p.nombre)).join(', ')}. Revisa precio, foto o tallas.</p>` : ''}
    ${bloque('tieProd', 'Producto por producto', 'Cuántas veces lo abrieron, lo agregaron y lo pidieron.', prods.length ? lista('tieProdL', prods.slice(0, 20).map(p => fila(esc(p.nombre), num(p.ver), (p.ver / max) * 100, `${num(p.agrego)} lo agregaron · ${num(p.pidio)} lo pidieron`, p.alerta ? 'peor' : ''))) : nadaAun('Nadie ha abierto un producto en este periodo.'))}
    ${origenes(d).length ? bloque('tieOrigen', 'De dónde llegan', '', lista('tieOrigenL', origenes(d).map(o => fila(o.t, num(o.abrio), de100(o.abrio, abrio), `${num(o.pidio)} ${o.pidio === 1 ? 'pidió' : 'pidieron'}`)))) : ''}${medida(d)}`;
}

/* ---- Equipo ---- */
const nombreModulo = c => navItems.find(x => x.code === c)?.label || c.replace(/_/g, ' ');
function pintaEquipo([uso, salud, st], dias) {
  const mods = uso.modules || [], max = Math.max(1, ...mods.map(m => m.opens)), abiertos = new Set(mods.map(m => m.module));
  const sinUso = navItems.filter(x => !abiertos.has(x.code) && !x.fueraDelMenu).map(x => x.label);
  const lentos = salud.filter(s => s.avgMs > 4000 || s.errors > 0).sort((a, b) => b.errors - a.errors || b.avgMs - a.avgMs);
  const gente = (st?.personas || []).map(p => ({ ...p, h: haceCuanto(p.ultima) })), semana = gente.filter(p => p.h.estado === 'activo').length;
  const parcial = st && (!st.desde || st.desde > st.mes);
  return `${st ? bloque('eqGente', 'Quién entra', `${semana} de ${gente.length} entraron en los últimos 7 días.`, `<ul class="met-gente" id="eqGente">${gente.map(p => `<li><div><strong>${esc(p.nombre)}</strong><small>${esc(p.rol)}</small></div><div><b class="${p.h.estado}">${p.h.t}</b><small>${p.ultima ? cuando(p.ultima) : 'Falta que abra su cuenta'}</small></div><p>${p.entradas ? `<strong>${num(p.entradas)}</strong> ${p.entradas === 1 ? 'entrada' : 'entradas'} este mes, en ${num(p.dias)} ${p.dias === 1 ? 'día' : 'días'}` : parcial ? 'Sin entradas contadas todavía' : 'No ha entrado este mes'}</p></li>`).join('')}</ul>
      <p class="met-nota">${parcial ? `Las entradas del mes se cuentan ${st.desde ? `desde el ${fecha(st.desde)}` : 'a partir de hoy'}; la última vez sí viene de antes. ` : ''}Una entrada es abrir la app después de 30 minutos sin usarla. Esta lista sólo la ve Presidencia.</p>`) : ''}
    ${bloque('eqMods', 'Qué usan', `Últimos ${dias} días. ${num(uso.users)} ${uso.users === 1 ? 'persona usó' : 'personas usaron'} la app.`, mods.length ? lista('eqModsL', mods.slice(0, 15).map(m => fila(esc(nombreModulo(m.module)), num(m.opens), (m.opens / max) * 100, `${num(m.users)} ${m.users === 1 ? 'persona' : 'personas'}`))) : nadaAun('Sin uso en este periodo.'))}
    ${sinUso.length ? bloque('eqSin', 'Lo que nadie abrió', 'Candidatos a explicar mejor o a quitar.', `<p class="met-sin-uso" id="eqSin">${sinUso.map(esc).join(' · ')}</p>`) : ''}
    ${bloque('eqSalud', 'Qué tarda o falla', 'Tarda: más de 4 segundos en abrir, en promedio.', lentos.length ? lista('eqSaludL', lentos.map(s => fila(esc(nombreModulo(s.module)), s.avgMs == null ? '—' : segundos(s.avgMs), (s.avgMs || 0) / 100, s.errors ? `${num(s.errors)} ${s.errors === 1 ? 'pantalla con error' : 'pantallas con error'}` : 'Sin errores'))) : nadaAun(salud.length ? 'Todo abre rápido y sin errores.' : 'Todavía no hay tiempos medidos. Empieza a contar desde hoy.'))}`;
}

const cargas = {};
export async function montaRegistro({ ctx }) {
  const org = ctx.organization_id;
  $('secRegistro').addEventListener('click', async e => {
    const l = e.target.closest('[data-liga]'), c = e.target.closest('[data-copia]');
    if (l) enseñaLiga(l.dataset.liga, ctx);
    if (c) { const i = c.parentElement.querySelector('input'); try { await navigator.clipboard.writeText(i.value); c.textContent = 'Copiada'; } catch { i.select(); c.textContent = 'Mantén presionado para copiar'; } }
  });
  cargas.registro = seccion({ el: 'secRegistro', periodo: 'registroPeriodo', cuerpo: 'registroCuerpo', pinta: pintaRegistro, pide: d => Promise.all([rpc('v2_publico_resumen', { organization_id: org, lugar: 'registro', days: d }), rpc('v2_registro_a_cancha', { organization_id: org, days: 90 })]) });
  return cargas.registro();
}
export async function montaTienda({ ctx }) {
  cargas.tienda = seccion({ el: 'secTienda', periodo: 'tiendaPeriodo', cuerpo: 'tiendaCuerpo', pinta: pintaTienda, pide: d => rpc('v2_publico_resumen', { organization_id: ctx.organization_id, lugar: 'tienda', days: d }) });
  return cargas.tienda();
}
export async function montaEquipo({ ctx }) {
  const org = ctx.organization_id;
  cargas.equipo = seccion({ el: 'secEquipo', periodo: 'equipoPeriodo', cuerpo: 'equipoCuerpo', pinta: pintaEquipo, pide: d => Promise.all([rpc('v2_usage_summary', { organization_id: org, days: d }), rpc('v2_usage_health_summary', { organization_id: org, days: d }),
    ctx.role === 'Presidencia' ? rpc('v2_staff_entradas', { organization_id: org }).catch(e => { console.warn('entradas', e); return null; }) : null]) });
  return cargas.equipo();
}
export const recarga = k => () => cargas[k]?.();
