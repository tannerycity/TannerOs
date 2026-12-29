/* TEMPORADA (h145, 22/12/2026) · Apertura y Clausura.
 *
 * Presidencia: "vamos a planificar temporadas, apertura y clausura... que
 * todos lo puedan ver... publicar el año entero... esta base es la que yo
 * sugiero, pero tú eres libre de escoger... ¿por qué cambias?".
 *
 *   · Centro de Control: semanas con Reto, Retos vistos, sesiones con lista
 *     y evaluaciones de la temporada (datos reales, no ilustrativos).
 *   · El tablero: cada categoría, sus 26 semanas con el color de su Reto.
 *     Vuelta 1 "Enamorar" · Vuelta 2 "Competir" · Copa / Festival Baby.
 *   · Dirección: "Publicar la base" (un toque, todo el semestre), cambiar el
 *     Reto de una semana con motivo, pausar una semana (lo que sigue se
 *     recorre) y las fechas de la temporada.
 *   · Formadores y todo el staff de Formación: lo ven igual, sin editar.
 */
const COPA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4h8v4a4 4 0 0 1-8 0V4ZM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 12v4M9 20h6M10 16h4v4h-4z"/></svg>';
const FIESTA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.4 6.8 19.1l1-5.8-4.3-4.1 5.9-.9L12 3Z"/></svg>';
const MOTIVOS = ['Nos metieron muchos goles', 'Ya lo dominan', 'No les salió la semana pasada', 'Viene un partido difícil'];
const VUELTAS = [{ n: 'Vuelta 1', lema: 'Enamorar', lemaBaby: 'Descubrir' }, { n: 'Vuelta 2', lema: 'Competir', lemaBaby: 'Jugar con otros' }];

// Vertientes del Perfil Tanner (v2/evaluation-guidance.js), en el orden en que se evalúan.
const VERTIENTES = [['tecnica', 'Técnica'], ['inteligencia', 'Juego'], ['intensidad', 'Cuerpo'], ['mentalidad', 'Mentalidad'], ['valores', 'Espíritu']];
const CAL = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>';
const ymd = d => d.toISOString().slice(0, 10);
const masDias = (s, n) => ymd(new Date(Date.parse(s + 'T12:00:00Z') + n * 864e5));
const lunes = s => { const d = new Date(s + 'T12:00:00Z'); return ymd(new Date(d - ((d.getUTCDay() + 6) % 7) * 864e5)); };
const corto = (s, op = { day: 'numeric', month: 'short' }) => new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', ...op }).format(new Date(s + 'T12:00:00Z')).replace('.', '');
const pct = (a, b) => b ? Math.round(a * 100 / b) : 0;

// Las semanas de la temporada con su lugar: entreno (con su número de base), pausa o cierre.
export function semanasDeTemporada(season) {
  if (!season) return [];
  const pausas = new Set(season.pausas || []), fin = masDias(season.endsOn, -13);
  const out = [];
  for (let w = season.startsOn, k = 0; w <= season.endsOn; w = masDias(w, 7)) {
    const tipo = w >= fin ? 'cierre' : pausas.has(w) ? 'pausa' : 'entreno';
    out.push({ weekStart: w, tipo, k: tipo === 'entreno' ? k++ : null });
  }
  return out;
}

// La fila de una categoría: lo publicado y, donde no hay nada, lo que la base propone.
export function filaDeCategoria(cat, season) {
  const kind = cat.usesChallenges ? 'reto' : 'mundo_baby';
  const base = season?.base?.[kind] || [];
  const por = new Map((cat.weeks || []).map(w => [w.weekStart, w]));
  let slot = 0;
  return semanasDeTemporada(season).map(s => {
    const w = por.get(s.weekStart);
    if (s.tipo !== 'entreno') return { ...s, estado: s.tipo };
    if (w?.removed) return { ...s, estado: 'quitada', reason: w.removedReason, base: w.base };
    if (w?.primary) { slot++; return { ...s, estado: w.status === 'published' ? 'publicada' : 'borrador', primary: w.primary, base: w.base,
      cambio: !!w.base && w.base !== w.primary, reason: w.reason }; }
    const b = base[slot++] || null;
    return { ...s, estado: b ? 'base' : 'vacia', primary: b, base: b };
  });
}

export function vueltaDe(k) { return k == null ? null : k < 12 ? 0 : k < 24 ? 1 : null; }

