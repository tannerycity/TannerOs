/* Plan del mes (fase 4 del Tanner Calendar, 30/11/2026): lo que no toca la
   pantalla. Pura, para probarla en node (scripts/qa-plan-del-mes.mjs).

   El plan llega de v2_month_plan: el horario base proyectado (sessions), las
   excepciones (cancelaciones, cambios, partidos que reemplazan), partidos y
   eventos del mes. Aquí se acomoda por día y se marcan los festivos. */

const pad = (n) => String(n).padStart(2, '0');
const iso = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

// El n-ésimo día de la semana (ISO 1=lunes) de un mes.
function nEsimo(y, m, isoDow, n) {
  const d1 = new Date(y, m - 1, 1), dow = ((d1.getDay() + 6) % 7) + 1;
  return 1 + ((isoDow - dow + 7) % 7) + (n - 1) * 7;
}
// Domingo de Pascua (algoritmo de Meeus/Jones/Butcher).
function pascua(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(y, mes - 1, dia);
}

/* Festivos de México que suelen mover entrenamientos. `oficial`: descanso
   obligatorio por ley (LFT art. 74); los demás son costumbre (Nochebuena,
   Semana Santa, 12 de diciembre…). Son sugerencias: el director decide. */
export function festivosMX(y) {
  const p = pascua(y), menos = (dias) => { const d = new Date(p); d.setDate(d.getDate() - dias); return iso(d.getFullYear(), d.getMonth() + 1, d.getDate()); };
  return [
    { date: iso(y, 1, 1), name: 'Año Nuevo', oficial: true },
    { date: iso(y, 1, 6), name: 'Día de Reyes', oficial: false },
    { date: iso(y, 2, nEsimo(y, 2, 1, 1)), name: 'Día de la Constitución', oficial: true },
    { date: iso(y, 3, nEsimo(y, 3, 1, 3)), name: 'Natalicio de Benito Juárez', oficial: true },
    { date: menos(3), name: 'Jueves Santo', oficial: false },
    { date: menos(2), name: 'Viernes Santo', oficial: false },
    { date: iso(y, 5, 1), name: 'Día del Trabajo', oficial: true },
    { date: iso(y, 9, 16), name: 'Día de la Independencia', oficial: true },
    { date: iso(y, 11, 2), name: 'Día de Muertos', oficial: false },
    { date: iso(y, 11, nEsimo(y, 11, 1, 3)), name: 'Día de la Revolución', oficial: true },
    { date: iso(y, 12, 12), name: 'Día de la Virgen de Guadalupe', oficial: false },
    { date: iso(y, 12, 24), name: 'Nochebuena', oficial: false },
    { date: iso(y, 12, 25), name: 'Navidad', oficial: true },
    { date: iso(y, 12, 31), name: 'Fin de año', oficial: false },
  ].sort((a, b) => a.date.localeCompare(b.date));
}

const CANCELA = (x) => x.kind === 'cancelacion' || x.replacesSession;

/* Por día: lo que SÍ queda (entrenamientos), lo que se quitó y por qué,
   partidos, eventos y el festivo. `categoria`: filtrar por una (id) o todas. */
export function diasDelPlan(plan, { categoria = '' } = {}) {
  const m = String(plan?.month || '').slice(0, 7);
  const [y, mo] = m.split('-').map(Number);
  if (!y || !mo) return [];
  const cats = Object.fromEntries((plan.categories || []).map((c) => [c.id, c.name]));
  const fest = Object.fromEntries(festivosMX(y).map((f) => [f.date, f]));
  const nDias = new Date(y, mo, 0).getDate();
  const delDia = (lista, k) => (lista || []).filter((x) => String(x.date).slice(0, 10) === k);
  const deCat = (id) => !categoria || !id || id === categoria;
  const out = [];
  for (let d = 1; d <= nDias; d++) {
    const k = iso(y, mo, d);
    const sesiones = delDia(plan.sessions, k).filter((s) => !categoria || s.categoryId === categoria)
      .map((s) => ({ ...s, categoria: cats[s.categoryId] || 'Categoría', cambiada: s.origin === 'horario_con_cambio', extra: s.origin === 'sesion_extra' }));
    const quitadas = delDia(plan.exceptions, k).filter((x) => CANCELA(x) && deCat(x.categoryId))
      .map((x) => ({ ...x, categoria: x.categoryId ? (cats[x.categoryId] || 'Categoría') : 'Todo el club' }));
    // Un día cerrado para todo el club no tiene entrenamientos, aunque el dato
    // venga viejo: el servidor ya los quita, aquí se blinda.
    const cerrado = quitadas.some((x) => !x.categoryId && x.kind === 'cancelacion');
    if (cerrado) sesiones.length = 0;
    const catNombre = categoria ? cats[categoria] : '';
    const partidos = delDia(plan.matches, k).filter((p) => !catNombre || !p.category || p.category === catNombre);
    out.push({
      date: k, dia: d, dow: (new Date(y, mo - 1, d).getDay() + 6) % 7,
      sesiones, quitadas, partidos, eventos: delDia(plan.events, k),
      festivo: fest[k] || null,
      cerrado,
    });
  }
  return out;
}

