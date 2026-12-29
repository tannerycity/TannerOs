/* LA EDICIÓN (29/12/2026): qué se pregunta, cuándo, a quién y con qué liga.
 * Todo se edita en borrador. Al salir, el cuestionario queda congelado: la
 * siguiente vez se duplica, para que un semestre se compare con otro. */
import { esc, num } from '/v2/metricas/graficas.js';
import { carta, nada } from '/v2/encuestas/voz/reporte.js';
import { duracion, minutos } from '/v2/encuestas/voz/kpis.js';
export const ESTADOS = Object.freeze({ borrador: 'Borrador', revision: 'En revisión', piloto: 'Piloto', programada: 'Programada', publicada: 'Abierta', pausada: 'En pausa', cerrada: 'Cerrada', archivada: 'Archivada' });
const PASOS = { borrador: [['revision', 'Mandar a revisión'], ['piloto', 'Iniciar piloto']], revision: [['piloto', 'Iniciar piloto'], ['publicada', 'Publicar ahora'], ['programada', 'Programar'], ['borrador', 'Regresar a borrador']], piloto: [['revision', 'Terminar piloto']], programada: [['publicada', 'Publicar ahora'], ['borrador', 'Regresar a borrador']], publicada: [['pausada', 'Pausar'], ['cerrada', 'Cerrar edición']], pausada: [['publicada', 'Reanudar'], ['cerrada', 'Cerrar edición']], cerrada: [['archivada', 'Archivar']], archivada: [] };
const DICE = { piloto: ['¿Iniciar el piloto?', 'Mándala a entre 5 y 10 familias. Sus respuestas no cuentan: sirve para medir el tiempo y encontrar preguntas confusas.'], publicada: ['¿Publicar La Voz Tanner?', 'Las familias ya podrán contestar. El cuestionario queda congelado y no se podrá cambiar.'], programada: ['¿Programar la apertura?', 'Se abrirá sola en la fecha que pusiste. El cuestionario queda congelado.'], cerrada: ['¿Cerrar la edición?', 'Ya nadie podrá contestar y no se puede volver a abrir. Se abren categorías, mapa y comentarios.'], archivada: ['¿Archivar la edición?', 'Sus resultados se siguen viendo.'] };
const NIVEL = { core: 'Esencial', extra: 'Inteligente', insight: 'Voluntaria', banco: 'No se usa' };
const local = v => { if (!v) return ''; const d = new Date(v); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); };
const mensaje = (club, ed, hijos, url) => `Hola, somos ${club}. Queremos escucharte: ya está La Voz Tanner, ${ed.nombre}${hijos ? `, para la familia de ${hijos}` : ''}.\n\nEs anónima, voluntaria y toma unos 5 minutos. Esta liga es sólo de tu familia:\n${url}\n\nTu voz también construye nuestro club.`;

