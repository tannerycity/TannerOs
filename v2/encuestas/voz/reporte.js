/* EL REPORTE DE LA VOZ TANNER (29/12/2026): resumen ejecutivo, áreas y mapa.
 * La base sólo manda sumas de 5 o más; aquí no llega ninguna respuesta suelta. */
import { esc, num, dona, enPartes, barras, columnas, mosaico, lineas, COLOR } from '/v2/metricas/graficas.js';
import { KPIS, CONEXION, AREAS, REALES, PRECIOS, kpiDe, todos, conexion, participacion, minutos, lectura, reparto, escalaDe, formaDe } from '/v2/encuestas/voz/kpis.js';
import { aro, radar, tira, clave, calor, mapa, signo, pc, ficha, gente, puntos, abanico, anillos } from '/v2/encuestas/voz/graficas.js';

export const carta = (id, t, sub, html = '', { toda = false, ancha = false, extra = '' } = {}) => `<section class="tb-carta${toda ? ' toda' : ancha ? ' ancha' : ''}" aria-labelledby="${id}T"><header><div><h2 id="${id}T">${esc(t)}</h2>${sub ? `<p>${esc(sub)}</p>` : ''}</div>${extra}</header><div class="tb-graf" id="${id}">${html}</div></section>`;
export const nada = t => `<p class="tb-nada">${esc(t)}</p>`;
const n1 = (n, u, d) => `${num(n)} ${n === 1 ? u : d}`;
const contra = (v, a, u = ' puntos') => a == null || v == null ? '' : Math.round(v) === Math.round(a) ? 'Igual que la edición pasada' : `${signo(v - a)}${Math.abs(Math.round(v - a)) === 1 ? ' punto' : u} contra la edición pasada`;
const pocas = x => x?.corta ? ' Son pocas respuestas: tómalo como pista.' : '';
const CORTO = { joy: 'Emoción', confianza: 'Confianza', entreno: 'Entrenos', seguridad: 'Seguridad', valor: 'Lo que recibe', claridad: 'Información', atencion: 'Atención', cercania: 'Cercanía' };

/* Lo que se diría en voz alta. En pantalla lo cuentan las gráficas. */
export const de10 = v => Math.round(v / 10);

