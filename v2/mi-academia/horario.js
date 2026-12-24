// El horario del grupo ("Martes y Jueves", "5:00 a 6:00 pm") dice solo si hoy
// toca y cuándo es el siguiente: el profe ya no agenda para pasar lista.
const DIAS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
const plano = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export function diasDe(horario) {
  const t = plano(horario?.days);
  return DIAS.map((d, i) => (t.includes(d) ? i : -1)).filter(i => i >= 0);
}
// Minutos desde medianoche. Sin horario legible devuelve null (no se inventa).
export function horasDe(horario) {
  const t = plano(horario?.time).replace(/\./g, '');
  const m = [...t.matchAll(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/g)].slice(0, 2);
  if (!m.length) return null;
  const sello = m[1]?.[3] || m[0][3];
  const min = x => {
    let h = Number(x[1]); const s = x[3] || sello;
    if (h > 23) return null;
    if (s === 'pm' && h < 12) h += 12; if (s === 'am' && h === 12) h = 0;
    return h * 60 + Number(x[2] || 0);
  };
  const ini = min(m[0]); if (ini === null) return null;
  let fin = m[1] ? min(m[1]) : null;
  if (fin === null || fin <= ini) fin = ini + 60;
  return { ini, fin };
}
export function bloqueDe(horario, dia, ahora = new Date()) {
  const base = new Date(dia); base.setHours(0, 0, 0, 0);
  const h = horasDe(horario) || { ini: ahora.getHours() * 60, fin: ahora.getHours() * 60 + 60 };
  const pon = m => { const d = new Date(base); d.setHours(Math.floor(m / 60), m % 60, 0, 0); return d; };
  return { inicio: pon(h.ini), fin: pon(h.fin) };
}
export const mismoDia = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();

// Lo que el profe necesita saber al abrir: ¿hoy toca?, ¿ya pasó lista?, ¿cuándo sigue?
export function estadoDeHoy({ horario, sesiones = [], ahora = new Date() }) {
  const vivas = sesiones.filter(s => s.status !== 'cancelled');
  const deHoy = vivas.filter(s => mismoDia(s.startsAt, ahora));
  const hoy = deHoy.find(s => !s.taken) || deHoy[0] || null;
  const dias = diasDe(horario);
  const toca = Boolean(hoy) || dias.includes(ahora.getDay());
  let sigue = null;
  for (let i = 1; i <= 7 && dias.length && !sigue; i++) {
    const d = new Date(ahora); d.setDate(d.getDate() + i);
    if (dias.includes(d.getDay())) sigue = bloqueDe(horario, d, ahora).inicio;
  }
  const futura = vivas.map(s => new Date(s.startsAt)).filter(d => d > ahora && !mismoDia(d, ahora)).sort((a, b) => a - b)[0];
  if (futura && (!sigue || futura < sigue)) sigue = futura;
  return { toca, sesion: hoy, hecha: Boolean(hoy?.taken), sigue };
}
