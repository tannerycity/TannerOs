/* Uniformes del club (h121, Fase 2 del uniforme del Tanner, 13/12/2026).
 *
 * Mich: "y como admin pues ponerle así de ya tiene sus uniformes, o está en
 * pedido, o no ha pedido... eso estaría interesante saber". Uniformado = 2
 * jerseys ("literal"); el conteo es el mismo del portal (v2_uniformes usa
 * private.jerseys_del_tanner).
 *
 * Igual que "Tanners sin número": un aviso arriba de la lista ("12 de 72 con
 * sus 2 uniformes · Ver") que abre una hoja por categoría con su avance. A
 * cada Tanner que le falta, dos atajos:
 *   · "Ya tiene 1 / Ya tiene 2": lo que compró ANTES del sistema. Medido el
 *     13/12/2026: 58 de 72 activos de Tannery no tienen ni un pedido en el
 *     sistema; sin esta marca todas esas familias verían la alerta.
 *   · WhatsApp: el recordatorio con la liga a su portal, donde el kit ya está
 *     armado con sus tallas.
 * Las cuentas, sin DOM, para probarse en Node (scripts/qa-jugadores-uniformes.mjs).
 */
import { estadoUniforme } from '/v2/familias/uniforme.js';
import { ligaWhatsApp } from '/v2/pedido-mensajes.js';

const ORDEN = ['Baby Tanner', 'T6', 'T10', 'T12', 'Mini Baby Tanner', 'T8'];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
const nombre = p => [p.first_name, p.last_name].filter(Boolean).join(' ').trim() || 'Sin nombre';
const primer = p => String(p.first_name || '').trim().split(/\s+/)[0] || 'tu Tanner';
const iniciales = p => nombre(p).split(/\s+/).slice(0, 2).map(x => x[0] || '').join('').toUpperCase();
const activo = p => (p.status_value ?? p.status) === 'active';

/* Grupos del semáforo, en el orden en que el club los trabaja. */
export const GRUPOS = [
  { key: 'falta', label: 'Les falta', claves: ['sin', 'le_falta'] },
  { key: 'pagar', label: 'Por pagar', claves: ['por_pagar'] },
  { key: 'camino', label: 'En camino', claves: ['en_camino'] },
  { key: 'listos', label: 'Uniformados', claves: ['uniformado'] }
];
export const grupoDe = clave => GRUPOS.find(g => g.claves.includes(clave))?.key || 'falta';

/* Lista de activos con su estado; mapa = { playerId: {entregados, enCamino, porPagar, antes, nota} }. */
export function conEstado(jugadores = [], mapa = {}) {
  return jugadores.filter(activo).map(p => {
    const j = mapa[String(p.id)] || {};
    const e = estadoUniforme(j, primer(p));
    return { p, j, e, grupo: grupoDe(e.clave) };
  });
}

/* Avance por categoría: cuántos uniformados de cuántos, y cuántos por grupo. */
export function avancePorCategoria(filas = []) {
  const cats = new Map();
  for (const f of filas) {
    const c = f.p.category || '';
    const a = cats.get(c) || { categoria: c, total: 0, falta: 0, pagar: 0, camino: 0, listos: 0 };
    a.total++; a[f.grupo]++;
    cats.set(c, a);
  }
  return [...cats.values()].sort((a, b) => {
    const ia = a.categoria ? ORDEN.indexOf(a.categoria) : 999, ib = b.categoria ? ORDEN.indexOf(b.categoria) : 999;
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.categoria.localeCompare(b.categoria);
  });
}

/* El recordatorio. Sin regaño: lo que gana el Tanner y que ya está armado. */
export function mensajeUniforme({ p, e, club = 'el club', liga = '' }) {
  const n = primer(p), falta = Math.max(1, (e?.meta || 2) - (e?.tiene || 0));
  return `¡Hola! Te escribimos de ${club}. Vimos que a ${n} le ${falta === 1 ? 'falta 1 uniforme' : `faltan ${falta} uniformes`} para tener sus 2: uno siempre limpio para entrenar y jugar. `
    + `En tu portal ya está armado su kit con su nombre${p.jersey_number ? `, su #${p.jersey_number}` : ''} y sus tallas; sólo confirmas y lo pides en la tienda.`
    + (liga ? ` ${liga}` : '');
}

