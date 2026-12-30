/* LA VOZ TANNER | INSIGHTS (Presidencia, 29/12/2026).
 * Una sola pantalla para la encuesta semestral: el reporte ejecutivo, las áreas,
 * el mapa, las acciones de mejora y la edición (preguntas, fechas, ligas).
 * Permiso: el de Encuestas. Leer ve sumas; escribir arma y comparte; que salga
 * al público lo autoriza sólo Presidencia. La base lo exige en cada RPC. */
import { bootstrapProtectedShell, rpc, shellIcon } from '/v2/shell.js';
import { ligaPublica } from '/v2/club-publico.js';
import { segmentos } from '/v2/segmento.js';
import { esc, num } from '/v2/metricas/graficas.js';
import { AREAS, KPIS, todos, csv } from '/v2/encuestas/voz/kpis.js';
import { pintaReporte, pintaCalor, pintaArea, pintaMapa, fichaKpi, tablaDe, carta, nada } from '/v2/encuestas/voz/reporte.js';
import { pintaEdicion, ESTADOS, SIN_ABRIR } from '/v2/encuestas/voz/edicion.js';

const boot = await bootstrapProtectedShell({ active: 'encuestas', title: 'La Voz Tanner' });
if (!boot) throw new Error('No access');
const ctx = boot.ctx, org = ctx.organization_id, raiz = document.getElementById('voz'), hoja = document.getElementById('vzHoja');
const VISTAS = [['edicion', 'Encuesta'], ['reporte', 'Resultados'], ['areas', 'Áreas'], ['mapa', 'Mapa'], ['acciones', 'Mejoras']];
/* Sólo lo que sirve en ese momento: sin abrir no hay resultados; abierta, los
 * parciales; cerrada, todo menos volver a mandarla. */
const vistasDe = e => SIN_ABRIR.includes(e.estado) ? ['edicion'] : ['cerrada', 'archivada'].includes(e.estado) ? ['reporte', 'areas', 'mapa', 'acciones'] : ['edicion', 'reporte'];
const hash = () => location.hash.slice(1).split('/');
let panel, ed, vista = VISTAS.some(v => v[0] === hash()[0]) ? hash()[0] : '', area = AREAS.some(a => a.k === hash()[1]) ? hash()[1] : 'deportivo', vuelta = 0;
const guardado = new Map(), pide = (f, p) => { const k = f + JSON.stringify(p); if (!guardado.has(k)) guardado.set(k, rpc(f, { organization_id: org, ...p }).catch(e => { guardado.delete(k); throw e; })); return guardado.get(k); };

export const abreHoja = (titulo, html) => { hoja.innerHTML = `<header><h2 id="vzHojaT">${esc(titulo)}</h2><button type="button" data-cierra aria-label="Cerrar">×</button></header><div id="vzHojaC">${html}</div>`; if (!hoja.open) hoja.showModal(); hoja.scrollTop = 0; return document.getElementById('vzHojaC'); };
hoja.addEventListener('click', e => { if (e.target === hoja || e.target.closest('[data-cierra]')) hoja.close(); });
const cuerpo = () => document.getElementById('vzCuerpo');
const falla = e => { const c = cuerpo() || raiz; c.innerHTML = `<div class="tb-aviso" role="alert">${esc(e.message || 'No se pudo cargar.')}</div>`; };

