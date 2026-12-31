/* MEJORAR PLAN Y BANDEJA (h217, 31/12/2026), en Chromium.
 *
 * Presidencia: "que pagaran y ya nomás yo me metiera y dijera, mira, una
 * solicitud, sí, aceptar".
 *   1. El club ve los planes de paga y le sugerimos el que le queda.
 *   2. Un extra que el plan ya trae no se cobra ni se ofrece.
 *   3. El total suma plan + extras + sedes, igual que el servidor.
 *   4. "Quiero este plan" → referencia y a dónde pagar (CLABE, tiendas).
 *   5. "Ya pagué" sube el comprobante a la carpeta del club y queda en revisión.
 *   6. La bandeja del panel enseña el pago y el club nuevo; Confirmar llama al
 *      servidor con el id correcto.
 */
import { chromium } from 'playwright-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';

const RAIZ = path.resolve(new URL('..', import.meta.url).pathname);
const T = { '.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json','.woff2':'font/woff2' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  if (p === '/qa-hoja.html') { r.writeHead(200, { 'content-type': 'text/html' }); r.end('<!doctype html><html><head><link rel="stylesheet" href="/tokens.css"><link rel="stylesheet" href="/v2/admin/styles.css"><link rel="stylesheet" href="/panel/panel.css"></head><body><button id="b">Mejorar</button><section id="pfBandeja" class="hidden"></section></body></html>'); return; }
  const f = path.join(RAIZ, p);
  if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end('no'); return; }
  r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;

const nav = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args: ['--no-sandbox'] });
let ok = 0, mal = 0; const errs = [];
const revisa = (n, c, d = '') => { if (c) { ok++; console.log('  ✓ ' + n); } else { mal++; console.log('  ✗ ' + n + (d ? '\n     ' + d : '')); } };
const pg = await nav.newPage({ viewport: { width: 390, height: 844 } });
pg.on('pageerror', e => errs.push(e.message));
await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
await pg.goto(BASE + '/qa-hoja.html');

console.log('Mejorar plan');
await pg.evaluate(async () => {
  const OP = { activePlayers: 34, current: { planCode: 'semilla', planName: 'Semilla' }, sedeMxn: 300,
    plans: [{ code: 'semilla', name: 'Semilla', priceMxn: 0, maxPlayers: 20, modules: [] }, { code: 'formativo', name: 'Formativo', priceMxn: 299, maxPlayers: 50, modules: ['asistencia'] },
            { code: 'ascenso', name: 'Ascenso', priceMxn: 599, maxPlayers: 100, modules: ['asistencia', 'tienda'] }, { code: 'elite', name: 'Élite', priceMxn: null, cotizar: true, modules: [] }],
    extras: [{ code: 'portal_familias', name: 'Portal de familias', priceMxn: 400 }, { code: 'tienda', name: 'Tienda', priceMxn: 300 }],
    request: null, payTo: { bank: 'Nu', clabe: '638180000000000001', holder: 'Mi Club FC', cashCode: '1234567890123456' } };
  window.__llamadas = [];
  const supabase = {
    rpc: async (n, p) => { window.__llamadas.push({ n, p }); 
      if (n === 'v2_my_plan_options') return { data: OP, error: null };
      if (n === 'v2_request_plan_change') { OP.request = { id: 'r1', status: 'pending', planCode: p.plan_code, planName: 'Formativo', extras: p.extras, extraBranches: p.extra_branches, totalMxn: 999, reference: 'MCFC-TITANES-0042' }; return { data: OP.request, error: null }; }
      if (n === 'v2_mark_plan_request_paid') { OP.request = { ...OP.request, status: 'paid', hasProof: !!p.proof_path }; return { data: OP.request, error: null }; }
      return { data: null, error: { message: n } }; },
    storage: { from: b => ({ upload: async (ruta, f, o) => { window.__subida = { b, ruta, tipo: o.contentType }; return { data: {}, error: null }; } }) }
  };
  const m = await import('/v2/admin/mejorar-plan.js');
  window.__m = m;
  m.instalaMejorarPlan({ supabase, ctx: { organization_id: 'org-1', organization_name: 'Titanes' }, boton: document.getElementById('b') });
});
await pg.click('#b'); await pg.waitForSelector('.mp-plan');
const planes = await pg.$$eval('.mp-plan b', b => b.map(x => x.textContent));
revisa('enseña los planes de paga y Élite (sin Semilla gratis)', JSON.stringify(planes) === JSON.stringify(['Formativo', 'Ascenso', 'Élite']), JSON.stringify(planes));
revisa('sugiere Formativo: caben sus 34 jugadores', await pg.getAttribute('[data-plan="formativo"]', 'aria-pressed') === 'true');
revisa('Élite se cotiza por WhatsApp', /wa\.me\/524772464659/.test(await pg.getAttribute('.mp-plan-cotizar', 'href')));
revisa('total inicial: $299', /\$299/.test(await pg.innerText('.mp-pie strong')), await pg.innerText('.mp-pie strong'));
await pg.check('[data-extra="tienda"]'); await pg.check('[data-extra="portal_familias"]');
await pg.click('[data-sede="1"]');
revisa('plan + 2 extras + 1 sede = $1,299', /1,299/.test(await pg.innerText('.mp-pie strong')), await pg.innerText('.mp-pie strong'));
await pg.click('[data-plan="ascenso"]');
revisa('Ascenso ya trae Tienda: no la ofrece ni la cobra', !(await pg.$('[data-extra="tienda"]')) && /1,299/.test(await pg.innerText('.mp-pie strong')), await pg.innerText('.mp-pie strong'));
await pg.click('[data-plan="formativo"]');
revisa('al regresar a Formativo, Tienda ya no queda marcada', !(await pg.isChecked('[data-extra="tienda"]')));
await pg.click('[data-pedir]'); await pg.waitForSelector('.mp-ref');
const pedido = (await pg.evaluate(() => window.__llamadas)).find(x => x.n === 'v2_request_plan_change');
revisa('pide al servidor plan, extras y sedes', pedido?.p.plan_code === 'formativo' && JSON.stringify(pedido.p.extras) === '["portal_familias"]' && pedido.p.extra_branches === 1, JSON.stringify(pedido?.p));
revisa('enseña su referencia y el monto', /MCFC-TITANES-0042/.test(await pg.innerText('.mp-ref')) && /Paga \$999/.test(await pg.innerText('#mpTitulo')));
revisa('a dónde pagar: CLABE en grupos de 4 y código de tiendas', /6381 8000 0000 0000 01/.test(await pg.innerText('.mp-cuerpo')) && /1234 5678 9012 3456/.test(await pg.innerText('.mp-cuerpo')));
await pg.setInputFiles('[data-foto]', { name: 'pago.png', mimeType: 'image/png', buffer: Buffer.from([137, 80, 78, 71]) });
await pg.click('[data-pague]'); await pg.waitForSelector('.mp-revision');
const sub = await pg.evaluate(() => window.__subida);
revisa('sube el comprobante a la carpeta del club', sub?.b === 'tanneros-private' && /^organizations\/org-1\/admin\/comprobantes-plan\/MCFC-TITANES-0042-\d+\.png$/.test(sub.ruta), JSON.stringify(sub));
revisa('queda "en revisión"', /en revisión/.test(await pg.innerText('#mpTitulo')));

