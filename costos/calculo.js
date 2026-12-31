/* Motor de la calculadora de /costos: funciones puras, sin pantalla.
 *
 * Todo número sale de TARIFAS (costos/tarifas.js); aquí sólo hay reglas:
 *   · mensualidad de cada hijo según categoría y modalidad;
 *   · paquete familiar SÓLO si existe para esa combinación y está confirmado
 *     (si no, se enseña como referencia o "Solicitar cotización", sin cobrarlo);
 *   · primer mes proporcional con la regla de TannerOS (semanas en base 4);
 *   · inscripción por cada hijo nuevo, o la de hermanos si el tarifario la tiene;
 *   · con el Tarifario 2027 (paquetes.porDias) el paquete se elige por
 *     categoría Y días de cada hermano; si la combinación no está (p. ej. uno
 *     a 2 días y otro a 4), se cobra tarifa individual.
 * Nunca se suma un descuento que no esté autorizado en la configuración.
 * Pruebas: scripts/qa-costos-calculadora.mjs.
 */

import { nombreOpcion, porClase } from './tarifas.js';

const peso = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: 0, maximumFractionDigits: 0 });
export const dinero = n => peso.format(Math.round(Number(n) || 0));

export const MESES = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];

// "2026-10-19" → {anio, mes(1-12), dia}, sin pasar por zonas horarias.
export function leeFecha(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  if (!m) return null;
  const anio = +m[1], mes = +m[2], dia = +m[3];
  const diasDelMes = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
  if (mes < 1 || mes > 12 || dia < 1 || dia > diasDelMes) return null;
  return { anio, mes, dia, diasDelMes };
}
export const fechaLarga = f => `${f.dia} de ${MESES[f.mes - 1]} de ${f.anio}`;
export const fechaCorta = f => `${String(f.dia).padStart(2, '0')}/${String(f.mes).padStart(2, '0')}/${f.anio}`;
export const mesDe = f => `${MESES[f.mes - 1]} ${f.anio}`;
export const mesSiguiente = f => f.mes === 12 ? `enero ${f.anio + 1}` : `${MESES[f.mes]} ${f.anio}`;

// Semanas que se cobran del primer mes, según el día de ingreso.
export function semanasACobrar(dia, prorrateo) {
  const t = prorrateo.tramos.find(x => dia <= x.hastaDia);
  return t ? t.semanas : prorrateo.tramos.at(-1).semanas;
}
export function proporcional(mensualidad, dia, prorrateo) {
  return Math.round(mensualidad * semanasACobrar(dia, prorrateo) / prorrateo.base);
}

// La categoría y la opción (días por semana) que eligió la familia.
export function modalidadDe(hijo, tarifas) {
  const cat = tarifas.categorias.find(c => c.clave === hijo?.categoria);
  if (!cat) return null;
  const op = cat.opciones.length === 1 ? cat.opciones[0] : cat.opciones.find(o => o.clave === hijo.opcion);
  return op ? { categoria: cat, opcion: op } : null;
}

/* El paquete familiar de esta combinación (cuántos alumnos de cada categoría):
     no_aplica   un solo hijo, o el paquete no sale más barato que sin él;
     aplica      existe, está confirmado y conviene: se cobra;
     referencia  existe pero falta confirmarlo: se enseña, no se cobra;
     sin_tarifa  no existe para esta combinación: "Solicitar cotización". */
export function paqueteDe(hijos, tarifas, sumaIndividual = Infinity) {
  if (hijos.length < 2) return { estado: 'no_aplica', paquete: null };
  if (tarifas.paquetes.porDias) {
    // Cada hermano es "categoría:días"; el paquete tiene que llevar exactamente esos.
    const llave = l => l.map(x => `${x.categoria}:${x.dias}`).sort().join('|');
    const mios = hijos.map(h => { const m = modalidadDe(h, tarifas); return m ? { categoria: m.categoria.clave, dias: m.opcion.dias } : null; });
    if (mios.some(m => !m)) return { estado: 'no_aplica', paquete: null };
    const paquete = tarifas.paquetes.lista.find(p => Array.isArray(p.miembros) && llave(p.miembros) === llave(mios)) || null;
    if (!paquete || paquete.mensualidad >= sumaIndividual) return { estado: 'no_aplica', paquete: null, motivo: paquete ? 'no_conviene' : 'tarifa_individual' };
    if (!tarifas.paquetes.confirmado) return { estado: 'referencia', paquete, motivo: 'por_confirmar' };
    return { estado: 'aplica', paquete };
  }
  const cuenta = {};
  hijos.forEach(h => { cuenta[h.categoria] = (cuenta[h.categoria] || 0) + 1; });
  const igual = p => { const k = new Set([...Object.keys(p.cantidades), ...Object.keys(cuenta)]);
    return [...k].every(c => (p.cantidades[c] || 0) === (cuenta[c] || 0)); };
  const paquete = tarifas.paquetes.lista.find(igual) || null;
  if (!paquete) return { estado: 'sin_tarifa', paquete: null };
  if (paquete.mensualidad >= sumaIndividual) return { estado: 'no_aplica', paquete: null, motivo: 'no_conviene' };
  if (!tarifas.paquetes.confirmado) return { estado: 'referencia', paquete, motivo: 'por_confirmar' };
  return { estado: 'aplica', paquete };
}

