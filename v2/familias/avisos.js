/* Avisar falta (h197, 28/12/2026).

   Presidencia: "que los papás se metan a la aplicación y avisen la falta,
   y que eso no les merme la beca. Que salga Tano y te pregunte".
     - Sólo se avisa cuando NO va (decisión del 28/12/2026).
     - Hasta 2 horas antes de que empiece.
     - Enfermedad, lesión, escuela o familiar: falta justificada (no baja la
       beca). "Otro": falta normal.
   La regla vive en la base (private.portal_avisar_falta); aquí sólo se pinta. */
import { mensajeDeError, primerNombre } from '/v2/familias/ficha.js';

export const MOTIVOS = [
  { k: 'enfermedad', t: 'Está enfermo' },
  { k: 'lesion', t: 'Lesión' },
  { k: 'escuela', t: 'Escuela' },
  { k: 'familiar', t: 'Asunto familiar' },
  { k: 'otro', t: 'Otro' }
];
const NOTA = 200;
export const justifica = m => ['enfermedad', 'lesion', 'escuela', 'familiar'].includes(m);
export const motivoTexto = m => MOTIVOS.find(x => x.k === m)?.t || 'Otro';

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const TZ = 'America/Mexico_City';
const dia = d => new Date(d).toLocaleDateString('es-MX', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });

