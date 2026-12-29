/* LAS SECCIONES DEL TABLERO (29/12/2026). Cada una dice qué datos usa y cómo se
 * dibuja. La gráfica se elige por la pregunta: línea = cómo va; dona = de qué se
 * compone; embudo = dónde se pierden; mosaico = qué pesa más; tabla = quién. */
import { navItems } from '/v2/shell.js';
import { ligaPublica } from '/v2/club-publico.js';
import { NEGOCIOS, indicadores, embudo as camino, recomendaciones, posicionGoogle, tasaFacebook, estadoFuente, comparaRedes, cambio, serie } from '/v2/metricas/metricas.js';
import { QUIENES, porCien, ranking, total, cambioHome, serieVisitas } from '/v2/metricas/home-calculo.js';
import { ORIGEN_TXT, suma, de100, pasosDelRegistro, dondeSeSalen, origenes, productosDeTienda, haceCuanto, segundos, motivoClaro, avanceMeta } from '/v2/metricas/decidir-calculo.js';
import { DIAS, masDias, DE_REDES, REDES, serieRedes, numeroRedes, porRed, porDiaDeSemana, conteo, porTramos, activos } from '/v2/metricas/tablero-calculo.js';
import { esc, num, corto, COLOR, lineas, columnas, dona, enPartes, barras, embudo, anillo, mosaico, tabla, mini } from '/v2/metricas/graficas.js';

const pesos = n => new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 }).format(n || 0);
const fecha = d => new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${d}T12:00:00Z`)).replace('.', '');
const cuando = x => new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'America/Mexico_City' }).format(new Date(x)).replace('.', '');
const el = (c, id) => c.querySelector(`#${id}`);
const puntos = s => s.map(p => ({ etiqueta: fecha(p.dia), valor: p.valor }));
const FLECHA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>';
const sube = c => { const v = c == null ? null : Math.round(c); return v == null ? '' : `<em class="${v > 0 ? 'sube' : v < 0 ? 'baja' : ''}">${v > 0 ? '▲ +' : v < 0 ? '▼ ' : ''}${v}% <span>contra antes</span></em>`; };
const dif = (n, desde) => n == null ? '' : `<em class="${n > 0 ? 'sube' : n < 0 ? 'baja' : ''}">${n > 0 ? '▲ +' : n < 0 ? '▼ ' : ''}${n ? num(n) : 'Sin cambio'}${desde ? ` <span>desde el ${fecha(desde)}</span>` : ''}</em>`;
const gris = t => t ? `<em>${esc(t)}</em>` : '';
const valor = (v, f = num) => v == null ? '<strong class="sin">Sin medir</strong>' : `<strong>${f(v)}</strong>`;
/* Una tarjeta de número. Con `a` elige la gráfica; con `ir` lleva a su sección. */
const kpi = ({ t, v, f, pie = '', a, on, ir, href, det, trazo = '', html }) => { const tag = href ? 'a' : a || ir || det ? 'button' : 'div'; return `<${tag} class="tb-kpi"${href ? ` href="${href}"` : tag === 'button' ? ' type="button"' : ''}${a ? ` data-a="${a}" aria-pressed="${!!on}"` : ''}${ir ? ` data-ir="${ir}"` : ''}${det ? ` data-det="${det}"` : ''}><span>${esc(t)}</span>${html || valor(v, f)}${pie}${trazo}</${tag}>`; };
const kpis = l => `<div class="tb-kpis" style="--n:${l.filter(Boolean).length}">${l.filter(Boolean).join('')}</div>`;
const carta = (id, t, sub = '', { ancha = false, toda = false, extra = '' } = {}) => `<section class="tb-carta${toda ? ' toda' : ancha ? ' ancha' : ''}" aria-labelledby="${id}T"><header><div><h2 id="${id}T">${esc(t)}</h2>${sub ? `<p>${esc(sub)}</p>` : ''}</div>${extra}</header><div id="${id}" class="tb-graf"></div></section>`;
const mas = (id, t) => `<button type="button" class="tb-mas" id="${id}">${esc(t)}</button>`;
const seg = (id, nombre, l, sel) => `<div class="tb-seg" id="${id}" data-segmento role="group" aria-label="${esc(nombre)}">${l.map(([k, t]) => `<button type="button" data-k="${k}" aria-pressed="${k === sel}">${esc(t)}</button>`).join('')}</div>`;
const alElegir = (c, id, f) => el(c, id)?.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) f(b.dataset.k); });
const nombreDe = (n, ctx) => n === 'tcp' ? 'TCP' : ctx.organization_name || 'Club';
const conRedes = bi => NEGOCIOS.filter(n => (bi?.cuentas || []).some(c => ['instagram', 'facebook'].includes(c.fuente) && c.negocio === n.k)).map(n => n.k);
const alDetalle = (c, o) => c.querySelectorAll('[data-det]').forEach(b => b.addEventListener('click', () => o[b.dataset.det]()));
const aSecciones = (c, ir) => c.querySelectorAll('[data-ir]').forEach(b => b.addEventListener('click', () => ir(b.dataset.ir)));

/* ---- Lo que sale al tocar una gráfica ---- */
const cifra = (n, t) => `<div><div class="cifra">${n == null ? 'Sin medir' : typeof n === 'number' ? num(n) : esc(n)}</div><p>${esc(t)}</p></div>`;
const lista = (t, l) => l.length ? `<section>${t ? `<h3>${esc(t)}</h3>` : ''}<ul>${l.map(x => `<li><span><b>${esc(x.t)}</b>${x.sub ? `<small>${esc(x.sub)}</small>` : ''}</span>${x.v == null ? '' : `<strong>${typeof x.v === 'number' ? num(x.v) : esc(x.v)}</strong>`}</li>`).join('')}</ul></section>` : '';
const nota = t => `<p>${esc(t)}</p>`;
const liga = (href, t) => `<a class="tb-boton claro" href="${href}">${esc(t)}</a>`;
const ficha = (abreHoja, t, html) => abreHoja(t, c => { c.innerHTML = `<div class="tb-det">${html}</div>`; });
/* Con nombres: se piden hasta que alguien toca, y sólo llegan a quien puede verlos. */
const conNombres = (abreHoja, t, arriba, promesa, pinta) => abreHoja(t, async c => {
  c.innerHTML = `<div class="tb-det">${arriba}<section aria-live="polite"><p>Cargando…</p></section></div>`; const donde = c.querySelector('section[aria-live]'), x = await promesa.catch(() => null);
  if (donde.isConnected) donde.innerHTML = x ? pinta(x) : nota('No se pudo cargar. Cierra y vuelve a tocar.');
});
const SIN_PERMISO = 'Tu acceso muestra cuántos son, no sus nombres.';
const ESTADOS = { new: 'Nuevo', contacted: 'Contactado', trial_scheduled: 'Clase agendada', trial_completed: 'Ya vino', converted: 'Inscrito', not_continuing: 'No continúa', archived: 'Archivado' };
const nombres = (l, t = '') => l.length ? lista(t, l.map(p => ({ t: p.nombre || 'Sin nombre', sub: [fecha(p.dia), p.canal || p.categoria].filter(Boolean).join(' · '), v: p.inscrito ? 'Inscrito' : ESTADOS[p.estado] }))) : nota('Nadie en este periodo.');
const verProspectos = (x, t, n, filtra) => conNombres(x.abreHoja, t, cifra(n, n === 1 ? 'persona' : 'personas'), x.pide('quienes'), q => q.prospectos ? nombres(q.prospectos.filter(filtra)) + liga('/prospectos/', 'Abrir Fichajes') : nota(SIN_PERMISO));
const verInscritos = (x, t, n, desde, hasta) => conNombres(x.abreHoja, t, cifra(n, n === 1 ? 'inscrito' : 'inscritos'), x.pide('quienes'), q => q.inscritos ? nombres(q.inscritos.filter(p => p.dia >= desde && p.dia <= hasta)) : nota(SIN_PERMISO));
const APARATO = { celular: 'Celular', web: 'Computadora' };
const por = (g, evento, campo, textos) => { const m = new Map(); for (const t of g?.toques || []) if (t.evento === evento) m.set(t[campo], (m.get(t[campo]) || 0) + Number(t.total || 0)); return [...m].sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ t: textos[k] || k, v })); };
const verPaso = (abreHoja, t, g, evento, extra = '') => ficha(abreHoja, t, cifra(suma(g, evento), 'en este periodo') + lista('De dónde llegaron', por(g, evento, 'origen', ORIGEN_TXT)) + lista('En qué lo abrieron', por(g, evento, 'aparato', APARATO)) + extra);
/* Un día de redes: cada red, y contra el mismo día de la semana anterior. */
function verDiaRedes(abreHoja, bi, neg, ctx, dia, red = '') {
  const v = (n, f, m, x) => serie(bi.filas, f, n, m, x, x)[0]?.valor ?? null, antes = masDias(dia, -7), D = [['instagram', 'alcance', 'Te vieron en Instagram'], ['facebook', 'visualizaciones', 'Te vieron en Facebook'], ['facebook', 'interacciones', 'Interacciones en Facebook'], ['instagram', 'nuevos_seguidores', 'Seguidores nuevos en Instagram'], ['instagram', 'seguidores', 'Seguidores en Instagram'], ['facebook', 'seguidores', 'Seguidores en Facebook']].filter(x => !red || x[0] === red);
  ficha(abreHoja, `${DIAS[(new Date(`${dia}T12:00:00Z`).getUTCDay() + 6) % 7]} ${fecha(dia)}`, neg.map(n => lista(nombreDe(n, ctx), D.map(([f, m, t]) => { const h = v(n, f, m, dia), a = v(n, f, m, antes); return { t, v: h == null ? 'Sin medir' : h, sub: a == null ? '' : `Una semana antes: ${num(a)}` }; }))).join(''));
}

