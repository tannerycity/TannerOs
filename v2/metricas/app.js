/* MÉTRICAS: EL TABLERO (29/12/2026).
 * Presidencia: "me lo mandas todo en una lista enorme... me pierdo bien duro.
 * Tienen que ser tablas interactivas estilo Business Intelligence... un
 * dashboard inteligente que se vaya actualizando... por secciones".
 *   - Una sección a la vez, cada una con pocas gráficas y todas se tocan.
 *   - Arriba, un solo periodo para todo. Tocar un número cambia la gráfica.
 *   - Lo de detalle vive en una hoja, no en la página.
 *   - Se actualiza solo cada 5 minutos mientras la pantalla está a la vista.
 * Cada quien ve lo suyo: la base revisa cada número. Dinero vive en /dinero/. */
import { bootstrapProtectedShell, moduleAccess, rpc, $ } from '/v2/shell.js';
import { segmentos } from '/v2/segmento.js';
import { PERIODOS, rango, hoyMexico } from '/v2/metricas/metricas.js';
import { SECCIONES } from '/v2/metricas/secciones.js';
import { esc } from '/v2/metricas/graficas.js';

if (['#dinero', '#cobranza', '#cobrar'].includes(location.hash)) location.replace(location.hash === '#dinero' ? '/dinero/' : '/dinero/#cobrar');
const boot = await bootstrapProtectedShell({ active: 'metricas', title: 'Métricas' });
if (!boot) throw new Error('No access');
const { ctx, navigation } = boot, org = ctx.organization_id, CADA = 5 * 60e3;
const leer = (k, d) => { try { return localStorage.getItem(k) || d; } catch { return d; } };
const guardar = (k, v) => { try { localStorage.setItem(k, v); } catch { /* sin almacenamiento */ } };
const puede = { equipo: moduleAccess(navigation, 'admin') || ctx.role === 'Presidencia', presidencia: ctx.role === 'Presidencia', audiencia: moduleAccess(navigation, 'patrocinadores') };

/* Lo que se sabe pedir. Cada dato se pide una vez por periodo. */
const PIDE = {
  bi: r => rpc('v2_bi_serie', { organization_id: org, desde: r.antesDesde, hasta: r.hoy }),
  tablero: r => rpc('v2_bi_tablero', { organization_id: org, desde: r.desde, hasta: r.hasta }),
  manuales: () => puede.audiencia ? rpc('v2_sponsor_admin', { organization_id: org }).then(x => Array.isArray(x?.socialMetrics) ? x.socialMetrics : []) : [],
  home: r => rpc('v2_home_resumen', { organization_id: org, days: r.dias }),
  marcas: r => rpc('v2_home_marcas', { organization_id: org, days: r.dias }),
  registro: r => rpc('v2_publico_resumen', { organization_id: org, lugar: 'registro', days: r.dias }),
  tienda: r => rpc('v2_publico_resumen', { organization_id: org, lugar: 'tienda', days: r.dias }),
  cancha: r => rpc('v2_registro_a_cancha', { organization_id: org, days: r.dias }),
  uso: r => puede.equipo ? rpc('v2_usage_summary', { organization_id: org, days: r.dias }) : null,
  salud: r => puede.equipo ? rpc('v2_usage_health_summary', { organization_id: org, days: r.dias }) : null,
  dias: r => puede.presidencia ? rpc('v2_staff_dias', { organization_id: org, days: r.dias }) : null,
  quienes: r => rpc('v2_metricas_quienes', { organization_id: org, desde: r.desde }),
  metas: () => rpc('v2_metas', { organization_id: org }),
  errores: r => puede.equipo ? rpc('v2_usage_errors', { organization_id: org, days: r.dias }) : null,
  gente: () => puede.presidencia ? rpc('v2_staff_entradas', { organization_id: org }) : null
};
const guardado = new Map();
async function trae(claves, r) {
  const out = {};
  await Promise.all(claves.map(async k => {
    const id = `${k}:${r.dias}:${r.hoy}`;
    if (!guardado.has(id)) guardado.set(id, Promise.resolve().then(() => PIDE[k](r)));
    try { out[k] = await guardado.get(id); }
    catch (e) { guardado.delete(id); out[k] = null; (out.fallo ||= []).push(k); if (/not authorized/i.test(e?.message || '')) out.negado = k === 'bi' || out.negado; else console.warn('Métricas:', k, e?.message); }
  }));
  return out;
}

$('tbVoz').hidden = !(puede.presidencia || moduleAccess(navigation, 'encuestas'));
const disponibles = SECCIONES.filter(s => s.k !== 'tanneros' || puede.equipo);
const VIEJAS = { crecimiento: 'redes', home: 'marketing', equipo: 'tanneros', todo: 'resumen' };
const deLiga = () => { const h = location.hash.slice(1), k = VIEJAS[h] || h; return disponibles.some(s => s.k === k) ? k : 'resumen'; };
let dias = PERIODOS.some(p => String(p.k) === leer('tos-metricas-periodo')) ? Number(leer('tos-metricas-periodo')) : 28;
let vista = deLiga(), vuelta = 0, huella = '', ultima = 0;
const hoja = $('tbHoja'), cuerpo = $('tbCuerpo');
/* Lo que la persona elige dentro del tablero. */
const filtro = { negocio: ['ambos', 'club', 'tcp'].includes(leer('tos-metricas-negocio')) ? leer('tos-metricas-negocio') : 'ambos', red: '', redes: 'vistas', marketing: 'clics_google', quien: 'todos', gente: 'todos' };

