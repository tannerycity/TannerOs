/* LAS SECCIONES DEL TABLERO (29/12/2026). Cada una dice qué datos usa y cómo se
 * dibuja. La gráfica se elige por la pregunta: línea = cómo va; dona = de qué se
 * compone; embudo = dónde se pierden; mosaico = qué pesa más; tabla = quién. */
import { navItems } from '/v2/shell.js';
import { ligaPublica } from '/v2/club-publico.js';
import { NEGOCIOS, indicadores, embudo as camino, recomendaciones, posicionGoogle, tasaFacebook, estadoFuente, comparaRedes, cambio, serie } from '/v2/metricas/metricas.js';
import { QUIENES, ranking, total, cambioHome, serieVisitas } from '/v2/metricas/home-calculo.js';
import { suma, de100, pasosDelRegistro, dondeSeSalen, origenes, productosDeTienda, haceCuanto, segundos } from '/v2/metricas/decidir-calculo.js';
import { DE_REDES, REDES, serieRedes, numeroRedes, porRed, porDiaDeSemana, conteo, porTramos, activos } from '/v2/metricas/tablero-calculo.js';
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
const kpi = ({ t, v, f, pie = '', a, on, ir, href, trazo = '', html }) => { const tag = href ? 'a' : a || ir ? 'button' : 'div'; return `<${tag} class="tb-kpi"${href ? ` href="${href}"` : tag === 'button' ? ' type="button"' : ''}${a ? ` data-a="${a}" aria-pressed="${!!on}"` : ''}${ir ? ` data-ir="${ir}"` : ''}><span>${esc(t)}</span>${html || valor(v, f)}${pie}${trazo}</${tag}>`; };
const kpis = l => `<div class="tb-kpis" style="--n:${l.filter(Boolean).length}">${l.filter(Boolean).join('')}</div>`;
const carta = (id, t, sub = '', { ancha = false, toda = false, extra = '' } = {}) => `<section class="tb-carta${toda ? ' toda' : ancha ? ' ancha' : ''}" aria-labelledby="${id}T"><header><div><h2 id="${id}T">${esc(t)}</h2>${sub ? `<p>${esc(sub)}</p>` : ''}</div>${extra}</header><div id="${id}" class="tb-graf"></div></section>`;
const mas = (id, t) => `<button type="button" class="tb-mas" id="${id}">${esc(t)}</button>`;
const seg = (id, nombre, l, sel) => `<div class="tb-seg" id="${id}" data-segmento role="group" aria-label="${esc(nombre)}">${l.map(([k, t]) => `<button type="button" data-k="${k}" aria-pressed="${k === sel}">${esc(t)}</button>`).join('')}</div>`;
const alElegir = (c, id, f) => el(c, id)?.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) f(b.dataset.k); });
const nombreDe = (n, ctx) => n === 'tcp' ? 'TCP' : ctx.organization_name || 'Club';
const conRedes = bi => NEGOCIOS.filter(n => (bi?.cuentas || []).some(c => ['instagram', 'facebook'].includes(c.fuente) && c.negocio === n.k)).map(n => n.k);
const aSecciones = (c, ir) => c.querySelectorAll('[data-ir]').forEach(b => b.addEventListener('click', () => ir(b.dataset.ir)));