/* ---- Resumen: cómo vamos y qué hacer ---- */
const A_DONDE = { Facebook: 'redes', Instagram: 'redes', 'Search Console': 'marketing', 'Google Analytics': 'marketing', 'Meta Ads': 'marketing' };
export function queHacer({ d, r }) {
  const l = [], reg = d.registro && dondeSeSalen(d.registro), prod = d.tienda ? productosDeTienda(d.tienda).filter(p => p.alerta) : [];
  if (d.cancha?.sinMover) l.push({ peso: 95, titulo: `${num(d.cancha.sinMover)} ${d.cancha.sinMover === 1 ? 'registro sigue' : 'registros siguen'} sin respuesta`, texto: 'Se registraron hace más de 2 días y siguen como «Nuevo».', href: '/prospectos/', boton: 'Abrir Fichajes' });
  const av = avanceMeta(d.metas, r.hoy); if (av?.pierde) l.push({ peso: 90, titulo: `Este mes se ${av.mes.seFueron === 1 ? 'fue 1' : `fueron ${num(av.mes.seFueron)}`} y ${av.mes.entraron === 1 ? 'entró 1' : `entraron ${num(av.mes.entraron)}`}`, texto: 'Para llegar a la meta también cuenta que no se vayan. Mira quién está faltando.', href: '/marketing/crecer/' });
  if (reg) l.push({ peso: 75, titulo: `El registro se atora en ${reg.t}`, texto: `${num(reg.sinLlenar)} de ${num(reg.base)} que empezaron no lo llenaron.`, ir: 'registro' });
  if (prod.length) l.push({ peso: 72, titulo: 'Lo ven y nadie lo pide', texto: `${prod.slice(0, 3).map(p => p.nombre).join(', ')}. Revisa precio, foto o tallas.`, ir: 'tienda' });
  if (d.bi) for (const n of conRedes(d.bi)) l.push(...recomendaciones(d.bi, n, r, indicadores(d.bi, n, r)).filter(i => i.fuente !== 'TannerOS' && (n === 'club' || i.tono === 'alerta') && i.tono !== 'info').map(i => ({ peso: i.tono === 'bien' ? 20 : i.peso - (n === 'tcp' ? 15 : 0), titulo: i.titulo, texto: i.texto, ir: A_DONDE[i.fuente] || 'marketing', bien: i.tono === 'bien' })));
  return l.sort((a, b) => b.peso - a.peso).slice(0, 3);
}
const MES = d => { const t = new Intl.DateTimeFormat('es-MX', { month: 'long', timeZone: 'UTC' }).format(new Date(`${d}T12:00:00Z`)); return t[0].toUpperCase() + t.slice(1); };
const frase = m => `${m.entraron === 1 ? 'entró 1' : `entraron ${num(m.entraron)}`} y ${m.seFueron === 1 ? 'se fue 1' : `se fueron ${num(m.seFueron)}`}`;
/* La meta: cuántos somos, cuántos queremos ser y qué mueve el número. */
function tarjetaMeta(m, hoy) {
  const a = avanceMeta(m, hoy); if (!m || (!a && !m.edita)) return '';
  if (!a) return `<button type="button" class="tb-meta" id="tbMeta"><span><b>${num(m.activos)} Tanners activos</b><small>Pon tu meta y aquí ves cuánto falta</small></span></button>`;
  return `<button type="button" class="tb-meta" id="tbMeta"><span class="tb-meta-n"><strong>${num(m.activos)}</strong> <b>de ${num(m.meta)} Tanners</b></span><i aria-hidden="true"><u style="width:${a.porCien}%"></u></i><small><b>${a.faltan ? `${a.faltan === 1 ? 'Falta' : 'Faltan'} ${num(a.faltan)}` : 'Meta cumplida'}</b>${a.alMes ? `, ${num(a.alMes)} más al mes para llegar el ${fecha(m.para)}` : a.vencio ? `. La fecha era el ${fecha(m.para)}` : ''}. Este mes ${frase(a.mes)}.</small></button>`;
}
function verMeta({ abreHoja, ponMeta }, m, hoy) {
  const a = avanceMeta(m, hoy), manana = masDias(hoy, 1);
  abreHoja('La meta', c => {
    c.innerHTML = `<div class="tb-det">${cifra(m.activos, a ? `Tanners activos de ${num(m.meta)}. ${a.faltan ? `${a.faltan === 1 ? 'Falta' : 'Faltan'} ${num(a.faltan)}.` : 'Meta cumplida.'}` : 'Tanners activos')}${lista('Mes por mes', (m.meses || []).map(x => ({ t: MES(x.mes), sub: `${x.entraron === 1 ? 'Entró' : 'Entraron'} ${num(x.entraron)}, ${x.seFueron === 1 ? 'se fue' : 'se fueron'} ${num(x.seFueron)}`, v: `${x.entraron > x.seFueron ? '+' : ''}${num(x.entraron - x.seFueron)}` })))}${nota('Se fueron cuenta a quien se dio de baja con fecha.')}
      ${m.edita ? `<form class="tb-forma" id="metaForma"><h3>Cambiar la meta</h3><label>¿Cuántos Tanners quieres?<input name="target" type="number" inputmode="numeric" min="1" max="100000" step="1" required value="${m.meta || ''}"></label><label>¿Para cuándo? <small>Opcional. Con fecha te decimos cuántos más al mes</small><input name="due" type="date" min="${manana}" value="${m.para && m.para >= manana ? m.para : ''}"></label><p role="alert" hidden></p><button class="tb-boton">Guardar meta</button></form>` : ''}</div>`;
    c.querySelector('form')?.addEventListener('submit', async e => {
      e.preventDefault(); const f = e.target, b = f.querySelector('button'), al = f.querySelector('[role=alert]'); if (b.disabled) return; b.disabled = true; b.textContent = 'Guardando…'; al.hidden = true;
      try { await ponMeta(Number(f.elements.target.value), f.elements.due.value); } catch { al.textContent = 'No se guardó. Revisa tu internet e intenta otra vez.'; al.hidden = false; b.disabled = false; b.textContent = 'Guardar meta'; }
    });
  });
}
function resumen({ cuerpo: c, d, r, puede, ctx, ir, abreHoja, ponMeta }) {
  const bi = d.bi || { filas: [], cuentas: [] }, neg = conRedes(bi), g = indicadores(bi, 'club', r).find(k => k.k === 'clics_google');
  const v = numeroRedes(bi, 'club', 'vistas', r), sg = numeroRedes(bi, 'club', 'seguidores', r, { manuales: d.manuales || [] }), pr = conteo(bi.prospectos, r.desde, r.hasta), pa = conteo(bi.prospectos, r.antesDesde, r.antesHasta), i = conteo(bi.inscripciones, r.desde, r.hasta), ia = conteo(bi.inscripciones, r.antesDesde, r.antesHasta);
  const cob = d.tablero?.kpis?.find(k => k.kpi === 'cobrado'), ped = d.tienda?.midiendoDesde ? suma(d.tienda, 'pidio') : null, gente = d.gente?.personas, hacer = queHacer({ d, r });
  c.innerHTML = tarjetaMeta(d.metas, r.hoy) + kpis([
    kpi({ t: 'Te vieron en redes', v: v.valor, pie: sube(v.cambio), ir: 'redes', trazo: mini(serieRedes(bi.filas, 'club', 'vistas', r.desde, r.hasta).map(p => p.valor)) }),
    kpi({ t: 'Seguidores', v: sg.valor, pie: dif(sg.diferencia), ir: 'redes', trazo: mini(serieRedes(bi.filas, 'club', 'seguidores', r.desde, r.hasta).map(p => p.valor)) }),
    g && kpi({ t: 'Clics desde Google', v: g.valor, pie: sube(g.cambio), ir: 'marketing', trazo: mini(g.serie.map(p => p.valor)) }),
    kpi({ t: 'Prospectos', v: pr, pie: gris(pa == null ? '' : `Antes: ${num(pa)}`), ir: 'marketing' }),
    kpi({ t: 'Inscritos', v: i, pie: gris(ia == null ? '' : `Antes: ${num(ia)}`), ir: 'marketing' }),
    cob && kpi({ t: 'Cobrado', v: cob.valor, f: pesos, pie: sube(cambio(cob.valor, cob.anterior)), href: '/dinero/' }),
    kpi({ t: 'Pedidos en la tienda', v: ped, pie: gris(ped == null ? '' : `${num(suma(d.tienda, 'abrio'))} visitas`), ir: 'tienda' }),
    puede.equipo && gente && kpi({ t: 'Staff que entró esta semana', v: activos(gente), pie: gris(`De ${gente.length}`), ir: 'tanneros' })
  ]) + `<div class="tb-grid">${carta('gVistas', 'Te vieron en redes', `Del ${fecha(r.desde)} al ${fecha(r.hasta)}. Toca un día`, { ancha: true })}
    <section class="tb-carta" aria-labelledby="gHacerT"><header><div><h2 id="gHacerT">Qué hacer ahora</h2></div></header><div class="tb-hacer">${hacer.length ? hacer.map(h => `<${h.href ? `a href="${h.href}"` : `button type="button" data-ir="${h.ir}"`} class="${h.bien ? 'bien' : ''}"><span><b>${esc(h.titulo)}</b><small>${esc(h.texto)}</small></span>${FLECHA}</${h.href ? 'a' : 'button'}>`).join('') : '<p class="tb-nada">Nada urgente en este periodo.</p>'}</div></section></div>`;
  lineas(el(c, 'gVistas'), { nombre: 'Te vieron en redes, por día', formato: corto, alTocar: i => verDiaRedes(abreHoja, bi, neg, ctx, masDias(r.desde, i)), series: neg.map((n, k) => ({ t: nombreDe(n, ctx), color: COLOR[k], puntos: puntos(serieRedes(bi.filas, n, 'vistas', r.desde, r.hasta)) })).filter(s => s.puntos.length) });
  el(c, 'tbMeta')?.addEventListener('click', () => verMeta({ abreHoja, ponMeta }, d.metas, r.hoy));
  aSecciones(c, ir);
}

