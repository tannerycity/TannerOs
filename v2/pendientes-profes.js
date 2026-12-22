/* Pendientes de tus profes (h124, 14/12/2026).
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

/* Ajuste 1 (14/12/2026): las valoraciones son trimestrales. Si pintaran la
   cara todo el trimestre, en una semana todo estaría dorado y nadie le haría
   caso (alert fatigue). Sólo cuentan en las últimas 3 semanas del trimestre
   (cierres: 31 mar, 30 jun, 30 sep, 31 dic); el resto se ven en la hoja. */
export const VENTANA_VALORACIONES = 21;
export function ventanaValoraciones(hoyIso) {
  const d = new Date(`${String(hoyIso || '').slice(0, 10)}T12:00:00`);
  const hoy = Number.isNaN(d.getTime()) ? new Date() : d;
  const fin = new Date(hoy.getFullYear(), Math.floor(hoy.getMonth() / 3) * 3 + 3, 0, 12);
  const dias = Math.round((fin - hoy) / 864e5);
  return { fin, dias, urgente: dias <= VENTANA_VALORACIONES };
}
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const fechaCorta = d => `${d.getDate()} ${MESES[d.getMonth()]}`;

/* Por equipo (h135, 18/12/2026). Presidencia: "si el auxiliar llenó la de
   la Baby Tanner, sería incorrecto decir que el entrenador no la llenó... es
   un equipo... que se pueda ver por categoría, y primero quién la llenó".
   Si el servidor manda 'equipos', cada tarjeta es una categoría con sus
   profes (entrenador y auxiliares): lo que falta cuenta una vez para todo el
   equipo y cada sesión dice quién pasó la lista. */
const nombres = arr => { const n = arr.map(primerNombre); return n.length > 1 ? `${n.slice(0, -1).join(', ')} y ${n.at(-1)}` : n[0] || ''; };
function deEquipo(e) {
  const staff = Array.isArray(e.staff) ? e.staff : [];
  const sesiones = Array.isArray(e.sesiones) ? e.sesiones : [];
  const kinds = ['lista', 'funciono', 'valoraciones'];
  return {
    equipo: true, categoryId: e.categoryId, name: e.name, staff, sesiones,
    senales: Array.isArray(e.senales) ? e.senales : [],
    userId: staff.length ? `equipo:${e.categoryId}` : null,
    categories: staff.map(x => x.name),
    listas: Number(e.listas || 0), funciono: Number(e.funciono || 0),
    valoraciones: Number(e.valoraciones || 0), tanners: Number(e.tanners || 0), racha: Number(e.racha || 0),
    listaDias: sesiones.filter(x => !x.lista).map(x => ({ date: x.date, category: e.name })),
    recordado: Object.fromEntries(kinds.filter(k => staff.length && staff.every(x => x.recordado?.[k])).map(k => [k, true]))
  };
}

/** Marca en cada profe si sus valoraciones ya cuentan (idempotente). */
export function prepara(data) {
  if (!data || data.__listo) return data;
  if (Array.isArray(data.equipos)) { data.porEquipo = true; data.profes = data.equipos.map(deEquipo); }
  // h146: si el servidor manda la ventana de la temporada, manda ella (inicial / final).
  const ev = data.evaluacion;
  const v = ev ? { urgente: !!ev.abierta, fin: new Date(`${ev.hasta}T12:00:00`), dias: Math.round((new Date(`${ev.hasta}T12:00:00`) - new Date(`${String(data.today).slice(0, 10)}T12:00:00`)) / 864e5) }
    : ventanaValoraciones(data.today);
  data.valoraciones = { urgente: v.urgente, fin: fechaCorta(v.fin), dias: v.dias, nombre: ev ? (ev.momento === 'final' ? 'final' : 'inicial') : '' };
  for (const p of Array.isArray(data.profes) ? data.profes : []) p.valUrg = v.urgente;
  data.__listo = true;
  return data;
}

/** Qué le falta a un profe, en el orden en que importa. */
export function faltantes(p) {
  const f = [];
  if (p?.listas > 0) f.push('lista');
  if (p?.funciono > 0) f.push('funciono');
  if (p?.valoraciones > 0 && p?.valUrg !== false) f.push('valoraciones');
  return f;
}

