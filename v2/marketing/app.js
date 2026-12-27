/* CÓMO VAMOS · INICIO DE MARKETING (24/12/2026).
 * Presidencia: "no es un resumen, es el home de marketing... quiero que tenga
 * gráficas y que digas: mira, está pasando esto y esto... con sello Tanner".
 * Cada tarjeta dice qué pasa en una frase, lo enseña y lleva a su pantalla.
 * Cargan por separado: si una falla, las demás se ven. Los permisos los revisa
 * la base, igual que siempre. */
import { bootstrapProtectedShell, moduleAccess, rpc, $ } from '/v2/shell.js';
import { nombreCorto } from '/v2/club.js';
import { esTannery } from '/v2/plataforma.js';
import { hoyMexico } from '/v2/metricas/metricas.js';
import { deHoy } from '/v2/marketing/crecer/crecer.js';
import { textoFecha, equipoDeIdeas, primerNombre } from '/v2/ideas/ideas.js';
import { arteDelClub, quienEs } from '/v2/ideas/hero.js';
import { columnas, linea, pares } from '/v2/marketing/grafica.js';
import { resumenIdeas, resumenMarcas, semanas, contraAnterior, titular, seguidores, llegaron, google, conectado, masDias, num } from '/v2/marketing/marketing.js';

const boot = await bootstrapProtectedShell({ active: 'marketing', title: 'Marketing' });
if (!boot) throw new Error('No access');
const org = boot.ctx.organization_id, hoy = hoyMexico(), veRedes = moduleAccess(boot.navigation, 'metricas');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const NOMBRE = { club: nombreCorto(boot.ctx), tcp: 'TCP' };
const di = (d, o) => new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', ...o }).format(new Date(`${d}T12:00:00Z`)).replace('.', '');
const dia = d => di(d, { day: 'numeric', month: 'short' }), dias = p => (p.desde.slice(0, 7) === p.hasta.slice(0, 7) ? `${Number(p.desde.slice(8))} al ${dia(p.hasta)}` : `${dia(p.desde)} al ${dia(p.hasta)}`);
const FLECHA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
const cab = (titulo, href, a) => `<header><h2>${esc(titulo)}</h2>${href ? `<a href="${href}" aria-label="${esc(a)}">${FLECHA}</a>` : ''}</header>`;
const renglon = (href, titulo, detalle) => `<li><a href="${esc(href)}"><span><strong>${esc(titulo)}</strong><small>${esc(detalle)}</small></span>${FLECHA}</a></li>`;
const nota = t => `<p class="cv-gris">${t}</p>`;
const pct = c => c == null ? '' : c === 0 ? 'Igual que la semana anterior' : `${c > 0 ? '▲' : '▼'} ${Math.abs(c)}% contra la semana anterior`;

let serie = null, negocio = 'club';
const yo = quienEs(boot.ctx.display_name, boot.ctx.role), hora = Number(new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: 'America/Mexico_City' }).format(new Date()));
$('cvHola').textContent = `${hora < 12 ? 'Buenos días' : hora < 19 ? 'Buenas tardes' : 'Buenas noches'}${yo ? `, ${yo}` : ''}`;

/* Tano festeja cuando subimos; si no, sólo se asoma. Otros clubes, su escudo. */
let tono = 'igual';
function pintaArte() {
  const m = window.__tosBranding, a = arteDelClub(m), src = !m ? '' : esTannery(m) ? (tono === 'sube' ? '/brand/tano/tano-abrazo-chico.webp' : '/brand/tano/tano-cabeza.webp') : a.figura;
  document.documentElement.style.setProperty('--id-sello', a.sello ? `url("${a.sello}")` : 'none');
  if ($('cvTano').dataset.src !== (src || '')) { $('cvTano').dataset.src = src || ''; $('cvTano').innerHTML = src ? `<img src="${esc(src)}" alt="" decoding="async">` : ''; }
  $('cvTano').classList.toggle('festeja', tono === 'sube');
}
window.addEventListener('tanneros:branding', pintaArte); pintaArte();

