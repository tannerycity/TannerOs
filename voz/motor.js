/* EL MOTOR DE LA VOZ TANNER (29/12/2026). Sin DOM, para probarlo en Node.
 * Las reglas vienen en el cuestionario (dato), no en la pantalla. La base aplica
 * las mismas al recibir (private.voz_cumple y private.voz_limpia). */
const lista = v => v == null ? [] : Array.isArray(v) ? v : [v];

export function cumple(si, r) {
  if (!si) return true;
  const toca = c => { const esta = lista(r[c.q]).some(x => (c.en || c.no_en || []).includes(x)); return c.en ? esta : !esta; };
  return si.alguna ? si.alguna.some(toca) : (si.todas || []).every(toca);
}

/* Quita lo que ya no aplica (cambió una respuesta de atrás) y lo inválido. */
export function limpia(cuest, r) {
  const out = {};
  for (const q of cuest.preguntas) {
    if (q.nivel === 'banco' || !(q.codigo in r) || !cumple(q.si, out)) continue;
    let v = r[q.codigo];
    if (q.tipo === 'colonia') { if (typeof v === 'string' && v) out[q.codigo] = v; continue; }
    const vale = x => (q.opciones || []).some(o => o.v === x);
    if (q.tipo === 'varias') {
      v = [...new Set(lista(v))].filter(vale);
      const sola = (q.solas || []).find(x => v.includes(x));
      if (sola && v.length > 1) v = [sola];
      if (v.length) out[q.codigo] = v;
    } else if (typeof v === 'string' && vale(v)) out[q.codigo] = v;
  }
  return out;
}

/* Marcar en selección múltiple: "Ninguno" no convive con nada. */
export function marca(q, actual, v) {
  const a = lista(actual), solas = q.solas || [];
  if (a.includes(v)) return a.filter(x => x !== v);
  return solas.includes(v) ? [v] : [...a.filter(x => !solas.includes(x)), v];
}

/* La ruta principal: las esenciales y, al final, hasta maxExtras adicionales
 * por prioridad. Las que no caben pasan a la profundización voluntaria. Van al
 * final para que ninguna esencial dependa de cuántas adicionales tocaron. */
export function ruta(cuest, r) {
  const limpio = limpia(cuest, r), aplica = q => q.nivel !== 'banco' && cumple(q.si, limpio);
  const core = cuest.preguntas.filter(q => q.nivel === 'core');
  const extras = cuest.preguntas.filter(q => q.nivel === 'extra' && aplica(q)).sort((a, b) => (a.prioridad ?? 999) - (b.prioridad ?? 999));
  const tope = Math.min(cuest.maxExtras ?? 8, 8), dentro = extras.slice(0, tope), fuera = extras.slice(tope);
  const mas = [...fuera, ...cuest.preguntas.filter(q => q.nivel === 'insight' && aplica(q))];
  const temas = (cuest.bloques || []).map(b => ({ ...b, preguntas: mas.filter(q => q.bloque === b.k) })).filter(b => b.preguntas.length);
  return { principal: [...core, ...dentro], core, extras: dentro, temas };
}
export const contestada = (q, r) => lista(r[q.codigo]).length > 0;
/* Una señal en seguridad o trato: se enseña el canal de atención. */
export const preocupa = (q, r) => lista(r[q.codigo]).some(v => (q.alerta || []).includes(v));