let estilosListos = false;
function estilos() {
  if (estilosListos) return; estilosListos = true;
  const s = document.createElement('style');
  s.textContent = `
.uni-banner{display:flex;width:100%;align-items:center;justify-content:space-between;gap:10px;margin:0 0 12px;padding:13px 16px;border:1px solid #dfe7e5;border-radius:16px;background:#f7f9f8;color:#0b2a33;font:inherit;font-weight:800;font-size:14px;cursor:pointer;text-align:left}
.uni-banner small{display:block;font-weight:600;color:#6b7c80;font-size:12.5px;margin-top:2px}
.uni-banner b{background:#0b2a33;color:#fff;border-radius:999px;padding:6px 12px;font-size:13px;white-space:nowrap}
.uni-fondo{position:fixed;inset:0;z-index:60;background:rgba(7,25,30,.45);display:flex;align-items:flex-end;justify-content:center}
.uni-hoja{width:min(640px,100%);max-height:calc(100dvh - 24px);overflow:auto;background:#fff;border-radius:22px 22px 0 0;padding:6px 18px 28px}
.uni-cab{position:sticky;top:0;background:#fff;display:flex;justify-content:space-between;gap:12px;padding:12px 0 10px;z-index:1}
.uni-cab h3{margin:2px 0 4px;font-size:20px}
.uni-cab small{font-size:11px;font-weight:900;letter-spacing:.08em;text-transform:uppercase;color:#8a969b}
.uni-cab p{margin:0;color:#6b7c80;font-size:13.5px}
.uni-cerrar{min-width:44px;min-height:44px;border:0;border-radius:12px;background:#f7f9f8;font-size:22px;cursor:pointer}
.uni-tabs{display:flex;gap:6px;flex-wrap:wrap;margin:4px 0 12px}
.uni-tab{min-height:38px;padding:0 12px;border-radius:999px;border:1.5px solid #dfe7e5;background:#fff;font:inherit;font-weight:800;font-size:13px;color:#4b6066;cursor:pointer}
.uni-tab.on{background:#0b2a33;border-color:#0b2a33;color:#fff}
.uni-cat{margin:16px 0 4px;display:flex;justify-content:space-between;gap:8px;font-size:12px;font-weight:900;letter-spacing:.06em;color:#6b7c80;text-transform:uppercase}
.uni-barra{height:8px;border-radius:999px;background:#eef0ee;overflow:hidden;display:flex;margin-bottom:6px}
.uni-barra i{display:block;height:100%}
.uni-barra .listos{background:#1f8a5c}.uni-barra .camino{background:#c6ac5c}.uni-barra .pagar{background:#b4532a}
.uni-fila{display:grid;grid-template-columns:40px 1fr;gap:4px 12px;align-items:center;padding:10px 0;border-bottom:1px solid #eef0ee}
.uni-cara{grid-row:span 2;width:40px;height:40px;border-radius:50%;overflow:hidden;background:#e2ecec;color:#2e5660;display:grid;place-items:center;font-weight:800;font-size:14px}
.uni-cara img{width:100%;height:100%;object-fit:cover}
.uni-fila strong{font-size:15px;color:#0b1418}
.uni-fila strong span{font-weight:700;color:#6b7c80;font-size:12.5px;margin-left:6px}
.uni-acc{display:flex;flex-wrap:wrap;gap:6px}
.uni-acc button,.uni-acc a{min-height:36px;padding:0 11px;border-radius:10px;border:1.5px solid #dfe7e5;background:#fff;font:inherit;font-weight:800;font-size:12.5px;color:#0b2a33;text-decoration:none;display:inline-flex;align-items:center;cursor:pointer}
.uni-acc a{background:#25d366;border-color:#25d366;color:#06321a}
.uni-acc button:disabled{opacity:.5}
.uni-nota{grid-column:2;margin:0;font-size:12.5px;font-weight:700;color:#6b7c80}
.uni-nota.mal{color:#b4443a}
.uni-vacio{padding:18px 0;text-align:center;color:#5f7076;font-weight:700}`;
  document.head.appendChild(s);
}

