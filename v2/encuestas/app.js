/* ENCUESTAS (Presidencia, 15/10/2026; rehecha el 30/12/2026).
 * "Menos botones, más Apple": la lista, y al tocar una, su link y sus gráficas.
 * Crear es un nombre y ya: sale con su link listo para WhatsApp.
 * Presidencia, o quien tenga el permiso de Encuestas (h14): leer = ver y
 * compartir; escribir = crear, cerrar y abrir. La base lo exige en cada RPC. */
import { bootstrapProtectedShell, rpc, setShellHealth, shellIcon } from '/v2/shell.js';
import { ligaPublica } from '/v2/club-publico.js';
import { esc, num, dona, columnas } from '/v2/metricas/graficas.js';
import { aro, gente, abanico, ficha, signo, pc } from '/v2/encuestas/voz/graficas.js';
import { carta, nada, de10 } from '/v2/encuestas/voz/reporte.js';
import { hojaDe } from '/v2/encuestas/hoja.js';
import { TIPOS, VISITAS, ESCALA, ENCUESTA_COMUNIDAD, resumen, buenas, mensajeDeEncuesta, csvDeComentarios } from '/v2/encuestas/encuestas.js';

const boot = await bootstrapProtectedShell({ active: 'encuestas', title: 'Encuestas' });
if (!boot) throw new Error('No access');
const ctx = boot.ctx, org = ctx.organization_id, club = ctx.organization_name || 'el club';
const raiz = document.getElementById('enc'), hoja = document.getElementById('vzHoja'), abreHoja = hojaDe(hoja), $ = id => document.getElementById(id);
const uno = v => v == null ? '–' : Number(v).toFixed(1), dia = v => new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short' }).format(new Date(v));
const cuantas = n => `${num(n)} ${n === 1 ? 'respuesta' : 'respuestas'}`, nombreTipo = k => TIPOS.find(x => x.k === k)?.t || k;
const COLOR = { tanner: 'var(--tos-dato-1)', visitante: 'var(--tos-dato-2)', otro: 'var(--tos-dato-3)' };
const pide = new URLSearchParams(location.search);
let encuestas = [], vuelta = 0;
// La de comunidad es la liga corta, sin ?e=.
const liga = slug => ligaPublica('/encuesta/', ctx, slug === ENCUESTA_COMUNIDAD ? {} : { e: slug });

async function pintaQr(canvas, texto, lado) {
  const { default: qrcode } = await import('/vendor/qrcode.mjs');
  const qr = qrcode(0, 'M'); qr.addData(texto); qr.make();
  const n = qr.getModuleCount(), quiet = 4, paso = lado / (n + quiet * 2), g = canvas.getContext('2d');
  canvas.width = lado; canvas.height = lado;
  g.fillStyle = 'white'; g.fillRect(0, 0, lado, lado); g.fillStyle = 'black';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) g.fillRect(Math.floor((c + quiet) * paso), Math.floor((r + quiet) * paso), Math.ceil(paso), Math.ceil(paso));
}
const baja = (href, download) => Object.assign(document.createElement('a'), { href, download }).click();

function lista() {
  vuelta++;
  raiz.innerHTML = `<header class="tb-tope"><div><h1>Encuestas</h1></div><div class="tb-filtros"><button type="button" class="tb-chip" id="encNuevaBtn">Nueva encuesta</button></div></header><div>
    <a class="enc-voz" href="/encuestas/voz/"><span><b>La Voz Tanner</b>La encuesta grande, en Clausura y Apertura</span>${shellIcon('chevronRight')}</a>
    ${encuestas.length ? `<section class="tb-carta enc-lista" aria-label="Tus encuestas"><div class="vi-opciones">${encuestas.map(e => `<button type="button" data-slug="${esc(e.slug)}"><span>${esc(e.title)}<small>${cuantas(e.total)} · ${e.open ? 'Abierta' : 'Cerrada'}</small></span>${shellIcon('chevronRight')}</button>`).join('')}</div></section>` : carta('encNada', 'Aún no hay encuestas', '', nada('Crea una para tu próximo partido o evento.'))}</div>`;
  $('encNuevaBtn').onclick = nueva;
  raiz.querySelectorAll('[data-slug]').forEach(b => b.addEventListener('click', () => { history.pushState(null, '', `?e=${encodeURIComponent(b.dataset.slug)}`); muestra(); }));
}

