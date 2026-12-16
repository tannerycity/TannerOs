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
  placa_en_espera: { tono: 'aviso', titulo: 'Todavía no', texto: 'Es una placa nueva que todavía no se activa. Cobra la entrada o que espere.' },
  bloqueado: { tono: 'mal', titulo: 'No puede entrar', texto: 'El club bloqueó este gafete. Que pase a la oficina.' },
  qr_no_valido: { tono: 'mal', titulo: 'QR no válido', texto: 'Ese QR no es un gafete del club. Revisa la placa o el folio.' },
  placa_corta: { tono: 'neutro', titulo: 'Falta la placa', texto: 'Escribe la placa completa o el número de folio.' },
  espera: { tono: 'neutro', titulo: 'Espera un momento', texto: 'Se hicieron muchas consultas seguidas. Intenta en un minuto.' },
  link_no_valido: { tono: 'mal', titulo: 'Este link ya no sirve', texto: 'Pide el link nuevo a la oficina del club.' },
};

export const codigoDeLiga = (hash) => {
  const c = decodeURIComponent(String(hash || '').replace(/^#/, '')).trim();
  return /^[A-Za-z0-9_-]{16,64}$/.test(c) ? c : '';
};

// Lo que escribe el de la caseta: sólo letras y números, en mayúsculas.
export const limpiaPlaca = (v) => String(v || '').toUpperCase().replace(/[^A-Z0-9Ñ-]/g, '').slice(0, 12);

// Caseta v2 (h132): placa (4+ caracteres) o folio (sólo números: «12» = TC012).
export const esFolio = (v) => /^[0-9]{1,5}$/.test(String(v || '').replace(/-/g, ''));
export const sePuedeRevisar = (v) => { const p = String(v || '').replace(/-/g, ''); return esFolio(p) || p.length >= 4; };

// Lo que lee la cámara del QR del gafete: /gafete/#<token> o el token solo.
// Cualquier otra cosa (un link de otro sitio, texto) no se manda al servidor.
export function gafeteDeQR(texto) {
  const t = String(texto || '').trim();
  const m = t.match(/\/gafete\/?#([A-Za-z0-9_%-]{16,96})$/);
  const c = m ? decodeURIComponent(m[1]) : t;
  return /^[A-Za-z0-9_-]{16,64}$/.test(c) ? c : '';
}

export function vistaDeCaseta(r = {}) {
  const estado = ESTADOS[r?.estado] ? r.estado : 'link_no_valido';
  const base = { estado, ...ESTADOS[estado], club: String(r?.club || '').trim() || null, por: ['placa', 'folio', 'qr'].includes(r?.por) ? r.por : null };
  if (!['puede_entrar', 'falta_pagar', 'sin_gafete', 'bloqueado', 'placa_en_espera'].includes(estado)) return base;
  const placas = String(r.placas || '').trim().toUpperCase() || null;
  if (estado === 'sin_gafete' && base.por === 'folio') return { ...base, placas, texto: 'Ese folio no está en la lista. Revisa el número o cobra la entrada normal.' };
  // h133: la familia cambió de placa hace menos de 2 horas (regla anti-truco).
  if (estado === 'placa_en_espera') {
    const d = new Date(String(r.activa || ''));
    if (Number.isNaN(d.getTime())) return { ...base, placas };
    const hora = new Intl.DateTimeFormat('es-MX', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Mexico_City' }).format(d);
    return { ...base, placas, activa: d.toISOString(), texto: `Es una placa nueva: se activa a las ${hora.replace(/\.$/, '')}. Antes de esa hora, cobra la entrada.` };
  }
  if (estado === 'bloqueado') {
    const motivo = String(r.motivo || '').trim().slice(0, 120);
    return { ...base, placas, folio: String(r.folio || '').trim() || null, texto: motivo ? `Motivo: ${motivo}. Que pase a la oficina.` : base.texto };
  }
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
