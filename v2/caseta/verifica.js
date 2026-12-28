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
  // Semana muestra (h184): el pase es de la placa y vale una entrada por día.
  muestra_entra: { tono: 'bien', titulo: 'Puede entrar', texto: 'Viene a su semana muestra: no paga estacionamiento.' },
  muestra_adentro: { tono: 'bien', titulo: 'Adelante', texto: 'Entrada anotada.' },
  muestra_ya_entro: { tono: 'mal', titulo: 'Ya entró hoy', texto: 'Su pase vale una entrada por día. Cobra la entrada normal.' },
  muestra_otro_dia: { tono: 'mal', titulo: 'Hoy no le toca', texto: 'Su pase sólo vale los días de su clase. Cobra la entrada normal.' },
  muestra_terminada: { tono: 'mal', titulo: 'Ya terminó su muestra', texto: 'Cobra la entrada normal. Al inscribirse recibe su Pase Tanner.' },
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

const enLeon = (d, o) => new Intl.DateTimeFormat('es-MX', { timeZone: 'America/Mexico_City', ...o }).format(d);
function muestra(base, r) {
  const v = { ...base, placas: String(r.placas || '').trim().toUpperCase() || null, vehiculo: String(r.vehiculo || '').trim().slice(0, 60) || null };
  const usados = Number(r.usados) || 0, total = Number(r.total) || 0;
  if (v.estado === 'muestra_entra') return { ...v, pase: /^[0-9a-f-]{36}$/.test(String(r.pase || '')) ? r.pase : null, extra: total ? `Día ${usados + 1} de ${total}` : '' };
  if (v.estado === 'muestra_adentro') return { ...v, extra: total ? `Lleva ${usados} de ${total} días` : '' };
  const entro = new Date(String(r.entro || ''));
  if (v.estado === 'muestra_ya_entro' && !Number.isNaN(entro.getTime())) return { ...v, texto: `Entró a las ${enLeon(entro, { hour: 'numeric', minute: '2-digit' }).replace(/\.$/, '')}. Su pase vale una entrada por día: cobra la entrada normal.` };
  const dias = (Array.isArray(r.dias) ? r.dias : []).map((d) => String(d?.dia || '')).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d));
  if (v.estado === 'muestra_otro_dia' && dias.length) return { ...v, texto: `Su pase es para: ${dias.map((d) => enLeon(new Date(`${d}T18:00:00Z`), { weekday: 'short', day: 'numeric' }).replace(/[.,]/g, '')).join(', ')}. Cobra la entrada normal.` };
  return v;
}

export function vistaDeCaseta(r = {}) {
  const estado = ESTADOS[r?.estado] ? r.estado : 'link_no_valido';
  const base = { estado, ...ESTADOS[estado], club: String(r?.club || '').trim() || null, por: ['placa', 'folio', 'qr'].includes(r?.por) ? r.por : null };
  if (estado.startsWith('muestra_')) return muestra(base, r);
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