function nueva() {
  const f = abreHoja('Nueva encuesta', `<form class="vi-forma" id="encNueva" autocomplete="off"><label>¿De qué es?<input name="title" id="encTitulo" maxlength="120" required placeholder="Ej. Partido vs Club León"></label>
    <label><span>Club visitante <small>(si hay)</small></span><input name="visita" id="encVisita" maxlength="80" placeholder="Ej. Club León"></label><p class="vi-error" role="alert" hidden></p><button class="tb-boton" id="encCrear">Crear encuesta</button></form>`).querySelector('form');
  f.addEventListener('submit', async e => {
    e.preventDefault(); const er = f.querySelector('.vi-error'), v = $('encTitulo').value.trim(); er.hidden = true;
    if (!v) { er.textContent = 'Ponle nombre a la encuesta.'; er.hidden = false; return; }
    $('encCrear').disabled = true;
    try { const r = await rpc('v2_create_survey', { organization_id: org, title: v, visitor_club: $('encVisita').value.trim() || null }); hoja.close(); history.pushState(null, '', `?e=${encodeURIComponent(r.slug)}`); await carga(); }
    catch (x) { er.textContent = x.message || 'No se pudo crear.'; er.hidden = false; $('encCrear').disabled = false; }
  });
}

async function detalle(e) {
  const mia = ++vuelta, url = liga(e.slug); let res = null;
  raiz.innerHTML = `<button type="button" class="vi-regresa" id="encRegresa"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg>Encuestas</button><header class="tb-tope"><div><h1>${esc(e.title)}</h1>${e.visitorClub ? `<p>Con ${esc(e.visitorClub)}</p>` : ''}</div></header>
    <div><div class="vi-encuesta">${carta('encEstado', e.open ? 'Abierta' : 'Cerrada', e.open ? 'Manda el link y listo' : 'Ya nadie puede contestar', `<p class="vi-grande">${num(e.total)}<small>${e.total === 1 ? 'respuesta' : 'respuestas'}</small></p>${e.open ? `<a class="tb-boton" id="encWa" target="_blank" rel="noopener noreferrer" href="https://wa.me/?text=${encodeURIComponent(mensajeDeEncuesta(club, e.title, url))}">Enviar por WhatsApp</a><button type="button" class="tb-boton claro" id="encCopiar">Copiar link</button>` : ''}<p class="vi-error" role="alert" id="encErr" hidden></p><button type="button" class="tb-mas" id="encOpc">Opciones</button>`, { toda: true })}</div><div id="encRes" style="display:contents"><p class="tb-nada" role="status">Cargando…</p></div></div>`;
  const err = t => { $('encErr').textContent = t; $('encErr').hidden = false; };
  $('encRegresa').onclick = () => { history.pushState(null, '', location.pathname); muestra(); };
  if ($('encCopiar')) $('encCopiar').onclick = async () => { try { await navigator.clipboard.writeText(url); $('encCopiar').textContent = 'Link copiado'; } catch { err(url); } };
  $('encOpc').onclick = () => {
    const op = (id, i, t) => `<button type="button" id="${id}">${shellIcon(i)}<span>${t}</span></button>`;
    abreHoja('Opciones', `<div class="vi-opciones">${op('encVer', 'play', 'Ver la encuesta')}${op('encQr', 'search', 'Código QR')}${res?.comentarios?.length ? op('encCsv', 'list', 'Descargar comentarios') : ''}${e.registrada ? op('encAbrir', 'lock', e.open ? 'Cerrar encuesta' : 'Volver a abrir') : ''}</div>`);
    $('encVer').onclick = () => { open(url, '_blank', 'noopener'); };
    $('encQr').onclick = async () => {
      const h = abreHoja('Código QR', '<div class="enc-qr"><canvas aria-label="Código QR de la encuesta"></canvas><button type="button" class="tb-boton">Bajar QR</button></div>'), c = h.querySelector('canvas');
      try { await pintaQr(c, url, 1200); h.querySelector('button').onclick = () => baja(c.toDataURL('image/png'), `qr-encuesta-${e.slug}.png`); } catch { h.innerHTML = nada('No se pudo generar el QR.'); }
    };
    if ($('encCsv')) $('encCsv').onclick = () => baja(URL.createObjectURL(new Blob([`\uFEFF${csvDeComentarios(res.comentarios)}`], { type: 'text/csv;charset=utf-8' })), `encuesta-${e.slug}-comentarios.csv`);
    if ($('encAbrir')) $('encAbrir').onclick = async () => { hoja.close(); try { await rpc('v2_set_survey_open', { organization_id: org, survey: e.slug, open: !e.open }); await carga(); } catch (x) { err(x.message || 'No se pudo cambiar.'); } };
  };
  try { res = await rpc('v2_survey_results', { organization_id: org, survey: e.slug }); } catch (x) { if (mia === vuelta) $('encRes').innerHTML = `<div class="tb-aviso" role="alert">${esc(x.message || 'No se pudieron leer los resultados.')}</div>`; return; }
  if (mia === vuelta) resultados($('encRes'), res);
}