export function pintaReporte(c, { ed, res, antes, detalle }) {
  const p = participacion(res.participacion, ed.acceso), datos = `<ul class="vi-datos"><li><b>${ed.acceso === 'abierta' ? num(p.van) : pc(p.valor)}</b><span>${ed.acceso === 'abierta' ? (p.van === 1 ? 'respuesta' : 'respuestas') : `participó (${num(p.van)} de ${num(p.de)})`}</span></li><li><b>${pc(p.termino)}</b><span>la terminó</span></li><li><b>${p.mediana == null ? '–' : minutos(p.mediana).replace(' min', '')}</b><span>minutos</span></li></ul>`;
  if (!res.total) { const van = Math.min(p.van, res.minimo * 2); c.innerHTML = `<section class="vi-heroe" id="vzVacio"><p class="vi-ceja">Resultados</p><p class="vi-cifra">${num(van)}<small>de ${res.minimo * 2}</small></p>${gente(Math.round(10 * van / (res.minimo * 2)), `${van} de ${res.minimo * 2} respuestas`)}<h2>El primer grupo sale con ${res.minimo * 2} respuestas</h2><p>Se abren en grupos para cuidar el anonimato.</p></section>`; return; }
  const k = todos(res.preguntas), a = antes?.length ? todos(antes.at(-1).res.preguntas) : null, cx = conexion(k), l = lectura(k), nps = k.nps, cont = reparto(res.cuestionario.preguntas.find(q => q.codigo === 'CORE-29'), res.preguntas['CORE-29']);
  const ejes = ['joy', 'entreno', 'confianza', 'seguridad', 'cercania', 'atencion', 'claridad', 'valor'].filter(x => k[x].valor != null).map(x => ({ ...kpiDe(x), ...k[x], corto: CORTO[x] }));
  const rojas = [['CORE-11', 'casi nunca ve trato respetuoso', 'casi nunca ven trato respetuoso'], ['CORE-12', 'dice que su Tanner no se siente seguro', 'dicen que su Tanner no se siente seguro']].map(([q, u, d]) => { const x = res.preguntas[q], m = x?.n ? (x.dist.casi_nunca || 0) + (x.dist.nunca || 0) : 0; return { m, n: x?.n, t: m === 1 ? u : d }; }).filter(x => x.m);
  const destaca = (x, t, clase) => x ? `<button type="button" class="vi-destaca ${clase}" data-kpi="${x.k}"><small>${t}</small>${aro(x.valor, x.t)}<b>${esc(x.t)}</b></button>` : '';
  c.innerHTML = `<section class="vi-heroe"><p class="vi-ceja">Satisfacción</p><p class="vi-cifra">${pc(k.csat.valor)}${a?.csat.valor != null && k.csat.valor != null && Math.round(k.csat.valor) !== Math.round(a.csat.valor) ? `<small>${k.csat.valor > a.csat.valor ? '▲' : '▼'} ${Math.abs(Math.round(k.csat.valor) - Math.round(a.csat.valor))}</small>` : ''}</p>${k.csat.valor == null ? '' : `${gente(de10(k.csat.valor), `${de10(k.csat.valor)} de cada 10 familias`)}<h2>${de10(k.csat.valor)} de cada 10 familias están satisfechas</h2>`}${pocas(k.csat) ? `<p>${pocas(k.csat).trim()}</p>` : ''}${res.cerrada ? '' : '<p>Va en curso. Categorías, mapa y comentarios salen al cerrar.</p>'}${datos}<button type="button" class="vi-abre" data-kpi="csat" aria-label="Ver detalle de satisfacción">${FLECHA}</button></section>
    <div class="vi-dos">${destaca(l.fuertes[0], 'Lo mejor', 'bien')}${destaca(l.atender[0], 'Por mejorar', 'mal')}</div>
    <div class="tb-grid">
      ${rojas.length ? carta('vzRojas', 'Seguridad y trato', 'Cada punto es una familia. Revisar primero', `<div class="vi-rojas">${rojas.map(x => `<div>${puntos(x.m, x.n, `${x.m} de ${x.n} ${x.t}`)}<p><b>${num(x.m)}</b> ${esc(x.t)}</p></div>`).join('')}</div>`, { toda: true }) : ''}
      ${carta('vzNps', 'Nos recomiendan', 'NPS, de −100 a +100. Meta +60', nps.valor == null ? nada('Faltan respuestas.') : `${abanico([{ n: nps.det, clase: 'd' }, { n: nps.pas, clase: 'n' }, { n: nps.pro, clase: 'p' }], signo(nps.valor), `NPS ${signo(nps.valor)}: ${nps.det} no recomiendan, ${nps.pas} neutrales, ${nps.pro} recomiendan`)}<ul class="vi-tres"><li class="d"><b>${nps.det}</b>No</li><li class="n"><b>${nps.pas}</b>Neutral</li><li class="p"><b>${nps.pro}</b>Sí</li></ul>`, { extra: mas('nps') })}
      ${carta('vzCont', 'Piensan continuar', '', '', { extra: mas('continuidad') })}
      ${carta('vzConex', 'Conexión con el club', cx.valor == null ? '' : `${pc(cx.valor)} en promedio`, anillos(CONEXION.de.map(x => ({ t: kpiDe(x).t, valor: k[x].valor }))), { extra: mas('conexion') })}
      ${carta('vzRadar', 'Radiografía del club', antes?.length ? `Punteado: ${antes.at(-1).ed.nombre}` : '', ejes.length > 4 ? radar(ejes, antes?.length ? ejes.map(e => a[e.k]?.valor) : null) : nada('Faltan respuestas para dibujarla.'), { ancha: !!antes?.length, toda: !antes?.length })}
      ${antes?.length ? carta('vzHist', 'Semestre a semestre', '', '') : ''}
      ${carta('vzTodos', 'Todo el club', '', `${CLAVE80}<div class="vi-fichas">${l.lista.filter(x => !['csat', 'continuidad'].includes(x.k)).map(x => ficha({ k: x.k, t: x.t, valor: x.valor, antes: a?.[x.k]?.valor })).join('')}</div>`, { toda: true })}
      ${res.cerrada ? carta('vzCalor', 'Por categoría', 'Más oscuro es mejor', '<p class="tb-nada">Cargando…</p>', { toda: true }) : ''}
      ${res.cerrada ? carta('vzCom', 'Lo que nos dijeron', '', res.comentarios.length ? `<ul class="vi-citas">${res.comentarios.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : nada('Nadie dejó comentario.'), { toda: true }) : ''}
    </div>`;
  const caja = id => c.querySelector(`#${id}`);
  if (cont) dona(caja('vzCont'), { nombre: 'Piensan continuar', centro: pc(k.continuidad.valor), sub: 'sí continúa', partes: [{ k: 'si', t: 'Definitivamente sí', valor: cont[4].n, color: COLOR[0] }, { k: 'ps', t: 'Probablemente sí', valor: cont[3].n, color: 'color-mix(in srgb,var(--tos-dato-1) 50%,var(--tos-relleno))' }, { k: 'ns', t: 'No están seguros', valor: cont[2].n, color: 'var(--tos-dato-otros)' }, { k: 'no', t: 'Probable o definitivamente no', valor: cont[0].n + cont[1].n, color: COLOR[3] }] });
  else caja('vzCont').innerHTML = nada('Faltan respuestas.');
  if (antes?.length) { const e = [...antes.map(x => ({ t: x.ed.nombre, k: todos(x.res.preguntas) })), { t: ed.nombre, k }]; caja('vzHist').classList.toggle('dos', e.length === 2); lineas(caja('vzHist'), { nombre: 'Edición contra edición', formato: v => `${Math.round(v)}%`, desdeCero: false, series: [['csat', 'Satisfacción'], ['continuidad', 'Continuidad']].map(([x, t], i) => ({ t, color: COLOR[i], puntos: e.map(y => ({ etiqueta: y.t, valor: y.k[x].valor })) })) }); }
  c.querySelectorAll('[data-kpi]').forEach(b => b.addEventListener('click', () => detalle(b.dataset.kpi, k)));
}
const FLECHA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>', NOMBRE = { nps: 'recomendación', continuidad: 'continuidad', conexion: 'conexión' };
const mas = k => `<button type="button" class="vi-abre" data-kpi="${k}" aria-label="Ver detalle de ${NOMBRE[k]}">${FLECHA}</button>`;
const CLAVE80 = '<p class="vi-clave80"><span><i></i>80% o más</span><span class="baja"><i></i>Por mejorar</span></p>';
export function pintaCalor(c, porCat) {
  const L = ['csat', 'continuidad', 'joy', 'entreno', 'entrenador', 'confianza', 'seguridad', 'horario', 'puntual', 'atencion', 'cercania', 'valor'], k = porCat.map(x => todos(x.res.preguntas));
  c.innerHTML = porCat.length ? calor(L.map(x => ({ t: kpiDe(x).t, v: k.map(y => y[x].valor) })), porCat.map(x => x.categoria)) : nada('Ninguna categoría juntó 5 respuestas.');
  if (k.some(y => L.some(x => y[x].valor == null))) c.insertAdjacentHTML('beforeend', '<p class="tb-nota">"–": muy pocas respuestas para mostrarlas sin delatar a alguien.</p>');
}

