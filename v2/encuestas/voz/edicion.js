/* LA ENCUESTA (30/12/2026): se abre, se manda un link y la gente contesta.
 * Un botón principal por momento; lo demás vive en «Opciones». Al abrirla, las
 * preguntas quedan congeladas, para que un semestre se compare con otro. */
import { esc, num } from '/v2/metricas/graficas.js';
import { carta, nada } from '/v2/encuestas/voz/reporte.js';
import { duracion, minutos } from '/v2/encuestas/voz/kpis.js';
import { shellIcon } from '/v2/shell.js';
export const ESTADOS = Object.freeze({ borrador: 'Sin abrir', revision: 'Sin abrir', piloto: 'En prueba', programada: 'Programada', publicada: 'Abierta', pausada: 'En pausa', cerrada: 'Cerrada', archivada: 'Cerrada' });
export const SIN_ABRIR = Object.freeze(['borrador', 'revision', 'piloto', 'programada']);
/* Lo que la base pide de camino: de borrador se pasa por revisión. */
const CAMINO = { borrador: { publicada: ['revision', 'publicada'], programada: ['revision', 'programada'] } };
const DICE = {
  publicada: ['¿Abrir la encuesta?', 'La gente ya podrá contestar y las preguntas ya no se podrán cambiar.', 'Abrir encuesta'],
  cerrada: ['¿Cerrar la encuesta?', 'Ya nadie podrá contestar y no se puede volver a abrir.', 'Cerrar encuesta']
};
const fecha = v => new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(v));
/* Si nadie puso cierre: dos semanas, a las 9 de la noche. */
const dosSemanas = () => { const d = new Date(Date.now() + 14 * 864e5); d.setHours(21, 0, 0, 0); return d.toISOString(); };
const fila = (id, icono, t) => `<button type="button" id="${id}">${shellIcon(icono)}<span>${esc(t)}</span></button>`;
const NIVEL = { core: 'Esencial', extra: 'Inteligente', insight: 'Voluntaria', banco: 'No se usa' };
const local = v => { if (!v) return ''; const d = new Date(v); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); };
const mensaje = (club, ed, hijos, url) => `Hola, somos ${club}. Queremos escucharte: ya está La Voz Tanner, ${ed.nombre}${hijos ? `, para la familia de ${hijos}` : ''}.\n\nEs anónima, voluntaria y toma unos 5 minutos. ${hijos ? 'Este link es sólo de tu familia' : 'Contesta aquí'}:\n${url}\n\nTu voz también construye nuestro club.`;

