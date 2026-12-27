/* Completa la ficha de tu Tanner (h180, 27/12/2026).

   Presidencia: "al entrar deben ver qué datos le faltan a su hijo y llenarlos
   ahí mismo, fácil y rápido desde el celular".
     - Una pregunta a la vez, botones grandes y el avance a la vista.
     - Sólo se pregunta lo que falta: primero salud, luego escuela y dirección.
     - Cada respuesta se guarda al tocar Guardar: si se sale a la mitad no
       pierde nada, y lo que iba escribiendo se queda en el celular.
     - Nombre, fecha de nacimiento y categoría no se cambian aquí: se piden y
       el club los aprueba.
   La regla vive en la base (private.portal_ficha_*); aquí sólo se pinta. */

export const SANGRE = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'];
export const PREGUNTAS = ['alergias', 'sangre', 'emergencia', 'escuela', 'direccion'];
const GRUPO = { alergias: 'Salud', sangre: 'Salud', emergencia: 'Emergencia', escuela: 'Escuela', direccion: 'Domicilio' };
const LARGO = { alergias: 500, emergenciaNombre: 120, escuela: 160, direccion: 300, nota: 300 };

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const primerNombre = n => String(n || '').trim().split(/\s+/)[0] || 'tu Tanner';

// Lo que falta, en el orden de la base (nunca se inventa uno que no conozca).
export function faltanDe(ficha) {
  return (ficha?.faltan || []).filter(c => PREGUNTAS.includes(c));
}
export function avisoFicha(ficha, nombre) {
  const n = faltanDe(ficha).length;
  if (!n) return '';
  return `Te ${n === 1 ? 'falta 1 dato' : `faltan ${n} datos`} de ${primerNombre(nombre)}`;
}

/* Teléfono: 10 dígitos. Acepta +52, espacios y guiones (como lo escribe la
   gente). Mismo criterio que private.ficha_telefono. */
export function telefonoFicha(t) {
  let d = String(t || '').replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('52')) d = d.slice(2);
  else if (d.length === 13 && d.startsWith('521')) d = d.slice(3);
  if (!d) return { ok: false, error: 'Escribe su teléfono' };
  if (d.length !== 10) return { ok: false, error: `El teléfono debe tener 10 dígitos (llevas ${d.length})` };
  return { ok: true, tel: d };
}
export const telefonoBonito = t => { const d = String(t || '').replace(/\D/g, '').slice(-10); return d.length === 10 ? `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}` : String(t || ''); };

// Sin señal: el error de red no trae mensaje útil para un papá.
export function mensajeDeError(e) {
  const m = String(e?.message || e || '');
  if (!navigator.onLine || /failed to fetch|network|load failed|timeout/i.test(m)) return 'Sin señal. Tu respuesta no se guardó: inténtalo otra vez.';
  if (/not authorized/i.test(m)) return 'No pudimos guardar. Vuelve a entrar al portal.';
  return m.replace(/^.*?:\s*/, '') || 'No se pudo guardar. Inténtalo otra vez.';
}

/* Lo que ya tiene un hermano y se puede reusar (contacto y dirección). */
export function reusoDeHermanos(campo, playerId, fichas = {}, nombres = {}) {
  const out = [], vistos = new Set();
  for (const [id, f] of Object.entries(fichas)) {
    if (String(id) === String(playerId) || !f?.datos) continue;
    const d = f.datos;
    if (campo === 'emergencia' && d.emergenciaNombre && d.emergenciaTelefono) {
      const k = `${d.emergenciaNombre}|${String(d.emergenciaTelefono).replace(/\D/g, '').slice(-10)}`;
      if (!vistos.has(k)) { vistos.add(k); out.push({ de: primerNombre(nombres[id]), nombre: d.emergenciaNombre, telefono: d.emergenciaTelefono }); }
    }
    if (campo === 'direccion' && d.direccion && !vistos.has(d.direccion)) {
      vistos.add(d.direccion); out.push({ de: primerNombre(nombres[id]), texto: d.direccion });
    }
  }
  return out;
}

/* Lo que va escribiendo se guarda en el celular hasta que el servidor lo
   recibe (salirse a la mitad no borra nada). */
