// Un código, dos instalaciones (29/12/2026): construir.mjs cambia el Supabase
// según las variables de Vercel, y sin ellas deja el de Tannery.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { aplicaSupabase, aplicaSitio, construir } from './construir.mjs';
import { SUPABASE_URL, SUPABASE_LLAVE, LLAVE_SESION_AUTH, urlPublica, SITIO } from '../v2/config-supabase.js';

let n = 0;
const ok = (c, m) => { if (!c) { console.error(`FALLA: ${m}`); process.exit(1); } n++; };
const RAIZ = path.resolve(new URL('..', import.meta.url).pathname);
const lee = r => fs.readFileSync(path.join(RAIZ, r));

ok(SUPABASE_URL === 'https://pacnegivzgxpanphrnwp.supabase.co', 'sin variables, el de Tannery');
ok(SUPABASE_LLAVE.startsWith('sb_publishable_'), 'la llave es la publicable');
ok(LLAVE_SESION_AUTH === 'sb-pacnegivzgxpanphrnwp-auth-token', 'la sesión guardada se llama como la guarda supabase-js');
ok(urlPublica('tanneros-branding', 'org/mi logo.png') === `${SUPABASE_URL}/storage/v1/object/public/tanneros-branding/org/mi%20logo.png`, 'foto pública con ruta escapada');

const base = () => new Map([['/v2/config-supabase.js', lee('v2/config-supabase.js')], ['/v2/familias/index.html', lee('v2/familias/index.html')]]);
const c0 = base();
ok(aplicaSupabase(c0, {}) === null, 'sin variables no se toca nada');
ok(c0.get('/v2/config-supabase.js').equals(lee('v2/config-supabase.js')), 'sin variables el archivo queda igual');

const OTRO = 'https://abcdefghijklmnopqrst.supabase.co', LLAVE = 'sb_publishable_OtroClub_123';
const c1 = base();
ok(aplicaSupabase(c1, { SUPABASE_URL: OTRO + '/', SUPABASE_PUBLISHABLE_KEY: LLAVE }) === OTRO, 'acepta la de Mi Club FC');
const conf = c1.get('/v2/config-supabase.js').toString();
ok(conf.includes(`SUPABASE_URL = '${OTRO}'`) && conf.includes(`SUPABASE_LLAVE = '${LLAVE}'`), 'config reescrita');
ok(!conf.includes('pacnegivzgxpanphrnwp.supabase.co\''), 'no queda la de Tannery en la config');
const html = c1.get('/v2/familias/index.html').toString();
ok(html.includes(`href="${OTRO}"`) && !html.includes('pacnegivzgxpanphrnwp'), 'el preconnect apunta a la nueva');

const falla = env => { try { aplicaSupabase(base(), env); return false; } catch { return true; } };
ok(falla({ SUPABASE_URL: OTRO }), 'falta la llave: no publica');
ok(falla({ SUPABASE_URL: OTRO, SUPABASE_PUBLISHABLE_KEY: 'sb_secret_xyz' }), 'nunca la llave secreta');
ok(falla({ SUPABASE_URL: 'https://evil.example.com', SUPABASE_PUBLISHABLE_KEY: LLAVE }), 'sólo direcciones de Supabase');

// Construcción completa con las variables: nada en dist/ apunta a Tannery
// (gateway/ es un programa de servidor y lee process.env).
const destino = fs.mkdtempSync(path.join(os.tmpdir(), 'construye-'));
const previo = { u: process.env.SUPABASE_URL, k: process.env.SUPABASE_PUBLISHABLE_KEY };
process.env.SUPABASE_URL = OTRO; process.env.SUPABASE_PUBLISHABLE_KEY = LLAVE;
try { construir(destino); } finally {
  if (previo.u === undefined) delete process.env.SUPABASE_URL; else process.env.SUPABASE_URL = previo.u;
  if (previo.k === undefined) delete process.env.SUPABASE_PUBLISHABLE_KEY; else process.env.SUPABASE_PUBLISHABLE_KEY = previo.k;
}
const quedan = [];
(function recorre(d) {
  for (const f of fs.readdirSync(d)) {
    const p = path.join(d, f);
    if (fs.statSync(p).isDirectory()) recorre(p);
    else if (/\.(m?js|html|css)$/.test(f) && !path.relative(destino, p).startsWith('gateway') && fs.readFileSync(p, 'utf8').includes('pacnegivzgxpanphrnwp')) quedan.push(path.relative(destino, p));
  }
})(destino);
fs.rmSync(destino, { recursive: true, force: true });
ok(quedan.length === 0, `con Mi Club FC, dist/ aún nombra a Tannery en: ${quedan.join(', ')}`);

// La dirección del sitio (30/12/2026): las ligas que se mandan llevan a esta instalación.
ok(SITIO === 'https://app.tannerycity.com', 'sin variables, el sitio de Tannery');
{ const c = base(); ok(aplicaSitio(c, {}) === null, 'sin SITIO_URL no se toca');
  ok(aplicaSitio(c, { SITIO_URL: 'https://app.miclubfc.mx/' }) === 'https://app.miclubfc.mx', 'acepta el dominio de Mi Club FC');
  ok(c.get('/v2/config-supabase.js').toString().includes("SITIO = 'https://app.miclubfc.mx'"), 'lo escribe en la config');
  for (const malo of ['http://app.miclubfc.mx', 'https://app.miclubfc.mx/familias', "https://x.mx'; alert(1)//"]) {
    let fallo = false; try { aplicaSitio(base(), { SITIO_URL: malo }); } catch { fallo = true; }
    ok(fallo, `rechaza ${malo}`);
  } }

console.log(`Config de Supabase OK · ${n} revisiones: un solo archivo, cambia por instalación, nunca la llave secreta`);
