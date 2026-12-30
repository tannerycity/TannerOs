/* A qué Supabase se conecta esta instalación (29/12/2026).

   Mich: "Y ya son 2 cosas distintas". Un solo código y dos instalaciones:
   Tannery (este proyecto) y Mi Club FC (su propio Supabase). Antes la
   dirección y la llave pública estaban escritas a mano en 57 archivos; ahora
   sólo aquí. Ningún otro archivo del navegador puede nombrarlas
   (scripts/barreras/supabase-en-un-solo-lugar.mjs).

   Cómo se cambia por instalación: scripts/construir.mjs reescribe este archivo
   al publicar si Vercel trae SUPABASE_URL y SUPABASE_PUBLISHABLE_KEY (y
   INSTALACION). Sin esas variables queda Tannery, así que el sitio de hoy no
   cambia.

   La llave es la PUBLICABLE (la que ya viaja a cualquier navegador): la
   seguridad la ponen las reglas de la base, no esconder esta llave. */
export const SUPABASE_URL = 'https://pacnegivzgxpanphrnwp.supabase.co';
export const SUPABASE_LLAVE = 'sb_publishable_XG-mi_NVeit5BSco9t9AaQ_pk8CU0QG';

// Qué instalación es (29/12/2026, paso 2): 'tannery' (app.tannerycity.com) o
// 'plataforma' (Mi Club FC). En 'plataforma' la entrada sin ?club= es la de
// Mi Club FC y las páginas públicas no caen en Tannery. construir.mjs lo cambia
// con la variable INSTALACION de Vercel.
export const INSTALACION = 'tannery';

// La dirección del sitio (30/12/2026): las ligas que se mandan (invitaciones,
// visorías, credenciales) llevan a ESTA instalación, no a la de Tannery.
// construir.mjs la cambia con la variable SITIO_URL de Vercel.
export const SITIO = 'https://app.tannerycity.com';

// Donde supabase-js guarda la sesión en el teléfono: sb-<proyecto>-auth-token.
export const LLAVE_SESION_AUTH = `sb-${new URL(SUPABASE_URL).hostname.split('.')[0]}-auth-token`;

// Foto o logo público de un bucket: /storage/v1/object/public/<bucket>/<ruta>.
export const urlPublica = (bucket, ruta) =>
  `${SUPABASE_URL}/storage/v1/object/public/${bucket}/${String(ruta).split('/').map(encodeURIComponent).join('/')}`;