await pg.click('.mp-revision ~ .mp-pie [data-cerrar]');
revisa('"Listo" cierra la hoja', !(await pg.evaluate(() => document.querySelector('.mp-hoja').open)));
console.log('Bandeja del panel');
await pg.evaluate(async () => {
  window.__decide = [];
  window.confirm = () => true;
  const B = { payments: [{ id: 'r1', status: 'paid', club: 'Titanes', planName: 'Formativo', currentPlan: 'Semilla', totalMxn: 999, reference: 'MCFC-TITANES-0042', proofPath: 'organizations/o/admin/comprobantes-plan/x.png', whatsapp: '4771234567', extras: ['portal_familias'], extraBranches: 1, paidAt: new Date().toISOString() }],
    newClubs: [{ name: 'Leones', slug: 'leones', city: 'León', plan: 'Semilla', players: 0, ownerName: 'Ana López', ownerEmail: 'ana@x.mx', whatsapp: '4771112233', createdAt: new Date().toISOString() }] };
  const rpc = async (n, p) => { if (n === 'v2_platform_inbox') return B; if (n === 'v2_platform_decide_plan_request') { window.__decide.push(p); B.payments = []; return {}; } };
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const { montaBandeja } = await import('/v2/admin/clubes/bandeja.js');
  await montaBandeja({ rpc, supabase: {}, esc, aviso: t => { window.__aviso = t; } });
});
revisa('la bandeja aparece con "1 por confirmar"', await pg.isVisible('#pfBandeja') && /1 por confirmar/.test(await pg.innerText('#pfBandeja')));
revisa('el pago dice club, plan, monto y referencia', /Titanes[\s\S]*Semilla → Formativo[\s\S]*\$999[\s\S]*MCFC-TITANES-0042/.test(await pg.innerText('#pfBandeja')), await pg.innerText('#pfBandeja'));
revisa('el club nuevo trae su link y "Saludar por WhatsApp"', /miclubfc\.mx\/leones/.test(await pg.innerText('#pfBandeja')) && /wa\.me\/524771112233/.test(await pg.getAttribute('.bj-nuevo .bj-si', 'href')));
await pg.click('[data-bj-confirmar="r1"]'); await pg.waitForTimeout(200);
revisa('Confirmar llama al servidor con ese pago', JSON.stringify(await pg.evaluate(() => window.__decide)) === JSON.stringify([{ request_id: 'r1', approve: true, note: null }]));
revisa('y avisa que ya tiene su plan', /Titanes ya tiene su plan Formativo/.test(await pg.evaluate(() => window.__aviso)));
revisa('el pago confirmado sale de la bandeja', !(await pg.$('[data-bj-confirmar]')));

revisa('sin errores de página', errs.length === 0, errs.join('\n     '));
await nav.close(); srv.close();
console.log(`\n${ok} bien, ${mal} mal`);
process.exit(mal ? 1 : 0);
