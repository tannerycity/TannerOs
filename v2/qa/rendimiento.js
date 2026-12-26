/* RENDIMIENTO · monitores de velocidad (26/12/2026).
 *
 * Presidencia: "necesitamos tener ahí monitores con números que digas, tarda
 * tanto. Todo en segundos o milisegundos".
 *
 * Dos lecturas distintas, y se dicen como son:
 *   1. "Medido ahora": este aparato, con esta señal, pide los mismos datos que
 *      pide cada módulo. Cada uno se mide 3 veces, de uno en uno, y cuenta la
 *      de en medio: una sola muestra engaña. Sólo lee; no guarda nada en la base.
 *   2. "Lo que vive tu equipo": el promedio real de abrir cada pantalla
 *      (v2_usage_health_summary, h177), sin quién.
 * Las últimas mediciones se quedan en este aparato para comparar con la anterior. */
export const VECES = 3;
export const GUARDA = 12;
/* Metas en milisegundos: hasta `bien` va rápido; arriba de `mal`, lento.
   La de pantallas usa los mismos 4 s con los que la base cuenta una "lenta". */
export const METAS = Object.freeze({ senal: { bien: 200, mal: 600 }, datos: { bien: 500, mal: 1500 }, pantalla: { bien: 2000, mal: 4000 } });
export const NIVELES = Object.freeze({ bien: 'Rápido', medio: 'Aceptable', mal: 'Lento', nada: 'Sin dato' });

