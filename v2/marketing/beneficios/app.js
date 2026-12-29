/* BENEFICIOS (28/12/2026). Presidencia: "a esa tarjeta le vamos a ir metiendo
 * beneficios... dónde estará toda su trazabilidad". Aquí se agregan, se manda la
 * tarjeta a cada familia y queda cada uso y cada cambio. Permisos: h186. */
import { bootstrapProtectedShell, rpc, $ } from '/v2/shell.js';
import { nombreDelClub } from '/v2/club.js';
import { ligaWhatsApp } from '/v2/pedido-mensajes.js';
import { hoyMexico } from '/v2/metricas/metricas.js';
import { quienEs, arteDelClub } from '/v2/ideas/hero.js';
import { ligaDeTarjeta, ligaDeEscaner, mensajeFamilia, mensajeMarca, mensajeBeneficio, apellidoDeFamilia } from '/tarjeta/tarjeta.js';
import { TIPOS, colorTipo, dibujo } from '/tarjeta/tipos.js';
import { resumen, filtra, pasa, grupoDe, ESTADOS, PERIODOS, enPeriodo, PASOS, enPaso, quienes, agotado, estadoDe, limiteEnPalabras, ejemploLimite, usosEnPalabras, cambioEnPalabras, usosCsv, fechaHora, dia } from '/v2/marketing/beneficios/beneficios.js';
import { datosDelMes, mensualPdf, mesesConUsos, nombreDeMes, nombreDelMensual } from '/v2/marketing/beneficios/reporte.js';
import { qrSvg } from '/v2/familias/gafete.js';
import { cuidaTelefonos } from '/v2/telefono.js';

cuidaTelefonos();

const boot = await bootstrapProtectedShell({ active: 'beneficios', title: 'Beneficios' });
if (!boot) throw new Error('No access');
const org = boot.ctx.organization_id, op = { yo: quienEs(boot.ctx.display_name, boot.ctx.role) || '', club: nombreDelClub(boot.ctx) };
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const vacio = (t, s) => `<div class="cr-vacio"><strong>${t}</strong><p>${s}</p></div>`;
const dice = t => { $('bnMsg').textContent = t || ''; };
const sinAcentos = v => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const LLAVE = `tos:tarjeta:${org}`;
let d = null, vista = 'beneficios', abierta = null, busca = '', periodo = '', suc = '', paso = '', f = { marca: '', estado: '', tipo: '', uso: '' };
try { abierta = sessionStorage.getItem(LLAVE); if (abierta) vista = 'tarjetas'; } catch { /* sin almacenamiento */ }
const recuerda = k => { abierta = k; try { k ? sessionStorage.setItem(LLAVE, k) : sessionStorage.removeItem(LLAVE); } catch { /* igual sirve */ } };

const conBeneficio = () => d.brands.filter(m => d.benefits.some(b => b.sponsorId === m.id));
/* Las mismas piezas que Jugadores: el número arriba, el nombre abajo. */
const opc = (k, on, t, n) => `<button type="button" data-f="${esc(k)}" aria-pressed="${on}"${n || on ? '' : ' disabled'}><b>${n}</b><span>${esc(t)}</span></button>`;
const deMarcas = (marcas, cuenta) => marcas.length > 1 || f.marca ? `<div class="fr-cats" role="group" aria-label="Marca">${opc('marca:', !f.marca, 'Todas', cuenta(''))}${marcas.map(m => opc(`marca:${m.id}`, f.marca === m.id, m.name, cuenta(m.id))).join('')}</div>` : '';
const deCuatro = (nombre, opciones, clave, puesto, cuenta) => `<div class="fr-pos" role="group" aria-label="${nombre}">${Object.entries(opciones).map(([k, t]) => opc(`${clave}:${k}`, puesto === k, t, cuenta(k))).join('')}</div>`;
const linea = (texto, puesto, pastillas = '', extra = '') => `<div class="fr-linea"><div class="filter-summary"><span class="fsum-count" role="status">${texto}</span>${pastillas}${puesto ? '<button type="button" class="fsum-clear" data-limpia>Limpiar</button>' : ''}</div>${extra}</div>`;
const pastilla = (k, t) => `<button type="button" class="fsum-pill" data-f="${k}:" aria-label="Quitar ${t}">${t}<i aria-hidden="true">×</i></button>`;
const USO = { con: 'Ya se usaron', sin: 'Nadie los ha usado' };
const cuantos = n => n === 1 ? '1 beneficio' : `${n} beneficios`;
const cartaDe = (b, hoy) => {
  const e = estadoDe(b, hoy), m = d.brands.find(x => x.id === b.sponsorId), p = b.total ? Math.min(100, Math.round(b.uses / b.total * 100)) : 0;
  return `<article class="bn-carta${b.live && !agotado(b) ? '' : ' apagado'}" style="${colorTipo(b.kind)}"><div class="bn-arte">${dibujo(b.kind, b.title)}<span>${e}</span></div>
    <div class="bn-cuerpo"><p class="bn-de">${esc(m?.name || 'Marca dada de baja')}</p><h2>${esc(b.title)}</h2><p>${limiteEnPalabras(b.monthlyLimit, b.limitPeriod, b.limitPer)}${b.live && b.endsOn ? `, hasta el ${dia(b.endsOn)}` : ''}</p>
    ${b.total ? `<div class="bn-avance"><strong>${b.uses} de ${b.total} usados</strong><div aria-hidden="true"><i style="width:${p}%"></i></div></div>` : `<p class="bn-cuantos">${b.uses ? usosEnPalabras(b.uses) : 'Nadie lo ha usado'}</p>`}
    <button type="button" class="cr-btn" data-quien="${esc(b.id)}">Ver quién lo usó</button>
    <div class="bn-fila"><button type="button" class="bn-liga" data-edita="${esc(b.id)}">Cambiar</button>${m?.pin && !f.marca && conBeneficio().length > 1 ? `<button type="button" class="bn-liga" data-escaner="${esc(m.id)}">Escáner</button>` : ''}<button type="button" class="bn-switch" role="switch" aria-checked="${!!b.active}" aria-label="${esc(b.title)}" data-pausa="${esc(b.id)}"><span>${b.active ? 'Prendido' : 'Apagado'}</span><i></i></button></div></div></article>`;
};

/* El escáner de cada marca, como su credencial: el negocio lo abre leyendo el
 * código con su cámara o con la liga que se le manda. */
