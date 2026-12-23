// Perfil del Tanner: se ve y se edita en el mismo lugar.
//
// Presidencia (22/12/2026): "me gustaría que se pudiera editar desde la
// pantalla... que tuviera como un botón de agregar papá... que sólo tenga una
// versión de la verdad". Cada bloque abre una hoja corta con sólo sus campos.
//
//   · Datos, cancha y salud se guardan con v2_save_player_profile, que recibe el
//     expediente COMPLETO y borra lo que llega vacío. Por eso antes de guardar
//     se vuelve a leer y sólo se le encima lo que esta persona cambió: así dos
//     personas editando cosas distintas no se pisan.
//   · Los papás van uno por uno (v2_save_player_guardian, h153). El guardado del
//     expediente manda guardian_name en null, que significa "no los toques".
//   · Quién puede: 'players' con escritura para la cancha; 'jugadores_familia'
//     para lo demás; las fechas de ingreso, sólo Presidencia. La base lo exige;
//     aquí sólo no se ofrece lo que no se va a poder guardar.
import { relacion, telefonoBonito, telefonoWa } from '/v2/contacto.js';
import { elegirDorsal, tableroDorsales } from '/v2/dorsal.js';

const DOCUMENTOS = [['birth_certificate', 'Acta de nacimiento'], ['curp', 'CURP'], ['studies', 'Constancia de estudios']];
const PIERNA = [['', 'Por definir'], ['right', 'Derecha'], ['left', 'Izquierda'], ['both', 'Ambas']];
const SEXO = [['', 'Por definir'], ['M', 'Niño'], ['F', 'Niña']];
const SANGRE = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'];
const POSICIONES = ['Portero', 'Defensa', 'Medio defensivo', 'Medio ofensivo', 'Delantero'];
const RELACIONES = ['Mamá', 'Papá', 'Tutor', 'Tutora', 'Abuela', 'Abuelo', 'Tía', 'Tío'];
// Campo de la hoja → cómo viene en el expediente y cómo lo pide el guardado.
const CAMPOS = {
  first_name: 'firstName', last_name: 'lastName', birth_date: 'birthDate', sex: 'sex', school: 'school', address: 'address', notes: 'notes',
  player_position: 'position', dominant_foot: 'dominantFoot', jersey_number: 'jerseyNumber',
  blood_type: 'bloodType', allergies: 'allergies', emergency_contact_name: 'emergencyContactName', emergency_contact_phone: 'emergencyContactPhone'
};
const ERRORES = {
  'Not authorized': 'No tienes permiso para cambiar esto.', 'Player not found': 'No encontramos a este Tanner.',
  'Player first name required': 'Escribe el nombre.', 'Player last name required': 'Escribe los apellidos.',
  'Valid birth date required': 'La fecha de nacimiento no es válida.', 'Invalid jersey number': 'El número no es válido.',
  'Player must be active': 'Está de baja: dalo de alta antes de cambiarlo de categoría.',
  'Effective date cannot precede current enrollment start': 'Esa fecha es anterior a cuando entró a su categoría actual.',
  'Invalid phone number': 'Revisa el teléfono: son 10 dígitos.', 'Mexico phone must have exactly 10 digits': 'Revisa el teléfono: son 10 dígitos.',
  'US/Canada phone must have exactly 10 digits': 'Revisa el teléfono: son 10 dígitos después del +1.',
  'Guardian name required': 'Escribe el nombre.', 'Guardian phone required': 'Escribe su teléfono.', 'Invalid guardian email': 'El correo no es válido.',
  'Guardian already linked': 'Ese teléfono ya está entre los contactos de este Tanner.',
  'Guardian phone in use': 'Ese teléfono ya es de otra persona del club. Agrégala como contacto nuevo y se liga sola.',
  'Guardian not found': 'Ese contacto ya no está. Cierra y vuelve a abrir.',
  'Choose another primary first': 'Es el contacto principal. Primero marca a otro como principal.',
  'Last guardian cannot be removed': 'Es su único contacto: agrega otro antes de quitarlo.'
};
const amable = e => {
  const m = String(e?.message || e || '');
  if (/failed to fetch|networkerror|load failed/i.test(m)) return 'Se cortó la conexión. Revisa tu internet y vuelve a intentar.';
  if (/ux_players_active_category_jersey|duplicate key/i.test(m)) return 'Ese número ya lo trae otro Tanner de su categoría.';
  return ERRORES[m] || (/[áéíóúñ¿]|^[A-ZÁÉÍÓÚ][a-záéíóú]+ (tu|la|el|es) /.test(m) ? m : 'No se pudo guardar. Intenta de nuevo.');
};
const hoy = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const nombreDe = g => g?.name || [g?.firstName, g?.lastName].filter(Boolean).join(' ');