/* ---- Resumen: cómo vamos y qué hacer ---- */
const A_DONDE = { Facebook: 'redes', Instagram: 'redes', 'Search Console': 'marketing', 'Google Analytics': 'marketing', 'Meta Ads': 'marketing' };
export function queHacer({ d, r }) {
  const l = [], reg = d.registro && dondeSeSalen(d.registro), prod = d.tienda ? productosDeTienda(d.tienda).filter(p => p.alerta) : [];
  if (d.cancha?.sinMover) l.push({ peso: 95, titulo: `${num(d.cancha.sinMover)} ${d.cancha.sinMover === 1 ? 'registro sigue' : 'registros siguen'} sin respuesta`, texto: 'Se registraron hace más de 2 días y siguen como «Nuevo».', href: '/prospectos/', boton: 'Abrir Fichajes' });
  if (reg) l.push({ peso: 75, titulo: `El registro se atora en ${reg.t}`, texto: `${num(reg.sinLlenar)} de ${num(reg.base)} que empezaron no lo llenaron.`, ir: 'registro' });
  if (prod.length) l.push({ peso: 72, titulo: 'Lo ven y nadie lo pide', texto: `${prod.slice(0, 3).map(p => p.nombre).join(', ')}. Revisa precio, foto o tallas.`, ir: 'tienda' });
  if (d.bi) for (const n of conRedes(d.bi)) l.push(...recomendaciones(d.bi, n, r, indicadores(d.bi, n, r)).filter(i => i.fuente !== 'TannerOS' && (n === 'club' || i.tono === 'alerta') && i.tono !== 'info').map(i => ({ peso: i.tono === 'bien' ? 20 : i.peso - (n === 'tcp' ? 15 : 0), titulo: i.titulo, texto: i.texto, ir: A_DONDE[i.fuente] || 'marketing', bien: i.tono === 'bien' })));
  return l.sort((a, b) => b.peso - a.peso).slice(0, 3);
}
function resumen({ cuerpo: c, d, r, puede, ctx, ir }) {
  const bi = d.bi || { filas: [], cuentas: [] }, neg = conRedes(bi), g = indicadores(bi, 'club', r).find(k => k.k === 'clics_google');
  const v = numeroRedes(bi, 'club', 'vistas', r), sg = numeroRedes(bi, 'club', 'seguidores', r, { manuales: d.manuales || [] }), pr = conteo(bi.prospectos, r.desde, r.hasta), pa = conteo(bi.prospectos, r.antesDesde, r.antesHasta), i = conteo(bi.inscripciones, r.desde, r.hasta), ia = conteo(bi.inscripciones, r.antesDesde, r.antesHasta);
  const cob = d.tablero?.kpis?.find(k => k.kpi === 'cobrado'), ped = d.tienda?.midiendoDesde ? suma(d.tienda, 'pidio') : null, gente = d.gente?.personas, hacer = queHacer({ d, r });
  c.innerHTML = kpis([
    kpi({ t: 'Te vieron en redes', v: v.valor, pie: sube(v.cambio), ir: 'redes', trazo: mini(serieRedes(bi.filas, 'club', 'vistas', r.desde, r.hasta).map(p => p.valor)) }),
    kpi({ t: 'Seguidores', v: sg.valor, pie: dif(sg.diferencia), ir: 'redes', trazo: mini(serieRedes(bi.filas, 'club', 'seguidores', r.desde, r.hasta).map(p => p.valor)) }),
    g && kpi({ t: 'Clics desde Google', v: g.valor, pie: sube(g.cambio), ir: 'marketing', trazo: mini(g.serie.map(p => p.valor)) }),
    kpi({ t: 'Prospectos', v: pr, pie: gris(pa == null ? '' : `Antes: ${num(pa)}`), ir: 'marketing' }),
    kpi({ t: 'Inscritos', v: i, pie: gris(ia == null ? '' : `Antes: ${num(ia)}`), ir: 'marketing' }),
    cob && kpi({ t: 'Cobrado', v: cob.valor, f: pesos, pie: sube(cambio(cob.valor, cob.anterior)), href: '/dinero/' }),
    kpi({ t: 'Pedidos en la tienda', v: ped, pie: gris(ped == null ? '' : `${num(suma(d.tienda, 'abrio'))} visitas`), ir: 'tienda' }),
    puede.equipo && gente && kpi({ t: 'Staff que entró esta semana', v: activos(gente), pie: gris(`De ${gente.length}`), ir: 'tanneros' })
  ]) + `<div class="tb-grid">${carta('gVistas', 'Te vieron en redes', `Por día, del ${fecha(r.desde)} al ${fecha(r.hasta)}`, { ancha: true })}
    <section class="tb-carta" aria-labelledby="gHacerT"><header><div><h2 id="gHacerT">Qué hacer ahora</h2></div></header><div class="tb-hacer">${hacer.length ? hacer.map(h => `<${h.href ? `a href="${h.href}"` : `button type="button" data-ir="${h.ir}"`} class="${h.bien ? 'bien' : ''}"><span><b>${esc(h.titulo)}</b><small>${esc(h.texto)}</small></span>${FLECHA}</${h.href ? 'a' : 'button'}>`).join('') : '<p class="tb-nada">Nada urgente en este periodo.</p>'}</div></section></div>`;
  lineas(el(c, 'gVistas'), { nombre: 'Te vieron en redes, por día', formato: corto, series: neg.map((n, k) => ({ t: nombreDe(n, ctx), color: COLOR[k], puntos: puntos(serieRedes(bi.filas, n, 'vistas', r.desde, r.hasta)) })).filter(s => s.puntos.length) });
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
    ${carta('gSemana', mejor ? `El ${mejor.t.toLowerCase()} es cuando más te ven` : 'Qué día te ven más', semana ? 'Promedio por día de la semana' : '')}
    ${carta('gTasa', 'Qué tanto conversan', 'Interacciones por cada 100 vistas en Facebook')}
    <section class="tb-carta tb-pie"><button type="button" class="tb-boton" id="rTabla">Ver todo en una tabla</button>${puede.audiencia ? '<a class="tb-boton claro" href="/patrocinadores/?vista=audiencia">Actualizar TikTok</a>' : ''}<p>Las redes se leen una vez al día, a las 6:15 a.m. Los seguidores suman cuentas, no personas.</p></section></div>`;
  const s = neg.map(n => ({ t: nombreDe(n, ctx), color: color(n), puntos: puntos(ser(n, k, r.desde, r.hasta)) })).filter(q => q.puntos.length);
  if (uno && s.length && !DE_REDES[k].ultimo) { const a = ser(neg[0], k, r.antesDesde, r.antesHasta); if (a.some(p => p.valor != null)) { s[0].t = 'Este periodo'; s.push({ t: `Los ${r.dias} días anteriores`, color: 'var(--tos-dato-otros)', antes: true, puntos: a.map((p, i) => ({ etiqueta: s[0].puntos[i]?.etiqueta, valor: p.valor })) }); } }
  lineas(el(c, 'gRedes'), { nombre: `${DE_REDES[k].t}, por día`, formato: corto, series: s, desdeCero: !DE_REDES[k].ultimo });
  const red = q => { f.red = f.red === q ? '' : q; repinta('#gDona button'); };
  dona(el(c, 'gDona'), { nombre: 'Seguidores por red', sub: 'seguidores', partes: porRed(bi, neg, r, man).map((p, i) => ({ ...p, color: COLOR[i] })), elegido: f.red, alTocar: red });
  if (semana) columnas(el(c, 'gSemana'), { nombre: 'Promedio de vistas por día de la semana', formato: corto, datos: semana.map(q => ({ etiqueta: q.t, pie: q.t.slice(0, 3), valor: q.valor, fuerte: q.fuerte })) });
  else el(c, 'gSemana').innerHTML = '<p class="tb-nada">Hacen falta 3 semanas de datos. Elige 28 o 90 días.</p>';
  barras(el(c, 'gTasa'), { filas: neg.map(n => ({ n, t: nombreDe(n, ctx), v: tasaFacebook(bi, n, r.desde, r.hasta), a: tasaFacebook(bi, n, r.antesDesde, r.antesHasta) })).filter(q => q.v != null).map(q => ({ t: q.t, valor: q.v, texto: `${q.v}`, nota: q.a == null ? '' : `Antes: ${q.a}` })) });
  c.querySelectorAll('[data-a]').forEach(b => b.addEventListener('click', () => { f.redes = b.dataset.a; repinta(`[data-a="${f.redes}"]`); }));
  alElegir(c, 'rNegocio', q => { f.negocio = q; repinta(`#rNegocio [data-k="${q}"]`); });
  el(c, 'rQuita')?.addEventListener('click', () => { f.red = ''; repinta('#gDona button'); });
  el(c, 'rTabla').addEventListener('click', () => abreHoja('Redes sociales', h => { const q = comparaRedes(bi, r, man);
    tabla(h, { nombre: `Del ${fecha(r.desde)} al ${fecha(r.hasta)}`, orden: 'red', cols: [{ k: 'red', t: 'Red' }, { k: 'dato', t: 'Dato' }, ...q.negocios.map((n, i) => ({ k: `v${i}`, t: n === 'tcp' ? 'TCP' : 'Club', n: true, texto: z => z[`v${i}`] == null ? 'Sin medir' : num(z[`v${i}`]) }))],
      filas: q.redes.flatMap(z => z.filas.map(y => ({ red: z.t, dato: y.t, ...Object.fromEntries(y.celdas.map((v, i) => [`v${i}`, v.valor])) }))) }); }));
}