/** La fila para "Hoy te toca"; null si todo está al día. */
export function filaPendientes(data) {
  prepara(data);
  const profes = (Array.isArray(data?.profes) ? data.profes : []).filter(p => faltantes(p).length);
  const semana = data?.semana?.faltan;
  if (!profes.length && !semana) return null;
  const suma = k => profes.reduce((t, p) => t + Number(p[k] || 0), 0);
  const partes = [];
  if (suma('listas')) partes.push(pl(suma('listas'), 'lista sin pasar', 'listas sin pasar'));
  if (suma('funciono')) partes.push(`${suma('funciono')} sin "¿les funcionó?"`);
  if (profes.some(p => faltantes(p).includes('valoraciones'))) partes.push(pl(suma('valoraciones'), 'valoración', 'valoraciones'));
  if (semana) partes.unshift(`Semana Tanner sin publicar: ${semana}`);
  const conAlgo = profes.filter(p => p.userId).length;
  return {
    code: 'sports_pending', priority: suma('listas') ? 'attention' : 'info',
    title: conAlgo ? (data.porEquipo ? `Tus categorías: ${conAlgo} con pendientes` : `Tus profes: ${conAlgo} con pendientes`) : 'Pendientes deportivos',
    count: conAlgo || profes.length || 1, detail: partes.join(' · '), href: '#profes'
  };
}

/** El texto de WhatsApp: corto, en tono de equipo, con lo que le falta. */
export function mensajeWhatsApp(p, origen = '', a = null) {
  const f = faltantes(p), cosas = [];
  if (f.includes('lista')) cosas.push(`pasar ${p.listas === 1 ? 'la lista' : 'las listas'} de ${(p.listaDias || []).map(x => dia(x.date)).filter(Boolean).join(', ') || 'esta semana'}`);
  if (f.includes('funciono')) cosas.push('contestar "¿les funcionó?" al pasar lista');
  if (f.includes('valoraciones')) cosas.push(`las valoraciones (${pl(p.valoraciones, 'Tanner pendiente', 'Tanners pendientes')})`);
  const lista = cosas.length > 1 ? `${cosas.slice(0, -1).join(', ')} y ${cosas.at(-1)}` : cosas[0] || 'revisar tus pendientes';
  if (p.equipo) return `Hola ${primerNombre(a?.name)}, en ${p.name} falta ${lista}. Lo puede hacer cualquiera del equipo; es un minuto en TannerOS${origen ? `: ${origen}${f[0] === 'valoraciones' ? '/jugadores/?ver=evaluacion' : '/asistencia/'}` : '.'} ¡Gracias, profe!`;
  return `Hola ${primerNombre(p.name)}, te falta ${lista}. Es un minuto en TannerOS${origen ? `: ${origen}${f[0] === 'valoraciones' ? '/jugadores/?ver=evaluacion' : '/asistencia/'}` : '.'} ¡Gracias, profe!`;
}

function semaforo(p) {
  const fila = (estado, nombre, texto) => `<li class="pp-fila ${estado}"><i aria-hidden="true"></i><span>${nombre}</span><b>${esc(texto)}</b></li>`;
  const dias = (p.listaDias || []).map(x => dia(x.date)).filter(Boolean);
  return `<ul class="pp-semaforo">
    ${p.equipo ? '' : fila(p.listas ? 'rojo' : 'verde', 'Lista', p.listas ? `${pl(p.listas, 'sin pasar', 'sin pasar')}${dias.length ? ' · ' + dias.join(', ') : ''}` : 'Al día')}
    ${fila(p.funciono ? 'amarillo' : 'verde', '¿Les funcionó?', p.funciono ? pl(p.funciono, 'sin contestar', 'sin contestar') : 'Al día')}
    ${p.userId ? fila(!p.valoraciones ? 'verde' : p.valUrg === false ? 'neutro' : 'amarillo', 'Valoraciones', p.valoraciones ? `${p.valoraciones} de ${p.tanners} pendientes${p.valUrg === false && p.__fin ? ` · cierre ${p.__fin}` : ''}` : 'Al día') : ''}
  </ul>`;
}

