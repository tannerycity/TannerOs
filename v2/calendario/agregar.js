/* AGREGAR DESDE EL CALENDARIO (30/11/2026).
 *
 * "Quiero que todo se concentre en calendario / partidos / entrenamientos /
 * eventos, en la misma pantalla que sea fácil de usar."
 *
 * El + pregunta qué es y lo crea ahí mismo, en el día que estás viendo:
 *   · Partido: categoría, rival, tipo y local/visita (como en Partidos). Se
 *     guarda con v2_save_match_sheet; la convocatoria y los goles se capturan
 *     tocando el partido (abre su hoja en Partidos).
 *   · Entrenamiento: uno extra para una categoría, con hora (excepción
 *     "sesion_extra" de Formación). Lo pueden agregar Dirección deportiva y
 *     Presidencia; el servidor lo valida.
 *   · Evento: el formulario de siempre.
 * Los permisos los decide el servidor; aquí solo se explica si no deja.
 */
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const TIPOS = ['Liga', 'Amistoso', 'Torneo', 'Copa'];
const ERRORES = {
  'Not authorized': 'Tu rol no puede agregar esto. Pídeselo a Dirección deportiva o a Presidencia.',
  'Opponent required': 'Escribe contra quién juegan.', 'Category required': 'Elige la categoría.',
  'Escribe el motivo': 'Falta el motivo.', 'Match date required': 'Falta la fecha.',
};
const amable = (e) => { const t = String(e?.message || e || 'No se pudo guardar'); return ERRORES[t] || (/check constraint/i.test(t) ? 'Revisa la hora: la de salida debe ser después de la de entrada.' : t); };

/* rpc(nombre, params). ctx: v2_my_context. abrirEvento(dia): el formulario de
   evento con la fecha puesta. alGuardar(): recarga el calendario. */
