/* Inicio del portal de familias (fase 2, 18/10/2026): "tiene que ser bien
 * fácil hacer todo". Lo primero que ve la familia es lo que tiene que hacer
 * (pagar, firmar, la foto, documentos), los avisos del club y lo próximo.
 * Sin DOM, para probarlo en Node (qa-familias-inicio). */
import { imagenPendiente } from './permisos-imagen.js';
import { cargosDelEstado, etapaDeCobro, avisoParaFamilia } from '../cobranza-etapas.js';

const nombre = p => String(p?.first_name || '').trim().split(/\s+/)[0] || 'tu Tanner';

/* Lo pendiente de cada hijo, en el orden en que le importa a la familia.
   Cada uno dice a dónde lleva (pestaña y sección) para resolverlo. */
/* El aviso de pago dice en qué va (29/11/2026, cobranza-etapas.js): "recuerda,
   el 5 es el último día", "se aplicó un recargo" o "llevas 2 meses sin pagar".
   Se va solo cuando el saldo llega a cero. Sin el detalle de cargos (estado de
   cuenta viejo) queda el "Saldo pendiente" de siempre. */
export function pendientesDe(players = [], statements = {}, paperwork = {}, hoyIso = new Date().toISOString().slice(0, 10), pesos) {
  const out = [];
  for (const p of players) {
    const st = statements[p.id] || {}, pw = paperwork[p.id] || {};
    const saldo = Number(st.summary?.balance ?? p.balance ?? 0);
    if (saldo > 0.004) {
      const cargos = cargosDelEstado(st);
      const aviso = cargos.length ? avisoParaFamilia(etapaDeCobro(cargos, hoyIso), nombre(p), pesos) : null;
      out.push({ tipo: 'pago', player: p.id, prioridad: 1, monto: saldo,
        titulo: aviso?.titulo || `Saldo pendiente de ${nombre(p)}`, detalle: aviso?.detalle || '',
        accion: 'Ver cómo pagar', tab: 'cuenta', ancla: 'famSaldo' });
    }
    const firmar = (pw.consents || []).filter(d => d.code !== 'uso_de_imagen' && d.required && (!d.accepted_at || d.outdated));
    if (firmar.length) out.push({ tipo: 'firma', player: p.id, prioridad: 2,
      titulo: firmar.length === 1 ? `Firmar: ${firmar[0].title}` : `Firmar ${firmar.length} papeles del club`,
      detalle: nombre(p), accion: 'Leer y firmar', tab: 'cuenta', ancla: 'famPapeles' });
    if (imagenPendiente(pw).length) out.push({ tipo: 'fotos', player: p.id, prioridad: 3,
      titulo: `Fotos y video de ${nombre(p)}`, accion: 'Responder', tab: 'cuenta', ancla: 'famFotos' });
    const docs = (st.documents || []).filter(d => !d.received);
    if (docs.length) out.push({ tipo: 'docs', player: p.id, prioridad: 4,
      titulo: `${docs.length === 1 ? 'Falta 1 documento' : `Faltan ${docs.length} documentos`} de ${nombre(p)}`,
      accion: 'Ver cuáles', tab: 'cuenta', ancla: 'famDocs' });
  }
  return out.sort((a, b) => a.prioridad - b.prioridad);
}

// Lo próximo del calendario: el primer entrenamiento o evento que no ha pasado.
export function proximoEvento(eventos = [], ahora = Date.now()) {
  return (eventos || []).filter(e => e.kind !== 'birthday' && new Date(e.ends_at || e.starts_at).getTime() >= ahora)
    .sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at))[0] || null;
}

