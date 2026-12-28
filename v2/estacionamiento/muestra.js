/* Semana muestra en Estacionamiento (28/12/2026, h184). Presidencia: "poder ver
   cuáles vienen a su primer día y tener esa trazabilidad". Sin DOM: entra la
   lista de v2_parking_trials y sale el HTML. */
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const dia = (d, o) => new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', ...o }).format(new Date(`${d}T12:00:00Z`)).replace(/[.,]/g, '');
const hora = iso => new Intl.DateTimeFormat('es-MX', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Mexico_City' }).format(new Date(iso)).replace(/\.$/, '');
export const hoyEnLeon = (ahora = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City', year: 'numeric', month: '2-digit', day: '2-digit' }).format(ahora);

// Hoy, los que siguen (con su próximo día) y los que ya terminaron.
export function reparte(lista, hoy = hoyEnLeon()) {
  const g = { hoy: [], siguen: [], listos: [] };
  for (const t of lista || []) {
    const dias = (t.dias || []).map(d => d.dia), entro = (t.entradas || []).find(e => e.dia === hoy);
    if (entro || dias.includes(hoy)) g.hoy.push({ ...t, entro, primero: dias[0] === hoy });
    else if (t.estado === 'muestra_terminada') g.listos.push(t);
    else g.siguen.push({ ...t, proximo: dias.find(d => d > hoy) || null });
  }
  g.hoy.sort((a, b) => Boolean(a.entro) - Boolean(b.entro) || Number(b.primero) - Number(a.primero));
  g.siguen.sort((a, b) => String(a.proximo || '9').localeCompare(String(b.proximo || '9')));
  return g;
}

function tarjeta(t, hoy) {
  const n = (t.dias || []).findIndex(d => d.dia === hoy) + 1;
  const [tono, sello] = t.entro ? ['ok', `Entró ${hora(t.entro.at)}`]
    : n ? ['wait', t.primero ? 'Primer día' : `Día ${n} de ${t.total}`]
    : t.estado === 'muestra_terminada' ? ['off', `Vino ${t.usados} de ${t.total}`]
    : ['next', t.proximo ? `${t.usados ? 'Vuelve' : 'Primer día'} ${dia(t.proximo, { weekday: 'short', day: 'numeric', month: 'short' })}` : 'Sin día todavía'];
  const pasos = (t.dias || []).map(d => {
    const e = (t.entradas || []).find(x => x.dia === d.dia), paso = d.dia < hoy;
    return `<li data-t="${e ? 'ok' : paso ? 'off' : 'next'}"><b>${esc(dia(d.dia, { weekday: 'short', day: 'numeric' }))}</b><small>${e ? `${esc(hora(e.at))}${e.quien ? `<br>${esc(e.quien)}` : ''}` : paso ? 'No entró' : d.dia === hoy ? 'Hoy' : 'Falta'}</small></li>`;
  }).join('');
  return `<article class="pk-mu" data-tone="${tono}"><header><span class="pk-mu-placa">${esc(t.placas)}</span><span class="pk-mu-sello">${esc(sello)}</span></header><p><strong>${esc(t.vehiculo)}</strong><span>${esc([t.nombre, t.categoria].filter(Boolean).join(' · '))}</span></p>${pasos ? `<ol>${pasos}</ol>` : ''}</article>`;
}

export function vistaMuestra(lista, hoy = hoyEnLeon()) {
  if (lista === null) return '<div class="pk-calm" role="alert"><strong>No se pudo cargar</strong><small>Revisa tu conexión y vuelve a entrar.</small></div>';
  const g = reparte(lista, hoy), sec = (t, f) => (f.length ? `<div class="pk-group"><h3>${t}</h3><small>${f.length}</small></div><div class="pk-mu-lista">${f.map(x => tarjeta(x, hoy)).join('')}</div>` : '');
  if (!lista.length) return '<div class="pk-calm"><strong>Nadie en semana muestra</strong><small>Cuando una familia se registre con su coche o moto, aparece aquí.</small></div>';
  return `<div class="pk-padron-head"><div><h2>Semana muestra</h2><small>No pagan estacionamiento en sus días. Baby Tanner 3, Tanners 4.</small></div></div>${g.hoy.length ? '' : '<p class="pk-hint">Hoy no viene nadie de muestra.</p>'}${sec('Vienen hoy', g.hoy)}${sec('Los que siguen', g.siguen)}${sec('Ya terminaron', g.listos)}`;
}
