/* CRECER (27/12/2026). Presidencia: "yo la pondría en marketing, para que el
 * encargado del marketing se encargue de eso". Una tarjeta por familia, con el
 * WhatsApp ya escrito. La app no manda nada sola: abre WhatsApp y pregunta si
 * se envió. Los permisos los revisa la base (h182). */
import { bootstrapProtectedShell, rpc, $ } from '/v2/shell.js';
import { nombreDelClub } from '/v2/club.js';
import { esTannery } from '/v2/plataforma.js';
import { ligaPublica } from '/v2/club-publico.js';
import { ligaWhatsApp } from '/v2/pedido-mensajes.js';
import { porRecomendador } from '/v2/prospectos/origen.js';
import { primerNombre } from '/v2/ideas/ideas.js';
import { arteDelClub, quienEs } from '/v2/ideas/hero.js';
import { deHoy, registros, tanners, recomendaron, mensajeGracias, AL_DIA, bonito } from '/v2/marketing/crecer/crecer.js';

const boot = await bootstrapProtectedShell({ active: 'crecer', title: 'Crecer' });
if (!boot) throw new Error('No access');
const org = boot.ctx.organization_id, yo = quienEs(boot.ctx.display_name, boot.ctx.role) || '', op = { yo, club: nombreDelClub(boot.ctx) };
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LLAVE = `tos:crecer:${org}`;
let d = null, vista = 'hoy', abierto = null, textos = new Map(), items = new Map();
// En el celular, al volver de WhatsApp la app puede recargar: se recuerda cuál quedó a medias.
try { abierto = sessionStorage.getItem(LLAVE); } catch { /* sin almacenamiento */ }
const recuerda = k => { abierto = k; try { k ? sessionStorage.setItem(LLAVE, k) : sessionStorage.removeItem(LLAVE); } catch { /* igual sirve */ } };
const dice = t => { $('crMsg').textContent = t || ''; };

let festeja = false;
function pintaArte() {
  const m = window.__tosBranding, a = arteDelClub(m), src = !m ? '' : esTannery(m) ? (festeja ? '/brand/tano/tano-abrazo-chico.webp' : '/brand/tano/tano-cabeza.webp') : a.figura;
  document.documentElement.style.setProperty('--id-sello', a.sello ? `url("${a.sello}")` : 'none');
  $('cvTano').innerHTML = src ? `<img src="${esc(src)}" alt="" decoding="async">` : ''; $('cvTano').classList.toggle('festeja', festeja);
}
window.addEventListener('tanneros:branding', pintaArte); pintaArte();

const TIPO = { registro: 'Registro nuevo', tanner: 'Está faltando', gracias: 'Te recomendó' };
function tarjeta(x) {
  items.set(x.clave, x);
  const espera = abierto === x.clave, quien = bonito(x.tutor) || 'su familia', texto = textos.get(x.clave) ?? x.mensaje;
  return `<article class="cr-carta ${x.tipo}" data-clave="${esc(x.clave)}">
    <p class="cr-tipo">${TIPO[x.tipo]}</p><h2>${esc(x.titulo)}</h2><p class="cr-porque">${esc(x.porque)}</p>${x.detalle ? `<p class="cr-detalle">${esc(x.detalle)}</p>` : ''}
    ${espera ? `<div class="cr-pregunta" role="group" aria-label="¿Lo enviaste?"><strong>¿Lo enviaste?</strong><div><button type="button" class="cr-btn" data-si>Sí, lo envié</button><button type="button" class="cr-btn claro" data-no>Todavía no</button></div></div>`
    : x.telefono ? `<button type="button" class="cr-btn" data-escribe>Escribirle a ${esc(quien)}</button><details><summary>Ver o cambiar el mensaje</summary><textarea rows="8" aria-label="Mensaje para ${esc(quien)}">${esc(texto)}</textarea></details>`
    : '<p class="cr-detalle">Falta el teléfono de su familia en la ficha.</p>'}
  </article>`;
}
const grupo = (t, ayuda, l) => l.length ? `<h2 class="cr-grupo">${t}</h2>${ayuda ? `<p class="cr-ayuda">${ayuda}</p>` : ''}<div class="cr-tarjetas">${l.map(tarjeta).join('')}</div>` : '';
const vacio = (t, s) => `<div class="cr-vacio"><strong>${t}</strong><p>${s}</p></div>`;

