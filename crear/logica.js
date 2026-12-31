/* Crea tu club: lo que no depende de la pantalla (31/12/2026).
   Presidencia: "que se inscribieran y que pagaran y ya nomás yo me metiera".
   El servidor vuelve a revisar todo (h217); esto sólo ayuda a escribir bien. */

// "Titanes de León F.C." → "titanes-de-leon-fc"
export function slugDe(nombre) {
  return String(nombre || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[.'’]/g, '').replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '').slice(0, 50).replace(/-+$/g, '');
}

// Mientras escribe el link a mano: sin acentos, espacios como guiones.
export const limpiaSlug = v => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '').slice(0, 50);

export const SLUG_VALIDO = /^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/;
export const CORREO_VALIDO = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

// Lo que falta en el paso 1 (el club). Vacío = puede seguir.
export function faltaClub({ nombre, slug, libre }) {
  const n = String(nombre || '').trim();
  if (n.length < 2) return 'Escribe el nombre de tu club';
  if (n.length > 80) return 'El nombre es muy largo';
  if (!SLUG_VALIDO.test(String(slug || ''))) return 'Tu link lleva de 3 a 50 letras, números o guiones';
  if (libre === false) return 'Ese link ya está ocupado, prueba otro';
  return '';
}

// Lo que falta en el paso 2 (tú). Si ya tiene cuenta no pide nombre ni WhatsApp.
export function faltaDueno({ nombre, whatsapp, correo, contrasena }, yaTengoCuenta = false) {
  if (!yaTengoCuenta) {
    if (String(nombre || '').trim().length < 2) return 'Escribe tu nombre';
    if (String(whatsapp || '').replace(/\D/g, '').length < 10) return 'Escribe tu WhatsApp a 10 dígitos';
  }
  if (!CORREO_VALIDO.test(String(correo || '').trim())) return 'Escribe un correo válido';
  if (String(contrasena || '').length < 8) return 'La contraseña lleva al menos 8 caracteres';
  return '';
}

// Lo que se guarda en la cuenta mientras confirma su correo, y lo que se
// manda al servidor para crear el club.
export function clubPendiente({ nombre, slug, ciudad, color, duenoNombre, whatsapp }) {
  return {
    name: String(nombre || '').trim().slice(0, 80),
    slug,
    city: String(ciudad || '').trim().slice(0, 80),
    colors: /^#[0-9a-f]{6}$/i.test(color || '') ? { primary: color } : {},
    owner: { name: String(duenoNombre || '').trim().slice(0, 80), phone: String(whatsapp || '').replace(/\D/g, '').slice(-10) }
  };
}

// Errores del servidor dichos como persona.
export function errorBonito(mensaje) {
  const m = String(mensaje || '');
  if (/already registered|already been registered|User already/i.test(m)) return 'Ese correo ya tiene cuenta. Toca «Ya tengo cuenta» y entra con tu contraseña.';
  if (/Invalid login/i.test(m)) return 'El correo o la contraseña no coinciden.';
  if (/Email not confirmed/i.test(m)) return 'Primero confirma tu correo: te mandamos un enlace.';
  if (/rate limit|too many/i.test(m)) return 'Muchos intentos seguidos. Espera un minuto e intenta otra vez.';
  if (/Password should|weak/i.test(m)) return 'Esa contraseña es muy débil. Usa al menos 8 caracteres con letras y números.';
  return m || 'Algo salió mal. Intenta otra vez.';
}
