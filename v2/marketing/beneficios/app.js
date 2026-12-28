/* BENEFICIOS (28/12/2026). Presidencia: "a esa tarjeta le vamos a ir metiendo
 * beneficios... dónde estará toda su trazabilidad". Aquí se agregan, se manda la
 * tarjeta a cada familia y queda cada uso y cada cambio. Permisos: h186. */
import { bootstrapProtectedShell, rpc, $ } from '/v2/shell.js';
import { nombreDelClub } from '/v2/club.js';
import { ligaWhatsApp } from '/v2/pedido-mensajes.js';
import { hoyMexico } from '/v2/metricas/metricas.js';
import { quienEs } from '/v2/ideas/hero.js';
import { ligaDeTarjeta, mensajeFamilia, mensajeMarca, apellidoDeFamilia } from '/tarjeta/tarjeta.js';
import { resumen, porMarca, estadoDe, limiteEnPalabras, usosEnPalabras, cambioEnPalabras, usosCsv, fechaHora, dia } from '/v2/marketing/beneficios/beneficios.js';

const boot = await bootstrapProtectedShell({ active: 'beneficios', title: 'Beneficios' });
if (!boot) throw new Error('No access');
const org = boot.ctx.organization_id, op = { yo: quienEs(boot.ctx.display_name, boot.ctx.role) || '', club: nombreDelClub(boot.ctx) };
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const vacio = (t, s) => `<div class="cr-vacio"><strong>${t}</strong><p>${s}</p></div>`;
const dice = t => { $('bnMsg').textContent = t || ''; };
const sinAcentos = v => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const LLAVE = `tos:tarjeta:${org}`;
let d = null, vista = 'beneficios', abierta = null, busca = '', marca = '';
try { abierta = sessionStorage.getItem(LLAVE); if (abierta) vista = 'tarjetas'; } catch { /* sin almacenamiento */ }
const recuerda = k => { abierta = k; try { k ? sessionStorage.setItem(LLAVE, k) : sessionStorage.removeItem(LLAVE); } catch { /* igual sirve */ } };

const usoDe = b => { const u = d.uses.find(x => x.benefitId === b.id && !x.voidedAt); return b.uses ? `<button type="button" class="bn-liga" data-de-marca="${esc(b.sponsorId)}">${usosEnPalabras(b.uses)}</button>${u ? `<p>Último: ${esc(u.name)}, ${fechaHora(u.at)}</p>` : ''}` : '<p>Nadie lo ha usado</p>'; };