/* La ficha de un indicador: fórmula, denominador, meta y reparto. */
export function fichaKpi(clave_, k, ed, res) {
  if (clave_ === 'conexion') { const cx = conexion(k); return `<div class="tb-det"><div><div class="cifra">${pc(cx.valor)}</div><p>${esc(CONEXION.formula)}. Meta interna: 90%.</p></div><ul>${CONEXION.de.map(x => `<li><span>${esc(kpiDe(x).t)}</span><strong>${pc(k[x].valor)}</strong></li>`).join('')}</ul></div>`; }
  const d = kpiDe(clave_), x = k[clave_], q = res.cuestionario.preguntas.find(y => y.codigo === d.q), r = res.preguntas[d.q] || {};
  return `<div class="tb-det"><div><div class="cifra">${d.nps ? (x.valor == null ? '–' : signo(x.valor)) : pc(x.valor)}</div><p>${esc(q?.texto || '')}</p></div>${tablaDe(q, r)}
    <ul><li><span>Cómo se calcula</span><b class="vi-der">${esc(d.formula)}</b></li><li><span>Respuestas válidas</span><b>${num(x.n)}</b></li><li><span>No sabe o no aplica</span><b>${num(r.na)}</b></li><li><span>Sin contestar</span><b>${num(r.sin)}</b></li><li><span>Edición</span><b>${esc(ed.nombre)}</b></li>${d.meta ? `<li><span>Meta interna</span><b>${d.nps ? '+' : ''}${d.meta}${d.nps ? '' : '%'}</b></li>` : ''}</ul>${x.corta ? '<p>Son menos de 20 respuestas: tómalo como pista, no como tendencia.</p>' : ''}</div>`;
}
export function tablaDe(q, r) {
  if (!r?.n) return nada('Menos de 5 respuestas.');
  return `<ul>${q.opciones.filter(o => !(q.na || []).includes(o.v)).map(o => `<li><span>${esc(o.t)}</span><strong>${num(r.dist?.[o.v])} <small>${pc(100 * (r.dist?.[o.v] || 0) / r.n)}</small></strong></li>`).join('')}</ul>`;
}

