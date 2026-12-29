/* EL REPORTE DE LA VOZ TANNER (29/12/2026): resumen ejecutivo, áreas y mapa.
 * La base sólo manda sumas de 5 o más; aquí no llega ninguna respuesta suelta. */
import { esc, num, dona, enPartes, barras, columnas, mosaico, lineas, COLOR } from '/v2/metricas/graficas.js';
import { KPIS, CONEXION, AREAS, REALES, PRECIOS, kpiDe, todos, conexion, participacion, minutos, lectura, reparto, escalaDe, formaDe } from '/v2/encuestas/voz/kpis.js';
import { medidor, aro, radar, tira, clave, calor, mapa, signo, pc } from '/v2/encuestas/voz/graficas.js';

export const carta = (id, t, sub, html = '', { toda = false, ancha = false, extra = '' } = {}) => `<section class="tb-carta${toda ? ' toda' : ancha ? ' ancha' : ''}" aria-labelledby="${id}T"><header><div><h2 id="${id}T">${esc(t)}</h2>${sub ? `<p>${esc(sub)}</p>` : ''}</div>${extra}</header><div class="tb-graf" id="${id}">${html}</div></section>`;
export const nada = t => `<p class="tb-nada">${esc(t)}</p>`;
const n1 = (n, u, d) => `${num(n)} ${n === 1 ? u : d}`;
const contra = (v, a, u = ' puntos') => a == null || v == null ? '' : Math.round(v) === Math.round(a) ? 'Igual que la edición pasada' : `${signo(v - a)}${Math.abs(Math.round(v - a)) === 1 ? ' punto' : u} contra la edición pasada`;
const pocas = x => x?.corta ? ' Son pocas respuestas: tómalo como pista.' : '';
const CORTO = { joy: 'Emoción', confianza: 'Confianza', entreno: 'Entrenos', seguridad: 'Seguridad', valor: 'Lo que recibe', claridad: 'Información', atencion: 'Atención', cercania: 'Cercanía' };

export function frase(k) {
  const l = lectura(k), s = k.csat?.valor; if (s == null) return '';
  const de10 = Math.round(s / 10), a = l.atender[0];
  return `${de10 === 10 ? 'Casi todas' : `${de10} de cada 10`} familias están satisfechas. Lo más fuerte: ${l.fuertes[0].t.toLowerCase()} (${pc(l.fuertes[0].valor)}).${a ? ` Lo primero por atender: ${a.t.toLowerCase()} (${pc(a.valor)}).` : ' Ningún tema quedó debajo de 80%.'}`;
}

