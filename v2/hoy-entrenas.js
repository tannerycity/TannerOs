/* Hoy entrenas (h120, 09/12/2026). La pregunta del profe al abrir la app:
   "¿Qué tengo que entrenar hoy?". La misma tarjeta sale en el Inicio y en la
   lista de Asistencia, con el Reto que publicó Dirección, lo que buscamos ver
   y la jugada de su sesión. En la lista, además, el cierre de un toque:
   "¿Apareció lo que buscábamos? Sí / A veces / Todavía no" (v2_close_session,
   el mismo de Modo Cancha). Sin acceso a Formación o sin sesión hoy, no sale. */
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const CIERRE = { si: 'Sí', a_veces: 'A veces', todavia_no: 'Todavía no' };
const BASE = ['calentar', 'llegada', 'jugar'];

// Lo de hoy y el catálogo (para los nombres), en una sola espera.
export async function cargaHoy(rpc, org) {
  const [hoy, cat] = await Promise.all([
    rpc('v2_my_today', { organization_id: org }).catch(() => null),
    rpc('v2_formation_catalog', { organization_id: org }).catch(() => null)
  ]);
  return { sesiones: hoy?.sessions || [], catalogo: cat || { concepts: [], tasks: [] } };
}

const hora = iso => new Intl.DateTimeFormat('es-MX', { timeZone: 'America/Mexico_City', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso));

export function htmlHoy(s, catalogo, { conCierre = false } = {}) {
  if (!s) return '';
  const code = s.plan?.challenge || s.week?.primary;
  const con = (catalogo?.concepts || []).find(c => c.code === code);
  const baby = con?.kind === 'mundo_baby';
  const busca = String(s.week?.behavior || s.plan?.objective || '').trim();
  const jugadas = (s.plan?.items || []).filter(i => !BASE.includes(i.block))
    .map(i => (catalogo?.tasks || []).find(t => t.id === i.taskId)?.name || String(i.text || '').trim()).filter(Boolean);
  const cierre = conCierre ? `<div class="he-cierre"><p>Al terminar, un toque: <b>¿Apareció lo que buscábamos?</b></p>
      <div class="he-cierre-ops" role="group" aria-label="¿Apareció?">${Object.entries(CIERRE).map(([k, l]) => `<button type="button" data-he-cierre="${k}" data-he-ses="${esc(s.sessionId)}" aria-pressed="${s.closure === k}" class="${s.closure === k ? 'activa' : ''}">${l}</button>`).join('')}</div>
      <small class="he-cierre-msg" aria-live="polite">${s.closure ? 'Guardado. Puedes cambiarlo.' : ''}</small></div>` : '';
  return `<section class="he-card" data-he="${esc(s.sessionId)}">
    <p class="he-eti">HOY ENTRENAS · ${esc(s.category)} · ${esc(hora(s.startsAt))}</p>
    <h3>${code ? `${baby ? 'Mundo' : 'Reto'}: ${esc(con?.name || code)}` : 'Sin Reto publicado'}</h3>
    ${busca ? `<p class="he-busca"><b>Buscamos:</b> ${esc(busca)}</p>` : ''}
    ${jugadas.length ? `<p class="he-jug"><b>Tu jugada:</b> ${esc(jugadas.join(' + '))}</p>` : '<p class="he-jug">Tu jugada sale en Formación, ya viene armada.</p>'}
    ${conCierre ? `<a class="he-ir" href="/formacion/">Ver mi sesión <span aria-hidden="true">›</span></a>`
      : `<div class="he-acciones"><a class="he-lista" href="/asistencia/?sesion=${encodeURIComponent(s.sessionId)}">${s.status === 'completed' ? 'Ver lista' : 'Pasar lista'}</a><a class="he-ir" href="/formacion/">Ver mi sesión <span aria-hidden="true">›</span></a></div>`}
    ${cierre}${s.closure ? '' : `<div class="he-no" data-he-no-box><button type="button" class="he-no-btn" data-he-no="${esc(s.sessionId)}">¿No se entrenó hoy?</button></div>`}</section>`;
}