const ICONOS = { wa: '<path d="M4 20l1.300-4.200A8 8 0 1 1 8.300 18.800z"/><path d="M9 9.500c.3 2.800 2.700 5.200 5.500 5.500l1-1.700-2-1-.9.700a5 5 0 0 1-1.600-1.600l.7-.9-1-2z"/>', copia: '<rect x="8.500" y="8.500" width="11.500" height="11.500" rx="2.500"/><path d="M15.500 8.500V6A2 2 0 0 0 13.500 4H6a2 2 0 0 0-2 2v7.500a2 2 0 0 0 2 2h2.500"/>', abre: '<path d="M4 8V5.500A1.500 1.500 0 0 1 5.500 4H8M16 4h2.500A1.500 1.500 0 0 1 20 5.500V8M20 16v2.500a1.500 1.500 0 0 1-1.500 1.500H16M8 20H5.500A1.500 1.500 0 0 1 4 18.500V16M7.500 12h9"/>', nueva: '<path d="M19.500 12a7.500 7.500 0 1 1-2.300-5.400L19.500 9M19.500 4.500V9H15"/>', bien: '<path d="m5 12.500 4.500 4.500L19 7.500"/>' };
ICONOS.baja = '<path d="M12 4v11M7.5 11 12 15.5 16.5 11M5 19.5h14"/>';
ICONOS.pin = '<path d="M12 21s7-6.2 7-11.5a7 7 0 0 0-14 0C5 14.8 12 21 12 21Z"/><circle cx="12" cy="9.5" r="2.5"/>';
const nSucursales = n => n === 1 ? '1 sucursal' : `${n} sucursales`;
const trazo = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONOS[k]}</svg>`;
let qrcode = null;
import('/vendor/qrcode.mjs').then(x => { qrcode = x.default; if (d && vista === 'beneficios') pinta(); }).catch(e => console.warn('QR:', e));
function credencial(m) {
  const liga = ligaDeEscaner(location.origin, m.token), sello = arteDelClub(window.__tosBranding).sello, vivo = d.benefits.some(b => b.sponsorId === m.id && b.live);
  return `<section class="bn-cred" aria-label="Escáner de ${esc(m.name)}"><div class="bn-pase"><div class="bn-pase-t">${sello ? `<img src="${esc(sello)}" alt="">` : ''}<span>${esc(op.club)}</span></div>
      <div class="bn-pase-n"><small>Escáner del negocio</small><h2>${esc(m.name)}</h2><p>Clave de respaldo <b>${esc(m.pin)}</b></p></div>
      <div class="bn-pase-q">${qrcode && m.token ? qrSvg(qrcode, liga).replace('Código QR del gafete', `Código para abrir el escáner de ${esc(m.name)}`) : ''}<small>Léelo para abrirlo</small></div></div>
    <div class="bn-usa"><p>${vivo ? `Envíaselo a ${esc(m.name)}. Con esto lee las tarjetas de las familias.` : 'Prende un beneficio de esta marca para enviarle su escáner.'}</p>
      ${vivo ? `<button type="button" class="bn-envia" data-instrucciones="${esc(m.id)}">${trazo('wa')}Enviar por WhatsApp</button>` : ''}
      <button type="button" class="bn-sucs" data-sucursales="${esc(m.id)}">${trazo('pin')}${m.branches?.length ? nSucursales(m.branches.length) : 'Agregar sucursales'}</button>
      <div><button type="button" data-copia="${esc(m.id)}">${trazo('copia')}<span>Copiar liga</span></button><a href="${esc(liga)}" target="_blank" rel="noopener">${trazo('abre')}<span>Abrirlo</span></a><button type="button" data-clave="${esc(m.id)}">${trazo('nueva')}<span>Cambiar liga</span></button></div></div></section>`;
}

const usosVistos = () => d.uses.filter(u => (!f.marca || u.sponsorId === f.marca) && enPeriodo(u.at, periodo) && (!suc || (u.branchId || 'sin') === suc));

const VISTAS = {
  beneficios() {
    if (!d.benefits.length) return vacio('Todavía no hay beneficios', 'Agrega el primero: eliges la marca y escribes qué les da a las familias.');
    const hoy = hoyMexico(), l = filtra(d.benefits, f, hoy), con = conBeneficio(), m = d.brands.find(x => x.id === f.marca) || (con.length === 1 ? con[0] : null), extra = [f.tipo && pastilla('tipo', TIPOS[f.tipo].t), f.uso && pastilla('uso', USO[f.uso])].filter(Boolean), icono = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M7 12h10M10 17h4"/></svg>';
    return `<div class="fr">${deMarcas(conBeneficio(), id => d.benefits.filter(b => (!id || b.sponsorId === id) && pasa(b, f, hoy, 'marca')).length)}${deCuatro('Estado', ESTADOS, 'estado', f.estado, k => d.benefits.filter(b => pasa(b, f, hoy, 'estado') && grupoDe(b, hoy) === k).length)}</div>
      ${linea(cuantos(l.length), Object.values(f).some(Boolean), extra.join(''), `<button type="button" class="fr-abre" data-abre-filtros aria-haspopup="dialog">${icono}Filtros${extra.length ? `<b>${extra.length}</b>` : ''}</button>`)}
      ${m?.pin ? credencial(m) : ''}
      ${l.length ? `<div class="bn-cartas">${l.map(b => cartaDe(b, hoy)).join('')}</div>` : vacio('Nada con ese filtro', 'Toca Limpiar para ver todos.')}`;
  },
  tarjetas() {
    const q = sinAcentos(busca).trim(), hay = d.benefits.some(b => b.live), v = d.cards.filter(c => c.valid && (!q || sinAcentos(`${c.name} ${c.folio}`).includes(q))), l = v.filter(c => enPaso(c, paso)).sort((a, b) => !!a.sentAt - !!b.sentAt || a.name.localeCompare(b.name, 'es'));
    return `${hay ? '' : '<p class="cr-ayuda">Agrega al menos un beneficio antes de enviar las tarjetas. Así la familia no la abre vacía.</p>'}<div class="fr"><input id="bnBusca" class="bn-busca" type="search" placeholder="Buscar por nombre o folio" aria-label="Buscar por nombre o folio" value="${esc(busca)}">${deCuatro('Paso', PASOS, 'paso', paso, k => v.filter(c => enPaso(c, k)).length)}</div>${linea(l.length === 1 ? '1 tarjeta' : `${l.length} tarjetas`, paso || busca)}`
      + (l.length ? `<div class="cr-tarjetas">${l.map(c => `<article class="cr-carta" data-card="${esc(c.id)}"><h2>${esc(c.name)}</h2><p class="cr-detalle">${esc(c.folio)} · ${usosEnPalabras(c.uses)}</p><p class="cr-porque">${c.openedAt ? `La abrió el ${dia(c.openedAt)}` : c.sentAt ? `Enviada el ${dia(c.sentAt)}, falta que la abra` : 'Falta enviarla'}</p>
        ${abierta === c.id ? '<div class="cr-pregunta" role="group" aria-label="¿La enviaste?"><strong>¿La enviaste?</strong><div><button type="button" class="cr-btn" data-si>Sí, la envié</button><button type="button" class="cr-btn claro" data-no>Todavía no</button></div></div>'
        : `${c.phone ? `<button type="button" class="cr-btn${c.sentAt ? ' claro' : ''}" data-envia${hay ? '' : ' disabled'}>${c.sentAt ? 'Enviar otra vez' : 'Enviar por WhatsApp'}</button>` : '<p class="cr-detalle">Falta su teléfono en la ficha.</p>'}${c.token ? `<a class="cr-btn claro bn-ver" href="/tarjeta/?de=club#${encodeURIComponent(c.token)}" target="_blank" rel="noopener">Ver su tarjeta</a>` : ''}<button type="button" class="bn-liga" data-renueva>Hacer una liga nueva</button>`}</article>`).join('')}</div>` : vacio(q || paso ? 'Nadie con ese filtro' : 'Todavía no hay tarjetas', q || paso ? 'Toca Limpiar para ver todas.' : 'Sale una por cada mamá, papá o tutor de un jugador activo.'));
  },
  usos() {
    const con = d.brands.filter(b => d.uses.some(u => u.sponsorId === b.id)), l = usosVistos(), ok = l.filter(u => !u.voidedAt), m = d.brands.find(x => x.id === f.marca) || (con.length === 1 ? con[0] : null);
    // Las que ya se quitaron siguen saliendo si tienen usos.
    const suyos = m ? d.uses.filter(u => u.sponsorId === m.id && enPeriodo(u.at, periodo)) : [], n = id => suyos.filter(u => (u.branchId || 'sin') === id).length, sucs = m ? [...(m.branches || []), ...d.uses.filter(u => u.sponsorId === m.id && u.branchId && !(m.branches || []).some(b => b.id === u.branchId)).map(u => ({ id: u.branchId, name: u.branch })).filter((x, i, a) => a.findIndex(y => y.id === x.id) === i)].sort((a, b) => n(b.id) - n(a.id)) : [];
    const deSucs = sucs.length ? `<div class="fr-cats" role="group" aria-label="Sucursal">${opc('suc:', !suc, 'Todas', suyos.length)}${sucs.map(b => opc(`suc:${b.id}`, suc === b.id, b.name, n(b.id))).join('')}${n('sin') ? opc('suc:sin', suc === 'sin', 'Sin sucursal', n('sin')) : ''}</div>` : '', fam = new Set(ok.map(u => u.cardId)).size, nue = ok.filter(u => u.isNew).length;
    return d.uses.length ? `<div class="fr">${deMarcas(con, id => d.uses.filter(u => (!id || u.sponsorId === id) && enPeriodo(u.at, periodo)).length)}${deCuatro('Fecha', PERIODOS, 'periodo', periodo, k => d.uses.filter(u => (!f.marca || u.sponsorId === f.marca) && enPeriodo(u.at, k)).length)}${deSucs}</div>
      <div class="bn-tres">${[[ok.length, ok.length === 1 ? 'uso' : 'usos'], [fam, fam === 1 ? 'familia' : 'familias'], [nue, nue === 1 ? 'cliente nuevo' : 'clientes nuevos']].map(([a, t]) => `<div><strong>${a}</strong>${t}</div>`).join('')}</div>
      ${m && d.uses.some(u => u.sponsorId === m.id && !u.voidedAt) ? `<button type="button" class="bn-corte" data-reporte="${esc(m.id)}">${trazo('baja')}Descargar reporte mensual</button>` : ''}
      ${linea(usosEnPalabras(l.length), f.marca || periodo || suc, '', l.length ? '<button type="button" class="fr-abre" data-excel>Descargar</button>' : '')}
      <ul class="bn-hist">${l.length ? '' : '<li><p>Ningún uso con ese filtro.</p></li>'}${l.map(u => `<li class="${u.voidedAt ? 'anulado' : ''}"><strong>${esc(u.benefit)}</strong><p>${esc(u.brand)} · ${fechaHora(u.at)}</p><p>${esc(u.name)} · ${esc(u.folio)}${u.by ? ` · Lo apuntó ${esc(u.by)}` : ''}${u.isNew ? ' · Cliente nuevo' : ''}</p>${u.branch ? `<p>Sucursal ${esc(u.branch)}${u.attendedBy ? ` · Atendió ${esc(u.attendedBy)}` : ''}</p>` : ''}${u.voidedAt ? `<p>Anulado${u.voidedBy ? ` por ${esc(u.voidedBy)}` : ''}: ${esc(u.voidReason)}</p>` : `<button type="button" class="bn-liga" data-anula="${esc(u.id)}">Anular</button>`}</li>`).join('')}</ul>${d.uses.length >= 2000 ? '<p class="cr-ayuda">Se ven los 2,000 más recientes.</p>' : ''}`
      : vacio('Todavía no se usa ninguno', 'Cuando un negocio registre un beneficio, aquí sale la fecha, la marca y quién lo usó.');
  },
  cambios() {
    return d.log.length ? `<ul class="bn-hist">${d.log.map(e => `<li><strong>${esc(cambioEnPalabras(e))}</strong><p>${esc(e.actor || 'Sin nombre')} · ${fechaHora(e.at)}</p></li>`).join('')}</ul>` : vacio('Sin cambios todavía', 'Aquí queda quién agrega, cambia o pausa cada beneficio.');
  },
};
function pinta() {
  const r = resumen(d);
  $('bnResumen').innerHTML = [[r.activos, r.activos === 1 ? 'activo' : 'activos'], [`${r.enviadas} de ${r.tarjetas}`, 'tarjetas enviadas'], [r.usos, r.usos === 1 ? 'uso este mes' : 'usos este mes']].map(([n, t]) => `<div><strong>${n}</strong>${t}</div>`).join('');
  document.querySelector('[data-nuevo]').hidden = false;
  $('bnFiltros').innerHTML = [['beneficios', 'Beneficios'], ['tarjetas', 'Tarjetas'], ['usos', 'Usos'], ['cambios', 'Cambios']].map(([k, t]) => `<button type="button" data-vista="${k}" aria-pressed="${k === vista}">${t}</button>`).join('');
  $('bnLista').innerHTML = VISTAS[vista]();
}
async function carga() {
  try { const r = await rpc('v2_tarjetas', { organization_id: org }); if (!r) throw new Error('Sin respuesta'); d = r; pinta(); }
  catch (e) { console.warn('Beneficios:', e); document.querySelector('[data-nuevo]').hidden = !d; $('bnLista').innerHTML = /not authorized/i.test(String(e?.message)) ? vacio('Beneficios es del equipo de Marketing', 'Aquí hay teléfonos de familias. Pide acceso a Presidencia.') : vacio('No se pudo cargar', 'Revisa tu internet y vuelve a abrir la pantalla.'); }
}
window.tosAlActualizar = carga;

const hoja = $('bnHoja');
/* Lo de siempre a la vista; condiciones, lugar y fecha, en "Más detalles". El límite
 * se elige con dos preguntas y abajo se dice con un ejemplo qué va a pasar. */
const TIPO_POR_TEXTO = [['salud', /dent|diente|medic|doctor|consulta|salud|lentes|optic|nutri|fisio|terapia/], ['comida', /cafe|helado|pizza|comida|taco|desayuno|bebida|postre|hambur|nieve/], ['descuento', /%|descuento|2x1|rebaja/], ['deporte', /balon|tenis|uniforme|cancha|gym|gimnasio|entren/], ['regalo', /gratis|regalo|cortesia/]];
const opcion = (n, v, t, on) => `<label><input type="radio" name="${n}" value="${v}"${on ? ' checked' : ''}><span>${t}</span></label>`;
function abre(b = null, sponsorId = '') {
  const v = b || { kind: 'descuento', monthlyLimit: 1, limitPeriod: 'mes' }, n = v.monthlyLimit || 1, por = v.monthlyLimit ? v.limitPer || 'familia' : 'libre', detalles = !!(v.conditions || v.place || v.endsOn);
  hoja.innerHTML = `<form class="bn-forma" novalidate><header class="bn-tope"><h2 id="bnHojaT">${b ? 'Cambiar beneficio' : 'Agregar beneficio'}</h2><button type="button" class="fh-x" data-cierra aria-label="Cerrar">×</button></header>
    <label>Marca<select name="sponsor"${b ? ' disabled' : ''} required><option value="">Elige</option>${d.brands.map(m => `<option value="${esc(m.id)}"${m.id === (v.sponsorId || sponsorId) ? ' selected' : ''}>${esc(m.name)}</option>`).join('')}${b ? '' : `<option value="nueva"${d.brands.length ? '' : ' selected'}>+ Agregar marca nueva</option>`}</select></label>
    ${b ? '' : `<div class="bn-nueva"${d.brands.length ? ' hidden' : ''}><label>Nombre de la marca<input name="marca" maxlength="80" autocomplete="off" placeholder="Dental Sonrisas"></label><div class="bn-dos"><label>¿Con quién hablas?<input name="contacto" maxlength="80" autocomplete="off"></label><label>Su WhatsApp<input name="tel" data-tel type="tel" inputmode="tel" autocomplete="off" placeholder="477 123 4567"></label></div></div>`}
    <label>¿Qué les da?<input name="title" maxlength="80" required autocomplete="off" placeholder="Limpieza dental gratis" value="${esc(v.title)}"></label>
    <fieldset class="bn-tipos"><legend>Tipo</legend>${Object.entries(TIPOS).map(([k, t]) => `<label style="${colorTipo(k)}"><input type="radio" name="kind" value="${k}"${k === (v.kind || 'otro') ? ' checked' : ''}><span>${dibujo(k)}${t.t}</span></label>`).join('')}</fieldset>
    <fieldset class="bn-segm tres"><legend>¿Cuántos puede usar?</legend><div>${opcion('por', 'familia', `${n} por familia`, por === 'familia')}${opcion('por', 'nino', `${n} por niño`, por === 'nino')}${opcion('por', 'libre', 'Sin límite', por === 'libre')}</div></fieldset>
    <fieldset class="bn-segm" data-cada><legend>¿Cada cuándo?</legend><div>${opcion('cada', 'siempre', 'Una sola vez', v.limitPeriod === 'siempre')}${opcion('cada', 'mes', 'Cada mes', v.limitPeriod !== 'siempre')}</div></fieldset>
    <p class="bn-ejemplo" role="status"></p>
    <label>¿Cuántos hay en total?<input name="total" type="number" inputmode="numeric" min="1" max="9999" placeholder="Sin tope" value="${esc(v.total)}"><small>Al llegar a ese número, se agota solo.</small></label>
    <details class="bn-mas"${detalles ? ' open' : ''}><summary>Condiciones, lugar y fecha final<small>Opcional</small></summary><div>
      <label>Condiciones<textarea name="conditions" maxlength="300" placeholder="Con cita, de lunes a viernes">${esc(v.conditions)}</textarea></label>
      <label>¿Dónde?<input name="place" maxlength="160" placeholder="Dirección o en línea" value="${esc(v.place)}"></label>
      <label>¿Hasta cuándo?<input name="ends" type="date" value="${esc(v.endsOn)}"><small>Vacío: sin fecha final</small></label></div></details>
    <footer class="bn-fin"><p class="bn-error" role="alert"></p><div class="bn-pie"><button type="button" class="cr-btn claro" data-cierra>Cancelar</button><button class="cr-btn">Guardar</button></div></footer></form>`;
  hoja.showModal(); hoja.scrollTop = 0;
  const form = hoja.querySelector('form'), c = form.elements; let tocoTipo = !!b, tocoCada = !!b;
  const ejemplo = () => { hoja.querySelector('[data-cada]').hidden = c.por.value === 'libre'; hoja.querySelector('.bn-ejemplo').textContent = ejemploLimite(c.por.value === 'libre' ? null : n, c.cada.value, c.por.value); };
  // Un regalo suele ser una vez; un descuento, cada mes. Lo que la persona toque manda.
  const sugiere = () => { if (!tocoCada) c.cada.value = ['regalo', 'salud'].includes(c.kind.value) ? 'siempre' : 'mes'; ejemplo(); };
  c.title.oninput = () => { if (tocoTipo) return; const t = sinAcentos(c.title.value), k = TIPO_POR_TEXTO.find(([, r]) => r.test(t)); if (k) c.kind.value = k[0]; sugiere(); };
  form.onchange = e => {
    if (e.target.name === 'kind') { tocoTipo = true; sugiere(); } if (e.target.name === 'cada') tocoCada = true; if (e.target.name === 'por' || e.target.name === 'cada') ejemplo();
    if (e.target.name === 'sponsor' && !b) { const x = hoja.querySelector('.bn-nueva'); x.hidden = e.target.value !== 'nueva'; if (!x.hidden) c.marca.focus(); }
  };
  ejemplo(); form.addEventListener('input', () => { hoja.querySelector('.bn-error').textContent = ''; });
  hoja.querySelectorAll('[data-cierra]').forEach(x => { x.onclick = () => hoja.close(); });
  form.onsubmit = async e => {
    e.preventDefault(); const mal = (t, campo) => { hoja.querySelector('.bn-error').textContent = t; if (campo?.closest('details')) campo.closest('details').open = true; campo?.focus(); }, titulo = c.title.value.trim(); let s = c.sponsor.value;
    mal('');
    if (!s) return mal('Elige la marca.', c.sponsor);
    if (s === 'nueva') {
      const m = c.marca.value.trim(), ya = d.brands.find(x => sinAcentos(x.name).trim() === sinAcentos(m)), tel = c.tel.value.replace(/\D/g, '');
      if (m.length < 2) return mal('Escribe el nombre de la marca.', c.marca); if (ya) return mal(`${ya.name} ya está en la lista. Elígela arriba.`, c.sponsor);
      if (tel && tel.length !== 10 && !c.tel.value.trim().startsWith('+')) return mal('El WhatsApp debe tener 10 dígitos.', c.tel);
    }
    if (titulo.length < 3) return mal('Escribe qué les da.', c.title);
    const total = c.total.value ? Number(c.total.value) : null, libre = c.por.value === 'libre';
    if (c.total.validity.badInput || total !== null && !(Number.isInteger(total) && total >= 1 && total <= 9999)) return mal('Escribe cuántos hay con un número, o déjalo vacío.', c.total);
    if (b && total !== null && total < b.uses) return mal(`Ya se usaron ${b.uses}. El total no puede ser menor.`, c.total);
    if (c.ends.value && c.ends.value < (v.startsOn && v.startsOn > hoyMexico() ? v.startsOn : hoyMexico())) return mal('La fecha final ya pasó.', c.ends);
    const boton = hoja.querySelector('.bn-pie .cr-btn:last-child'); boton.disabled = true;
    try {
      if (s === 'nueva') {
        const m = c.marca.value.trim(), t = c.tel.value.trim();
        s = await rpc('v2_upsert_sponsor_admin', { organization_id: org, sponsor_id: null, name: m, sponsor_type: 'Convenio / beneficio', contact_name: c.contacto.value.trim() || null, phone: t ? (t.startsWith('+') ? t : t.replace(/\D/g, '')) : null, email: null, status: 'active', tier: null, relationship_type: 'benefit_agreement', stage: 'active', potential_value: null, next_action: null, next_action_at: null, notes: null });
        // Si lo siguiente falla, al reintentar ya no se duplica la marca.
        c.sponsor.add(new Option(m, s, true, true)); hoja.querySelector('.bn-nueva').hidden = true;
      }
      await guarda({ ...v, sponsorId: s, title: titulo, conditions: c.conditions.value, place: c.place.value, monthlyLimit: libre ? null : n, limitPeriod: libre ? 'mes' : c.cada.value, limitPer: libre ? 'familia' : c.por.value, total, kind: c.kind.value, endsOn: c.ends.value || null });
      hoja.close(); vista = 'beneficios'; if (!b) f = { marca: s, estado: '', tipo: '', uso: '' }; await carga(); dice(b ? 'Listo, ya cambió en todas las tarjetas.' : 'Listo, ya sale en todas las tarjetas. Falta enviarle a la marca su escáner.');
    } catch (x) { console.warn('Beneficios:', x); boton.disabled = false; mal('No se pudo guardar. Intenta otra vez.'); }
  };
}
const guarda = b => rpc('v2_tarjeta_beneficio', { organization_id: org, benefit_id: b.id || null, sponsor_id: b.sponsorId, title: b.title, conditions: b.conditions || null, place: b.place || null, starts_on: b.startsOn || null, ends_on: b.endsOn || null, monthly_limit: b.monthlyLimit || null, active: b.active ?? true, kind: b.kind || 'otro', limit_period: b.limitPeriod || 'mes', limit_per: b.limitPer || 'familia', total_limit: b.total || null });

/* Quién ya lo usó y a quién le falta: el orden que se lleva en una libreta. */
const AVISO_USO = { limite: 'Esa familia ya lo usó.', agotado: 'Ya se agotó.', no_disponible: 'Está apagado o la tarjeta no está vigente.' };
function abreQuien(id, lado = 'faltan', q = '', nota = '') {
  const b = d.benefits.find(x => x.id === id); if (!b) return;
  const m = d.brands.find(x => x.id === b.sponsorId), r = quienes(d, b), hay = b.live && !agotado(b), casa = v => sinAcentos(`${v.name} ${v.folio}`).includes(sinAcentos(q).trim());
  hoja.innerHTML = `<div class="bn-cab" style="${colorTipo(b.kind)}"><span>${dibujo(b.kind, b.title)}</span><div><h2 id="bnHojaT">${esc(b.title)}</h2><p>${esc(m?.name || '')}${b.total ? ` · ${b.uses} de ${b.total} usados` : ''}</p></div></div>
    <div class="bn-lados" role="group" aria-label="Ver">${[['faltan', 'Faltan', r.faltan.length], ['usaron', 'Ya lo usaron', r.usaron.length]].map(([k, t, n]) => `<button type="button" data-lado="${k}" aria-pressed="${k === lado}">${t} <b>${n}</b></button>`).join('')}</div>
    <input type="search" class="bn-busca" placeholder="Buscar por nombre o folio" aria-label="Buscar por nombre o folio" value="${esc(q)}"><p class="cr-msg" role="status">${esc(nota)}</p>
    <ul class="bn-gente">${(lado === 'faltan' ? r.faltan : r.usaron).map(x => `<li${casa(x) ? '' : ' hidden'} data-texto="${esc(sinAcentos(`${x.name} ${x.folio}`))}"><div><strong>${esc(x.name)}</strong><p>${lado === 'faltan' ? `${esc(x.folio)}${b.limitPer === 'nino' && x.kids > 1 ? ` · ${r.llevan(x)} de ${r.tope(x)} niños` : ''}` : `${fechaHora(x.at)} · ${x.by ? `Lo apuntó ${esc(x.by)}` : `Lo registró el negocio${x.branch ? `, en ${esc(x.branch)}` : ''}`}`}</p></div>${lado === 'faltan' && hay ? `<div class="bn-acc">${x.phone ? `<button type="button" class="bn-liga" data-avisa="${esc(x.id)}">Avisarle</button>` : ''}<button type="button" class="bn-liga" data-apunta="${esc(x.id)}">Ya lo usó</button></div>` : ''}</li>`).join('') || `<li><p>${lado === 'faltan' ? 'Todos lo usaron.' : 'Nadie lo ha usado todavía.'}</p></li>`}</ul>
    <div class="bn-pie"><button type="button" class="cr-btn claro" data-cierra>Cerrar</button></div>`;
  if (!hoja.open) hoja.showModal();
  hoja.querySelector('[data-cierra]').onclick = () => hoja.close();
  const campo = hoja.querySelector('.bn-busca'); campo.oninput = () => { q = campo.value; hoja.querySelectorAll('[data-texto]').forEach(li => { li.hidden = !li.dataset.texto.includes(sinAcentos(q).trim()); }); };
  hoja.querySelectorAll('[data-lado]').forEach(x => { x.onclick = () => { abreQuien(id, x.dataset.lado, q); hoja.querySelector(`[data-lado="${x.dataset.lado}"]`).focus(); }; });
  hoja.querySelectorAll('[data-avisa]').forEach(x => { x.onclick = () => { const c = d.cards.find(y => y.id === x.dataset.avisa); abreWa(c.phone, mensajeBeneficio({ nombre: c.name, ...op, titulo: b.title, marca: m.name, condiciones: b.conditions, liga: ligaDeTarjeta(location.origin, c.token) })); }; });
  hoja.querySelectorAll('[data-apunta]').forEach(x => { x.onclick = async () => {
    const c = d.cards.find(y => y.id === x.dataset.apunta); x.disabled = true;
    try { const t = await rpc('v2_tarjeta_registra', { organization_id: org, card_id: c.id, benefit_id: id }); await carga(); abreQuien(id, lado, q, t === 'ok' ? `Anotado: ${c.name}.` : AVISO_USO[t] || 'No se pudo anotar.'); }
    catch (e) { console.warn('Beneficios:', e); abreQuien(id, lado, q, 'No se pudo anotar. Intenta otra vez.'); }
  }; });
}
/* Las sucursales de la marca: salen en la tarjeta de la familia y en el escáner. */
function abreSucursales(m) {
  const fila = b => `<li data-id="${esc(b.id)}"><label>Sucursal<input data-n maxlength="60" autocomplete="off" placeholder="Centro" value="${esc(b.name)}"></label><label>Dirección<input data-d maxlength="160" autocomplete="off" placeholder="Calle, número, colonia y ciudad" value="${esc(b.address)}"></label><button type="button" class="fh-x" data-quita aria-label="Quitar ${esc(b.name || 'esta sucursal')}">×</button></li>`;
  hoja.innerHTML = `<form class="bn-forma" novalidate><header class="bn-tope"><h2 id="bnHojaT">Sucursales de ${esc(m.name)}</h2><button type="button" class="fh-x" data-cierra aria-label="Cerrar">×</button></header>
    <p class="cr-ayuda">El negocio elige la suya al escanear y las familias ven dónde ir.</p><ul class="bn-lugares">${(m.branches?.length ? m.branches : [{}]).map(fila).join('')}</ul><button type="button" class="cr-btn claro" data-otra-suc>+ Agregar otra</button>
    <footer class="bn-fin"><p class="bn-error" role="alert"></p><div class="bn-pie"><button type="button" class="cr-btn claro" data-cierra>Cancelar</button><button class="cr-btn">Guardar</button></div></footer></form>`;
  hoja.showModal(); hoja.scrollTop = 0; const ul = hoja.querySelector('.bn-lugares'), mal = (t, c) => { hoja.querySelector('.bn-error').textContent = t; c?.focus(); };
  hoja.querySelectorAll('[data-cierra]').forEach(x => { x.onclick = () => hoja.close(); });
  hoja.querySelector('[data-otra-suc]').onclick = () => { ul.insertAdjacentHTML('beforeend', fila({})); ul.lastElementChild.querySelector('input').focus(); };
  ul.onclick = e => { const q = e.target.closest('[data-quita]'); if (q) { q.closest('li').remove(); hoja.querySelector('[data-otra-suc]').focus(); } };
  hoja.querySelector('form').onsubmit = async e => {
    e.preventDefault(); mal(''); const l = [...ul.children].map(li => ({ li, id: li.dataset.id || null, name: li.querySelector('[data-n]').value.trim(), address: li.querySelector('[data-d]').value.trim() })).filter(x => x.name || x.address), vistos = new Set();
    for (const x of l) { const k = x.name.toLowerCase(), c = x.li.querySelector('[data-n]'); if (x.name.length < 2) return mal('Escribe el nombre de la sucursal.', c); if (vistos.has(k)) return mal(`${x.name} está repetida.`, c); vistos.add(k); }
    const boton = hoja.querySelector('.bn-pie .cr-btn:last-child'); boton.disabled = true;
    try { await rpc('v2_tarjeta_sucursales', { organization_id: org, sponsor_id: m.id, branches: l.map(({ id, name, address }) => ({ id, name, address })) }); hoja.close(); await carga(); dice(l.length ? `Listo: ${nSucursales(l.length)} de ${m.name}.` : `${m.name} quedó sin sucursales.`); }
    catch (x) { console.warn('Beneficios:', x); boton.disabled = false; mal('No se pudo guardar. Intenta otra vez.'); }
  };
}
/* El reporte del mes para el dueño de la marca: sólo totales, en PDF. */
const selloPng = async () => { const src = arteDelClub(window.__tosBranding).sello; if (!src) return null; try { const i = new Image(); i.crossOrigin = 'anonymous'; i.src = src; await i.decode(); const c = document.createElement('canvas'), k = Math.min(1, 300 / Math.max(i.naturalWidth, i.naturalHeight)); c.width = Math.round(i.naturalWidth * k); c.height = Math.round(i.naturalHeight * k); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); return { data: c.toDataURL('image/png'), w: c.width, h: c.height }; } catch { return null; } };
function abreReporte(m) {
  const hoy = hoyMexico(), meses = mesesConUsos(d, m.id).slice(0, 12), mayus = t => t[0].toUpperCase() + t.slice(1);
  hoja.innerHTML = `<div class="bn-forma"><header class="bn-tope"><h2 id="bnHojaT">Reporte de ${esc(m.name)}</h2><button type="button" class="fh-x" data-cierra aria-label="Cerrar">×</button></header><p class="cr-ayuda">Un PDF para el dueño, con totales y qué hacer para tener más clientes. No lleva nombres ni teléfonos de las familias.</p>
    <div class="bn-meses">${meses.map(k => `<button type="button" data-mes="${k}">${trazo('baja')}<span><b>${mayus(nombreDeMes(k))}</b><small>${k === hoy.slice(0, 7) ? 'Va en curso' : 'Mes completo'}</small></span></button>`).join('')}</div><p class="bn-error" role="alert"></p></div>`;
  hoja.showModal(); hoja.scrollTop = 0; hoja.querySelector('[data-cierra]').onclick = () => hoja.close();
  hoja.querySelectorAll('[data-mes]').forEach(b => { b.onclick = async () => {
    const mes = b.dataset.mes, chico = b.querySelector('small'), antes = chico.textContent; hoja.querySelectorAll('[data-mes]').forEach(z => { z.disabled = true; }); chico.textContent = 'Armando el PDF…'; hoja.querySelector('.bn-error').textContent = '';
    try {
      const [enApp, sello] = await Promise.all([rpc('v2_sponsor_home_stats', { organization_id: org, sponsor_id: m.id }).catch(() => []), selloPng()]);
      const doc = await mensualPdf({ r: datosDelMes({ d, marca: m, mes, hoy, enApp: enApp || [] }), club: op.club, sello }), nombre = nombreDelMensual(m.name, mes), archivo = new File([doc.output('blob')], nombre, { type: 'application/pdf' });
      // En el celular se abre la hoja de compartir (guardar o mandar); necesita un toque nuevo.
      if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [archivo] })) {
        b.disabled = false; chico.textContent = 'Listo. Toca para guardarlo o mandarlo'; b.classList.add('listo');
        b.onclick = async () => { try { await navigator.share({ files: [archivo], title: nombre }); hoja.close(); } catch (e) { if (e?.name !== 'AbortError') doc.save(nombre); } };
      } else { doc.save(nombre); hoja.close(); dice(`Listo, se descargó el reporte de ${nombreDeMes(mes)}.`); }
    } catch (e) { console.warn('Reporte:', e); chico.textContent = antes; hoja.querySelectorAll('[data-mes]').forEach(z => { z.disabled = false; }); hoja.querySelector('.bn-error').textContent = 'No se pudo armar. Revisa tu internet e intenta otra vez.'; }
  }; });
}
const intenta = async (f, listo) => { try { await f(); await carga(); dice(listo); } catch (e) { console.warn('Beneficios:', e); dice('No se pudo. Intenta otra vez.'); } };
const abreWa = (tel, texto) => window.open(tel ? ligaWhatsApp(tel, texto) : `https://wa.me/?text=${encodeURIComponent(texto)}`, '_blank', 'noopener');