const llaveBorrador = (id, campo) => `tanner.ficha.${id}.${campo}`;
export function leeBorrador(id, campo) { try { return JSON.parse(localStorage.getItem(llaveBorrador(id, campo)) || 'null'); } catch (_) { return null; } }
function guardaBorrador(id, campo, v) { try { localStorage.setItem(llaveBorrador(id, campo), JSON.stringify(v)); } catch (_) { /* modo privado */ } }
function borraBorrador(id, campo) { try { localStorage.removeItem(llaveBorrador(id, campo)); } catch (_) { /* modo privado */ } }

const fechaBonita = iso => {
  if (!iso) return '';
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number);
  if (!y) return String(iso);
  return new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(Date.UTC(y, m - 1, d));
};
const CAMPO_CORREGIR = { nombre: 'Nombre', fecha_nacimiento: 'Fecha de nacimiento', categoria: 'Categoría' };

/* ---------- La ventana ----------
   opts: { player, fichas (por id), nombres (por id), rpc, alCerrar(cambio), siguiente(id) } */
export function abreFicha(opts) {
  const { player, rpc } = opts;
  const id = String(player.id), nombre = primerNombre(player.first_name || opts.nombres?.[id]);
  let ficha = opts.fichas[id];
  const total = faltanDe(ficha).length;
  // Pasos: aviso de privacidad si falta, lo que falta y el resumen.
  const st = { paso: null, cola: [], hechos: 0, total, guardando: false, error: '', editando: null, corrigiendo: null, alergiaSi: false, cambio: false, enviado: '' };
  const armaCola = () => { st.cola = [...(ficha?.privacidad?.aceptada ? [] : ['privacidad']), ...faltanDe(ficha), 'resumen']; };
  armaCola(); st.paso = st.cola[0];

  document.getElementById('famFicha')?.remove();
  const box = document.createElement('div');
  box.id = 'famFicha'; box.className = 'modal-backdrop fam-mision-fondo fam-ficha-fondo';
  box.innerHTML = '<div class="fam-mision fam-ficha-ventana" role="dialog" aria-modal="true" aria-labelledby="famFichaT"></div>';
  document.body.appendChild(box); document.body.classList.add('fam-sin-scroll');
  const card = box.firstElementChild;
  const cerrar = () => { box.remove(); document.body.classList.remove('fam-sin-scroll'); opts.alCerrar?.(st.cambio); };
  box.addEventListener('keydown', e => { if (e.key === 'Escape') cerrar(); });

  const avance = () => {
    if (st.paso === 'privacidad') return 'Antes de empezar';
    if (st.paso === 'resumen' || st.paso === 'listo' || st.editando || st.corrigiendo) return st.paso === 'listo' ? 'Ficha completa' : 'Revisa y confirma';
    return `Dato ${Math.min(st.hechos + 1, st.total)} de ${st.total}`;
  };
  const pct = () => st.paso === 'resumen' || st.paso === 'listo' ? 100 : st.total ? Math.round(st.hechos * 100 / st.total) : 0;

  const cabeza = () => `<div class="ventana-cabeza fam-mision-cabeza"><span class="fam-mision-num">${esc(avance())}</span>
      <button type="button" class="ventana-cerrar fam-mision-x" data-f="cerrar" aria-label="Salir. Lo que ya contestaste queda guardado">✕</button></div>
    <div class="fam-mision-barra" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct()}"><i style="width:${pct()}%"></i></div>`;
  const errorHtml = () => st.error ? `<p class="fam-ficha-error" role="alert">${esc(st.error)}</p>` : '';
  const atras = () => (st.editando ? '<button type="button" class="fam-mision-btn2 fam-mision-luego" data-f="volver">Volver al resumen</button>' : '');

  function cuerpoDe(paso) {
    const d = ficha?.datos || {};
    const borr = leeBorrador(id, paso) || {};
    if (paso === 'privacidad') {
      const pv = ficha?.privacidad || {};
      return `<p class="fam-mision-kicker">Ficha de ${esc(nombre)}</p>
        <h2 id="famFichaT">Sus datos, sólo para cuidarlo</h2>
        <p class="fam-mision-p">Te vamos a preguntar alergias, tipo de sangre, a quién llamar en una emergencia, su escuela y su dirección. Sólo los ve el personal del club que lo necesita, y nunca se publican.</p>
        <details class="fam-mision-completo"><summary>Leer el ${esc(pv.titulo || 'Aviso de privacidad')}</summary><div class="fam-mision-texto" tabindex="0">${esc(pv.texto || '')}</div></details>
        ${errorHtml()}
        <div class="fam-mision-acciones"><button type="button" class="fam-mision-btn" data-f="privacidad">Acepto el aviso de privacidad</button></div>`;
    }
    if (paso === 'alergias') {
      const abierto = st.alergiaSi || !!borr.texto || (d.alergias && d.alergias !== 'Ninguna');
      return `<p class="fam-mision-kicker">${GRUPO[paso]} · ${esc(nombre)}</p>
        <h2 id="famFichaT">¿${esc(nombre)} tiene alguna alergia?</h2>
        <p class="fam-mision-p fam-mision-chico">A medicinas, alimentos, picaduras o algo que debamos saber para cuidarlo en la cancha.</p>
        <div class="fam-mision-2">
          <button type="button" class="fam-ficha-op" data-f="sin-alergia" aria-pressed="${d.alergias === 'Ninguna' && !abierto}">No tiene</button>
          <button type="button" class="fam-ficha-op" data-f="con-alergia" aria-pressed="${abierto}">Sí tiene</button>
        </div>
        ${abierto ? `<label class="fam-ficha-campo"><span>¿A qué es alérgico?</span>
          <textarea name="texto" rows="3" maxlength="${LARGO.alergias}" placeholder="Ejemplo: penicilina y nueces" data-borrador>${esc(borr.texto ?? (d.alergias !== 'Ninguna' ? d.alergias || '' : ''))}</textarea></label>
          ${errorHtml()}<div class="fam-mision-acciones"><button type="button" class="fam-mision-btn" data-f="guardar">Guardar y seguir</button>${atras()}</div>`
          : `${errorHtml()}${st.editando ? `<div class="fam-mision-acciones">${atras()}</div>` : ''}`}`;
    }
    if (paso === 'sangre') {
      return `<p class="fam-mision-kicker">${GRUPO[paso]} · ${esc(nombre)}</p>
        <h2 id="famFichaT">¿Cuál es su tipo de sangre?</h2>
        <div class="fam-ficha-sangre" role="group" aria-label="Tipo de sangre">${SANGRE.map(t => `<button type="button" class="fam-ficha-op" data-f="sangre" data-v="${t}" aria-pressed="${d.sangre === t}">${t}</button>`).join('')}</div>
        <button type="button" class="fam-ficha-op fam-ficha-nose" data-f="sangre-nose" aria-pressed="${!!d.sangreNoSabe && !d.sangre}">No sé</button>
        <p class="fam-mision-p fam-mision-chico">Si no lo sabes no pasa nada: ya no te lo volvemos a preguntar, y lo puedes agregar después.</p>
        ${errorHtml()}${st.editando ? `<div class="fam-mision-acciones">${atras()}</div>` : ''}`;
    }
    if (paso === 'emergencia') {
      const reuso = reusoDeHermanos('emergencia', id, opts.fichas, opts.nombres);
      return `<p class="fam-mision-kicker">${GRUPO[paso]} · ${esc(nombre)}</p>
        <h2 id="famFichaT">¿A quién llamamos si no te localizamos?</h2>
        ${reuso.map((r, i) => `<button type="button" class="fam-ficha-reuso" data-f="reuso-emergencia" data-i="${i}"><b>Usar el mismo de ${esc(r.de)}</b><small>${esc(r.nombre)} · ${esc(telefonoBonito(r.telefono))}</small></button>`).join('')}
        <label class="fam-ficha-campo"><span>Nombre</span><input name="nombre" autocomplete="name" maxlength="${LARGO.emergenciaNombre}" placeholder="Ejemplo: Lupita García (tía)" value="${esc(borr.nombre ?? d.emergenciaNombre ?? '')}" data-borrador></label>
        <label class="fam-ficha-campo"><span>Teléfono a 10 dígitos</span><input name="telefono" type="tel" inputmode="tel" autocomplete="tel" maxlength="20" placeholder="477 123 4567" value="${esc(borr.telefono ?? (d.emergenciaTelefono ? telefonoBonito(d.emergenciaTelefono) : ''))}" data-borrador></label>
        ${errorHtml()}
        <div class="fam-mision-acciones"><button type="button" class="fam-mision-btn" data-f="guardar">Guardar y seguir</button>${atras()}</div>`;
    }
    if (paso === 'escuela') {
      return `<p class="fam-mision-kicker">${GRUPO[paso]} · ${esc(nombre)}</p>
        <h2 id="famFichaT">¿En qué escuela estudia?</h2>
        <label class="fam-ficha-campo"><span>Escuela</span><input name="texto" maxlength="${LARGO.escuela}" autocomplete="off" placeholder="Nombre de la escuela" value="${esc(borr.texto ?? d.escuela ?? '')}" data-borrador></label>
        ${errorHtml()}
        <div class="fam-mision-acciones"><button type="button" class="fam-mision-btn" data-f="guardar">Guardar y seguir</button>${atras()}</div>`;
    }
    if (paso === 'direccion') {
      const reuso = reusoDeHermanos('direccion', id, opts.fichas, opts.nombres);
      return `<p class="fam-mision-kicker">${GRUPO[paso]} · ${esc(nombre)}</p>
        <h2 id="famFichaT">¿Dónde vive?</h2>
        ${reuso.map((r, i) => `<button type="button" class="fam-ficha-reuso" data-f="reuso-direccion" data-i="${i}"><b>La misma que ${esc(r.de)}</b><small>${esc(r.texto)}</small></button>`).join('')}
        <label class="fam-ficha-campo"><span>Calle, número y colonia</span><textarea name="texto" rows="3" maxlength="${LARGO.direccion}" autocomplete="street-address" placeholder="Ejemplo: Españita 1305, Bugambilias" data-borrador>${esc(borr.texto ?? d.direccion ?? '')}</textarea></label>
        ${errorHtml()}
        <div class="fam-mision-acciones"><button type="button" class="fam-mision-btn" data-f="guardar">Guardar y seguir</button>${atras()}</div>`;
    }
    if (paso === 'resumen') return resumenHtml(d);
    if (paso === 'listo') {
      const otro = opts.siguiente?.(id);
      return `<div class="fam-ficha-listo">
          <span class="fam-ficha-check" aria-hidden="true"><svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="24"/><path d="M15 27l7 7 15-16"/></svg></span>
          <h2 id="famFichaT">La ficha de ${esc(nombre)} está completa</h2>
          <p class="fam-mision-p">Gracias. Si algo cambia, la actualizas en Cuenta, Trámites.</p>
        </div>
        <div class="fam-mision-acciones">
          ${otro ? `<button type="button" class="fam-mision-btn" data-f="otro" data-id="${esc(otro.id)}">Seguir con ${esc(primerNombre(otro.nombre))}</button>` : ''}
          <button type="button" class="${otro ? 'fam-mision-btn2' : 'fam-mision-btn'}" data-f="cerrar">Listo</button>
        </div>`;
    }
    return '';
  }

  function resumenHtml(d) {
    const pend = new Map((ficha?.solicitudes || []).map(s => [s.campo, s]));
    const fila = (titulo, valor, accion, vacio = 'Falta') => `<li><span><small>${titulo}</small><b>${valor ? esc(valor) : `<em>${vacio}</em>`}</b></span>${accion}</li>`;
    const corrige = campo => pend.has(campo) ? '<i class="fam-ficha-revision">En revisión</i>'
      : `<button type="button" class="fam-ficha-link" data-f="corregir" data-c="${campo}" aria-label="Pedir corregir ${CAMPO_CORREGIR[campo]}">¿Está mal?</button>`;
    const cambia = (paso, que) => `<button type="button" class="fam-ficha-link" data-f="editar" data-c="${paso}" aria-label="Cambiar ${que}">Cambiar</button>`;
    const sangre = d.sangre || (d.sangreNoSabe ? 'No lo sabemos' : '');
    const contacto = d.emergenciaNombre ? `${d.emergenciaNombre}${d.emergenciaTelefono ? ` · ${telefonoBonito(d.emergenciaTelefono)}` : ''}` : '';
    const faltan = faltanDe(ficha).length;
    return `<p class="fam-mision-kicker">Ficha de ${esc(nombre)}</p>
      <h2 id="famFichaT">¿Todo está bien?</h2>
      ${st.enviado ? `<p class="fam-ficha-ok" role="status">${esc(st.enviado)}</p>` : ''}
      <ul class="fam-ficha-resumen">
        ${fila('Nombre', [d.nombre, d.apellidos].filter(Boolean).join(' '), corrige('nombre'))}
        ${fila('Fecha de nacimiento', fechaBonita(d.fechaNacimiento), corrige('fecha_nacimiento'))}
        ${fila('Categoría', d.categoria, corrige('categoria'))}
        ${fila('Escuela', d.escuela, cambia('escuela', 'escuela'))}
        ${fila('Dirección', d.direccion, cambia('direccion', 'dirección'))}
        ${fila('Contacto de emergencia', contacto, cambia('emergencia', 'contacto de emergencia'))}
        ${fila('Alergias', d.alergias === 'Ninguna' ? 'No tiene' : d.alergias, cambia('alergias', 'alergias'))}
        ${fila('Tipo de sangre', sangre, cambia('sangre', 'tipo de sangre'))}
      </ul>
      ${errorHtml()}
      <div class="fam-mision-acciones">${faltan
        ? `<button type="button" class="fam-mision-btn" data-f="seguir">Completar lo que falta</button>`
        : `<button type="button" class="fam-mision-btn" data-f="confirmar">Todo está bien</button>`}
        <button type="button" class="fam-mision-btn2 fam-mision-luego" data-f="cerrar">Lo reviso después</button></div>`;
  }

  function corregirHtml(campo) {
    const d = ficha?.datos || {};
    const entrada = campo === 'nombre'
      ? `<label class="fam-ficha-campo"><span>Nombre(s)</span><input name="nombre" maxlength="80" autocomplete="off" value="${esc(d.nombre || '')}"></label>
         <label class="fam-ficha-campo"><span>Apellidos</span><input name="apellidos" maxlength="80" autocomplete="off" value="${esc(d.apellidos || '')}"></label>`
      : campo === 'fecha_nacimiento'
        ? `<label class="fam-ficha-campo"><span>Fecha correcta</span><input name="fecha" type="date" value="${esc(String(d.fechaNacimiento || '').slice(0, 10))}"></label>`
        : `<label class="fam-ficha-campo"><span>¿En qué categoría debería estar?</span><input name="categoria" maxlength="60" autocomplete="off" placeholder="Ejemplo: T10"></label>`;
    return `<p class="fam-mision-kicker">Corregir · ${esc(nombre)}</p>
      <h2 id="famFichaT">${CAMPO_CORREGIR[campo]}</h2>
      <p class="fam-mision-p fam-mision-chico">Este dato lo cambia el club. Mándanos cómo debe quedar y te avisamos cuando esté.</p>
      ${entrada}
      <label class="fam-ficha-campo"><span>Algo más que debamos saber (opcional)</span><textarea name="nota" rows="2" maxlength="${LARGO.nota}"></textarea></label>
      ${errorHtml()}
      <div class="fam-mision-acciones"><button type="button" class="fam-mision-btn" data-f="mandar">Mandar al club</button>
        <button type="button" class="fam-mision-btn2 fam-mision-luego" data-f="volver">Volver al resumen</button></div>`;
  }

  function pinta() {
    const paso = st.corrigiendo ? 'corregir' : st.paso;
    card.innerHTML = `${cabeza()}<div class="fam-mision-cuerpo fam-ficha-cuerpo" data-paso="${esc(paso)}">${st.corrigiendo ? corregirHtml(st.corrigiendo) : cuerpoDe(st.paso)}</div>`;
    card.querySelectorAll('[data-borrador]').forEach(el => el.addEventListener('input', () => {
      const v = {}; card.querySelectorAll('[data-borrador]').forEach(x => { v[x.name] = x.value; });
      guardaBorrador(id, st.paso, v);
      if (st.error) { st.error = ''; card.querySelector('.fam-ficha-error')?.remove(); }
    }));
    const primero = card.querySelector('textarea,input') || card.querySelector('[data-f]:not([data-f="cerrar"])');
    setTimeout(() => primero?.focus({ preventScroll: true }), 30);
  }

  const valor = n => card.querySelector(`[name="${n}"]`)?.value ?? '';
  const avanza = () => {
    st.error = ''; st.alergiaSi = false;
    if (st.editando) { st.editando = null; st.paso = 'resumen'; return pinta(); }
    const pendientes = faltanDe(ficha);
    const sig = st.cola.slice(st.cola.indexOf(st.paso) + 1).find(p => p === 'resumen' || pendientes.includes(p));
    st.paso = sig || 'resumen'; pinta();
  };

  async function guarda(campo, v) {
    if (st.guardando) return;            // doble toque
    st.guardando = true; st.error = '';
    card.querySelectorAll('button').forEach(b => { b.disabled = true; });
    const btn = card.querySelector('[data-f="guardar"]'); if (btn) btn.textContent = 'Guardando…';
    try {
      ficha = await rpc('v2_portal_ficha_guardar', { player_id: id, campo, valor: v });
      opts.fichas[id] = ficha; st.cambio = true; borraBorrador(id, campo);
      if (!st.editando) st.hechos++;
      avanza();
    } catch (e) {
      st.error = mensajeDeError(e); pinta();
    } finally { st.guardando = false; }
  }

  card.addEventListener('click', async e => {
    const b = e.target.closest('[data-f]'); if (!b || b.disabled) return;
    const f = b.dataset.f;
    if (f === 'cerrar') return cerrar();
    if (f === 'privacidad') {
      if (st.guardando) return; st.guardando = true; b.disabled = true;
      try {
        await rpc('v2_portal_accept_consent', { player_id: id, code: ficha?.privacidad?.code || 'privacidad' });
        ficha = { ...ficha, privacidad: { ...(ficha?.privacidad || {}), aceptada: true } }; opts.fichas[id] = ficha; st.cambio = true;
        st.error = ''; st.paso = st.cola[1] || 'resumen'; pinta();
      } catch (err) { st.error = mensajeDeError(err); pinta(); } finally { st.guardando = false; }
      return;
    }
    if (f === 'sin-alergia') return guarda('alergias', { ninguna: true });
    if (f === 'con-alergia') { st.alergiaSi = true; return pinta(); }
    if (f === 'sangre') return guarda('sangre', { tipo: b.dataset.v });
    if (f === 'sangre-nose') return guarda('sangre', { noSabe: true });
    if (f === 'reuso-emergencia') { const r = reusoDeHermanos('emergencia', id, opts.fichas, opts.nombres)[Number(b.dataset.i)]; return r && guarda('emergencia', { nombre: r.nombre, telefono: r.telefono }); }
    if (f === 'reuso-direccion') { const r = reusoDeHermanos('direccion', id, opts.fichas, opts.nombres)[Number(b.dataset.i)]; return r && guarda('direccion', { texto: r.texto }); }
    if (f === 'guardar') {
      const p = st.paso;
      if (p === 'alergias') { const t = valor('texto').trim(); if (!t) { st.error = 'Escribe a qué es alérgico, o toca "No tiene".'; return pinta(); } return guarda('alergias', { texto: t }); }
      if (p === 'emergencia') {
        const n = valor('nombre').trim(), t = telefonoFicha(valor('telefono'));
        if (!n) { st.error = 'Escribe el nombre de la persona.'; return pinta(); }
        if (!t.ok) { st.error = t.error; return pinta(); }
        return guarda('emergencia', { nombre: n, telefono: t.tel });
      }
      const t = valor('texto').trim();
      if (!t) { st.error = p === 'escuela' ? 'Escribe el nombre de su escuela.' : 'Escribe la dirección.'; return pinta(); }
      return guarda(p, { texto: t });
    }
    if (f === 'editar') { st.editando = b.dataset.c; st.paso = b.dataset.c; st.enviado = ''; st.error = ''; return pinta(); }
    if (f === 'volver') { st.editando = null; st.corrigiendo = null; st.error = ''; st.paso = 'resumen'; return pinta(); }
    if (f === 'seguir') { st.paso = faltanDe(ficha)[0] || 'resumen'; return pinta(); }
    if (f === 'corregir') { st.corrigiendo = b.dataset.c; st.error = ''; st.enviado = ''; return pinta(); }
    if (f === 'mandar') {
      if (st.guardando) return;
      const campo = st.corrigiendo;
      const pedido = campo === 'nombre' ? { nombre: valor('nombre').trim(), apellidos: valor('apellidos').trim() }
        : campo === 'fecha_nacimiento' ? { fecha: valor('fecha') } : { categoria: valor('categoria').trim() };
      if (Object.values(pedido).some(x => !x)) { st.error = 'Escribe cómo debe quedar.'; return pinta(); }
      st.guardando = true; b.disabled = true; b.textContent = 'Mandando…';
      try {
        ficha = await rpc('v2_portal_ficha_pedir_cambio', { player_id: id, campo, pedido, nota: valor('nota').trim() || null });
        opts.fichas[id] = ficha; st.cambio = true;
        st.corrigiendo = null; st.error = ''; st.enviado = 'Listo, se lo mandamos al club. Te avisamos cuando quede.'; st.paso = 'resumen'; pinta();
      } catch (err) { st.error = mensajeDeError(err); pinta(); } finally { st.guardando = false; }
      return;
    }
    if (f === 'confirmar') {
      if (st.guardando) return; st.guardando = true; b.disabled = true;
      try {
        ficha = await rpc('v2_portal_ficha_confirmar', { player_id: id });
        opts.fichas[id] = ficha; st.cambio = true; st.paso = 'listo'; st.error = ''; pinta();
      } catch (err) { st.error = mensajeDeError(err); pinta(); } finally { st.guardando = false; }
      return;
    }
    if (f === 'otro') { const otro = b.dataset.id; box.remove(); document.body.classList.remove('fam-sin-scroll'); opts.alCerrar?.(st.cambio, otro); }
  });

  // Si ya no falta nada, se abre directo en el resumen.
  if (!faltanDe(ficha).length && ficha?.privacidad?.aceptada) st.paso = 'resumen';
  pinta();
  return { cerrar };
}

