/* Los números de Registro, Tienda y Equipo (h177), sin pantalla: se prueban
   solos en scripts/qa-home-metricas.mjs. */
import { CAMPOS } from '../toques-publicos.js';
export { CAMPOS };
export const CAMPO_TXT = Object.freeze({ foto: 'Foto', tipo: 'Jugador o portero', nombre: 'Nombre', apellidos: 'Apellidos', nacimiento: 'Fecha de nacimiento', sexo: 'Niño o niña', motivo: 'A qué viene', pierna: 'Con qué pierna patea',
  escuela: 'Escuela', dia: 'Día de su primera clase', tutor: 'Nombre del papá o mamá', telefono: 'Teléfono', conocio: 'Cómo nos conoció', aviso: 'Aceptar el aviso' });
export const ORIGEN_TXT = Object.freeze({ instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok', whatsapp: 'WhatsApp', google: 'Google', qr: 'Lona o volante (QR)', patrocinador: 'Patrocinador', home: 'Home de la app', sitio: 'Sitio web', directo: 'Sin dato de dónde', otro: 'Otra página' });
export const suma = (d, evento, origen = null) => (d?.toques || []).filter(t => t.evento === evento && (!origen || t.origen === origen)).reduce((s, t) => s + Number(t.total || 0), 0);
export const de100 = (n, base) => base > 0 ? Math.round((n / base) * 100) : null;

/* Qué tan lleno queda cada campo entre quienes empezaron, y dónde se cae más gente. */
export function pasosDelRegistro(d) {
  const base = suma(d, 'empezo');
  return CAMPOS.map(k => ({ k, t: CAMPO_TXT[k], n: suma(d, `campo:${k}`), falta: suma(d, `falta:${k}`), porCien: de100(suma(d, `campo:${k}`), base) }));
}
/* Con menos de 10 que empezaron no se señala nada: sería leer de más. */
export function dondeSeSalen(d) {
  const base = suma(d, 'empezo'); if (base < 10) return null;
  const p = pasosDelRegistro(d).sort((a, b) => a.n - b.n)[0];
  return p.n < base ? { ...p, sinLlenar: base - p.n, base } : null;
}
export const origenes = d => [...new Set((d?.toques || []).map(t => t.origen))].map(o => ({ o, t: ORIGEN_TXT[o] || o, abrio: suma(d, 'abrio', o), termino: suma(d, 'termino', o), pidio: suma(d, 'pidio', o) })).filter(x => x.abrio || x.termino || x.pidio).sort((a, b) => b.abrio - a.abrio);

/* Producto por producto: lo vieron, lo agregaron, lo pidieron. */
export function productosDeTienda(d) {
  const m = new Map();
  for (const t of d?.toques || []) { const x = /^(ver|agrego|pidio):([pk]:.+)$/.exec(t.evento); if (!x) continue; const f = m.get(x[2]) || { id: x[2], nombre: d.productos?.[x[2]] || 'Producto archivado', ver: 0, agrego: 0, pidio: 0 }; f[x[1]] += Number(t.total || 0); m.set(x[2], f); }
  return [...m.values()].map(f => ({ ...f, alerta: f.ver >= 10 && !f.pidio })).sort((a, b) => b.ver - a.ver || b.pidio - a.pidio);
}

/* Staff: hace cuánto entró. Días de calendario en México, no bloques de 24 horas. */
const diaMx = x => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(new Date(x));
export function haceCuanto(ultima, ahora = new Date()) {
  if (!ultima) return { dias: null, t: 'Nunca ha entrado', estado: 'nunca' };
  const dias = Math.max(0, Math.round((Date.parse(diaMx(ahora)) - Date.parse(diaMx(ultima))) / 86400000));
  return { dias, t: dias === 0 ? 'Hoy' : dias === 1 ? 'Ayer' : `Hace ${dias} días`, estado: dias <= 7 ? 'activo' : dias <= 30 ? 'lejos' : 'ausente' };
}
export const segundos = ms => ms == null ? '' : `${(ms / 1000).toFixed(1)} s`;

/* El motivo técnico, en palabras de cualquiera. Lo que no se reconoce no se adivina. */
export function motivoClaro({ kind, reason = '' } = {}) {
  if (kind === 'red') return 'Se cortó el internet a media carga';
  if (/not authorized|permission denied|row-level security/i.test(reason)) return 'Pidió algo que esa persona no puede ver';
  if (/jwt|session|refresh token/i.test(reason)) return 'Se venció la sesión';
  if (/timeout|timed out|canceling statement/i.test(reason)) return 'La base tardó demasiado';
  if (/undefined|null|is not a function|is not an object/i.test(reason)) return 'La pantalla esperaba un dato que no llegó';
  return 'Error de la app';
}

/* Cómo va la meta. Con fecha dice cuántos más al mes; sin fecha no inventa ritmo. */
export function avanceMeta(m, hoy) {
  if (!m?.meta) return null;
  const faltan = Math.max(0, m.meta - m.activos), mes = m.meses?.[0] || { entraron: 0, seFueron: 0 }, dias = m.para ? Math.round((Date.parse(m.para) - Date.parse(hoy)) / 864e5) : null;
  return { faltan, porCien: Math.min(100, Math.round(m.activos / m.meta * 100)), mes, pierde: mes.seFueron > mes.entraron, vencio: dias != null && dias <= 0 && faltan > 0, alMes: faltan && dias > 0 ? Math.ceil(faltan / Math.max(1, dias / 30.4)) : null };
}
