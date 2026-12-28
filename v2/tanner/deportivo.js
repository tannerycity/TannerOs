// Pestaña Deportivo: asistencia, partidos, la última evaluación (Perfil Tanner)
// y su historia en el club. Es donde entran los profes, que no ven dinero.
//
// Todo llega después del primer pintado: si algo falla, su bloque lo dice y lo
// demás se ve igual.
import { TANNER_DIMENSIONS } from '/v2/evaluation-guidance.js';
import { montaEvaluacion, radarPoint } from '/v2/tanner/evaluacion.js';

const num = v => { if (v == null || v === '') return null; const n = Number(v); return Number.isFinite(n) ? n : null; };
const NIVEL = ['', 'En formación', 'Tomando ritmo', 'En nivel', 'Sobresale', 'Alto nivel'];
const LLAVES = TANNER_DIMENSIONS.map(d => d.key);

// Los datos de la metodología van en el primer renglón de las notas.
export function metaDe(e) {
  const m = String(e?.notes || '').split('\n')[0].match(/^\[TC_1\.0\]\s+(\{.*\})$/);
  if (!m) return null; try { return JSON.parse(m[1]); } catch { return null; }
}
// Sólo cuentan las evaluaciones en escala 1 a 5: las viejas eran de 10.
export function esPerfilTanner(e) {
  if (metaDe(e)?.methodology_version === 'TC_1.0') return true;
  const v = LLAVES.map(k => num(e?.scores?.[k])).filter(x => x != null);
  return v.length > 0 && v.every(x => x >= 1 && x <= 5);
}

/* Último entrenamiento (23/12/2026). Presidencia: "me gustaría que aquí
   pudiera ver la fecha de su último entrenamiento". Sale de las listas: la
   sesión más reciente en la que estuvo (presente o tarde), en hora de León. */