/* La tarjeta de Inicio: un renglón por hijo al que le falta algo. */
export function fichasInicioHtml(players = [], fichas = {}) {
  const filas = players.map(p => ({ p, f: fichas[p.id] })).filter(x => x.f && faltanDe(x.f).length);
  if (!filas.length) return '';
  return `<section class="fam-card fam-ficha-card" id="famFichaInicio" aria-label="Completa la ficha de tu Tanner">
      <div class="fam-card-head"><h2>Completa su ficha</h2><span>2 minutos</span></div>
      <p class="fam-muted fam-ficha-por-que">Para cuidarlo en la cancha: salud, a quién llamar y su escuela.</p>
      ${filas.map(({ p, f }) => {
        const n = faltanDe(f).length, hechos = PREGUNTAS.length - n;
        return `<div class="fam-ficha-fila"><span class="fam-ficha-anillo" style="--p:${Math.round(hechos * 100 / PREGUNTAS.length)}" aria-hidden="true"></span>
          <span class="fam-ficha-txt"><strong>${esc(avisoFicha(f, p.first_name))}</strong><small>${f.empezada ? 'Vas a la mitad: sigue donde te quedaste' : `${esc(primerNombre(p.first_name))} · ${n === 1 ? 'una pregunta' : `${n} preguntas`}`}</small></span>
          <button type="button" class="fam-accion fam-accion-main fam-ficha-cta" data-ficha-abrir="${esc(p.id)}">${f.empezada ? 'Seguir' : 'Completar'}</button></div>`;
      }).join('')}
    </section>`;
}

/* En Cuenta › Trámites: la ficha siempre está, completa o no, para editarla. */
export function fichaTramiteHtml(p, ficha) {
  if (!ficha) return '';
  const n = faltanDe(ficha).length, pend = (ficha.solicitudes || []).length;
  return `<section class="fam-card fam-ficha-tramite" id="famFicha">
      <div class="fam-card-head"><h2>Ficha de ${esc(primerNombre(p.first_name))}</h2><span>${n ? `faltan ${n}` : 'completa'}</span></div>
      <p class="fam-muted">Salud, contacto de emergencia, escuela y dirección${pend ? '. Tienes una corrección en revisión.' : '.'}</p>
      <button type="button" class="fam-accion ${n ? 'fam-accion-main' : ''}" data-ficha-abrir="${esc(p.id)}">${n ? 'Completar' : 'Ver y actualizar'}</button>
    </section>`;
}