// El expediente recién leído con sólo lo que cambió esta persona encima.
export function expedienteCon(perfil, cambios) {
  const p = perfil.player || {}, salida = {};
  for (const [k, origen] of Object.entries(CAMPOS)) salida[k] = (k in cambios ? cambios[k] : p[origen]) || null;
  return {
    ...salida,
    guardian_name: null, guardian_phone: null, guardian_email: null, guardian_relationship: null, can_pickup: null, receives_billing: null,
    category_id: cambios.category_id || null, category_effective_date: cambios.category_id ? (cambios.category_effective_date || hoy()) : null, category_notes: null,
    joined_at: cambios.joined_at || null, registered_at: cambios.registered_at || null
  };
}

export function montaPerfil(api) {
  const { rpc, org, playerId, esc, fila, grupo, fmtDate, datos, recarga, avisar } = api;
  const $ = id => document.getElementById(id);
  const nb = t => String(t || '').replace(/ /g, '\u00a0');
  let permisos = { cancha: false, familia: false, ingreso: false }, h = null, regresaA = '';

  async function carga() {
    const mods = await rpc('v2_my_modules', { organization_id: org }).catch(() => null) || [];
    const puede = c => mods.some(m => m.module_code === c && m.enabled && m.can_write);
    const cancha = puede('players'), familia = cancha && puede('jugadores_familia');
    permisos = { cancha, familia, ingreso: familia && !!(await rpc('v2_can_set_joined_at', { organization_id: org }).catch(() => false)) };
  }

  /* ===== Lo que se ve ===== */
  const editar = (tipo, que) => `<button type="button" class="tan-editar" data-pf="${tipo}" aria-label="Editar ${que}">Editar</button>`;
  const dato = (icono, tono, titulo, valor, extra = {}) => fila({ icono, tono, titulo, valor: valor || 'Sin capturar', vacio: !valor, accion: false, ...extra });
  const edad = f => { const [a, m, d] = String(f).split('-').map(Number), [A, M, D] = hoy().split('-').map(Number); return A - a - (M < m || (M === m && D < d) ? 1 : 0); };

  function datosBlock() {
    const j = datos().perfil?.player; if (!j) return '';
    const largo = (icono, titulo, t) => t ? [fila({ icono, tono: 'gris', titulo, sub: t, accion: false })] : [];
    return grupo('Datos', [
      dato('calendar', 'azul', 'Nacimiento', j.birthDate ? `${fmtDate(j.birthDate)} · ${edad(j.birthDate)} años` : ''),
      dato('academy', 'morado', 'Escuela', j.school),
      dato('star', 'verde', 'En el club desde', j.joinedAt ? fmtDate(j.joinedAt) : ''),
      ...largo('home', 'Domicilio', j.address), ...largo('list', 'Notas', j.notes)
    ], { accion: permisos.familia ? editar('datos', 'datos') : '' });
  }
  function canchaBlock() {
    const pf = datos().perfil, j = pf?.player; if (!j) return '';
    return grupo('En la cancha', [
      dato('users', 'azul', 'Categoría', pf.activeEnrollment?.categoryName || j.category),
      dato('shield', 'verde', 'Número', j.jerseyNumber ? `#${j.jerseyNumber}` : ''),
      dato('star', 'naranja', 'Posición', j.position),
      dato('list', 'gris', 'Pierna', PIERNA.find(([k]) => k && k === j.dominantFoot)?.[1])
    ], { accion: permisos.cancha ? editar('cancha', 'cancha') : '' });
  }
  const contactar = (tel, quien) => `<a class="tan-pill" data-kind="wa" href="https://wa.me/${esc(tel)}" target="_blank" rel="noopener" aria-label="WhatsApp ${esc(quien)}">WhatsApp</a><a class="tan-pill" href="tel:+${esc(tel)}" aria-label="Llamar ${esc(quien)}">Llamar</a>`;

  // Salud (23/11/2026): si alguien se lastima, sangre, alergias y a quién
  // llamar se ven en el momento.
  function saludBlock() {
    const j = datos().perfil?.player; if (!j) return '';
    const alergias = String(j.allergies || '').trim(), tel = telefonoWa(j.emergencyContactPhone);
    if (!j.bloodType && !alergias && !j.emergencyContactName && !j.emergencyContactPhone) {
      return grupo('Salud', [permisos.familia
        ? fila({ icono: 'shield', tono: 'gris', titulo: 'Sin datos médicos', sub: 'Sangre, alergias y contacto de emergencia', valor: 'Capturar', attrs: 'data-pf="salud"' })
        : fila({ icono: 'shield', tono: 'gris', titulo: 'Sin datos médicos', accion: false })]);
    }
    return grupo('Salud', [
      dato('shield', 'rojo', 'Tipo de sangre', j.bloodType),
      fila({ icono: 'bug', tono: 'naranja', titulo: 'Alergias y condiciones', sub: alergias, valor: alergias ? '' : 'Ninguna registrada', vacio: !alergias, accion: false, attrs: alergias ? 'data-alerta' : '' }),
      fila({ icono: 'users', tono: 'verde', titulo: j.emergencyContactName || 'Contacto de emergencia',
        sub: j.emergencyContactName || tel ? ['Emergencia', nb(telefonoBonito(j.emergencyContactPhone))].filter(Boolean).join(' · ') : 'Sin capturar', accion: false,
        extra: tel ? `<span class="tan-contacto-acciones">${contactar(tel, 'al contacto de emergencia')}</span>` : '' })
    ], { accion: permisos.familia ? editar('salud', 'salud') : '' });
  }

  // Los del expediente traen quién recoge y a quién se le cobra; quien no ve
  // Jugadores se queda con los del estado de cuenta.
  function familiaBlock() {
    const pf = datos().perfil, gs = pf?.guardians || datos().estado?.player?.guardians || [];
    const filas = gs.map(g => {
      const tel = telefonoWa(g.phone), nombre = nombreDe(g) || 'Tutor';
      const sub = [relacion(g.relationship), g.isPrimary || g.primary ? 'principal' : '', nb(telefonoBonito(g.phone)), g.canPickup === false ? 'no puede recoger' : ''].filter(Boolean).join(' · ');
      const lapiz = permisos.familia && pf ? `<button type="button" class="tan-pill" data-pf="papa" data-papa="${esc(g.id)}" aria-label="Editar a ${esc(nombre)}">Editar</button>` : '';
      const extra = tel || lapiz ? `<span class="tan-contacto-acciones">${tel ? contactar(tel, `a ${nombre}`) : ''}${lapiz}</span>` : '<span class="tan-fila-valor" data-vacio>Sin teléfono</span>';
      return fila({ icono: 'userCog', tono: 'azul', titulo: nombre, sub, accion: false, extra, attrs: 'data-contacto' }).replace('class="tan-fila"', 'class="tan-fila tan-contacto"');
    });
    if (permisos.familia && pf) filas.push(fila({ icono: 'plus', tono: 'verde', titulo: gs.length ? 'Agregar otro contacto' : 'Agregar papá o mamá', sub: 'Papá, mamá, abuelos o quien lo recoge', attrs: 'data-pf="papa"' }));
    return grupo('Familia', filas);
  }

  const documentos = () => {
    const d = datos().estado?.documents || [];
    if (!permisos.familia) return d;
    return DOCUMENTOS.map(([type]) => d.find(x => x.type === type) || { type, received: false }).concat(d.filter(x => !DOCUMENTOS.some(([t]) => t === x.type)));
  };
  function docsBlock() {
    const docs = documentos(); if (!docs.length) return '';
    return grupo(`Documentos · ${docs.filter(d => d.received).length} de ${docs.length}`, docs.map(d => {
      const editable = permisos.familia && DOCUMENTOS.some(([t]) => t === d.type), estado = d.received ? 'Entregado' : 'Pendiente';
      const base = { icono: d.received ? 'check' : 'list', tono: d.received ? 'verde' : 'gris', titulo: api.docLabel(d.type), sub: d.received && d.received_at ? `Entregado ${fmtDate(d.received_at)}` : '' };
      return editable ? fila({ ...base, valor: estado, vacio: !d.received, attrs: `data-pf="doc" data-doc="${d.type}"` })
        : fila({ ...base, accion: false, extra: `<span class="tan-state" data-ok="${d.received ? 1 : 0}">${estado}</span>` });
    }));
  }

  /* ===== La hoja ===== */
  function asegura() {
    if ($('pfSheet')) return;
    document.body.insertAdjacentHTML('beforeend', '<div id="pfBackdrop" class="pres-backdrop hidden"></div><section id="pfSheet" class="pres-sheet pf-sheet hidden" role="dialog" aria-modal="true" aria-labelledby="pfTitle"><div class="pres-grab" aria-hidden="true"></div><div id="pfBody"></div></section>');
    $('pfBackdrop').addEventListener('click', () => cierra());
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && h && !document.querySelector('.dorsal-fondo')) cierra(); });
    $('pfBody').addEventListener('submit', e => { e.preventDefault(); guarda(); });
    $('pfBody').addEventListener('click', clic);
    $('pfBody').addEventListener('input', () => { if (h) { h.descartar = false; error(''); } });
    $('pfBody').addEventListener('change', e => { if (e.target.name === 'category_id') $('pfDesde').hidden = e.target.value === h.inicio.category_id; });
  }
  const error = t => { const e = $('pfError'); if (!e) return; e.textContent = t; e.classList.toggle('hidden', !t); };
  const valores = () => {
    const v = {}; [...$('pfForm').elements].forEach(c => { if (c.name) v[c.name] = c.type === 'checkbox' ? c.checked : c.value.trim(); }); return v;
  };
  const cambios = () => { const v = valores(); return Object.fromEntries(Object.entries(v).filter(([k, x]) => x !== h.inicio[k])); };
  function cierra(forzar = false) {
    if (!h || h.enviando) return;
    if (!forzar && !h.descartar && $('pfForm') && Object.keys(cambios()).length) { h.descartar = true; error('Tienes cambios sin guardar. Cierra otra vez para descartarlos.'); return; }
    h = null;
    $('pfSheet').classList.add('hidden'); $('pfBackdrop').classList.add('hidden'); document.body.style.overflow = '';
    document.querySelector(regresaA)?.focus({ preventScroll: true });
  }

  const txt = (name, label, v = '', attrs = '') => `<label>${label}<input name="${name}" value="${esc(v ?? '')}" ${attrs}></label>`;
  const area = (name, label, v = '', attrs = '') => `<label>${label}<textarea name="${name}" rows="2" ${attrs}>${esc(v ?? '')}</textarea></label>`;
  const sel = (name, label, ops, v = '', attrs = '') => {
    // Un valor viejo que ya no está en la lista se conserva: no se pierde al guardar.
    const todas = v && !ops.some(([k]) => k === v) ? [...ops, [v, v]] : ops;
    return `<label>${label}<select name="${name}" ${attrs}>${todas.map(([k, t]) => `<option value="${esc(k)}"${k === (v || '') ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
  };
  const check = (name, label, v) => `<label class="pf-check"><input type="checkbox" name="${name}"${v ? ' checked' : ''}><span>${label}</span></label>`;
  const dos = (a, b) => `<div class="pres-row">${a}${b}</div>`;
  const lista = o => [['', 'Por definir'], ...o.map(x => [x, x])];

  const HOJAS = {
    datos: j => ({ titulo: 'Datos', cuerpo: dos(txt('first_name', 'Nombre', j.firstName, 'maxlength="80" required'), txt('last_name', 'Apellidos', j.lastName, 'maxlength="100" required'))
      + dos(txt('birth_date', 'Nacimiento', j.birthDate, `type="date" max="${hoy()}" required`), sel('sex', 'Sexo', SEXO, j.sex))
      + txt('school', 'Escuela', j.school, 'maxlength="160"') + area('address', 'Domicilio', j.address, 'maxlength="300"') + area('notes', 'Notas', j.notes, 'maxlength="1000"')
      + (permisos.ingreso ? dos(txt('joined_at', 'Entró al club', String(j.joinedAt || '').slice(0, 10), `type="date" max="${hoy()}"`), txt('registered_at', 'Entró a TannerOS', String(j.registeredAt || '').slice(0, 10), `type="date" max="${hoy()}"`)) : '') }),
    cancha: (j, pf) => {
      const actual = pf.activeEnrollment, ops = h.categorias.map(c => [c.id, c.name]);
      if (!actual?.categoryId) ops.unshift(['', 'Sin categoría']);
      else if (!ops.some(([k]) => k === actual.categoryId)) ops.unshift([actual.categoryId, actual.categoryName]);
      return { titulo: 'En la cancha', cuerpo: sel('category_id', 'Categoría', ops, actual?.categoryId, j.status === 'active' ? '' : 'disabled')
        + `<div id="pfDesde" hidden>${txt('category_effective_date', '¿Desde cuándo cambia?', hoy(), 'type="date"')}</div>`
        + `<label>Número<span class="pf-num"><input name="jersey_number" value="${esc(j.jerseyNumber || '')}" inputmode="numeric" maxlength="3"><button type="button" class="tan-pill" data-pf-dorsal>Ver libres</button></span></label>`
        + dos(sel('player_position', 'Posición', lista(POSICIONES), j.position), sel('dominant_foot', 'Pierna', PIERNA, j.dominantFoot)) };
    },
    salud: j => ({ titulo: 'Salud', cuerpo: sel('blood_type', 'Tipo de sangre', lista(SANGRE), j.bloodType)
      + area('allergies', 'Alergias y condiciones', j.allergies, 'maxlength="500" placeholder="Déjalo vacío si no tiene"')
      + txt('emergency_contact_name', 'Contacto de emergencia', j.emergencyContactName, 'maxlength="120"')
      + txt('emergency_contact_phone', 'Teléfono de emergencia', telefonoBonito(j.emergencyContactPhone), 'type="tel" inputmode="tel" maxlength="20"') }),
    papa: (j, pf) => {
      const g = h.papa ? (pf.guardians || []).find(x => x.id === h.papa) : null, primero = !(pf.guardians || []).length;
      if (h.papa && !g) return { titulo: 'Contacto', cuerpo: '' };
      return { titulo: g ? nombreDe(g) : 'Agregar contacto', boton: g ? 'Guardar' : 'Agregar',
        cuerpo: txt('name', 'Nombre completo', nombreDe(g), 'maxlength="120" required autocomplete="off"')
          + dos(sel('relationship', '¿Quién es?', RELACIONES.map(r => [r, r]), relacion(g?.relationship) || 'Mamá'), txt('phone', 'Teléfono', telefonoBonito(g?.phone), 'type="tel" inputmode="tel" maxlength="20" required autocomplete="off"'))
          + txt('email', 'Correo (opcional)', g?.email, 'type="email" maxlength="160" autocomplete="off"')
          + `<div class="pf-checks">${check('can_pickup', 'Puede recogerlo', g ? g.canPickup : true)}${check('receives_billing', 'Recibe la cobranza', g ? g.receivesBilling : primero)}${g?.isPrimary || primero ? '' : check('is_primary', 'Es el contacto principal', false)}</div>`
          + (g ? `<p class="pres-nota">${g.isPrimary ? 'Es el contacto principal. Para cambiarlo, edita a otro y márcalo. ' : ''}Si también es contacto de un hermano, su nombre, teléfono y correo cambian en los dos.</p>`
            : '<p class="pres-nota">Si su teléfono ya está en el club, por un hermano, se liga a la misma persona.</p>'),
        pie: g && !g.isPrimary ? '<button type="button" class="pres-link-peligro" data-pf-quitar>Quitar de este Tanner</button>' : '' };
    },
    doc: () => {
      const d = h.documento;
      return { titulo: api.docLabel(d.type), cuerpo: `<div class="pf-checks">${check('received', 'Ya lo entregó', !!d.received)}</div>` + txt('notes', 'Nota (opcional)', d.notes, 'maxlength="300"') };
    }
  };

  async function abre(b) {
    if (h) return;
    asegura();
    const tipo = b.dataset.pf;
    regresaA = `[data-pf="${tipo}"]${b.dataset.papa ? `[data-papa="${CSS.escape(b.dataset.papa)}"]` : tipo === 'papa' ? ':not([data-papa])' : ''}${b.dataset.doc ? `[data-doc="${b.dataset.doc}"]` : ''}`;
    const mia = h = { tipo, papa: b.dataset.papa || null, enviando: false, descartar: false, inicio: {}, categorias: [] };
    const cab = t => `<header class="pres-head"><div><h2 id="pfTitle">${esc(t)}</h2><p>${esc(nombreDe(datos().perfil?.player))}</p></div><button type="button" class="pres-close" data-pf-cerrar aria-label="Cerrar">×</button></header>`;
    $('pfBody').innerHTML = cab('Un momento…');
    $('pfSheet').classList.remove('hidden'); $('pfBackdrop').classList.remove('hidden'); document.body.style.overflow = 'hidden';
    $('pfBody').querySelector('.pres-close').focus();
    try {
      // Se edita sobre lo que hay ahora, no sobre lo que se pintó hace rato.
      const [pf, extra] = await Promise.all([
        rpc('v2_player_profile', { organization_id: org, player_id: playerId }),
        tipo === 'cancha' ? rpc('v2_player_categories', { organization_id: org }) : tipo === 'doc' ? rpc('v2_player_documents', { organization_id: org, player_id: playerId }) : null
      ]);
      if (h !== mia) return;
      h.perfil = pf;
      if (tipo === 'cancha') h.categorias = extra || [];
      if (tipo === 'doc') h.documento = (extra || []).find(d => d.type === b.dataset.doc) || { type: b.dataset.doc, received: false };
      const v = HOJAS[tipo](pf.player, pf);
      if (!v.cuerpo) throw new Error('Guardian not found');
      $('pfBody').innerHTML = `${cab(v.titulo)}<form id="pfForm" class="pres-form" novalidate>${v.cuerpo}<div id="pfError" class="pres-error hidden" role="alert"></div><button type="submit" class="pres-primary">${v.boton || 'Guardar'}</button>${v.pie || ''}</form>`;
      h.inicio = valores();
      // En el celular no se abre el teclado solo, salvo al agregar a alguien.
      (tipo === 'papa' && !h.papa ? $('pfForm').querySelector('input') : $('pfBody').querySelector('.pres-close')).focus();
    } catch (e) {
      if (h !== mia) return;
      console.warn('perfil', e);
      $('pfBody').innerHTML = `${cab('No se pudo abrir')}<div class="pres-error" role="alert">${esc(/^(Guardian not found|Not authorized)$/.test(e?.message) ? ERRORES[e.message] : 'No pudimos leer sus datos. Cierra y vuelve a intentar.')}</div>`;
      $('pfBody').querySelector('.pres-close').focus();
    }
  }

  function clic(e) {
    const c = s => e.target.closest(s);
    if (c('[data-pf-cerrar]')) cierra();
    else if (c('[data-pf-dorsal]')) dorsal();
    else if (c('[data-pf-quitar]')) {
      const b = c('[data-pf-quitar]');
      if (!b.dataset.seguro) { b.dataset.seguro = '1'; b.textContent = 'Toca otra vez para quitarlo'; return; }
      envia(() => rpc('v2_remove_player_guardian', { organization_id: org, player_id: playerId, guardian_id: h.papa }), () => 'Contacto quitado de este Tanner.');
    }
  }
  const categoria = () => { const s = $('pfForm').elements.category_id; return s?.value ? s.selectedOptions[0].textContent : ''; };
  async function dorsal(motivo = '') {
    const campo = $('pfForm').elements.jersey_number;
    const n = await elegirDorsal({ rpc, organizationId: org, category: categoria(), nombre: String(h.perfil.player.firstName || '').split(/\s+/)[0], actual: motivo ? '' : campo.value.trim(), motivo });
    if (n && campo.isConnected) { campo.value = n; error(''); }
    return n;
  }

  async function guarda() {
    if (!h || h.enviando) return;
    const form = $('pfForm'); if (!form) return;
    error('');
    // Puros espacios no es un nombre.
    [...form.elements].forEach(c => { if (c.required) c.value = c.value.trim(); });
    const malo = [...form.elements].find(c => c.willValidate && !c.checkValidity());
    if (malo) {
      const que = malo.closest('label').firstChild.textContent.trim();
      error(malo.validity.valueMissing ? `Falta: ${que}.` : malo.validity.rangeOverflow ? `${que}: no puede ser una fecha futura.` : `Revisa: ${que}.`);
      malo.focus(); return;
    }
    const v = valores(), c = cambios(), t = h.tipo;
    if (!Object.keys(c).length) { cierra(true); return; }
    if (t === 'papa') {
      if (v.phone.replace(/\D/g, '').length < 10) { error(ERRORES['Invalid phone number']); form.elements.phone.focus(); return; }
      const actual = (h.perfil.guardians || []).find(g => g.id === h.papa);
      await envia(() => rpc('v2_save_player_guardian', { organization_id: org, player_id: playerId, guardian_id: h.papa, name: v.name, phone: v.phone, email: v.email || null,
        relationship: v.relationship, is_primary: v.is_primary ?? !!actual?.isPrimary, can_pickup: v.can_pickup, receives_billing: v.receives_billing }),
      r => { if (!r?.linkedExisting) return h.papa ? 'Contacto guardado.' : 'Contacto agregado.'; const g = (r.guardians || []).find(x => x.id === r.savedGuardianId); return `Ese teléfono ya estaba en el club: se ligó a ${nombreDe(g) || 'esa persona'}.`; });
      return;
    }
    if (t === 'doc') { await envia(() => rpc('v2_set_player_document', { organization_id: org, player_id: playerId, document_type: h.documento.type, received: v.received, notes: v.notes || null }), () => 'Documento actualizado.'); return; }
    if ('joined_at' in c && !c.joined_at || 'registered_at' in c && !c.registered_at) { error('La fecha de ingreso se puede corregir, pero no borrar.'); return; }
    if (c.jersey_number && !/^\d{1,3}$/.test(c.jersey_number)) { error('El número sólo lleva dígitos.'); return; }
    delete c.category_effective_date;
    if (c.category_id) c.category_effective_date = v.category_effective_date;
    // Al subir de categoría su número puede ser de otro allá: se elige antes de
    // guardar, para no dejar nada a medias (mismo trato que en la ficha).
    if ((c.category_id || c.jersey_number) && v.jersey_number && categoria()) {
      h.enviando = true;
      let dueno = null;
      try { dueno = (await tableroDorsales({ rpc, organizationId: org, category: categoria() })).taken.find(x => String(x.number) === v.jersey_number.replace(/^0+(?=.)/, '') && x.playerId !== playerId); }
      catch (e) { h.enviando = false; error(amable(e)); return; }
      h.enviando = false;
      if (dueno) {
        const n = await dorsal(`El #${v.jersey_number} ya es de ${dueno.name} en ${categoria()}. Elige otro número.`);
        if (!n) { error('No se guardó: falta elegir un número libre.'); return; }
        c.jersey_number = n;
      }
    }
    await envia(async () => {
      const fresco = await rpc('v2_player_profile', { organization_id: org, player_id: playerId });
      return rpc('v2_save_player_profile', { organization_id: org, player_id: playerId, ...expedienteCon(fresco, c) });
    }, () => 'Guardado.');
  }

  async function envia(hacer, dice) {
    if (!h || h.enviando) return;
    h.enviando = true; error('');
    const botones = [...$('pfForm').querySelectorAll('button')], primario = $('pfForm').querySelector('.pres-primary'), rotulo = primario.textContent;
    botones.forEach(b => { b.disabled = true; }); primario.textContent = 'Un momento…';
    try {
      const texto = dice(await hacer());
      h.enviando = false; cierra(true); avisar(texto);
      await recarga();
      document.querySelector(regresaA)?.focus({ preventScroll: true });
    } catch (e) {
      console.warn('perfil', e);
      if (!h) return;
      h.enviando = false; botones.forEach(b => { b.disabled = false; }); primario.textContent = rotulo; error(amable(e));
    }
  }

  document.addEventListener('click', e => { const b = e.target.closest?.('[data-pf]'); if (b) abre(b); });
  return { carga, bloques: () => `<div class="tan-grid">${datosBlock()}${canchaBlock()}${familiaBlock()}${saludBlock()}</div>${docsBlock()}` };
}
