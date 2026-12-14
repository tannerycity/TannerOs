/* Pendientes de tus profes (h123, 14/12/2026).
   Presidencia: "que me aparezca en el inicio... esto falta que hagan tus
   profes... con un botoncito". Lo ven Presidencia y quien dirige Formación.
   Una fila en "Hoy te toca" y, al tocarla, una hoja con un semáforo por profe
   (lista, ¿les funcionó?, valoraciones) y "Recordarle": aviso a su campana
   (v2_remind_coach) y WhatsApp con el mensaje ya escrito. */
import { telefonoWa } from '/v2/contacto.js';

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const dia = iso => { const d = new Date(`${String(iso).slice(0, 10)}T12:00:00`); return Number.isNaN(d.getTime()) ? '' : `${DIAS[d.getDay()]} ${d.getDate()}`; };
const pl = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
const primerNombre = s => String(s || '').trim().split(/\s+/)[0] || 'profe';

/** Qué le falta a un profe, en el orden en que importa. */
export function faltantes(p) {
  const f = [];
  if (p?.listas > 0) f.push('lista');
  if (p?.funciono > 0) f.push('funciono');
  if (p?.valoraciones > 0) f.push('valoraciones');
  return f;
}

/** La fila para "Hoy te toca"; null si todo está al día. */
export function filaPendientes(data) {
  const profes = (Array.isArray(data?.profes) ? data.profes : []).filter(p => faltantes(p).length);
  const semana = data?.semana?.faltan;
  if (!profes.length && !semana) return null;
  const suma = k => profes.reduce((t, p) => t + Number(p[k] || 0), 0);
  const partes = [];
  if (suma('listas')) partes.push(pl(suma('listas'), 'lista sin pasar', 'listas sin pasar'));
  if (suma('funciono')) partes.push(`${suma('funciono')} sin "¿les funcionó?"`);
  if (suma('valoraciones')) partes.push(pl(suma('valoraciones'), 'valoración', 'valoraciones'));
  if (semana) partes.unshift(`Semana Tanner sin publicar: ${semana}`);
  const conAlgo = profes.filter(p => p.userId).length;
  return {
    code: 'sports_pending', priority: suma('listas') ? 'attention' : 'info',
    title: conAlgo ? `Tus profes: ${conAlgo} con pendientes` : 'Pendientes deportivos',
    count: conAlgo || profes.length || 1, detail: partes.join(' · '), href: '#profes'
  };
}

/** El texto de WhatsApp: corto, en tono de equipo, con lo que le falta. */
export function mensajeWhatsApp(p, origen = '') {
  const f = faltantes(p), cosas = [];
  if (f.includes('lista')) cosas.push(`pasar ${p.listas === 1 ? 'la lista' : 'las listas'} de ${(p.listaDias || []).map(x => dia(x.date)).filter(Boolean).join(', ') || 'esta semana'}`);
  if (f.includes('funciono')) cosas.push('contestar "¿les funcionó?" al pasar lista');
  if (f.includes('valoraciones')) cosas.push(`las valoraciones (${pl(p.valoraciones, 'Tanner pendiente', 'Tanners pendientes')})`);
  const lista = cosas.length > 1 ? `${cosas.slice(0, -1).join(', ')} y ${cosas.at(-1)}` : cosas[0] || 'revisar tus pendientes';
  return `Hola ${primerNombre(p.name)}, te falta ${lista}. Es un minuto en TannerOS${origen ? `: ${origen}${f[0] === 'valoraciones' ? '/jugadores/?ver=evaluacion' : '/asistencia/'}` : '.'} ¡Gracias, profe!`;
}

function semaforo(p) {
  const fila = (estado, nombre, texto) => `<li class="pp-fila ${estado}"><i aria-hidden="true"></i><span>${nombre}</span><b>${esc(texto)}</b></li>`;
  const dias = (p.listaDias || []).map(x => dia(x.date)).filter(Boolean);
  return `<ul class="pp-semaforo">
    ${fila(p.listas ? 'rojo' : 'verde', 'Lista', p.listas ? `${pl(p.listas, 'sin pasar', 'sin pasar')}${dias.length ? ' · ' + dias.join(', ') : ''}` : 'Al día')}
    ${fila(p.funciono ? 'amarillo' : 'verde', '¿Les funcionó?', p.funciono ? pl(p.funciono, 'sin contestar', 'sin contestar') : 'Al día')}
    ${p.userId ? fila(p.valoraciones ? (p.valoraciones >= (p.tanners || 1) / 2 ? 'rojo' : 'amarillo') : 'verde', 'Valoraciones', p.valoraciones ? `${p.valoraciones} de ${p.tanners} pendientes` : 'Al día') : ''}
  </ul>`;
}