function pintaVistas() {
  const negocios = ['club', 'tcp'].filter(n => conectado(serie, 'instagram', n)); if (!negocios.includes(negocio)) negocio = negocios[0] || 'club';
  $('cvNegocio').hidden = negocios.length < 2;
  $('cvNegocio').innerHTML = negocios.map(n => `<button type="button" data-n="${n}" aria-pressed="${n === negocio}">${esc(NOMBRE[n])}</button>`).join('');
  const s = semanas(serie, 'instagram', negocio, 'alcance').map(p => ({ ...p, corto: p.valor == null ? '' : num(p.valor) })), t = titular(s, NOMBRE[negocio]);
  $('cvTitulo').textContent = negocios.length ? t.t : 'Conecta tus redes y aquí ves quién te ve'; tono = t.tono; pintaArte();
  if (!s.length) { $('cvVistas').innerHTML = ''; return; }
  $('cvVistas').innerHTML = '<div class="cv-lee" aria-live="polite"><strong></strong><span></span></div><div class="cv-graf"></div><p class="cv-pie">Alcance en Instagram: suma de cada día, así que quien te ve dos días cuenta dos veces. <a href="/metricas/">Ver todo en Métricas</a></p>';
  const [n, txt] = $('cvVistas').firstElementChild.children;
  const lee = i => { const p = s[i ?? s.length - 1]; n.textContent = p.valor == null ? 'Sin dato' : num(p.valor); txt.textContent = i == null || i === s.length - 1 ? pct(contraAnterior(s).cambio) || `Del ${dias(p)}` : `Del ${dias(p)}`; };
  columnas($('cvVistas').children[1], s, { etiqueta: p => `Del ${dias(p)}: ${p.valor == null ? 'sin dato' : num(p.valor)}`, eje: [`Semana del ${dia(s[0].desde)}`, `Del ${dias(s.at(-1))}`], lee }); lee(null);
}
$('cvNegocio').addEventListener('click', e => { const b = e.target.closest('[data-n]'); if (!b) return; negocio = b.dataset.n; pintaVistas(); $('cvNegocio').querySelector(`[data-n="${negocio}"]`).focus({ preventScroll: true }); });

function pintaSerie(d) {
  serie = d; pintaVistas();
  const l = llegaron(d, hoy); $('cvLlegaronC').hidden = false;
  $('cvLlegaron').innerHTML = cab(l.titulo, '/metricas/', 'Ver Métricas') + pares(l.filas);
  const seg = ['club', 'tcp'].map(k => ({ k, ...seguidores(d, k) })).filter(x => x.serie); $('cvSeguidoresC').hidden = !seg.length;
  if (seg.length) {
    const suben = seg.filter(x => x.diferencia > 0).map(x => NOMBRE[x.k]);
    $('cvSeguidores').innerHTML = cab(suben.length === seg.length ? 'Más gente los sigue' : suben.length ? `Más gente sigue a ${suben[0]}` : 'Seguidores', '/metricas/', 'Ver Métricas')
      + `<div class="cv-seguidores">${seg.map(x => `<div class="${x.k}"><span>${esc(NOMBRE[x.k])}</span><strong></strong><small></small><div></div></div>`).join('')}</div>${nota('Instagram y Facebook juntos')}`;
    seg.forEach((x, n) => {
      const c = $('cvSeguidores').querySelectorAll('.cv-seguidores>div')[n], [, v, t, g] = c.children, dif = x.diferencia;
      linea(g, x.serie, { nombre: `Seguidores de ${NOMBRE[x.k]}`, lee: i => {
        const p = x.serie[i ?? x.serie.length - 1]; v.textContent = num(p.valor);
        t.textContent = i != null ? di(p.dia, { day: 'numeric', month: 'long' }) : dif == null ? '' : dif === 0 ? `Igual que el ${dia(x.desde)}` : `${dif > 0 ? '▲' : '▼'} ${num(Math.abs(dif))} desde el ${dia(x.desde)}`;
        return `${v.textContent}, ${t.textContent}`; } });
    });
  }
  const g = semanas(d, 'search_console', 'club', 'clics').map(p => ({ ...p, corto: p.valor == null ? '' : num(p.valor) })); $('cvGoogleC').hidden = !g.length;
  if (g.length) {
    $('cvGoogle').innerHTML = `${cab(google(g), '/metricas/', 'Ver Métricas')}<div class="cv-lee" aria-live="polite"><strong></strong><span></span></div><div class="cv-graf"></div>`;
    const [n, txt] = $('cvGoogle').children[1].children, u = g.length - 1, a = contraAnterior(g);
    const lee = i => { const p = g[i ?? u]; n.textContent = p.valor == null ? 'Sin dato' : num(p.valor); txt.textContent = i == null || i === u ? `clics esta semana${a.antes == null ? '' : `, antes ${num(a.antes)}`}` : `clics del ${dias(p)}`; };
    columnas($('cvGoogle').children[2], g, { etiqueta: p => `Del ${dias(p)}: ${p.valor == null ? 'sin dato' : `${num(p.valor)} clics`}`, eje: [`Semana del ${dia(g[0].desde)}`, `Del ${dias(g[u])}`], lee }); lee(null);
  }
}

