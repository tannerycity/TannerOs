import { tarjeta, estilosTablero } from '/v2/jugadores/tablero.js';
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
 * 13/12/2026, Mich: "Mejor hay que dejarlo más sencillo nomás. Tiene uniforme
 * sí o no y ya". Dos listas (Sin uniforme / Con uniforme) y un botón "Sí
 * tiene" (guarda 2 de antes) o "Quitar". La tienda cuenta sola.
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

/* Dos listas, en el orden en que el club las trabaja. */
export const GRUPOS = [
  { key: 'no', label: 'Sin uniforme' },
  { key: 'si', label: 'Con uniforme' }
];

/* Lista de activos con su estado; mapa = { playerId: {entregados, enCamino, antes, nota} }. */
export function conEstado(jugadores = [], mapa = {}) {
  return jugadores.filter(activo).map(p => {
    const j = mapa[String(p.id)] || {};
    const e = estadoUniforme(j, primer(p));
    return { p, j, e, grupo: e.clave };
  });
}

/* Avance por categoría: cuántos con uniforme de cuántos. */
export function avancePorCategoria(filas = []) {
  const cats = new Map();
  for (const f of filas) {
    const c = f.p.category || '';
    const a = cats.get(c) || { categoria: c, total: 0, si: 0, no: 0 };
    a.total++; a[f.grupo]++;
    cats.set(c, a);
  }
  return [...cats.values()].sort((a, b) => {
    const ia = a.categoria ? ORDEN.indexOf(a.categoria) : 999, ib = b.categoria ? ORDEN.indexOf(b.categoria) : 999;
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.categoria.localeCompare(b.categoria);
  });
}

/* El recordatorio. Sin regaño: que ya está armado. */
export function mensajeUniforme({ p, club = 'el club', liga = '' }) {
  return `¡Hola! Te escribimos de ${club}. A ${primer(p)} le falta su uniforme. `
    + `En tu portal ya está armado su kit con su nombre${p.jersey_number ? `, su #${p.jersey_number}` : ''} y sus tallas; sólo confirmas y lo pides en la tienda.`
    + (liga ? ` ${liga}` : '');
}