/* Inscripción de los hijos nuevos. Con tarifario: individual para uno, la de
   hermanos para dos y, de ahí, una individual más por cada hijo extra. Sin
   tarifario, la de cada categoría. */
export function inscripcionDe(detalle, tarifas, mes = null) {
  const t = temporadaInscripcion(mes, tarifas);
  if (t) return detalle.length * t.monto;
  const ins = tarifas.inscripcion;
  if (!ins || ins.individual == null) return detalle.reduce((s, d) => s + d.inscripcion, 0);
  if (detalle.length < 2) return detalle.length * ins.individual;
  return (ins.hermanos ?? 2 * ins.individual) + (detalle.length - 2) * ins.individual;
}

/* La temporada de inscripción que toca en el mes de ingreso (1-12), o null
   si ese mes paga la del tarifario. Por niño: en julio-diciembre ya no hay
   precio de hermanos: cada niño paga el de su temporada. */
export function temporadaInscripcion(mes, tarifas) {
  const m = Number(mes), lista = Array.isArray(tarifas?.inscripcionPorTemporada) ? tarifas.inscripcionPorTemporada : [];
  if (!Number.isInteger(m) || m < 1 || m > 12) return null;
  const t = lista.find(x => m >= x.desde && m <= x.hasta && Number(x.monto) >= 0);
  return t ? { desde: t.desde, hasta: t.hasta, monto: Number(t.monto) } : null;
}

/* La cotización completa. Devuelve {error} si falta algo; nunca un número
   inventado. */
export function cotiza({ hijos = [], fechaIngreso, nuevaInscripcion } = {}, tarifas) {
  if (!hijos.length) return { error: 'Elige cuántos hijos vas a inscribir.' };
  if (hijos.length > tarifas.maxHijos) return { error: `La calculadora cubre hasta ${tarifas.maxHijos} hijos. Para más, solicita una cotización.` };
  const detalle = [];
  for (const [i, h] of hijos.entries()) {
    const m = modalidadDe(h, tarifas);
    if (!m) return { error: tarifas.categorias.some(c => c.clave === h?.categoria) ? `Elige cuántos días por semana va el hijo ${i + 1}.` : `Elige la categoría del hijo ${i + 1}.` };
    detalle.push({ n: i + 1, categoria: m.categoria.nombre, modalidad: nombreOpcion(m.opcion), dias: m.opcion.dias,
      mensualidad: m.opcion.mensualidad, porClase: porClase(m.opcion), inscripcion: m.categoria.inscripcion });
  }
  if (typeof nuevaInscripcion !== 'boolean') return { error: 'Dinos si es de nuevo ingreso o si ya está inscrito.' };
  // El proporcional es SÓLO para nuevo ingreso (Presidencia, 20/10/2026): quien
  // ya está inscrito paga su mensualidad completa, venga a las clases que venga.
  const pr = tarifas.prorrateo;
  const f = nuevaInscripcion ? leeFecha(fechaIngreso) : null;
  if (nuevaInscripcion && !f) return { error: 'Elige la fecha de ingreso.' };
  const semanas = f ? semanasACobrar(f.dia, pr) : pr.base;
  const sumaIndividual = detalle.reduce((s, d) => s + d.mensualidad, 0);
  const paq = paqueteDe(hijos, tarifas, sumaIndividual);
  const mensualidadRegular = paq.estado === 'aplica' ? paq.paquete.mensualidad : sumaIndividual;

  const parte = m => Math.round(m * semanas / pr.base);
  const proporcionalIndividual = parte(sumaIndividual);
  const ajusteFamiliar = paq.estado === 'aplica' ? parte(paq.paquete.mensualidad) - proporcionalIndividual : 0;
  const inscripcion = nuevaInscripcion ? inscripcionDe(detalle, tarifas, f?.mes) : 0;
  const primerPago = proporcionalIndividual + ajusteFamiliar + inscripcion;
  const rec = tarifas.recargo;
  const recargo = rec ? rec.monto * (rec.porAlumno ? hijos.length : 1) : 0;

  return {
    fecha: f, semanas, base: pr.base, completo: semanas === pr.base,
    detalle, sumaIndividual, paquete: paq,
    proporcionalIndividual, ajusteFamiliar, inscripcion, nuevaInscripcion,
    temporada: nuevaInscripcion ? temporadaInscripcion(f?.mes, tarifas) : null,
    primerPago, mensualidadRegular,
    // Si se paga después del día límite: recargo por cada mensualidad (hijo).
    recargo, mensualidadConRecargo: mensualidadRegular + recargo,
    // Es estimación si alguna regla que la sostiene no está confirmada.
    estimacion: !pr.confirmado || paq.estado === 'referencia' || paq.estado === 'sin_tarifa'
  };
}