/* La etiqueta corta de abajo de cada columna; al tocarla sale completa. */
const PIES = { 'C-02': ['< 500', '500', '1,000', '1,500', '2,000+', 'No'], 'C-05': ['1 mes', '2', '3', '6'], 'F-05': ['< 10', '10-20', '21-30', '31-45', '> 45'], 'A-01': ['< 3 m', '3-6 m', '6-12 m', '> 1 año'] };
const pie = (q, o) => PIES[q.codigo]?.[q.opciones.findIndex(x => x.v === o.k)] || (q.codigo === 'F-06' ? o.t.slice(0, 3) : o.t.replace(' p. m.', ''));
const PRECIO = ['Muy barato', 'Barato', 'Justo', 'Caro', 'Muy caro'];
export function pintaArea(c, { res, area, k, abre }) {
  const A = AREAS.find(x => x.k === area), propias = area === 'presidencia' ? res.cuestionario.preguntas.filter(q => q.codigo.startsWith('EST-')).map(q => q.codigo) : [];
  const qs = [...A.de, ...propias].map(x => res.cuestionario.preguntas.find(q => q.codigo === x)).filter(q => q && formaDe(q) && res.preguntas[q.codigo] && !(area === 'finanzas' && q.nivel === 'banco'));
  const grupo = (l, pre) => {
    const hay = l.filter(q => res.preguntas[q.codigo].n), falta = l.length - hay.length, esc5 = hay.filter(q => formaDe(q) === 'escala'), precios = hay.filter(q => formaDe(q) === 'precio'), otras = hay.filter(q => !['escala', 'precio'].includes(formaDe(q)));
    const fila = (q, orden, der) => { const r = reparto(q, res.preguntas[q.codigo], orden); return `<li><button type="button" data-q="${q.codigo}"><span>${esc(q.texto)}</span><b>${pc(der(r))}</b>${tira(r)}</button></li>`; };
    return (esc5.length ? carta(`${pre}E`, 'Cómo nos califican', '', `${CLAVE80}<div class="vi-fichas">${esc5.map(q => { const r = reparto(q, res.preguntas[q.codigo]); return { q: q.codigo, t: KPIS.find(x => x.q === q.codigo)?.t || q.texto.replace(/[¿?]/g, ''), valor: r[3].pct + r[4].pct }; }).sort((x, y) => y.valor - x.valor).map(ficha).join('')}</div>`, { toda: true }) : '')
      + (precios.length ? carta(`${pre}P`, 'Cómo ven los precios', 'El número es el % que lo ve caro o muy caro', `<ul class="vi-filas">${precios.map(q => fila(q, PRECIOS, r => r[3].pct + r[4].pct)).join('')}</ul>${clave(PRECIO, 'precio')}`.replaceAll('class="vi-tira ', 'class="vi-tira precio '), { toda: true }) : '')
      + otras.map(q => carta(`q${q.codigo}`, q.texto, `${num(res.preguntas[q.codigo].n)} respuestas${q.tipo === 'varias' ? ', podían elegir varias' : ''}`, '', { extra: `<button type="button" class="vi-abre" data-q="${q.codigo}" aria-label="Ver detalle">${FLECHA}</button>` })).join('')
      + (falta ? `<p class="tb-nota vi-toda">${falta === 1 ? '1 pregunta todavía no junta' : `${falta} preguntas todavía no juntan`} 5 respuestas.</p>` : '');
  };
  const core = qs.filter(q => q.nivel === 'core'), otras = qs.filter(q => ['extra', 'insight'].includes(q.nivel));
  const reales = area === 'presidencia' ? carta('vzReal', 'Lo que dicen contra lo que pasa', 'La encuesta mide percepción. El dato real vive en otra parte y nunca se liga a una familia', `<ul class="vi-real">${REALES.map(([x, t, real, href]) => `<li><span><b>${esc(t)}</b><strong>${k[x].valor == null ? '–' : x === 'nps' ? signo(k[x].valor) : pc(k[x].valor)}</strong></span><span>${esc(real)}${href ? `<a href="${href}">Ver</a>` : '<small>TannerOS todavía no lo mide</small>'}</span></li>`).join('')}</ul>`, { toda: true }) : '';
  c.innerHTML = `<div class="tb-grid">${grupo(core, 'c') || ''}</div>${reales ? `<div class="tb-grid">${reales}</div>` : ''}${otras.length ? `<h2 class="vi-titulo">Preguntas adicionales</h2><p class="tb-nota">Sólo las vieron algunas familias o las contestaron por gusto: no representan a todo el club.</p><div class="tb-grid">${grupo(otras, 'x')}</div>` : ''}`;
  for (const q of qs) {
    const caja = document.getElementById(`q${q.codigo}`), r = res.preguntas[q.codigo]; if (!caja) continue;
    const op = q.opciones.filter(o => !(q.na || []).includes(o.v)).map(o => ({ k: o.v, t: o.t, valor: r.dist?.[o.v] || 0 })), f = formaDe(q);
    if (f === 'dona') { const p = enPartes(op), top = p[0]; dona(caja, { nombre: q.texto, partes: p, centro: pc(100 * top.valor / r.n), sub: top.t }); }
    else if (f === 'columnas') { const m = Math.max(...op.map(o => o.valor)); columnas(caja, { nombre: q.texto, datos: op.filter(o => o.k !== 'ninguno' && o.k !== 'igual').map(o => ({ etiqueta: o.t, pie: pie(q, o), valor: o.valor, fuerte: o.valor === m })) }); }
    else if (f === 'mosaico') mosaico(caja, { nombre: q.texto, datos: op, alTocar: () => abre(q) });
    else barras(caja, { filas: op.filter(o => o.valor).sort((x, y) => y.valor - x.valor).slice(0, 5).map(o => ({ t: o.t, valor: o.valor, texto: pc(100 * o.valor / r.n) })) });
  }
  c.querySelectorAll('[data-q]').forEach(b => b.addEventListener('click', () => abre(res.cuestionario.preguntas.find(q => q.codigo === b.dataset.q))));
}

