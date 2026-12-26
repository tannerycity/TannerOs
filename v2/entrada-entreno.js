/* El renglón de entrenamiento de Home (26/12/2026, h173 y h174). Lo comparten
   la página pública (todo el club) y la sesión del papá (sólo las categorías
   de sus hijos, sin nombres: Home se abre en teléfonos compartidos). */
const hora = h => { const [a, m] = h.split(':').map(Number); return `${a % 12 || 12}:${String(m).padStart(2, '0')} ${a < 12 ? 'a.m.' : 'p.m.'}`; };
const junta = l => l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} y ${l.at(-1)}`;
const fecha = (dia, o) => new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', ...o }).format(new Date(`${dia}T12:00:00Z`)).replace('.', '');
const faltan = e => Math.round((new Date(`${e.dia}T12:00:00Z`) - new Date(`${e.hoy}T12:00:00Z`)) / 864e5);

export function textoEntreno(e) {
  if (!e?.dia || !e.bloques?.length) return null;
  const d = faltan(e);
  return {
    semana: fecha(e.dia, { weekday: 'short' }), numero: fecha(e.dia, { day: 'numeric' }),
    titulo: d === 0 ? 'Hoy hay entrenamiento' : d === 1 ? 'Mañana hay entrenamiento' : 'Próximo entrenamiento',
    bloques: e.bloques.map(b => ({ hora: hora(b.hora), categorias: junta(b.categorias) }))
  };
}
/* Una entrada por categoría. La hoja lleva el día más cercano; lo que cae otro
   día dice cuál. */
export function textoFamilia(lista) {
  const l = (Array.isArray(lista) ? lista : []).filter(e => e?.dia && e.bloques?.length).sort((a, b) => a.dia.localeCompare(b.dia));
  if (!l.length) return null;
  const e = l[0], d = faltan(e), varios = l.length > 1, mismoDia = l.every(x => x.dia === e.dia);
  const cuando = d === 0 ? 'hoy' : d === 1 ? 'mañana' : `el ${fecha(e.dia, { weekday: 'long' })}`;
  const grupos = new Map();
  for (const x of l) for (const b of x.bloques) { const k = `${x.dia} ${b.hora}`; grupos.set(k, [...(grupos.get(k) || []), ...b.categorias]); }
  return {
    semana: fecha(e.dia, { weekday: 'short' }), numero: fecha(e.dia, { day: 'numeric' }),
    titulo: !mismoDia ? 'Próximos entrenamientos' : varios ? `Tus Tanners entrenan ${cuando}` : `Tu Tanner entrena ${cuando}`,
    bloques: [...grupos].sort(([a], [b]) => a.localeCompare(b)).map(([k, c]) => {
      const [dia, h] = k.split(' '), otro = dia === e.dia ? '' : `${fecha(dia, { weekday: 'short' })} ${fecha(dia, { day: 'numeric' })}, `;
      return { hora: otro + hora(h), categorias: junta(c) };
    })
  };
}
/* Manda lo de la familia mientras haya sesión; al salir vuelve lo del club. */
export function pintaEntreno(datos, { familia = false } = {}) {
  const a = document.querySelector('.tc-entreno');
  if (!a) return;
  a.tosEntreno = { ...a.tosEntreno, [familia ? 'familia' : 'club']: familia ? textoFamilia(datos) : textoEntreno(datos) };
  const t = a.tosEntreno.familia || a.tosEntreno.club;
  a.hidden = !t;
  if (!t) return;
  a.querySelector('.tc-dia small').textContent = t.semana;
  a.querySelector('.tc-dia strong').textContent = t.numero;
  a.querySelector('b').textContent = t.titulo;
  a.querySelector('.tc-bloques').replaceChildren(...t.bloques.map(b => {
    const s = document.createElement('span'), h = document.createElement('i');
    h.textContent = b.hora; s.append(h, ` ${b.categorias}`); return s;
  }));
}