export async function montaTemporada(v, d) {
  const { rpc, org, esc, top = '', concepto, nombreDe, estiloMundo, iconoMundo, abreHoja, cierraHoja, aviso, errorDe, conductaDe, alCambiar } = d;
  let data = null, seasonId = null, ocupado = false;
  // h157: propuestas de los profes (Dirección aprueba) y mis categorías.
  let props = { proposals: [], myCategories: [] };
  const propDe = (catId, w) => (props.proposals || []).find(p => p.categoryId === catId && p.weekStart === w);

  const carga = async id => {
    v.innerHTML = `<section class="fm-game">${top}<h1>Cargando la temporada…</h1></section>`;
    try {
      [data, props] = await Promise.all([rpc('v2_season_board', { organization_id: org, season_id: id || null }),
        rpc('v2_week_proposals', { organization_id: org }).catch(() => null)]);
      props = props || { proposals: [], myCategories: [] }; seasonId = data?.season?.id || null;
    } catch (e) { data = { error: errorDe(e) }; }
    pinta();
  };

  function control(c, s) {
    if (!c) return '';
    const ev = c.evaluaciones || {}, hoy = data.today;
    const evTxt = hoy < ev.inicial?.desde ? `Inicial: ${corto(ev.inicial.desde)} – ${corto(ev.inicial.hasta)}`
      : hoy <= ev.inicial?.hasta ? `Hasta el ${corto(ev.inicial.hasta)}`
      : hoy < ev.final?.desde ? `Atrasada · la final: ${corto(ev.final.desde)}` : `Hasta el ${corto(ev.final.hasta)}`;
    const t = (eti, val, sub, nivel) => `<div class="tp-kpi ${nivel || ''}"><small>${esc(eti)}</small><b>${val}</b>${sub ? `<em>${esc(sub)}</em>` : ''}</div>`;
    const se = c.semanas || {}, re = c.retos || {}, ss = c.sesiones || {};
    return `<section class="tp-control" aria-label="Centro de Control Deportivo">
      <h2>Centro de Control</h2>
      <div class="tp-kpis">
        ${t('Semanas con Reto', `${se.hechas || 0}/${se.total || 0}`, se.total ? `${pct(se.hechas, se.total)}% de la temporada` : 'Sin horarios todavía', se.total && se.hechas >= se.total ? 'ok' : '')}
        ${t('Retos entrenados', `${re.vistos || 0}/${re.total || 9}`, `Mundos Baby ${re.mundosVistos || 0}/${re.mundosTotal || 4}`, re.vistos >= (re.total || 9) ? 'ok' : '')}
        ${t('Sesiones con lista', ss.total ? `${ss.conLista}/${ss.total}` : '—', ss.total ? `${pct(ss.conLista, ss.total)}% con asistencia` : 'Aún no hay entrenamientos', ss.total && ss.conLista < ss.total ? 'ojo' : ss.total ? 'ok' : '')}
        ${(() => { const fin = hoy >= ev.final?.desde, n = Number(fin ? ev.hechasFinal : ev.hechas) || 0, tot = Number(ev.tanners) || 0;
          return t(fin ? 'Evaluación final' : 'Evaluación inicial', n || hoy >= ev.inicial?.desde ? `${n}/${tot}` : '—', evTxt, tot && n >= tot ? 'ok' : hoy > ev.inicial?.hasta && !fin && n < tot ? 'ojo' : ''); })()}
      </div></section>`;
  }

  function tablero(s) {
    const semanas = semanasDeTemporada(s), hoy = lunes(data.today);
    const cab = semanas.map(w => {
      const v1 = w.k === 0 || w.k === 12, mes = w.weekStart.slice(8) <= '07';
      return `<span class="tp-h${w.weekStart === hoy ? ' hoy' : ''}" title="${esc(corto(w.weekStart))}">${mes ? esc(corto(w.weekStart, { month: 'short' })) : ''}${v1 ? `<i>${w.k === 0 ? 'V1' : 'V2'}</i>` : ''}${w.tipo === 'cierre' && w.weekStart === semanas.find(x => x.tipo === 'cierre')?.weekStart ? '<i>Copa</i>' : ''}</span>`;
    }).join('');
    const filas = (data.categories || []).map(cat => {
      const baby = !cat.usesChallenges, f = filaDeCategoria(cat, s);
      const cambios = f.filter(x => x.cambio).length;
      return `<div class="tp-fila"><div class="tp-cat"><b>${esc(cat.name)}</b><small>${baby ? 'Mundos' : 'Retos'}${cambios ? ` · ${cambios} ${cambios === 1 ? 'cambio' : 'cambios'}` : ''}</small></div>
        <div class="tp-celdas">${f.map(x => {
          const lbl = x.estado === 'cierre' ? (baby ? 'Festival Baby' : 'Copa') : x.estado === 'pausa' ? 'Pausa' : x.estado === 'quitada' ? 'Quitada' : x.primary ? nombreDe(x.primary, baby) : 'Vacía';
          const est = x.primary && !['cierre', 'pausa', 'quitada'].includes(x.estado) ? ` style="${estiloMundo(x.primary, baby ? 'baby' : 'tanner')}"` : '';
          const pr = propDe(cat.categoryId, x.weekStart);
          return `<button type="button" class="tp-c ${x.estado}${x.cambio ? ' cambio' : ''}${pr ? ' propuesta' : ''}${x.weekStart === hoy ? ' hoy' : ''}" data-tp-cat="${esc(cat.categoryId)}" data-tp-w="${esc(x.weekStart)}"${est}
            aria-label="${esc(`${cat.name}, semana del ${corto(x.weekStart)}: ${lbl}${x.estado === 'base' ? ' (base sin publicar)' : ''}${x.cambio ? ', cambió la base' : ''}${pr ? `, propuesta de ${pr.by}: ${nombreDe(pr.code, baby)}` : ''}`)}">${x.estado === 'cierre' ? (baby ? FIESTA : COPA) : x.estado === 'pausa' ? '–' : x.estado === 'quitada' ? '×' : x.primary ? esc(nombreDe(x.primary, baby).slice(0, 3)) : ''}</button>`;
        }).join('')}</div></div>`;
    }).join('');
    return `<section class="tp-tablero"><div class="tp-scroll"><div class="tp-grid" style="--n:${semanas.length}">
        <div class="tp-fila tp-cabeza"><div class="tp-cat"></div><div class="tp-celdas">${cab}</div></div>${filas}</div></div>
    </section>`;
  }

  function pinta() {
    if (data?.error) { v.innerHTML = `<section class="fm-game">${top}<h1>No se pudo cargar la temporada</h1><p>${esc(data.error)}</p></section>`; return; }
    const s = data?.season;
    if (!s) { v.innerHTML = `<section class="fm-game">${top}<h1>Sin temporada</h1><p>Todavía no hay Apertura ni Clausura dadas de alta.</p></section>`; return; }
    const semanas = semanasDeTemporada(s), hoy = data.today, lun = lunes(hoy);
    const actual = semanas.find(w => w.weekStart === lun);
    const estado = hoy < s.startsOn ? `Arranca el ${corto(s.startsOn, { weekday: 'long', day: 'numeric', month: 'long' })}`
      : actual?.tipo === 'cierre' ? 'Semanas de Copa y Festival Baby' : actual?.tipo === 'pausa' ? 'Semana de pausa'
      : actual?.k != null ? `${VUELTAS[vueltaDe(actual.k)]?.n || 'Vuelta'} · semana ${(actual.k % 12) + 1} de 12` : 'Temporada terminada';
    const c = data.control, faltan = c ? Math.max(0, (c.semanas?.total || 0) - (c.semanas?.hechas || 0)) : 0;
    const cabe = (s.entreno || 0) >= 24;
    // Limpio, estilo Apple (22/12/2026): nombre, fechas y lo que toca hoy. Lo demás vive en "?".
    v.innerHTML = `<section class="fm-game tp-hero${faltan ? '' : ' ganada'}">${top}
        <div class="tp-barra"><div class="tp-tempos" role="group" aria-label="Temporada">${(data.seasons || []).map(x => `<button type="button" data-tp-season="${esc(x.id)}" class="${x.id === s.id ? 'activa' : ''}" aria-pressed="${x.id === s.id}">${esc(x.name.replace(/\s\d{4}$/, ''))}</button>`).join('')}</div>
          <span class="tp-iconos">${data.canPlan ? `<button type="button" class="tp-ico" data-tp-fechas aria-label="Fechas y pausas">${CAL}</button>` : ''}<button type="button" class="tp-ico" data-tp-ayuda aria-label="¿Cómo funciona la temporada?">?</button></span></div>
        <h1>${esc(s.name)}</h1>
        <p>${esc(corto(s.startsOn))} – ${esc(corto(s.endsOn, { day: 'numeric', month: 'short', year: 'numeric' }))} · ${esc(estado)}</p>
        ${!cabe ? `<p class="tp-alerta">Faltan semanas: recorre el fin de la temporada.</p>` : ''}
        ${data.canPlan && (props.proposals || []).length ? `<button type="button" class="tp-props" data-tp-props>${props.proposals.length} ${props.proposals.length === 1 ? 'propuesta' : 'propuestas'} de tus profes · revisar</button>` : ''}
        ${data.canPlan && faltan ? `<button type="button" class="fm-play" data-tp-publicar><span>Publicar la base (${faltan} ${faltan === 1 ? 'semana' : 'semanas'})</span></button>` : ''}
      </section>
      ${control(c, s)}
      ${tablero(s)}
      <section class="tp-ind" id="tpIndicadores" aria-label="Indicadores de la temporada" aria-busy="true"></section>`;
    indicadores(s.id);
    const h = v.querySelector('.tp-h.hoy'); if (h) h.scrollIntoView({ block: 'nearest', inline: 'center' });
  }

  async function publicaBase(b) {
    if (ocupado) return; ocupado = true; b.disabled = true;
    try {
      const r = await rpc('v2_publish_season_base', { organization_id: org, season_id: seasonId });
      aviso(`Base publicada: ${r?.weeks || 0} semanas en ${r?.categories || 0} categorías. Ya la ven todos.`);
      alCambiar?.(); await carga(seasonId);
    } catch (e) { aviso(errorDe(e), 'error'); b.disabled = false; }
    ocupado = false;
  }

  function hojaSemana(catId, weekStart) {
    const cat = data.categories.find(x => x.categoryId === catId), s = data.season;
    const baby = !cat.usesChallenges, kind = baby ? 'mundo_baby' : 'reto';
    const x = filaDeCategoria(cat, s).find(w => w.weekStart === weekStart);
    const futura = weekStart > lunes(data.today), puede = data.canPlan && futura;
    const pr = propDe(catId, weekStart);
    const propone = !data.canPlan && futura && (props.myCategories || []).includes(catId) && x.k != null && !['quitada', 'pausa', 'cierre'].includes(x.estado);
    const vuelta = x.k != null ? `${VUELTAS[vueltaDe(x.k)]?.n} · semana ${(x.k % 12) + 1} de 12` : x.estado === 'cierre' ? (baby ? 'Festival Baby' : 'Copa') : 'Pausa';
    const opciones = d.catalogo().concepts.filter(o => o.kind === kind);
    const est = { publicada: 'Publicada', borrador: 'Sin publicar', base: 'Base (sin publicar)', quitada: 'Quitada', pausa: 'Pausa: no se entrena', cierre: baby ? 'Festival Baby: todos juegan, medalla para todos' : 'Copa: se integra lo aprendido', vacia: 'Sin Reto' }[x.estado];
    const cuerpo = `<div class="tp-hoja-cab"${x.primary && x.estado !== 'quitada' ? ` style="${estiloMundo(x.primary, baby ? 'baby' : 'tanner')}"` : ''}>
        ${x.primary && x.estado !== 'quitada' ? iconoMundo(x.primary) : ''}<span><small>${esc(cat.name)} · ${esc(vuelta)}</small>
        <b>${x.primary && !['quitada', 'pausa', 'cierre'].includes(x.estado) ? esc(nombreDe(x.primary, baby)) : esc(est)}</b>
        <em>Semana del ${esc(corto(weekStart))} · ${esc(est)}</em></span></div>
      ${x.cambio ? `<p class="tp-cambio">La base decía <b>${esc(nombreDe(x.base, baby))}</b>.${x.reason ? ` Motivo: ${esc(x.reason)}.` : ''}</p>` : ''}
      ${x.primary && !['quitada', 'pausa', 'cierre'].includes(x.estado) ? `<p class="tp-conducta">Queremos ver: ${esc(conductaDe(concepto(kind, x.primary)))}</p>` : ''}
      ${pr ? `<div class="tp-prop"><small>${pr.mine ? 'TU PROPUESTA · ESPERANDO A DIRECCIÓN' : `PROPUESTA DE ${esc(pr.by.toUpperCase())}`}</small>
        <b>Cambiar a ${esc(nombreDe(pr.code, baby))}</b><span>Motivo: ${esc(pr.reason)}</span>
        ${puede ? `<div class="tp-prop-btns"><button type="button" data-tp-aprobar>Aprobar</button><button type="button" class="secondary" data-tp-rechazar>Dejar como está</button></div>` : ''}</div>` : ''}
      ${(puede || propone) && x.k != null && !['quitada'].includes(x.estado) ? `<p class="fm-paso-eti">${propone ? `PROPONER OTRO ${baby ? 'MUNDO' : 'RETO'}` : `CAMBIAR ${baby ? 'EL MUNDO' : 'EL RETO'}`}</p>
        <div class="tp-ops">${opciones.map(o => `<button type="button" data-tp-reto="${esc(o.code)}" class="${o.code === x.primary ? 'activa' : ''}" style="${estiloMundo(o.code, baby ? 'baby' : 'tanner')}">${iconoMundo(o.code)}<span>${esc(o.name)}</span></button>`).join('')}</div>
        <div class="tp-motivo" hidden><p class="fm-paso-eti">¿POR QUÉ CAMBIAS?</p>${MOTIVOS.map(m => `<button type="button" data-tp-motivo="${esc(m)}">${esc(m)}</button>`).join('')}
          <label><span>Otro motivo</span><input maxlength="160" placeholder="Escribe el motivo"><button type="button" data-tp-motivo-otro>${propone ? 'Proponer' : 'Guardar'}</button></label></div>` : ''}
      ${!futura && data.canPlan ? '<p class="fm-ayuda">Esta semana ya empezó o ya pasó: no se cambia.</p>' : ''}
      ${propone ? '<p class="fm-ayuda">Elige otro y di por qué. Dirección Deportiva lo aprueba y te avisa.</p>'
        : !data.canPlan ? '<p class="fm-ayuda">Lo decide Dirección Deportiva. Sólo el profe de la categoría puede proponer otro Reto.</p>' : ''}`;
    const pie = puede && x.tipo !== 'cierre' ? `<button type="button" class="secondary" data-tp-pausa>${x.estado === 'pausa' ? 'Quitar la pausa (sí se entrena)' : 'Esta semana no se entrena (todas las categorías)'}</button>` : '';
    abreHoja(`${cat.name} · ${corto(weekStart)}`, cuerpo, pie);
    let elegido = null;
    document.getElementById('fmHoja').onclick = async e => {
      if (e.target.id === 'fmHoja' || e.target.closest('[data-cerrar]')) { cierraHoja(); return; }
      const r = e.target.closest('[data-tp-reto]');
      if (r) {
        elegido = r.dataset.tpReto;
        if (elegido === x.primary) return;
        document.querySelectorAll('[data-tp-reto]').forEach(b => b.classList.toggle('activa', b === r));
        if (puede && x.base && elegido === x.base) { await guarda(cat, weekStart, elegido, null, kind); return; }
        const m = document.querySelector('.tp-motivo'); m.hidden = false; m.scrollIntoView({ block: 'nearest' }); return;
      }
      if (e.target.closest('[data-tp-aprobar]') && pr) { await resuelve(cat, weekStart, pr, true, kind); return; }
      if (e.target.closest('[data-tp-rechazar]') && pr) { await resuelve(cat, weekStart, pr, false, kind); return; }
      const mo = e.target.closest('[data-tp-motivo]'); if (mo && elegido) { await (propone ? propon : guarda)(cat, weekStart, elegido, mo.dataset.tpMotivo, kind); return; }
      if (e.target.closest('[data-tp-motivo-otro]') && elegido) {
        const inp = document.querySelector('.tp-motivo input'), t = inp.value.trim();
        if (!t) { aviso('Escribe el motivo', 'error'); inp.focus(); return; }
        await (propone ? propon : guarda)(cat, weekStart, elegido, t, kind); return;
      }
      if (e.target.closest('[data-tp-pausa]')) { await pausa(weekStart, x.estado !== 'pausa'); }
    };
  }

  async function propon(cat, weekStart, code, motivo) {
    try {
      await rpc('v2_propose_week_change', { organization_id: org, category_id: cat.categoryId, week_start: weekStart, challenge: code, reason: motivo });
      cierraHoja(); aviso(`Propuesta enviada a Dirección: ${nombreDe(code, !cat.usesChallenges)}. Te avisamos cuando la vean.`);
      await carga(seasonId);
    } catch (e) { aviso(errorDe(e), 'error'); }
  }

  // Aprobar = el mismo camino que cuando Dirección cambia (Reto + motivo) y se cierra la propuesta.
  async function resuelve(cat, weekStart, pr, si, kind) {
    try {
      if (si) {
        await rpc('v2_save_training_weeks', { organization_id: org, publish: true,
          weeks: [{ categoryId: cat.categoryId, weekStart, primary: pr.code, secondary: '', behavior: conductaDe(concepto(kind, pr.code)) }] });
        await rpc('v2_week_change_reason', { organization_id: org, category_id: cat.categoryId, week_start: weekStart, reason: pr.reason });
      }
      await rpc('v2_resolve_week_proposal', { organization_id: org, category_id: cat.categoryId, week_start: weekStart, approved: si });
      cierraHoja(); aviso(si ? `Aprobado: ${nombreDe(pr.code, kind === 'mundo_baby')}. Ya le avisamos a ${pr.by}.` : `Se quedó como estaba. Ya le avisamos a ${pr.by}.`);
      if (si) alCambiar?.(); await carga(seasonId);
    } catch (e) { aviso(errorDe(e), 'error'); }
  }

  async function guarda(cat, weekStart, code, motivo, kind) {
    try {
      await rpc('v2_save_training_weeks', { organization_id: org, publish: true,
        weeks: [{ categoryId: cat.categoryId, weekStart, primary: code, secondary: '', behavior: conductaDe(concepto(kind, code)) }] });
      await rpc('v2_week_change_reason', { organization_id: org, category_id: cat.categoryId, week_start: weekStart, reason: motivo });
      cierraHoja(); aviso(motivo ? `Cambiado: ${nombreDe(code, kind === 'mundo_baby')} · ${motivo}` : 'Regresó a la base.');
      alCambiar?.(); await carga(seasonId);
    } catch (e) { aviso(errorDe(e), 'error'); }
  }

  async function pausa(weekStart, on) {
    const s = data.season, p = new Set(s.pausas || []);
    if (on) p.add(weekStart); else p.delete(weekStart);
    try {
      await rpc('v2_save_season', { organization_id: org, season_id: s.id, pausas: [...p].sort() });
      await rpc('v2_publish_season_base', { organization_id: org, season_id: s.id });
      cierraHoja(); aviso(on ? 'Semana en pausa. Lo que sigue se recorrió una semana.' : 'Pausa quitada. La base se volvió a acomodar.');
      alCambiar?.(); await carga(s.id);
    } catch (e) { aviso(errorDe(e), 'error'); }
  }

  /* INDICADORES (h155, 23/12/2026) · Parte 4. Presidencia: "los datos que
     vamos a sacar es que cambió... ¿por qué cambias?... Sports Intelligence".
     Tres preguntas, sin ruido: ¿qué les funcionó?, ¿cuánto cambiamos la base
     y sirvió?, ¿mejoraron de la evaluación inicial a la final? Promedios del
     equipo; nunca un niño contra otro. */
  async function indicadores(id) {
    const caja = v.querySelector('#tpIndicadores'); if (!caja) return;
    let ins;
    let ses = null;
    try { [ins, ses] = await Promise.all([rpc('v2_season_insights', { organization_id: org, season_id: id }),
      rpc('v2_season_sessions', { organization_id: org, season_id: id }).catch(() => null)]); }
    catch { caja.remove(); return; }
    if (!ins || id !== seasonId || !caja.isConnected) return;
    caja.removeAttribute('aria-busy');
    const f = ins.funciono || {}, cb = ins.cambios || {}, ev = ins.evolucion || {};
    const vacio = t => `<p class="tp-ind-vacio">${esc(t)}</p>`;
    const barra = (p, nivel) => `<span class="tp-ind-barra ${nivel || ''}"><i style="width:${Math.max(0, Math.min(100, p))}%"></i></span>`;
    const nivelDe = p => p >= 60 ? 'ok' : p < 40 ? 'ojo' : '';
    // 1) ¿Qué les funcionó?
    const retos = (f.retos || []).filter(r => r.n > 0);
    const funciono = retos.length ? `<ul class="tp-ind-lista">${retos.map(r => { const p = pct(r.si, r.n);
        return `<li><span>${esc(nombreDe(r.code, r.baby))}</span>${barra(p, nivelDe(p))}<b>${p}%</b><small>${r.n} ${r.n === 1 ? 'sesión' : 'sesiones'}</small></li>`; }).join('')}</ul>`
      : vacio('Aparece cuando los profes cierren sus sesiones con "¿Les funcionó?".');
    // 2) Cambios contra la base
    const cc = cb.conCambio || {}, cs = cb.conBase || {};
    const comp = cc.n && cs.n ? (() => { const a = pct(cc.si, cc.n), b = pct(cs.si, cs.n);
        return `<p class="tp-ind-comp">Cuando cambiaron, funcionó <b>${a}%</b> · con la base <b>${b}%</b>${a > b ? ' → cambiar sí ayudó' : a < b ? ' → la base funcionó mejor' : ''}</p>`; })() : '';
    const cambios = !cb.semanas ? vacio('Aparece cuando se publique la base de la temporada.')
      : `<p class="tp-ind-num"><b>${cb.cambiadas || 0}</b> de ${cb.semanas} semanas · ${pct(cb.cambiadas, cb.semanas)}%</p>
        ${(cb.motivos || []).length ? `<ul class="tp-ind-chips">${cb.motivos.map(m => `<li>${esc(m.motivo)} <b>${m.n}</b></li>`).join('')}</ul>` : '<p class="tp-ind-vacio">Nadie ha cambiado la base todavía.</p>'}
        ${(cb.categorias || []).length ? `<p class="tp-ind-sub">${cb.categorias.map(x => `${esc(x.name)} ${x.n}`).join(' · ')}</p>` : ''}${comp}`;
    // 3) Evolución inicial → final
    const vs = ev.vertientes || [];
    const evolucion = vs.length ? `<ul class="tp-ind-lista">${VERTIENTES.map(([k, nom]) => { const x = vs.find(y => y.key === k); if (!x) return '';
        const d = Number(x.delta) || 0, txt = `${d > 0 ? '+' : ''}${String(d).replace('.', ',')}`;
        return `<li><span>${nom}</span>${barra(50 + d * 12.5, d > 0.25 ? 'ok' : d < -0.25 ? 'ojo' : '')}<b>${txt}</b><small>${x.sube} ${x.sube === 1 ? 'subió' : 'subieron'}</small></li>`; }).join('')}</ul>
        <p class="tp-ind-sub">Promedio del equipo, de la inicial a la final (escala 1 a 5). ${ev.final || 0} con las dos evaluaciones.</p>`
      : vacio(ev.inicial ? `${ev.inicial} con evaluación inicial. La comparación aparece con la final.` : 'Aparece con la evaluación inicial y la final.');
    // 0) ¿Se entrenó? (h196): lo planeado contra lo que pasó. Sin lista no es
    // "no se entrenó": es un registro que falta.
    const entreno = !ses || !ses.total ? vacio('Aparece cuando pasen las primeras sesiones de la temporada.')
      : `<p class="tp-ind-num"><b>${ses.impartidas}</b> de ${ses.total} sesiones impartidas · ${pct(ses.impartidas, ses.total)}%</p>
        <ul class="tp-ind-chips"><li>No se entrenó <b>${ses.noSeEntreno}</b></li><li>Sin lista <b>${ses.sinRegistro}</b></li></ul>
        ${(ses.motivos || []).length ? `<p class="tp-ind-sub">${ses.motivos.map(m => `${esc(m.motivo)} ${m.n}`).join(' · ')}</p>` : ''}`;
    caja.innerHTML = `<h2>Indicadores</h2>
      <div class="tp-ind-grid">
        <article class="tp-ind-card"><h3>¿Qué les funcionó?</h3>${funciono}</article>
        <article class="tp-ind-card"><h3>Cambios a la base</h3>${cambios}</article>
        <article class="tp-ind-card"><h3>¿Mejoraron?</h3>${evolucion}</article>
        <article class="tp-ind-card"><h3>¿Se entrenó?</h3>${entreno}</article>
      </div>`;
  }

  function hojaAyuda() {
    const s = data.season, copas = (data.copas || []).map(x => `${x.name} · ${corto(x.startsOn)}`).join(', ');
    abreHoja('¿Cómo funciona la temporada?', `<ol class="tp-ayuda">
        <li><b>Vuelta 1 · Enamorar</b><span>12 semanas. Lo que más les gusta a los niños primero (Baby: Descubrir).</span></li>
        <li><b>Vuelta 2 · Competir</b><span>12 semanas. Lo que más ayuda a ganar partidos (Baby: Jugar con otros).</span></li>
        <li><b>Copa y Festival Baby</b><span>Las 2 últimas semanas${copas ? `: ${esc(copas)}` : ''}. En Baby todos juegan y hay medalla para todos.</span></li>
        <li><b>La base</b><span>Dirección la publica para todo el semestre. Se puede cambiar una semana, pero siempre con su motivo.</span></li>
        <li><b>Proponer otro Reto</b><span>El profe de la categoría toca una semana que no ha empezado, elige otro Reto y dice por qué. Dirección lo aprueba con un toque y el profe recibe la respuesta.</span></li>
        <li><b>Pausas</b><span>Si una semana no se entrena, lo que sigue se recorre una semana.</span></li>
        <li><b>Indicadores</b><span>Qué Reto les funcionó (el "¿Les funcionó?" de cada sesión), cuánto se cambió la base y si sirvió, y cuánto mejoró el equipo de la evaluación inicial a la final.</span></li></ol>
      <p class="fm-paso-eti">LOS COLORES</p>
      <p class="tp-leyenda"><span><i class="tp-c publicada"></i>Publicada</span><span><i class="tp-c base"></i>Base sin publicar</span><span><i class="tp-c publicada cambio"></i>Cambió la base</span><span><i class="tp-c publicada propuesta"></i>Propuesta de un profe</span><span><i class="tp-c pausa"></i>Pausa</span><span><i class="tp-c cierre">${COPA}</i>Copa</span><span><i class="tp-c cierre">${FIESTA}</i>Festival Baby</span></p>
      <p class="fm-ayuda">${esc(s.name)}: ${esc(corto(s.startsOn))} – ${esc(corto(s.endsOn, { day: 'numeric', month: 'short', year: 'numeric' }))}.</p>`);
    document.getElementById('fmHoja').onclick = e => { if (e.target.id === 'fmHoja' || e.target.closest('[data-cerrar]')) cierraHoja(); };
  }

  function hojaFechas() {
    const s = data.season;
    abreHoja(`Fechas de ${s.name}`, `<p class="fm-ayuda">La temporada arranca en lunes y termina en domingo. Las 2 últimas semanas son la Copa y el Festival Baby.</p>
      <label class="fm-campo"><span>Arranca (lunes)</span><input type="date" id="tpDesde" value="${esc(s.startsOn)}"></label>
      <label class="fm-campo"><span>Termina (domingo)</span><input type="date" id="tpHasta" value="${esc(s.endsOn)}"></label>
      <p class="fm-ayuda">Pausas: ${(s.pausas || []).length ? esc(s.pausas.map(p => corto(p)).join(', ')) : 'ninguna'}. Para pausar una semana, tócala en el tablero.</p>`,
      '<button type="button" class="primary" data-tp-fechas-ok>Guardar fechas</button>');
    document.getElementById('fmHoja').onclick = async e => {
      if (e.target.id === 'fmHoja' || e.target.closest('[data-cerrar]')) { cierraHoja(); return; }
      if (!e.target.closest('[data-tp-fechas-ok]')) return;
      try {
        await rpc('v2_save_season', { organization_id: org, season_id: s.id, starts_on: document.getElementById('tpDesde').value, ends_on: document.getElementById('tpHasta').value });
        cierraHoja(); aviso('Fechas guardadas.'); await carga(s.id);
      } catch (er) { aviso(errorDe(er), 'error'); }
    };
  }

  v.onclick = e => {
    const sb = e.target.closest('[data-tp-season]'); if (sb) { carga(sb.dataset.tpSeason); return; }
    const pb = e.target.closest('[data-tp-publicar]'); if (pb) { publicaBase(pb); return; }
    if (e.target.closest('[data-tp-fechas]')) { hojaFechas(); return; }
    if (e.target.closest('[data-tp-ayuda]')) { hojaAyuda(); return; }
    if (e.target.closest('[data-tp-props]')) { const p0 = props.proposals[0]; if (p0) hojaSemana(p0.categoryId, p0.weekStart); return; }
    const c = e.target.closest('[data-tp-cat]'); if (c) { hojaSemana(c.dataset.tpCat, c.dataset.tpW); return; }
  };
  await carga(null);
}