function marco() {
  const hay = panel.ediciones.length, puede = hay ? vistasDe(ed) : [], otra = !panel.ediciones.some(e => !['cerrada', 'archivada'].includes(e.estado)); if (hay && !puede.includes(vista)) vista = puede[0];
  raiz.innerHTML = `${hay && ed !== panel.ediciones[0] ? `<button type="button" class="vi-regresa" data-ed="${panel.ediciones[0].id}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg>${esc(panel.ediciones[0].nombre)}</button>` : ''}<header class="tb-tope"><div><h1>La Voz Tanner</h1><p>${hay ? esc(ed.nombre) : 'Escuchar. Medir. Mejorar. Crecer.'}</p></div>
      <div class="tb-filtros">${panel.escribe && otra ? '<button type="button" class="tb-chip" id="vzNueva">Nueva encuesta</button>' : ''}</div></header>
    ${puede.length > 1 ? `<div class="tb-seg" id="vzVistas" data-segmento role="group" aria-label="Secciones">${VISTAS.filter(([k]) => puede.includes(k)).map(([k, t]) => `<button type="button" data-k="${k}" aria-pressed="${k === vista}">${t}</button>`).join('')}</div>` : ''}<div id="vzCuerpo"></div>
    ${hay > 1 && ed === panel.ediciones[0] ? `<section class="vi-antes" aria-labelledby="vzAntesT"><h2 id="vzAntesT">Anteriores</h2><div class="tb-carta"><div class="vi-opciones">${panel.ediciones.slice(1).map(e => `<button type="button" data-ed="${e.id}"><span>${esc(e.nombre)}</span><small>${num(e.participacion.completas)} respuestas</small>${shellIcon('chevronRight')}</button>`).join('')}</div></div></section>` : ''}`;
  raiz.querySelectorAll('[data-ed]').forEach(b => b.addEventListener('click', () => { ed = panel.ediciones.find(x => x.id === b.dataset.ed); vista = ''; marco(); muestra(); scrollTo(0, 0); }));
  document.getElementById('vzNueva')?.addEventListener('click', nueva);
  document.getElementById('vzVistas')?.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) ir(b.dataset.k); });
  segmentos(raiz);
}
function ir(k) { vista = k; history.replaceState(null, '', `#${k}${k === 'areas' ? `/${area}` : ''}`); document.querySelectorAll('#vzVistas button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === k)); muestra(); }

function nueva() {
  const c = abreHoja('Nueva encuesta', `<form class="vi-forma"><label>Nombre<input name="nombre" required maxlength="80" placeholder="Ej. Clausura 2027"></label>
    <label>Preguntas<select name="copiaDe"><option value="">Las de siempre</option>${panel.ediciones.map(e => `<option value="${e.id}">Copiar de ${esc(e.nombre)}</option>`).join('')}</select></label>
    <p class="tb-nota">Nadie la ve hasta que Presidencia la abra.</p><p class="vi-error" role="alert" hidden></p><button class="tb-boton">Crear encuesta</button></form>`);
  c.querySelector('form').addEventListener('submit', async e => {
    e.preventDefault(); const f = new FormData(e.target), b = e.target.querySelector('button'), er = e.target.querySelector('.vi-error'); b.disabled = true; er.hidden = true;
    try { const r = await rpc('v2_voz_guardar', { organization_id: org, datos: { nombre: f.get('nombre'), copiaDe: f.get('copiaDe') || null, acceso: 'abierta' } }); hoja.close(); await carga(r.id); ir('edicion'); } catch (x) { er.textContent = x.message; er.hidden = false; b.disabled = false; }
  });
}

/* Las ediciones ya cerradas de antes, para comparar. */
async function anteriores() {
  const l = panel.ediciones.slice(panel.ediciones.indexOf(ed) + 1).filter(e => ['cerrada', 'archivada'].includes(e.estado)).slice(0, 5).reverse();
  return (await Promise.all(l.map(async e => ({ ed: e, res: await pide('v2_voz_resultados', { edicion: e.id }) })))).filter(x => x.res.total);
}
const detalleQ = (res, q) => abreHoja(q.texto, `<div class="tb-det">${tablaDe(q, res.preguntas[q.codigo])}<p>${num(res.preguntas[q.codigo]?.n)} respuestas. ${num(res.preguntas[q.codigo]?.na)} no saben o no aplica, ${num(res.preguntas[q.codigo]?.sin)} sin contestar. Código ${esc(q.codigo)}.</p></div>`);

async function muestra() {
  const mia = ++vuelta, c = cuerpo(); if (!ed) { c.innerHTML = `<div class="tb-grid">${carta('vzNada', 'Aún no hay encuestas', '', nada(panel.escribe ? 'Crea la primera con «Nueva encuesta». Ya trae las preguntas.' : 'Cuando el club arme la primera, aquí ves los resultados.'), { toda: true })}</div>`; return; }
  c.setAttribute('aria-busy', 'true');
  try {
    if (vista === 'edicion') await pintaEdicion(c, { ctx, org, ed, panel, rpc, abreHoja, hoja, liga: ligaPublica, recarga: async () => { guardado.clear(); await carga(ed.id); } });
    else if (vista === 'mapa') { const [m, res] = await Promise.all([pide('v2_voz_mapa', { edicion: ed.id }), pide('v2_voz_resultados', { edicion: ed.id })]); if (mia === vuelta) pintaMapa(c, { m, cuest: res.cuestionario, abreHoja }); }
    else if (vista === 'acciones') { const [l, res] = await Promise.all([rpc('v2_voz_acciones', { organization_id: org, edicion: ed.id }), pide('v2_voz_resultados', { edicion: ed.id })]); if (mia === vuelta) mejoras(c, l, res); }
    else {
      const [res, antes] = await Promise.all([pide('v2_voz_resultados', { edicion: ed.id }), anteriores()]); if (mia !== vuelta) return; const k = todos(res.preguntas);
      if (vista === 'areas') {
        c.innerHTML = `<div class="tb-seg" id="vzAreas" data-segmento role="group" aria-label="Área">${AREAS.map(a => `<button type="button" data-k="${a.k}" aria-pressed="${a.k === area}">${a.t}</button>`).join('')}</div><div id="vzArea"></div>`;
        const pinta = () => res.total ? pintaArea(document.getElementById('vzArea'), { res, area, k, abre: q => detalleQ(res, q) }) : document.getElementById('vzArea').innerHTML = nada('Todavía no hay resultados.');
        document.getElementById('vzAreas').addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (!b) return; area = b.dataset.k; history.replaceState(null, '', `#areas/${area}`); document.querySelectorAll('#vzAreas button').forEach(x => x.setAttribute('aria-pressed', x === b)); pinta(); });
        pinta();
      } else {
        pintaReporte(c, { ed, res, antes, detalle: x => abreHoja(x === 'conexion' ? 'Conexión con el club' : KPIS.find(y => y.k === x).t, fichaKpi(x, k, ed, res)) });
        if (res.total) {
          c.insertAdjacentHTML('beforeend', '<div class="vi-botones vi-noimprime"><button type="button" class="tb-boton" id="vzPdf">Guardar en PDF</button><button type="button" class="tb-boton claro" id="vzCsv">Descargar datos sumados</button></div>');
          document.getElementById('vzPdf').onclick = () => print();
          document.getElementById('vzCsv').onclick = () => { const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([`﻿${csv(res.cuestionario, res.preguntas)}`], { type: 'text/csv' })), download: `la-voz-tanner-${ed.slug}.csv` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
        }
        if (res.cerrada && res.total) { const l = await Promise.all(res.categorias.map(async x => ({ categoria: x, res: await pide('v2_voz_resultados', { edicion: ed.id, categoria: x }) }))); if (mia === vuelta) pintaCalor(document.getElementById('vzCalor'), l); }
      }
    }
  } catch (e) { if (mia === vuelta) falla(e); } finally { if (mia === vuelta) c.removeAttribute('aria-busy'); }
}