function pinta() {
  items = new Map();
  const h = deHoy(d, op), reg = registros(d, op), tan = tanners(d, op), rec = recomendaron(d, porRecomendador(d.recomendados)), mio = d.owner?.id === d.me, faltan = h.lista.length;
  const dueno = d.owner ? primerNombre(d.owner.name) : '';
  $('crHola').textContent = mio || !dueno ? (yo ? `Hola, ${yo}` : 'Crecer') : `Encargado: ${dueno}`;
  $('crDueno').innerHTML = d.canAssign ? `<label class="cr-dueno"><span><strong>Encargado de Crecer</strong><small>Le llega el aviso de cada día</small></span><select id="crQuien"><option value="">Elige</option>${d.people.map(p => `<option value="${esc(p.id)}"${p.id === d.owner?.id ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>` : '';
  festeja = !faltan && h.hechos > 0; pintaArte();
  $('crTitulo').textContent = faltan ? (mio || !dueno ? (faltan === 1 ? 'Hoy te toca 1 mensaje' : `Hoy te tocan ${faltan} mensajes`) : (faltan === 1 ? `A ${dueno} le toca 1 mensaje` : `A ${dueno} le tocan ${faltan} mensajes`)) : h.hechos ? 'Listo por hoy' : 'Nadie espera mensaje';
  const res = d.resultado || {};
  $('crAvance').innerHTML = (h.meta ? `<div class="cr-barra" role="img" aria-label="${h.hechos} enviados de ${h.meta}"><i style="width:${Math.min(100, h.hechos / h.meta * 100)}%"></i></div><p class="cr-av">${h.hechos === 1 ? '1 enviado hoy' : `${h.hechos} enviados hoy`}${h.pendientes > faltan ? `. Quedan ${h.pendientes - faltan} para los siguientes días` : ''}</p>` : '')
    + (res.written ? `<p class="cr-av">En 30 días le escribimos a ${res.written} ${res.written === 1 ? 'familia' : 'familias'} por faltas y ${res.back === 1 ? 'volvió 1' : `volvieron ${res.back}`}.</p>` : '');
  const F = [['hoy', 'Para hoy', faltan], ['registros', 'Registros', reg.length], ['tanners', 'Están faltando', tan.length], ['recomendaron', 'Recomendaron', rec.length]];
  $('crFiltros').innerHTML = F.map(([k, t, n]) => `<button type="button" data-vista="${k}" aria-pressed="${k === vista}">${t} <b>${n}</b></button>`).join('');
  $('crLista').innerHTML = vista === 'hoy' ? (faltan ? `<div class="cr-tarjetas">${h.lista.map(tarjeta).join('')}</div>` : h.hechos ? vacio('Ya cumpliste hoy', h.pendientes ? `Mañana siguen otros. Con ${AL_DIA} al día se ponen al corriente.` : 'No queda nadie por contestar.') : vacio('Todo al día', 'Cuando alguien se registre o empiece a faltar, aquí te sale.'))
    : vista === 'registros' ? grupo('Se registraron y falta contestarles', 'Primero los más recientes. Son hasta 3 mensajes, uno cada 3 días.', reg) || vacio('Todos tienen respuesta', 'Aquí salen los que se registren.')
    : vista === 'tanners' ? (grupo('Escríbeles tú', '2 faltas seguidas, o entraron hace poco y casi no vienen. No cuentan las justificadas.', tan.filter(x => !x.esperaProfe)) + grupo('Primero le toca a su profe', 'Le salió al guardar la lista. Si en 24 horas no escribe, pasa a ti.', tan.filter(x => x.esperaProfe))) || vacio('Nadie está faltando', 'Sale quien junte 2 faltas seguidas en la lista.')
    : rec.length ? `<h2 class="cr-grupo">Familias que nos recomendaron</h2><p class="cr-ayuda">Dales las gracias con su propia liga. Quien entre por ella ya trae su nombre puesto.</p><div class="cr-tarjetas">${rec.map((r, i) => tarjeta({ tipo: 'gracias', clave: `g-${i}`, nombre: r.nombre, titulo: r.nombre, tutor: r.nombre, telefono: r.telefono || 'elige',
        porque: `Trajo ${r.total === 1 ? '1 registro' : `${r.total} registros`}, ${r.inscritos === 1 ? '1 inscrito' : `${r.inscritos} inscritos`}`,
        detalle: r.gracias ? `Le dimos las gracias el ${new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'long' }).format(new Date(r.gracias))}` : r.telefono ? '' : 'Sin teléfono seguro: tú eliges el contacto en WhatsApp',
        mensaje: mensajeGracias({ nombre: r.nombre, total: r.total, ...op, liga: ligaPublica('/registro/', boot.ctx, { utm_source: 'whatsapp', recomienda: r.nombre }) }) })).join('')}</div>` : vacio('Todavía nadie', 'Sale quien pongan los papás al registrarse, en "¿Quién te recomendó?".');
}

const carga = async () => { try { const r = await rpc('v2_crecer', { organization_id: org }); if (!r) throw new Error('Sin respuesta'); d = r; pinta(); } catch (e) { console.warn('Crecer:', e); $('crLista').innerHTML = /not authorized/i.test(String(e?.message)) ? vacio('Crecer es del equipo de Marketing', 'Aquí hay teléfonos de familias. Pide acceso a Presidencia.') : vacio('No se pudo cargar', 'Revisa tu internet y jala hacia abajo.'); } };
window.tosAlActualizar = carga;

$('crFiltros').addEventListener('click', e => { const b = e.target.closest('[data-vista]'); if (!b) return; vista = b.dataset.vista; dice(''); pinta(); $('crFiltros').querySelector(`[data-vista="${vista}"]`).focus({ preventScroll: true }); });
$('crDueno').addEventListener('change', async e => {
  const id = e.target.value; if (!id || id === d.owner?.id) return;
  try { await rpc('v2_crecer_encargado', { organization_id: org, user_id: id }); await carga(); dice(`Listo. ${primerNombre(d.owner?.name)} recibe los avisos desde ahora.`); } catch (x) { console.error(x); dice('No se pudo cambiar. Intenta otra vez.'); pinta(); }
});
$('crLista').addEventListener('input', e => { const c = e.target.closest('[data-clave]'); if (c && e.target.matches('textarea')) textos.set(c.dataset.clave, e.target.value); });
$('crLista').addEventListener('click', async e => {
  const c = e.target.closest('[data-clave]'), b = e.target.closest('button'); if (!c || !b) return;
  const x = items.get(c.dataset.clave), foco = s => $('crLista').querySelector(`[data-clave="${CSS.escape(x.clave)}"] ${s}`)?.focus({ preventScroll: true });
  if (b.matches('[data-escribe]')) {
    const texto = (textos.get(x.clave) ?? x.mensaje).trim();
    window.open(x.telefono === 'elige' ? `https://wa.me/?text=${encodeURIComponent(texto)}` : ligaWhatsApp(x.telefono, texto), '_blank', 'noopener');
    recuerda(x.clave); dice(''); pinta(); foco('[data-si]'); return;
  }
  if (b.matches('[data-no]')) { recuerda(null); pinta(); foco('[data-escribe]'); return; }
  if (!b.matches('[data-si]')) return;
  c.querySelectorAll('button').forEach(y => { y.disabled = true; });
  try {
    if (x.tipo === 'registro') await rpc('v2_crecer_registro', { organization_id: org, prospect_ids: x.ids });
    else if (x.tipo === 'tanner') await rpc('v2_crecer_tanner', { organization_id: org, player_id: x.id });
    else await rpc('v2_crecer_gracias', { organization_id: org, nombre: x.nombre });
    recuerda(null); textos.delete(x.clave); await carga(); dice(x.tipo === 'registro' && x.paso < 3 ? `Anotado: ${x.titulo}. Si no se inscribe, te vuelve a salir en 3 días.` : `Anotado: ${x.titulo}.`);
  } catch (err) { console.error(err); c.querySelectorAll('button').forEach(y => { y.disabled = false; }); dice('No se pudo anotar. El mensaje sí se queda en WhatsApp; toca otra vez "Sí, lo envié".'); }
});
await carga();