export const nivel = (ms, meta) => ms == null ? 'nada' : ms <= meta.bien ? 'bien' : ms <= meta.mal ? 'medio' : 'mal';
export const tiempo = ms => ms == null ? '—' : ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(ms < 9950 ? 1 : 0)} s`;
export function mediana(xs) { const s = xs.filter(Number.isFinite).sort((a, b) => a - b); return s.length ? s[Math.floor((s.length - 1) / 2)] : null; }
/* Contra la medición anterior: menos de 50 ms o de 15% es ruido, no mejora. */
export function cambio(ahora, antes) {
  if (ahora == null || antes == null) return null;
  const d = ahora - antes; if (Math.abs(d) < 50 || Math.abs(d) < antes * .15) return { tipo: 'igual', texto: 'Igual que antes' };
  return d < 0 ? { tipo: 'mejor', texto: `${tiempo(-d)} más rápido` } : { tipo: 'peor', texto: `${tiempo(d)} más lento` };
}

const hoyMx = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(new Date());
const enDias = n => new Date(Date.now() + n * 864e5).toISOString();
/* Lo mismo que pide cada módulo al abrir. Si trae varias, van juntas, como en la app. */
export const MONITORES = Object.freeze([
  { id: 'inicio', nombre: 'Inicio', pide: org => [['v2_executive_insights', { organization_id: org }], ['v2_club_radiografia', { organization_id: org }], ['v2_action_center', { organization_id: org }], ['v2_players', { organization_id: org, status_filter: 'active' }]] },
  { id: 'jugadores', nombre: 'Jugadores', pide: org => [['v2_players', { organization_id: org, status_filter: 'active' }]] },
  { id: 'taquilla', nombre: 'Taquilla', pide: org => [['v2_cashier_snapshot', { organization_id: org, business_date: hoyMx() }]] },
  { id: 'tienda', nombre: 'Tienda', pide: org => [['v2_orders', { organization_id: org, status_filter: null }]] },
  { id: 'prospectos', nombre: 'Fichajes', pide: org => [['v2_prospects', { organization_id: org, status_filter: null }]] },
  { id: 'asistencia', nombre: 'Asistencia', pide: org => [['v2_attendance_sessions', { organization_id: org, from_at: enDias(-60), to_at: null }]] },
  { id: 'calendario', nombre: 'Calendario', pide: org => [['v2_calendar', { organization_id: org, from_at: enDias(0), to_at: enDias(30) }]] }
]);
const PANTALLAS = { inicio: 'Inicio', prospectos: 'Fichajes', catalogo: 'Catálogo', visorias: 'Visorías', qa: 'QA', formacion: 'Formación', centro_tanner: 'Centro Tanner', cumpleanos: 'Cumpleaños', cursosVerano: 'Cursos de verano', metricas: 'Métricas', utileria: 'Utilería', admin: 'Administración', direccion: 'Dirección', academias: 'Academias' };
export const nombrePantalla = m => PANTALLAS[m] || String(m || '').replace(/_/g, ' ').replace(/^./, c => c.toUpperCase());

/* Mide de uno en uno: a la vez se estorbarían y el número sería de la fila, no del módulo. */
export async function mide(hacer, veces = VECES, reloj = () => performance.now()) {
  const muestras = [];
  for (let i = 0; i < veces; i++) { const t = reloj(); await hacer(); muestras.push(reloj() - t); }
  return { ms: Math.round(mediana(muestras)), min: Math.round(Math.min(...muestras)), max: Math.round(Math.max(...muestras)) };
}

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const llave = org => `tos_qa_rendimiento_${org}`;
export function leeHistorial(org, store = globalThis.localStorage) { try { const h = JSON.parse(store.getItem(llave(org)) || '[]'); return Array.isArray(h) ? h : []; } catch { return []; } }
function guardaHistorial(org, h) { try { localStorage.setItem(llave(org), JSON.stringify(h.slice(-GUARDA))); } catch { /* sin memoria no hay comparación */ } }

/* Las barras de las últimas mediciones; la de hoy, a la derecha. */
function barras(valores, meta) {
  const v = valores.filter(x => x != null); if (v.length < 2) return '';
  const tope = Math.max(...v);
  return `<span class="rm-barras" role="img" aria-label="Últimas ${v.length} mediciones: ${v.map(tiempo).join(', ')}">${v.map(x => `<i class="rm-${nivel(x, meta)}" style="--a:${Math.max(8, Math.round(x / tope * 100))}%"></i>`).join('')}</span>`;
}
function tarjeta(m, dato, previas, meta) {
  const estado = dato?.midiendo ? 'midiendo' : dato?.error ? 'falla' : nivel(dato?.ms ?? null, meta);
  const delta = cambio(dato?.ms ?? null, previas.at(-1) ?? null);
  const pie = dato?.midiendo ? 'Midiendo…' : dato?.error ? dato.error : dato?.ms == null ? 'Toca "Medir ahora"' : `De ${tiempo(dato.min)} a ${tiempo(dato.max)}`;
  return `<article class="rm-card rm-${estado}" data-monitor="${esc(m.id)}"><div class="rm-top"><span>${esc(m.nombre)}</span><em>${dato?.midiendo ? '' : dato?.error ? 'Sin medir' : NIVELES[estado]}</em></div>
    <strong>${dato?.midiendo ? '…' : tiempo(dato?.ms ?? null)}</strong><small>${esc(pie)}</small>${delta ? `<small class="rm-delta rm-${delta.tipo}">${esc(delta.texto)}</small>` : ''}${barras([...previas, dato?.ms ?? null], meta)}</article>`;
}

export function instalaRendimiento({ rpc, org, caja = document.getElementById('performanceView') }) {
  let ahora = {}, cuando = null, midiendo = false, equipo = null, dias = 7;
  let previas = leeHistorial(org);
  // Lo último medido se enseña al volver a abrir, con su fecha.
  if (previas.length) { const u = previas.at(-1); ahora = Object.fromEntries(Object.entries(u.datos || {}).map(([k, d]) => [k, { ...d }])); cuando = u.t; previas = previas.slice(0, -1); }
  const $ = s => caja.querySelector(s);
  const antes = id => previas.map(p => p.datos?.[id]?.ms ?? null).filter(x => x != null);
  const SENAL = { id: 'senal', nombre: 'Tu señal' };

  function pintaAhora() {
    $('[data-rm-ahora]').innerHTML = tarjeta(SENAL, ahora.senal, antes('senal'), METAS.senal) + MONITORES.map(m => tarjeta(m, ahora[m.id], antes(m.id), METAS.datos)).join('');
    const listos = MONITORES.map(m => ({ ...m, ms: ahora[m.id]?.ms })).filter(m => m.ms != null).sort((a, b) => b.ms - a.ms);
    $('[data-rm-cuando]').textContent = midiendo ? 'Midiendo cada módulo 3 veces…' : cuando ? `Última medición: ${new Date(cuando).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' })}${listos.length ? ` · el más lento, ${listos[0].nombre} (${tiempo(listos[0].ms)})` : ''}` : 'Todavía no hay mediciones en este aparato.';
    const b = $('[data-rm-medir]'); b.disabled = midiendo; b.textContent = midiendo ? 'Midiendo…' : 'Medir ahora';
  }
  function pintaEquipo() {
    const el = $('[data-rm-equipo]');
    if (equipo === 'negado') { el.innerHTML = '<div class="empty">Estos tiempos los ve quien tiene Administración.</div>'; return; }
    if (equipo === 'error') { el.innerHTML = '<div class="empty">No pudimos traer los tiempos del equipo. Intenta de nuevo.</div>'; return; }
    if (!equipo) { el.innerHTML = '<div class="empty">Cargando tiempos del equipo…</div>'; return; }
    const filas = equipo.filter(x => Number(x.loads) > 0).sort((a, b) => b.avgMs - a.avgMs), tope = Math.max(METAS.pantalla.mal, ...filas.map(x => Number(x.avgMs)));
    el.innerHTML = filas.length ? filas.map(x => {
      const n = nivel(Number(x.avgMs), METAS.pantalla), l = Number(x.loads), s = Number(x.slow || 0), e = Number(x.errors || 0);
      return `<div class="rm-fila rm-${n}" data-pantalla="${esc(x.module)}"><span class="rm-nombre"><b>${esc(nombrePantalla(x.module))}</b><small>${l} ${l === 1 ? 'apertura' : 'aperturas'}${l < 20 ? ' · pocas muestras' : ''}${s ? ` · ${s} de más de 4 s` : ''}${e ? ` · ${e} con error` : ''}</small></span><span class="rm-riel" aria-hidden="true"><i style="--a:${Math.round(Number(x.avgMs) / tope * 100)}%"></i></span><strong>${tiempo(Number(x.avgMs))}<em>${NIVELES[n]}</em></strong></div>`;
    }).join('') : '<div class="empty">Todavía no hay tiempos en este periodo. Se juntan solos cuando el equipo usa la app.</div>';
  }
  async function cargaEquipo() {
    const pedido = dias; equipo = null; pintaEquipo(); let r;
    try { r = await rpc('v2_usage_health_summary', { organization_id: org, days: pedido }) || []; }
    catch (error) { r = /not authorized/i.test(error?.message || '') ? 'negado' : 'error'; }
    if (pedido === dias) { equipo = r; pintaEquipo(); }
  }
  async function medir() {
    if (midiendo) return; midiendo = true;
    if (cuando) previas = [...previas, { t: cuando, datos: ahora }].slice(-(GUARDA - 1));
    ahora = {}; const corre = async (id, hacer) => {
      ahora[id] = { midiendo: true }; pintaAhora();
      try { ahora[id] = await mide(hacer); }
      catch (error) { ahora[id] = { error: /not authorized/i.test(error?.message || '') ? 'Tu cuenta no tiene este módulo' : 'No respondió. Revisa tu señal' }; }
      pintaAhora();
    };
    try {
      // La señal: ir y venir por un archivo mínimo, sin pasar por la base.
      await corre('senal', async () => { const r = await fetch('/icon.svg', { cache: 'no-store' }); if (!r.ok) throw new Error('sin red'); await r.arrayBuffer(); });
      for (const m of MONITORES) await corre(m.id, () => Promise.all(m.pide(org).map(([fn, p]) => rpc(fn, p))));
      cuando = Date.now();
      if (MONITORES.some(m => ahora[m.id]?.ms != null)) guardaHistorial(org, [...previas, { t: cuando, datos: Object.fromEntries(Object.entries(ahora).filter(([, d]) => d.ms != null)) }]);
    } finally { midiendo = false; pintaAhora(); }
  }

  caja.innerHTML = `<section class="panel"><div class="panel-head stack-mobile"><div><div class="eyebrow">MEDIDO AHORA</div><h2>Cuánto tardan los datos</h2><p class="muted">Este aparato, con esta señal, pide lo mismo que cada módulo al abrir. Cuenta la medición de en medio de 3.</p></div><button class="primary rm-medir" type="button" data-rm-medir>Medir ahora</button></div>
    <p class="rm-cuando" data-rm-cuando role="status"></p><div class="rm-grid" data-rm-ahora></div>
    <p class="rm-metas"><span class="rm-bien">Rápido: hasta ${tiempo(METAS.datos.bien)}</span><span class="rm-medio">Aceptable: hasta ${tiempo(METAS.datos.mal)}</span><span class="rm-mal">Lento: más de ${tiempo(METAS.datos.mal)}</span></p></section>
    <section class="panel"><div class="panel-head stack-mobile"><div><div class="eyebrow">LO QUE VIVE TU EQUIPO</div><h2>Cuánto tardan en abrir las pantallas</h2><p class="muted">Promedio real de todos los aparatos hasta que la pantalla queda lista. Los datos pueden llegar un momento después.</p></div>
    <div class="segmented" role="group" aria-label="Periodo">${[1, 7, 28].map(d => `<button type="button" data-rm-dias="${d}"${d === dias ? ' class="is-active"' : ''}>${d === 1 ? 'Hoy' : `${d} días`}</button>`).join('')}</div></div><div class="rm-lista" data-rm-equipo></div></section>`;
  $('[data-rm-medir]').addEventListener('click', medir);
  caja.querySelectorAll('[data-rm-dias]').forEach(b => b.addEventListener('click', () => { dias = Number(b.dataset.rmDias); caja.querySelectorAll('[data-rm-dias]').forEach(x => x.classList.toggle('is-active', x === b)); cargaEquipo(); }));
  pintaAhora(); cargaEquipo();
}
