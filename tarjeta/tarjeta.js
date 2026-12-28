/* Tarjeta Familia sin pantalla (28/12/2026, h186). Se prueba con node.
 * El secreto va después de # y nunca llega a un servidor web. */
export const secretoDeLiga = hash => { let c = ''; try { c = decodeURIComponent(String(hash || '').replace(/^#/, '')).trim(); } catch { /* liga cortada */ } return /^[A-Za-z0-9_-]{16,40}$/.test(c) ? c : ''; };
export const ligaDeTarjeta = (origen, token) => `${origen}/tarjeta/#${token}`;
export const ligaDeNegocio = (origen, codigo) => `${origen}/tarjeta/negocio/#${codigo}`;
// "Familia Tanner" en Tannery; en otro club, como le diga a sus jugadores.
export const apellidoDeFamilia = marca => String(marca?.playerNoun?.singular || '').trim() || 'del club';
export const colorDe = (hex, def) => /^#[0-9a-f]{6}$/i.test(String(hex || '')) ? hex : def;
export const fechaCorta = v => new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', timeZone: 'America/Mexico_City' }).format(new Date(/^\d{4}-\d\d-\d\d$/.test(v) ? `${v}T18:00:00Z` : v)).replace('.', '');
/* Cuántas le quedan este mes; vacío si no tiene límite. */
export function quedan({ limite, usados = 0 } = {}) {
  if (!limite) return '';
  const n = Math.max(0, limite - usados);
  return n === 0 ? 'Ya lo usaste este mes' : n === 1 ? 'Te queda 1 este mes' : `Te quedan ${n} este mes`;
}
const primero = v => String(v ?? '').trim().split(/\s+/)[0].toLocaleLowerCase('es-MX').replace(/^\p{L}/u, c => c.toLocaleUpperCase('es-MX'));
export function mensajeFamilia({ nombre, yo = '', club = 'el club', liga, familia = '' }) {
  return `Hola${primero(nombre) ? ` ${primero(nombre)}` : ''}, ${yo ? `soy ${primero(yo)}, de ${club}` : `te escribimos de ${club}`}.\n\nYa está lista tu Tarjeta Familia${familia ? ` ${familia}` : ''}. Ábrela aquí y conoce tus beneficios:\n${liga}\n\nEnséñala antes de pagar. Es personal, no compartas la liga.`;
}
export function mensajeMarca({ contacto, marca, yo = '', club = 'el club', clave, beneficios = [] }) {
  return `Hola${primero(contacto) ? ` ${primero(contacto)}` : ''}, ${yo ? `soy ${primero(yo)}, de ${club}` : `te escribimos de ${club}`}.\n\nEsto es lo que ${marca} les da a nuestras familias:\n${beneficios.map(b => `• ${b.title}${b.conditions ? ` (${b.conditions})` : ''}`).join('\n')}\n\nCuando llegue una familia:\n1. Pídele su tarjeta y lee el código con la cámara de tu celular.\n2. Revisa que diga "Tarjeta vigente".\n3. Escribe tu clave: ${clave}. Sólo la primera vez en cada celular.\n4. Toca "Registrar" en el beneficio que le diste.\n\nTu clave es sólo para tu equipo. Así te decimos cada mes cuántas veces se usó.`;
}