/* Lo que hay que revisar antes de publicar. El caso que importa: festivos
   con entrenamientos todavía programados. */
export function revisionAntesDePublicar(plan) {
  const dias = diasDelPlan(plan);
  const festivosConEntreno = dias.filter((d) => d.festivo && d.sesiones.length).map((d) => ({ date: d.date, name: d.festivo.name, sesiones: d.sesiones.length }));
  return {
    entrenamientos: dias.reduce((s, d) => s + d.sesiones.length, 0),
    quitados: dias.reduce((s, d) => s + d.quitadas.length, 0),
    partidos: dias.reduce((s, d) => s + d.partidos.length, 0),
    eventos: dias.reduce((s, d) => s + d.eventos.length, 0),
    festivosConEntreno,
    choques: choquesPartido(plan),
  };
}

/* Partido y entrenamiento el mismo día y de la misma categoría (21/12/2026).
   Pasa cuando el partido se carga desde Partidos y no desde el plan: el
   entrenamiento se queda. Al publicar se ofrece quitarlo en el mismo toque. */
export function choquesPartido(plan) {
  return diasDelPlan(plan).flatMap((d) => d.sesiones
    .filter((s) => s.slotId && d.partidos.some((p) => p.category && p.category === s.categoria))
    .map((s) => ({ date: d.date, dia: d.dia, categoryId: s.categoryId, slotId: s.slotId, categoria: s.categoria, start: s.start })));
}

// "Vence el 24 dic · faltan 3 días" / "Venció hace 2 días" / "Publicado".
export function plazo(plan, hoyIso) {
  if (plan?.status === 'published') return { estado: 'publicado', texto: 'Publicado' };
  const lim = String(plan?.deadline || '').slice(0, 10);
  if (!lim) return { estado: 'borrador', texto: 'Borrador' };
  const dias = Math.round((new Date(`${lim}T12:00:00`) - new Date(`${String(hoyIso).slice(0, 10)}T12:00:00`)) / 864e5);
  const [, mm, dd] = lim.split('-').map(Number);
  const fecha = `${dd} ${MESES[mm - 1].slice(0, 3)}`;
  if (dias > 1) return { estado: 'borrador', dias, texto: `Vence el ${fecha} · faltan ${dias} días` };
  if (dias === 1) return { estado: 'urgente', dias, texto: `Vence mañana, ${fecha}` };
  if (dias === 0) return { estado: 'urgente', dias, texto: `Vence hoy, ${fecha}` };
  return { estado: 'vencido', dias, texto: `Venció el ${fecha} (hace ${-dias} ${dias === -1 ? 'día' : 'días'})` };
}

export const nombreMes = (monthIso) => { const [y, m] = String(monthIso).slice(0, 7).split('-').map(Number); return `${MESES[m - 1]} ${y}`; };
// El mes que toca planear: el siguiente. Del 1 al 7 todavía se deja el actual
// por si quedó sin publicar.
export function mesesParaPlanear(hoyIso) {
  const [y, m] = String(hoyIso).slice(0, 7).split('-').map(Number);
  const actual = iso(y, m, 1), sig = m === 12 ? iso(y + 1, 1, 1) : iso(y, m + 1, 1);
  return [actual, sig];
}
