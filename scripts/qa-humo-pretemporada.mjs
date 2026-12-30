/* Pretemporada en el Inicio (30/12/2026). Presidencia: "que tenga como un
 * onboarding de decir: primero entra acá para que configures todo".
 * Monta v2/pretemporada-inicio.js con un rpc falso y revisa: el dueño ve su
 * siguiente reto; un profe no; un club campeón no ve nada; un club nuevo (0
 * retos) entra directo a Primeros pasos una sola vez; un demo nunca se va. */
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { chromium } from 'playwright-core';
const RAIZ = process.cwd();
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const FAKE = 'export function createClient(){return{auth:{getSession:async()=>({data:{session:null}}),onAuthStateChange(){return{data:{subscription:{unsubscribe(){}}}}}},rpc:async()=>({data:null,error:null})}}';
const PAGINA = `<!doctype html><html><body><section id="pretemporadaInicio" class="hidden"></section><script type="module">
  import { pintaPretemporada } from '/v2/pretemporada-inicio.js';
  const rpc = async () => window.__datos;
  window.__m = await pintaPretemporada({ rpc, ctx: window.__ctx });
  window.__listo = true;
</script></body></html>`;
const srv = http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x');
  if (u.pathname === '/prueba.html') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end(PAGINA); }
  if (u.pathname === '/v2/supabase-client.js') { r.writeHead(200, { 'content-type': 'text/javascript' }); return r.end(FAKE); }
  let p = decodeURIComponent(u.pathname); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(RAIZ, p);
  if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args: ['--no-sandbox'] });
let fallos = 0, corridas = 0;
const revisa = (n, ok, d) => { corridas++; if (!ok) { fallos++; console.error(` - ${n}${d ? `\n   ${d}` : ''}`); } };
const checks = hechos => ['escudo', 'aviso', 'cuotas', 'cobro', 'jugadores', 'equipo'].map((code, i) => ({ code, label: `Reto ${code}`, href: `/admin/${code}/`, status: i < hechos ? 'ready' : 'pending' }));

async function corre(ctx, datos, { visto = false } = {}) {
  const pg = await browser.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await pg.addInitScript(([c, d, v]) => { window.__ctx = c; window.__datos = d; if (v) localStorage.setItem(`tos-pretemporada-vista:${c.organization_id}`, '1'); }, [ctx, datos, visto]);
  let fue = null; pg.on('request', q => { if (q.isNavigationRequest() && /\/admin\/onboarding\//.test(q.url())) fue = q.url(); });
  await pg.goto(`${BASE}/prueba.html`); await pg.waitForTimeout(800);
    const r = await pg.evaluate(() => ({ html: document.getElementById('pretemporadaInicio')?.innerHTML || '', oculto: document.getElementById('pretemporadaInicio')?.classList.contains('hidden') })).catch(() => ({ html: '', oculto: true }));
  await pg.close(); return { ...r, fue, errs };
}
const dueno = { organization_id: 'o1', organization_slug: 'leon-norte', role: 'Presidencia', is_owner: true };
{
  const r = await corre(dueno, { checks: checks(2) });
  revisa('dueño a medias: ve la tarjeta con su avance', !r.oculto && /2 DE 6 RETOS/.test(r.html), r.html.slice(0, 200));
  revisa('y el siguiente reto es el botón', /href="\/admin\/cuotas\/"/.test(r.html) && /Reto cuotas/.test(r.html), r.html.slice(0, 300));
  revisa('sin errores', !r.errs.length, r.errs.join());
}
{
  const r = await corre({ ...dueno, role: 'Formadores', is_owner: false }, { checks: checks(2) });
  revisa('un profe no ve la Pretemporada', r.oculto && !r.html);
}
{
  const r = await corre(dueno, { checks: checks(6) });
  revisa('club campeón: la tarjeta desaparece', r.oculto && !r.html);
}
{
  const r = await corre(dueno, { checks: checks(0) });
  revisa('club nuevo: entra directo a Primeros pasos', Boolean(r.fue), JSON.stringify(r));
  const r2 = await corre(dueno, { checks: checks(0) }, { visto: true });
  revisa('la segunda vez ya no lo manda, sólo la tarjeta', !r2.fue && /0 DE 6 RETOS/.test(r2.html));
}
{
  const r = await corre({ ...dueno, organization_slug: 'demo-club-nuevo' }, { checks: checks(0) });
  revisa('un club demo nunca se va: enseña la tarjeta', !r.fue && /0 DE 6 RETOS/.test(r.html));
}
await browser.close(); srv.close();
if (fallos) { console.error(`Pretemporada FAILED · ${fallos} de ${corridas}`); process.exit(1); }
console.log(`Pretemporada OK · ${corridas} revisiones: dueño, profe, campeón, club nuevo una sola vez y demo`);
