/* QA · INICIO DEL PORTAL, POR PARTES: una consulta lenta no deja a la familia
 * viendo barras grises, y "Todo al día" nunca sale antes de saber si debe.
 * Con RAIZ=<otra copia> y MIDE=1 sólo mide, para comparar dos versiones. */
import { chromium } from 'playwright-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const RAIZ = path.resolve(process.env.RAIZ || new URL('..', import.meta.url).pathname), MIDE = !!process.env.MIDE;
const TIPOS = { '.html':'text/html', '.js':'text/javascript', '.mjs':'text/javascript', '.css':'text/css', '.svg':'image/svg+xml', '.json':'application/json', '.png':'image/png', '.woff2':'font/woff2' };
const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html'; const f = path.join(RAIZ, u);
  if (!f.startsWith(RAIZ) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type':TIPOS[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
await new Promise(r => srv.listen(0, r)); const BASE = `http://localhost:${srv.address().port}`;
const nav = await chromium.launch({ executablePath:process.env.CHROME_PATH, args:['--no-sandbox'] });
const revisiones = []; const revisa = (n, ok, d = '') => revisiones.push([n, !!ok, d]); const errores = [];

// Tiempos promedio de producción (26/12/2026) + 120 ms de red.
const MS = { v2_portal_home:72, v2_portal_statement:88, v2_portal_paperwork:61, v2_portal_week:37, v2_portal_online_payment:49, v2_portal_calendar:97, v2_portal_avisos:27, v2_portal_progress:66, v2_portal_my_orders:46, v2_portal_family_online_payment:68, v2_portal_scholarship_campaign:15 };
const DOS = [{ id:'p1', first_name:'Gael', last_name:'Prueba', category:'T10', balance:500 }, { id:'p2', first_name:'Sofía', last_name:'Prueba', category:'T12', balance:0 }];
const manana = new Date(Date.now() + 864e5).toISOString();
const FICHA = '.fam-ficha,[data-ficha]', PEND = '.fam-pendientes', AVISO = '#famAvisos';
async function abre({ lenta = '', extra = 3000, debe = true, cambia = false, muere = '', ligas = '', tarjeta = null, sinPortal = false } = {}) {
  const cx = await nav.newContext({ viewport:{ width:390, height:844 }, serviceWorkers:'block' }), p = await cx.newPage();
  p.on('pageerror', e => errores.push(e.message));
  const players = debe ? DOS : [{ ...DOS[1] }];
  const R = { v2_portal_home:{ guardian:{ name:'Ana Prueba' }, organization:{ name:'Tannery City FC', whatsapp:'4771234567' }, players }, v2_portal_family_portal_enabled: sinPortal ? false : true,
    v2_portal_statement:{ summary:{ balance:debe ? 500 : 0 }, charges:[], payments:[], documents:[] }, v2_portal_paperwork:{ consents:[], image_consent:{ status:'autoriza' } },
    v2_portal_progress:{ attendance:{ present:9, absent:1, total:10, percent:90 }, recent:[{ date:'2026-12-20', status:'present', title:'Entrenamiento' }] },
    v2_portal_calendar:[{ kind:'session', title:'Entrenamiento T10', starts_at:manana, category:'T10' }], v2_portal_avisos:[{ id:'a1', title:'Aviso de prueba', body:'x', unread:true, publishedAt:manana }],
    v2_portal_my_orders:[], v2_portal_scholarship_campaign:null, v2_portal_online_payment:{ enabled:false }, v2_portal_family_online_payment:null, v2_portal_week:null, v2_portal_tarjeta:tarjeta && { token:'T'.repeat(24) }, v2_public_tarjeta:tarjeta, v2_portal_parking:{ price:500, season:2026, passes:[] } };
  await p.addInitScript(d => { window.__d = d; window.__ll = []; window.__ve = {};
    // Cronómetro dentro de la página: esperar desde fuera redondea a saltos de 100 a 500 ms.
    new MutationObserver(() => { for (const s of d.mira) if (!(s in window.__ve) && document.querySelector(s)) window.__ve[s] = Math.round(performance.now()); }).observe(document, { childList:true, subtree:true }); }, { R, MS, lenta, extra, cambia, muere, mira:[FICHA, PEND, AVISO] });
  await p.route('**/v2/shell.js*', r => r.fulfill({ status:200, contentType:'text/javascript', body:`
    const d=window.__d,duerme=ms=>new Promise(r=>setTimeout(r,ms));
    export const $=id=>document.getElementById(id);
    export const money=new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'});
    export const PUSH_PUBLIC_KEY='';export const urlBase64ToUint8Array=()=>new Uint8Array();
    export const supabase={rpc:async(n,a)=>({data:await rpc(n,a),error:null}),functions:{invoke:async()=>({data:{}})},storage:{from:()=>({createSignedUrl:async()=>({data:null})})},
      auth:{getSession:async()=>({data:{session:{user:{id:'u1'}}}}),getUser:async()=>{window.__ll.push('getUser');await duerme(200);return {data:{user:{id:'u1',app_metadata:d.cambia?{must_change_password:true,login_type:'username'}:{}}}};},onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),signOut:async()=>{}}};
    export async function rpc(n,a){window.__ll.push(n+(a?.player_id?':'+a.player_id:''));if(d.muere===n){await duerme(80);throw new Error('Failed to fetch');}await duerme(120+(d.MS[n]||30)+(d.lenta===n?d.extra:0));return structuredClone(d.R[n]??null);}
  ` }));
  await p.goto(BASE + '/v2/familias/' + ligas, { waitUntil:'commit' }); return p;
}
const cuando = (p, sel) => p.waitForSelector(sel, { timeout:9000 }).then(() => p.evaluate(s => window.__ve[s], sel));
async function mide(x) { const p = await abre(x); const t = await Promise.all([FICHA, PEND, AVISO].map(s => cuando(p, s))); const ll = await p.evaluate(() => window.__ll); await p.close(); return { t, ll }; }

if (MIDE) {
  for (const [n, x] of [['normal', {}], ['calendario +3s', { lenta:'v2_portal_calendar' }], ['avisos +3s', { lenta:'v2_portal_avisos' }], ['estado de cuenta +3s', { lenta:'v2_portal_statement' }], ['pedidos +3s', { lenta:'v2_portal_my_orders' }]]) {
    const v = []; for (let i = 0; i < 3; i++) v.push(await mide(x)); const m = k => v.map(a => a.t[k]).sort((a, b) => a - b)[1];
    console.log(n.padEnd(22), 'ficha', m(0), 'pendientes', m(1), 'avisos', m(2), 'consultas', v[0].ll.length);
  }
  await nav.close(); srv.close(); process.exit(0);
}

{ const { ll } = await mide();
  revisa('Su casa se pide sin esperar a confirmar quién es', ll.indexOf('v2_portal_home') < ll.indexOf('getUser') || Math.abs(ll.indexOf('v2_portal_home') - ll.indexOf('getUser')) === 1, ll.slice(0, 4).join());
  revisa('Ninguna consulta de Inicio se repite', new Set(ll).size === ll.length, ll.filter((x, i) => ll.indexOf(x) !== i).join()); }
for (const [lenta, vivas, tarda] of [['v2_portal_avisos', [FICHA, PEND], AVISO], ['v2_portal_calendar', [PEND, AVISO], FICHA], ['v2_portal_statement', [FICHA, AVISO], PEND], ['v2_portal_my_orders', [FICHA, PEND, AVISO], null]]) {
  const p = await abre({ lenta }); for (const s of vivas) await p.waitForSelector(s, { timeout:2600 }).catch(() => {});
  for (const s of vivas) revisa(`Con ${lenta} lenta, ${s} ya se ve`, await p.isVisible(s));
  if (tarda) { revisa(`…y ${tarda} todavía no inventa nada`, await p.locator(tarda).count() === 0); await p.waitForSelector(tarda, { timeout:9000 }); }
  await p.close();
}
for (const lenta of ['v2_portal_statement', 'v2_portal_paperwork']) { const p = await abre({ lenta, debe:false }); await p.waitForSelector(AVISO);
  revisa(`Con ${lenta} pendiente no dice "Todo al día"`, await p.locator('.fam-alldia').count() === 0 && await p.locator('[data-parte="pendientes"] .fam-esqueleto').count() === 1);
  await p.waitForSelector('.fam-alldia', { timeout:9000 }); revisa(`${lenta} llegó: ahora sí`, true); await p.close(); }
{ const p = await abre({ muere:'v2_portal_avisos' }); await p.waitForSelector(AVISO); revisa('Si una falla, las demás salen igual y no queda nada gris', await p.isVisible(PEND) && await p.isVisible(FICHA) && await p.locator('#famBody .fam-esqueleto').count() === 0); await p.close(); }
{ const p = await abre({ cambia:true }); await p.waitForSelector('#passwordView:not(.hidden)'); await p.waitForTimeout(500);
  revisa('Con contraseña temporal pide cambiarla y no enseña el portal', await p.isHidden('#appView') && !(await p.textContent('#famBody')).includes('Gael')); await p.close(); }
{ const p = await abre({ lenta:'v2_portal_avisos' }); await p.waitForSelector(PEND); await p.click('.fam-nav-item[data-tab="cuenta"]'); await p.waitForTimeout(3600);
  revisa('Si cambia de pestaña, lo que llega tarde no le pisa la pantalla', await p.locator('.fam-inicio-hero').count() === 0);
  await p.click('.fam-nav-item[data-tab="inicio"]'); await p.waitForSelector(AVISO); revisa('Y al volver, Inicio está completo', await p.isVisible(FICHA) && await p.isVisible(PEND)); await p.close(); }
{ const p = await abre(); await p.waitForSelector(AVISO); await p.click('[data-ficha],[data-hijo]'); await p.waitForTimeout(300);
  revisa('Tocar la ficha abre a su Tanner', await p.getAttribute('.fam-nav-item[data-tab="progreso"]', 'aria-current') === 'page');
  revisa('En el celular nada se sale', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await p.close(); }
const TARJETA = { estado:'vigente', marca:{ name:'Tannery City FC', brand:'Tannery City', organizationName:'Tannery City FC', playerNoun:{ singular:'Tanner' } }, club:'Tannery City FC', nombre:'Ana Prueba', folio:'TF-0007', codigo:'B'.repeat(24),
  beneficios:[{ marca:'Sonrisas Prueba', titulo:'Limpieza dental gratis', tipo:'salud', limite:2, usados:0, periodo:'siempre', por:'nino', cada:1, quedan:null }], usos:[] };
const CRED = '.fam-nav-item[data-sub="credencial"]';
{ const p = await abre({ tarjeta:TARJETA }); await p.waitForSelector(PEND); await p.click(CRED); await p.waitForSelector('.fam-credencial .tf-qr svg');
  revisa('Credencial: un toque abajo y sale el código con sus beneficios', /Limpieza dental gratis/.test(await p.textContent('.fam-credencial')) && await p.getAttribute(CRED, 'aria-current') === 'page');
  revisa('Credencial: el código se ve completo sin deslizar y nada se sale', await p.evaluate(() => { const q = document.querySelector('.tf-qr svg').getBoundingClientRect(), b = document.querySelector('.fam-nav').getBoundingClientRect(); return q.width > 150 && q.top > 0 && q.bottom < b.top && document.documentElement.scrollWidth <= innerWidth; }));
  revisa('Credencial: el código es el de su tarjeta', await p.evaluate(async () => { const { jsQR } = await import('/vendor/jsqr.mjs'), s = document.querySelector('.tf-qr svg'), c = document.createElement('canvas'), i = new Image(); c.width = c.height = 600;
    const x = s.cloneNode(true); x.setAttribute('width', 600); x.setAttribute('height', 600); x.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); i.src = 'data:image/svg+xml,' + encodeURIComponent(new XMLSerializer().serializeToString(x)); await i.decode();
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 600, 600); g.drawImage(i, 20, 20, 560, 560); return jsQR(g.getImageData(0, 0, 600, 600).data, 600, 600)?.data; }) === `${BASE}/tarjeta/negocio/#${'B'.repeat(24)}`);
  if (process.env.SHOTS) await p.screenshot({ path:`${process.env.SHOTS}/portal-credencial.png` });
  await p.click('[data-cred="gafete"]'); await p.waitForSelector('#famPedirGafete'); revisa('Parking sigue ahí, a un toque', await p.getAttribute('[data-cred="gafete"]', 'aria-selected') === 'true' && await p.getAttribute(CRED, 'aria-current') === 'page');
  if (process.env.SHOTS) await p.screenshot({ path:`${process.env.SHOTS}/portal-parking.png` });
  await p.click('#famAtras'); await p.waitForSelector('.fam-credencial'); revisa('Atrás regresa a su credencial', true); await p.close(); }
{ const p = await abre(); await p.waitForSelector(PEND); await p.click(CRED); await p.waitForSelector('#famPedirGafete'); revisa('Sin beneficios, Credencial abre Parking', await p.locator('[data-cred]').count() === 0); await p.close(); }
{ const p = await abre({ muere:'v2_portal_tarjeta' }); await p.waitForSelector(PEND); await p.click(CRED); await p.waitForSelector('[data-cred-otra]'); await p.evaluate(() => { window.__d.muere = ''; }); await p.click('[data-cred-otra]'); await p.waitForSelector('#famPedirGafete'); revisa('Si falla lo dice y deja intentar otra vez', true); await p.close(); }
{ const p = await abre({ tarjeta:TARJETA, ligas:'?tab=credencial' }); await p.waitForSelector('.fam-credencial'); revisa('La liga ?tab=credencial la abre directo', true); await p.close(); }
if (process.env.FOTO) { const p = await abre({ lenta:'v2_portal_statement' }); await p.waitForSelector(AVISO); await p.waitForTimeout(400); await p.screenshot({ path:process.env.FOTO + '-1.png' }); await p.waitForSelector(PEND, { timeout:9000 }); await p.waitForTimeout(400); await p.screenshot({ path:process.env.FOTO + '-2.png', fullPage:true }); await p.close(); }
// Portal de familias como módulo (h213): el club no lo tiene, la familia ve un aviso y nada más.
{ const p = await abre({ sinPortal:true }); await p.waitForSelector('.fam-sin-portal', { timeout:9000 }).catch(() => {});
  const t = await p.textContent('#famBody').catch(() => '');
  revisa('Sin portal de familias: aviso amable con su club', /todavía no está activo/.test(t) && /Tannery City FC/.test(t), t.slice(0, 120));
  revisa('Sin portal de familias: sin menú ni pagos', await p.isHidden('.fam-nav') && !(await p.$(PEND)));
  revisa('Sin portal de familias: botón a WhatsApp del club con lada', (await p.getAttribute('.fam-sin-portal a', 'href').catch(() => '')) === 'https://wa.me/524771234567');
  await p.close(); }
revisa('Sin errores de página', !errores.length, errores.join(' | '));
await nav.close(); srv.close();
const mal = revisiones.filter(r => !r[1]);
if (mal.length) { mal.forEach(m => console.error('✗', m[0], m[2])); process.exit(1); }
console.log(`Portal por partes OK · ${revisiones.length} revisiones: una consulta lenta ya no deja gris el Inicio de la familia`);
