/* Módulos de un club desde el panel de ventas (30/12/2026, h213).
   Presidencia: "ahí está tu módulo, págalo, préndelo, pum, pum, pum... que
   sea bien fácil para mí". Cada módulo es un switch: lo que trae su plan
   viene prendido; lo que se prende aparte es un extra que se le cobra.
   El servidor sólo deja hacerlo al administrador de la plataforma. */
import { rpc } from '/v2/shell.js';

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const GRUPOS = [['finance', 'Dinero'], ['sport', 'Deportivo'], ['club', 'Familias y club'], ['management', 'Dirección'], ['commercial', 'Comercial'], ['operations', 'Operación'], ['crm', 'Captación'], ['programs', 'Programas'], ['admin', 'Administración'], ['core', 'Base']];
const ERRORES = { 'Not authorized': 'Tu cuenta no puede cambiar módulos.', 'Ese módulo no se vende': 'Ese módulo no se vende.' };

export function etiquetaDe(m) {
  if (m.enabled && !m.inPlan) return ['Extra', 'extra'];
  if (!m.enabled && m.inPlan) return ['Quitado', 'quitado'];
  return m.inPlan ? ['En su plan', 'plan'] : ['', ''];
}

export function htmlModulos(lista) {
  const porGrupo = new Map(GRUPOS.map(([k]) => [k, []]));
  for (const m of lista) (porGrupo.get(m.category) || porGrupo.set(m.category, []).get(m.category)).push(m);
  const extras = lista.filter(m => m.enabled && !m.inPlan).length;
  return `<p class="pm-resumen"><b>${lista.filter(m => m.enabled).length}</b> prendidos${extras ? ` · <b>${extras}</b> ${extras === 1 ? 'extra' : 'extras'} por cobrar` : ''}</p>`
    + [...porGrupo].filter(([, ms]) => ms.length).map(([k, ms]) => `<section class="pm-grupo"><h3>${esc((GRUPOS.find(g => g[0] === k) || [k, k])[1])}</h3>
      ${ms.map(m => { const [t, tono] = etiquetaDe(m); return `<label class="pm-fila">
        <span><b>${esc(m.name)}</b>${t ? `<em class="pm-tag pm-${tono}">${t}</em>` : ''}</span>
        <input type="checkbox" role="switch" class="pm-switch" data-modulo="${esc(m.code)}"${m.enabled ? ' checked' : ''} aria-label="${esc(m.name)}">
      </label>`; }).join('')}</section>`).join('');
}

export async function abreModulos({ id, nombre }) {
  document.getElementById('pmFondo')?.remove();
  const fondo = document.createElement('div');
  fondo.id = 'pmFondo'; fondo.className = 'pi-fondo';
  fondo.innerHTML = `<section class="pi" role="dialog" aria-modal="true" aria-labelledby="pmTitulo">
    <header class="pi-cab"><div><p class="pf-eyebrow">Módulos</p><h2 id="pmTitulo">${esc(nombre)}</h2></div>
      <button type="button" class="az-cerrar" data-pm="cerrar" aria-label="Cerrar">&times;</button></header>
    <div class="pi-cuerpo" id="pmCuerpo"><p class="pm-resumen">Cargando…</p></div>
    <p id="pmMsg" class="inline-message hidden" role="alert" style="margin:0 20px 16px"></p>
  </section>`;
  document.body.appendChild(fondo);
  const $ = s => fondo.querySelector(s);
  const msg = t => { const e = $('#pmMsg'); e.textContent = t; e.dataset.type = 'error'; e.classList.toggle('hidden', !t); };
  const pinta = lista => { $('#pmCuerpo').innerHTML = htmlModulos(lista || []); };
  fondo.addEventListener('click', e => { if (e.target === fondo || e.target.closest('[data-pm="cerrar"]')) fondo.remove(); });
  fondo.addEventListener('change', async e => {
    const s = e.target.closest('[data-modulo]'); if (!s) return;
    msg(''); s.disabled = true;
    try { pinta(await rpc('v2_platform_set_club_module', { organization_id: id, module_code: s.dataset.modulo, enabled: s.checked })); }
    catch (err) { s.checked = !s.checked; s.disabled = false; msg(ERRORES[err?.message] || err?.message || 'No se pudo cambiar.'); }
  });
  try { pinta(await rpc('v2_platform_club_modules', { organization_id: id })); }
  catch (err) { msg(ERRORES[err?.message] || 'No se pudieron cargar sus módulos.'); }
}
