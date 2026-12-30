/* Quién soy y qué puedo abrir, sin preguntarlo en cada pantalla (26/12/2026).

   Mich: "que sea más rápido... para que cuando las usen esté más chido".
   Cada módulo preguntaba quién eres, esperaba, preguntaba tus permisos,
   esperaba, y hasta entonces pedía sus datos. Y doble: una vez el marco
   (branding-auto) y otra el módulo. Con 4G son segundos de pantalla vacía.

   Ahora la respuesta se guarda en ESTA pestaña hasta 5 minutos: la siguiente
   pantalla arranca con ella y por detrás se vuelve a preguntar, así un cambio
   de permisos entra a más tardar en la pantalla que sigue.

   No es seguridad ni la reemplaza: esto sólo decide qué se pinta. Cada consulta
   y cada escritura las sigue autorizando la base con la sesión real. */
import { LLAVE_SESION_AUTH } from './config-supabase.js';
import { ordenaContextos } from './sucursales.js';
const GUARDABLES = new Set(['v2_my_context', 'v2_my_navigation', 'v2_my_modules']);
// Lo que cambia quién soy o qué puedo: borra lo guardado.
const CAMBIAN = /^v2_(update_membership|set_membership_module_access|link_staff_account|accept_\w+|delete_staff_member|save_staff_member)$/;
const PREFIJO = 'tc-permisos:', VIDA = 5 * 60 * 1000;
const LLAVE_SESION = LLAVE_SESION_AUTH;

const deQuien = () => { try { return JSON.parse(localStorage.getItem(LLAVE_SESION) || 'null')?.user?.id || null; } catch { return null; } };
export function olvidaPermisos() {
  try { for (const k of Object.keys(sessionStorage)) if (k.startsWith(PREFIJO)) sessionStorage.removeItem(k); } catch { /* sin almacenamiento */ }
}
function lee(k) {
  try { const g = JSON.parse(sessionStorage.getItem(k) || 'null'), edad = Date.now() - g?.t; return edad >= 0 && edad < VIDA ? g.data : null; } catch { return null; }
}

const enVuelo = new Map();
let vuelta = 0; // sube al olvidar: una respuesta pedida antes ya no se guarda

export function conPermisosGuardados(cliente) {
  const original = cliente.rpc.bind(cliente);
  const pide = (k, nombre, args) => {
    if (!enVuelo.has(k)) {
      const mia = vuelta;
      enVuelo.set(k, Promise.resolve(original(nombre, args)).then(r => {
        // Sólo respuestas buenas y con algo: un error o "sin club" se vuelve a preguntar.
        if (!r.error && Array.isArray(r.data) && r.data.length && mia === vuelta) {
          try { sessionStorage.setItem(k, JSON.stringify({ t: Date.now(), data: r.data })); } catch { /* sin espacio */ }
        }
        return r;
      }).finally(() => enVuelo.delete(k)));
    }
    // Copia por quien pregunta: nadie le mueve los renglones a otro.
    return enVuelo.get(k).then(r => ({ ...r, data: r.data == null ? r.data : structuredClone(r.data) }));
  };
  // Sucursales (30/12/2026): el club elegido en este teléfono va primero en
  // v2_my_context, que es el que abren todas las pantallas.
  const sucursal = (nombre, p) => nombre !== 'v2_my_context' ? p
    : Promise.resolve(p).then(r => r && !r.error && Array.isArray(r.data) ? { ...r, data: ordenaContextos(r.data, deQuien() || r.data[0]?.user_id) } : r);
  cliente.rpc = (nombre, args, opciones) => sucursal(nombre, rpcGuardado(nombre, args, opciones));
  const rpcGuardado = (nombre, args, opciones) => {
    if (CAMBIAN.test(nombre)) {
      const olvida = () => { vuelta++; enVuelo.clear(); olvidaPermisos(); };
      olvida();
      return Promise.resolve(original(nombre, args, opciones)).finally(olvida);
    }
    const yo = !opciones && GUARDABLES.has(nombre) ? deQuien() : null;
    if (!yo) return original(nombre, args, opciones);
    const k = `${PREFIJO}${yo}:${nombre}:${args?.organization_id || ''}`, guardado = lee(k);
    if (!guardado) return pide(k, nombre, args);
    pide(k, nombre, args).catch(() => {}); // se revisa por detrás
    return Promise.resolve({ data: guardado, error: null, count: null, status: 200, statusText: 'OK' });
  };
  cliente.auth.onAuthStateChange(evento => { if (evento === 'SIGNED_OUT') { vuelta++; enVuelo.clear(); olvidaPermisos(); } });
  return cliente;
}