/* jugadores(): la lista viva de la pantalla. club: nombre para el mensaje. */
export function montaUniformes({ contenedor, rpc, organizationId, jugadores, puedeEscribir, club = 'el club', origen = location.origin }) {
  estilos();
  let mapa = null;
  async function carga() {
    try {
      const rows = await rpc('v2_uniformes', { organization_id: organizationId }) || [];
      mapa = Object.fromEntries(rows.map(r => [String(r.playerId), r]));
    } catch { mapa = null; }
    refresca();
  }
  function refresca() {
    if (!contenedor) return;
    if (!mapa) { contenedor.hidden = true; contenedor.innerHTML = ''; return; }
    const filas = conEstado(jugadores(), mapa);
    const listos = filas.filter(f => f.grupo === 'listos').length, falta = filas.filter(f => f.grupo === 'falta').length;
    contenedor.hidden = !filas.length;
    contenedor.innerHTML = filas.length ? `<button type="button" class="uni-banner" id="abrirUniformes">`
      + `<span>${listos} de ${filas.length} con sus 2 uniformes<small>${falta ? `A ${falta} les falta · ` : ''}Ver avance por categoría</small></span><b>Ver</b></button>` : '';
    contenedor.querySelector('#abrirUniformes')?.addEventListener('click', () => abre());
  }

  function abre(grupoInicial = 'falta') {
    let grupo = grupoInicial;
    const fondo = document.createElement('div');
    fondo.className = 'uni-fondo';
    fondo.innerHTML = `<div class="uni-hoja" role="dialog" aria-modal="true" aria-label="Uniformes del club">
      <div class="uni-cab"><div><small>Uniformes · meta 2 por Tanner</small><h3>¿Quién ya tiene sus 2?</h3>
      <p>Lo que se pidió por la tienda cuenta solo. Si lo compró antes del sistema, márcalo aquí.</p></div>
      <button type="button" class="uni-cerrar" aria-label="Cerrar">&times;</button></div>
      <div class="uni-tabs" role="tablist"></div><div class="uni-cuerpo"></div></div>`;
    const cierra = () => { document.removeEventListener('keydown', tecla); fondo.remove(); };
    const tecla = e => { if (e.key === 'Escape') cierra(); };
    document.addEventListener('keydown', tecla);
    fondo.addEventListener('click', e => { if (e.target === fondo) cierra(); });
    fondo.querySelector('.uni-cerrar').addEventListener('click', cierra);
    document.body.appendChild(fondo);
    const tabs = fondo.querySelector('.uni-tabs'), cuerpo = fondo.querySelector('.uni-cuerpo');

    function pinta() {
      const filas = conEstado(jugadores(), mapa || {});
      tabs.innerHTML = GRUPOS.map(g => `<button type="button" role="tab" class="uni-tab${g.key === grupo ? ' on' : ''}" aria-selected="${g.key === grupo}" data-grupo="${g.key}">${esc(g.label)} · ${filas.filter(f => f.grupo === g.key).length}</button>`).join('');
      const avance = avancePorCategoria(filas);
      cuerpo.innerHTML = avance.map(a => {
        const suyos = filas.filter(f => (f.p.category || '') === a.categoria && f.grupo === grupo)
          .sort((x, y) => nombre(x.p).localeCompare(nombre(y.p), 'es-MX'));
        const pct = k => `${(a[k] * 100 / a.total).toFixed(1)}%`;
        return `<p class="uni-cat"><span>${esc(a.categoria || 'Sin categoría')}</span><span>${a.listos}/${a.total} uniformados${a.camino ? ` · ${a.camino} en camino` : ''}</span></p>`
          + `<div class="uni-barra" aria-hidden="true"><i class="listos" style="width:${pct('listos')}"></i><i class="camino" style="width:${pct('camino')}"></i><i class="pagar" style="width:${pct('pagar')}"></i></div>`
          + suyos.map(fila).join('');
      }).join('') || '<p class="uni-vacio">No hay Tanners activos.</p>';
      if (!cuerpo.querySelector('.uni-fila')) cuerpo.insertAdjacentHTML('beforeend', `<p class="uni-vacio">Nadie en “${esc(GRUPOS.find(g => g.key === grupo).label)}”.</p>`);
    }
    function fila({ p, j, e }) {
      const liga = ligaWhatsApp(p.guardian_phone, mensajeUniforme({ p, e, club, liga: `${origen}/familias/?tab=tienda` }));
      const antes = Number(j.antes || 0);
      const acciones = [
        ...(puedeEscribir && e.clave !== 'uniformado' ? [1, 2].filter(n => n > antes).map(n => `<button type="button" data-antes="${n}">Ya tiene ${n} de antes</button>`) : []),
        ...(puedeEscribir && antes ? ['<button type="button" data-antes="0">Quitar marca</button>'] : []),
        ...(e.pide && liga ? [`<a href="${esc(liga)}" target="_blank" rel="noopener">WhatsApp</a>`] : [])
      ].join('');
      return `<div class="uni-fila" data-id="${esc(p.id)}">
        <div class="uni-cara">${p._photoUrl ? `<img alt="" src="${esc(p._photoUrl)}">` : esc(iniciales(p))}</div>
        <strong>${esc(nombre(p))}<span>${e.tiene}/${e.meta}${antes ? ` · ${antes} de antes` : ''}</span></strong>
        ${acciones ? `<div class="uni-acc">${acciones}</div>` : ''}
      </div>`;
    }
    tabs.addEventListener('click', e => { const b = e.target.closest('[data-grupo]'); if (!b) return; grupo = b.dataset.grupo; pinta(); });
    cuerpo.addEventListener('click', async e => {
      const b = e.target.closest('[data-antes]'); if (!b) return;
      const f = b.closest('.uni-fila'), id = f.dataset.id, n = Number(b.dataset.antes);
      f.querySelectorAll('button').forEach(x => { x.disabled = true; });
      try {
        const j = await rpc('v2_set_uniforme_antes', { organization_id: organizationId, player_id: id, jerseys: n, note: n ? 'Lo tenía antes del sistema' : null });
        mapa = { ...(mapa || {}), [id]: { ...(mapa?.[id] || {}), ...j, playerId: id } };
        pinta(); refresca();
      } catch (err) {
        f.querySelectorAll('button').forEach(x => { x.disabled = false; });
        f.insertAdjacentHTML('beforeend', `<p class="uni-nota mal">${esc(err?.message || 'No se pudo guardar.')}</p>`);
      }
    });
    pinta();
  }

  carga();
  return { refresca, carga, abre, estado: () => mapa };
}