// "Hoy", "Mañana", "sábado 25 oct": como lo diría alguien del club.
export function cuandoEs(fecha, ahora = new Date()) {
  const d = new Date(fecha), hoy = new Date(ahora); hoy.setHours(0, 0, 0, 0);
  const dia = new Date(d); dia.setHours(0, 0, 0, 0);
  const dif = Math.round((dia - hoy) / 864e5);
  const hora = new Intl.DateTimeFormat('es-MX', { hour: 'numeric', minute: '2-digit' }).format(d);
  if (dif === 0) return `Hoy · ${hora}`;
  if (dif === 1) return `Mañana · ${hora}`;
  const f = new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'short' }).format(d).replace('.', '');
  return `${f} · ${hora}`;
}

// El saludo según la hora.
export function saludo(ahora = new Date()) {
  const h = ahora.getHours();
  return h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches';
}

export const avisosSinLeer = (avisos = []) => (avisos || []).filter(a => a.unread).length;

/* Mi pedido (22/10/2026): en qué paso va el pedido de su hijo, con las etapas
   de la Tienda (v2_portal_orders). "Que todo el mundo disfrute hacer sus
   pedidos y sean orgullosos Tanners". */
export const PASOS_PEDIDO = ['Recibido', 'Confirmado', 'Con el proveedor', 'Listo', 'Entregado'];
export function avanceDePedido(p = {}) {
  const falta = Math.max(0, Number(p.total || 0) - Number(p.paid || 0));
  const pesos = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 2 });
  switch (p.stage) {
    case 'por_validar': return { paso: 0, titulo: 'Lo estamos revisando', detalle: 'Confirmamos tallas, nombre y número. Si falta algo te escribimos.' };
    case 'por_cobrar': return { paso: 1, titulo: falta > 0 ? `Falta pagar ${pesos.format(falta)}` : 'Falta tu pago', detalle: 'En cuanto quede pagado entra al siguiente envío al proveedor (los viernes).', pagar: true };
    case 'para_proveedor': return { paso: 1, titulo: 'Listo para producción', detalle: 'Sale con el proveedor el próximo viernes.' };
    case 'con_proveedor': return { paso: 2, titulo: 'En producción', detalle: 'El proveedor ya lo está haciendo. Te avisamos cuando llegue.' };
    case 'para_entregar': return { paso: 3, titulo: '¡Ya llegó! Pasa por él', detalle: 'Está en la tienda del club. Tienes 30 días para recogerlo; después el club ya no se hace responsable de la prenda.' };
    case 'entregado': return { paso: 4, titulo: 'Entregado', detalle: 'Que lo disfrute en la cancha.' };
    default: return { paso: 0, titulo: 'Recibido', detalle: '' };
  }
}
/* Mis pedidos (24/12/2026, h142): "este es tu pedido... el seguimiento... ya
   entregado... y un historial". En curso: lo que no se ha entregado, más lo
   entregado en los últimos 7 días (para que vea el "Entregado" cuando el club
   lo marca). Historial: todo lo entregado, lo más reciente primero. */
export const DIAS_RECIEN_ENTREGADO = 7;
export function separaPedidos(lista = [], ahora = new Date()) {
  const corte = ahora.getTime() - DIAS_RECIEN_ENTREGADO * 864e5;
  const pedidos = Array.isArray(lista) ? lista.filter(Boolean) : [];
  const entregado = o => o.stage === 'entregado';
  const cuando = o => new Date(o.deliveredAt || o.createdAt || 0).getTime();
  return {
    enCurso: pedidos.filter(o => !entregado(o) || cuando(o) >= corte),
    historial: pedidos.filter(entregado).sort((a, b) => cuando(b) - cuando(a))
  };
}
export function fechaDePedido(iso) {
  const d = new Date(iso || '');
  return Number.isNaN(d.getTime()) ? '' : new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', year: 'numeric' }).format(d).replace('.', '');
}
export function piezaTexto(i = {}) {
  const extra = [i.talla ? `Talla ${i.talla}` : null, i.manga === 'larga' ? 'manga larga' : null, i.nombre, i.numero ? `#${i.numero}` : null].filter(Boolean).join(' · ');
  return `${Number(i.quantity || 1) > 1 ? `${i.quantity} × ` : ''}${i.description || 'Pieza'}${extra ? ` · ${extra}` : ''}`;
}