export function pintaMapa(c, { m, cuest, abreHoja }) {
  if (!m.cerrada) { c.innerHTML = `<div class="tb-grid">${carta('vzM', 'Mapa Tanner', '', nada('Se abre al cerrar la edición. Mientras está abierta, un punto nuevo en el mapa podría delatar a una familia.'), { toda: true })}</div>`; return; }
  const dibujo = mapa(m.zonas), max = Math.max(1, ...m.zonas.map(z => z.n));
  c.innerHTML = `<div class="tb-grid">${carta('vzM', 'Mapa Tanner', 'Familias que respondieron, no todas las del club. Cada zona junta 5 o más', m.zonas.length ? (dibujo && `${dibujo}<p class="tb-nota">Ubicaciones aproximadas, de los <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">colaboradores de OpenStreetMap</a>.</p>`) || nada('Las colonias todavía no tienen ubicación, por eso sale como lista.') : nada('Ninguna zona juntó 5 familias.'), { ancha: true })}
    ${carta('vzZ', 'Zonas', `${num(m.total)} familias dijeron su colonia`, m.zonas.length ? `<ul class="vi-zonas">${m.zonas.map(z => `<li><button type="button" data-zona="${esc(z.zona)}"><i style="--w:${z.n / max}"></i><span><b>${esc(z.titulo)}</b><small>${esc(z.municipio)}</small></span><strong>${num(z.n)}</strong></button></li>`).join('')}</ul>${m.ocultas ? '<p class="tb-nota">Hay zonas con menos de 5 familias. No se enseñan.</p>' : ''}` : '')}</div>`;
  const ve = id => { const z = m.zonas.find(x => x.zona === id); abreHoja(z.titulo, `<div class="tb-det"><div><div class="cifra">${num(z.n)}</div><p>familias que respondieron</p></div>${z.cruces ? '' : nada('Con menos de 10 familias no se desglosa, para que nadie quede señalado.')}${Object.entries(z.cruces || {}).map(([q, d]) => { const p = cuest.preguntas.find(x => x.codigo === q), n = Object.values(d).reduce((a, x) => a + x, 0); return p ? `<section><h3>${esc(p.texto)}</h3>${n < 5 ? nada('Menos de 5 respuestas.') : `<ul>${p.opciones.filter(o => d[o.v]).sort((a, b) => d[b.v] - d[a.v]).map(o => `<li><span>${esc(o.t)}</span><strong>${num(d[o.v])}</strong></li>`).join('')}</ul>`}</section>` : ''; }).join('')}</div>`); };
  c.querySelectorAll('[data-zona]').forEach(b => { b.addEventListener('click', () => ve(b.dataset.zona)); b.addEventListener('keydown', e => { if (e.key === 'Enter' && b.tagName === 'g') ve(b.dataset.zona); }); });
}
