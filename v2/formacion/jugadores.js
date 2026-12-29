/* Mis jugadores (h196, 28/12/2026). Presidencia: "que los profes pudieran ver,
   estos son tus jugadores registrados, así como asignar a tu capitán y a tu
   subcapitán" y "una nota rápida por niño".

   Una pantalla, una decisión: la lista de tu categoría. Tocas a un niño y
   decides una cosa: su cargo (Capitán / Subcapitán) o una nota de lo que
   viste. Las notas son del staff, nunca de la familia. Cargo por temporada.

   Menos toques (29/12/2026, "que no tengan que hacer tantos clicks"):
   - La nota más común se guarda en UN toque: frases listas (lo que más se
     ve en cancha). Escribir sigue ahí para lo demás.
   - El capitán se elige desde su tarjeta de arriba: tocas "Capitán" y
     escoges al niño de la lista. Un toque para abrir, uno para elegir. */

// Lo que más se observa en cancha, en palabras del Perfil Tanner.
export const FRASES = ['Encaró sin miedo', 'Ayudó a un compañero', 'Gran actitud', 'Mejoró en el Reto', 'Se distrajo', 'Le costó el Reto'];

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
    const cargo = (k, p) => `<button type="button" class="fm-mj-cargo${p ? '' : ' falta'}" data-mj-elige="${k}" aria-label="${CARGO[k]}: ${p ? esc(nombre(p)) : 'sin nombrar'}. Toca para elegir"><span class="fm-mj-chip ${k}">${CORTO[k]}</span><span><small>${CARGO[k]}</small><b>${p ? esc(nombre(p)) : 'Elegir'}</b></span></button>`;
    v.innerHTML = `${top}
      <section class="fm-mj-head"><h2>Mis jugadores</h2><p>${esc(c.name)} · ${ps.length} ${ps.length === 1 ? 'jugador' : 'jugadores'}${data.season ? ` · ${esc(data.season.name)}` : ''}</p></section>
      ${tabs}
      <section class="fm-mj-cargos">${cargo('capitan', cap)}${cargo('subcapitan', sub)}</section>
      <p class="fm-mj-tip">Toca a un niño para anotar lo que viste.</p>
      <ul class="fm-mj-lista">${ps.map(p => `<li><button type="button" data-mj="${esc(p.id)}">
          <span class="fm-mj-av" aria-hidden="true">${esc(iniciales(p))}</span>
          <span class="fm-mj-txt"><b>${esc(nombre(p))}${p.jersey != null ? ` <small>#${esc(p.jersey)}</small>` : ''}</b>
            <small>${p.lastNote ? `${esc(fechaCorta(p.lastNote.at))} · ${esc(p.lastNote.body)}` : 'Sin notas'}</small></span>
          ${p.role ? `<span class="fm-mj-chip ${p.role}" aria-label="${CARGO[p.role]}">${CORTO[p.role]}</span>` : ''}</button></li>`).join('') || '<li class="fm-ayuda">Aún no hay jugadores inscritos.</li>'}</ul>`;
  }

  // Elegir capitán o subcapitán desde su tarjeta: la lista, un toque.
  function eligeCargo(k) {
    const c = categoria(), ps = c.players || [], actual = ps.find(x => x.role === k);
    if (!ps.length) { aviso('Aún no hay jugadores inscritos', 'error'); return; }
    abreHoja(`${CARGO[k]} de ${c.name}`, `
      <ul class="fm-mj-pick">${ps.map(x => `<li><button type="button" data-mj-pick="${esc(x.id)}" class="${x.role === k ? 'activa' : ''}" aria-pressed="${x.role === k}">
        <span class="fm-mj-av" aria-hidden="true">${esc(iniciales(x))}</span><span>${esc(nombre(x))}${x.role && x.role !== k ? ` <small>· ${CARGO[x.role]}</small>` : ''}</span>
        ${x.role === k ? `<span class="fm-mj-chip ${k}">${CORTO[k]}</span>` : ''}</button></li>`).join('')}</ul>
      ${actual ? `<button type="button" class="fm-link" data-mj-pick="">Dejar sin ${CARGO[k].toLowerCase()}</button>` : ''}`);
    document.getElementById('fmHoja').onclick = async e => {
      if (e.target.id === 'fmHoja' || e.target.closest('[data-cerrar]')) { cierraHoja(); return; }
      const b = e.target.closest('[data-mj-pick]'); if (!b) return;
      const id = b.dataset.mjPick || null, p = ps.find(x => x.id === id);
      if (p && p.role === k) { cierraHoja(); return; }
      b.disabled = true;
      try { await ponCargo(c, k, p || null); cierraHoja(); pinta(); }
      catch (err) { aviso(errorDe(err), 'error'); b.disabled = false; }
    };
  }
  async function ponCargo(c, k, p) {
    await rpc('v2_set_captain', { organization_id: org, category_id: c.id, role: k, player_id: p ? p.id : null });
    c.players.forEach(x => { if (x.role === k) x.role = null; });
    if (p) p.role = k;
    aviso(p ? `${p.firstName} es ${CARGO[k].toLowerCase()} de ${c.name}` : `${c.name} queda sin ${CARGO[k].toLowerCase()}`);
  }

  async function hoja(id) {
    const c = categoria(), p = c.players.find(x => x.id === id); if (!p) return;
    let notas = [];
    const pintaHoja = () => {
      const texto = document.getElementById('fmMjNota')?.value || '';
      abreHoja(nombre(p), `
        <p class="fm-ajuste-tit">¿Qué viste hoy? Un toque y queda</p>
        <div class="fm-mj-frases" role="group" aria-label="Notas en un toque">${FRASES.map(f => `<button type="button" data-mj-frase="${esc(f)}">${esc(f)}</button>`).join('')}</div>
        <label class="fm-campo fm-mj-otra"><textarea id="fmMjNota" maxlength="280" rows="2" placeholder="O escribe otra cosa…">${esc(texto)}</textarea></label>
        <button type="button" class="fm-mj-guardar${texto.trim() ? '' : ' hidden'}" data-mj-guarda>Guardar nota</button>
        <section class="fm-mj-notas">${notas.length ? notas.map(n => `<article><p>${esc(n.body)}</p><small>${esc(fechaCorta(n.at))} · ${esc(n.by)}${n.mine ? ` · <button type="button" class="fm-link" data-mj-quita="${esc(n.id)}">Quitar</button>` : ''}</small></article>`).join('') : ''}</section>
        <p class="fm-ayuda">Las notas las ven sus profes y Dirección. La familia no.</p>
        <div class="fm-mj-pie">
          <div class="fm-mj-ops" role="group" aria-label="Cargo en ${esc(data.season?.name || 'la temporada')}">
            ${['capitan', 'subcapitan'].map(k => `<button type="button" data-mj-rol="${k}" aria-pressed="${p.role === k}" class="${p.role === k ? 'activa' : ''}"><span class="fm-mj-chip ${k}">${CORTO[k]}</span>${p.role === k ? `Es ${CARGO[k].toLowerCase()}` : CARGO[k]}</button>`).join('')}
          </div>
          <a class="fm-link ancho" href="/tanner/?id=${encodeURIComponent(p.id)}">Ver su ficha completa</a>
        </div>`);
      // "Guardar nota" sólo sale cuando hay algo escrito: un botón menos.
      const campo = document.getElementById('fmMjNota');
      campo.oninput = () => document.querySelector('[data-mj-guarda]').classList.toggle('hidden', !campo.value.trim());
    };
    pintaHoja();
    try { notas = await rpc('v2_player_notes', { organization_id: org, player_id: p.id }) || []; pintaHoja(); } catch {}
    const guardaNota = async (t, boton) => {
      if (boton) boton.disabled = true;
      await rpc('v2_add_player_note', { organization_id: org, player_id: p.id, body: t });
      p.lastNote = { body: t, at: new Date().toISOString() }; p.notes = (p.notes || 0) + 1;
      aviso(`Anotado: ${t}`); cierraHoja(); pinta();
    };
    document.getElementById('fmHoja').onclick = async e => {
      if (e.target.id === 'fmHoja' || e.target.closest('[data-cerrar]')) { cierraHoja(); return; }
      const rol = e.target.closest('[data-mj-rol]'), guarda = e.target.closest('[data-mj-guarda]'), quita = e.target.closest('[data-mj-quita]'), frase = e.target.closest('[data-mj-frase]');
      try {
        if (frase) { await guardaNota(frase.dataset.mjFrase, frase); return; }
        if (rol) {
          const k = rol.dataset.mjRol;
          await ponCargo(c, k, p.role === k ? null : p);
          cierraHoja(); pinta(); return;
        }
        if (guarda) {
          const t = document.getElementById('fmMjNota').value.trim();
          if (!t) { aviso('Toca una frase o escribe la nota', 'error'); return; }
          await guardaNota(t, guarda); return;
        }
        if (quita) {
          await rpc('v2_void_player_note', { organization_id: org, note_id: quita.dataset.mjQuita });
          notas = notas.filter(n => n.id !== quita.dataset.mjQuita);
          p.lastNote = notas[0] ? { body: notas[0].body, at: notas[0].at } : null;
          pintaHoja(); pinta();
        }
      } catch (err) { aviso(errorDe(err), 'error'); (guarda || frase) && ((guarda || frase).disabled = false); }
    };
  }

  v.onclick = e => {
    const c = e.target.closest('[data-mj-cat]'); if (c) { cat = c.dataset.mjCat; pinta(); return; }
    const k = e.target.closest('[data-mj-elige]'); if (k) { eligeCargo(k.dataset.mjElige); return; }
    const j = e.target.closest('[data-mj]'); if (j) hoja(j.dataset.mj);
  };
  carga();
}