/* ---- Marketing: del primer vistazo a la inscripción ---- */
const FUENTES = { ga4: 'Google Analytics', search_console: 'Google Search Console', meta_ads: 'Anuncios de Meta', facebook: 'Facebook', instagram: 'Instagram', gbp: 'Perfil de Google (Maps)' };
function marketing({ cuerpo: c, d, r, filtro: f, abreHoja, repinta }) {
  const bi = d.bi || { filas: [], cuentas: [] }, ks = indicadores(bi, 'club', r), q = k => ks.find(x => x.k === k), h = d.home, pos = posicionGoogle(bi, 'club', r.desde, r.hasta), mide = h?.midiendoDesde;
  const google = (k, t, pie) => q(k) && { k, t, v: q(k).valor, pie: pie || sube(q(k).cambio), serie: q(k) };
  const l = [google('clics_google', 'Clics desde Google'), google('impresiones_google', 'Saliste en Google', pos == null ? '' : gris(`Lugar promedio: ${pos}`)), google('visitas_web', 'Visitas al sitio web'),
    { k: 'app', t: 'Visitas a la app', v: mide ? total(h, 'visita') : null, pie: h ? sube(cambioHome(h, 'visita')) : '' },
    { k: 'prospectos', t: 'Prospectos', v: conteo(bi.prospectos, r.desde, r.hasta), pie: gris(d.bi ? `Antes: ${num(conteo(bi.prospectos, r.antesDesde, r.antesHasta))}` : '') },
    { k: 'inscripciones', t: 'Inscritos', v: conteo(bi.inscripciones, r.desde, r.hasta), pie: gris(d.bi ? `Antes: ${num(conteo(bi.inscripciones, r.antesDesde, r.antesHasta))}` : '') }].filter(Boolean);
  const s = l.find(x => x.k === f.marketing) || l[0], pasos = camino(bi, 'club', r, ks), marcas = d.marcas || [];
  c.innerHTML = kpis(l.map(x => kpi({ t: x.t, v: x.v, pie: x.pie, a: x.k, on: x === s }))) + `<div class="tb-grid">
    ${carta('gMk', s.t, ['prospectos', 'inscripciones'].includes(s.k) ? (r.dias > 7 ? 'Por semana' : 'Por día') : s.k === 'visitas_web' ? 'Por día, sólo quien acepta cookies' : 'Por día', { ancha: true })}
    <section class="tb-carta" aria-labelledby="gCaminoT"><header><div><h2 id="gCaminoT">El camino a inscribirse</h2><p>Del club, en este periodo</p></div></header><ol class="tb-camino">${pasos.map(p => `<li class="${p.valor == null ? 'sin' : ''}" title="${esc(p.nota)}"><span>${esc(p.t)}</span><b>${p.valor == null ? 'Sin medir' : num(p.valor)}</b></li>`).join('')}</ol></section>
    ${carta('gBuscan', 'Qué buscan en la app', 'Toques en la pantalla de entrada', { extra: seg('mQuien', 'Quién', QUIENES, f.quien) })}
    ${carta('gMarcas', 'Patrocinadores', 'Veces que se vio su logo')}
    <section class="tb-carta tb-pie"><button type="button" class="tb-boton" id="mTabla">Ver todos los números</button><button type="button" class="tb-boton claro" id="mFuentes">De dónde salen</button><p>Lo que no está conectado dice «Sin medir», nunca un cero inventado.</p></section></div>`;
  const g = el(c, 'gMk');
  if (s.serie) { const a = serie(bi.filas, s.serie.fuente, 'club', s.serie.metrica, r.antesDesde, r.antesHasta), p = puntos(s.serie.serie);
    lineas(g, { nombre: `${s.t}, por día`, formato: corto, series: [{ t: 'Este periodo', color: COLOR[0], puntos: p }, ...(a.some(x => x.valor != null) ? [{ t: `Los ${r.dias} días anteriores`, color: 'var(--tos-dato-otros)', antes: true, puntos: a.map((x, i) => ({ etiqueta: p[i]?.etiqueta, valor: x.valor })) }] : [])] }); }
  else if (s.k === 'app') columnas(g, { nombre: 'Visitas a la app, por día', datos: h ? serieVisitas(h).map(p => ({ etiqueta: fecha(p.dia), pie: fecha(p.dia), valor: p.valor })) : [] });
  else columnas(g, { nombre: s.t, datos: porTramos(bi[s.k], r).map(t => ({ etiqueta: t.desde === t.hasta ? fecha(t.desde) : `${fecha(t.desde)} al ${fecha(t.hasta)}`, pie: fecha(t.desde), valor: t.valor })) });
  barras(el(c, 'gBuscan'), { filas: mide ? ranking(h, f.quien).filter(b => b.n).slice(0, 6).map(b => ({ t: b.t, valor: b.n })) : [], vacio: 'Nadie ha tocado nada en este periodo.' });
  barras(el(c, 'gMarcas'), { filas: marcas.filter(m => m.vistas || m.total).sort((a, b) => b.vistas - a.vistas || b.total - a.total).slice(0, 6).map(m => ({ t: m.nombre, valor: m.vistas || 0, nota: m.web ? `${num(m.total)} ${m.total === 1 ? 'toque' : 'toques'}` : 'Le falta su página o Instagram' })), vacio: 'Todavía no se cuentan vistas de los logos.' });
  c.querySelectorAll('[data-a]').forEach(b => b.addEventListener('click', () => { f.marketing = b.dataset.a; repinta(`[data-a="${f.marketing}"]`); }));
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
function registro({ cuerpo: c, d, r, ctx, abreHoja }) {
  const g = d.registro || {}, n = d.cancha || {}, abrio = suma(g, 'abrio'), termino = suma(g, 'termino'), mide = g.midiendoDesde, peor = dondeSeSalen(g), campos = pasosDelRegistro(g), empezo = suma(g, 'empezo'), falla = suma(g, 'fallo');
  const fila = p => ({ t: p.t, valor: p.porCien, texto: `${p.porCien}%`, alerta: peor?.k === p.k, nota: p.falta ? `${num(p.falta)} tocaron Enviar sin llenarlo` : '' }), pct = (a, b) => b ? gris(`${de100(a, b)} de cada 100`) : '';
  c.innerHTML = `${n.sinMover ? `<a class="tb-aviso" href="/prospectos/"><span><b>${num(n.sinMover)} ${n.sinMover === 1 ? 'sigue' : 'siguen'} como «Nuevo»</b> desde hace más de 2 días. Escríbeles en Fichajes.</span>${FLECHA}</a>` : ''}${falla ? `<p class="tb-aviso">${num(falla)} ${falla === 1 ? 'vez falló' : 'veces falló'} al enviarse el registro.</p>` : ''}
    ${kpis([kpi({ t: 'Abrieron el registro', v: mide ? abrio : null }), kpi({ t: 'Lo terminaron', v: mide ? termino : null, pie: pct(termino, abrio) }), kpi({ t: 'Vinieron a entrenar', v: n.vinieron, pie: n.registros ? gris(`De ${num(n.registros)} registrados`) : '' }), kpi({ t: 'Se inscribieron', v: n.inscritos, pie: pct(n.inscritos, n.registros) })])}
    <div class="tb-grid">${carta('gForma', 'Dónde se quedan', 'Del formulario de registro')}
    ${carta('gCampos', peor ? `Se atoran en ${peor.t}` : 'Qué dejan sin llenar', 'De cada 100 que empezaron, cuántos lo llenaron', { extra: empezo ? mas('gCamposMas', 'Ver los 14') : '' })}
    ${carta('gCanales', 'Cómo nos conocieron', 'Lo que contestan al registrarse')}
    ${carta('gCancha', 'Del registro a la cancha', `Quienes se registraron en ${r.dias} días`)}
    ${carta('gOrigen', 'Qué liga los trajo', 'Cuántos abrieron el registro')}
    <section class="tb-carta tb-pie"><button type="button" class="tb-boton" id="gLigas">Ligas para compartir</button><p>${mide ? `Se mide desde el ${fecha(mide)}. ` : ''}Son visitas, no personas, y nunca se guarda lo que escriben.</p></section></div>`;
  embudo(el(c, 'gForma'), { pasos: [['Lo abrieron', abrio], ['Empezaron', empezo], ['Tocaron Enviar', suma(g, 'intento')], ['Terminaron', termino]].map(([t, valor]) => ({ t, valor })), vacio: 'Nadie ha abierto el registro en este periodo.' });
  barras(el(c, 'gCampos'), { max: 100, filas: empezo ? [...campos].sort((a, b) => a.porCien - b.porCien).slice(0, 5).map(fila) : [], vacio: 'Todavía nadie lo ha empezado en este periodo.' });
  dona(el(c, 'gCanales'), { nombre: 'Cómo nos conocieron', sub: 'registros', partes: enPartes((n.canales || []).map(x => ({ k: x.canal, t: x.canal, valor: x.registros }))) });
  embudo(el(c, 'gCancha'), { pasos: [['Se registraron', n.registros || 0], ['Vinieron', n.vinieron || 0], ['Se inscribieron', n.inscritos || 0]].map(([t, valor]) => ({ t, valor })), vacio: 'Nadie se registró en este periodo.' });
  barras(el(c, 'gOrigen'), { filas: origenes(g).slice(0, 6).map(o => ({ t: o.t, valor: o.abrio, nota: `${num(o.termino)} ${o.termino === 1 ? 'terminó' : 'terminaron'}` })) });
  el(c, 'gCamposMas')?.addEventListener('click', () => abreHoja('Qué llenan y qué dejan', z => barras(z, { max: 100, filas: campos.map(fila) })));
  el(c, 'gLigas').addEventListener('click', () => abreHoja('Ligas para compartir', z => hojaLigas(z, ctx)));
}

/* ---- Tienda ---- */
function tienda({ cuerpo: c, d }) {
  const g = d.tienda;
  if (!g?.midiendoDesde) { c.innerHTML = '<p class="tb-nada">Todavía no hay visitas contadas. Empieza en cuanto alguien abra la tienda.</p>'; return; }
  const abrio = suma(g, 'abrio'), pidio = suma(g, 'pidio'), prods = productosDeTienda(g), sin = prods.filter(p => p.alerta);
  c.innerHTML = `${sin.length ? `<p class="tb-aviso"><span><b>Lo ven y nadie lo pide:</b> ${sin.slice(0, 5).map(p => esc(p.nombre)).join(', ')}. Revisa precio, foto o tallas.</span></p>` : ''}
    ${kpis([kpi({ t: 'Abrieron la tienda', v: abrio }), kpi({ t: 'Agregaron algo', v: suma(g, 'agrego') }), kpi({ t: 'Pedidos', v: pidio }), kpi({ t: 'De cada 100 visitas, piden', v: de100(pidio, abrio) ?? 0 })])}
    <div class="tb-grid">${carta('gCompra', 'Dónde se quedan', 'De abrir la tienda a levantar el pedido', { ancha: true })}${carta('gTOrigen', 'De dónde llegan', 'Visitas a la tienda')}
    ${carta('gProd', 'Producto por producto', 'Toca un título para ordenar', { toda: true })}</div><p class="tb-nota">Se mide desde el ${fecha(g.midiendoDesde)}. Son visitas, no personas.</p>`;
  embudo(el(c, 'gCompra'), { pasos: [['Abrieron', abrio], ['Agregaron algo', suma(g, 'agrego')], ['Fueron a pedir', suma(g, 'pagar')], ['Pidieron', pidio]].map(([t, valor]) => ({ t, valor })), vacio: 'Nadie ha abierto la tienda en este periodo.' });
  dona(el(c, 'gTOrigen'), { nombre: 'De dónde llegan a la tienda', sub: 'visitas', partes: enPartes(origenes(g).map(o => ({ k: o.o, t: o.t, valor: o.abrio }))) });
  if (prods.length) tabla(el(c, 'gProd'), { nombre: 'Productos', orden: 'ver', alReves: true, filas: prods, cols: [{ k: 'nombre', t: 'Producto', texto: p => esc(p.nombre) }, { k: 'ver', t: 'Lo ven', n: true }, { k: 'agrego', t: 'Agregan', n: true }, { k: 'pidio', t: 'Piden', n: true, texto: p => p.alerta ? '<em class="tb-mal">0, revísalo</em>' : num(p.pidio) }] });
  else barras(el(c, 'gProd'), { filas: [], vacio: 'Nadie ha abierto un producto en este periodo.' });
}

/* ---- TannerOS: quién usa la app ---- */
const modulo = k => navItems.find(x => x.code === k)?.label || k.replace(/_/g, ' ');
function tanneros({ cuerpo: c, d, r, filtro: f, abreHoja, repinta }) {
  const uso = d.uso || {}, mods = uso.modules || [], st = d.gente, ahora = new Date(), gente = (st?.personas || []).map(p => { const h = haceCuanto(p.ultima); return { ...p, h, hace: h.dias }; }), abiertos = new Set(mods.map(m => m.module));
  const sinUso = navItems.filter(x => !abiertos.has(x.code) && !x.fueraDelMenu).map(x => x.label), malos = (d.salud || []).filter(s => s.avgMs > 4000 || s.errors > 0).sort((a, b) => b.errors - a.errors || b.avgMs - a.avgMs), n = activos(gente, ahora);
  const dau = new Map((uso.dau || []).map(x => [x.day, x.users])), dias = uso.from ? Array.from({ length: r.dias }, (_, i) => new Date(Date.parse(`${uso.from}T12:00:00Z`) + i * 864e5).toISOString().slice(0, 10)) : [], parcial = st && (!st.desde || st.desde > st.mes);
  const E = { todos: 'Todos', activo: 'Al día', lejos: 'Más de una semana', ausente: 'Más de un mes', nunca: 'Nunca' }, cuantos = k => k === 'todos' ? gente.length : gente.filter(p => p.h.estado === k).length;
  c.innerHTML = `<div class="tb-grid">${st ? carta('gActivos', 'Quién entró esta semana') : ''}${carta('gDau', 'Personas por día', 'Cuántas usaron la app', { ancha: true })}${carta('gMods', 'Qué usan más', 'Entre más grande, más se abre', { ancha: true, extra: sinUso.length ? mas('gSin', `${sinUso.length} sin abrir`) : '' })}
    ${carta('gSalud', 'Qué tarda o falla', 'Más de 4 segundos en abrir, o con error')}${st ? carta('gGente', 'Persona por persona', 'Toca un título para ordenar', { toda: true }) : ''}</div>
    ${st ? `<p class="tb-nota">Una entrada es abrir la app después de 30 minutos sin usarla.${parcial ? ` Las entradas del mes se cuentan ${st.desde ? `desde el ${fecha(st.desde)}` : 'a partir de hoy'}.` : ''} La lista de personas sólo la ve Presidencia.</p>` : ''}`;
  if (st) anillo(el(c, 'gActivos'), { n, de: gente.length, texto: 'entraron en 7 días', nota: cuantos('nunca') ? `<b>${cuantos('nunca')}</b> nunca ${cuantos('nunca') === 1 ? 'ha' : 'han'} entrado` : '' });
  columnas(el(c, 'gDau'), { nombre: 'Personas que usaron la app, por día', datos: dias.map(x => ({ etiqueta: fecha(x), pie: fecha(x), valor: dau.get(x) || 0 })) });
  mosaico(el(c, 'gMods'), { nombre: 'Pantallas más abiertas', datos: mods.map(m => ({ t: modulo(m.module), valor: m.opens })) });
  barras(el(c, 'gSalud'), { filas: malos.slice(0, 5).map(s => ({ t: modulo(s.module), valor: s.avgMs || 0, texto: s.avgMs == null ? '–' : segundos(s.avgMs), alerta: s.errors > 0, nota: s.errors ? `${num(s.errors)} ${s.errors === 1 ? 'error' : 'errores'}` : 'Sin errores' })), vacio: (d.salud || []).length ? 'Todo abre rápido y sin errores.' : 'Todavía no hay tiempos medidos.' });
  el(c, 'gSin')?.addEventListener('click', () => abreHoja('Lo que nadie abrió', z => { z.innerHTML = `<p>En los últimos ${r.dias} días. Candidatos a explicar mejor o a quitar.</p><ul class="tb-sin">${sinUso.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`; }));
  if (!st) return;
  const caja = el(c, 'gGente'), sel = cuantos(f.gente) ? f.gente : 'todos'; caja.innerHTML = `${seg('eGente', 'Quiénes', Object.entries(E).filter(([k]) => cuantos(k)).map(([k, t]) => [k, `${t} ${cuantos(k)}`]), sel)}<div></div>`;
  tabla(caja.lastElementChild, { nombre: 'Staff', orden: 'hace', filas: gente.filter(p => sel === 'todos' || p.h.estado === sel), cols: [{ k: 'nombre', t: 'Nombre', texto: p => `${esc(p.nombre)}<small>${esc(p.rol)}</small>` }, { k: 'hace', t: 'Última vez', texto: p => `<em class="tb-${p.h.estado}">${p.h.t}</em>${p.ultima ? `<small>${cuando(p.ultima)}</small>` : ''}` }, { k: 'entradas', t: 'Entradas del mes', n: true, texto: p => num(p.entradas) }, { k: 'dias', t: 'Días', n: true }] });
  alElegir(c, 'eGente', k => { f.gente = k; repinta(`#eGente [data-k="${k}"]`); });
}

export const SECCIONES = Object.freeze([
  { k: 'resumen', t: 'Resumen', usa: ['bi', 'tablero', 'manuales', 'registro', 'cancha', 'tienda', 'gente'], pinta: resumen },
  { k: 'redes', t: 'Redes sociales', usa: ['bi', 'manuales'], pinta: redes },
  { k: 'marketing', t: 'Marketing', usa: ['bi', 'tablero', 'home', 'marcas'], pinta: marketing },
  { k: 'registro', t: 'Registro', usa: ['bi', 'registro', 'cancha'], pinta: registro },
  { k: 'tienda', t: 'Tienda', usa: ['bi', 'tienda'], pinta: tienda },
  { k: 'tanneros', t: 'TannerOS', usa: ['uso', 'salud', 'gente'], pinta: tanneros }
]);
