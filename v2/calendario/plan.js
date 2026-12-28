/* PLAN DEL MES (fase 4 del Tanner Calendar, 30/11/2026).
 *
 * "Ese es el trabajo del director deportivo: una semana antes de que termine
 * el mes, voy a jugar este partido este día, amistosos, estos entrenamientos
 * sí y estos no porque se cruza una festividad."
 *
 * El borrador ya trae el horario base de cada categoría para todo el mes y los
 * festivos marcados. El director (o Presidencia) quita entrenamientos con su
 * motivo, cierra días para todo el club, pone partidos y eventos, y publica.
 * Hasta que se publica, la agenda pública y el póster dicen "en preparación".
 * Todo lo que se quita es una excepción de Formación: queda quién y por qué.
 */
import { diasDelPlan, revisionAntesDePublicar, plazo, nombreMes, mesesParaPlanear } from '/v2/calendario/plan-logica.js';

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const WD = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const hoyIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const ERRORES = { 'Not authorized': 'Solo Dirección deportiva o Presidencia pueden cambiar el plan.', 'Escribe el motivo': 'Escribe el motivo.', 'Past month': 'Ese mes ya pasó.' };
const amable = (e) => { const t = String(e?.message || e || 'Error'); return ERRORES[t] || t; };

/* rpc: (nombre, params) → data. ctx: v2_my_context. abrirEvento(fechaIso):
   abre el formulario de evento del calendario con la fecha puesta.
   alCambiar(): recarga el calendario de atrás. */
