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

// Semana muestra (h184).
const MUESTRA = {
  muestra_entra: { titulo: 'Hoy vale', tono: 'bien', texto: 'Enséñalo en la entrada: no pagas estacionamiento.' },
  muestra_ya_entro: { titulo: 'Ya se usó hoy', tono: 'neutro', texto: 'Vale una entrada por día.' },
  muestra_otro_dia: { titulo: 'Hoy no vale', tono: 'neutro', texto: 'Vale sólo los días de su clase.' },
  muestra_terminada: { titulo: 'Ya terminó', tono: 'mal', texto: 'Al pagar su inscripción ya va incluido tu Pase Tanner, vigente hasta el 31 de diciembre.' },
};

export const codigoDeLiga = (hash) => {
  const c = decodeURIComponent(String(hash || '').replace(/^#/, '')).trim();
  return /^[A-Za-z0-9_-]{16,64}$/.test(c) ? c : '';
};

export function vistaDeGafete(r = {}) {
  if (MUESTRA[r?.estado]) return {
    estado: r.estado, ...MUESTRA[r.estado], club: String(r.club || '').trim() || null, muestra: true,
    placas: String(r.placas || '').trim().toUpperCase() || null, vehiculo: String(r.vehiculo || '').trim() || null, usados: Number(r.usados) || 0, total: Number(r.total) || 0,
    dias: (Array.isArray(r.dias) ? r.dias : []).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(String(d?.dia || ''))).map(d => ({ dia: d.dia, usado: d.usado === true })),
  };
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