let estilosListos = false;
function estilos() {
  if (estilosListos) return; estilosListos = true;
  const s = document.createElement('style');
  s.textContent = `
.uni-banner{display:flex;width:100%;align-items:center;justify-content:space-between;gap:10px;margin:0 0 12px;padding:13px 16px;border:1px solid oklab(from #dfe7e5 calc(l + var(--tos-oscuro,0) * (1.04 - 1.8 * l)) a b);border-radius:16px;background:oklab(from #f7f9f8 max(0.12, l + var(--tos-oscuro,0) * (l - 1.76)) a b);color:oklab(from #0b2a33 calc(l + var(--tos-oscuro,0) * (1.03 - 1.57 * l)) a b);font:inherit;font-weight:800;font-size:14px;cursor:pointer;text-align:left}
.uni-banner small{display:block;font-weight:600;color:oklab(from #6b7c80 calc(l + var(--tos-oscuro,0) * (1.03 - 1.57 * l)) a b);font-size:12.5px;margin-top:2px}
.uni-banner b{background:#0b2a33;color:#fff;border-radius:999px;padding:6px 12px;font-size:13px;white-space:nowrap}
.uni-fondo{position:fixed;inset:0;z-index:60;background:rgba(7,25,30,.45);display:flex;align-items:flex-end;justify-content:center}
.uni-hoja{width:min(640px,100%);max-height:calc(100dvh - 24px);overflow:auto;background:oklab(from #fff max(0.12, l + var(--tos-oscuro,0) * (l - 1.76)) a b);border-radius:22px 22px 0 0;padding:6px 18px 28px}
.uni-cab{position:sticky;top:0;background:oklab(from #fff max(0.12, l + var(--tos-oscuro,0) * (l - 1.76)) a b);display:flex;justify-content:space-between;gap:12px;padding:12px 0 10px;z-index:1}
.uni-cab h3{margin:2px 0 4px;font-size:20px}
.uni-cab small{font-size:11px;font-weight:900;letter-spacing:.08em;text-transform:uppercase;color:#8a969b}
.uni-cab p{margin:0;color:oklab(from #6b7c80 calc(l + var(--tos-oscuro,0) * (1.03 - 1.57 * l)) a b);font-size:13.5px}
.uni-cerrar{min-width:44px;min-height:44px;border:0;border-radius:12px;background:oklab(from #f7f9f8 max(0.12, l + var(--tos-oscuro,0) * (l - 1.76)) a b);font-size:22px;cursor:pointer}
.uni-tabs{display:flex;gap:6px;flex-wrap:wrap;margin:4px 0 12px}
.uni-tab{min-height:38px;padding:0 12px;border-radius:999px;border:1.5px solid oklab(from #dfe7e5 calc(l + var(--tos-oscuro,0) * (1.04 - 1.8 * l)) a b);background:oklab(from #fff max(0.12, l + var(--tos-oscuro,0) * (l - 1.76)) a b);font:inherit;font-weight:800;font-size:13px;color:oklab(from #4b6066 calc(l + var(--tos-oscuro,0) * (1.03 - 1.57 * l)) a b);cursor:pointer}
.uni-tab.on{background:#0b2a33;border-color:#0b2a33;color:#fff}
.uni-cat{margin:16px 0 4px;display:flex;justify-content:space-between;gap:8px;font-size:12px;font-weight:900;letter-spacing:.06em;color:oklab(from #6b7c80 calc(l + var(--tos-oscuro,0) * (1.03 - 1.57 * l)) a b);text-transform:uppercase}
.uni-barra{height:8px;border-radius:999px;background:oklab(from #eef0ee max(0.12, l + var(--tos-oscuro,0) * (l - 1.76)) a b);overflow:hidden;display:flex;margin-bottom:6px}
.uni-barra i{display:block;height:100%}
.uni-barra .si{background:#1f8a5c}
.uni-fila{display:grid;grid-template-columns:40px 1fr;gap:4px 12px;align-items:center;padding:10px 0;border-bottom:1px solid oklab(from #eef0ee calc(l + var(--tos-oscuro,0) * (1.04 - 1.8 * l)) a b)}
.uni-cara{grid-row:span 2;width:40px;height:40px;border-radius:50%;overflow:hidden;background:oklab(from #e2ecec max(0.12, l + var(--tos-oscuro,0) * (l - 1.76)) a b);color:oklab(from #2e5660 calc(l + var(--tos-oscuro,0) * (1.03 - 1.57 * l)) a b);display:grid;place-items:center;font-weight:800;font-size:14px}
.uni-cara img{width:100%;height:100%;object-fit:cover}
.uni-fila strong{font-size:15px;color:oklab(from #0b1418 calc(l + var(--tos-oscuro,0) * (1.03 - 1.57 * l)) a b)}
.uni-fila strong span{font-weight:700;color:oklab(from #6b7c80 calc(l + var(--tos-oscuro,0) * (1.03 - 1.57 * l)) a b);font-size:12.5px;margin-left:6px}
.uni-acc{display:flex;flex-wrap:wrap;gap:6px}
.uni-acc button,.uni-acc a{min-height:36px;padding:0 11px;border-radius:10px;border:1.5px solid oklab(from #dfe7e5 calc(l + var(--tos-oscuro,0) * (1.04 - 1.8 * l)) a b);background:oklab(from #fff max(0.12, l + var(--tos-oscuro,0) * (l - 1.76)) a b);font:inherit;font-weight:800;font-size:12.5px;color:oklab(from #0b2a33 calc(l + var(--tos-oscuro,0) * (1.03 - 1.57 * l)) a b);text-decoration:none;display:inline-flex;align-items:center;cursor:pointer}
.uni-acc a{background:#25d366;border-color:#25d366;color:#06321a}
.uni-acc button:disabled{opacity:.5}
.uni-nota{grid-column:2;margin:0;font-size:12.5px;font-weight:700;color:oklab(from #6b7c80 calc(l + var(--tos-oscuro,0) * (1.03 - 1.57 * l)) a b)}
.uni-nota.mal{color:oklab(from #b4443a calc(l + var(--tos-oscuro,0) * (1.03 - 1.57 * l)) a b)}
.uni-vacio{padding:18px 0;text-align:center;color:oklab(from #5f7076 calc(l + var(--tos-oscuro,0) * (1.03 - 1.57 * l)) a b);font-weight:700}`;
  document.head.appendChild(s);
}