/* "Hoy", "Mañana" o "Martes 30 dic", y la hora: "5:00 pm". */
export function cuando(iso, ahora = new Date()) {
  const d = new Date(iso);
  const hoy = dia(ahora), man = dia(new Date(ahora.getTime() + 864e5));
  const hora = d.toLocaleTimeString('es-MX', { timeZone: TZ, hour: 'numeric', minute: '2-digit', hour12: true }).replace(/\s?([ap])\.?\s?m\.?/i, ' $1m');
  let fecha = dia(d) === hoy ? 'Hoy' : dia(d) === man ? 'Mañana' : d.toLocaleDateString('es-MX', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short' }).replace('.', '');
  fecha = fecha.charAt(0).toUpperCase() + fecha.slice(1);
  return { fecha, hora, texto: `${fecha}, ${hora}` };
}

/* Inicio: Tano pregunta por el entrenamiento que viene de cada hijo. */
export function entrenosInicioHtml(players = [], proximos = {}, ahora = new Date()) {
  const filas = [];
  for (const p of players) {
    const lista = (proximos[p.id] || []).slice(0, 3);
    lista.forEach((s, i) => filas.push({ p, s, primero: i === 0 }));
  }
  if (!filas.length) return '';
  filas.sort((a, b) => new Date(a.s.inicia) - new Date(b.s.inicia));
  const hoy = filas.find(f => cuando(f.s.inicia, ahora).fecha === 'Hoy' && !f.s.aviso && f.s.puedeAvisar);
  const pregunta = hoy ? `¿${esc(primerNombre(hoy.p.first_name))} va hoy a entrenar?` : 'Tus próximos entrenamientos';
  return `<section class="fam-card fam-entreno-card" id="famEntrenos" aria-label="Próximos entrenamientos">
      <div class="fam-entreno-tano">
        <img src="/brand/tano/tano-cabeza.webp" alt="" width="64" height="64" loading="lazy" decoding="async">
        <p class="fam-entreno-globo"><strong>${pregunta}</strong><span>Si no puede venir, avísale a su profe aquí. Hasta 2 horas antes.</span></p>
      </div>
      <ul class="fam-entreno-lista">${filas.map(({ p, s }) => filaEntreno(p, s, ahora, players.length > 1)).join('')}</ul>
    </section>`;
}

function filaEntreno(p, s, ahora, varios) {
  const c = cuando(s.inicia, ahora), a = s.aviso;
  const quien = varios ? `${esc(primerNombre(p.first_name))} · ` : '';
  const sub = `${quien}${esc(s.categoria || s.titulo || 'Entrenamiento')}${s.lugar ? ` · ${esc(s.lugar)}` : ''}`;
  let lado;
  if (a) {
    lado = `<span class="fam-entreno-estado ${a.justifica ? 'just' : 'falta'}">${a.justifica ? 'Falta justificada' : 'Falta avisada'}</span>
      ${s.puedeAvisar ? `<button type="button" class="fam-entreno-link" data-aviso-abrir="${esc(p.id)}" data-sesion="${esc(s.sessionId)}">Cambiar</button>` : ''}`;
  } else if (s.puedeAvisar) {
    lado = `<button type="button" class="fam-accion fam-entreno-btn" data-aviso-abrir="${esc(p.id)}" data-sesion="${esc(s.sessionId)}">Avisar falta</button>`;
  } else {
    lado = '<span class="fam-entreno-estado cerrado">Escríbele a su profe</span>';
  }
  return `<li class="fam-entreno-fila${a ? ' con-aviso' : ''}">
      <span class="fam-entreno-dia"><b>${esc(c.fecha)}</b><small>${esc(c.hora)}</small></span>
      <span class="fam-entreno-txt"><strong>${esc(s.titulo || 'Entrenamiento')}</strong><small>${sub}${a ? ` · ${esc(motivoTexto(a.motivo))}` : ''}</small></span>
      <span class="fam-entreno-lado">${lado}</span>
    </li>`;
}

/* La hoja para avisar (o cambiar / quitar el aviso). */
export function abreAvisarFalta({ player, sesion, rpc, alCerrar }) {
  const nombre = primerNombre(player.first_name);
  const st = { motivo: sesion.aviso?.motivo || null, nota: sesion.aviso?.nota || '', guardando: false, error: '', listo: null, cambio: false };
  document.getElementById('famAviso')?.remove();
  const box = document.createElement('div');
  box.id = 'famAviso'; box.className = 'modal-backdrop fam-mision-fondo fam-ficha-fondo';
  box.innerHTML = '<div class="fam-mision fam-ficha-ventana fam-aviso" role="dialog" aria-modal="true" aria-labelledby="famAvisoT"></div>';
  document.body.appendChild(box); document.body.classList.add('fam-sin-scroll');
  const card = box.firstElementChild;
  const cerrar = () => { box.remove(); document.body.classList.remove('fam-sin-scroll'); alCerrar?.(st.cambio, st.listo); };
  box.addEventListener('keydown', e => { if (e.key === 'Escape') cerrar(); });
  box.addEventListener('click', e => { if (e.target === box) cerrar(); });
  const c = cuando(sesion.inicia);

  function pinta() {
    const cab = `<div class="ventana-cabeza fam-mision-cabeza"><span class="fam-mision-num">Avisar falta</span>
      <button type="button" class="ventana-cerrar fam-mision-x" data-a="cerrar" aria-label="Cerrar">✕</button></div>`;
    if (st.listo) {
      const quitado = st.listo === 'quitado';
      card.innerHTML = `${cab}<div class="fam-ficha-listo">
          <img src="/brand/tano/tano-abrazo-chico.webp" alt="" width="112" height="112" decoding="async">
          <h2 id="famAvisoT">${quitado ? `¡Listo! ${esc(nombre)} sí va` : 'Su profe ya lo sabe'}</h2>
          <p class="fam-mision-p">${quitado ? 'Quitamos el aviso. Lo esperamos en la cancha.'
            : justifica(st.motivo) ? 'Cuenta como falta justificada: no afecta su beca.' : 'Cuenta como falta. Si es por salud, escuela o familia, cambia el motivo.'}</p>
          <div class="fam-mision-acciones"><button type="button" class="fam-mision-btn" data-a="cerrar">Listo</button></div></div>`;
      card.querySelector('.fam-mision-btn')?.focus();
      return;
    }
    const just = st.motivo ? justifica(st.motivo) : null;
    card.innerHTML = `${cab}<div class="fam-ficha-cuerpo fam-aviso-cuerpo">
        <p class="fam-mision-kicker">${esc(c.texto)} · ${esc(sesion.categoria || sesion.titulo || 'Entrenamiento')}</p>
        <h2 id="famAvisoT">¿Por qué no va ${esc(nombre)}?</h2>
        <div class="fam-aviso-motivos" role="radiogroup" aria-label="Motivo">
          ${MOTIVOS.map(m => `<button type="button" class="fam-ficha-op" role="radio" aria-checked="${st.motivo === m.k}" aria-pressed="${st.motivo === m.k}" data-motivo="${m.k}">${esc(m.t)}</button>`).join('')}
        </div>
        ${just === null ? '' : `<p class="fam-aviso-efecto ${just ? 'just' : 'falta'}">${just ? 'Cuenta como falta justificada: no afecta su beca.' : 'Cuenta como falta normal.'}</p>`}
        <label class="fam-ficha-campo"><span>Un mensaje para su profe <em>(opcional)</em></span>
          <textarea name="nota" rows="2" maxlength="${NOTA}" placeholder="Ejemplo: tiene fiebre desde ayer">${esc(st.nota)}</textarea></label>
        ${st.error ? `<p class="fam-ficha-error" role="alert">${esc(st.error)}</p>` : ''}
        <div class="fam-mision-acciones">
          <button type="button" class="fam-mision-btn" data-a="avisar"${st.motivo && !st.guardando ? '' : ' disabled'}>${st.guardando ? 'Avisando…' : sesion.aviso ? 'Guardar cambio' : 'Avisar a su profe'}</button>
          ${sesion.aviso ? `<button type="button" class="fam-mision-btn2 fam-mision-luego" data-a="quitar"${st.guardando ? ' disabled' : ''}>Ya sí va: quitar aviso</button>` : ''}
        </div>
        <p class="fam-aviso-pie">Puedes cambiarlo hasta 2 horas antes del entrenamiento.</p>
      </div>`;
  }

  async function guarda(quitar) {
    if (st.guardando) return;
    st.nota = card.querySelector('[name="nota"]')?.value ?? st.nota;
    if (!quitar && !st.motivo) { st.error = 'Elige el motivo.'; return pinta(); }
    st.guardando = true; st.error = ''; pinta();
    try {
      const r = quitar
        ? await rpc('v2_portal_quitar_aviso', { player_id: player.id, session_id: sesion.sessionId })
        : await rpc('v2_portal_avisar_falta', { player_id: player.id, session_id: sesion.sessionId, motivo: st.motivo, nota: st.nota.trim() || null });
      st.cambio = r || true; st.listo = quitar ? 'quitado' : 'avisado';
    } catch (e) { st.error = mensajeDeError(e).replace('Tu respuesta no se guardó', 'El aviso no se mandó'); }
    st.guardando = false; pinta();
  }

  card.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    if (b.dataset.a === 'cerrar') return cerrar();
    if (b.dataset.motivo) { st.nota = card.querySelector('[name="nota"]')?.value ?? st.nota; st.motivo = b.dataset.motivo; st.error = ''; pinta(); card.querySelector(`[data-motivo="${st.motivo}"]`)?.focus(); return; }
    if (b.dataset.a === 'avisar') return guarda(false);
    if (b.dataset.a === 'quitar') return guarda(true);
  });
  pinta();
  card.querySelector('[data-motivo]')?.focus();
}