const PALOMITA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4 10-10"/></svg>';
const FUNCIONO = { si: '¡Lo logramos!', a_veces: 'Vamos avanzando', todavia_no: 'Todavía no' };
/* Quién pasó cada lista: lo primero que quiere saber Presidencia. */
function quienPaso(p) {
  if (!p.sesiones.length) return '<p class="pp-quien-vacio">Sin entrenamientos en los últimos 7 días.</p>';
  return `<ol class="pp-quien" aria-label="Listas de ${esc(p.name)}">${p.sesiones.map(x => {
    const fun = x.lista && x.reto ? (x.closure ? `<small>¿Les funcionó? ${esc(FUNCIONO[x.closure] || x.closure)}${x.closureBy ? ` · ${esc(primerNombre(x.closureBy))}` : ''}</small>` : '<small class="falta">Falta «¿les funcionó?»</small>') : '';
    return `<li class="${x.lista ? 'ok' : 'mal'}"><i aria-hidden="true">${x.lista ? PALOMITA : ''}</i><span>${esc(dia(x.date))}</span><b>${x.lista ? `La pasó ${esc(x.by || 'alguien del club')}` : 'Sin pasar'}</b>${fun}</li>`;
  }).join('')}</ol>`;
}
/* El foquito (h144, 22/12/2026): "si lo están haciendo a lo güey, o sí le
   pensaron". No regaña: dice qué se vio para platicarlo en la junta. */