const VISTAS = {
  beneficios() {
    const l = porMarca(d), hoy = hoyMexico();
    return l.length ? `<div class="cr-tarjetas">${l.map(m => `<article class="bn-marca"><h2>${esc(m.name)}</h2><ul>${m.beneficios.map(b => `<li class="${b.live ? '' : 'apagado'}"><div class="bn-fila"><strong>${esc(b.title)}</strong><button type="button" class="bn-switch" role="switch" aria-checked="${!!b.active}" aria-label="${esc(b.title)}" data-pausa="${esc(b.id)}"><span>${b.active ? 'Activo' : 'Apagado'}</span><i></i></button></div><p>${b.active && !b.live ? `${estadoDe(b, hoy)} · ` : ''}${limiteEnPalabras(b.monthlyLimit)}</p>${usoDe(b)}${b.conditions ? `<p>${esc(b.conditions)}</p>` : ''}${b.place ? `<p>${esc(b.place)}</p>` : ''}${b.live && b.endsOn ? `<p>Hasta el ${dia(b.endsOn)}</p>` : ''}
        <div class="bn-acc"><button type="button" class="bn-liga" data-edita="${esc(b.id)}">Cambiar</button></div></li>`).join('')}</ul>
        ${m.pin ? `<div class="bn-clave"><span>Clave del negocio<br><b>${esc(m.pin)}</b></span><button type="button" class="bn-liga" data-clave="${esc(m.id)}">Cambiar clave</button></div>` : ''}
        ${m.beneficios.some(b => b.live) ? `<button type="button" class="cr-btn claro" style="width:100%" data-instrucciones="${esc(m.id)}">Enviarle cómo funciona</button>` : ''}</article>`).join('')}</div>`
      : vacio('Todavía no hay beneficios', d.brands.length ? 'Agrega el primero: eliges la marca y escribes qué les da a las familias.' : 'Primero da de alta la marca en Patrocinadores. Después regresa aquí.');
  },
  tarjetas() {
    const q = sinAcentos(busca).trim(), hay = d.benefits.some(b => b.live), l = d.cards.filter(c => c.valid && (!q || sinAcentos(`${c.name} ${c.folio}`).includes(q))).sort((a, b) => !!a.sentAt - !!b.sentAt || a.name.localeCompare(b.name, 'es'));
    return `${hay ? '' : '<p class="cr-ayuda">Agrega al menos un beneficio antes de enviar las tarjetas. Así la familia no la abre vacía.</p>'}<div class="bn-barra"><input id="bnBusca" type="search" placeholder="Buscar por nombre o folio" aria-label="Buscar por nombre o folio" value="${esc(busca)}"></div>`
      + (l.length ? `<div class="cr-tarjetas">${l.map(c => `<article class="cr-carta" data-card="${esc(c.id)}"><h2>${esc(c.name)}</h2><p class="cr-detalle">${esc(c.folio)} · ${usosEnPalabras(c.uses)}</p><p class="cr-porque">${c.openedAt ? `La abrió el ${dia(c.openedAt)}` : c.sentAt ? `Enviada el ${dia(c.sentAt)}, falta que la abra` : 'Falta enviarla'}</p>
        ${abierta === c.id ? '<div class="cr-pregunta" role="group" aria-label="¿La enviaste?"><strong>¿La enviaste?</strong><div><button type="button" class="cr-btn" data-si>Sí, la envié</button><button type="button" class="cr-btn claro" data-no>Todavía no</button></div></div>'
        : `${c.phone ? `<button type="button" class="cr-btn${c.sentAt ? ' claro' : ''}" data-envia${hay ? '' : ' disabled'}>${c.sentAt ? 'Enviar otra vez' : 'Enviar por WhatsApp'}</button>` : '<p class="cr-detalle">Falta su teléfono en la ficha.</p>'}<button type="button" class="bn-liga" data-renueva>Hacer una liga nueva</button>`}</article>`).join('')}</div>` : vacio(q ? 'Nadie con ese nombre' : 'Todavía no hay tarjetas', q ? 'Prueba con el apellido o el folio.' : 'Sale una por cada mamá, papá o tutor de un jugador activo.'));
  },
  usos() {
    const l = d.uses.filter(u => !marca || u.sponsorId === marca), con = d.brands.filter(b => d.uses.some(u => u.sponsorId === b.id));
    return d.uses.length ? `<div class="bn-barra"><select id="bnMarca" aria-label="Marca"><option value="">Todas las marcas</option>${con.map(b => `<option value="${esc(b.id)}"${b.id === marca ? ' selected' : ''}>${esc(b.name)}</option>`).join('')}</select><button type="button" class="cr-btn claro" data-excel>Descargar para Excel</button></div>
      <ul class="bn-hist">${l.map(u => `<li class="${u.voidedAt ? 'anulado' : ''}"><strong>${esc(u.benefit)}</strong><p>${esc(u.brand)} · ${fechaHora(u.at)}</p><p>${esc(u.name)} · ${esc(u.folio)}</p>${u.voidedAt ? `<p>Anulado${u.voidedBy ? ` por ${esc(u.voidedBy)}` : ''}: ${esc(u.voidReason)}</p>` : `<button type="button" class="bn-liga" data-anula="${esc(u.id)}">Anular</button>`}</li>`).join('')}</ul>${d.uses.length >= 500 ? '<p class="cr-ayuda">Se ven los 500 más recientes.</p>' : ''}`
      : vacio('Todavía no se usa ninguno', 'Cuando un negocio registre un beneficio, aquí sale la fecha, la marca y quién lo usó.');
  },
  cambios() {
    return d.log.length ? `<ul class="bn-hist">${d.log.map(e => `<li><strong>${esc(cambioEnPalabras(e))}</strong><p>${esc(e.actor || 'Sin nombre')} · ${fechaHora(e.at)}</p></li>`).join('')}</ul>` : vacio('Sin cambios todavía', 'Aquí queda quién agrega, cambia o pausa cada beneficio.');
  },
};
function pinta() {
  const r = resumen(d);
  $('bnResumen').innerHTML = [[r.activos, r.activos === 1 ? 'activo' : 'activos'], [`${r.enviadas} de ${r.tarjetas}`, 'tarjetas enviadas'], [r.usos, r.usos === 1 ? 'uso este mes' : 'usos este mes']].map(([n, t]) => `<div><strong>${n}</strong>${t}</div>`).join('');
  document.querySelector('[data-nuevo]').hidden = !d.brands.length;
  $('bnFiltros').innerHTML = [['beneficios', 'Beneficios', d.benefits.length], ['tarjetas', 'Tarjetas', r.tarjetas], ['usos', 'Usos', d.uses.length], ['cambios', 'Cambios', '']].map(([k, t, n]) => `<button type="button" data-vista="${k}" aria-pressed="${k === vista}">${t}${n === '' ? '' : ` <b>${n}</b>`}</button>`).join('');
  $('bnLista').innerHTML = VISTAS[vista]();
}
async function carga() {
  try { const r = await rpc('v2_tarjetas', { organization_id: org }); if (!r) throw new Error('Sin respuesta'); d = r; pinta(); }
  catch (e) { console.warn('Beneficios:', e); document.querySelector('[data-nuevo]').hidden = !d; $('bnLista').innerHTML = /not authorized/i.test(String(e?.message)) ? vacio('Beneficios es del equipo de Marketing', 'Aquí hay teléfonos de familias. Pide acceso a Presidencia.') : vacio('No se pudo cargar', 'Revisa tu internet y vuelve a abrir la pantalla.'); }
}
window.tosAlActualizar = carga;