// Inicio: la tarjeta va justo después del saludo, lo primero que se ve. Sin sesión hoy, nada.
export async function pintaHoyEntrenas({ rpc, ctx, puede }) {
  if (!ctx || !puede) return;
  const ancla = document.querySelector('.tos-welcome') || document.getElementById('miSemana'); if (!ancla) return;
  const { sesiones, catalogo } = await cargaHoy(rpc, ctx.organization_id);
  document.getElementById('hoyEntrenas')?.remove();
  if (!sesiones.length) return;
  const box = document.createElement('div');
  box.id = 'hoyEntrenas'; box.className = 'he-inicio';
  box.innerHTML = sesiones.map(s => htmlHoy(s, catalogo)).join('');
  if (ancla.id === 'miSemana') ancla.before(box); else ancla.after(box);
  activaNoEntreno(box, { rpc, org: ctx.organization_id });
}

/* ¿No se entrenó? (h196, 28/12/2026). Guardar la lista ya marca la sesión
   como impartida. Si no hubo entrenamiento, el profe lo dice con su motivo y
   la sesión deja de pedir lista (usa la cancelación con motivo que ya existía,
   v2_cancel_attendance_session). Falta de lista ≠ no se entrenó. */
export const MOTIVOS_NO = ['Lluvia o cancha', 'Suspensión del club', 'Partido o torneo', 'Otro motivo'];
export function activaNoEntreno(box, { rpc, org, alGuardar } = {}) {
  box.addEventListener('click', async e => {
    const abre = e.target.closest('[data-he-no]'), mot = e.target.closest('[data-he-mot]'), vuelve = e.target.closest('[data-he-no-cancela]');
    const caja = e.target.closest('[data-he-no-box]'); if (!caja) return;
    if (abre) {
      caja.dataset.ses = abre.dataset.heNo;
      caja.innerHTML = `<p class="he-no-p"><b>¿Por qué no se entrenó?</b> Ya no te pedirá lista.</p>
        <div class="he-no-ops">${MOTIVOS_NO.map(m => `<button type="button" data-he-mot="${esc(m)}">${esc(m)}</button>`).join('')}</div>
        <button type="button" class="he-no-btn" data-he-no-cancela>Sí se entrenó</button><small class="he-cierre-msg" aria-live="polite"></small>`;
      return;
    }
    if (vuelve) { caja.innerHTML = `<button type="button" class="he-no-btn" data-he-no="${esc(caja.dataset.ses)}">¿No se entrenó hoy?</button>`; return; }
    if (!mot) return;
    caja.querySelectorAll('button').forEach(x => { x.disabled = true; });
    try {
      await rpc('v2_cancel_attendance_session', { organization_id: typeof org === 'function' ? org() : org, session_id: caja.dataset.ses, reason: mot.dataset.heMot });
      const card = caja.closest('.he-card');
      card.innerHTML = `<p class="he-eti">SESIÓN DE HOY</p><h3>No se entrenó</h3><p class="he-busca">${esc(mot.dataset.heMot)}. Ya no cuenta como pendiente.</p>`;
      card.classList.add('he-cancelada');
      alGuardar?.(caja.dataset.ses);
    } catch { caja.querySelector('.he-cierre-msg').textContent = 'No se pudo guardar. Inténtalo otra vez.'; caja.querySelectorAll('button').forEach(x => { x.disabled = false; }); }
  });
}

// El cierre de un toque, para cualquier caja que pinte htmlHoy con conCierre.
export function activaCierre(box, { rpc, org, alGuardar } = {}) {
  box.addEventListener('click', async e => {
    const b = e.target.closest('[data-he-cierre]'); if (!b) return;
    const card = b.closest('.he-cierre'), msg = card.querySelector('.he-cierre-msg');
    card.querySelectorAll('button').forEach(x => { x.disabled = true; });
    try {
      await rpc('v2_close_session', { organization_id: typeof org === 'function' ? org() : org, session_id: b.dataset.heSes, closure: b.dataset.heCierre, note: null });
      card.querySelectorAll('button').forEach(x => { const on = x === b; x.classList.toggle('activa', on); x.setAttribute('aria-pressed', String(on)); });
      msg.textContent = '¡Gracias, profe! Quedó guardado.';
      b.closest('.he-card')?.querySelector('[data-he-no-box]')?.remove();
      alGuardar?.(b.dataset.heCierre);
    } catch { msg.textContent = 'No se pudo guardar. Inténtalo otra vez.'; }
    card.querySelectorAll('button').forEach(x => { x.disabled = false; });
  });
}