const abreHoja = (titulo, pinta) => { hoja.innerHTML = `<header><h2 id="tbHojaT">${esc(titulo)}</h2><button type="button" data-cierra aria-label="Cerrar">×</button></header><div id="tbHojaC"></div>`; pinta($('tbHojaC')); hoja.showModal(); hoja.scrollTop = 0; };
hoja.addEventListener('click', e => { if (e.target === hoja || e.target.closest('[data-cierra]')) hoja.close(); });

function controles() {
  $('tbPeriodo').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.periodo) === dias)));
  $('tbSecciones').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.vista === vista)));
}
const ir = k => { if (!disponibles.some(s => s.k === k)) return; vista = k; history.replaceState(null, '', k === 'resumen' ? location.pathname : `#${k}`); controles(); $('tbSecciones').querySelector(`[data-vista="${k}"]`)?.scrollIntoView({ block: 'nearest', inline: 'center' }); window.scrollTo({ top: 0 }); muestra(); };

async function muestra({ callado = false } = {}) {
  const mia = ++vuelta, s = disponibles.find(x => x.k === vista), r = rango(dias, hoyMexico());
  if (!callado) { cuerpo.setAttribute('aria-busy', 'true'); huella = ''; }
  const d = await trae(s.usa, r); if (mia !== vuelta) return;
  cuerpo.removeAttribute('aria-busy');
  if (d.negado) { $('metDenied').classList.remove('hidden'); $('tbTablero').hidden = true; return; }
  ultima = Date.now(); $('tbHora').textContent = `Actualizado a las ${new Intl.DateTimeFormat('es-MX', { hour: 'numeric', minute: '2-digit' }).format(ultima)}`;
  const nueva = JSON.stringify([vista, dias, filtro, d]); if (nueva === huella) return; huella = nueva;
  const pinta = () => {
    /* Al volver a dibujar, la página no se mueve de donde estabas. */
    const y = window.scrollY, misma = cuerpo.dataset.vista === vista; cuerpo.style.minHeight = misma ? `${cuerpo.offsetHeight}px` : ''; cuerpo.dataset.vista = vista;
    s.pinta({ cuerpo, d, r, filtro, ctx, puede, ir, abreHoja, ponMeta: async (target, due) => { await rpc('v2_set_meta', { organization_id: org, target, due: due || null }); hoja.close(); await refresca(); }, pide: k => trae([k], r).then(x => x[k]), repinta: foco => { guardar('tos-metricas-negocio', filtro.negocio); huella = JSON.stringify([vista, dias, filtro, d]); pinta(); if (foco) cuerpo.querySelector(foco)?.focus({ preventScroll: true }); } });
    if (d.fallo) cuerpo.insertAdjacentHTML('afterbegin', '<p class="tb-aviso">Algunos números no cargaron. Se vuelve a intentar solo en unos minutos.</p>');
    segmentos(); if (misma) window.scrollTo({ top: y, behavior: 'instant' });
  };
  pinta();
}
const refresca = () => { guardado.clear(); return muestra({ callado: true }); };

$('tbPeriodo').innerHTML = PERIODOS.map(p => `<button type="button" data-periodo="${p.k}">${p.t}</button>`).join('');
$('tbSecciones').innerHTML = disponibles.map(s => `<button type="button" data-vista="${s.k}">${s.t}</button>`).join('');
$('tbSecciones').addEventListener('click', e => { const b = e.target.closest('[data-vista]'); if (b && b.dataset.vista !== vista) ir(b.dataset.vista); });
$('tbPeriodo').addEventListener('click', e => { const b = e.target.closest('[data-periodo]'); if (!b || Number(b.dataset.periodo) === dias) return; dias = Number(b.dataset.periodo); guardar('tos-metricas-periodo', String(dias)); controles(); muestra(); });
window.addEventListener('hashchange', () => { const k = deLiga(); if (k !== vista) ir(k); });
/* Las secciones se quedan a la vista al bajar, justo debajo de la barra de arriba. */
const barra = document.querySelector('.tos-topbar');
if (barra) new ResizeObserver(() => document.querySelector('.tb').style.setProperty('--tb-tope', getComputedStyle(barra).position === 'static' ? '0px' : `${barra.offsetHeight}px`)).observe(barra);
controles(); $('tbTablero').hidden = false; segmentos(); await muestra();
/* Solo, sin que nadie lo pida; nunca encima de una hoja abierta. */
const toca = () => { if (!document.hidden && !hoja.open && Date.now() - ultima >= CADA) refresca(); };
setInterval(toca, 30e3); document.addEventListener('visibilitychange', toca);
window.tosAlActualizar = refresca;
