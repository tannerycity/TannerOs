// Los precios fijos viven en un solo lugar
//
// Una barrera por archivo, a proposito: ver scripts/barreras/README.md.
//
// Presidencia (31/12/2026): "hagamos precios fijos, porque si no después es
// un pedo". v2/precios-mcfc.js (página de precios y panel) y la última
// migración que siembra platform_settings 'extraPrices' (el cobro del día 1)
// tienen que decir lo mismo. Y la regla de los precios: planes que terminan
// en 99 y extras en cientos cerrados, para que toda suma termine en 99.
import fs from 'node:fs';

const { PLANES, EXTRAS, SEDE_EXTRA } = await import('../../v2/precios-mcfc.js');

export default function comprobar() {
  const errors = [];
  const migraciones = fs.readdirSync('supabase/migrations').filter(f => f.endsWith('.sql')).sort();
  let sembrado = null, bundles = null;
  for (const f of migraciones) {
    const sql = fs.readFileSync('supabase/migrations/' + f, 'utf8');
    const m = sql.match(/\('extraPrices',\s*'(\{[^']*\})'/); if (m) sembrado = JSON.parse(m[1]);
    const b = sql.match(/\('extraBundles',\s*'(\{[^']*\})'/); if (b) bundles = JSON.parse(b[1]);
  }
  if (!sembrado) return ['Precios: ninguna migración siembra platform_settings extraPrices'];
  const esperado = { ...Object.fromEntries(Object.entries(EXTRAS).map(([k, e]) => [k, e.mensual])), sede: SEDE_EXTRA };
  for (const k of new Set([...Object.keys(esperado), ...Object.keys(sembrado)]))
    if (esperado[k] !== sembrado[k]) errors.push(`Precios: "${k}" vale ${esperado[k]} en v2/precios-mcfc.js y ${sembrado[k]} en la migración. Agrega una migración nueva con extraPrices al día`);
  const con = Object.fromEntries(Object.entries(EXTRAS).filter(([, e]) => e.con).map(([k, e]) => [k, e.con]));
  if (JSON.stringify(Object.entries(con).sort()) !== JSON.stringify(Object.entries(bundles || {}).sort()))
    errors.push('Precios: lo que viene incluido con otro extra (EXTRAS[].con) no coincide con extraBundles de la migración');
  for (const p of PLANES) if (p.mensual && p.mensual % 100 !== 99) errors.push(`Precios: el plan ${p.nombre} cuesta ${p.mensual}; los planes terminan en 99`);
  for (const [k, v] of Object.entries(esperado)) if (v % 100 !== 0) errors.push(`Precios: "${k}" cuesta ${v}; los extras van en cientos cerrados`);
  for (const [k, e] of Object.entries(EXTRAS)) if (e.con && !EXTRAS[e.con]) errors.push(`Precios: "${k}" viene con "${e.con}", que no es un extra`);
  return errors;
}