/* ---------- Expediente de temporada (08/12/2026, P0 09/12/2026) ----------
   Cada cosa que la familia tiene que hacer es un PASO; todos juntos se hacen
   de corrido, una pantalla por paso, un toque cada uno.
   P0 (09/12/2026): los trámites NO dan puntos ni rangos. Firmar o pagar es
   serio, como en un club de primera; el juego vive en lo que el niño hace en
   la cancha. El pago tampoco entra aquí: va en Pendientes y en Cuenta.
   Sin DOM: se prueba en Node (qa-familias-inicio). */
/* Las misiones por jugar, en el orden del juego: primero los papeles de cada
   hijo (uno por pantalla), luego las fotos, luego documentos y al final el
   pago (el "jefe final"). Los papeles opcionales entran pero se pueden saltar. */
/* Documentos que se leen CON el niño (08/12/2026, Mich: "esta parte la
   leyeran con su hijo... y la otra que diga leerla en otro momento, y que se
   quede como tarea pendiente... puede ser la última"). Van al final de las
   misiones: se leen con el niño (pedagógico) y las acepta el tutor
   con "Acepto como tutor" (legal). El niño no firma. */
export const LEER_CON_TANNER = new Set(['codigo_jugador']);

/* La versión para el niño viene dentro del texto: «…» después de
   "Versión para el niño". Si no está, null. */
export function versionParaNino(texto = '') {
  const m = String(texto).match(/Versi[oó]n para (?:el|la) ni[ñn][oa][^«]*«([^»]+)»/i);
  return m ? m[1].trim() : null;
}

export function misionesDe(players = [], statements = {}, paperwork = {}) {
  const out = [], conTanner = [];
  for (const p of players) {
    const pw = paperwork[p.id] || {}, st = statements[p.id] || {};
    for (const d of (pw.consents || [])) {
      if (d.code === 'uso_de_imagen') continue;
      const firmado = !!d.accepted_at && !d.outdated;
      if (firmado) continue;
      const m = { tipo: 'firma', player: p.id, nombre: nombre(p), code: d.code, titulo: d.title, texto: d.body || '', opcional: !d.required, actualizado: !!d.outdated };
      if (LEER_CON_TANNER.has(d.code)) conTanner.push({ ...m, conTanner: true, paraNino: versionParaNino(d.body) });
      else out.push(m);
    }
    if (imagenPendiente(pw).length) out.push({ tipo: 'fotos', player: p.id, nombre: nombre(p) });
    const docs = (st.documents || []).filter(d => !d.received);
    if (docs.length) out.push({ tipo: 'docs', player: p.id, nombre: nombre(p), docs: docs.map(d => d.type) });
  }
  out.push(...conTanner);
  return out;
}

/* Cómo va el expediente: trámites hechos de todos los posibles. Cuenta los
   papeles obligatorios, la respuesta de fotos y los documentos (el pago NO).
   El opcional no resta: sólo suma si se firma. */
export function temporadaDe(players = [], statements = {}, paperwork = {}) {
  let total = 0, hechos = 0;
  for (const p of players) {
    const pw = paperwork[p.id] || {}, st = statements[p.id] || {};
    /* El saldo no cuenta, y si el club actualiza un papel lo ya firmado sigue
       contando (el paso de firmar de nuevo sí aparece). */
    for (const d of (pw.consents || [])) {
      if (d.code === 'uso_de_imagen') continue;
      const firmado = !!d.accepted_at;
      if (d.required || firmado) { total++; if (firmado) hechos++; }
    }
    if (pw.image_consent || pw.image_permissions) { total++; if (!imagenPendiente(pw).length) hechos++; }
    for (const d of (st.documents || [])) { total++; if (d.received) hechos++; }
  }
  const pct = total ? Math.round(hechos * 100 / total) : 100;
  return { total, hechos, pct, completo: hechos >= total };
}
