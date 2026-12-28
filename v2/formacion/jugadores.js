/* Mis jugadores (h193, 28/12/2026). Presidencia: "que los profes pudieran ver,
   estos son tus jugadores registrados, así como asignar a tu capitán y a tu
   subcapitán" y "una nota rápida por niño".

   Una pantalla, una decisión: la lista de tu categoría. Tocas a un niño y
   decides una cosa: su cargo (Capitán / Subcapitán) o una nota de lo que
   viste. Las notas son del staff, nunca de la familia. Cargo por temporada. */

const CARGO = { capitan: 'Capitán', subcapitan: 'Subcapitán' };
const CORTO = { capitan: 'C', subcapitan: 'SC' };

export function montaJugadores(v, { rpc, org, esc, abreHoja, cierraHoja, aviso, errorDe, top = '' }) {
  let data = null, cat = null;
  const nombre = p => [p.firstName, p.lastName].filter(Boolean).join(' ');
  const iniciales = p => ((p.firstName || '?')[0] + (p.lastName || '')[0] || '').toUpperCase();
  const fechaCorta = iso => new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', timeZone: 'America/Mexico_City' }).format(new Date(iso));
  const categoria = () => data.categories.find(c => c.id === cat) || data.categories[0];

  async function carga() {
    v.innerHTML = `${top}<p class="fm-ayuda">Cargando a tus jugadores…</p>`;
    try { data = await rpc('v2_my_players', { organization_id: org }); } catch (e) { v.innerHTML = `${top}<p class="fm-ayuda">${esc(errorDe(e))}</p>`; return; }
    if (!data?.categories?.length) { v.innerHTML = `${top}<section class="fm-mj-vacio"><h2>Sin categoría asignada</h2><p>Cuando Dirección te asigne a una categoría, aquí verás a tus jugadores.</p></section>`; return; }
    if (!data.categories.some(c => c.id === cat)) cat = data.categories[0].id;
    pinta();
  }

  function pinta() {
    const c = categoria(), ps = c.players || [];
    const cap = ps.find(p => p.role === 'capitan'), sub = ps.find(p => p.role === 'subcapitan');
    const tabs = data.categories.length > 1
      ? `<div class="fm-seg fm-mj-cats" role="group" aria-label="Categoría">${data.categories.map(x => `<button type="button" data-mj-cat="${esc(x.id)}" class="${x.id === c.id ? 'activa' : ''}">${esc(x.name)}</button>`).join('')}</div>` : '';
    const cargo = (k, p) => `<div class="fm-mj-cargo${p ? '' : ' falta'}"><span class="fm-mj-chip ${k}">${CORTO[k]}</span><span><small>${CARGO[k]}</small><b>${p ? esc(nombre(p)) : 'Sin nombrar'}</b></span></div>`;
    v.innerHTML = `${top}
      <section class="fm-mj-head"><h2>Mis jugadores</h2><p>${esc(c.name)} · ${ps.length} ${ps.length === 1 ? 'jugador' : 'jugadores'}${data.season ? ` · ${esc(data.season.name)}` : ''}</p></section>
      ${tabs}
      <section class="fm-mj-cargos">${cargo('capitan', cap)}${cargo('subcapitan', sub)}</section>
      <p class="fm-mj-tip">Toca a un jugador para nombrarlo capitán o escribir una nota de lo que viste.</p>
      <ul class="fm-mj-lista">${ps.map(p => `<li><button type="button" data-mj="${esc(p.id)}">
          <span class="fm-mj-av" aria-hidden="true">${esc(iniciales(p))}</span>
          <span class="fm-mj-txt"><b>${esc(nombre(p))}${p.jersey != null ? ` <small>#${esc(p.jersey)}</small>` : ''}</b>
            <small>${p.lastNote ? `${esc(fechaCorta(p.lastNote.at))} · ${esc(p.lastNote.body)}` : 'Sin notas'}</small></span>
          ${p.role ? `<span class="fm-mj-chip ${p.role}" aria-label="${CARGO[p.role]}">${CORTO[p.role]}</span>` : ''}</button></li>`).join('') || '<li class="fm-ayuda">Aún no hay jugadores inscritos.</li>'}</ul>`;
  }

  async function hoja(id) {
    const c = categoria(), p = c.players.find(x => x.id === id); if (!p) return;
    let notas = [];
    const pintaHoja = () => {
      abreHoja(nombre(p), `
        <p class="fm-ajuste-tit">Cargo en ${esc(data.season?.name || 'la temporada')}</p>
        <div class="fm-mj-ops" role="group" aria-label="Cargo">
          ${['capitan', 'subcapitan'].map(k => `<button type="button" data-mj-rol="${k}" aria-pressed="${p.role === k}" class="${p.role === k ? 'activa' : ''}"><span class="fm-mj-chip ${k}">${CORTO[k]}</span>${CARGO[k]}</button>`).join('')}
        </div>
        ${p.role ? `<button type="button" class="fm-link" data-mj-rol="">Quitarle el cargo</button>` : ''}
        <p class="fm-ajuste-tit">Nota rápida</p>
        <label class="fm-campo"><textarea id="fmMjNota" maxlength="280" rows="3" placeholder="Ej. Hoy encaró sin miedo; le cuesta perfilarse."></textarea></label>
        <p class="fm-ayuda">La ven sus profes y Dirección. La familia no.</p>
        <section class="fm-mj-notas">${notas.length ? notas.map(n => `<article><p>${esc(n.body)}</p><small>${esc(fechaCorta(n.at))} · ${esc(n.by)}${n.mine ? ` · <button type="button" class="fm-link" data-mj-quita="${esc(n.id)}">Quitar</button>` : ''}</small></article>`).join('') : '<p class="fm-ayuda">Todavía no hay notas.</p>'}</section>
        <a class="fm-link" href="/tanner/?id=${encodeURIComponent(p.id)}">Ver su ficha completa</a>`,
        `<button type="button" class="secondary" data-cerrar>Cerrar</button><button type="button" class="primary" data-mj-guarda>Guardar nota</button>`);
    };
    pintaHoja();
    try { notas = await rpc('v2_player_notes', { organization_id: org, player_id: p.id }) || []; pintaHoja(); } catch {}
    document.getElementById('fmHoja').onclick = async e => {
      if (e.target.id === 'fmHoja' || e.target.closest('[data-cerrar]')) { cierraHoja(); return; }
      const rol = e.target.closest('[data-mj-rol]'), guarda = e.target.closest('[data-mj-guarda]'), quita = e.target.closest('[data-mj-quita]');
      try {
        if (rol) {
          const k = rol.dataset.mjRol;
          if (k) await rpc('v2_set_captain', { organization_id: org, category_id: c.id, role: k, player_id: p.id });
          else await rpc('v2_set_captain', { organization_id: org, category_id: c.id, role: p.role, player_id: null });
          c.players.forEach(x => { if (k && x.role === k) x.role = null; });
          p.role = k || null;
          aviso(k ? `${p.firstName} es ${CARGO[k].toLowerCase()} de ${c.name}` : 'Cargo quitado');
          cierraHoja(); pinta(); return;
        }
        if (guarda) {
          const t = document.getElementById('fmMjNota').value.trim();
          if (!t) { aviso('Escribe la nota', 'error'); return; }
          guarda.disabled = true;
          await rpc('v2_add_player_note', { organization_id: org, player_id: p.id, body: t });
          p.lastNote = { body: t, at: new Date().toISOString() }; p.notes = (p.notes || 0) + 1;
          aviso('Nota guardada'); cierraHoja(); pinta(); return;
        }
        if (quita) {
          await rpc('v2_void_player_note', { organization_id: org, note_id: quita.dataset.mjQuita });
          notas = notas.filter(n => n.id !== quita.dataset.mjQuita);
          p.lastNote = notas[0] ? { body: notas[0].body, at: notas[0].at } : null;
          pintaHoja(); pinta();
        }
      } catch (err) { aviso(errorDe(err), 'error'); if (guarda) guarda.disabled = false; }
    };
  }

  v.onclick = e => {
    const c = e.target.closest('[data-mj-cat]'); if (c) { cat = c.dataset.mjCat; pinta(); return; }
    const j = e.target.closest('[data-mj]'); if (j) hoja(j.dataset.mj);
  };
  carga();
}
