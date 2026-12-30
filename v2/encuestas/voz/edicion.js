/* LA ENCUESTA (30/12/2026): una tarjeta dice cómo va y qué sigue, con un solo
 * botón principal. Lo demás (preguntas, prueba, ajustes) se abre al tocarlo.
 * Al abrirla, las preguntas quedan congeladas: la siguiente vez se duplica,
 * para que un semestre se compare con otro. */
import { esc, num } from '/v2/metricas/graficas.js';
import { carta, nada } from '/v2/encuestas/voz/reporte.js';
import { duracion, minutos } from '/v2/encuestas/voz/kpis.js';
import { shellIcon } from '/v2/shell.js';
export const ESTADOS = Object.freeze({ borrador: 'Sin abrir', revision: 'Sin abrir', piloto: 'En prueba', programada: 'Programada', publicada: 'Abierta', pausada: 'En pausa', cerrada: 'Cerrada', archivada: 'Cerrada' });
export const SIN_ABRIR = Object.freeze(['borrador', 'revision', 'piloto', 'programada']);
/* Lo que la base pide de camino: de borrador se pasa por revisión. */
const CAMINO = { borrador: { publicada: ['revision', 'publicada'], programada: ['revision', 'programada'] } };
const DICE = {
  piloto: ['¿Empezar la prueba?', 'Tú le mandas la liga a unas cuantas familias. Lo que contesten no cuenta y después podrán participar de verdad.', 'Empezar prueba'],
  revision: ['¿Terminar la prueba?', 'Las ligas de prueba dejan de recibir respuestas. Podrás corregir preguntas antes de abrirla.', 'Terminar prueba'],
  publicada: ['¿Abrir la encuesta?', 'Las familias ya podrán contestar y las preguntas ya no se podrán cambiar. No se manda ningún mensaje solo: tú los envías por WhatsApp.', 'Abrir encuesta'],
  programada: ['¿Dejarla programada?', 'Se abrirá sola ese día y las preguntas ya no se podrán cambiar.', 'Programar'],
  cerrada: ['¿Cerrar la encuesta?', 'Ya nadie podrá contestar y no se puede volver a abrir. Se abren las categorías, el mapa y los comentarios.', 'Cerrar encuesta']
};
const DIA = 864e5, PLAZOS = [[7, '1 semana'], [14, '2 semanas'], [30, '1 mes']];
const fecha = v => new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(v));
/* El plazo termina a las 9 de la noche de ese día. */
const enDias = (n, desde = Date.now()) => { const d = new Date(Math.max(desde, Date.now()) + n * DIA); d.setHours(21, 0, 0, 0); return d; };
const mosaicoDe = (id, icono, t, sub) => `<button type="button" class="tb-carta vi-toca" id="${id}">${shellIcon(icono)}<span><b>${esc(t)}</b><small>${esc(sub)}</small></span></button>`;
const NIVEL = { core: 'Esencial', extra: 'Inteligente', insight: 'Voluntaria', banco: 'No se usa' };
const local = v => { if (!v) return ''; const d = new Date(v); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); };
const mensaje = (club, ed, hijos, url) => `Hola, somos ${club}. Queremos escucharte: ya está La Voz Tanner, ${ed.nombre}${hijos ? `, para la familia de ${hijos}` : ''}.\n\nEs anónima, voluntaria y toma unos 5 minutos. Esta liga es sólo de tu familia:\n${url}\n\nTu voz también construye nuestro club.`;