const hoja = $('bnHoja');
function abre(b = null, sponsorId = '') {
  const v = b || {}, otro = v.monthlyLimit && v.monthlyLimit > 4;
  hoja.innerHTML = `<h2 id="bnHojaT">${b ? 'Cambiar beneficio' : 'Agregar beneficio'}</h2><form novalidate>
    <label>Marca<select name="sponsor"${b ? ' disabled' : ''} required><option value="">Elige</option>${d.brands.map(m => `<option value="${esc(m.id)}"${m.id === (v.sponsorId || sponsorId) ? ' selected' : ''}>${esc(m.name)}</option>`).join('')}</select>${b ? '' : '<small>¿No está? Agrégala primero en Patrocinadores.</small>'}</label>
    <label>¿Qué les da?<input name="title" maxlength="80" required placeholder="10% de descuento" value="${esc(v.title)}"></label>
    <label>Condiciones<textarea name="conditions" maxlength="300" placeholder="No aplica con otras promociones">${esc(v.conditions)}</textarea></label>
    <label>¿Dónde?<input name="place" maxlength="160" placeholder="Sucursal, dirección o en línea" value="${esc(v.place)}"></label>
    <div class="bn-dos"><label>Límite por tarjeta<select name="limit"><option value="">Sin límite</option>${[1, 2, 3, 4, ...(otro ? [v.monthlyLimit] : [])].map(n => `<option value="${n}"${n === v.monthlyLimit ? ' selected' : ''}>${n === 1 ? '1 vez' : `${n} veces`} al mes</option>`).join('')}</select></label>
    <label>Hasta<input name="ends" type="date" value="${esc(v.endsOn)}"><small>Vacío: sin fecha final</small></label></div>
    <p class="bn-error" role="alert"></p><div class="bn-pie"><button type="button" class="cr-btn claro" data-cierra>Cancelar</button><button class="cr-btn">Guardar</button></div></form>`;
  hoja.showModal();
  hoja.querySelector('[data-cierra]').onclick = () => hoja.close();
  hoja.querySelector('form').onsubmit = async e => {
    e.preventDefault(); const f = e.target.elements, mal = t => { hoja.querySelector('.bn-error').textContent = t; }, s = f.sponsor.value, titulo = f.title.value.trim();
    if (!s) { mal('Elige la marca.'); f.sponsor.focus(); return; } if (titulo.length < 3) { mal('Escribe qué les da.'); f.title.focus(); return; }
    if (f.ends.value && f.ends.value < (v.startsOn && v.startsOn > hoyMexico() ? v.startsOn : hoyMexico())) { mal('La fecha final ya pasó.'); f.ends.focus(); return; }
    const boton = hoja.querySelector('.bn-pie .cr-btn:last-child'); boton.disabled = true;
    try { await guarda({ ...v, sponsorId: s, title: titulo, conditions: f.conditions.value, place: f.place.value, monthlyLimit: Number(f.limit.value) || null, endsOn: f.ends.value || null }); hoja.close(); vista = 'beneficios'; await carga(); dice(b ? 'Listo, ya cambió en todas las tarjetas.' : 'Listo, ya sale en todas las tarjetas. Falta enviarle a la marca cómo funciona.'); }
    catch (x) { console.warn('Beneficios:', x); boton.disabled = false; mal('No se pudo guardar. Intenta otra vez.'); }
  };
}
const guarda = b => rpc('v2_tarjeta_beneficio', { organization_id: org, benefit_id: b.id || null, sponsor_id: b.sponsorId, title: b.title, conditions: b.conditions || null, place: b.place || null, starts_on: b.startsOn || null, ends_on: b.endsOn || null, monthly_limit: b.monthlyLimit || null, active: b.active ?? true });
const intenta = async (f, listo) => { try { await f(); await carga(); dice(listo); } catch (e) { console.warn('Beneficios:', e); dice('No se pudo. Intenta otra vez.'); } };
const abreWa = (tel, texto) => window.open(tel ? ligaWhatsApp(tel, texto) : `https://wa.me/?text=${encodeURIComponent(texto)}`, '_blank', 'noopener');