/* ---- Mejoras: hallazgo, acción, responsable, fecha, evidencia ---- */
const PRIO = { alta: 'Alta', media: 'Media', baja: 'Baja' }, EST = { pendiente: 'Pendiente', en_curso: 'En curso', cumplida: 'Cumplida', descartada: 'Descartada' };
const DIM = ['Deportiva', 'Operaciones', 'Finanzas', 'Marketing', 'Cercanía', 'Seguridad'], dia = d => d ? new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${d}T12:00:00Z`)) : '';
const opc = (o, v) => Object.entries(o).map(([k, t]) => `<option value="${esc(k)}"${k === v ? ' selected' : ''}>${esc(t)}</option>`).join('');
function mejoras(c, l, res) {
  const cerrada = ['cerrada', 'archivada'].includes(ed.estado), hechas = l.filter(a => a.estado === 'cumplida').length;
  c.innerHTML = `<div class="tb-grid">${carta('vzAcc', 'Acciones de mejora', l.length ? `${hechas} de ${l.length} cumplidas` : 'Cada hallazgo, con responsable y fecha', l.length ? `<ul class="vi-acciones">${l.map((a, i) => `<li><button type="button" data-i="${i}"${panel.escribe ? '' : ' disabled'}><span class="vi-estado e-${a.estado}">${EST[a.estado]}</span><b>${esc(a.accion)}</b><small>${esc(a.hallazgo)}</small><small>${esc([`Prioridad ${PRIO[a.prioridad].toLowerCase()}`, a.dimension, a.responsable, dia(a.fecha_objetivo)].filter(Boolean).join(' · '))}</small></button></li>`).join('')}</ul>` : nada('Todavía no hay acciones. Parte de «Por atender» en el resumen.'), { ancha: true, extra: panel.escribe ? '<button type="button" class="tb-mas" id="vzAccN">Agregar</button>' : '' })}
    ${carta('vzHab', 'Ustedes hablaron. Nosotros escuchamos.', ed.resumenPublico ? 'Publicado: las familias ya lo ven' : 'Lo que verán las familias', ed.resumen?.length ? `<ul class="vi-hablaron">${ed.resumen.map(p => `<li><b>${esc(p.escuchamos)}</b><span>${esc(p.haremos)}</span></li>`).join('')}</ul>` : nada(cerrada ? 'Escribe de 3 a 5 aprendizajes y qué hará el club.' : 'Se escribe al cerrar la encuesta.'), { extra: panel.escribe && cerrada ? '<button type="button" class="tb-mas" id="vzHabE">Escribir</button>' : '' })}</div>`;
  const forma = a => {
    const f = abreHoja(a ? 'Acción de mejora' : 'Nueva acción', `<form class="vi-forma"><label>Qué encontramos<textarea name="hallazgo" required maxlength="400" rows="2">${esc(a?.hallazgo)}</textarea></label><label>Qué vamos a hacer<textarea name="accion" required maxlength="600" rows="2">${esc(a?.accion)}</textarea></label>
      <div class="vi-par"><label>Dimensión<select name="dimension">${opc(Object.fromEntries(['', ...DIM].map(d => [d, d || 'Sin elegir'])), a?.dimension || '')}</select></label><label>Indicador<select name="indicador"><option value="">Sin elegir</option>${opc(Object.fromEntries(KPIS.map(k => [k.k, k.t])), a?.indicador)}</select></label></div>
      <div class="vi-par"><label>Prioridad<select name="prioridad">${opc(PRIO, a?.prioridad || 'media')}</select></label><label>Estado<select name="estado">${opc(EST, a?.estado || 'pendiente')}</select></label></div>
      <div class="vi-par"><label>Responsable<input name="responsable" maxlength="80" value="${esc(a?.responsable)}"></label><label>Fecha objetivo<input type="date" name="fecha_objetivo" value="${esc(a?.fecha_objetivo)}"></label></div>
      <label>Evidencia<textarea name="evidencia" maxlength="600" rows="2" placeholder="Cómo se comprueba que se cumplió">${esc(a?.evidencia)}</textarea></label><p class="vi-error" role="alert" hidden></p><button class="tb-boton">Guardar</button></form>`).querySelector('form');
    f.addEventListener('submit', async e => { e.preventDefault(); const er = f.querySelector('.vi-error'), d = Object.fromEntries(new FormData(f)); if (!d.fecha_objetivo) delete d.fecha_objetivo;
      try { await rpc('v2_voz_guarda_accion', { organization_id: org, edicion: ed.id, datos: { ...d, id: a?.id || null } }); hoja.close(); muestra(); } catch (x) { er.textContent = x.message; er.hidden = false; } });
  };
  c.querySelector('#vzAccN')?.addEventListener('click', () => forma(null)); c.querySelectorAll('[data-i]').forEach(b => b.addEventListener('click', () => forma(l[b.dataset.i])));
  c.querySelector('#vzHabE')?.addEventListener('click', () => {
    const p = [...(ed.resumen || []), ...Array(5)].slice(0, Math.max(5, ed.resumen?.length || 0)), f = abreHoja('Ustedes hablaron', `<form class="vi-forma"><p class="tb-nota">Sin citar comentarios ni señalar a nadie. Los renglones vacíos no se guardan.</p>${p.map((x, i) => `<fieldset><legend>${i + 1}</legend><label>Escuchamos<input name="a${i}" maxlength="300" value="${esc(x?.escuchamos)}"></label><label>Haremos<input name="b${i}" maxlength="300" value="${esc(x?.haremos)}"></label></fieldset>`).join('')}
      ${panel.publica ? `<label class="vi-check"><input type="checkbox" name="publico"${ed.resumenPublico ? ' checked' : ''}> Que las familias lo vean</label>` : '<p class="tb-nota">Presidencia decide cuándo lo ven las familias.</p>'}<p class="vi-error" role="alert" hidden></p><button class="tb-boton">Guardar</button></form>`).querySelector('form');
    f.addEventListener('submit', async e => { e.preventDefault(); const d = new FormData(f), er = f.querySelector('.vi-error'), puntos = p.map((_, i) => ({ escuchamos: d.get(`a${i}`).trim(), haremos: d.get(`b${i}`).trim() })).filter(x => x.escuchamos);
      try { await rpc('v2_voz_resumen', { organization_id: org, edicion: ed.id, puntos, publico: panel.publica ? d.has('publico') : ed.resumenPublico }); hoja.close(); await carga(ed.id); } catch (x) { er.textContent = x.message; er.hidden = false; } });
  });
}

async function carga(id) {
  panel = await rpc('v2_voz_panel', { organization_id: org });
  ed = panel.ediciones.find(e => e.id === id) || panel.ediciones[0];
  marco(); await muestra();
}
try { await carga(); } catch (e) { raiz.innerHTML = `<header class="tb-tope"><div><h1>La Voz Tanner</h1></div></header><div class="tb-aviso" role="alert">${esc(/permiso/i.test(e.message) ? 'Tu cuenta no tiene acceso a La Voz Tanner. Pídelo a Presidencia.' : /find the function|schema cache/i.test(e.message) ? 'La Voz Tanner todavía no está instalada en la base de datos.' : e.message)}</div>`; }