export async function pintaEdicion(c, x) {
  const { org, ed, panel, rpc } = x, edita = panel.escribe && ['borrador', 'revision'].includes(ed.estado), sin = SIN_ABRIR.includes(ed.estado), viva = ['publicada', 'pausada'].includes(ed.estado), abierta = ed.acceso === 'abierta', manda = panel.publica;
  const [q, fam] = await Promise.all([rpc('v2_voz_cuestionario', { organization_id: org, edicion: ed.id }), viva && !abierta && panel.escribe ? rpc('v2_voz_familias', { organization_id: org, edicion: ed.id }) : []]);
  const cuest = q.cuestionario, p = ed.participacion, base = x.liga('/voz/', x.ctx, { e: ed.slug }), van = abierta ? p.completas : p.participaron;
  const cierra = ed.cierra && new Date(ed.cierra) > new Date() ? ed.cierra : sin ? dosSemanas() : ed.cierra;
  const boton = (k, t) => `<button type="button" class="tb-boton" data-estado="${k}">${t}</button>`;
  const cuenta = `<p class="vi-grande">${num(van)}<small>${van === 1 ? 'respuesta' : 'respuestas'}</small></p>`;
  const [titulo, sub, dentro] = sin ? ['Lista para mandarse', `Se cierra sola el ${fecha(cierra)}`, manda ? boton('publicada', 'Abrir encuesta') : '<p class="tb-nota">Presidencia la abre.</p>']
    : ed.estado === 'pausada' ? ['En pausa', 'Por ahora nadie puede contestar', cuenta + (manda ? boton('publicada', 'Seguir recibiendo') : '')]
    : viva ? ['Abierta', cierra ? `Se cierra sola el ${fecha(cierra)}` : 'Sin fecha de cierre', cuenta + (abierta ? `<a class="tb-boton" id="vzWa" target="_blank" rel="noopener noreferrer" href="https://wa.me/?text=${encodeURIComponent(mensaje(x.ctx.organization_name, ed, '', base))}">Enviar por WhatsApp</a><button type="button" class="tb-boton claro" id="vzCopia">Copiar link</button>` : '')]
    : ['Cerrada', ed.cierra ? `Cerró el ${fecha(ed.cierra)}` : '', cuenta];
  c.innerHTML = `<div class="tb-grid vi-encuesta">
    ${carta('vzEstado', titulo, sub, `${dentro}${edita && q.problema ? `<p class="tb-nota">${esc(q.problema)}</p>` : ''}<p class="vi-error" role="alert" id="vzEstErr" hidden></p><button type="button" class="tb-mas" id="vzOpc">Opciones</button>`, { toda: true })}
    ${viva && !abierta && panel.escribe ? carta('vzFam', 'Mándala por WhatsApp', `Faltan ${num(fam.length)} familias por contestar`, `<label class="vi-elige"><span>Buscar</span><input type="search" id="vzBusca" placeholder="Nombre del papá o del Tanner"></label><ul class="vi-familias" id="vzFams"></ul>`, { toda: true }) : ''}
  </div>`;

  const err = e => { const er = document.getElementById('vzEstErr'); er.textContent = e.message; er.hidden = false; };
  const guarda = datos => rpc('v2_voz_guardar', { organization_id: org, datos: { id: ed.id, ...datos } });
  const pasa = async (k, b) => {
    const d = ed.estado === 'pausada' && k === 'publicada' ? null : DICE[k];
    if (d && !await window.tosConfirm({ title: d[0], message: d[1], confirmText: d[2], cancelText: 'Cancelar' })) return;
    b.disabled = true;
    try {
      if (k === 'publicada' && edita) await guarda({ cierra });
      /* La base pide pasar por revisión antes de salir. */
      for (const e of ed.estado === 'borrador' ? ['revision', k] : [k]) await rpc('v2_voz_estado', { organization_id: org, edicion: ed.id, estado: e });
      await x.recarga();
    } catch (e) { await x.recarga().catch(() => {}); err(e); }
  };
  c.querySelectorAll('[data-estado]').forEach(b => b.addEventListener('click', () => pasa(b.dataset.estado, b)));
  document.getElementById('vzOpc').addEventListener('click', () => {
    const h = x.abreHoja('Opciones', `<div class="vi-opciones">${fila('vzPrevia', 'play', 'Ver la encuesta')}${fila('vzPreg', 'list', edita ? 'Cambiar preguntas' : 'Ver preguntas')}${panel.escribe && (edita || viva) ? fila('vzAjustes', 'settings', edita ? 'Nombre, cierre y link' : 'Cambiar el cierre') : ''}${panel.escribe && viva ? fila('vzCerrar', 'lock', 'Cerrar encuesta') : ''}</div>`);
    h.querySelector('#vzPrevia').addEventListener('click', previa); h.querySelector('#vzPreg').addEventListener('click', preguntas); h.querySelector('#vzAjustes')?.addEventListener('click', ajustes);
    h.querySelector('#vzCerrar')?.addEventListener('click', e => { x.hoja.close(); pasa('cerrada', e.currentTarget); });
  });
  const preguntas = () => {
    const h = x.abreHoja('Preguntas', `${edita ? '' : '<p class="tb-nota">Ya salió: sus preguntas no se cambian, para poder comparar semestres.</p>'}<div class="vi-preguntas">${cuest.bloques.map(b => [b, cuest.preguntas.filter(y => y.bloque === b.k)]).filter(([, l]) => l.length).map(([b, l]) => `<details><summary>${esc(b.t)} <small>${l.length}</small></summary><ul>${l.map(y => `<li><button type="button" data-p="${y.codigo}"><span><b>${esc(y.texto)}</b></span><em>${NIVEL[y.nivel]}</em></button></li>`).join('')}</ul></details>`).join('')}</div>${edita ? '<div class="vi-botones"><button type="button" class="tb-boton claro" id="vzPregN">Agregar pregunta</button></div>' : ''}`);
    h.querySelectorAll('[data-p]').forEach(b => b.addEventListener('click', () => pregunta(x, cuest, cuest.preguntas.find(y => y.codigo === b.dataset.p), edita)));
    h.querySelector('#vzPregN')?.addEventListener('click', () => { const n = Math.max(0, ...cuest.preguntas.map(y => +(y.codigo.match(/^EST-(\d+)$/)?.[1] || 0))) + 1; pregunta(x, cuest, { codigo: `EST-${String(n).padStart(2, '0')}`, bloque: cuest.bloques.at(-1).k, texto: '', tipo: 'una', opciones: [], nivel: 'insight' }, true, true); });
  };
  const ajustes = () => {
    const f = x.abreHoja(edita ? 'Nombre, cierre y link' : 'Cambiar el cierre', `<form class="vi-forma">${edita ? `<label>Nombre<input name="nombre" maxlength="80" required value="${esc(ed.nombre)}"></label>` : ''}<label>Se cierra<input type="datetime-local" name="cierra" required value="${local(cierra)}"></label>
      ${edita ? `<label>Link<select name="acceso"><option value="abierta"${abierta ? ' selected' : ''}>Uno solo para todos</option><option value="personal"${abierta ? '' : ' selected'}>Uno distinto por familia</option></select></label>` : ''}
      <p class="vi-error" role="alert" hidden></p><button class="tb-boton">Guardar</button></form>`).querySelector('form');
    f.addEventListener('submit', async e => {
      e.preventDefault(); const er = f.querySelector('.vi-error'), d = Object.fromEntries(new FormData(f)); d.cierra = new Date(d.cierra).toISOString();
      if (new Date(d.cierra) <= new Date()) { er.textContent = 'Elige una fecha que no haya pasado.'; er.hidden = false; return; }
      try { await guarda(d); x.hoja.close(); await x.recarga(); } catch (z) { er.textContent = z.message; er.hidden = false; }
    });
  };
  const previa = () => {
    const cats = q.categorias.map(n => ({ v: n, t: n }));
    localStorage.setItem('voz-previa', JSON.stringify({ found: true, slug: ed.slug, nombre: ed.nombre, estado: 'publicada', pase: 'listo', version: 0, colonias: panel.colonias > 0, cuestionario: { ...cuest, preguntas: cuest.preguntas.map(y => y.tipo === 'categoria' && !y.opciones?.length ? { ...y, opciones: cats } : y) } }));
    window.open(x.liga('/voz/', x.ctx, { previa: 1 }), '_blank', 'noopener');
  };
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