export async function pintaEdicion(c, x) {
  const { org, ed, panel, rpc } = x, edita = panel.escribe && ['borrador', 'revision'].includes(ed.estado), viva = ['piloto', 'publicada', 'pausada', 'programada'].includes(ed.estado), fin = ['cerrada', 'archivada'].includes(ed.estado), abierta = ed.acceso === 'abierta';
  const [q, fam] = await Promise.all([rpc('v2_voz_cuestionario', { organization_id: org, edicion: ed.id }), viva && panel.escribe ? rpc('v2_voz_familias', { organization_id: org, edicion: ed.id }) : []]);
  const cuest = q.cuestionario, p = ed.participacion, pil = duracion(p.piloto.duracion), base = x.liga('/voz/', x.ctx, { e: ed.slug }), cuantas = n => cuest.preguntas.filter(y => y.nivel === n).length;
  const luego = edita && ed.abre && new Date(ed.abre) > new Date(), van = abierta ? p.completas : p.participaron;
  const falta = [q.problema, panel.colonias ? '' : 'Falta cargar las colonias: esa pregunta saldrá sin buscador.'].filter(Boolean);
  const boton = (k, t, claro) => `<button type="button" class="tb-boton${claro ? ' claro' : ''}" data-estado="${k}">${t}</button>`;
  const avance = `<p class="vi-grande">${num(van)}<small>${abierta ? 'respuestas' : `de ${num(p.elegibles)} familias ya contestaron`}</small></p>${abierta || !p.elegibles ? '' : `<div class="vi-avance" role="img" aria-label="${Math.round(100 * van / p.elegibles)}% de las familias"><i style="width:${100 * van / p.elegibles}%"></i></div>`}`;
  const cierre = ed.cierra ? `Cierra el ${fecha(ed.cierra)}` : 'Sin fecha de cierre';
  const manda = panel.publica, H = {
    sin: () => [luego ? `Se abre el ${fecha(ed.abre)}` : 'Lista para abrirse', 'Todavía nadie la ve', manda ? `${luego ? '' : `<fieldset class="vi-plazo"><legend>¿Cuánto tiempo estará abierta?</legend>${PLAZOS.map(([n, t]) => `<label><input type="radio" name="plazo" value="${n}"${n === 14 ? ' checked' : ''}><span>${t}</span></label>`).join('')}</fieldset><p class="tb-nota" id="vzCierra"></p>`}<div class="vi-botones">${luego ? boton('programada', 'Dejarla programada') : boton('publicada', 'Abrir encuesta')}</div>` : '<p class="tb-nota">Presidencia la abre.</p>'],
    piloto: () => ['En prueba', 'Lo que contesten ahorita no cuenta', `<p class="vi-grande">${num(p.piloto.completas)}<small>${p.piloto.completas === 1 ? 'la terminó' : 'la terminaron'}</small></p><p class="tb-nota">${pil.mediana == null ? 'Aquí verás cuánto tardan. La meta son 5 minutos.' : `La mitad tardó ${minutos(pil.mediana)} o menos. La meta son 5 minutos.`}</p>${panel.escribe ? `<div class="vi-botones">${boton('revision', 'Terminar prueba')}</div>` : ''}`],
    programada: () => [`Se abre el ${fecha(ed.abre)}`, cierre, panel.escribe ? `<div class="vi-botones">${manda ? boton('publicada', 'Abrir hoy') : ''}${boton('borrador', 'Cancelar fecha', true)}</div>` : ''],
    publicada: () => ['Abierta', cierre, `${avance}${panel.escribe ? `<div class="vi-botones"><button type="button" class="tb-boton claro" id="vzMas">Dar una semana más</button>${boton('pausada', 'Pausar', true)}${boton('cerrada', 'Cerrar encuesta', true)}</div>` : ''}`],
    pausada: () => ['En pausa', 'Por ahora nadie puede contestar', `${avance}${panel.escribe ? `<div class="vi-botones">${manda ? boton('publicada', 'Seguir recibiendo') : ''}${boton('cerrada', 'Cerrar encuesta', true)}</div>` : ''}`],
    cerrada: () => ['Cerrada', ed.cierra ? `Cerró el ${fecha(ed.cierra)}` : '', `${avance}<div class="vi-botones"><button type="button" class="tb-boton" id="vzRes">Ver resultados</button></div>`]
  }, [titulo, sub, dentro] = H[fin ? 'cerrada' : edita || ['borrador', 'revision'].includes(ed.estado) ? 'sin' : ed.estado]();
  c.innerHTML = `<div class="tb-grid vi-encuesta">
    ${carta('vzEstado', titulo, sub, `${dentro}${!viva && !fin && falta.length ? `<p class="tb-nota">${esc(falta.join(' '))}</p>` : ''}<p class="vi-error" role="alert" id="vzEstErr" hidden></p>`, { toda: true })}
    ${viva && abierta && ed.estado !== 'piloto' ? carta('vzLiga', 'La liga', 'La misma para todos', `<div class="vi-botones"><a class="tb-boton" target="_blank" rel="noopener noreferrer" href="https://wa.me/?text=${encodeURIComponent(mensaje(x.ctx.organization_name, ed, '', base).replace('Esta liga es sólo de tu familia', 'Contesta aquí'))}">WhatsApp</a><button type="button" class="tb-boton claro" id="vzCopia">Copiar liga</button></div>`, { toda: true }) : ''}
    ${viva && panel.escribe && (!abierta || ed.estado === 'piloto') ? carta('vzFam', ed.estado === 'piloto' ? 'Elige con quién probar' : 'Mándala por WhatsApp', ed.estado === 'piloto' ? 'De 5 a 10 familias. Para probarla tú, copia una liga y ábrela' : `Faltan ${num(fam.length)} por contestar. Cada liga es de una sola familia`, `<label class="vi-elige"><span>Buscar</span><input type="search" id="vzBusca" placeholder="Nombre del papá o del Tanner"></label><ul class="vi-familias" id="vzFams"></ul>`, { toda: true }) : ''}
    ${mosaicoDe('vzPrevia', 'play', 'Verla como papá', 'Contéstala completa. No guarda nada')}
    ${edita && manda ? mosaicoDe('vzProbar', 'users', 'Probar con familias', 'Mándala a unas cuantas antes de abrirla') : ''}
    ${mosaicoDe('vzPreg', 'list', 'Preguntas', `${cuantas('core')} principales y ${cuantas('insight')} extra`)}
    ${panel.escribe && !fin ? mosaicoDe('vzAjustes', 'settings', 'Ajustes', 'Nombre, fechas y quién contesta') : ''}
  </div>`;

  const err = e => { const er = document.getElementById('vzEstErr'); er.textContent = e.message; er.hidden = false; };
  const guarda = datos => rpc('v2_voz_guardar', { organization_id: org, datos: { id: ed.id, ...datos } });
  const plazo = () => enDias(+(c.querySelector('[name="plazo"]:checked')?.value || 14)), dicePlazo = () => { const n = document.getElementById('vzCierra'); if (n) n.textContent = `Se cierra sola el ${fecha(plazo())}, a las 9 de la noche.`; };
  c.querySelectorAll('[name="plazo"]').forEach(r => r.addEventListener('change', dicePlazo)); dicePlazo();
  const pasa = async (k, b) => {
    const d = ed.estado === 'pausada' && k === 'publicada' ? null : DICE[k];
    if (d && !await window.tosConfirm({ title: d[0], message: d[1], confirmText: d[2], cancelText: 'Cancelar' })) return;
    b.disabled = true;
    try {
      if (k === 'publicada' && edita) await guarda({ cierra: plazo().toISOString() });
      for (const e of CAMINO[ed.estado]?.[k] || [k]) await rpc('v2_voz_estado', { organization_id: org, edicion: ed.id, estado: e });
      await x.recarga();
    } catch (e) { await x.recarga().catch(() => {}); err(e); }
  };
  c.querySelectorAll('[data-estado]').forEach(b => b.addEventListener('click', () => pasa(b.dataset.estado, b)));
  document.getElementById('vzProbar')?.addEventListener('click', e => pasa('piloto', e.currentTarget));
  document.getElementById('vzRes')?.addEventListener('click', () => x.ir('reporte'));
  document.getElementById('vzMas')?.addEventListener('click', async e => { e.target.disabled = true; try { await guarda({ cierra: enDias(7, ed.cierra ? +new Date(ed.cierra) : 0).toISOString() }); await x.recarga(); } catch (z) { err(z); e.target.disabled = false; } });
  document.getElementById('vzPreg').addEventListener('click', () => {
    const h = x.abreHoja('Preguntas', `${edita ? '' : '<p class="tb-nota">Ya salió: sus preguntas no se cambian, para poder comparar semestres.</p>'}<div class="vi-preguntas">${cuest.bloques.map(b => [b, cuest.preguntas.filter(y => y.bloque === b.k)]).filter(([, l]) => l.length).map(([b, l]) => `<details><summary>${esc(b.t)} <small>${l.length}</small></summary><ul>${l.map(y => `<li><button type="button" data-p="${y.codigo}"><span><b>${esc(y.texto)}</b></span><em>${NIVEL[y.nivel]}</em></button></li>`).join('')}</ul></details>`).join('')}</div>${edita ? '<div class="vi-botones"><button type="button" class="tb-boton claro" id="vzPregN">Agregar pregunta</button></div>' : ''}`);
    h.querySelectorAll('[data-p]').forEach(b => b.addEventListener('click', () => pregunta(x, cuest, cuest.preguntas.find(y => y.codigo === b.dataset.p), edita)));
    h.querySelector('#vzPregN')?.addEventListener('click', () => { const n = Math.max(0, ...cuest.preguntas.map(y => +(y.codigo.match(/^EST-(\d+)$/)?.[1] || 0))) + 1; pregunta(x, cuest, { codigo: `EST-${String(n).padStart(2, '0')}`, bloque: cuest.bloques.at(-1).k, texto: '', tipo: 'una', opciones: [], nivel: 'insight' }, true, true); });
  });
  document.getElementById('vzAjustes')?.addEventListener('click', () => {
    const dis = edita ? '' : ' disabled', f = x.abreHoja('Ajustes', `<form class="vi-forma">${edita ? '' : '<p class="tb-nota">Ya salió: sólo se puede mover el cierre.</p>'}<label>Nombre<input name="nombre" maxlength="80" required value="${esc(ed.nombre)}"${dis}></label>
      <div class="vi-par"><label>Semestre: desde<input type="date" name="desde" value="${esc(ed.desde)}"${dis}></label><label>Hasta<input type="date" name="hasta" value="${esc(ed.hasta)}"${dis}></label></div>
      ${edita ? `<label>Abrirla otro día <small>Opcional. Vacío: la abres tú con el botón</small><input type="datetime-local" name="abre" value="${local(ed.abre)}"></label>` : ''}<label id="vzCierraF">Se cierra<input type="datetime-local" name="cierra" value="${local(ed.cierra)}"></label>
      <label>Quién contesta<select name="acceso"${dis}><option value="personal"${abierta ? '' : ' selected'}>Una liga por familia</option><option value="abierta"${abierta ? ' selected' : ''}>Una liga para todos (permite repetir)</option></select></label>
      <p class="vi-error" role="alert" hidden></p><button class="tb-boton">Guardar</button></form>`).querySelector('form');
    /* Si la abre con el botón, el cierre sale del plazo que elija ahí. */
    const cierraF = () => { f.querySelector('#vzCierraF').hidden = edita && !f.elements.abre.value; }; f.elements.abre?.addEventListener('input', cierraF); cierraF();
    f.addEventListener('submit', async e => {
      e.preventDefault(); const er = f.querySelector('.vi-error'), d = Object.fromEntries(new FormData(f)); for (const k of ['abre', 'cierra']) if (k in d) d[k] = d[k] ? new Date(d[k]).toISOString() : '';
      try { await guarda(d); x.hoja.close(); await x.recarga(); } catch (z) { er.textContent = z.message; er.hidden = false; }
    });
  });
  document.getElementById('vzPrevia').addEventListener('click', () => {
    const cats = q.categorias.map(n => ({ v: n, t: n }));
    localStorage.setItem('voz-previa', JSON.stringify({ found: true, slug: ed.slug, nombre: ed.nombre, estado: 'publicada', pase: 'listo', version: 0, colonias: panel.colonias > 0, cuestionario: { ...cuest, preguntas: cuest.preguntas.map(y => y.tipo === 'categoria' && !y.opciones?.length ? { ...y, opciones: cats } : y) } }));
    window.open(x.liga('/voz/', x.ctx, { previa: 1 }), '_blank', 'noopener');
  });
  document.getElementById('vzCopia')?.addEventListener('click', async e => { await navigator.clipboard.writeText(base); e.target.textContent = 'Copiada'; });
  const fams = document.getElementById('vzFams');
  if (fams) {
    const llano = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    const pinta = () => { const b = llano(document.getElementById('vzBusca').value), l = fam.filter(f => llano(`${f.nombre} ${f.hijos}`).includes(b));
      fams.innerHTML = l.slice(0, 200).map(f => { const url = `${base}#i=${f.token}`, w = String(f.telefono || '').replace(/\D/g, '').slice(-10); return `<li data-f="${f.id}"><span><b>${esc(f.nombre)}</b><small>${esc([f.hijos, f.invitada ? 'Ya invitada' : 'Sin invitar'].filter(Boolean).join(' · '))}</small></span>${w.length === 10 ? `<a class="tb-boton" target="_blank" rel="noopener noreferrer" href="https://wa.me/52${w}?text=${encodeURIComponent(mensaje(x.ctx.organization_name, ed, f.hijos, url))}">WhatsApp</a>` : ''}<button type="button" class="tb-boton claro" data-liga="${esc(url)}">Copiar</button></li>`; }).join('') || `<li>${nada(b ? 'Nadie con ese nombre.' : 'Todas las familias ya participaron.')}</li>`; };
    document.getElementById('vzBusca').addEventListener('input', pinta); pinta();
    fams.addEventListener('click', async e => { const t = e.target.closest('a,[data-liga]'); if (!t) return; const id = t.closest('[data-f]').dataset.f, f = fam.find(y => y.id === id);
      if (t.dataset.liga) { await navigator.clipboard.writeText(t.dataset.liga); t.textContent = 'Copiada'; }
      if (!f.invitada) { f.invitada = true; t.closest('li').querySelector('small').textContent = [f.hijos, 'Ya invitada'].filter(Boolean).join(' · '); rpc('v2_voz_invitada', { organization_id: org, edicion: ed.id, familia: id }).catch(() => {}); } });
  }
}