function pintaIdeas(d) {
  const x = resumenIdeas(d?.ideas, d?.me), g = equipoDeIdeas(d?.people), corto = id => [...g.equipo, ...g.otros].find(p => p.id === id)?.corto || '', total = x.libres + x.marcha + x.hechas;
  const toca = $('cvToca'); toca.hidden = !x.mias && !x.libres; toca.href = x.mias ? '/ideas/' : '/ideas/?ver=ideas';
  toca.innerHTML = `<span><small>${x.mias ? (x.mias === 1 ? 'Te toca 1 idea' : `Te tocan ${x.mias} ideas`) : 'No tienes pendientes'}</small><strong>${x.mias ? esc(x.primera.title) : x.libres === 1 ? 'Hay 1 idea sin dueño. Toma esa' : `Hay ${x.libres} ideas sin dueño. Toma una`}</strong>${x.mias ? `<small>${esc(textoFecha(x.primera.dueDate, hoy))}</small>` : ''}</span>${FLECHA}`;
  const parte = (n, k) => n ? `<i class="${k}" style="flex-grow:${n}"></i>` : '', dato = (n, k, t) => `<div class="${k}"><strong>${num(n)}</strong><span>${t}</span></div>`;
  $('cvIdeas').innerHTML = cab(!total ? 'Todavía no hay ideas' : x.marcha ? (x.marcha === 1 ? '1 idea ya camina' : `${x.marcha} ideas ya caminan`) : 'Sobran ideas, falta quién las haga', '/ideas/?ver=ideas', 'Ver ideas')
    + (total ? `<div class="cv-partes" aria-hidden="true">${parte(x.hechas, 'hechas')}${parte(x.marcha, 'marcha')}${parte(x.libres, 'libres')}</div><div class="cv-datos">${dato(x.hechas, 'hechas', x.hechas === 1 ? 'hecha' : 'hechas')}${dato(x.marcha, 'marcha', 'en marcha')}${dato(x.libres, 'libres', 'sin dueño')}</div>` : nota('Propón la primera con el botón +.'))
    + (x.primeras.length ? `<ul>${x.primeras.map(i => renglon(`/ideas/?idea=${encodeURIComponent(i.id)}`, i.title, i.ownerId ? `${corto(i.ownerId) || i.ownerName || ''} · ${textoFecha(i.dueDate, hoy).toLowerCase()}` : 'Sin dueño')).join('')}</ul>` : '');
}
function pintaMarcas(d) {
  const x = resumenMarcas(d, hoy);
  $('cvMarcas').innerHTML = cab(x.porAtender ? (x.porAtender === 1 ? '1 marca te necesita' : `${x.porAtender} marcas te necesitan`) : 'Las marcas van al día', '/patrocinadores/?vista=marcas', 'Ver marcas')
    + nota(`${x.conNosotros} ${x.conNosotros === 1 ? 'marca activa' : 'marcas activas'} con el club`)
    + (x.primeras.length ? `<ul>${x.primeras.map(a => renglon('/patrocinadores/?vista=marcas', a.marca, a.texto)).join('')}</ul>` : '');
}
/* Crecer: a quién escribirle hoy. Quien no lleva Crecer no ve la franja. */
const pintaMensajes = d => {
  const h = deHoy(d), n = h.lista.length, mio = d.owner?.id === d.me, a = $('cvMensajes'), quien = primerNombre(d.owner?.name); a.hidden = !n && !h.hechos;
  a.innerHTML = `<span><small>${mio || !quien ? 'Crecer' : `Crecer · ${esc(quien)}`}</small><strong>${!n ? 'Mensajes listos por hoy' : mio || !quien ? (n === 1 ? 'Hoy te toca 1 mensaje' : `Hoy te tocan ${n} mensajes`) : n === 1 ? 'Falta 1 mensaje hoy' : `Faltan ${n} mensajes hoy`}</strong><small>${n ? 'Ya están escritos' : `${h.hechos} ${h.hechos === 1 ? 'enviado' : 'enviados'}`}</small></span>${FLECHA}`;
};
const pon = (el, promesa, pinta) => promesa.then(pinta).catch(e => { console.error(e); $(el).innerHTML = nota('No se pudo cargar. Jala hacia abajo para intentar de nuevo.'); });
const carga = () => Promise.all([
  rpc('v2_crecer', { organization_id: org }).then(pintaMensajes).catch(() => { $('cvMensajes').hidden = true; }),
  pon('cvIdeas', rpc('v2_ideas', { organization_id: org }), pintaIdeas),
  pon('cvMarcas', rpc('v2_sponsor_admin', { organization_id: org }), pintaMarcas),
  veRedes ? pon('cvVistas', rpc('v2_bi_serie', { organization_id: org, desde: masDias(hoy, -62), hasta: hoy }), pintaSerie) : null
]);
window.tosAlActualizar = carga;
await carga();
