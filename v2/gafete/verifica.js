/* Gafete de estacionamiento · lo que dice la verificación (09/12/2026, h117).
 * Sin DOM: entra la respuesta del servidor y sale qué enseñar. Se prueba con node.
 *
 * Lo abre quien está en la entrada al escanear el QR del pase. Nunca el
 * nombre del niño ni cuánto se debe: "No disponible" no dice por qué. */
export const ESTADOS = {
  vigente: { titulo: 'Puede entrar', tono: 'bien', texto: 'Gafete vigente: no paga estacionamiento.' },
  no_disponible: { titulo: 'No disponible', tono: 'neutro', texto: 'Este gafete todavía no está activo. Que pase a Administración.' },
  vencido: { titulo: 'Gafete no vigente', tono: 'mal', texto: 'Venció o fue cancelado. Paga estacionamiento normal.' },
  no_valido: { titulo: 'Gafete no válido', tono: 'mal', texto: 'Este código no corresponde a ningún gafete.' },
};

export const codigoDeLiga = (hash) => {
  const c = decodeURIComponent(String(hash || '').replace(/^#/, '')).trim();
  return /^[A-Za-z0-9_-]{16,64}$/.test(c) ? c : '';
};

export function vistaDeGafete(r = {}) {
  const estado = ESTADOS[r?.estado] ? r.estado : 'no_valido';
  const base = { estado, ...ESTADOS[estado], club: String(r?.club || '').trim() || null };
  if (estado === 'vencido' || estado === 'no_valido') return base;
  return {
    ...base,
    placas: String(r.placas || '').trim().toUpperCase() || null,
    vehiculo: String(r.vehiculo || '').trim() || null,
    folio: String(r.folio || '').trim() || null,
    temporada: r.temporada != null ? String(r.temporada) : null,
    vence: /^\d{4}-\d{2}-\d{2}$/.test(String(r.vence || '')) ? String(r.vence) : null,
    cortesia: r.cortesia === true,
  };
}

export const ligaDeGafete = (origen, token) => `${String(origen || '').replace(/\/+$/, '')}/gafete/#${encodeURIComponent(token)}`;
