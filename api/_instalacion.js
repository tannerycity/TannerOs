// A qué Supabase habla cada liga del servidor (30/12/2026).
//
// Un sitio, dos dominios: el mismo proyecto de Vercel sirve app.tannerycity.com
// y app.miclubfc.mx. Igual que v2/config-supabase.js en el navegador, aquí se
// elige por el dominio con que llegó la petición. Los archivos de api/ que
// empiezan con "_" no son ligas: Vercel no los publica.
const TANNERY = Object.freeze({
  url: process.env.SUPABASE_URL || 'https://pacnegivzgxpanphrnwp.supabase.co',
  llave: process.env.SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_XG-mi_NVeit5BSco9t9AaQ_pk8CU0QG',
  sitio: process.env.SITIO_URL || 'https://app.tannerycity.com',
  nombre: 'Tannery City',
  plataforma: false
});
// Mismos valores que MI_CLUB_FC en v2/config-supabase.js.
const MI_CLUB_FC = Object.freeze({
  url: 'https://wnagtxybxofzeaabdgfm.supabase.co',
  llave: 'sb_publishable_A0ufyCH4rBy4b9xPhj7EDQ_lMOistft',
  sitio: 'https://app.miclubfc.mx',
  nombre: 'Mi Club FC',
  plataforma: true
});
const DOMINIOS_MI_CLUB_FC = new Set(['app.miclubfc.mx', 'miclubfc.mx', 'www.miclubfc.mx']);

function hostDe(req) {
  return String(req?.headers?.['x-forwarded-host'] || req?.headers?.host || '').split(',')[0].trim().split(':')[0].toLowerCase();
}
function instalacionDe(req) {
  return DOMINIOS_MI_CLUB_FC.has(hostDe(req)) && MI_CLUB_FC.llave ? MI_CLUB_FC : TANNERY;
}
module.exports = { instalacionDe, hostDe, TANNERY, MI_CLUB_FC, DOMINIOS_MI_CLUB_FC };