/* Una pregunta: nivel, texto, opciones y su condición. El código no cambia. */
function pregunta(x, cuest, q, edita, nueva = false) {
  const i = nueva ? cuest.preguntas.length : cuest.preguntas.indexOf(q), previas = cuest.preguntas.slice(0, i).filter(y => y.opciones?.length && !['nps', 'colonia'].includes(y.tipo)), dis = edita ? '' : ' disabled';
  let modo = q.si?.alguna ? 'alguna' : 'todas', reglas = structuredClone(q.si?.[modo] || []);
  const f = x.abreHoja(nueva ? 'Pregunta de temporada' : q.codigo, `<form class="vi-forma"><label>Pregunta<textarea name="texto" rows="2" minlength="3" maxlength="300" required${dis}>${esc(q.texto)}</textarea></label>
    ${edita && !nueva ? '<p class="tb-nota">Corrige la redacción, no el sentido: con este código se compara contra otros semestres. Si quieres preguntar otra cosa, agrega una pregunta nueva.</p>' : ''}
    <div class="vi-par"><label>Nivel<select name="nivel"${dis}>${Object.entries(NIVEL).map(([k, t]) => `<option value="${k}"${k === q.nivel ? ' selected' : ''}>${t}</option>`).join('')}</select></label><label>Tema<select name="bloque"${dis}>${cuest.bloques.map(b => `<option value="${b.k}"${b.k === q.bloque ? ' selected' : ''}>${esc(b.t)}</option>`).join('')}</select></label></div>
    <label id="vzPrio">Prioridad <small>La más baja sale primero</small><input type="number" name="prioridad" min="1" max="999" value="${q.prioridad ?? 100}"${dis}></label>
    ${['una', 'varias'].includes(q.tipo) ? `${nueva ? '<label>Se contesta<select name="tipo"><option value="una">Con una opción</option><option value="varias">Con varias opciones</option></select></label>' : ''}<label>Opciones <small>Una por renglón</small><textarea name="opciones" rows="${Math.max(4, q.opciones.length)}" required${nueva ? '' : dis}>${esc(q.opciones.map(o => o.t).join('\n'))}</textarea></label>` : ''}
    <label>Aclaración <small>Opcional</small><input name="nota" maxlength="240" value="${esc(q.nota)}"${dis}></label><fieldset id="vzReglas"><legend>Cuándo se pregunta</legend><div></div></fieldset>
    <p class="vi-error" role="alert" hidden></p>${edita ? '<button class="tb-boton">Guardar pregunta</button>' : ''}</form>`).querySelector('form');
  const caja = f.querySelector('#vzReglas div'), nivel = () => f.elements.nivel.value;
  const pinta = () => {
    f.querySelector('#vzPrio').hidden = nivel() !== 'extra'; f.querySelector('#vzReglas').hidden = nivel() === 'core';
    caja.innerHTML = `${reglas.length > 1 ? `<label>Si se cumple<select id="vzModo"${dis}><option value="todas">todo lo siguiente</option><option value="alguna"${modo === 'alguna' ? ' selected' : ''}>algo de lo siguiente</option></select></label>` : ''}${reglas.map((r, k) => { const p = previas.find(y => y.codigo === r.q), si = !!r.en, vs = r.en || r.no_en || []; return `<div class="vi-regla" data-k="${k}"><label>Si en<select data-r="q"${dis}>${previas.map(y => `<option value="${y.codigo}"${y.codigo === r.q ? ' selected' : ''}>${esc(y.texto)}</option>`).join('')}</select></label><label>la familia<select data-r="si"${dis}><option value="1">contestó</option><option value="0"${si ? '' : ' selected'}>no contestó</option></select></label><div class="vi-ops">${(p?.opciones || []).map(o => `<label class="vi-check"><input type="checkbox" value="${esc(o.v)}"${vs.includes(o.v) ? ' checked' : ''}${dis}> ${esc(o.t)}</label>`).join('')}</div>${edita ? '<button type="button" class="tb-mas" data-quita>Quitar condición</button>' : ''}</div>`; }).join('') || '<p class="tb-nota">Siempre.</p>'}${edita && previas.length ? '<button type="button" class="tb-mas" data-mas>Agregar condición</button>' : ''}`;
  };
  f.elements.nivel.addEventListener('change', pinta); pinta();
  caja.addEventListener('click', e => { if (e.target.closest('[data-quita]')) { reglas.splice(+e.target.closest('[data-k]').dataset.k, 1); pinta(); } else if (e.target.closest('[data-mas]')) { reglas.push({ q: previas.at(-1).codigo, en: [] }); pinta(); } });
  caja.addEventListener('change', e => { if (e.target.id === 'vzModo') { modo = e.target.value; return; } const d = e.target.closest('[data-k]'), r = reglas[+d.dataset.k]; if (e.target.dataset.r === 'q') { reglas[+d.dataset.k] = { q: e.target.value, en: [] }; pinta(); return; }
    const vs = [...d.querySelectorAll('input:checked')].map(y => y.value), si = d.querySelector('[data-r="si"]').value === '1'; reglas[+d.dataset.k] = { q: r.q, [si ? 'en' : 'no_en']: vs }; });
  f.addEventListener('submit', async e => {
    e.preventDefault(); const er = f.querySelector('.vi-error'), v = Object.fromEntries(new FormData(f)), out = { ...q, texto: v.texto.trim(), nivel: v.nivel, bloque: v.bloque };
    if (v.nota.trim()) out.nota = v.nota.trim(); else delete out.nota;
    if (v.nivel === 'extra') out.prioridad = Number(v.prioridad) || 100; else delete out.prioridad;
    if (v.nivel !== 'core' && reglas.length) out.si = { [modo]: reglas }; else delete out.si;
    if (nueva) out.tipo = v.tipo;
    if ('opciones' in v) {
      const t = v.opciones.split('\n').map(y => y.trim()).filter(Boolean), clave = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 24);
      /* Cambiar el texto de una opción conserva su clave si sigue en su lugar. */
      const igual = t.length === q.opciones.length; if (!nueva && !igual) { er.textContent = 'Para comparar entre semestres, una pregunta del banco conserva sus opciones: puedes corregir su texto, no quitar ni agregar. Si necesitas otras, crea una pregunta nueva.'; er.hidden = false; return; }
      out.opciones = t.map((y, k) => ({ v: nueva ? `${clave(y) || 'op'}_${k + 1}` : q.opciones[k].v, t: y }));
    }
    const l = [...cuest.preguntas]; l[i] = out;
    try { await x.rpc('v2_voz_guardar', { organization_id: x.org, datos: { id: x.ed.id, cuestionario: { ...cuest, preguntas: l } } }); x.hoja.close(); await x.recarga(); } catch (z) { er.textContent = z.message; er.hidden = false; }
  });
}