export async function pintaEdicion(c, x) {
  const { org, ed, panel, rpc } = x, edita = panel.escribe && ['borrador', 'revision'].includes(ed.estado), viva = ['piloto', 'publicada', 'pausada', 'programada'].includes(ed.estado);
  const [q, fam] = await Promise.all([rpc('v2_voz_cuestionario', { organization_id: org, edicion: ed.id }), viva && panel.escribe ? rpc('v2_voz_familias', { organization_id: org, edicion: ed.id }) : []]);
  const cuest = q.cuestionario, p = ed.participacion, pil = duracion(p.piloto.duracion), core = cuest.preguntas.filter(y => y.nivel === 'core').length, base = x.liga('/voz/', x.ctx, { e: ed.slug });
  const lista = [
    [core === 30, `${core} preguntas esenciales`, core === 30 ? '' : 'La meta son 30'], [!q.problema, 'Cuestionario sin errores', q.problema], [!!ed.cierra, 'Fecha de cierre', ed.cierra ? '' : 'Falta ponerla'],
    [panel.colonias > 0, 'Catálogo de colonias', panel.colonias ? `${num(panel.colonias)} colonias, ${num(panel.coloniasUbicadas)} con ubicación` : 'Falta cargarlo. Sin él, la pregunta de colonia sólo ofrece «No encuentro mi colonia»'],
    [p.piloto.completas >= 5, 'Piloto con 5 a 10 familias', `${p.piloto.completas} terminaron`], [pil.mediana != null && pil.mediana <= 300 && pil.p90 <= 420, 'Tiempo del piloto', pil.mediana == null ? 'Se mide en el piloto. Meta: la mitad en 5 min o menos' : `La mitad en ${minutos(pil.mediana)} o menos; 9 de 10 en ${minutos(pil.p90)}. Meta: 5 y 7 min`]
  ];
  const antes = ['borrador', 'revision', 'piloto', 'programada'].includes(ed.estado);
  c.innerHTML = `<div class="tb-grid">
    ${carta('vzEstado', ESTADOS[ed.estado], antes ? 'Lo que falta antes de publicar' : ed.cierra ? `${['cerrada', 'archivada'].includes(ed.estado) ? 'Cerró' : 'Cierra'} el ${new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' }).format(new Date(ed.cierra))}` : 'Sin fecha de cierre', `${antes ? `<ul class="vi-lista-ok">${lista.map(([ok, t, s]) => `<li class="${ok ? 'ok' : ''}"><i aria-hidden="true">${ok ? '✓' : ''}</i><span><b>${esc(t)}</b><small>${esc([ok ? '' : 'Pendiente', s].filter(Boolean).join(' · '))}</small></span></li>`).join('')}</ul>` : ''}${panel.escribe ? `<div class="vi-botones">${PASOS[ed.estado].filter(([k]) => panel.publica || !['piloto', 'publicada', 'programada'].includes(k)).map(([k, t], i) => `<button type="button" class="tb-boton${i ? ' claro' : ''}" data-estado="${k}">${t}</button>`).join('')}</div>${panel.publica ? '' : '<p class="tb-nota">El piloto y la publicación los autoriza Presidencia.</p>'}` : ''}<p class="vi-error" role="alert" id="vzEstErr" hidden></p>`, { ancha: true })}
    ${carta('vzVer', 'Cómo se ve', '', `<p class="tb-nota">Recórrela como si fueras una familia. No guarda nada.</p><div class="vi-botones"><button type="button" class="tb-boton claro" id="vzPrevia">Abrir vista previa</button></div>`)}
    ${carta('vzDatos', 'Datos de la edición', edita ? '' : 'Ya salió: sólo se puede mover el cierre', `<form class="vi-forma" id="vzForma"><label>Nombre<input name="nombre" maxlength="80" required value="${esc(ed.nombre)}"${edita ? '' : ' disabled'}></label>
      <div class="vi-par"><label>La temporada empieza<input type="date" name="desde" value="${esc(ed.desde)}"${edita ? '' : ' disabled'}></label><label>Termina<input type="date" name="hasta" value="${esc(ed.hasta)}"${edita ? '' : ' disabled'}></label></div>
      <div class="vi-par"><label>Se abre<input type="datetime-local" name="abre" value="${local(ed.abre)}"${edita ? '' : ' disabled'}></label><label>Se cierra<input type="datetime-local" name="cierra" value="${local(ed.cierra)}"${panel.escribe && !['cerrada', 'archivada'].includes(ed.estado) ? '' : ' disabled'}></label></div>
      <label>Quién contesta<select name="acceso"${edita ? '' : ' disabled'}><option value="personal"${ed.acceso === 'personal' ? ' selected' : ''}>Una liga por familia: participa una sola vez</option><option value="abierta"${ed.acceso === 'abierta' ? ' selected' : ''}>Una sola liga para todos: no evita repetidas</option></select></label>
      <p class="vi-error" role="alert" hidden></p>${panel.escribe && !['cerrada', 'archivada'].includes(ed.estado) ? '<button class="tb-boton">Guardar</button>' : ''}</form>`, { ancha: true })}
    ${carta('vzPart', 'Participación', '', `<p class="vi-grande">${num(ed.acceso === 'abierta' ? p.completas : p.participaron)}<small>${ed.acceso === 'abierta' ? 'respuestas' : `de ${num(p.elegibles)} familias`}</small></p><p class="tb-nota">${num(p.iniciadas)} la empezaron y ${num(p.completas)} la terminaron.</p>${ed.acceso === 'abierta' && viva && ed.estado !== 'piloto' ? `<div class="vi-botones"><button type="button" class="tb-boton claro" id="vzCopia">Copiar la liga</button><a class="tb-boton claro" target="_blank" rel="noopener noreferrer" href="https://wa.me/?text=${encodeURIComponent(mensaje(x.ctx.organization_name, ed, '', base).replace('Esta liga es sólo de tu familia', 'Contesta aquí'))}">WhatsApp</a></div>` : ''}`)}
    ${viva && panel.escribe && (ed.acceso === 'personal' || ed.estado === 'piloto') ? carta('vzFam', ed.estado === 'piloto' ? 'Familias para el piloto' : 'Familias pendientes', `${num(fam.length)} por contestar. Nadie puede ver qué contestó cada una`, `<label class="vi-elige"><span>Buscar</span><input type="search" id="vzBusca" placeholder="Nombre del papá o del Tanner"></label><ul class="vi-familias" id="vzFams"></ul>`, { toda: true }) : ''}
    ${carta('vzPreg', 'Preguntas', `${core} esenciales, ${cuest.preguntas.filter(y => y.nivel === 'extra').length} inteligentes (máximo ${cuest.maxExtras} por familia) y ${cuest.preguntas.filter(y => y.nivel === 'insight').length} voluntarias`, `<div class="vi-preguntas">${cuest.bloques.map(b => [b, cuest.preguntas.filter(y => y.bloque === b.k)]).filter(([, l]) => l.length).map(([b, l]) => `<details><summary>${esc(b.t)} <small>${l.length}</small></summary><ul>${l.map(y => `<li><button type="button" data-p="${y.codigo}"><span><b>${esc(y.texto)}</b><small>${y.codigo}${y.si ? ' · con condición' : ''}</small></span><em>${NIVEL[y.nivel]}</em></button></li>`).join('')}</ul></details>`).join('')}</div>`, { toda: true, extra: edita ? '<button type="button" class="tb-mas" id="vzPregN">Agregar pregunta</button>' : '' })}
  </div>`;

  c.querySelectorAll('[data-estado]').forEach(b => b.addEventListener('click', async () => {
    const k = b.dataset.estado, d = DICE[k], faltan = lista.filter(l => !l[0]).map(l => l[1].toLowerCase());
    if (d && !await window.tosConfirm({ title: d[0], message: d[1] + (['publicada', 'programada'].includes(k) && ed.estado !== 'pausada' && faltan.length ? ` Todavía falta: ${faltan.join(', ')}.` : ''), confirmText: b.textContent, cancelText: 'Cancelar' })) return;
    b.disabled = true; try { await rpc('v2_voz_estado', { organization_id: org, edicion: ed.id, estado: k }); await x.recarga(); } catch (e) { const er = document.getElementById('vzEstErr'); er.textContent = e.message; er.hidden = false; b.disabled = false; }
  }));
  document.getElementById('vzPrevia').addEventListener('click', () => {
    const cats = q.categorias.map(n => ({ v: n, t: n }));
    localStorage.setItem('voz-previa', JSON.stringify({ found: true, slug: ed.slug, nombre: ed.nombre, estado: 'publicada', pase: 'listo', version: 0, colonias: panel.colonias > 0, cuestionario: { ...cuest, preguntas: cuest.preguntas.map(y => y.tipo === 'categoria' && !y.opciones?.length ? { ...y, opciones: cats } : y) } }));
    window.open(x.liga('/voz/', x.ctx, { previa: 1 }), '_blank', 'noopener');
  });
  document.getElementById('vzCopia')?.addEventListener('click', async e => { await navigator.clipboard.writeText(base); e.target.textContent = 'Copiada'; });
  document.getElementById('vzForma').addEventListener('submit', async e => {
    e.preventDefault(); const er = e.target.querySelector('.vi-error'), d = Object.fromEntries(new FormData(e.target)); for (const k of ['abre', 'cierra']) if (k in d) d[k] = d[k] ? new Date(d[k]).toISOString() : '';
    try { await rpc('v2_voz_guardar', { organization_id: org, datos: { id: ed.id, ...d } }); await x.recarga(); } catch (z) { er.textContent = z.message; er.hidden = false; }
  });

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
  c.querySelectorAll('[data-p]').forEach(b => b.addEventListener('click', () => pregunta(x, cuest, cuest.preguntas.find(y => y.codigo === b.dataset.p), edita)));
  document.getElementById('vzPregN')?.addEventListener('click', () => { const n = Math.max(0, ...cuest.preguntas.map(y => +(y.codigo.match(/^EST-(\d+)$/)?.[1] || 0))) + 1; pregunta(x, cuest, { codigo: `EST-${String(n).padStart(2, '0')}`, bloque: cuest.bloques.at(-1).k, texto: '', tipo: 'una', opciones: [], nivel: 'insight' }, true, true); });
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
