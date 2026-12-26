/* MÉTRICAS · HOME (26/12/2026, h173). Presidencia: "las métricas, sí o sí".
   Qué buscan los que entran a app.tannerycity.com: visitas, a qué le tocan y
   cuántos llegan a inscribir. Totales anónimos: visitas, no personas. */
import { rpc, $ } from '/v2/shell.js';
import { sparkline, esc } from '/v2/metricas/crecimiento.js';
import { QUIENES, total, porCien, ranking, cambioHome, serieVisitas } from '/v2/metricas/home-calculo.js';

let org = null, dias = 28, quien = 'todos', datos = null, marcas = [], sinPermiso = false;
const num = n => new Intl.NumberFormat('es-MX').format(n);
const fecha = d => new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short' }).format(new Date(`${d}T12:00:00`)).replace('.', '');
const boton = (dato, k, t, activo) => `<button type="button" data-${dato}="${k}" aria-pressed="${activo}">${t}</button>`;
const cambio = v => v == null ? '' : `<span class="met-cambio ${v > 0 ? 'sube' : v < 0 ? 'baja' : 'plano'}">${v > 0 ? '+' : ''}${v}% <small>vs ${dias} días antes</small></span>`;
const kpi = (t, ayuda, valor, extra = '') => `<article class="met-kpi"><header><h3>${t}</h3><p>${ayuda}</p></header><strong class="met-valor">${num(valor)}</strong>${extra}</article>`;
const nota = t => t ? `<p class="met-kpi-nota">${t}</p>` : '';

function pinta() {
  $('homePeriodo').innerHTML = [7, 28, 90].map(d => boton('dias', d, `${d} días`, d === dias)).join('');
  const caja = $('homeCuerpo');
  if (!datos) { caja.innerHTML = '<p class="met-vacio">No se pudieron cargar los números de Home. Intenta de nuevo en un momento.</p>'; return; }
  if (!datos.midiendoDesde) { caja.innerHTML = '<p class="met-vacio">Todavía no hay visitas contadas. Empieza a contar en cuanto alguien abra el nuevo Home.</p>'; return; }
  const v = total(datos, 'visita'), cel = porCien(total(datos, 'visita', { aparato: 'celular' }), v);
  const nuevos = total(datos, 'visita', { quien: 'sin_sesion' }), ins = total(datos, 'inscribir', { quien: 'sin_sesion' }), wa = total(datos, 'whatsapp');
  const lista = ranking(datos, quien), max = Math.max(1, ...lista.map(b => b.n));
  const de100 = n => n == null ? '' : `${n} de cada 100 visitas`;
  caja.innerHTML = `
    <div class="met-kpis">
      ${kpi('Visitas a Home', `${fecha(datos.desde)} al ${fecha(datos.hasta)}`, v, cambio(cambioHome(datos, 'visita')) + nota(cel == null ? '' : `${cel}% en celular`) + sparkline(serieVisitas(datos), 'Visitas a Home'))}
      ${kpi('Tocaron Inscribir', 'Quiero inscribir a mi hijo', total(datos, 'inscribir'), cambio(cambioHome(datos, 'inscribir')) + nota(de100(porCien(total(datos, 'inscribir'), v))))}
      ${kpi('Tocaron WhatsApp', 'Abrieron el chat con el club', wa, cambio(cambioHome(datos, 'whatsapp')) + nota(de100(porCien(wa, v))))}
      ${kpi('Vieron a los patrocinadores', 'La franja estuvo en su pantalla', total(datos, 'patrocinadores'), cambio(cambioHome(datos, 'patrocinadores')))}
    </div>
    <section class="met-bloque" aria-labelledby="homeBotonesT"><h2 id="homeBotonesT">Qué buscan en Home</h2>
      <div class="met-controles"><div class="met-seg" id="homeQuien" role="group" aria-label="Quién">${QUIENES.map(([k, t]) => boton('quien', k, t, k === quien)).join('')}</div></div>
      <ol class="met-home-lista">${lista.map(b => `<li><span>${b.t}</span><strong>${num(b.n)}</strong><i aria-hidden="true"><em style="width:${(b.n / max) * 100}%"></em></i><small>${b.porCien == null ? 'Sin visitas' : `${b.porCien} por cada 100 visitas`}</small></li>`).join('')}</ol></section>
    <section class="met-bloque" aria-labelledby="homeEmbudoT"><h2 id="homeEmbudoT">De Home a la inscripción</h2>
      <ol class="met-embudo">${[['Visitas sin sesión', nuevos, 'Gente nueva y familias que no han entrado'], ['Tocan Inscribir', ins, de100(porCien(ins, nuevos))], ['Registros terminados', datos.registros, 'Desde cualquier liga, no sólo Home']]
        .map(([t, n, s], i) => `<li><span class="met-paso-n">${i + 1}</span><div><p>${t}</p><strong>${num(n)}</strong><small>${s}</small></div></li>`).join('')}</ol></section>
    ${marcas?.length ? `<section class="met-bloque" aria-labelledby="homeMarcasT"><h2 id="homeMarcasT">Patrocinadores oficiales</h2>
      <ol class="met-home-lista" id="homeMarcas">${marcas.map(m => `<li><span>${esc(m.nombre)}</span><strong>${num(m.total)}</strong><i aria-hidden="true"><em style="width:${(m.total / Math.max(1, ...marcas.map(x => x.total))) * 100}%"></em></i><small>${m.vistas ? `Lo vieron ${num(m.vistas)} ${m.vistas === 1 ? 'vez' : 'veces'} · ` : ''}${m.web ? 'Tocaron su logo' : 'Falta su página o Instagram para que se pueda tocar'}</small></li>`).join('')}</ol></section>` : ''}
    <p class="met-nota">Se mide desde el ${fecha(datos.midiendoDesde)}. Son visitas, no personas: quien entra tres veces cuenta tres. Sin nombres, teléfonos ni cookies.</p>`;
}
async function carga() {
  try {
    [datos, marcas] = await Promise.all([rpc('v2_home_resumen', { organization_id: org, days: dias }), rpc('v2_home_marcas', { organization_id: org, days: dias }).catch(() => [])]);
  }
  catch (e) { datos = null; if (/not authorized/i.test(e?.message || '')) { sinPermiso = true; return; } }
  pinta();
}
export async function montaHome({ org: o }) {
  org = o;
  $('secHome').addEventListener('click', e => {
    const p = e.target.closest('[data-dias]'), w = e.target.closest('[data-quien]');
    if (p && Number(p.dataset.dias) !== dias) { dias = Number(p.dataset.dias); carga(); }
    if (w && w.dataset.quien !== quien) { quien = w.dataset.quien; pinta(); $('homeQuien')?.querySelector(`[data-quien="${quien}"]`)?.focus({ preventScroll: true }); }
  });
  await carga();
  return !sinPermiso;
}
export const recargaHome = () => carga();