function tarjeta(p, i) {
  const f = faltantes(p), iniciales = String(p.name || '?').split(/\s+/).slice(0, 2).map(x => x[0] || '').join('').toUpperCase();
  const yaTodo = f.length && f.every(k => p.recordado?.[k]);
  const tel = p.phone ? telefonoWa(p.phone) : '';
  let accion = '';
  if (!f.length) accion = '<span class="pp-ok">Todo al día</span>';
  else if (!p.userId) accion = '<a class="pp-btn sec" href="/jugadores/">Asignar profe</a>';
  else {
    const wa = tel ? `https://wa.me/${tel}?text=${encodeURIComponent(mensajeWhatsApp(p, location.origin))}` : '';
    const etiqueta = yaTodo ? (tel ? 'Escribirle otra vez' : 'Ya le recordaste hoy') : 'Recordarle';
    accion = wa
      ? `<a class="pp-btn" data-recordar="${i}" href="${esc(wa)}" target="_blank" rel="noopener">${etiqueta}</a>`
      : `<button class="pp-btn" type="button" data-recordar="${i}" ${yaTodo ? 'disabled' : ''}>${etiqueta}</button>`;
  }
  return `<article class="pp-profe${f.length ? '' : ' al-dia'}" data-i="${i}">
    <header><span class="pp-avatar" aria-hidden="true">${esc(iniciales)}</span><div><strong>${esc(p.name)}</strong><small>${esc((p.categories || []).join(' · '))}</small></div></header>
    ${semaforo(p)}
    <footer>${accion}<small class="pp-nota" data-nota="${i}">${yaTodo ? 'Ya le llegó el aviso a su campana hoy.' : (f.length && p.userId ? `Le llega a su campana${tel ? ' y se abre WhatsApp' : ''}.` : '')}</small></footer>
  </article>`;
}

/** Abre la hoja. rpc(name, args) y org vienen de la app. */
export async function abrePendientes({ rpc, org, data, alCambiar, enProfe = null }) {
  document.querySelector('.pp-hoja')?.remove();
  const hoja = document.createElement('div');
  hoja.className = 'pp-hoja';
  hoja.setAttribute('role', 'dialog'); hoja.setAttribute('aria-modal', 'true'); hoja.setAttribute('aria-label', 'Pendientes de tus profes');
  const pinta = d => {
    const profes = Array.isArray(d?.profes) ? d.profes : [];
    const semana = d?.semana?.faltan ? `<a class="pp-semana" href="/formacion/"><b>Falta publicar la Semana Tanner</b><span>${esc(d.semana.faltan)} · Publicar ›</span></a>` : '';
    hoja.innerHTML = `<div class="pp-fondo" data-cerrar></div><section class="pp-panel">
      <div class="pp-asa" aria-hidden="true"></div>
      <div class="pp-cab"><div><h2>Tus profes</h2><p>Últimos 7 días · valoraciones cada 3 meses</p></div><button type="button" class="pp-x" data-cerrar aria-label="Cerrar">×</button></div>
      ${semana}
      <div class="pp-lista">${profes.length ? profes.map(tarjeta).join('') : '<p class="pp-vacio">Todavía no hay profes asignados a categorías.</p>'}</div>
    </section>`;
  };
  pinta(data);
  document.body.appendChild(hoja);
  document.body.classList.add('pp-abierta');
  requestAnimationFrame(() => hoja.classList.add('abierta'));
  if (enProfe != null) setTimeout(() => { const t = hoja.querySelector(`.pp-profe[data-i="${Number(enProfe)}"]`); if (t) { t.scrollIntoView({ block: 'center' }); t.classList.add('foco'); } }, 60);
  const cerrar = () => { hoja.remove(); document.body.classList.remove('pp-abierta'); document.removeEventListener('keydown', tecla); };
  const tecla = e => { if (e.key === 'Escape') cerrar(); };
  document.addEventListener('keydown', tecla);
  hoja.addEventListener('click', e => {
    if (e.target.closest('[data-cerrar]')) { cerrar(); return; }
    const b = e.target.closest('[data-recordar]'); if (!b) return;
    const p = data.profes[Number(b.dataset.recordar)]; if (!p?.userId) return;
    // El enlace a WhatsApp sigue su camino solo; la campana va en paralelo.
    const pendientes = faltantes(p).filter(k => !p.recordado?.[k]);
    const nota = hoja.querySelector(`[data-nota="${b.dataset.recordar}"]`);
    if (!pendientes.length) return;
    if (b.tagName === 'BUTTON') b.disabled = true;
    Promise.all(pendientes.map(kind => rpc('v2_remind_coach', { organization_id: org, coach_id: p.userId, kind })))
      .then(() => {
        p.recordado = { ...(p.recordado || {}), ...Object.fromEntries(pendientes.map(k => [k, true])) };
        if (nota) nota.textContent = `Listo: le llegó a su campana${b.tagName === 'A' ? ' y se abrió WhatsApp' : ''}.`;
        if (b.tagName === 'A') b.textContent = 'Escribirle otra vez'; else b.textContent = 'Ya le recordaste hoy';
        alCambiar?.(data);
      })
      .catch(err => { console.warn('recordar', err); if (nota) nota.textContent = 'No se pudo avisar en su campana. Intenta de nuevo.'; if (b.tagName === 'BUTTON') b.disabled = false; });
  });
  return { cerrar };
}

