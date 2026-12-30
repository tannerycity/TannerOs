/* El nombre de la plataforma que se vende a otros clubes (22/11/2026).
   Presidencia: "que no venga nada con los nombres de Tannery, ni TannerOS, ni
   Tanners... ya escogimos el nombre de nuestra plataforma... ahorita te lo
   digo". Y luego: "sí, se llama Mi Club FC". Es el nombre oficial. Cambiarlo
   es cambiar esta línea: todo lo que ve un club que no es Tannery (incluidos los clubes demo)
   sale de aquí. Tannery se sigue viendo como TannerOS. */
import { INSTALACION, MI_CLUB_FC } from './config-supabase.js';
export const PLATAFORMA = Object.freeze({
  nombre: 'Mi Club FC',
  jugador: Object.freeze({ singular: 'Jugador', plural: 'Jugadores' }),
  // Dominios propios de Mi Club FC (sin "www."), 30/12/2026: miclubfc.mx. Viven
  // en v2/config-supabase.js, que también elige su base por el dominio.
  dominios: Object.freeze(MI_CLUB_FC.dominios.filter(d => !d.startsWith('www.')))
});

// ¿Estamos en un dominio de la plataforma? (las pruebas lo fuerzan con
// window.__tosDominioPlataforma).
// La instalación de Mi Club FC (INSTALACION = 'plataforma') lo es en cualquier
// dominio, también en sus vistas previas de Vercel.
export const esInstalacionPlataforma = () => INSTALACION === 'plataforma';
export const esDominioPlataforma = (host = globalThis.location?.hostname || '') =>
  !!globalThis.__tosDominioPlataforma || esInstalacionPlataforma() || PLATAFORMA.dominios.includes(String(host).replace(/^www\./, ''));

// ¿Es Tannery? Por la marca guardada del club. Sin marca guardada no se sabe
// de quién es, y se deja como estaba (Tannery): los clubes demo y los nuevos sí
// la traen, porque el alta guarda su nombre.
export const esTannery = marca => { const t = String(marca?.brand || marca?.name || '').trim(); return !t || /tannery/i.test(t); };
