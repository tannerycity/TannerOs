// Huecos del aviso (24/12/2026): los documentos traen "[PENDIENTE: …]" donde
// falta un dato del club (domicilio, correo). La misión pregunta cada hueco una
// sola vez, aunque salga en varios documentos, y lo rellena en todos.
const PATRON = /\[PENDIENTE:\s*([^\]]+?)\s*\]/g;

export function huecosDe(documentos = []) {
  const vistos = new Map();
  for (const d of documentos || []) {
    for (const m of String(d?.body || '').matchAll(PATRON)) {
      const texto = m[1].trim();
      if (!vistos.has(texto)) vistos.set(texto, { texto, marca: m[0], docs: new Set(), tipo: /correo|e-?mail/i.test(texto) ? 'email' : 'texto' });
      vistos.get(texto).docs.add(d.code);
    }
  }
  return [...vistos.values()].map(h => ({ ...h, docs: [...h.docs] }));
}

// Reemplaza cada "[PENDIENTE: texto]" que tenga respuesta. Lo que no tiene
// respuesta se queda como estaba (no se pierde el aviso).
export function rellena(body, respuestas = {}) {
  return String(body || '').replace(PATRON, (todo, texto) => {
    const r = String(respuestas[texto.trim()] ?? '').trim();
    return r ? r : todo;
  });
}

export function problemaDeHueco(hueco, valor) {
  const v = String(valor ?? '').trim();
  if (!v) return 'Escribe este dato para completar el aviso.';
  if (v.length > 300) return 'Es muy largo: resume en menos de 300 letras.';
  if (/[\[\]]/.test(v)) return 'Quita los corchetes [ ].';
  if (hueco?.tipo === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return 'Ese correo no se ve bien. Ejemplo: contacto@tuclub.com';
  return null;
}
