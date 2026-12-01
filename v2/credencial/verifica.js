/* Credencial Tanner · lo que dice la verificación (01/12/2026, h110).
 * Sin DOM: entra la respuesta del servidor y sale qué enseñar. Se prueba con node.
 *
 * Reglas (Presidencia, 01/12/2026):
 *   · Activo: nombre, categoría, dorsal y folio; la foto sólo si viene (el
 *     servidor sólo la manda con permiso de imagen).
 *   · De baja ("no_vigente"): sin nombre ni motivo. Nunca se dice si debe.
 *   · Reemplazada: se repuso la credencial; ésta ya no sirve.
 *   · No válida: el código no existe.
 */
export const ESTADOS = {
  activo: { titulo: 'Tanner activo', tono: 'bien', texto: 'Esta credencial es válida.' },
  no_vigente: { titulo: 'Credencial no vigente', tono: 'neutro', texto: 'Este jugador ya no está activo en el club.' },
  reemplazada: { titulo: 'Credencial reemplazada', tono: 'neutro', texto: 'El club emitió una credencial nueva; ésta ya no sirve.' },
  no_valida: { titulo: 'Credencial no válida', tono: 'mal', texto: 'Este código no corresponde a ninguna credencial.' },
};

export const codigoDeLiga = (hash) => {
  const c = decodeURIComponent(String(hash || '').replace(/^#/, '')).trim();
  return /^[A-Za-z0-9_-]{16,64}$/.test(c) ? c : '';
};

export const iniciales = (nombre) => String(nombre || '').trim().split(/\s+/).slice(0, 2).map((p) => p[0] || '').join('').toUpperCase() || 'T';

export function vistaDeCredencial(r = {}) {
  const estado = ESTADOS[r?.estado] ? r.estado : 'no_valida';
  const base = { estado, ...ESTADOS[estado], club: String(r?.club || '').trim() || null };
  if (estado !== 'activo') return base; // sin nombre, foto ni datos
  return {
    ...base,
    nombre: String(r.nombre || '').trim() || 'Tanner',
    categoria: String(r.categoria || '').trim() || null,
    dorsal: r.dorsal != null && String(r.dorsal).trim() ? String(r.dorsal).trim() : null,
    folio: String(r.folio || '').trim() || null,
    foto: typeof r.foto === 'string' && /^https:\/\//.test(r.foto) ? r.foto : null,
  };
}
