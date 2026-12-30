/* A qué Supabase se conecta esta instalación (29/12/2026).

   Mich: "Y ya son 2 cosas distintas". Un solo código y dos instalaciones:
   Tannery y Mi Club FC, cada una con su Supabase. La dirección y la llave
   pública sólo viven aquí: ningún otro archivo del navegador puede nombrarlas
   (scripts/barreras/supabase-en-un-solo-lugar.mjs).

   Un sitio, dos dominios (30/12/2026). Mich no quiere pagar otro Vercel: el
   mismo proyecto sirve app.tannerycity.com y app.miclubfc.mx. Este archivo ve
   por qué dominio entraron y elige la base, la marca y el sitio:
     · app.miclubfc.mx (y miclubfc.mx, www.) → Mi Club FC
     · cualquier otro (Tannery, vistas previas de Vercel, pruebas) → Tannery
   Así cada mejora llega a los dos al mismo tiempo y nada se hace dos veces.

   construir.mjs todavía puede cambiar lo de "BASE_" con variables de Vercel
   (SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, INSTALACION, SITIO_URL) por si algún
   día Mi Club FC tiene su propio proyecto de Vercel.

   La llave es la PUBLICABLE (la que ya viaja a cualquier navegador): la
   seguridad la ponen las reglas de la base, no esconder esta llave. */
const BASE_SUPABASE_URL = 'https://pacnegivzgxpanphrnwp.supabase.co';
const BASE_SUPABASE_LLAVE = 'sb_publishable_XG-mi_NVeit5BSco9t9AaQ_pk8CU0QG';
const BASE_INSTALACION = 'tannery';
const BASE_SITIO = 'https://app.tannerycity.com';

// Mi Club FC: su propio Supabase (organización "Mi Club FC", cuenta aparte).
export const MI_CLUB_FC = Object.freeze({
  url: 'https://wnagtxybxofzeaabdgfm.supabase.co',
  llave: 'sb_publishable_A0ufyCH4rBy4b9xPhj7EDQ_lMOistft',
  sitio: 'https://app.miclubfc.mx',
  dominios: Object.freeze(['app.miclubfc.mx', 'miclubfc.mx', 'www.miclubfc.mx'])
});

// ¿Entraron por el dominio de Mi Club FC? Sin su llave todavía no se usa:
// mejor ver Tannery que una app sin base.
export const esDominioMiClubFC = (host = globalThis.location?.hostname) =>
  MI_CLUB_FC.dominios.includes(String(host || '').toLowerCase());
const AQUI = esDominioMiClubFC() && !!MI_CLUB_FC.llave;

export const SUPABASE_URL = AQUI ? MI_CLUB_FC.url : BASE_SUPABASE_URL;
export const SUPABASE_LLAVE = AQUI ? MI_CLUB_FC.llave : BASE_SUPABASE_LLAVE;

// Qué instalación es: 'tannery' (app.tannerycity.com) o 'plataforma' (Mi Club
// FC). En 'plataforma' la entrada sin ?club= es la de Mi Club FC y las páginas
// públicas no caen en Tannery.
export const INSTALACION = AQUI ? 'plataforma' : BASE_INSTALACION;

// La dirección del sitio (30/12/2026): las ligas que se mandan (invitaciones,
// visorías, credenciales) llevan a ESTA instalación, no a la de Tannery.
export const SITIO = AQUI ? MI_CLUB_FC.sitio : BASE_SITIO;

// Donde supabase-js guarda la sesión en el teléfono: sb-<proyecto>-auth-token.
export const LLAVE_SESION_AUTH = `sb-${new URL(SUPABASE_URL).hostname.split('.')[0]}-auth-token`;

// Foto o logo público de un bucket: /storage/v1/object/public/<bucket>/<ruta>.
export const urlPublica = (bucket, ruta) =>
  `${SUPABASE_URL}/storage/v1/object/public/${bucket}/${String(ruta).split('/').map(encodeURIComponent).join('/')}`;