/* ---- Redes sociales ---- */
function redes({ cuerpo: c, d, r, filtro: f, ctx, puede, abreHoja, repinta }) {
  const bi = d.bi, todos = bi ? conRedes(bi) : [], man = d.manuales || [];
  if (!todos.length) { c.innerHTML = '<p class="tb-nada">Todavía no hay cuentas de Instagram o Facebook conectadas.</p>'; return; }
  const neg = f.negocio === 'ambos' || !todos.includes(f.negocio) ? todos : [f.negocio], uno = neg.length === 1, color = n => COLOR[todos.indexOf(n)], k = f.redes, x = (n, q) => numeroRedes(bi, n, q, r, { red: f.red, manuales: man }), ser = (n, q, a, b) => serieRedes(bi.filas, n, q, a, b, f.red);
  const tile = q => { const l = neg.map(n => ({ n, ...x(n, q) })), pie = z => DE_REDES[q].ultimo ? dif(z.diferencia) : sube(z.cambio);
    return kpi({ t: DE_REDES[q].t, a: q, on: k === q, v: l[0].valor, pie: uno ? pie(l[0]) : '', html: uno ? '' : `<div class="tb-dos">${l.map(z => `<div><small style="--c:${color(z.n)}">${z.n === 'tcp' ? 'TCP' : 'Club'}</small>${valor(z.valor, corto)}${pie(z).replace(/<span>.*?<\/span>/, '')}</div>`).join('')}</div>` }); };
  const semana = porDiaDeSemana(neg.map(n => ser(n, 'vistas', r.antesDesde, r.hasta))), mejor = semana?.find(q => q.fuerte);
  c.innerHTML = `<div class="tb-filtros">${todos.length > 1 ? seg('rNegocio', 'De quién', [['ambos', 'Los dos'], ['club', 'Club'], ['tcp', 'TCP']], uno ? neg[0] : 'ambos') : ''}${f.red ? `<button type="button" class="tb-chip" id="rQuita">Sólo ${REDES[f.red]} <span aria-hidden="true">×</span></button>` : ''}</div>
    ${kpis(Object.keys(DE_REDES).map(tile))}
    <div class="tb-grid">${carta('gRedes', DE_REDES[k].t, { vistas: 'Alcance de Instagram más visualizaciones de Facebook, por día', seguidores: 'El total de cada día', interacciones: 'Reacciones, comentarios y compartidos en Facebook', nuevos: 'En Instagram, por día' }[k], { ancha: true })}
    ${carta('gDona', 'Dónde te siguen', 'Toca una red para ver sólo esa')}
    ${carta('gSemana', mejor ? `El ${mejor.t.toLowerCase()} es cuando más te ven` : 'Qué día te ven más', semana ? 'Promedio. Toca un día para ver sus fechas' : '')}
    ${carta('gTasa', 'Qué tanto conversan', 'Interacciones por cada 100 vistas en Facebook')}
    <section class="tb-carta tb-pie"><button type="button" class="tb-boton" id="rTabla">Ver todo en una tabla</button>${puede.audiencia ? '<a class="tb-boton claro" href="/patrocinadores/?vista=audiencia">Actualizar TikTok</a>' : ''}<p>Las redes se leen una vez al día, a las 6:15 a.m. Los seguidores suman cuentas, no personas.</p></section></div>`;
  const s = neg.map(n => ({ t: nombreDe(n, ctx), color: color(n), puntos: puntos(ser(n, k, r.desde, r.hasta)) })).filter(q => q.puntos.length);
  if (uno && s.length && !DE_REDES[k].ultimo) { const a = ser(neg[0], k, r.antesDesde, r.antesHasta); if (a.some(p => p.valor != null)) { s[0].t = 'Este periodo'; s.push({ t: `Los ${r.dias} días anteriores`, color: 'var(--tos-dato-otros)', antes: true, puntos: a.map((p, i) => ({ etiqueta: s[0].puntos[i]?.etiqueta, valor: p.valor })) }); } }
  lineas(el(c, 'gRedes'), { alTocar: i => verDiaRedes(abreHoja, bi, neg, ctx, masDias(r.desde, i), f.red), nombre: `${DE_REDES[k].t}, por día`, formato: corto, series: s, desdeCero: !DE_REDES[k].ultimo });
  const red = q => { f.red = f.red === q ? '' : q; repinta('#gDona button'); };
  dona(el(c, 'gDona'), { nombre: 'Seguidores por red', sub: 'seguidores', partes: porRed(bi, neg, r, man).map((p, i) => ({ ...p, color: COLOR[i] })), elegido: f.red, alTocar: red });
  if (semana) columnas(el(c, 'gSemana'), { alTocar: i => { const t = neg.map(n => ser(n, 'vistas', r.antesDesde, r.hasta)).filter(q => q.length); ficha(abreHoja, `Cada ${DIAS[i].toLowerCase()}`, cifra(Math.round(semana[i].valor), 'vistas en promedio') + lista('', t[0].map((p, j) => ({ dia: p.dia, v: t.reduce((q, z) => q == null || z[j].valor == null ? null : q + z[j].valor, 0) })).filter(p => p.v != null && (new Date(`${p.dia}T12:00:00Z`).getUTCDay() + 6) % 7 === i).reverse().map(p => ({ t: fecha(p.dia), v: p.v })))); }, nombre: 'Promedio de vistas por día de la semana', formato: corto, datos: semana.map(q => ({ etiqueta: q.t, pie: q.t.slice(0, 3), valor: q.valor, fuerte: q.fuerte })) });
  else el(c, 'gSemana').innerHTML = '<p class="tb-nada">Hacen falta 3 semanas de datos. Elige 28 o 90 días.</p>';
  const tasas = neg.map(n => ({ n, t: nombreDe(n, ctx), v: tasaFacebook(bi, n, r.desde, r.hasta), a: tasaFacebook(bi, n, r.antesDesde, r.antesHasta) })).filter(q => q.v != null), de = (n, m, a, b) => serie(bi.filas, 'facebook', n, m, a, b).reduce((q, p) => q + (p.valor || 0), 0);
  barras(el(c, 'gTasa'), { alTocar: i => { const q = tasas[i]; ficha(abreHoja, `Facebook de ${q.t}`, cifra(`${q.v}`, 'interacciones por cada 100 vistas') + lista('', [{ t: 'Interacciones', v: de(q.n, 'interacciones', r.desde, r.hasta), sub: `Antes: ${num(de(q.n, 'interacciones', r.antesDesde, r.antesHasta))}` }, { t: 'Vistas', v: de(q.n, 'visualizaciones', r.desde, r.hasta), sub: `Antes: ${num(de(q.n, 'visualizaciones', r.antesDesde, r.antesHasta))}` }]) + nota('Interacciones son reacciones, comentarios y compartidos.')); }, filas: tasas.map(q => ({ t: q.t, valor: q.v, texto: `${q.v}`, nota: q.a == null ? '' : `Antes: ${q.a}` })) });
  c.querySelectorAll('[data-a]').forEach(b => b.addEventListener('click', () => { f.redes = b.dataset.a; repinta(`[data-a="${f.redes}"]`); }));
  alElegir(c, 'rNegocio', q => { f.negocio = q; repinta(`#rNegocio [data-k="${q}"]`); });
  el(c, 'rQuita')?.addEventListener('click', () => { f.red = ''; repinta('#gDona button'); });
  el(c, 'rTabla').addEventListener('click', () => abreHoja('Redes sociales', h => { const q = comparaRedes(bi, r, man);
    tabla(h, { nombre: `Del ${fecha(r.desde)} al ${fecha(r.hasta)}`, orden: 'red', cols: [{ k: 'red', t: 'Red' }, { k: 'dato', t: 'Dato' }, ...q.negocios.map((n, i) => ({ k: `v${i}`, t: n === 'tcp' ? 'TCP' : 'Club', n: true, texto: z => z[`v${i}`] == null ? 'Sin medir' : num(z[`v${i}`]) }))],
      filas: q.redes.flatMap(z => z.filas.map(y => ({ red: z.t, dato: y.t, ...Object.fromEntries(y.celdas.map((v, i) => [`v${i}`, v.valor])) }))) }); }));
}