/* Rediseño 14/12/2026 (Presidencia: "no me gusta mucho esta pantalla... que
   sea aún más fácil para todos"). En vez de una fila más, una tarjeta propia
   arriba de "Hoy te toca": las caras de los profes con su semáforo (rojo: le
   falta lista; dorado: le falta otra cosa; verde: al día), lo que falta en
   chips y un solo botón. Tocar una cara abre la hoja en ese profe. */
export function colorProfe(p) {
  if (p?.listas > 0) return 'rojo';
  if (p?.funciono > 0 || p?.valoraciones > 0) return 'amarillo';
  return 'verde';
}
export function tarjetaProfes(data) {
  const fila = filaPendientes(data);
  if (!fila) return '';
  const todos = (Array.isArray(data?.profes) ? data.profes : []).filter(p => p.userId);
  const con = todos.filter(p => faltantes(p).length).length;
  const suma = k => todos.reduce((t, p) => t + Number(p[k] || 0), 0);
  const chips = [];
  if (suma('listas')) chips.push(`<span class="rojo">${pl(suma('listas'), 'lista sin pasar', 'listas sin pasar')}</span>`);
  if (suma('funciono')) chips.push(`<span>${suma('funciono')} sin «¿les funcionó?»</span>`);
  if (suma('valoraciones')) chips.push(`<span>${pl(suma('valoraciones'), 'valoración', 'valoraciones')}</span>`);
  const caras = todos.slice(0, 8).map((p, i) => {
    const ini = String(p.name || '?').split(/\s+/).slice(0, 2).map(x => x[0] || '').join('').toUpperCase();
    return `<button type="button" class="pp-cara ${colorProfe(p)}" data-profe="${data.profes.indexOf(p)}" aria-label="${esc(p.name)}"><span>${esc(ini)}</span><small>${esc(primerNombre(p.name))}</small></button>`;
  }).join('');
  const semana = data?.semana?.faltan ? `<a class="pp-hero-semana" href="/formacion/">Semana Tanner sin publicar: <b>${esc(data.semana.faltan)}</b> ›</a>` : '';
  return `<section class="pp-hero" aria-label="Tus profes">
    <div class="pp-hero-cab"><span class="pp-hero-eti">Tus profes</span><strong>${con ? `${con} de ${todos.length} con pendientes` : 'Todo al día'}</strong></div>
    ${caras ? `<div class="pp-caras">${caras}</div>` : ''}
    ${chips.length ? `<div class="pp-chips">${chips.join('')}</div>` : ''}
    ${semana}
    <a class="pp-hero-btn" href="#profes">Ver y recordarles</a>
  </section>`;
}