document.querySelector('[data-nuevo]').onclick = () => { if (d) abre(); };
$('bnFiltros').addEventListener('click', e => { const b = e.target.closest('[data-vista]'); if (!b) return; vista = b.dataset.vista; dice(''); pinta(); $('bnFiltros').querySelector(`[data-vista="${vista}"]`).focus({ preventScroll: true }); });
$('bnLista').addEventListener('input', e => { if (e.target.id !== 'bnBusca') return; busca = e.target.value; const p = e.target.selectionStart; pinta(); const i = $('bnBusca'); i.focus({ preventScroll: true }); i.setSelectionRange(p, p); });
$('bnLista').addEventListener('change', e => { if (e.target.id === 'bnMarca') { marca = e.target.value; pinta(); $('bnMarca').focus(); } });
$('bnLista').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return; const x = b.dataset, ben = d.benefits.find(y => y.id === (x.edita || x.pausa)), m = d.brands.find(y => y.id === (x.instrucciones || x.clave));
  if (x.edita) return abre(ben);
  if ('deMarca' in x) { vista = 'usos'; marca = x.deMarca; dice(''); pinta(); return; }
  if (x.pausa) { b.disabled = true; await intenta(() => guarda({ ...ben, active: !ben.active }), ben.active ? `Apagado: ${ben.title}. Ya no sale en las tarjetas ni se puede registrar.` : `Activo: ${ben.title}. Ya sale en las tarjetas.`); b.disabled = false; $('bnLista').querySelector(`[data-pausa="${x.pausa}"]`)?.focus({ preventScroll: true }); return; }
  if (x.instrucciones) return abreWa(m.phone, mensajeMarca({ contacto: m.contact, marca: m.name, ...op, clave: m.pin, beneficios: d.benefits.filter(y => y.sponsorId === m.id && y.live) }));
  if (x.clave) { if (await window.tosConfirm({ title: `¿Cambiar la clave de ${m.name}?`, message: 'La anterior deja de servir y hay que enviarle la nueva.', confirmText: 'Cambiar clave' })) await intenta(() => rpc('v2_tarjeta_clave', { organization_id: org, sponsor_id: m.id }), `Clave nueva para ${m.name}. Envíasela.`); return; }
  if (x.anula) { const motivo = await window.tosPrompt({ title: '¿Por qué lo anulas?', message: 'No se borra: queda en el historial con tu nombre.', confirmText: 'Anular' }); if (motivo === null || motivo === undefined || motivo === false) return; if (String(motivo).trim().length < 3) { dice('Escribe el motivo para anularlo.'); return; } await intenta(() => rpc('v2_tarjeta_anula', { organization_id: org, use_id: x.anula, reason: String(motivo).trim() }), 'Anulado. Ya no cuenta para la marca ni para la familia.'); return; }
  if ('excel' in x) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([usosCsv(d.uses.filter(u => !marca || u.sponsorId === marca))], { type: 'text/csv;charset=utf-8' })); a.download = `usos-tarjeta-${hoyMexico()}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); return; }
  const c = d.cards.find(y => y.id === b.closest('[data-card]')?.dataset.card); if (!c) return;
  if ('envia' in x) { abreWa(c.phone, mensajeFamilia({ nombre: c.name, ...op, liga: ligaDeTarjeta(location.origin, c.token), familia: window.__tosBranding?.playerNoun?.singular ? apellidoDeFamilia(window.__tosBranding) : '' })); recuerda(c.id); dice(''); pinta(); $('bnLista').querySelector('[data-si]')?.focus({ preventScroll: true }); return; }
  if ('no' in x) { recuerda(null); pinta(); return; }
  if ('si' in x) { recuerda(null); return intenta(() => rpc('v2_tarjeta_enviada', { organization_id: org, card_id: c.id }), `Anotado: ${c.name}.`); }
  if ('renueva' in x && await window.tosConfirm({ title: `¿Liga nueva para ${c.name}?`, message: 'La liga y el código anteriores dejan de servir. Hay que enviarle la nueva.', confirmText: 'Hacer liga nueva' })) await intenta(() => rpc('v2_tarjeta_renueva', { organization_id: org, card_id: c.id }), `Liga nueva lista. Envíasela a ${c.name}.`);
});
await carga();