document.querySelector('[data-nuevo]').onclick = () => { if (d) abre(); };
$('bnFiltros').addEventListener('click', e => { const b = e.target.closest('[data-vista]'); if (!b) return; vista = b.dataset.vista; dice(''); pinta(); $('bnFiltros').querySelector(`[data-vista="${vista}"]`).focus({ preventScroll: true }); });
$('bnLista').addEventListener('input', e => { if (e.target.id !== 'bnBusca') return; busca = e.target.value; const p = e.target.selectionStart; pinta(); const i = $('bnBusca'); i.focus({ preventScroll: true }); i.setSelectionRange(p, p); });
/* Tocar lo marcado lo quita, como en Jugadores. El foco y el lugar no se mueven. */
function pon(dato) {
  const i = dato.indexOf(':'), k = dato.slice(0, i), v = dato.slice(i + 1), x = [...$('bnLista').querySelectorAll('.fr-cats')].map(c => c.scrollLeft);
  if (k === 'periodo') periodo = periodo === v ? '' : v; else if (k === 'suc') suc = suc === v ? '' : v; else if (k === 'paso') paso = paso === v ? '' : v; else { f[k] = f[k] === v ? '' : v; if (k === 'marca') suc = ''; }
  dice(''); pinta(); $('bnLista').querySelectorAll('.fr-cats').forEach((c, j) => { c.scrollLeft = x[j] || 0; });
}
const enfoca = (caja, dato) => { const n = [...caja.querySelectorAll('[data-f]')].find(z => z.dataset.f === dato); (n || caja.querySelector('[data-abre-filtros],[data-f]'))?.focus({ preventScroll: true }); n?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); };
const limpia = () => { f = { marca: '', estado: '', tipo: '', uso: '' }; periodo = ''; suc = ''; paso = ''; busca = ''; dice(''); pinta(); };
function abreFiltros() {
  const hoy = hoyMexico(), h = $('bnFiltrosHoja'), n = filtra(d.benefits, f, hoy).length, ren = (k, v, t, icono = '') => { const c = d.benefits.filter(b => pasa(b, f, hoy, k) && (k === 'tipo' ? (b.kind || 'otro') === v : (v === 'con') === b.uses > 0)).length, on = f[k] === v; return `<button type="button" class="fchip" data-f="${k}:${v}" aria-pressed="${on}"${c || on ? '' : ' disabled'}>${icono}<span>${t}</span><b>${c}</b></button>`; };
  h.innerHTML = `<div class="fh-caja"><span class="fh-grab" aria-hidden="true"></span><header class="fh-cab"><h2 id="bnFhT">Filtros</h2><button type="button" class="fh-x" data-cierra aria-label="Cerrar">×</button></header>
    <div class="fh-cuerpo"><h3>Tipo</h3><div class="fh-lista">${Object.entries(TIPOS).map(([k, t]) => ren('tipo', k, t.t, `<em style="${colorTipo(k)}">${dibujo(k)}</em>`)).join('')}</div><h3>Uso</h3><div class="fh-lista">${Object.entries(USO).map(([k, t]) => ren('uso', k, t)).join('')}</div></div>
    <footer class="fh-pie">${Object.values(f).some(Boolean) ? '<button type="button" class="fh-limpia" data-limpia>Limpiar</button>' : ''}<button type="button" class="fh-ver" data-cierra>${n ? `Ver ${cuantos(n)}` : 'Nada con ese filtro'}</button></footer></div>`;
  if (!h.open) h.showModal();
}
$('bnFiltrosHoja').addEventListener('click', e => {
  const h = $('bnFiltrosHoja'), b = e.target.closest('button'); if (e.target === h || b && 'cierra' in b.dataset) return h.close(); if (!b) return;
  const y = h.querySelector('.fh-cuerpo').scrollTop; if ('limpia' in b.dataset) limpia(); else pon(b.dataset.f);
  abreFiltros(); h.querySelector('.fh-cuerpo').scrollTop = y; b.dataset.f ? enfoca(h, b.dataset.f) : h.querySelector('.fh-ver').focus();
});
$('bnLista').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return; const x = b.dataset, ben = d.benefits.find(y => y.id === (x.edita || x.pausa)), m = d.brands.find(y => y.id === (x.instrucciones || x.clave || x.copia));
  if (x.edita) return abre(ben);
  if ('abreFiltros' in x) return abreFiltros();
  if ('limpia' in x) { limpia(); $('bnLista').querySelector('[data-f]')?.focus({ preventScroll: true }); return; }
  if (x.f) { pon(x.f); enfoca($('bnLista'), x.f); return; }
  if (x.quien) return abreQuien(x.quien);
  if (x.escaner) { f = { marca: x.escaner, estado: '', tipo: '', uso: '' }; dice(''); pinta(); const c = document.querySelector('.bn-cred'); c?.scrollIntoView({ block: 'center' }); c?.querySelector('.bn-envia,[data-copia]')?.focus({ preventScroll: true }); return; }
  if (x.pausa) { b.disabled = true; await intenta(() => guarda({ ...ben, active: !ben.active }), ben.active ? `Apagado: ${ben.title}. Ya no sale en las tarjetas ni se puede registrar.` : `Activo: ${ben.title}. Ya sale en las tarjetas.`); b.disabled = false; $('bnLista').querySelector(`[data-pausa="${x.pausa}"]`)?.focus({ preventScroll: true }); return; }
  if (x.sucursales) return abreSucursales(d.brands.find(y => y.id === x.sucursales));
  if (x.reporte) return abreReporte(d.brands.find(y => y.id === x.reporte));
  if (x.instrucciones) return abreWa(m.phone, mensajeMarca({ contacto: m.contact, marca: m.name, ...op, liga: ligaDeEscaner(location.origin, m.token), beneficios: d.benefits.filter(y => y.sponsorId === m.id && y.live), sucursales: m.branches?.length || 0 }));
  if (x.copia) { try { await navigator.clipboard.writeText(ligaDeEscaner(location.origin, m.token)); dice(`Liga copiada. Es sólo para el equipo de ${m.name}.`); b.classList.add('lista'); b.innerHTML = `${trazo('bien')}<span>Copiada</span>`; setTimeout(() => { if (b.isConnected) { b.classList.remove('lista'); b.innerHTML = `${trazo('copia')}<span>Copiar liga</span>`; } }, 2500); } catch { await window.tosPrompt({ title: 'Copia la liga', value: ligaDeEscaner(location.origin, m.token) }); } return; }
  if (x.clave) { if (await window.tosConfirm({ title: `¿Cambiar el escáner de ${m.name}?`, message: 'La liga y la clave anteriores dejan de servir. Hay que enviarle la nueva.', confirmText: 'Cambiar' })) await intenta(() => rpc('v2_tarjeta_clave', { organization_id: org, sponsor_id: m.id }), `Escáner nuevo para ${m.name}. Envíaselo.`); return; }
  if (x.anula) { const motivo = await window.tosPrompt({ title: '¿Por qué lo anulas?', message: 'No se borra: queda en el historial con tu nombre.', confirmText: 'Anular' }); if (motivo === null || motivo === undefined || motivo === false) return; if (String(motivo).trim().length < 3) { dice('Escribe el motivo para anularlo.'); return; } await intenta(() => rpc('v2_tarjeta_anula', { organization_id: org, use_id: x.anula, reason: String(motivo).trim() }), 'Anulado. Ya no cuenta para la marca ni para la familia.'); return; }
  if ('excel' in x) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([usosCsv(usosVistos())], { type: 'text/csv;charset=utf-8' })); a.download = `usos-tarjeta-${hoyMexico()}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); return; }
  const c = d.cards.find(y => y.id === b.closest('[data-card]')?.dataset.card); if (!c) return;
  if ('envia' in x) { abreWa(c.phone, mensajeFamilia({ nombre: c.name, ...op, liga: ligaDeTarjeta(location.origin, c.token), familia: window.__tosBranding?.playerNoun?.singular ? apellidoDeFamilia(window.__tosBranding) : '' })); recuerda(c.id); dice(''); pinta(); $('bnLista').querySelector('[data-si]')?.focus({ preventScroll: true }); return; }
  if ('no' in x) { recuerda(null); pinta(); return; }
  if ('si' in x) { recuerda(null); return intenta(() => rpc('v2_tarjeta_enviada', { organization_id: org, card_id: c.id }), `Anotado: ${c.name}.`); }
  if ('renueva' in x && await window.tosConfirm({ title: `¿Liga nueva para ${c.name}?`, message: 'La liga y el código anteriores dejan de servir. Hay que enviarle la nueva.', confirmText: 'Hacer liga nueva' })) await intenta(() => rpc('v2_tarjeta_renueva', { organization_id: org, card_id: c.id }), `Liga nueva lista. Envíasela a ${c.name}.`);
});
await carga();