export function montaPlan({ rpc, ctx, abrirEvento, alCambiar }) {
  const box = document.getElementById('planModal');
  const st = { mes: '', plan: null, cat: '', dia: '', formPartido: false, ocupado: false };
  const org = ctx.organization_id;

  const cierra = () => { box.classList.add('hidden'); box.innerHTML = ''; alCambiar && alCambiar(); };

  async function carga(mes) {
    st.mes = mes || st.mes;
    st.plan = await rpc('v2_month_plan', { organization_id: org, month: st.mes });
    pinta();
  }

  async function accion(fn, okMsg) {
    if (st.ocupado) return; st.ocupado = true;
    try { await fn(); await carga(); if (okMsg) aviso(okMsg, 'ok'); }
    catch (e) { aviso(amable(e)); }
    finally { st.ocupado = false; }
  }
  function aviso(t, tipo = 'error') { const el = box.querySelector('#planMsg'); if (!el) return; el.textContent = t; el.dataset.type = tipo; el.hidden = !t; if (tipo === 'ok') setTimeout(() => { el.hidden = true; }, 2500); }

  async function pideMotivo(titulo, sugerido) {
    if (!window.tosPrompt) return sugerido || 'Ajuste del plan';
    return window.tosPrompt({ kicker: 'PLAN DEL MES', title: titulo, message: 'Queda guardado quién lo quitó y por qué.', placeholder: 'Ej. Navidad, partido, cancha ocupada', value: sugerido || '', required: true, requiredText: 'Escribe el motivo', maxlength: 160 });
  }

  function pinta() {
    const p = st.plan, puede = !!p.canPlan, dias = diasDelPlan(p, { categoria: st.cat });
    const rev = revisionAntesDePublicar(p), pl = plazo(p, hoyIso());
    const meses = mesesParaPlanear(hoyIso());
    const offset = dias.length ? dias[0].dow : 0;
    const sel = dias.find((d) => d.date === st.dia);
    const celda = (d) => {
      const n = d.sesiones.length, marcas = [];
      if (d.cerrado) marcas.push('<em class="pl-tag cerrado">Cerrado</em>');
      else if (n) marcas.push(`<em class="pl-tag entreno">${n} entr.</em>`);
      if (d.quitadas.length && !d.cerrado) marcas.push(`<em class="pl-tag quitado">${d.quitadas.length} quit.</em>`);
      if (d.partidos.length) marcas.push(`<em class="pl-tag partido">${d.partidos.length} ${d.partidos.length === 1 ? 'partido' : 'partidos'}</em>`);
      if (d.eventos.length) marcas.push(`<em class="pl-tag evento">${d.eventos.length} evento${d.eventos.length === 1 ? '' : 's'}</em>`);
      const alerta = d.festivo && n ? ' alerta' : '';
      return `<button type="button" class="pl-dia${d.date === st.dia ? ' sel' : ''}${d.festivo ? ' festivo' : ''}${alerta}" data-dia="${d.date}" aria-pressed="${d.date === st.dia}"><b>${d.dia}</b>${d.festivo ? `<small class="pl-fest">${esc(d.festivo.name)}</small>` : ''}${marcas.join('')}</button>`;
    };
    box.innerHTML = `<div class="pl-card" role="dialog" aria-modal="true" aria-labelledby="plTitulo">
      <header class="pl-head ventana-cabeza">
        <div><div class="eyebrow">PLAN DEL MES · DIRECCIÓN DEPORTIVA</div><h2 id="plTitulo">${esc(nombreMes(p.month))}</h2>
          <span class="pl-estado" data-estado="${pl.estado}">${esc(pl.texto)}${p.status === 'published' && p.publishedBy ? ` · ${esc(p.publishedBy)}` : ''}</span></div>
        <button type="button" class="secondary mini ventana-cerrar" data-cerrar aria-label="Cerrar">✕</button>
      </header>
      <div class="pl-meses" role="group" aria-label="Mes">${meses.map((m) => `<button type="button" data-mes="${m}" aria-pressed="${m === String(p.month).slice(0, 10)}">${esc(nombreMes(m))}</button>`).join('')}</div>
      <p class="pl-resumen">${[[rev.entrenamientos,'entrenamiento','entrenamientos'],[rev.quitados,'quitado','quitados'],[rev.partidos,'partido','partidos'],[rev.eventos,'evento','eventos']].map(([n,a,b])=>`<b>${n}</b> ${n===1?a:b}`).join(' · ')}</p>
      ${rev.festivosConEntreno.length ? `<p class="pl-alerta">Revisa los festivos con entrenamiento: ${rev.festivosConEntreno.map((f) => `<button type="button" class="pl-link" data-dia="${f.date}">${esc(f.name)} (${f.sesiones})</button>`).join(', ')}</p>` : ''}
      ${!puede ? '<p class="pl-solo-ver">Solo lectura: lo planean Dirección deportiva y Presidencia.</p>' : ''}
      <div class="pl-cats" role="group" aria-label="Categoría"><button type="button" data-cat="" aria-pressed="${!st.cat}">Todas</button>${(p.categories || []).map((c) => `<button type="button" data-cat="${esc(c.id)}" aria-pressed="${c.id === st.cat}">${esc(c.name)}</button>`).join('')}</div>
      <div class="pl-grid">${WD.map((w) => `<span class="pl-wd">${w}</span>`).join('')}${'<span></span>'.repeat(offset)}${dias.map(celda).join('')}</div>
      <div id="plDia" class="pl-diapanel">${sel ? panelDia(sel, puede) : '<p class="pl-ayuda">Toca un día para quitar entrenamientos, cerrar el club o poner un partido o evento.</p>'}</div>
      <div id="planMsg" class="inline-message" hidden></div>
      ${puede ? `<footer class="pl-pie"><button type="button" class="primary" data-publicar>${p.status === 'published' ? 'Guardar cambios publicados' : `Publicar ${esc(nombreMes(p.month).split(' ')[0])}`}</button></footer>` : ''}
    </div>`;
    conecta();
  }

  function panelDia(d, puede) {
    const f0 = new Date(`${d.date}T12:00:00`).toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }), fecha = f0.charAt(0).toUpperCase() + f0.slice(1);
    const fila = (s) => `<li><span><b>${esc(s.categoria)}</b> · ${esc(s.start)}–${esc(s.end)}${s.venue ? ` · ${esc(s.venue)}` : ''}${s.cambiada ? ' <em class="pl-tag quitado">cambio</em>' : ''}${s.extra ? ' <em class="pl-tag entreno">extra</em>' : ''}</span>${puede && s.slotId ? `<button type="button" class="secondary mini" data-quitar="${esc(s.categoryId)}|${esc(s.slotId)}">Quitar</button>` : ''}</li>`;
    const quitada = (x) => `<li class="pl-quitada"><span><b>${esc(x.categoria)}</b> · ${esc(x.reason || 'Sin motivo')}</span>${puede ? `<button type="button" class="secondary mini" data-regresar="${esc(x.id)}">Regresar</button>` : ''}</li>`;
    const partido = (m) => `<li><span><b>${esc(m.category || 'Partido')}</b>${m.opponent ? ` vs ${esc(m.opponent)}` : ''} · ${esc([m.tournament, m.phase, m.location].filter(Boolean).join(' · '))}</span></li>`;
    const evento = (e) => `<li><span><b>${esc(e.title)}</b>${e.time ? ` · ${esc(e.time)}` : ''}${e.location ? ` · ${esc(e.location)}` : ''}</span></li>`;
    const cats = (st.plan.categories || []).map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
    return `<h3>${esc(fecha)}${d.festivo ? ` <span class="pl-fest-tag">${esc(d.festivo.name)}${d.festivo.oficial ? ' · festivo oficial' : ''}</span>` : ''}</h3>
      ${d.sesiones.length ? `<h4>Entrenamientos</h4><ul class="pl-lista">${d.sesiones.map(fila).join('')}</ul>` : '<p class="pl-ayuda">Sin entrenamientos este día.</p>'}
      ${d.quitadas.length ? `<h4>Quitados</h4><ul class="pl-lista">${d.quitadas.map(quitada).join('')}</ul>` : ''}
      ${d.partidos.length ? `<h4>Partidos</h4><ul class="pl-lista">${d.partidos.map(partido).join('')}</ul>` : ''}
      ${d.eventos.length ? `<h4>Eventos</h4><ul class="pl-lista">${d.eventos.map(evento).join('')}</ul>` : ''}
      ${puede ? `<div class="pl-acciones">
        ${d.cerrado ? '' : `<button type="button" class="secondary" data-cerrar-dia>${d.festivo ? `Sin actividad: ${esc(d.festivo.name)}` : 'Cerrar el día (todo el club)'}</button>`}
        <button type="button" class="secondary" data-nuevo-partido>+ Partido</button>
        <button type="button" class="secondary" data-nuevo-evento>+ Evento</button>
      </div>
      ${st.formPartido ? `<form class="pl-form" data-form-partido>
        <label>Categoría<select name="cat" required>${cats}</select></label>
        <label>Rival<input name="rival" maxlength="120" placeholder="Ej. Leones FC"></label>
        <label>Tipo<select name="tipo"><option value="Liga|">Liga</option><option value="Amistoso|">Amistoso</option><option value="Torneo|">Torneo</option><option value="Liga|Cuartos de final">Cuartos de final</option><option value="Liga|Semifinal">Semifinal</option><option value="Liga|Final">Final</option></select></label>
        <label>Sede<input name="sede" maxlength="160" placeholder="Ej. Local · TC Park"></label>
        <label class="pl-check"><input type="checkbox" name="reemplaza" checked> Ese día no hay entrenamiento para esa categoría</label>
        <button type="submit" class="primary">Guardar partido</button>
      </form>` : ''}` : ''}`;
  }

  function conecta() {
    box.querySelector('[data-cerrar]')?.addEventListener('click', cierra);
    box.querySelectorAll('[data-mes]').forEach((b) => b.addEventListener('click', () => { st.dia = ''; st.formPartido = false; accion(() => carga(b.dataset.mes)); }));
    box.querySelectorAll('[data-cat]').forEach((b) => b.addEventListener('click', () => { st.cat = b.dataset.cat; pinta(); }));
    box.querySelectorAll('[data-dia]').forEach((b) => b.addEventListener('click', () => { st.dia = st.dia === b.dataset.dia && b.classList.contains('pl-dia') ? '' : b.dataset.dia; st.formPartido = false; pinta(); box.querySelector('#plDia')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }));
    box.querySelectorAll('[data-quitar]').forEach((b) => b.addEventListener('click', async () => {
      const [categoryId, slotId] = b.dataset.quitar.split('|');
      const d = diasDelPlan(st.plan).find((x) => x.date === st.dia);
      const motivo = await pideMotivo('¿Por qué no hay entrenamiento?', d?.festivo?.name || '');
      if (!motivo) return;
      accion(() => rpc('v2_add_schedule_exception', { organization_id: org, exception: { date: st.dia, kind: 'cancelacion', categoryId, slotId, reason: motivo } }), 'Entrenamiento quitado.');
    }));
    box.querySelectorAll('[data-regresar]').forEach((b) => b.addEventListener('click', () => {
      accion(() => rpc('v2_void_schedule_exception', { organization_id: org, exception_id: b.dataset.regresar, reason: 'Se regresa en el plan del mes' }), 'Listo, vuelve a estar en el plan.');
    }));
    box.querySelector('[data-cerrar-dia]')?.addEventListener('click', async () => {
      const d = diasDelPlan(st.plan).find((x) => x.date === st.dia);
      const motivo = await pideMotivo('Día sin actividad para todo el club', d?.festivo?.name || '');
      if (!motivo) return;
      accion(() => rpc('v2_add_schedule_exception', { organization_id: org, exception: { date: st.dia, kind: 'cancelacion', reason: motivo } }), 'Día cerrado para todo el club.');
    });
    box.querySelector('[data-nuevo-partido]')?.addEventListener('click', () => { st.formPartido = !st.formPartido; pinta(); });
    box.querySelector('[data-nuevo-evento]')?.addEventListener('click', () => { abrirEvento && abrirEvento(st.dia, () => carga()); });
    box.querySelector('[data-form-partido]')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget), catId = f.get('cat'), cat = (st.plan.categories || []).find((c) => c.id === catId);
      const [torneo, fase] = String(f.get('tipo') || 'Liga|').split('|'), rival = String(f.get('rival') || '').trim();
      accion(async () => {
        const matchId = await rpc('v2_upsert_match', { organization_id: org, match_id: null, match_date: st.dia, category: cat?.name || '', opponent: rival || null, tournament: torneo, phase: fase || null, location: String(f.get('sede') || '').trim() || null, result: null, goals_for: null, goals_against: null, status: 'scheduled', notes: null });
        if (f.get('reemplaza')) {
          await rpc('v2_add_schedule_exception', { organization_id: org, exception: { date: st.dia, kind: torneo === 'Amistoso' ? 'amistoso' : 'partido', categoryId: catId, replacesSession: true, matchId: typeof matchId === 'string' ? matchId : (matchId?.id || null), reason: `${torneo === 'Amistoso' ? 'Amistoso' : 'Partido'}${rival ? ` vs ${rival}` : ''}` } });
        }
        st.formPartido = false;
      }, 'Partido guardado.');
    });
    box.querySelector('[data-publicar]')?.addEventListener('click', async () => {
      const rev = revisionAntesDePublicar(st.plan), mes = nombreMes(st.plan.month);
      const festivos = rev.festivosConEntreno.map((f) => `${f.name} (${f.sesiones})`).join(', ');
      const ok = !window.tosConfirm || await window.tosConfirm({ kicker: 'PLAN DEL MES', title: st.plan.status === 'published' ? `Guardar cambios de ${mes}` : `Publicar ${mes}`,
        message: `${rev.entrenamientos} entrenamientos, ${rev.partidos} partidos y ${rev.eventos} eventos. ${festivos ? `Ojo: hay entrenamientos en festivos: ${festivos}. ` : ''}Se verá en la agenda pública, el póster y la app de las familias.`,
        confirmText: st.plan.status === 'published' ? 'Guardar' : 'Publicar' });
      if (!ok) return;
      accion(() => rpc('v2_publish_month_plan', { organization_id: org, month: st.plan.month }), `${mes} publicado.`);
    });
  }

  /* abrir(mes, dia): desde un día del calendario (28/12/2026) abre ese mes con
     el día ya escogido, listo para quitar entrenamientos o poner un partido.
     Presidencia: "decidimos ayer cancelar algunos entrenamientos y ahí no
     puedo quitarlos". Sin mes: el siguiente, como antes. */
  return async function abrir(mes, dia = '') {
    box.classList.remove('hidden');
    box.innerHTML = '<div class="pl-card"><p class="muted">Cargando el plan…</p></div>';
    st.dia = dia || ''; st.cat = ''; st.formPartido = false;
    try {
      await carga(mes || (dia ? `${dia.slice(0, 7)}-01` : mesesParaPlanear(hoyIso())[1]));
      if (dia) box.querySelector('#plDia')?.scrollIntoView({ block: 'start' });
    }
    catch (e) { box.innerHTML = `<div class="pl-card"><p>${esc(amable(e))}</p><button type="button" class="secondary" data-cerrar>Cerrar</button></div>`; box.querySelector('[data-cerrar]').addEventListener('click', cierra); }
  };
}