/* Tanner contra visitantes: dos puntos en la misma línea, del 1 al 5. */
const contra = l => { const x = v => `${(v - 1) * 25}%`; return `<p class="enc-dos"><span><i class="t"></i>Tanner</span><span><i class="v"></i>Visitantes</span></p><ul class="enc-contra">${l.map(t => { const a = t.porTipo.tanner.promedio, b = t.porTipo.visitante.promedio; return `<li><span>${esc(t.t)}<small>${uno(a)} y ${uno(b)}</small></span><div role="img" aria-label="Tanner ${uno(a)}, visitantes ${uno(b)}"><em style="left:${x(Math.min(a, b))};width:${Math.abs(a - b) * 25}%"></em><i class="t" style="left:${x(a)}"></i><i class="v" style="left:${x(b)}"></i></div></li>`; }).join('')}</ul>`; };

function resultados(c, res) {
  const r = resumen(res), b = buenas(res), com = res.comentarios || [], ps = Number(res.nps?.promotores) || 0, ds = Number(res.nps?.detractores) || 0, ne = (Number(res.nps?.n) || 0) - ps - ds;
  if (!r.total) { c.innerHTML = carta('encVacio', 'Aquí salen las gráficas', '', nada('En cuanto llegue la primera respuesta.')); return; }
  const mejor = b.temas[0], peor = b.temas.length > 1 ? b.temas.at(-1) : null, dos = r.temas.filter(t => t.porTipo.tanner && t.porTipo.visitante).sort((x, y) => Math.abs(y.porTipo.tanner.promedio - y.porTipo.visitante.promedio) - Math.abs(x.porTipo.tanner.promedio - x.porTipo.visitante.promedio));
  const visitas = VISITAS.filter(v => res.porVisita?.[v.k]), cats = (res.porCategoria || []).filter(x => x.promedio != null);
  const destaca = (x, t, k) => x ? `<button type="button" class="vi-destaca ${k}" data-q="${x.k}"><small>${t}</small>${aro(x.valor, x.t)}<b>${esc(x.t)}</b></button>` : '';
  c.innerHTML = `${b.valor == null ? '' : `<section class="vi-heroe"><p class="vi-ceja">Buenas calificaciones</p><p class="vi-cifra">${pc(b.valor)}</p>${gente(de10(b.valor), `${de10(b.valor)} de cada 10`)}<h2>${de10(b.valor)} de cada 10 calificaciones fueron buenas</h2>${r.total < 20 ? '<p>Son pocas respuestas: tómalo como pista.</p>' : ''}</section>
    <div class="vi-dos">${destaca(mejor, 'Lo mejor', 'bien')}${destaca(peor, 'Por mejorar', 'mal')}</div>`}
    <div class="tb-grid">
      ${r.nps.score == null ? '' : carta('encNps', 'Nos recomiendan', 'NPS, de −100 a +100', `${abanico([{ n: ds, clase: 'd' }, { n: ne, clase: 'n' }, { n: ps, clase: 'p' }], signo(r.nps.score), `NPS ${signo(r.nps.score)}: ${ds} no recomiendan, ${ne} neutrales, ${ps} recomiendan`)}<ul class="vi-tres"><li class="d"><b>${ds}</b>No</li><li class="n"><b>${ne}</b>Neutral</li><li class="p"><b>${ps}</b>Sí</li></ul>`)}
      ${carta('encQuien', 'Quién contestó', '')}
      ${visitas.length ? carta('encVisitas', 'A qué vinieron', '') : ''}
      ${b.temas.length ? carta('encTemas', 'Todos los temas', '% de calificaciones buenas', `<p class="vi-clave80"><span><i></i>80% o más</span><span class="baja"><i></i>Por mejorar</span></p><div class="vi-fichas">${b.temas.map(t => ficha({ q: t.k, t: t.t, valor: t.valor })).join('')}</div>`, { toda: true }) : ''}
      ${dos.length ? carta('encContra', 'Tanner y visitantes', dos.length > 5 ? 'Los 5 temas donde más distinto opinan, del 1 al 5' : 'Promedio del 1 al 5', contra(dos.slice(0, 5)), { ancha: true }) : ''}
      ${cats.length ? carta('encCats', 'Por categoría', 'Promedio del 1 al 5', '') : ''}
      ${com.length ? carta('encCom', 'Lo que nos dijeron', '', `<ul class="vi-citas">${com.map(x => `<li class="enc-cita">${x.gusto ? `<p>${esc(x.gusto)}</p>` : ''}${x.mejorar ? `<p>Mejoraría: ${esc(x.mejorar)}</p>` : ''}${x.telefono ? `<a target="_blank" rel="noopener noreferrer" href="https://wa.me/52${esc(String(x.telefono).replace(/\D/g, '').slice(-10))}?text=${encodeURIComponent(`Hola${x.contacto ? ` ${x.contacto}` : ''}, gracias por tu comentario en la encuesta de ${club}.`)}">Escribirle${x.contacto ? ` a ${esc(x.contacto)}` : ''}</a>` : ''}<small>${esc([x.club || nombreTipo(x.tipo), ...(x.categorias || []), dia(x.fecha)].join(' · '))}</small></li>`).join('')}</ul>`, { toda: true }) : ''}
    </div>`;
  dona($('encQuien'), { partes: r.tipos.map(k => ({ k, t: nombreTipo(k), valor: Number(res.porTipo[k]), color: COLOR[k] })), sub: r.total === 1 ? 'respuesta' : 'respuestas', nombre: 'Quién contestó' });
  if (visitas.length) columnas($('encVisitas'), { datos: visitas.map(v => ({ etiqueta: v.t, pie: v.k === 'entrenamientos' ? 'Entrenos' : v.t, valor: Number(res.porVisita[v.k]) })), nombre: 'A qué vinieron' });
  if (cats.length) columnas($('encCats'), { datos: cats.map(x => ({ etiqueta: x.categoria, pie: x.categoria, valor: Number(x.promedio) })), formato: uno, nombre: 'Promedio por categoría' });
  c.querySelectorAll('[data-q]').forEach(x => x.addEventListener('click', () => {
    const t = b.temas.find(y => y.k === x.dataset.q), g = r.temas.find(y => y.k === t.k), h = abreHoja(t.t, `<p class="tb-nota">${esc(r.tipos.filter(k => g.porTipo[k]).map(k => `${nombreTipo(k)}: ${uno(g.porTipo[k].promedio)} de 5`).join(' · '))}</p><div></div>`);
    columnas(h.querySelector('div'), { datos: ESCALA.map((e, i) => ({ etiqueta: e, pie: e, valor: t.notas[i] })), nombre: t.t });
  }));
}

function muestra() { const e = encuestas.find(x => x.slug === new URLSearchParams(location.search).get('e')); scrollTo(0, 0); return e ? detalle(e) : lista(); }
async function carga() {
  try { encuestas = await rpc('v2_surveys', { organization_id: org }) || []; }
  catch (e) { raiz.innerHTML = `<header class="tb-tope"><div><h1>Encuestas</h1></div></header><div class="tb-aviso" role="alert" id="encDenied">${/permiso/i.test(e.message) ? 'Tu cuenta no tiene acceso a las encuestas. Pídelo a Presidencia.' : esc(e.message)}</div>`; setShellHealth({ state: 'attention', label: 'Sin permiso' }); return; }
  setShellHealth({ state: 'ok', label: `${encuestas.length} ${encuestas.length === 1 ? 'encuesta' : 'encuestas'}` });
  await muestra();
}
addEventListener('popstate', muestra);
await carga();
// El botón + del menú llega con ?nueva=1.
if (pide.has('nueva') && document.getElementById('encNuevaBtn')) nueva();
