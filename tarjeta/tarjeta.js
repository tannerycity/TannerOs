/* Tarjeta Familia sin pantalla (28/12/2026, h186). Se prueba con node.
 * El secreto va después de # y nunca llega a un servidor web. */
export const secretoDeLiga = hash => { let c = ''; try { c = decodeURIComponent(String(hash || '').replace(/^#/, '')).trim(); } catch { /* liga cortada */ } return /^[A-Za-z0-9_-]{16,40}$/.test(c) ? c : ''; };
export const ligaDeTarjeta = (origen, token) => `${origen}/tarjeta/#${token}`;
// La liga privada de cada marca: abre su escáner sin clave.
export const ligaDeEscaner = (origen, token) => `${origen}/tarjeta/negocio/#m=${token}`;
// Lo que trae el código leído con la cámara; vacío si no es una tarjeta.
export const codigoDeQR = texto => { const m = /\/tarjeta\/negocio\/?#([^#?\s]+)$/.exec(String(texto || '').trim()); return m ? secretoDeLiga(m[1]) : ''; };
export const ligaDeNegocio = (origen, codigo) => `${origen}/tarjeta/negocio/#${codigo}`;
// "Familia Tanner" en Tannery; en otro club, como le diga a sus jugadores.
export const apellidoDeFamilia = marca => String(marca?.playerNoun?.singular || '').trim() || 'del club';
export const colorDe = (hex, def) => /^#[0-9a-f]{6}$/i.test(String(hex || '')) ? hex : def;
export const fechaCorta = v => new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', timeZone: 'America/Mexico_City' }).format(new Date(/^\d{4}-\d\d-\d\d$/.test(v) ? `${v}T18:00:00Z` : v)).replace('.', '');
export const fechaHora = v => new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'America/Mexico_City' }).format(new Date(v));
/* Lo que le queda a la familia, en palabras. `quedan` es el cupo total (nulo: sin tope). */
export function quedan({ limite, usados = 0, periodo = 'mes', por = 'familia', cada = 1, quedan: cupo = null } = {}) {
  const lleno = limite && usados >= limite;
  if (lleno) return periodo === 'siempre' ? 'Ya lo usaste' : 'Ya lo usaste este mes';
  if (cupo === 0) return 'Se agotó';
  const n = limite ? limite - usados : 0, mio = !limite ? '' : por === 'nino' ? `${cada} por niño${periodo === 'mes' ? ' al mes' : ''}. ${n === 1 ? 'Te queda 1' : `Te quedan ${n}`}` : periodo === 'siempre' ? (n === 1 ? '1 por familia' : `Te quedan ${n}`) : n === 1 ? 'Te queda 1 este mes' : `Te quedan ${n} este mes`;
  return [mio, cupo ? (cupo === 1 ? 'Queda el último' : `Hay ${cupo} disponibles`) : ''].filter(Boolean).join('. ');
}
export const noDisponible = b => !!(b.limite && b.usados >= b.limite) || b.quedan === 0;
const primero = v => String(v ?? '').trim().split(/\s+/)[0].toLocaleLowerCase('es-MX').replace(/^\p{L}/u, c => c.toLocaleUpperCase('es-MX'));
export function mensajeFamilia({ nombre, yo = '', club = 'el club', liga, familia = '' }) {
  return `Hola${primero(nombre) ? ` ${primero(nombre)}` : ''}, ${yo ? `soy ${primero(yo)}, de ${club}` : `te escribimos de ${club}`}.\n\nYa está lista tu Tarjeta Familia${familia ? ` ${familia}` : ''}. Ábrela aquí y conoce tus beneficios:\n${liga}\n\nEnséñala antes de pagar. Es personal, no compartas la liga.`;
}
export function mensajeMarca({ contacto, marca, yo = '', club = 'el club', liga, beneficios = [], sucursales = 0 }) {
  return `Hola${primero(contacto) ? ` ${primero(contacto)}` : ''}, ${yo ? `soy ${primero(yo)}, de ${club}` : `te escribimos de ${club}`}.\n\nEste es el escáner de ${marca}:\n${liga}\n\n1. Ábrelo en tu celular. No necesitas cuenta ni descargar nada.\n2. Cuando llegue una familia, toca "Escanear tarjeta" y apunta a su código.${sucursales ? ' La primera vez elige tu sucursal, y en cada visita toca o escribe quién atiende.' : ''}\n3. Si sale verde, dale su beneficio. Si ya lo usó, te avisa.\n\nLo que das:\n${beneficios.map(b => `• ${b.title}${b.conditions ? ` (${b.conditions})` : ''}`).join('\n')}\n\nCompártelo sólo con tu equipo. Cada mes te mandamos cuántas familias fueron.`;
}
/* El corte para el dueño de la marca: totales, sin nombres ni teléfonos. */
export function mensajeResumen({ contacto, marca, yo = '', club = 'el club', cuando, usos, familias, nuevos, sucursales = [] }) {
  const n = (v, u, m) => `${v} ${v === 1 ? u : m}`;
  return `Hola${primero(contacto) ? ` ${primero(contacto)}` : ''}, ${yo ? `soy ${primero(yo)}, de ${club}` : `te escribimos de ${club}`}.\n\nEste es el resumen de ${marca}. ${cuando}:\n• ${n(usos, 'beneficio entregado', 'beneficios entregados')}\n• ${n(familias, 'familia', 'familias')}\n• ${n(nuevos, 'cliente nuevo', 'clientes nuevos')}${sucursales.length ? `\n\nPor sucursal:\n${sucursales.map(s => `• ${s.nombre}: ${s.usos}`).join('\n')}` : ''}\n\n¡Gracias por apoyar a nuestras familias!`;
}
export function mensajeBeneficio({ nombre, yo = '', club = 'el club', titulo, marca, condiciones = '', liga }) {
  return `Hola${primero(nombre) ? ` ${primero(nombre)}` : ''}, ${yo ? `soy ${primero(yo)}, de ${club}` : `te escribimos de ${club}`}.\n\nTienes un beneficio que todavía no usas: ${titulo}, con ${marca}.${condiciones ? `\n${condiciones}` : ''}\n\nEnseña tu tarjeta para recibirlo:\n${liga}`;
}