const TZ = 'America/Mexico_City';
const diaLocal = iso => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));
export function ultimoEntreno(history, ahora = new Date()) {
  const vino = (history || []).filter(h => (h.status === 'present' || h.status === 'late') && h.startsAt)
    .sort((a, b) => String(b.startsAt).localeCompare(String(a.startsAt)))[0];
  if (!vino) return null;
  const dia = diaLocal(vino.startsAt), hoy = diaLocal(ahora.toISOString());
  const dias = Math.round((new Date(`${hoy}T12:00:00Z`) - new Date(`${dia}T12:00:00Z`)) / 864e5);
  // Faltas con lista después de esa vez: ayudan a leer si dejó de venir.
  const faltas = (history || []).filter(h => h.status === 'absent' && h.startsAt && String(h.startsAt) > String(vino.startsAt)).length;
  return { dia, dias, faltas, categoria: vino.categoryName || '' };
}
export function textoUltimo(u) {
  if (!u) return null;
  const fecha = new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${u.dia}T12:00:00Z`)).replace(/\./g, '');
  const cuando = u.dias <= 0 ? 'Hoy' : u.dias === 1 ? 'Ayer' : `Hace ${u.dias} días`;
  return { fecha, cuando, sub: `Vino el ${fecha}${u.faltas ? ` · después faltó ${u.faltas === 1 ? '1 vez' : `${u.faltas} veces`}` : ''}` };
}

export function montaDeportivo(api) {
  const { rpc, ctx, org, playerId, esc, fila, grupo, fmtDate, datos, puedeEvaluar, asistencia, avisar, amable, irA } = api;
  const $ = id => document.getElementById(id);
  let d = null, vuelta = 0;
  const evaluacion = montaEvaluacion({ rpc, ctx, esc, amable, jugador: () => datos().perfil?.player,
    // Al siguiente de su categoría, con la hoja ya abierta.
    alGuardar: async sigue => {
      if (sigue) { irA(`/tanner/?id=${encodeURIComponent(sigue.id)}&evaluar=sigue#deportivo`); return; }
      const caja = $('inlineEvaluation'); caja.classList.add('hidden'); caja.innerHTML = '';
      avisar('Evaluación guardada.'); await carga();
    } });

  async function carga() {
    const v = ++vuelta, iso = x => x.toISOString().slice(0, 10), callado = p => p.catch(() => null);
    const [sports, asis, gk, acs, notas] = await Promise.all([
      callado(rpc('v2_player_sports', { organization_id: org, player_id: playerId })),
      asistencia() ? callado(rpc('v2_attendance_player', { organization_id: org, player_id: playerId, from_date: iso(new Date(Date.now() - 30 * 86400000)), to_date: iso(new Date()) })) : null,
      callado(rpc('v2_goalkeepers', { organization_id: org })), callado(rpc('v2_academies', { organization_id: org })),
      callado(rpc('v2_player_notes', { organization_id: org, player_id: playerId }))
    ]);
    if (v !== vuelta) return;
    // Si en 30 días no vino a ninguno, se busca su última vez en el último año.
    let ultimo = ultimoEntreno(asis?.history);
    if (asistencia() && asis && !ultimo) {
      const viejo = await callado(rpc('v2_attendance_player', { organization_id: org, player_id: playerId, from_date: iso(new Date(Date.now() - 365 * 86400000)), to_date: iso(new Date()) }));
      if (v !== vuelta) return;
      ultimo = ultimoEntreno(viejo?.history);
    }
    d = { ultimo, notas, sports, asis, gk: (gk || []).find(x => x.id === playerId), academia: (acs || []).find(a => a.academy_type === 'goalkeeper' && a.status === 'active') };
    pinta();
  }

  function radar(s, antes) {
    const pts = x => LLAVES.map((k, i) => radarPoint(x?.[k], i * 72, 5).map(n => n.toFixed(1)).join(',')).join(' ');
    return `<svg class="dep-radar" viewBox="0 0 300 280" role="img" aria-label="Las cinco dimensiones"><polygon class="red" points="150,30 250,103 212,220 88,220 50,103"/><polygon class="red" points="150,80 202,118 182,180 118,180 98,118"/>${antes ? `<polygon class="antes" points="${pts(antes)}"/>` : ''}<polygon class="ahora" points="${pts(s)}"/>${[[150, 20, 'middle'], [256, 100, 'start'], [218, 244, 'middle'], [82, 244, 'middle'], [44, 100, 'end']].map(([x, y, a], i) => `<text x="${x}" y="${y}" text-anchor="${a}">${esc(TANNER_DIMENSIONS[i].name)}</text>`).join('')}</svg>`;
  }
  function perfilTanner() {
    const boton = puedeEvaluar() ? `<button type="button" class="tan-btn" data-kind="pay" data-evaluar>Evaluar</button>` : '';
    const cabeza = t => `<section class="tan-grupo dep-perfil"><div class="tan-grupo-cab"><h2 class="tan-grupo-tit">Perfil Tanner</h2>${boton}</div>${t}</section>`;
    if (!d.sports) return cabeza('<div class="tan-lista"><p class="dep-vacio">No pudimos cargar su evaluación. Vuelve a abrir la pantalla.</p></div>');
    const evs = (d.sports.evaluations || []).filter(esPerfilTanner), e = evs[0];
    if (!e) return cabeza('<div class="tan-lista"><p class="dep-vacio">Todavía no se le ha evaluado.</p></div>');
    const s = e.scores || {}, meta = metaDe(e), previa = evs[1], mp = metaDe(previa);
    // Sólo se compara contra la anterior si es de la misma etapa.
    const antes = previa && (!meta?.category || !mp?.category || meta.category === mp.category) ? previa.scores : null;
    const barras = TANNER_DIMENSIONS.map(({ key, name, claim }) => {
      const n = num(s[key]), a = num(antes?.[key]), flecha = n == null || a == null ? '' : n > a ? ' ↑' : n < a ? ' ↓' : '';
      return `<div class="dep-dim" data-dim="${key}"><span><b>${esc(name)}</b><small>${esc(claim)}</small></span><em>${n == null ? 'Sin evidencia' : `${n} · ${NIVEL[Math.round(n)] || ''}${flecha}`}</em><i><u style="width:${n == null ? 0 : Math.min(5, Math.max(0, n)) * 20}%"></u></i></div>`;
    }).join('');
    const gk = Object.entries({ Manos: s.goalkeeper?.manos, Colocación: s.goalkeeper?.colocacion, Aéreo: s.goalkeeper?.aereo, Pies: s.goalkeeper?.pies, Mando: s.goalkeeper?.mando }).filter(([, v]) => num(v) != null);
    const metas = [['Fortaleza', meta?.strength], ['Prioridad', meta?.priority], ['Superpoder', meta?.superpower], ['Objetivo deportivo', meta ? (e.sportsObjective !== meta.priority ? e.sportsObjective : '') : e.sportsObjective], ['Objetivo formativo', e.formativeObjective], ['Portero', gk.map(([k, v]) => `${k} ${num(v)}/10`).join(' · ')]].filter(([, v]) => v);
    const publica = 'publishedAt' in e ? `<div class="dep-publica"><span data-ok="${e.publishedAt ? 1 : 0}">${e.publishedAt ? 'La familia ya la ve' : 'La familia aún no la ve'}</span>${d.sports.canPublish && e.id ? `<button type="button" class="tan-pill" data-publicar="${e.publishedAt ? 0 : 1}" data-id="${esc(e.id)}">${e.publishedAt ? 'Retirar del portal' : 'Publicar a la familia'}</button>` : ''}</div>` : '';
    return cabeza(`<div class="tan-lista dep-caja"><p class="dep-fecha">Evaluado el ${esc(fmtDate(e.date || e.evaluatedOn || e.evaluated_on))}${meta?.category ? ` · ${esc(meta.category)}` : ''}</p><div class="dep-cols">${radar(s, antes)}<div class="dep-dims">${barras}</div></div>${metas.length ? `<dl class="dep-metas">${metas.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}${publica}</div>`);
  }
  function actividad() {
    const filas = [], c = d.asis?.current, s = d.sports?.summary || {};
    if (asistencia()) filas.push(c?.scheduled > 0 ? fila({ icono: 'calendar', tono: 'azul', titulo: 'Asistencia, 30 días', sub: `${c.attended || 0} de ${c.marked ?? c.scheduled} con lista${Number(c.unmarked) > 0 ? ` · ${c.unmarked} sin lista` : ''}`, valor: `${Math.round(c.pct)}%`, accion: false }) : fila({ icono: 'calendar', tono: 'gris', titulo: 'Asistencia, 30 días', valor: 'Sin registros', vacio: true, accion: false }));
    if (asistencia() && d.asis) {
      const u = textoUltimo(d.ultimo);
      filas.push(u ? fila({ icono: 'calendar', tono: d.ultimo.dias > 14 ? 'rojo' : 'verde', titulo: 'Último entrenamiento', sub: u.sub, valor: u.cuando, accion: false })
        : fila({ icono: 'calendar', tono: 'gris', titulo: 'Último entrenamiento', sub: 'Sin asistencia registrada en el último año', accion: false }));
    }
    if (d.sports) { const n = Number(s.played || 0); filas.push(fila({ icono: 'star', tono: n ? 'verde' : 'gris', titulo: 'Partidos', sub: n ? `${Number(s.minutes || 0)} minutos · ${Number(s.goals || 0)} goles · ${Number(s.assists || 0)} pases de gol` : '', valor: n ? String(n) : 'Ninguno', vacio: !n, accion: false })); }
    if (d.gk) filas.push(fila({ icono: 'shield', tono: 'azul', titulo: d.gk.inAcademy ? 'Entrena con porteros' : 'Portero, sin entrenamiento de porteros', sub: d.gk.inAcademy ? [d.academia?.schedule?.days, d.academia?.schedule?.time].filter(Boolean).join(' ') : '', accion: false }));
    return grupo('Actividad', filas);
  }
  /* Notas del profe (h193): observación continua entre evaluaciones. Sólo
     staff de su categoría y Dirección; la familia nunca las ve. Sin permiso,
     la sección no sale. */
  function notasProfe() {
    if (!Array.isArray(d.notas)) return '';
    const corta = iso => new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'America/Mexico_City' }).format(new Date(iso));
    const lista = d.notas.length ? d.notas.slice(0, 8).map(n => `<li><strong>${esc(n.body)}</strong><small>${esc(corta(n.at))} · ${esc(n.by)}</small></li>`).join('')
      : '<li class="dep-vacio">Sin notas todavía. Lo que observes entre evaluaciones va aquí.</li>';
    return `<section class="tan-grupo dep-notas"><div class="tan-grupo-cab"><h2 class="tan-grupo-tit">Notas del profe</h2></div>
      <ol class="tan-lista dep-linea">${lista}</ol>
      <form class="dep-nota-form" data-nota-form><textarea name="nota" maxlength="280" rows="2" placeholder="Nota rápida: lo que viste hoy" aria-label="Nota rápida"></textarea>
      <button type="submit" class="tan-pill">Guardar nota</button><small>La ven sus profes y Dirección. La familia no.</small></form></section>`;
  }
  function historia() {
    const t = datos().historia?.timeline || [];
    if (!t.length) return '';
    return `<section class="tan-grupo"><h2 class="tan-grupo-tit">Su historia en el club</h2><ol class="tan-lista dep-linea">${t.slice(0, 12).map(e => `<li><strong>${esc(e.title)}</strong><small>${esc(fmtDate(e.date))}${e.detail ? ` · ${esc(e.detail)}` : ''}</small></li>`).join('')}</ol></section>`;
  }
  function pinta() {
    const caja = $('tanDeportivo'); if (!caja) return;
    caja.innerHTML = d ? `${perfilTanner()}${notasProfe()}${actividad()}${historia()}` : '<p class="dep-vacio">Cargando…</p>';
  }

  function evalua(aviso = '') {
    // Dos veces no se abre: se perdería lo que ya marcó.
    if (!puedeEvaluar() || !$('inlineEvaluation')?.classList.contains('hidden')) return;
    evaluacion.abre(); if (aviso) evaluacion.avisa(aviso);
  }
  document.addEventListener('submit', async e => {
    const f = e.target.closest?.('[data-nota-form]'); if (!f) return;
    e.preventDefault();
    const t = f.nota.value.trim(); if (!t) return;
    const b = f.querySelector('button'); b.disabled = true;
    try { await rpc('v2_add_player_note', { organization_id: org, player_id: playerId, body: t }); avisar('Nota guardada.'); await carga(); }
    catch (err) { b.disabled = false; avisar(amable(err)); }
  });
  document.addEventListener('click', async e => {
    if (e.target.closest?.('[data-evaluar]')) { api.muestra(); evalua(); return; }
    const b = e.target.closest?.('[data-publicar]'); if (!b) return;
    b.disabled = true;
    try { await rpc('v2_publish_player_evaluation', { organization_id: org, evaluation_id: b.dataset.id, publish: b.dataset.publicar === '1' }); avisar(b.dataset.publicar === '1' ? 'La familia ya la puede ver.' : 'Se retiró del portal.'); await carga(); }
    catch (err) { b.disabled = false; avisar(amable(err)); }
  });
  return { carga, pinta, evalua, html: () => '<section id="inlineEvaluation" class="inline-evaluation hidden" aria-labelledby="inlineEvaluationTitle"></section><div id="tanDeportivo"></div>' };
}