/* ---- Marketing: del primer vistazo a la inscripción ---- */
const FUENTES = { ga4: 'Google Analytics', search_console: 'Google Search Console', meta_ads: 'Anuncios de Meta', facebook: 'Facebook', instagram: 'Instagram', gbp: 'Perfil de Google (Maps)' };
function marketing({ cuerpo: c, d, r, filtro: f, abreHoja, repinta, pide }) {
  const x0 = { abreHoja, pide };
  const bi = d.bi || { filas: [], cuentas: [] }, ks = indicadores(bi, 'club', r), q = k => ks.find(x => x.k === k), h = d.home, pos = posicionGoogle(bi, 'club', r.desde, r.hasta), mide = h?.midiendoDesde;
  const google = (k, t, pie) => q(k) && { k, t, v: q(k).valor, pie: pie || sube(q(k).cambio), serie: q(k) };
  const l = [google('clics_google', 'Clics desde Google'), google('impresiones_google', 'Saliste en Google', pos == null ? '' : gris(`Lugar promedio: ${pos}`)), google('visitas_web', 'Visitas al sitio web'),
    { k: 'app', t: 'Visitas a la app', v: mide ? total(h, 'visita') : null, pie: h ? sube(cambioHome(h, 'visita')) : '' },
    { k: 'prospectos', t: 'Prospectos', v: conteo(bi.prospectos, r.desde, r.hasta), pie: gris(d.bi ? `Antes: ${num(conteo(bi.prospectos, r.antesDesde, r.antesHasta))}` : '') },
    { k: 'inscripciones', t: 'Inscritos', v: conteo(bi.inscripciones, r.desde, r.hasta), pie: gris(d.bi ? `Antes: ${num(conteo(bi.inscripciones, r.antesDesde, r.antesHasta))}` : '') }].filter(Boolean);
  const s = l.find(x => x.k === f.marketing) || l[0], pasos = camino(bi, 'club', r, ks), marcas = d.marcas || [];
  c.innerHTML = kpis(l.map(x => kpi({ t: x.t, v: x.v, pie: x.pie, a: x.k, on: x === s }))) + `<div class="tb-grid">
    ${carta('gMk', s.t, ['prospectos', 'inscripciones'].includes(s.k) ? (r.dias > 7 ? 'Por semana' : 'Por día') : s.k === 'visitas_web' ? 'Por día, sólo quien acepta cookies' : 'Por día', { ancha: true })}
    <section class="tb-carta" aria-labelledby="gCaminoT"><header><div><h2 id="gCaminoT">El camino a inscribirse</h2><p>Toca un paso para ver qué lo forma</p></div></header><ol class="tb-camino">${pasos.map(p => `<li class="${p.valor == null ? 'sin' : ''}"><button type="button" class="tb-f" data-paso="${p.k}"><span>${esc(p.t)}</span><b>${p.valor == null ? 'Sin medir' : num(p.valor)}</b></button></li>`).join('')}</ol></section>
    ${carta('gBuscan', 'Qué buscan en la app', 'Toques en la pantalla de entrada', { extra: seg('mQuien', 'Quién', QUIENES, f.quien) })}
    ${carta('gMarcas', 'Patrocinadores', 'Veces que se vio su logo')}
    <section class="tb-carta tb-pie"><button type="button" class="tb-boton" id="mTabla">Ver todos los números</button><button type="button" class="tb-boton claro" id="mFuentes">De dónde salen</button><p>Lo que no está conectado dice «Sin medir», nunca un cero inventado.</p></section></div>`;
  const g = el(c, 'gMk');
  const verDia = dia => { const v = (fu, m) => serie(bi.filas, fu, 'club', m, dia, dia)[0]?.valor ?? null, im = v('search_console', 'impresiones'), pp = v('search_console', 'posicion_ponderada'); ficha(abreHoja, fecha(dia), lista('Google y tu sitio', [{ t: 'Clics desde Google', v: v('search_console', 'clics') ?? 'Sin medir' }, { t: 'Veces que saliste', v: im ?? 'Sin medir' }, { t: 'Lugar promedio', v: im && pp != null ? (pp / im).toFixed(1) : 'Sin medir', sub: '1 es el primer resultado' }, { t: 'Visitas al sitio web', v: v('ga4', 'sesiones') ?? 'Sin medir', sub: 'Sólo quien acepta cookies' }]) + nota('Google no comparte quién buscó, sólo cuántos.')); };
  const verTramo = t => { const cual = t.desde === t.hasta ? fecha(t.desde) : `Del ${fecha(t.desde)} al ${fecha(t.hasta)}`; if (s.k === 'prospectos') verProspectos(x0, cual, t.valor, p => p.dia >= t.desde && p.dia <= t.hasta); else verInscritos(x0, cual, t.valor, t.desde, t.hasta); };
  const dias = h ? serieVisitas(h) : [], tramos = porTramos(bi[s.k], r);
  if (s.serie) { const a = serie(bi.filas, s.serie.fuente, 'club', s.serie.metrica, r.antesDesde, r.antesHasta), p = puntos(s.serie.serie);
    lineas(g, { alTocar: i => verDia(masDias(r.desde, i)), nombre: `${s.t}, por día`, formato: corto, series: [{ t: 'Este periodo', color: COLOR[0], puntos: p }, ...(a.some(x => x.valor != null) ? [{ t: `Los ${r.dias} días anteriores`, color: 'var(--tos-dato-otros)', antes: true, puntos: a.map((x, i) => ({ etiqueta: p[i]?.etiqueta, valor: x.valor })) }] : [])] }); }
  else if (s.k === 'app') columnas(g, { nombre: 'Visitas a la app, por día', alTocar: i => { const p = dias[i], prom = dias.reduce((n, q) => n + q.valor, 0) / dias.length; ficha(abreHoja, fecha(p.dia), cifra(p.valor, 'visitas a la app') + lista('', [{ t: 'Promedio por día', v: Math.round(prom) }, { t: 'El día anterior', v: dias[i - 1]?.valor ?? 'Sin medir' }]) + nota('La app cuenta visitas, no personas.')); }, datos: dias.map(p => ({ etiqueta: fecha(p.dia), pie: fecha(p.dia), valor: p.valor })) });
  else columnas(g, { nombre: s.t, alTocar: i => verTramo(tramos[i]), datos: tramos.map(t => ({ etiqueta: t.desde === t.hasta ? fecha(t.desde) : `${fecha(t.desde)} al ${fecha(t.hasta)}`, pie: fecha(t.desde), valor: t.valor })) });
  const buscan = mide ? ranking(h, f.quien).filter(b => b.n).slice(0, 6) : [], ver = marcas.filter(m => m.vistas || m.total).sort((a, b) => b.vistas - a.vistas || b.total - a.total).slice(0, 6);
  barras(el(c, 'gBuscan'), { alTocar: i => { const b = buscan[i], n = (quien, aparato) => total(h, b.k, { quien, aparato }); ficha(abreHoja, b.t, cifra(b.n, `${b.n === 1 ? 'toque' : 'toques'}${b.porCien == null ? '' : `, ${b.porCien} de cada 100 visitas`}`) + lista('Quiénes', QUIENES.slice(1).map(([k, t]) => ({ t, v: n(k), sub: `${porCien(n(k), total(h, 'visita', { quien: k })) ?? 0} de cada 100 de sus visitas` }))) + lista('En qué', Object.entries(APARATO).map(([k, t]) => ({ t, v: n('todos', k) }))) + nota('La entrada es pública: se cuentan toques, no personas.')); }, filas: buscan.map(b => ({ t: b.t, valor: b.n })), vacio: 'Nadie ha tocado nada en este periodo.' });
  barras(el(c, 'gMarcas'), { alTocar: i => { const m = ver[i]; ficha(abreHoja, m.nombre, lista('', [{ t: 'Vieron su logo', v: m.vistas || 0 }, { t: 'Lo tocaron', v: m.total || 0 }, { t: 'De cada 100 que lo ven, lo tocan', v: m.vistas && m.total <= m.vistas ? de100(m.total, m.vistas) : 'Sin medir' }]) + (m.web ? '' : nota('Le falta su página o Instagram: hoy tocar su logo no lleva a ningún lado.')) + liga('/patrocinadores/?vista=marcas', 'Abrir Patrocinadores')); }, filas: ver.map(m => ({ t: m.nombre, valor: m.vistas || 0, nota: m.web ? `${num(m.total)} ${m.total === 1 ? 'toque' : 'toques'}` : 'Le falta su página o Instagram' })), vacio: 'Todavía no se cuentan vistas de los logos.' });
  c.querySelectorAll('[data-a]').forEach(b => b.addEventListener('click', () => { f.marketing = b.dataset.a; repinta(`[data-a="${f.marketing}"]`); }));
  const PASO = { ven: () => ficha(abreHoja, 'Te ven en redes', cifra(pasos[0].valor, 'en este periodo') + lista('', [{ t: 'Alcance en Instagram', v: q('alcance_ig')?.valor ?? 'Sin medir' }, { t: 'Vistas en Facebook', v: q('vistas_fb')?.valor ?? 'Sin medir' }])), buscan: () => ficha(abreHoja, 'Te encuentran en Google', lista('', [{ t: 'Saliste en los resultados', v: q('impresiones_google')?.valor ?? 'Sin medir' }, { t: 'Le dieron clic', v: q('clics_google')?.valor ?? 'Sin medir' }, { t: 'Lugar promedio', v: pos == null ? 'Sin medir' : `${pos}` }])),
    entran: () => ficha(abreHoja, 'Entran a tus sitios', cifra(q('visitas_web')?.valor ?? null, 'visitas al sitio web') + nota('Sólo cuenta a quien acepta cookies. La app se cuenta aparte.')), escriben: () => ficha(abreHoja, 'Te escriben', cifra(q('whatsapp_web')?.valor ?? null, 'clics a WhatsApp desde el sitio')),
    prospectos: () => verProspectos(x0, 'Prospectos', pasos[4].valor, p => p.dia >= r.desde && p.dia <= r.hasta), inscritos: () => verInscritos(x0, 'Inscritos', pasos[5].valor, r.desde, r.hasta) };
  c.querySelectorAll('[data-paso]').forEach(b => b.addEventListener('click', () => PASO[b.dataset.paso]()));
  alElegir(c, 'mQuien', k => { f.quien = k; repinta(`#mQuien [data-k="${k}"]`); });
  el(c, 'mTabla').addEventListener('click', () => abreHoja('Todos los números', z => tabla(z, { nombre: `Del ${fecha(r.desde)} al ${fecha(r.hasta)}`, orden: 'dato', cols: [{ k: 'dato', t: 'Dato' }, { k: 'de', t: 'De' }, { k: 'valor', t: 'Ahora', n: true, texto: y => y.valor == null ? 'Sin medir' : y.exacto ? y.valor : y.dinero ? pesos(y.valor) : num(y.valor) }, { k: 'anterior', t: 'Antes', n: true, texto: y => y.anterior == null ? '–' : y.exacto ? y.anterior : y.dinero ? pesos(y.anterior) : num(y.anterior) }],
    filas: [...NEGOCIOS.flatMap(n => indicadores(bi, n.k, r).map(k => ({ dato: k.t, de: n.t, valor: k.valor, anterior: k.tipo === 'ultimo' ? (k.diferencia == null ? null : k.valor - k.diferencia) : k.anterior, dinero: k.dinero }))),
      ...(pos == null ? [] : [{ dato: 'Posición promedio en Google (1 es el primer lugar)', de: 'Club', valor: pos, anterior: posicionGoogle(bi, 'club', r.antesDesde, r.antesHasta), exacto: true }]),
      ...(d.tablero?.kpis || []).filter(k => k.kpi === 'costo_por_prospecto').map(k => ({ dato: 'Costo por prospecto', de: 'Club', valor: k.valor ?? null, anterior: null, dinero: true }))] })));
  el(c, 'mFuentes').addEventListener('click', () => abreHoja('De dónde salen los números', z => { z.innerHTML = `<ul class="tb-fuentes">${Object.entries(FUENTES).map(([k, t]) => { const e = estadoFuente(bi, k); return `<li><span><b>${t}</b><small>${[e.cuando && `Última lectura: ${cuando(e.cuando)}`, e.estado !== 'ok' && e.detalle].filter(Boolean).map(esc).join('. ')}</small></span><em class="${e.estado}">${esc(e.texto)}</em></li>`; }).join('')}</ul>`; }));
}

