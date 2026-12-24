// El banco de ideas sin pantalla (se prueba con node): a quién le toca cada
// una, filtros, fechas, links, personas y avance de la lista de pendientes.

export const AREAS = ['Marketing', 'Redes', 'Patrocinios', 'Tienda', 'Eventos', 'Club', 'Academia', 'Instalaciones'];

const sinAcentos = v => String(v || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function filtra(ideas, { q = '', area = '' } = {}) {
  const busca = sinAcentos(q).trim();
  return (ideas || []).filter(i => (!area || i.area === area)
    && (!busca || sinAcentos(`${i.title} ${i.notes || ''} ${i.area || ''} ${i.ownerName || ''}`).includes(busca)));
}

/* Para un equipo chico (24/12/2026, Presidencia: "ahora me toca hacer este
 * pedo, este pedo"): cada idea está en UNA lista. Lo mío va por fecha; las que
 * nadie tiene, primero las ya elegidas ("Por hacer") y luego por votos. */
const PESO = { alta: 0, media: 1, baja: 2 };
const porFecha = (a, b) => String(a.dueDate || '9999').localeCompare(String(b.dueDate || '9999')) || Number(a.position || 0) - Number(b.position || 0);
export function reparte(ideas, me) {
  const r = { mias: [], libres: [], marcha: [], hechas: [] };
  for (const i of ideas || []) {
    if (i.status === 'archived') continue;
    if (i.status === 'done') r.hechas.push(i);
    else if (i.ownerId && i.ownerId === me) r.mias.push(i);
    else if (i.ownerId) r.marcha.push(i);
    else r.libres.push(i);
  }
  r.mias.sort(porFecha); r.marcha.sort(porFecha);
  r.libres.sort((a, b) => Number(a.status === 'idea') - Number(b.status === 'idea') || Number(b.votes || 0) - Number(a.votes || 0)
    || (PESO[a.priority] ?? 1) - (PESO[b.priority] ?? 1) || Number(a.position || 0) - Number(b.position || 0) || String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  r.hechas.sort((a, b) => String(b.doneAt || '').localeCompare(String(a.doneAt || '')));
  return r;
}

/* ---------- Fechas ---------- */
const alDia = v => new Date(`${String(v).slice(0, 10)}T12:00:00`);
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const di = (d, o) => new Intl.DateTimeFormat('es-MX', o).format(d);
// Dos toques: el domingo que viene y el fin de mes (o del que sigue, si a éste
// le queda menos de una semana). Se dice el día para que nadie lo adivine.
export function fechasRapidas(hoy) {
  const h = alDia(hoy), dom = new Date(h); dom.setDate(h.getDate() + (7 - h.getDay()));
  let fin = new Date(h.getFullYear(), h.getMonth() + 1, 0, 12); const otro = (fin - h) / 864e5 < 7 || fin <= dom;
  if (otro) fin = new Date(h.getFullYear(), h.getMonth() + 2, 0, 12);
  const sub = d => di(d, { weekday: 'long', day: 'numeric', month: 'short' }).replace('.', '');
  return [{ k: 'semana', t: 'Esta semana', fecha: iso(dom), sub: sub(dom) }, { k: 'mes', t: otro ? 'En un mes' : 'Este mes', fecha: iso(fin), sub: sub(fin) }];
}
export function textoFecha(fecha, hoy) {
  if (!fecha) return 'Sin fecha';
  const d = alDia(fecha), n = Math.round((d - alDia(hoy)) / 864e5), largo = di(d, { day: 'numeric', month: 'long' });
  if (n < 0) return `Era para el ${largo}`;
  if (n === 0) return 'Para hoy';
  if (n === 1) return 'Para mañana';
  return n < 7 ? `Para el ${di(d, { weekday: 'long' })}` : `Para el ${largo}`;
}

/* ---------- Link ---------- */
export function linkLimpio(v) {
  const t = String(v || '').trim(); if (!t) return '';
  try { const u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`); return /^https?:$/.test(u.protocol) && u.hostname.includes('.') && !/\s/.test(t) ? u.href : null; } catch { return null; }
}
const URL_EN_TEXTO = /https?:\/\/[^\s<>"']+/i;
// Las ideas de antes traen su link en las notas: también se usa.
export const linkDeIdea = i => linkLimpio(i?.linkUrl) || linkLimpio(String(i?.notes || '').match(URL_EN_TEXTO)?.[0]) || '';
export function sitioDelLink(url) {
  let h = ''; try { h = new URL(url).hostname.replace(/^(www|m|vm|vt)\./, ''); } catch { return 'el link'; }
  const S = [[/instagram\.com$/, 'Instagram'], [/tiktok\.com$/, 'TikTok'], [/(youtube\.com|youtu\.be)$/, 'YouTube'], [/(facebook\.com|fb\.watch)$/, 'Facebook'], [/(drive|docs)\.google\.com$/, 'Drive'], [/pinterest\.[a-z.]+$|^pin\.it$/, 'Pinterest']];
  return S.find(([r]) => r.test(h))?.[1] || h;
}

// Un solo campo: el primer renglón es la idea, el primer link es su link y lo
// demás se va a las notas. Lo que no cabe en el título queda completo en notas.
export function partesDeIdea(texto) {
  const crudo = String(texto || '').trim(), linkUrl = linkLimpio(crudo.match(URL_EN_TEXTO)?.[0]) || '';
  const limpio = (linkUrl ? crudo.replace(URL_EN_TEXTO, '') : crudo).trim(), [uno = '', ...resto] = limpio.split(/\n+/), titulo = uno.trim();
  if (!titulo && linkUrl) return { title: `Idea de ${sitioDelLink(linkUrl)}`, notes: '', linkUrl };
  if (titulo.length > 160) return { title: `${titulo.slice(0, 157).trimEnd()}…`, notes: limpio, linkUrl };
  return { title: titulo, notes: resto.join('\n').trim(), linkUrl };
}

/* ---------- Personas ---------- */
// "michel_enriquez" -> "Michel"; dos con el mismo nombre llevan su inicial.
const palabras = n => String(n || '').replace(/[_.]+/g, ' ').trim().split(/\s+/).filter(Boolean).map(p => p[0].toUpperCase() + p.slice(1));
export const primerNombre = n => palabras(n)[0] || '';
export function equipoDeIdeas(personas) {
  const l = (personas || []).map(p => ({ ...p, corto: primerNombre(p.name) }));
  for (const p of l) { const w = palabras(p.name); if (w[1] && l.some(o => o !== p && o.corto.split(' ')[0] === w[0])) p.corto = `${w[0]} ${w[1][0]}.`; }
  // Una cuenta compartida (se llama como su rol) no es una persona a quien pasarle algo.
  const persona = p => sinAcentos(p.name).trim() !== sinAcentos(p.role).trim();
  return { equipo: l.filter(p => p.team && persona(p)), otros: l.filter(p => !(p.team && persona(p))) };
}
export const TOPE_SUGERIDO = 3;

// 'vencida' si ya pasó, 'pronto' si faltan 3 días o menos; lo hecho no vence.
export function vence(fecha, hoy, status) {
  if (!fecha || status === 'done') return null;
  const dias = Math.round((new Date(`${String(fecha).slice(0, 10)}T12:00:00`) - new Date(`${String(hoy).slice(0, 10)}T12:00:00`)) / 86400000);
  if (dias < 0) return 'vencida';
  if (dias <= 3) return 'pronto';
  return null;
}

export function progreso(lista) {
  const l = Array.isArray(lista) ? lista : [];
  return { hechos: l.filter(x => x?.done).length, total: l.length };
}

// Un color fijo por área (texto blanco encima, 4.5:1 o más). Siempre va con su nombre.
const TONOS = ['#7a3d9a', '#0d6470', '#a23a28', '#745f22', '#1e6b3c', '#184159', '#3d4fa8', '#4a5f66'];
export function tonoDeArea(area) {
  const i = AREAS.indexOf(area);
  if (i >= 0) return TONOS[i % TONOS.length];
  let h = 0; for (const ch of String(area || '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return TONOS[h % TONOS.length];
}

export const iniciales = n => String(n || '').trim().split(/\s+/).slice(0, 2).map(x => x[0] || '').join('').toUpperCase() || '·';

// Avisos en Inicio (25/10/2026, "sí hazlo"): lo que tengo a cargo y vence, y
// lo que alguien más me asignó y no he visto. "Visto" = estaba en la lista de
// ids que guardó el tablero la última vez que lo abrí.
export function avisosDeIdeas(ideas, me, hoy, vistas = []) {
  if (!me) return { vencidas: [], pronto: [], nuevas: [] };
  const mias = (ideas || []).filter(i => i.ownerId === me && i.status !== 'done' && i.status !== 'archived');
  const visto = new Set(vistas || []);
  return {
    vencidas: mias.filter(i => vence(i.dueDate, hoy, i.status) === 'vencida'),
    pronto: mias.filter(i => vence(i.dueDate, hoy, i.status) === 'pronto'),
    nuevas: mias.filter(i => i.createdBy !== me && !visto.has(i.id)),
  };
}
export const claveVistas = me => `tos-ideas-vistas:${me}`;
