/* CADENA DEL CLUB (30/11/2026). Presidencia: "todo es una cadenita: los profes
   tienen que llenar sus entrenamientos; si no, al director deportivo le tiene
   que salir para que les esté diciendo, y él tiene que llenar el mes. Y los que
   somos Presidencia necesitamos ver que hayan hecho todo lo demás."

   La tarjeta del Inicio para Presidencia y Dirección deportiva: los eslabones
   en orden (plan del mes → retos de la semana → planes de los profes → listas),
   cada uno con su estado y a dónde ir a arreglarlo. Lee v2_club_chain; a
   cualquier otro rol el servidor le dice que no y la tarjeta no sale.
   htmlCadena() no toca la pantalla: se prueba en node (qa-cadena.mjs). */

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cap = (t) => String(t || '').charAt(0).toUpperCase() + String(t || '').slice(1);
const n = (v) => Number(v || 0);

/* Cada eslabón: { key, titulo, quien, estado: 'ok'|'pendiente'|'tarde', resumen, detalle[], href } */
export function eslabones(d) {
  if (!d) return [];
  const hoy = String(d.today || '').slice(0, 10), dia = Number(hoy.slice(8, 10)) || 1;
  const out = [];

  if (d.requirePlan) {
    const act = d.plan?.current || {}, sig = d.plan?.next || {};
    const lim = String(sig.deadline || '').slice(0, 10), venceDia = Number(lim.slice(8, 10)) || 24;
    let estado = 'ok', resumen = '', detalle = [];
    if (!act.published && dia <= 7) { estado = 'tarde'; resumen = `${cap(act.name)} sin publicar`; detalle.push('La agenda pública dice "en preparación".'); }
    else if (sig.published) { resumen = `${cap(sig.name)} publicado`; }
    else if (lim && hoy > lim) { estado = 'tarde'; resumen = `${cap(sig.name)} sin publicar · venció el ${venceDia}`; }
    else if (dia >= 15) { estado = 'pendiente'; resumen = `${cap(sig.name)} sin publicar · vence el ${venceDia}`; }
    else { estado = act.published ? 'ok' : 'pendiente'; resumen = act.published ? `${cap(act.name)} publicado` : `${cap(act.name)} sin publicar`; detalle.push(`${cap(sig.name)} se publica antes del ${venceDia}.`); }
    out.push({ key: 'plan', titulo: 'Plan del mes', quien: 'Dirección deportiva', estado, resumen, detalle, href: '/calendario/' });
  }

  const re = d.retos || {}, ra = re.esta || {}, rs = re.siguiente || {};
  if (n(ra.total) || n(rs.total)) {
    const faltaEsta = n(ra.total) - n(ra.published), faltaSig = n(rs.total) - n(rs.published);
    const estado = faltaEsta > 0 ? 'tarde' : faltaSig > 0 ? 'pendiente' : 'ok';
    out.push({ key: 'retos', titulo: 'Retos de la semana', quien: 'Dirección deportiva', estado,
      resumen: `Esta semana ${n(ra.published)}/${n(ra.total)} · la siguiente ${n(rs.published)}/${n(rs.total)}`,
      detalle: faltaSig > 0 ? ['La siguiente semana se publica a más tardar el viernes.'] : [], href: '/formacion/' });
  }

  const pl = d.planes || {}, pe = pl.esta || {}, ps = pl.siguiente || {};
  if (n(pe.total) || n(ps.total)) {
    const faltaEsta = n(pe.total) - n(pe.ready), faltaSig = n(ps.total) - n(ps.ready);
    const estado = faltaEsta > 0 ? 'tarde' : faltaSig > 0 ? 'pendiente' : 'ok';
    out.push({ key: 'planes', titulo: 'Planes de los profes', quien: 'Formadores', estado,
      resumen: `Esta semana ${n(pe.ready)}/${n(pe.total)} · la siguiente ${n(ps.ready)}/${n(ps.total)}`,
      detalle: (pl.pendientes || []).map((p) => `${p.category}: ${p.missing} sin plan${p.coaches ? ` · ${p.coaches}` : ''}`), href: '/formacion/' });
  }

  const li = d.listas || {};
  if (n(li.total)) {
    const falta = n(li.total) - n(li.taken);
    out.push({ key: 'listas', titulo: 'Listas tomadas', quien: 'Formadores', estado: falta > 0 ? 'tarde' : 'ok',
      resumen: `${n(li.taken)}/${n(li.total)} de esta semana`, detalle: falta > 0 ? [falta === 1 ? '1 entrenamiento ya pasó sin lista.' : `${falta} entrenamientos ya pasaron sin lista.`] : [], href: '/asistencia/' });
  }
  return out;
}

const ETQ = { ok: 'Al día', pendiente: 'Pendiente', tarde: 'Atrasado' };
export function htmlCadena(d) {
  const lista = eslabones(d);
  if (!lista.length) return '';
  const alDia = lista.filter((e) => e.estado === 'ok').length;
  /* 14/12/2026: "que sea como un videojuego... te falta esto y esto". La
     cadena es el camino del club: cada eslabón al día es una jugada ganada. */
  const pct = Math.round((alDia / lista.length) * 100);
  return `<div class="tos-panel-head"><div><h2>Camino del club</h2><div class="tos-user-note">Plan del mes → Retos → Planes de los profes → Listas. ${alDia === lista.length ? 'Todo al día.' : `${alDia} de ${lista.length} al día.`}</div>
    <div class="cd-avance"><span class="cd-avance-barra" data-lleno="${alDia === lista.length ? 1 : 0}" role="progressbar" aria-valuemin="0" aria-valuemax="${lista.length}" aria-valuenow="${alDia}" aria-label="Eslabones al día"><i style="width:${pct}%"></i></span><b>${alDia === lista.length ? 'Partido ganado' : `Te ${lista.length - alDia === 1 ? 'falta 1' : `faltan ${lista.length - alDia}`}`}</b></div></div></div>
    <ol class="cd-lista">${lista.map((e, i) => `<li class="cd-eslabon" data-estado="${e.estado}">
      <a href="${esc(e.href)}"><span class="cd-num" aria-hidden="true">${i + 1}</span>
        <span class="cd-txt"><span class="cd-top"><strong>${esc(e.titulo)}</strong><em data-estado="${e.estado}">${ETQ[e.estado]}</em></span>
          <small>${esc(e.quien)} · ${esc(e.resumen)}</small>
          ${e.detalle.length ? `<span class="cd-detalle">${e.detalle.slice(0, 5).map((t) => `<span>${esc(t)}</span>`).join('')}</span>` : ''}
        </span><span class="cd-chevron" aria-hidden="true">›</span></a></li>`).join('')}</ol>`;
}

export async function pintaCadena({ rpc, ctx, box = document.getElementById('cadenaClub') }) {
  if (!box || !ctx) return null;
  let d = null;
  try { d = await rpc('v2_club_chain', { organization_id: ctx.organization_id }); } catch { d = null; }
  const html = htmlCadena(d);
  box.innerHTML = html;
  box.classList.toggle('hidden', !html);
  return d;
}