const SENAL = {
  tarde: x => `${pl(x.n, 'lista pasada', 'listas pasadas')} más de un día después`,
  lote: x => `${x.n} listas de días distintos pasadas de un jalón`,
  siempre_si: x => `Siempre «¡Lo logramos!» (${x.n} de ${x.n})`
};
const SVG_FOCO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3Z"/></svg>';
function foquito(p) {
  const l = (p.senales || []).filter(x => SENAL[x.code]);
  if (!l.length) return '';
  return `<div class="pp-foco"><b>${SVG_FOCO}Para platicar</b><ul>${l.map(x => `<li>${esc(SENAL[x.code](x))}${x.by ? ` · ${esc(primerNombre(x.by))}` : ''}</li>`).join('')}</ul></div>`;
}
function tarjetaEquipo(p, i) {
  const f = faltantes(p);
  const yaTodo = f.length && f.every(k => p.recordado?.[k]);
  let accion = '';
  if (!f.length) accion = '<span class="pp-ok">Todo al día</span>';
  else if (!p.staff.length) accion = '<a class="pp-btn sec" href="/jugadores/">Asignar profe</a>';
  else {
    const was = p.staff.filter(a => a.phone && telefonoWa(a.phone)).map(a =>
      `<a class="pp-wa" data-recordar="${i}" href="${esc(`https://wa.me/${telefonoWa(a.phone)}?text=${encodeURIComponent(mensajeWhatsApp(p, location.origin, a))}`)}" target="_blank" rel="noopener">WhatsApp a ${esc(primerNombre(a.name))}</a>`).join('');
    accion = `<button class="pp-btn" type="button" data-recordar="${i}" ${yaTodo ? 'disabled' : ''}>${yaTodo ? 'Ya les recordaste hoy' : p.staff.length > 1 ? 'Recordar al equipo' : `Recordarle a ${esc(primerNombre(p.staff[0].name))}`}</button>${was ? `<div class="pp-was">${was}</div>` : ''}`;
  }
  const quien = p.staff.length ? nombres(p.staff.map(a => a.name)) : 'Sin profe asignado';
  return `<article class="pp-profe pp-equipo${f.length ? '' : ' al-dia'}" data-i="${i}">
    <header><span class="pp-avatar" aria-hidden="true">${esc(siglas(p.name))}</span><div><strong>${esc(p.name)}</strong><small>${esc(quien)}</small></div>${p.racha >= 2 ? `<em class="pp-racha">${SVG_RACHA}${p.racha} sem</em>` : ''}</header>
    ${quienPaso(p)}
    ${foquito(p)}
    ${semaforo(p)}
    <footer>${accion}<small class="pp-nota" data-nota="${i}">${yaTodo ? 'Ya les llegó el aviso a su campana hoy.' : (f.length && p.staff.length ? `Le llega a la campana de ${esc(quien)}.` : '')}</small></footer>
  </article>`;
}
const siglas = n => { const t = String(n || '?').trim(); return t.length <= 4 ? t : t.split(/\s+/).slice(0, 2).map(x => x[0] || '').join('').toUpperCase(); };
/* A quién le llega el aviso: el profe, o todo el equipo de la categoría. */
const destinatarios = p => p.equipo ? p.staff.map(a => a.userId).filter(Boolean) : (p.userId ? [p.userId] : []);

function tarjeta(p, i) {
  if (p.equipo) return tarjetaEquipo(p, i);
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
  prepara(data);
  for (const p of data.profes || []) p.__fin = data.valoraciones?.fin;
  const pinta = d => {
    const profes = Array.isArray(d?.profes) ? d.profes : [];
    const porAvisar = profes.filter(p => p.userId && faltantes(p).some(k => !p.recordado?.[k]));
    const todos = porAvisar.length >= 2 ? `<button type="button" class="pp-btn sec pp-todos" data-recordar-todos>Recordar a todos (${porAvisar.length}) · sólo campana</button>` : '';
    const semana = d?.semana?.faltan ? `<a class="pp-semana" href="/formacion/"><b>Falta publicar la Semana Tanner</b><span>${esc(d.semana.faltan)} · Publicar ›</span></a>` : '';
    hoja.innerHTML = `<div class="pp-fondo" data-cerrar></div><section class="pp-panel">
      <div class="pp-asa" aria-hidden="true"></div>
      <div class="pp-cab"><div><h2>Tus profes</h2><p>${d?.porEquipo ? 'Por categoría: cuenta lo que hizo cualquiera del equipo' : 'Últimos 7 días · valoraciones por temporada'}</p></div><button type="button" class="pp-x" data-cerrar aria-label="Cerrar">×</button></div>
      ${semana}${todos}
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
    const t = e.target.closest('[data-recordar-todos]');
    if (t) {
      // Ajuste 5: un toque para todos, sólo a la campana (WhatsApp es uno por uno).
      t.disabled = true;
      const lote = data.profes.filter(p => p.userId).flatMap(p => faltantes(p).filter(k => !p.recordado?.[k]).flatMap(kind => destinatarios(p).map(uid => ({ p, kind, uid }))));
      Promise.all(lote.map(({ p, kind, uid }) => rpc('v2_remind_coach', { organization_id: org, coach_id: uid, kind }).then(() => { p.recordado = { ...(p.recordado || {}), [kind]: true }; })))
        .then(() => { t.textContent = `Listo: les llegó a su campana a ${new Set(lote.map(x => x.uid)).size}`; alCambiar?.(data); })
        .catch(err => { console.warn('recordar a todos', err); t.disabled = false; t.textContent = 'No se pudo. Intenta de nuevo.'; });
      return;
    }
    const b = e.target.closest('[data-recordar]'); if (!b) return;
    const p = data.profes[Number(b.dataset.recordar)]; if (!p?.userId) return;
    // El enlace a WhatsApp sigue su camino solo; la campana va en paralelo.
    const pendientes = faltantes(p).filter(k => !p.recordado?.[k]);
    const nota = hoja.querySelector(`[data-nota="${b.dataset.recordar}"]`);
    if (!pendientes.length) return;
    if (b.tagName === 'BUTTON') b.disabled = true;
    Promise.all(pendientes.flatMap(kind => destinatarios(p).map(uid => rpc('v2_remind_coach', { organization_id: org, coach_id: uid, kind }))))
      .then(() => {
        p.recordado = { ...(p.recordado || {}), ...Object.fromEntries(pendientes.map(k => [k, true])) };
        const plural = p.equipo && p.staff.length > 1;
        if (nota) nota.textContent = `Listo: ${plural ? 'les' : 'le'} llegó a su campana${b.tagName === 'A' ? ' y se abrió WhatsApp' : ''}.`;
        if (p.equipo) { const btn = hoja.querySelector(`button[data-recordar="${b.dataset.recordar}"]`); if (btn) { btn.disabled = true; btn.textContent = plural ? 'Ya les recordaste hoy' : 'Ya le recordaste hoy'; } }
        else if (b.tagName === 'A') b.textContent = 'Escribirle otra vez'; else b.textContent = 'Ya le recordaste hoy';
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
  const f = faltantes(p);
  if (f.includes('lista')) return 'rojo';
  if (f.length) return 'amarillo';
  return 'verde';
}
const SVG_OK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4 10-10"/></svg>';
const SVG_RACHA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3c1 3 4 5 4 9a4 4 0 0 1-8 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 0-8Z"/></svg>';
/* Ajuste 2: el color nunca va solo. Globito con el número de pendientes
   (listas + ¿les funcionó?; "V" si sólo faltan valoraciones) o palomita. */
function globito(p) {
  const n = Number(p.listas || 0) + Number(p.funciono || 0);
  if (n > 0) return `<i class="pp-globo">${n}</i>`;
  if (faltantes(p).length) return '<i class="pp-globo">V</i>';
  return `<i class="pp-globo ok">${SVG_OK}</i>`;
}
/* Ajuste 3: lo de hoy, como el tablero de un día de partido. */
const hora = iso => { try { return new Intl.DateTimeFormat('es-MX', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Mexico_City' }).format(new Date(iso)); } catch { return ''; } };
const ESTADO_HOY = { lista: ['ok', 'lista'], pendiente: ['mal', 'sin lista'], en_curso: ['cancha', 'en cancha'], por_empezar: ['', ''] };
function franjaHoy(hoy) {
  const s = Array.isArray(hoy) ? hoy : [];
  if (!s.length) return '';
  return `<div class="pp-hoy" aria-label="Entrenamientos de hoy"><b>Hoy</b>${s.map(x => {
    const [c, t] = ESTADO_HOY[x.estado] || ['', ''];
    return `<span class="${c}">${esc(x.category)} ${esc(hora(x.startsAt))}${t ? ` · ${t}` : ''}</span>`;
  }).join('')}</div>`;
}
export function tarjetaProfes(data) {
  prepara(data);
  const todos = (Array.isArray(data?.profes) ? data.profes : []).filter(p => p.userId);
  const fila = filaPendientes(data);
  if (!todos.length && !fila) return '';
  const con = todos.filter(p => faltantes(p).length).length;
  const suma = k => todos.reduce((t, p) => t + Number(p[k] || 0), 0);
  const chips = [];
  if (suma('listas')) chips.push(`<span class="rojo">${pl(suma('listas'), 'lista sin pasar', 'listas sin pasar')}</span>`);
  if (suma('funciono')) chips.push(`<span>${suma('funciono')} sin «¿les funcionó?»</span>`);
  const focos = todos.reduce((t, p) => t + (p.senales || []).length, 0);
  if (focos) chips.push(`<span class="foco">${pl(focos, 'cosa', 'cosas')} para platicar</span>`);
  if (todos.some(p => faltantes(p).includes('valoraciones'))) chips.push(`<span>${pl(suma('valoraciones'), 'valoración', 'valoraciones')} · ${data.valoraciones?.nombre ? `${esc(data.valoraciones.nombre)} hasta` : 'cierre'} ${esc(data.valoraciones?.fin || '')}</span>`);
  const caras = todos.slice(0, 8).map(p => {
    const ini = p.equipo ? siglas(p.name) : String(p.name || '?').split(/\s+/).slice(0, 2).map(x => x[0] || '').join('').toUpperCase();
    // Ajuste 4: la racha premia a quien va al día.
    const racha = `<small>${esc(p.equipo ? nombres(p.staff.map(a => a.name)) : primerNombre(p.name))}</small>${Number(p.racha || 0) >= 2 ? `<em class="pp-racha">${SVG_RACHA}${p.racha} sem</em>` : ""}`;
    return `<button type="button" class="pp-cara ${colorProfe(p)}" data-profe="${data.profes.indexOf(p)}" aria-label="${esc(p.name)}: ${faltantes(p).length ? 'con pendientes' : 'al día'}${Number(p.racha) >= 2 ? `, ${p.racha} semanas seguidas` : ''}"><span>${esc(ini)}${globito(p)}</span>${racha}</button>`;
  }).join('');
  const semana = data?.semana?.faltan ? `<a class="pp-hero-semana" href="/formacion/">Semana Tanner sin publicar: <b>${esc(data.semana.faltan)}</b> ›</a>` : '';
  const alDia = !fila;
  return `<section class="pp-hero${alDia ? ' al-dia' : ''}" aria-label="Tus profes">
    <div class="pp-hero-cab"><span class="pp-hero-eti">Tus profes</span><strong>${con ? `${con} de ${todos.length} ${data.porEquipo ? 'categorías' : ''} con pendientes`.replace('  ', ' ') : 'Todos al día'}</strong></div>
    ${franjaHoy(data.hoy)}
    ${caras ? `<div class="pp-caras">${caras}</div>` : ''}
    ${chips.length ? `<div class="pp-chips">${chips.join('')}</div>` : ''}
    ${semana}
    <a class="pp-hero-btn${alDia ? ' sec' : ''}" href="#profes">${alDia ? 'Ver a tus profes' : 'Ver y recordarles'}</a>
  </section>`;
}

/** ¿La tarjeta pide algo? (para el globito de "Hoy te toca"). */
export function tarjetaPide(data) { return !!filaPendientes(data); }
