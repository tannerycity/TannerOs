// El banco de ideas sin pantalla (se prueba con node): a quién le toca cada
// una, filtros, fechas, links, personas y avance de la lista de pendientes.

export const AREAS = ['Marketing', 'Redes', 'Patrocinios', 'Tienda', 'Eventos', 'Club', 'Academia', 'Instalaciones'];

const sinAcentos = v => String(v || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/* Las áreas como cards (28/12/2026, Presidencia: "filtrar por ideas de marketing,
 * de contenido, de patrocinios... y que desde el inicio te pregunte en qué área va").
 * Se guarda la misma área de siempre; "Redes" se lee como contenido y redes. */
const DIBUJOS = {
  Marketing: '<path d="M4 10v4h3l8 4.5v-13L7 10z"/><path d="M18.5 9.5a4 4 0 0 1 0 5M8 14.5 9.5 20"/>',
  Redes: '<path d="M4 7.5h3l1.4-2h7.2l1.4 2h3v11H4z"/><path d="m10.5 10.5 4 2.5-4 2.5z"/>',
  Patrocinios: '<path d="M4 9.5 7.5 6l4.5 2 4.5-2L20 9.5l-3.5 6-4.5 3.5-4.5-3.5z"/><path d="m12 8-3 3.5 2 1.5 2.5-2 3 3"/>',
  Tienda: '<path d="m8.5 4.5-5 3 2 4 2-1v9h9v-9l2 1 2-4-5-3a3.5 3.5 0 0 1-7 0z"/>',
  Eventos: '<path d="M7.5 4.5h9v5a4.5 4.5 0 0 1-9 0zM7.5 6H4.5c0 3 1 4.5 3.2 4.8M16.5 6h3c0 3-1 4.5-3.2 4.8M12 14v3.5M8.5 19.5h7"/>',
  Club: '<path d="M12 4 5 6.5v5c0 4 3 6.8 7 8.5 4-1.7 7-4.5 7-8.5v-5z"/>',
  Academia: '<path d="m2.5 9.5 9.5-4.5 9.5 4.5L12 14z"/><path d="M6.5 11.5V16c3 2.5 8 2.5 11 0v-4.5"/>',
  Instalaciones: '<rect x="3.5" y="6" width="17" height="12" rx="1"/><path d="M12 6v12"/><circle cx="12" cy="12" r="2.3"/>'
};
const OTRO = '<path d="M12 4a5.5 5.5 0 0 0-3 10.1V16h6v-1.9A5.5 5.5 0 0 0 12 4zM10 19.5h4"/>';
export const dibujoDeArea = area => DIBUJOS[area] || OTRO;
export const SIN_AREA = '·sin';
export const nombreDeArea = area => area === 'Redes' ? 'Contenido y redes' : area === SIN_AREA ? 'Sin área' : area || '';

// Al escribirla se sugiere el área; siempre se puede cambiar con un toque.
const PISTAS = [
  ['Patrocinios', /patrocin|sponsor|convenio|alianza|\bmarcas?\b/], ['Tienda', /jersey|uniforme|playera|gorra|tienda|producto|balones|vender/],
  ['Eventos', /torneo|evento|fiesta|posada|convivencia|viaje|visita|partido/], ['Redes', /foto|video|reel|publica|\bpost\b|instagram|tiktok|youtu|facebook|contenido|historia|entrevista/],
  ['Instalaciones', /cancha|bano|estacionamiento|iluminacion|pasto|vestidor|gradas/], ['Academia', /entrenamiento|entrenar|clase|profe|categoria|visoria|formacion/],
  ['Marketing', /campana|anuncio|promocion|publicidad|volante|\blonas?\b|descuento/], ['Club', /staff|reglamento|himno|contrato|junta|proceso/]
];
export const sugiereArea = texto => { const t = sinAcentos(texto); return PISTAS.find(([, r]) => r.test(t))?.[0] || ''; };

const enArea = (i, area) => !area || (area === SIN_AREA ? !i.area : i.area === area);
const deQuien = (i, quien) => !quien || i.ownerId === quien;
// Cuántas hay de cada área, con lo demás ya filtrado: el número es lo que saldría al tocarla.
// `todas`: el banco completo, para que las cards no brinquen al cambiar de pestaña.
export function areasDe(ideas, filtro = {}, todas = ideas) {
  const l = filtra(ideas, { ...filtro, area: '' }), hay = [...new Set((todas || []).map(i => i.area || SIN_AREA))];
  const orden = [...AREAS, ...hay.filter(a => a !== SIN_AREA && !AREAS.includes(a)).sort((a, b) => a.localeCompare(b, 'es')), SIN_AREA];
  return { total: l.length, areas: orden.filter(a => hay.includes(a) || a === filtro.area).map(a => ({ area: a, n: l.filter(i => enArea(i, a)).length })) };
}

export function filtra(ideas, { q = '', area = '', quien = '' } = {}) {
  const busca = sinAcentos(q).trim();
  return (ideas || []).filter(i => enArea(i, area) && deQuien(i, quien)
    && (!busca || sinAcentos(`${i.title} ${i.notes || ''} ${i.area || ''} ${nombreDeArea(i.area)} ${i.ownerName || ''}`).includes(busca)));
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