// La cotización en texto: para copiar o mandar por WhatsApp, tal cual se ve.
export function textoCotizacion(c, tarifas) {
  const l = [];
  l.push('Mi cotización Tannery City');
  l.push(c.nuevaInscripcion ? `Nuevo ingreso. Fecha de ingreso: ${fechaCorta(c.fecha)}` : 'Alumno ya inscrito');
  c.detalle.forEach(d => l.push(`Hijo ${d.n}: ${d.categoria}, ${d.modalidad} (${dinero(d.mensualidad)} al mes)`));
  l.push('');
  l.push(c.fecha ? `Mensualidad de ${mesDe(c.fecha)}${c.completo ? '' : ` (${c.semanas} de ${c.base} semanas)`}: ${dinero(c.proporcionalIndividual)}`
    : `Mensualidad completa: ${dinero(c.proporcionalIndividual)}`);
  if (c.nuevaInscripcion) l.push(`Inscripción (${c.detalle.length === 1 ? '1 alumno' : tarifas.inscripcion?.hermanos != null ? `${c.detalle.length} hermanos` : `${c.detalle.length} alumnos`}${c.temporada ? `, ingreso de ${MESES[c.temporada.desde - 1]} a ${MESES[c.temporada.hasta - 1]}` : ''}): ${dinero(c.inscripcion)}`);
  if (c.paquete.estado === 'aplica') l.push(`Ajuste familiar (${c.paquete.paquete.nombre}): ${dinero(c.ajusteFamiliar)}`);
  if (c.paquete.estado === 'referencia') l.push(`Paquete familiar ${c.paquete.paquete.nombre}: ${dinero(c.paquete.paquete.mensualidad)} al mes, por confirmar`);
  if (c.paquete.estado === 'sin_tarifa') l.push('Paquete familiar: solicitar cotización');
  if (c.paquete.motivo === 'tarifa_individual') l.push('Paquete familiar: no aplica a esta combinación, se cobra tarifa individual');
  if (c.fecha) {
    l.push(`Total del primer pago: ${dinero(c.primerPago)} ${tarifas.moneda}`);
    l.push(`Mensualidad regular desde ${mesSiguiente(c.fecha)}: ${dinero(c.mensualidadRegular)} ${tarifas.moneda}`);
  } else {
    l.push(`Total a pagar cada mes: ${dinero(c.primerPago)} ${tarifas.moneda}`);
  }
  if (c.recargo) l.push(`Si pagas después del día ${tarifas.recargo.diaLimite}: +${dinero(c.recargo)} de recargo, ${dinero(c.mensualidadConRecargo)} ${tarifas.moneda}`);
  l.push('');
  l.push(tarifas.notaProporcional);
  l.push(c.estimacion ? `Estimación. ${tarifas.nota}` : tarifas.nota);
  return l.join('\n');
}

export function ligaWhatsApp(texto, tarifas, hijos = 1) {
  const msg = `Hola, quiero información para inscribir a ${hijos > 1 ? 'mis hijos' : 'mi hijo'} en Tannery City.\n\n${texto}`;
  return `https://wa.me/${tarifas.whatsapp.numero}?text=${encodeURIComponent(msg)}`;
}