export function pintaReporte(c, { ed, res, antes, detalle }) {
  const p = participacion(res.participacion, ed.acceso), cab = `<section class="tb-meta vi-participa"><div class="vi-dato">${aro(p.valor, 'Participación')}<span><b>${ed.acceso === 'abierta' ? `${n1(p.van, 'respuesta', 'respuestas')}` : `${num(p.van)} de ${n1(p.de, 'familia', 'familias')}`}</b><small>${ed.acceso === 'abierta' ? `Con liga abierta no se comprueba qué familia contestó. Hay ${n1(p.de, 'familia', 'familias')} en el club` : 'participaron'}</small></span></div>
    <div class="vi-dato"><span><b>${pc(p.termino)}</b><small>terminó de los que empezaron</small></span></div><div class="vi-dato"><span><b>${minutos(p.mediana)}</b><small>tardó la mitad, o menos</small></span></div></section>`;
  if (!res.total) { c.innerHTML = cab + `<div class="tb-grid">${carta('vzVacio', 'Todavía no hay resultados', '', nada(`Se abren en grupos, para que nadie pueda ligar una respuesta con una familia. El primer grupo sale con ${res.minimo * 2} respuestas.`), { toda: true })}</div>`; return; }
  const k = todos(res.preguntas), a = antes?.length ? todos(antes.at(-1).res.preguntas) : null, cx = conexion(k), l = lectura(k), nps = k.nps, cont = reparto(res.cuestionario.preguntas.find(q => q.codigo === 'CORE-29'), res.preguntas['CORE-29']);
  const ejes = ['joy', 'entreno', 'confianza', 'seguridad', 'cercania', 'atencion', 'claridad', 'valor'].filter(x => k[x].valor != null).map(x => ({ ...kpiDe(x), ...k[x], corto: CORTO[x] }));
  const rojas = ['CORE-11', 'CORE-12'].map(q => { const x = res.preguntas[q], m = x?.n ? (x.dist.casi_nunca || 0) + (x.dist.nunca || 0) : 0; return m ? `${m} de ${x.n} ${q === 'CORE-11' ? 'dicen que casi nunca o nunca hay trato respetuoso' : 'dicen que su Tanner casi nunca o nunca se siente seguro'}` : ''; }).filter(Boolean);
  const renglon = x => `<li><button type="button" data-kpi="${x.k}">${aro(x.valor, x.t)}<span><b>${esc(x.t)}</b><small>${esc([x.ing, contra(x.valor, a?.[x.k]?.valor)].filter(Boolean).join(' · ') || `${num(x.n)} respuestas`)}</small></span></button></li>`;
  c.innerHTML = `${cab}<p class="vi-frase">${esc(frase(k))}</p>${res.cerrada ? '' : `<p class="tb-aviso">Resultados parciales con ${num(res.total)} respuestas. Categorías, mapa y comentarios se abren al cerrar.</p>`}
    ${rojas.length ? `<div class="tb-aviso vi-alerta"><span><b>Seguridad y trato: revisar primero.</b> ${esc(rojas.join('. '))}.</span></div>` : ''}
    <div class="tb-grid">
      ${carta('vzCsat', 'Satisfacción', 'CSAT', `${medidor({ valor: k.csat.valor, meta: 90, texto: pc(k.csat.valor), nombre: 'Satisfacción' })}<p class="tb-nota">Meta 90%. ${esc(contra(k.csat.valor, a?.csat.valor))}${pocas(k.csat)}</p>`, { extra: mas('csat') })}
      ${carta('vzNps', 'Recomendación', 'NPS', `${medidor({ valor: nps.valor, min: -100, max: 100, meta: 60, texto: nps.valor == null ? '–' : signo(nps.valor), nombre: 'NPS' })}${nps.valor == null ? '' : tira([{ t: 'No nos recomiendan (0 a 6)', n: nps.det, pct: 100 * nps.det / nps.n }, { t: 'Neutrales (7 y 8)', n: nps.pas, pct: 100 * nps.pas / nps.n }, { t: 'Nos recomiendan (9 y 10)', n: nps.pro, pct: 100 * nps.pro / nps.n }], 'tres') + `<p class="vi-tres"><span><b>${nps.det}</b> no recomiendan</span><span><b>${nps.pas}</b> neutrales</span><span><b>${nps.pro}</b> recomiendan</span></p>`}<p class="tb-nota">Meta +60. ${esc(contra(nps.valor, a?.nps.valor))}</p>`, { extra: mas('nps') })}
      ${carta('vzCont', 'Piensan continuar', 'Intención, no retención real', '', { extra: mas('continuidad') })}
      ${carta('vzRadar', 'Radiografía del club', antes?.length ? `Línea punteada: ${antes.at(-1).ed.nombre}` : '% de respuestas positivas', ejes.length > 4 ? radar(ejes, antes?.length ? ejes.map(e => a[e.k]?.valor) : null) : nada('Faltan respuestas para dibujarla.'), { ancha: true })}
      ${carta('vzConex', 'Conexión con el club', 'Tanner Connection Index', `<p class="vi-grande">${pc(cx.valor)}<small>Meta 90%</small></p><div class="vi-aros">${CONEXION.de.map(x => `<div>${aro(k[x].valor, kpiDe(x).t)}<span>${esc(kpiDe(x).t)}</span></div>`).join('')}</div>`, { extra: mas('conexion') })}
      ${carta('vzBien', 'Lo más fuerte', '', `<ul class="vi-lista">${l.fuertes.map(renglon).join('')}</ul>`)}
      ${carta('vzMal', 'Por atender', 'Debajo de 80%', l.atender.length ? `<ul class="vi-lista">${l.atender.map(renglon).join('')}</ul>` : nada('Todo quedó en 80% o más.'))}
      ${carta('vzTodos', 'Los demás indicadores', '', `<ul class="vi-lista corta">${l.lista.filter(x => ![...l.fuertes, ...l.atender].some(y => y.k === x.k) && !['csat', 'continuidad'].includes(x.k)).map(renglon).join('')}</ul>`)}
      ${antes?.length ? carta('vzHist', 'Edición contra edición', 'Satisfacción y continuidad', '', { toda: true }) : ''}
      ${res.cerrada ? carta('vzCalor', 'Por categoría', 'Más oscuro es más alto. "–" significa que hay menos de 5 respuestas o que se podría deducir un grupo chico', '<p class="tb-nada">Cargando…</p>', { toda: true }) : ''}
      ${res.cerrada ? carta('vzCom', 'Lo que nos dijeron', 'Revueltos y sin ligar a ninguna otra respuesta', res.comentarios.length ? `<ul class="vi-citas">${res.comentarios.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : nada('Nadie dejó comentario.'), { toda: true }) : ''}
    </div>`;
  const caja = id => c.querySelector(`#${id}`);
  if (cont) dona(caja('vzCont'), { nombre: 'Piensan continuar', centro: pc(k.continuidad.valor), sub: 'sí continúa', partes: [{ k: 'si', t: 'Definitivamente sí', valor: cont[4].n, color: COLOR[0] }, { k: 'ps', t: 'Probablemente sí', valor: cont[3].n, color: 'color-mix(in srgb,var(--tos-dato-1) 50%,var(--tos-relleno))' }, { k: 'ns', t: 'No están seguros', valor: cont[2].n, color: 'var(--tos-dato-otros)' }, { k: 'no', t: 'Probable o definitivamente no', valor: cont[0].n + cont[1].n, color: COLOR[3] }] });
  else caja('vzCont').innerHTML = nada('Faltan respuestas.');
  if (antes?.length) { const e = [...antes.map(x => ({ t: x.ed.nombre, k: todos(x.res.preguntas) })), { t: ed.nombre, k }]; caja('vzHist').classList.toggle('dos', e.length === 2); lineas(caja('vzHist'), { nombre: 'Edición contra edición', formato: v => `${Math.round(v)}%`, desdeCero: false, series: [['csat', 'Satisfacción'], ['continuidad', 'Continuidad']].map(([x, t], i) => ({ t, color: COLOR[i], puntos: e.map(y => ({ etiqueta: y.t, valor: y.k[x].valor })) })) }); }
  c.querySelectorAll('[data-kpi]').forEach(b => b.addEventListener('click', () => detalle(b.dataset.kpi, k)));
}
const mas = k => `<button type="button" class="tb-mas" data-kpi="${k}">Ver</button>`;
export function pintaCalor(c, porCat) {
  const L = ['csat', 'continuidad', 'joy', 'entreno', 'entrenador', 'confianza', 'seguridad', 'horario', 'puntual', 'atencion', 'cercania', 'valor'], k = porCat.map(x => todos(x.res.preguntas));
  c.innerHTML = porCat.length ? calor(L.map(x => ({ t: kpiDe(x).t, v: k.map(y => y[x].valor) })), porCat.map(x => x.categoria)) : nada('Ninguna categoría juntó 5 respuestas.');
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
const ESCALA = ['Muy baja', 'Baja', 'Media', 'Alta', 'Muy alta'], PRECIO = ['Muy barato', 'Barato', 'Justo', 'Caro', 'Muy caro'];
export function pintaArea(c, { res, area, k, abre }) {
  const A = AREAS.find(x => x.k === area), propias = area === 'presidencia' ? res.cuestionario.preguntas.filter(q => q.codigo.startsWith('EST-')).map(q => q.codigo) : [];
  const qs = [...A.de, ...propias].map(x => res.cuestionario.preguntas.find(q => q.codigo === x)).filter(q => q && formaDe(q) && res.preguntas[q.codigo] && !(area === 'finanzas' && q.nivel === 'banco'));
  const grupo = (l, pre) => {
    const hay = l.filter(q => res.preguntas[q.codigo].n), falta = l.length - hay.length, esc5 = hay.filter(q => formaDe(q) === 'escala'), precios = hay.filter(q => formaDe(q) === 'precio'), otras = hay.filter(q => !['escala', 'precio'].includes(formaDe(q)));
    const fila = (q, orden, der) => { const r = reparto(q, res.preguntas[q.codigo], orden); return `<li><button type="button" data-q="${q.codigo}"><span>${esc(q.texto)}</span><b>${pc(der(r))}</b>${tira(r)}</button></li>`; };
    return (esc5.length ? carta(`${pre}E`, 'Cómo nos califican', 'El número es el % de respuestas positivas', `<ul class="vi-filas">${esc5.map(q => fila(q, escalaDe(q), r => r[3].pct + r[4].pct)).join('')}</ul>${clave(ESCALA)}`, { toda: true }) : '')
      + (precios.length ? carta(`${pre}P`, 'Cómo ven los precios', 'El número es el % que lo ve caro o muy caro', `<ul class="vi-filas">${precios.map(q => fila(q, PRECIOS, r => r[3].pct + r[4].pct)).join('')}</ul>${clave(PRECIO, 'precio')}`.replaceAll('class="vi-tira ', 'class="vi-tira precio '), { toda: true }) : '')
      + otras.map(q => carta(`q${q.codigo}`, q.texto, `${num(res.preguntas[q.codigo].n)} respuestas${q.tipo === 'varias' ? ', podían elegir varias' : ''}`, '', { extra: `<button type="button" class="tb-mas" data-q="${q.codigo}">Ver</button>` })).join('')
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
