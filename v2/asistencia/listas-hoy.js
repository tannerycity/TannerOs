// Listas de hoy (26/12/2026): la misión diaria de Asistencia.
// Presidencia: "como un videojuego... botones grandes". Los datos: en
// noviembre 7 de 22 listas no se pasaron; desde el 30/11 el horario crea las
// listas solas, así que se sabe cuáles tocan cada día.
//
// Sin imports: se prueba sola en scripts/qa-listas-hoy.mjs.

const pad = v => String(v).padStart(2, '0');
export const diaLocal = v => {
  const d = new Date(v);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

// Pasada: alguien marcó a un presente, o se guardó como terminada. Una lista
// guardada con todos ausentes queda "completed", así que también cuenta.
export const estaPasada = s => Number(s?.present_count || 0) > 0 || s?.status === 'completed';

/**
 * sessions: las de v2_attendance_sessions.
 * hoy: 'YYYY-MM-DD' del día local.
 * categorias: Set de category_id que le tocan a quien abre (null = todas).
 * diasAtras: cuántos días pasados se revisan (sin contar hoy).
 */
export function listasDeHoy(sessions, { hoy, categorias = null, diasAtras = 7, dia = diaLocal } = {}) {
  const desde = (() => {
    const d = new Date(`${hoy}T12:00:00`);
    d.setDate(d.getDate() - diasAtras);
    return diaLocal(d);
  })();
  const cuenta = (sessions || []).filter(s =>
    s && s.starts_at && s.status !== 'cancelled'
    && (!categorias || categorias.has(s.category_id)));
  const porHora = (a, b) => String(a.starts_at).localeCompare(String(b.starts_at));
  const deHoy = cuenta.filter(s => dia(s.starts_at) === hoy).sort(porHora);
  const atrasadas = cuenta
    .filter(s => { const d = dia(s.starts_at); return d < hoy && d >= desde && !estaPasada(s); })
    .sort((a, b) => porHora(b, a)); // la más reciente primero: es la que todavía se recuerda
  const hechas = deHoy.filter(estaPasada).length;
  const pendientesHoy = deHoy.filter(s => !estaPasada(s));
  const siguiente = pendientesHoy[0] || atrasadas[0] || null;
  let estado;
  if (!deHoy.length && !atrasadas.length) estado = 'sin_listas';
  else if (pendientesHoy.length) estado = 'pendiente';
  else if (atrasadas.length) estado = 'atrasadas';
  else estado = 'completo';
  return {
    estado,
    hoy: deHoy,
    total: deHoy.length,
    hechas,
    atrasadas,
    siguiente,
    siguienteEsDeHoy: !!siguiente && dia(siguiente.starts_at) === hoy,
  };
}

// La barra: una rayita por lista de hoy.
export function barraDeHoy(r) {
  const siguienteId = r.siguienteEsDeHoy ? (r.siguiente.session_id || r.siguiente.id) : null;
  return r.hoy.map(s => estaPasada(s) ? 'hecho'
    : ((s.session_id || s.id) === siguienteId ? 'siguiente' : ''));
}

export const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