/* jugadores(): la lista viva de la pantalla. club: nombre para el mensaje. */
export function montaUniformes({ contenedor, rpc, organizationId, jugadores, puedeEscribir, club = 'el club', origen = location.origin }) {
  estilos(); estilosTablero();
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
    const listos = filas.filter(f => f.grupo === 'si').length, falta = filas.length - listos;
    contenedor.hidden = !filas.length;
    // Tarjeta del tablero (23/12/2026): las caras de quienes no tienen uniforme.
    contenedor.innerHTML = filas.length ? tarjeta({ id: 'abrirUniformes', clases: 'uni-banner', eyebrow: 'Uniforme',
      grande: `${listos} de ${filas.length} con uniforme`, sub: falta ? `${falta} sin uniforme · ver por categoría` : 'Ver por categoría',
      pct: (listos / filas.length) * 100, tono: 'oro', accion: falta ? `Ver los ${falta}` : 'Ver',
      jugadores: filas.filter(f => f.grupo !== 'si').map(f => f.p), completa: !falta, etiqueta: !falta ? `Uniforme: los ${filas.length} con uniforme` : '' }) : '';
    contenedor.querySelector('#abrirUniformes')?.addEventListener('click', () => abre());
  }

  function abre(grupoInicial = 'no') {
    let grupo = grupoInicial;
    const fondo = document.createElement('div');
    fondo.className = 'uni-fondo';
    fondo.innerHTML = `<div class="uni-hoja" role="dialog" aria-modal="true" aria-label="Uniformes del club">
      <div class="uni-cab"><div><small>Uniformes</small><h3>¿Quién ya tiene uniforme?</h3>
      <p>Lo que se pidió por la tienda cuenta solo. Si ya lo tenía, toca “Sí tiene”.</p></div>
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
        return `<p class="uni-cat"><span>${esc(a.categoria || 'Sin categoría')}</span><span>${a.si}/${a.total} con uniforme</span></p>`
          + `<div class="uni-barra" aria-hidden="true"><i class="si" style="width:${pct('si')}"></i></div>`
          + suyos.map(fila).join('');
      }).join('') || '<p class="uni-vacio">No hay Tanners activos.</p>';
      if (!cuerpo.querySelector('.uni-fila')) cuerpo.insertAdjacentHTML('beforeend', `<p class="uni-vacio">Nadie en “${esc(GRUPOS.find(g => g.key === grupo).label)}”.</p>`);
    }
    function fila({ p, j, e }) {
      const antes = Number(j.antes || 0);
      const liga = e.pide ? ligaWhatsApp(p.guardian_phone, mensajeUniforme({ p, club, liga: `${origen}/familias/?tab=tienda` })) : '';
      const acciones = [
        ...(puedeEscribir && !e.tiene ? ['<button type="button" data-antes="2">Sí tiene</button>'] : []),
        ...(puedeEscribir && e.tiene && antes ? ['<button type="button" data-antes="0">Quitar</button>'] : []),
        ...(liga ? [`<a href="${esc(liga)}" target="_blank" rel="noopener">WhatsApp</a>`] : [])
      ].join('');
      const como = e.tiene ? (antes ? 'Lo tenía' : 'Por la tienda') : '';
      return `<div class="uni-fila" data-id="${esc(p.id)}">
        <div class="uni-cara">${p._photoUrl ? `<img alt="" src="${esc(p._photoUrl)}">` : esc(iniciales(p))}</div>
        <strong>${esc(nombre(p))}${como ? `<span>${como}</span>` : ''}</strong>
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