export function montaAgregar({ rpc, ctx, abrirEvento, alGuardar }) {
  const box = document.getElementById('addModal');
  const org = ctx.organization_id;
  let dia = '', tablero = null, cats = null;

  const cierra = () => { box.classList.add('hidden'); box.innerHTML = ''; };
  const fechaBonita = () => { const f = new Date(`${dia}T12:00:00`).toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }); return f.charAt(0).toUpperCase() + f.slice(1); };
  const hoja = (titulo, cuerpo) => {
    box.innerHTML = `<div class="ag-hoja" role="dialog" aria-modal="true" aria-labelledby="agTit"><div class="ag-hoja-head ventana-cabeza"><div><div class="eyebrow">${esc(fechaBonita())}</div><h2 id="agTit">${esc(titulo)}</h2></div><button type="button" class="secondary mini ventana-cerrar" data-cerrar aria-label="Cerrar">✕</button></div>${cuerpo}<div id="agMsg" class="inline-message hidden"></div></div>`;
    box.querySelector('[data-cerrar]').addEventListener('click', cierra);
  };
  const aviso = (t) => { const e = box.querySelector('#agMsg'); if (e) { e.textContent = t; e.classList.toggle('hidden', !t); } };
  const chips = (id, lista, activo) => `<div class="ag-chips" id="${id}">${lista.map((x) => `<button type="button" data-v="${esc(x.v)}" aria-pressed="${x.v === activo}">${esc(x.t)}</button>`).join('')}</div>`;
  const conChips = (id, alCambiar) => box.querySelector(`#${id}`).addEventListener('click', (e) => {
    const b = e.target.closest('[data-v]'); if (!b) return;
    box.querySelectorAll(`#${id} [data-v]`).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    alCambiar(b.dataset.v);
  });

  function elegir() {
    hoja('¿Qué agregas?', `<div class="ag-opciones">
      <button type="button" class="ag-op" data-op="partido"><span class="ag-op-ico partido" aria-hidden="true"><span class="tos-icon tos-icon-trophy"></span></span><b>Partido</b><small>Liga, amistoso, torneo</small></button>
      <button type="button" class="ag-op" data-op="entreno"><span class="ag-op-ico entreno" aria-hidden="true"><span class="tos-icon tos-icon-ball"></span></span><b>Entrenamiento</b><small>Uno extra, con hora</small></button>
      <button type="button" class="ag-op" data-op="evento"><span class="ag-op-ico evento" aria-hidden="true"><span class="tos-icon tos-icon-pin"></span></span><b>Evento</b><small>Torneo, posada, pago, lanzamiento…</small></button>
    </div>`);
    box.querySelector('[data-op="partido"]').addEventListener('click', partido);
    box.querySelector('[data-op="entreno"]').addEventListener('click', entreno);
    box.querySelector('[data-op="evento"]').addEventListener('click', () => { cierra(); abrirEvento(dia); });
  }

  async function partido() {
    hoja('Nuevo partido', '<p class="muted">Cargando categorías…</p>');
    try { tablero = tablero || await rpc('v2_match_board', { organization_id: org }); } catch (e) { aviso(amable(e)); return; }
    const lista = [...(tablero?.categories || [])].sort((a, b) => Number(b.mine) - Number(a.mine));
    const mias = lista.filter((c) => c.mine);
    const sel = { category: mias.length === 1 ? mias[0].name : '', tournament: TIPOS[0], venue: 'local' };
    hoja('Nuevo partido', `<p class="ag-et">Categoría</p>${chips('agCat', lista.map((c) => ({ v: c.name, t: c.name })), sel.category)}
      <label class="ag-campo">Contra quién<input id="agRival" list="agRivales" maxlength="80" placeholder="Nombre del rival" autocomplete="off"></label>
      <datalist id="agRivales">${(tablero?.opponents || []).map((o) => `<option value="${esc(o)}">`).join('')}</datalist>
      <p class="ag-et">Tipo</p>${chips('agTipo', TIPOS.map((t) => ({ v: t, t })), sel.tournament)}
      <p class="ag-et">Dónde</p>${chips('agSede', [{ v: 'local', t: 'Local' }, { v: 'visita', t: 'Visita' }], sel.venue)}
      <button type="button" id="agGuardar" class="primary ag-guardar">Guardar partido</button>`);
    conChips('agCat', (v) => { sel.category = v; });
    conChips('agTipo', (v) => { sel.tournament = v; });
    conChips('agSede', (v) => { sel.venue = v; });
    box.querySelector('#agGuardar').addEventListener('click', async (e) => {
      const rival = box.querySelector('#agRival').value.trim();
      if (!sel.category) { aviso('Elige la categoría.'); return; }
      if (rival.length < 2) { aviso('Escribe contra quién juegan.'); return; }
      e.currentTarget.disabled = true;
      try {
        await rpc('v2_save_match_sheet', { organization_id: org, sheet: { date: dia, category: sel.category, opponent: rival, tournament: sel.tournament, venue: sel.venue, status: 'scheduled', goalsAgainst: 0, goals: [], players: [] } });
        tablero = null; cierra(); alGuardar && alGuardar('Partido guardado. Tócalo para capturar convocados y goles.');
      } catch (err) { aviso(amable(err)); e.currentTarget.disabled = false; }
    });
  }

  async function entreno() {
    hoja('Entrenamiento extra', '<p class="muted">Cargando categorías…</p>');
    try { cats = cats || (await rpc('v2_month_plan', { organization_id: org, month: `${dia.slice(0, 7)}-01` }))?.categories || []; } catch (e) { aviso(amable(e)); return; }
    const sel = { cat: cats.length === 1 ? cats[0].id : '' };
    hoja('Entrenamiento extra', `<p class="ag-et">Categoría</p>${chips('agCatE', cats.map((c) => ({ v: c.id, t: c.name })), sel.cat)}
      <div class="ag-dos"><label class="ag-campo">Empieza<input id="agIni" type="time" value="17:00" step="900"></label><label class="ag-campo">Termina<input id="agFin" type="time" value="18:30" step="900"></label></div>
      <p class="ag-nota">Los entrenamientos de cada semana salen solos del horario. Esto es para uno extra; para quitar o cambiar los de un día usa el Plan del mes.</p>
      <button type="button" id="agGuardar" class="primary ag-guardar">Guardar entrenamiento</button>`);
    conChips('agCatE', (v) => { sel.cat = v; });
    box.querySelector('#agGuardar').addEventListener('click', async (e) => {
      if (!sel.cat) { aviso('Elige la categoría.'); return; }
      const ini = box.querySelector('#agIni').value, fin = box.querySelector('#agFin').value;
      if (!ini || !fin || fin <= ini) { aviso('Revisa la hora: la de salida debe ser después de la de entrada.'); return; }
      e.currentTarget.disabled = true;
      try {
        await rpc('v2_add_schedule_exception', { organization_id: org, exception: { date: dia, kind: 'sesion_extra', categoryId: sel.cat, newStart: ini, newEnd: fin, reason: 'Entrenamiento extra' } });
        cierra(); alGuardar && alGuardar('Entrenamiento agregado.');
      } catch (err) { aviso(amable(err)); e.currentTarget.disabled = false; }
    });
  }

  box.addEventListener('click', (e) => { if (e.target === box) cierra(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !box.classList.contains('hidden')) cierra(); });
  return function abrir(fecha) { dia = fecha; box.classList.remove('hidden'); elegir(); };
}
