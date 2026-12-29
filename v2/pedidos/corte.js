/* El corte de la semana como juego (25/12/2026, corte del viernes fase 3):
   una barra de 4 pasos (Revisar, Mandar, Llegó, Entregado) y la racha de
   viernes seguidos a tiempo. Sin foquitos: texto y una barra dorada. */

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const dia = iso => new Date(`${String(iso).slice(0, 10)}T12:00:00Z`);
const iso = d => d.toISOString().slice(0, 10);
const masDias = (s, n) => { const d = dia(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };

/* Hoy en el club (Ciudad de México), como "YYYY-MM-DD". */
export function hoyEnElClub(ahora = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City', year: 'numeric', month: '2-digit', day: '2-digit' }).format(ahora);
}
/* El lunes de la semana de esa fecha. */
export function lunesDe(s) { const d = dia(s), w = (d.getUTCDay() + 6) % 7; return masDias(s, -w); }

const deLaSemana = (envios, lunes) => (envios || []).filter(e => e && e.batch_type === 'orders' && e.status !== 'cancelled'
  && e.submitted_on && String(e.submitted_on).slice(0, 10) >= lunes && String(e.submitted_on).slice(0, 10) <= masDias(lunes, 6));

/* Viernes seguidos a tiempo: semanas, hacia atrás, con un corte de pedidos
   mandado de lunes a viernes. La semana en curso cuenta si ya se mandó; si
   todavía no llega el sábado, no rompe la racha. */
export function rachaDeCortes(envios, hoy = hoyEnElClub()) {
  const aTiempo = lunes => deLaSemana(envios, lunes).some(e => String(e.submitted_on).slice(0, 10) <= masDias(lunes, 4));
  let lunes = lunesDe(hoy), racha = 0;
  if (aTiempo(lunes)) racha++;
  else if (hoy > masDias(lunes, 4)) return 0;
  for (let i = 0; i < 104; i++) { lunes = masDias(lunes, -7); if (!aTiempo(lunes)) break; racha++; }
  return racha;
}

/* El corte de esta semana en 4 pasos. pedidosDelCorte(batchId) dice cuántos
   pedidos de ese corte faltan por entregar (con el proveedor o en tienda). */
export function pasosDelCorte({ envios, hoy = hoyEnElClub(), porPedir = 0, conFaltas = 0, pendientesDe = () => 0 }) {
  const semana = deLaSemana(envios, lunesDe(hoy)).sort((a, b) => String(b.submitted_on).localeCompare(String(a.submitted_on)));
  const corte = semana[0] || null;
  const mandado = !!corte;
  const llego = !!corte && corte.status === 'received';
  const entregado = llego && pendientesDe(corte.id) === 0;
  const revisado = mandado || (porPedir > 0 && conFaltas === 0);
  const hechos = [revisado, mandado, llego, entregado];
  const paso = hechos.filter(Boolean).length;
  return { corte, hechos, paso, nombres: ['Revisar', 'Mandar', 'Llegó', 'Entregado'] };
}

/* La barra, lista para la tarjeta del paso. */
export function barraDelCorte(p, racha = 0) {
  const fuego = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2c1 3.5-1.5 5-1.5 7.5 0 1.4 1 2.5 2.3 2.5 1.4 0 2.2-1.2 2.2-2.6 2.3 1.8 3.5 4.2 3.5 6.6C18.5 19.7 15.6 22 12 22s-6.5-2.3-6.5-6c0-4.6 4.6-7.3 6.5-14z"/></svg>';
  // p.paso cuenta los pasos hechos; se enseña el que toca ahora (1 a 4).
  const fin = p.paso === 4, ahora = Math.min(p.paso + 1, 4);
  return `<div class="t-semana${fin ? ' fin' : ''}" role="group" aria-label="Esta semana: paso ${ahora} de 4">
    <div class="t-semana-cabeza"><b>${fin ? '¡Semana cerrada: todo entregado!' : `Esta semana · paso ${ahora} de 4`}</b>${racha >= 2 ? `<span class="t-racha">${fuego}${racha} viernes seguidos a tiempo</span>` : ''}</div>
    <ol class="t-semana-pasos">${p.nombres.map((n, i) => `<li class="${p.hechos[i] ? 'hecho' : i === p.paso ? 'actual' : ''}"><i></i><span>${esc(n)}</span></li>`).join('')}</ol></div>`;
}