/* ---- Registro ---- */
const LIGAS = [['instagram', 'Instagram'], ['facebook', 'Facebook'], ['tiktok', 'TikTok'], ['whatsapp', 'WhatsApp'], ['qr', 'Lona o volante'], ['patrocinador', 'Patrocinador']];
function hojaLigas(z, ctx) {
  z.innerHTML = `<p>Usa una distinta en cada lugar y aquí verás cuál trae gente.</p><div class="tb-ligas">${LIGAS.map(([k, t]) => `<button type="button" data-liga="${k}" aria-pressed="false">${t}</button>`).join('')}</div><div id="regLigaCaja" class="tb-liga" aria-live="polite" hidden></div>`;
  z.querySelector('.tb-ligas').addEventListener('click', async e => {
    const b = e.target.closest('[data-liga]'); if (!b) return;
    const k = b.dataset.liga, liga = ligaPublica('/registro/', ctx, { utm_source: k }), caja = z.querySelector('#regLigaCaja');
    z.querySelectorAll('[data-liga]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    caja.hidden = false; caja.innerHTML = `<input readonly aria-label="Liga del registro" value="${esc(liga)}"><button type="button" class="tb-boton" data-copia>Copiar liga</button>`;
    caja.querySelector('[data-copia]').onclick = async y => { const i = caja.querySelector('input'); try { await navigator.clipboard.writeText(i.value); y.target.textContent = 'Copiada'; } catch { i.select(); y.target.textContent = 'Mantén presionado para copiar'; } };
    if (k !== 'qr' && k !== 'patrocinador') return;
    try { const { default: qrcode } = await import('/vendor/qrcode.mjs'), q = qrcode(0, 'M'); q.addData(liga); q.make(); if (caja.querySelector('input')?.value === liga) caja.insertAdjacentHTML('beforeend', `<img alt="Código QR del registro" src="${q.createDataURL(12, 48)}"><a class="tb-boton claro" download="qr-registro-${k}.gif" href="${q.createDataURL(24, 96)}">Descargar QR</a>`); } catch (x) { console.warn('qr', x); }
  });
}
function registro({ cuerpo: c, d, r, ctx, abreHoja, pide }) {
  const x0 = { abreHoja, pide }, delForm = p => p.formulario && p.dia > r.desde;
  const g = d.registro || {}, n = d.cancha || {}, abrio = suma(g, 'abrio'), termino = suma(g, 'termino'), mide = g.midiendoDesde, peor = dondeSeSalen(g), campos = pasosDelRegistro(g), empezo = suma(g, 'empezo'), falla = suma(g, 'fallo');
  const fila = p => ({ t: p.t, valor: p.porCien, texto: `${p.porCien}%`, alerta: peor?.k === p.k, nota: p.falta ? `${num(p.falta)} tocaron Enviar sin llenarlo` : '' }), pct = (a, b) => b ? gris(`${de100(a, b)} de cada 100`) : '';
  c.innerHTML = `${n.sinMover ? `<a class="tb-aviso" href="/prospectos/"><span><b>${num(n.sinMover)} ${n.sinMover === 1 ? 'sigue' : 'siguen'} como «Nuevo»</b> desde hace más de 2 días. Escríbeles en Fichajes.</span>${FLECHA}</a>` : ''}${falla ? `<p class="tb-aviso">${num(falla)} ${falla === 1 ? 'vez falló' : 'veces falló'} al enviarse el registro.</p>` : ''}
    ${kpis([kpi({ t: 'Abrieron el registro', v: mide ? abrio : null, det: 'abrio' }), kpi({ t: 'Lo terminaron', v: mide ? termino : null, pie: pct(termino, abrio), det: 'termino' }), kpi({ t: 'Vinieron a entrenar', v: n.vinieron, pie: n.registros ? gris(`De ${num(n.registros)} registrados`) : '', det: 'vinieron' }), kpi({ t: 'Se inscribieron', v: n.inscritos, pie: pct(n.inscritos, n.registros), det: 'inscritos' })])}
    <div class="tb-grid">${carta('gForma', 'Dónde se quedan', 'Del formulario de registro')}
    ${carta('gCampos', peor ? `Se atoran en ${peor.t}` : 'Qué dejan sin llenar', 'De cada 100 que empezaron, cuántos lo llenaron', { extra: empezo ? mas('gCamposMas', 'Ver los 14') : '' })}
    ${carta('gCanales', 'Cómo nos conocieron', 'Lo que contestan al registrarse')}
    ${carta('gCancha', 'Del registro a la cancha', `Quienes se registraron en ${r.dias} días`)}
    ${carta('gOrigen', 'Qué liga los trajo', 'Cuántos abrieron el registro')}
    <section class="tb-carta tb-pie"><button type="button" class="tb-boton" id="gLigas">Ligas para compartir</button><p>${mide ? `Se mide desde el ${fecha(mide)}. ` : ''}Son visitas, no personas, y nunca se guarda lo que escriben.</p></section></div>`;
  const FORMA = [['Lo abrieron', 'abrio'], ['Empezaron', 'empezo'], ['Tocaron Enviar', 'intento'], ['Terminaron', 'termino']], CANCHA = [['Se registraron', n.registros || 0, delForm], ['Vinieron', n.vinieron || 0, p => delForm(p) && p.vino], ['Se inscribieron', n.inscritos || 0, p => delForm(p) && p.inscrito]];
  const paso = i => verPaso(abreHoja, FORMA[i][0], g, FORMA[i][1], nota('Son visitas, no personas: aquí todavía no dejan su nombre.')), cancha = i => verProspectos(x0, ...CANCHA[i]), peores = [...campos].sort((a, b) => a.porCien - b.porCien).slice(0, 5), canales = enPartes((n.canales || []).map(x => ({ k: x.canal, t: x.canal, valor: x.registros }))), ligas = origenes(g).slice(0, 6);
  const verCampo = p => ficha(abreHoja, p.t, lista('', [{ t: 'Empezaron el registro', v: empezo }, { t: 'Lo llenaron', v: p.n }, { t: 'Lo dejaron vacío', v: Math.max(0, empezo - p.n) }, { t: 'Tocaron Enviar sin llenarlo', v: p.falta }]) + nota('Sólo se cuenta si quedó lleno; nunca se guarda lo que escriben.'));
  alDetalle(c, { abrio: () => paso(0), termino: () => paso(3), vinieron: () => cancha(1), inscritos: () => cancha(2) });
  embudo(el(c, 'gForma'), { alTocar: paso, pasos: [['Lo abrieron', abrio], ['Empezaron', empezo], ['Tocaron Enviar', suma(g, 'intento')], ['Terminaron', termino]].map(([t, valor]) => ({ t, valor })), vacio: 'Nadie ha abierto el registro en este periodo.' });
  barras(el(c, 'gCampos'), { max: 100, alTocar: i => verCampo(peores[i]), filas: empezo ? peores.map(fila) : [], vacio: 'Todavía nadie lo ha empezado en este periodo.' });
  dona(el(c, 'gCanales'), { nombre: 'Cómo nos conocieron', sub: 'registros', partes: canales, alTocar: k => { const p = canales.find(q => q.k === k), solos = canales.filter(q => q.k !== 'otros').map(q => q.k); verProspectos(x0, p.t, p.valor, q => delForm(q) && (k === 'otros' ? !solos.includes(q.canal) : q.canal === k)); } });
  embudo(el(c, 'gCancha'), { alTocar: cancha, pasos: CANCHA.map(([t, valor]) => ({ t, valor })), vacio: 'Nadie se registró en este periodo.' });
  barras(el(c, 'gOrigen'), { alTocar: i => { const o = ligas[i]; ficha(abreHoja, o.t, lista('Qué hicieron', FORMA.map(([t, e]) => ({ t, v: suma(g, e, o.o) })))); }, filas: ligas.map(o => ({ t: o.t, valor: o.abrio, nota: `${num(o.termino)} ${o.termino === 1 ? 'terminó' : 'terminaron'}` })) });
  el(c, 'gCamposMas')?.addEventListener('click', () => abreHoja('Qué llenan y qué dejan', z => barras(z, { max: 100, alTocar: i => verCampo(campos[i]), filas: campos.map(fila) })));
  el(c, 'gLigas').addEventListener('click', () => abreHoja('Ligas para compartir', z => hojaLigas(z, ctx)));
}

/* ---- Tienda ---- */
function tienda({ cuerpo: c, d, abreHoja }) {
  const g = d.tienda;
  if (!g?.midiendoDesde) { c.innerHTML = '<p class="tb-nada">Todavía no hay visitas contadas. Empieza en cuanto alguien abra la tienda.</p>'; return; }
  const abrio = suma(g, 'abrio'), pidio = suma(g, 'pidio'), prods = productosDeTienda(g), sin = prods.filter(p => p.alerta);
  c.innerHTML = `${sin.length ? `<p class="tb-aviso"><span><b>Lo ven y nadie lo pide:</b> ${sin.slice(0, 5).map(p => esc(p.nombre)).join(', ')}. Revisa precio, foto o tallas.</span></p>` : ''}
    ${kpis([kpi({ t: 'Abrieron la tienda', v: abrio, det: 'p0' }), kpi({ t: 'Agregaron algo', v: suma(g, 'agrego'), det: 'p1' }), kpi({ t: 'Pedidos', v: pidio, det: 'p3' }), kpi({ t: 'De cada 100 visitas, piden', v: de100(pidio, abrio) ?? 0, det: 'p3' })])}
    <div class="tb-grid">${carta('gCompra', 'Dónde se quedan', 'De abrir la tienda a levantar el pedido', { ancha: true })}${carta('gTOrigen', 'De dónde llegan', 'Visitas a la tienda')}
    ${carta('gProd', 'Producto por producto', 'Toca un título para ordenar', { toda: true })}</div><p class="tb-nota">Se mide desde el ${fecha(g.midiendoDesde)}. Son visitas, no personas.</p>`;
  const PASOS = [['Abrieron', 'abrio', 'ver', 'Qué productos vieron'], ['Agregaron algo', 'agrego', 'agrego', 'Qué agregaron'], ['Fueron a pedir', 'pagar'], ['Pidieron', 'pidio', 'pidio', 'Qué pidieron']], deDonde = enPartes(origenes(g).map(o => ({ k: o.o, t: o.t, valor: o.abrio })));
  const paso = i => { const [t, e, k, h] = PASOS[i]; verPaso(abreHoja, t, g, e, (k ? lista(h, prods.filter(p => p[k]).sort((a, b) => b[k] - a[k]).map(p => ({ t: p.nombre, v: p[k] }))) : '') + (e === 'pidio' ? liga('/pedidos/', 'Ver los pedidos con nombre') : nota('La tienda es pública: se cuentan visitas, no personas.'))); };
  alDetalle(c, { p0: () => paso(0), p1: () => paso(1), p3: () => paso(3) });
  embudo(el(c, 'gCompra'), { alTocar: paso, pasos: [['Abrieron', abrio], ['Agregaron algo', suma(g, 'agrego')], ['Fueron a pedir', suma(g, 'pagar')], ['Pidieron', pidio]].map(([t, valor]) => ({ t, valor })), vacio: 'Nadie ha abierto la tienda en este periodo.' });
  dona(el(c, 'gTOrigen'), { nombre: 'De dónde llegan a la tienda', sub: 'visitas', partes: deDonde, alTocar: k => { const p = deDonde.find(q => q.k === k), otros = k === 'otros' ? origenes(g).filter(o => o.abrio && !deDonde.some(q => q.k === o.o)) : null; ficha(abreHoja, p.t, otros ? lista('Visitas', otros.map(o => ({ t: o.t, v: o.abrio }))) : lista('Qué hicieron', PASOS.map(([t, e]) => ({ t, v: suma(g, e, k) })))); } });
  if (prods.length) tabla(el(c, 'gProd'), { nombre: 'Productos', orden: 'ver', alReves: true, filas: prods, cols: [{ k: 'nombre', t: 'Producto', texto: p => esc(p.nombre) }, { k: 'ver', t: 'Lo ven', n: true }, { k: 'agrego', t: 'Agregan', n: true }, { k: 'pidio', t: 'Piden', n: true, texto: p => p.alerta ? '<em class="tb-mal">0, revísalo</em>' : num(p.pidio) }] });
  else barras(el(c, 'gProd'), { filas: [], vacio: 'Nadie ha abierto un producto en este periodo.' });
}

/* ---- TannerOS: quién usa la app ---- */
const modulo = k => navItems.find(x => x.code === k)?.label || k.replace(/_/g, ' ');
function tanneros({ cuerpo: c, d, r, filtro: f, abreHoja, pide }) {
  const uso = d.uso || {}, mods = uso.modules || [], st = d.gente, ahora = new Date(), gente = (st?.personas || []).map(p => { const h = haceCuanto(p.ultima); return { ...p, h, hace: h.dias }; }), abiertos = new Set(mods.map(m => m.module));
  const sinUso = navItems.filter(x => !abiertos.has(x.code) && !x.fueraDelMenu).map(x => x.label), malos = (d.salud || []).filter(s => s.avgMs > 4000 || s.errors > 0).sort((a, b) => b.errors - a.errors || b.avgMs - a.avgMs), n = activos(gente, ahora);
  const dau = new Map((uso.dau || []).map(x => [x.day, x.users])), dias = uso.from ? Array.from({ length: r.dias }, (_, i) => new Date(Date.parse(`${uso.from}T12:00:00Z`) + i * 864e5).toISOString().slice(0, 10)) : [], parcial = st && (!st.desde || st.desde > st.mes);
  const E = { todos: 'Todos', activo: 'Al día', lejos: '+1 semana', ausente: '+1 mes', nunca: 'Nunca' }, sinContar = p => !p.entradas && p.ultima && (!st.desde || new Date(p.ultima) < new Date(`${st.desde}T00:00:00-06:00`)), cuantos = k => k === 'todos' ? gente.length : gente.filter(p => p.h.estado === k).length;
  c.innerHTML = `<div class="tb-grid">${st ? carta('gActivos', 'Quién entró esta semana', 'Toca para ver quién sí y quién falta') : ''}${carta('gDau', 'Personas por día', `Cuántas usaron la app.${st ? ' Toca un día para ver quiénes' : ''}`, { ancha: true })}${carta('gMods', 'Qué usan más', 'Entre más grande, más se abre. Toca una', { ancha: true, extra: sinUso.length ? mas('gSin', `${sinUso.length} sin abrir`) : '' })}
    ${carta('gSalud', 'Qué tarda o falla', 'Más de 4 segundos en abrir, o con error')}${st ? carta('gGente', 'Persona por persona', 'Toca un título para ordenar', { toda: true }) : ''}</div>
    ${st ? `<p class="tb-nota">Entradas y días son de este mes. Una entrada es abrir la app después de 30 minutos sin usarla.${parcial ? ` Se cuentan ${st.desde ? `desde el ${fecha(st.desde)}` : 'a partir de hoy'}; quien entró antes sale con «–».` : ''} La lista de personas sólo la ve Presidencia.</p>` : ''}`;
  const persona = p => ({ t: p.nombre, sub: p.rol, v: p.h.t });
  if (st) anillo(el(c, 'gActivos'), { alTocar: () => ficha(abreHoja, 'Quién entró esta semana', lista(`Entraron: ${n}`, gente.filter(p => p.h.estado === 'activo').map(persona)) + lista(`Faltan: ${gente.length - n}`, gente.filter(p => p.h.estado !== 'activo').map(persona))), n, de: gente.length, texto: 'entraron en 7 días', nota: cuantos('nunca') ? `<b>${cuantos('nunca')}</b> nunca ${cuantos('nunca') === 1 ? 'ha' : 'han'} entrado` : '' });
  const verDia = i => { const dia = dias[i], n = dau.get(dia) || 0, arriba = cifra(n, n === 1 ? 'persona usó la app' : 'personas usaron la app'); if (!st || !n) return ficha(abreHoja, fecha(dia), arriba + (st ? '' : nota('Los nombres sólo los ve Presidencia.')));
    conNombres(abreHoja, fecha(dia), arriba, pide('dias'), q => { const l = q.filas.filter(x => x.dia === dia), hora = x => new Intl.DateTimeFormat('es-MX', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Mexico_City' }).format(new Date(x)); return !l.length ? nota(q.desde && dia >= q.desde ? 'No hay nombres guardados de ese día.' : `Los nombres se guardan ${q.desde ? `desde el ${fecha(q.desde)}` : 'a partir de hoy'}. De antes sólo se sabe cuántos fueron.`) : lista('Quiénes', l.map(x => ({ t: x.nombre, sub: [x.rol, `última vez a las ${hora(x.ultima)}`].filter(Boolean).join(' · '), v: `${x.entradas} ${x.entradas === 1 ? 'entrada' : 'entradas'}` }))) + (l.length < n ? nota(`Hay ${l.length} con nombre de ${n}.`) : ''); }); };
  columnas(el(c, 'gDau'), { alTocar: verDia, nombre: 'Personas que usaron la app, por día', datos: dias.map(x => ({ etiqueta: fecha(x), pie: fecha(x), valor: dau.get(x) || 0 })) });
  const verMods = l => { if (l.length > 1) return ficha(abreHoja, 'Las demás pantallas', lista('Veces que se abrieron', l.map(m => ({ t: m.t, v: m.valor, sub: `${num(m.m.users)} ${m.m.users === 1 ? 'persona' : 'personas'}` }))));
    const m = l[0].m, s = (d.salud || []).find(x => x.module === m.module); ficha(abreHoja, l[0].t, cifra(m.opens, `veces en ${r.dias} días`) + lista('', [{ t: 'Personas que la usaron', v: m.users }, ...(m.opensBefore == null ? [] : [{ t: `Los ${r.dias} días anteriores`, v: m.opensBefore }]), { t: 'Tarda en abrir', v: s?.avgMs == null ? 'Sin medir' : segundos(s.avgMs) }, { t: 'Veces que falló', v: s?.errors ?? 'Sin medir' }]) + nota('Por pantalla sólo se guarda cuántas personas, no quiénes.')); };
  mosaico(el(c, 'gMods'), { alTocar: verMods, nombre: 'Pantallas más abiertas', datos: mods.map(m => ({ t: modulo(m.module), valor: m.opens, m })) });
  barras(el(c, 'gSalud'), { alTocar: i => { const s = malos[i]; conNombres(abreHoja, modulo(s.module), lista('', [{ t: 'Veces que se abrió', v: s.loads ?? 'Sin medir' }, { t: 'Tarda en promedio', v: s.avgMs == null ? 'Sin medir' : segundos(s.avgMs) }, { t: 'Veces que tardó de más', v: s.slow ?? 0 }, { t: 'Veces que falló', v: s.errors }]), s.errors ? pide('errores') : Promise.resolve([]), l => { if (!s.errors) return nota('Tarda, pero no ha fallado.'); const m = (l || []).filter(x => x.module === s.module); return m.length ? lista('Qué pasó', m.map(x => ({ t: motivoClaro(x), sub: `${cuando(x.last).replace(/\.$/, '')}. Para soporte: ${x.reason}${x.place ? ` (${x.place})` : ''}`, v: `${num(x.times)} ${x.times === 1 ? 'vez' : 'veces'}` }))) : nota('De estas fallas no quedó el motivo: se guarda desde el 29 de diciembre.'); }); }, max: Math.max(8000, ...malos.map(s => s.avgMs || 0)), filas: malos.slice(0, 5).map(s => { const lento = s.avgMs > 4000, veces = `${num(s.errors)} ${s.errors === 1 ? 'vez' : 'veces'}`; return { t: modulo(s.module), valor: s.avgMs || 0, texto: s.avgMs == null ? '–' : segundos(s.avgMs), alerta: lento, nota: s.errors ? `${lento ? 'Tarda y falló' : 'Abre rápido, pero falló'} ${veces}` : 'Tarda en abrir' }; }), vacio: (d.salud || []).length ? 'Todo abre rápido y sin errores.' : 'Todavía no hay tiempos medidos.' });
  el(c, 'gSin')?.addEventListener('click', () => abreHoja('Lo que nadie abrió', z => { z.innerHTML = `<p>En los últimos ${r.dias} días. Candidatos a explicar mejor o a quitar.</p><ul class="tb-sin">${sinUso.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`; }));
  if (!st) return;
  const caja = el(c, 'gGente'), sel = () => cuantos(f.gente) ? f.gente : 'todos'; caja.innerHTML = `${seg('eGente', 'Quiénes', Object.entries(E).filter(([k]) => cuantos(k)).map(([k, t]) => [k, `${t} ${cuantos(k)}`]), sel())}<div></div>`;
  /* Filtrar cambia sólo la tabla: lo demás de la pantalla no se mueve. */
  const pinta = () => tabla(caja.lastElementChild, { nombre: 'Staff', orden: 'hace', filas: gente.filter(p => sel() === 'todos' || p.h.estado === sel()), cols: [{ k: 'nombre', t: 'Nombre', texto: p => `${esc(p.nombre)}<small>${esc(p.rol)}</small>` }, { k: 'hace', t: 'Última vez', texto: p => `<em class="tb-${p.h.estado}">${p.h.t}</em>${p.ultima ? `<small>${cuando(p.ultima)}</small>` : ''}` }, { k: 'entradas', t: 'Entradas', n: true, texto: p => sinContar(p) ? '–' : num(p.entradas) }, { k: 'dias', t: 'Días', n: true, texto: p => sinContar(p) ? '–' : num(p.dias) }] });
  pinta(); alElegir(c, 'eGente', k => { f.gente = k; caja.querySelectorAll('#eGente [data-k]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.k === k))); pinta(); });
}

export const SECCIONES = Object.freeze([
  { k: 'resumen', t: 'Resumen', usa: ['bi', 'tablero', 'manuales', 'registro', 'cancha', 'tienda', 'gente', 'metas'], pinta: resumen },
  { k: 'redes', t: 'Redes sociales', usa: ['bi', 'manuales'], pinta: redes },
  { k: 'marketing', t: 'Marketing', usa: ['bi', 'tablero', 'home', 'marcas'], pinta: marketing },
  { k: 'registro', t: 'Registro', usa: ['bi', 'registro', 'cancha'], pinta: registro },
  { k: 'tienda', t: 'Tienda', usa: ['bi', 'tienda'], pinta: tienda },
  { k: 'tanneros', t: 'TannerOS', usa: ['uso', 'salud', 'gente'], pinta: tanneros }
]);
