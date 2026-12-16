/* Link de la caseta · qué decirle al de la entrada (16/12/2026, h131).
 * Sin DOM: entra la respuesta del servidor y sale qué enseñar. Se prueba con node.
 *
 * La usa quien cuida el estacionamiento, sin cuenta. Una placa a la vez; nunca
 * nombres, teléfonos ni cuánto se debe. Tres respuestas de semáforo:
 * verde entra, amarillo a la oficina, rojo cobra la entrada. */
export const ESTADOS = {
  listo: { tono: 'neutro', titulo: 'Lista', texto: 'Escribe la placa del auto.' },
  puede_entrar: { tono: 'bien', titulo: 'Puede entrar', texto: 'Tiene gafete vigente: no paga estacionamiento.' },
  falta_pagar: { tono: 'aviso', titulo: 'Todavía no', texto: 'Pidió gafete pero no lo ha pagado. Que pase a la oficina o cobra la entrada normal.' },
  sin_gafete: { tono: 'mal', titulo: 'No tiene gafete', texto: 'Esta placa no está en la lista. Cobra la entrada normal.' },
  placa_corta: { tono: 'neutro', titulo: 'Falta la placa', texto: 'Escribe la placa completa, con letras y números.' },
  espera: { tono: 'neutro', titulo: 'Espera un momento', texto: 'Se hicieron muchas consultas seguidas. Intenta en un minuto.' },
  link_no_valido: { tono: 'mal', titulo: 'Este link ya no sirve', texto: 'Pide el link nuevo a la oficina del club.' },
};

export const codigoDeLiga = (hash) => {
  const c = decodeURIComponent(String(hash || '').replace(/^#/, '')).trim();
  return /^[A-Za-z0-9_-]{16,64}$/.test(c) ? c : '';
};

// Lo que escribe el de la caseta: sólo letras y números, en mayúsculas.
export const limpiaPlaca = (v) => String(v || '').toUpperCase().replace(/[^A-Z0-9Ñ-]/g, '').slice(0, 12);

export function vistaDeCaseta(r = {}) {
  const estado = ESTADOS[r?.estado] ? r.estado : 'link_no_valido';
  const base = { estado, ...ESTADOS[estado], club: String(r?.club || '').trim() || null };
  if (!['puede_entrar', 'falta_pagar', 'sin_gafete'].includes(estado)) return base;
  const placas = String(r.placas || '').trim().toUpperCase() || null;
  if (estado !== 'puede_entrar') return { ...base, placas };
  return {
    ...base,
    placas,
    tipo: r.tipo === 'vip' ? 'vip' : 'tanner',
    vehiculo: String(r.vehiculo || '').trim() || null,
    folio: String(r.folio || '').trim() || null,
    vence: /^\d{4}-\d{2}-\d{2}$/.test(String(r.vence || '')) ? String(r.vence) : null,
  };
}
