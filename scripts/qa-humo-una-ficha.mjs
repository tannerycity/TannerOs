/* UNA SOLA FICHA DEL TANNER.
 *
 * Pedido (23/12/2026): "que en una te metas y veas toda la información, desde
 * baja, edites todo bien fácil... con el papá de enfrente". Lo que hacía la
 * ficha vieja de Jugadores vive en /v2/tanner/. Se levanta la pantalla REAL con
 * un Supabase falso que sí guarda y se revisa:
 *   · baja, pausa y alta (sin deuda, con deuda siendo y no siendo Presidencia);
 *   · foto: verla, subirla, y que un error no borre la anterior;
 *   · permisos de imagen; becas, patrocinio, terminar y solicitudes;
 *   · Deportivo: asistencia, evaluación, publicar, historia y evaluar seguido;
 *   · el profe entra directo a Deportivo y nunca se le pide ni enseña dinero;
 *   · la lista abre la vista rápida; ?player= y las ligas llegan aquí.
 */
import { chromium } from 'playwright-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';

const RAIZ = path.resolve(new URL('..', import.meta.url).pathname);
const T = { '.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json','.png':'image/png','.woff2':'font/woff2' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (/^\/(tanner|jugadores)\//.test(p)) p = `/v2${p}`; if (p.endsWith('/')) p += 'index.html';
  const f = path.join(RAIZ, p);
  if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end('no'); return; }
  r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
});
await new Promise(r => srv.listen(0, r));
const BASE = `http://127.0.0.1:${srv.address().port}`, FOTOS = process.env.FOTOS;
const revisiones = [], errores = [];
const revisa = (n, ok, d = '') => revisiones.push({ n, ok: !!ok, d: typeof d === 'string' ? d : JSON.stringify(d) });
const nav = await chromium.launch({ executablePath:process.env.CHROME_PATH||'/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args:['--no-sandbox'] });

const PRESI = { rol:'Presidencia', mods:[['players',1],['jugadores_familia',1],['jugadores_estado',1],['billing',1],['accounting',1],['attendance',1]], nav:[['jugadores',1],['cobranza',1],['contabilidad',1],['taquilla',1],['asistencia',1],['formacion',1]] };
const OPERA = { rol:'Operaciones', mods:[['players',1],['jugadores_familia',1],['jugadores_estado',1],['billing',1]], nav:[['jugadores',1],['cobranza',1],['taquilla',1]] };
const PROFE = { rol:'Formadores', mods:[['players',0],['attendance',1]], nav:[['jugadores',0],['asistencia',1]] };
const NOTA = (s, c = 'T10') => `[TC_1.0] ${JSON.stringify({ methodology_version:'TC_1.0', category:c, strength:'Pase', priority:s, superpower:'Visión' })}`;

async function abre({ quien = PRESI, ancho = 390, jugador = {}, deuda = 0, url = '/tanner/?id=p1', falla = {}, foto = true, becas = true, espera = '.tan-head' } = {}) {
  const p = await nav.newPage({ viewport:{ width:ancho, height:844 }, deviceScaleFactor:FOTOS ? 2 : 1 });
  p.setDefaultTimeout(6000);
  // Irse a otra pantalla corta la animación de cambio de página: no es un error nuestro.
  p.on('pageerror', e => { if (!/^Transition was/.test(e.message)) errores.push(e.message); });
  await p.addInitScript(({ quien, jugador, deuda, falla, foto, becas, NOTAS }) => {
    const clon = x => JSON.parse(JSON.stringify(x)), M = l => l.map(([c, w]) => ({ module_code:c, enabled:true, can_read:true, can_write:!!w }));
    const guardado = JSON.parse(sessionStorage.getItem('__ev') || '[]');
    const b = window.__base = {
      player:{ id:'p1', firstName:'Marcelo', lastName:'Pedroza Ortiz', birthDate:'2016-05-10', sex:'M', status:'active', category:'T10', position:'Portero', dominantFoot:'right', jerseyNumber:'5', school:'Colegio Lux', bloodType:'O+', allergies:'Cacahuate', joinedAt:'2025-01-15', registeredAt:'2026-08-19',
        photoBucket:'tanneros-private', photoPath:foto ? 'organizations/o1/players/p1/vieja.webp' : null, photoThumbPath:foto ? 'organizations/o1/players/p1/vieja-thumb.webp' : null, dataConsent:true, imageConsent:false, privacyNoticeVersion:'v1', admissionOrigin:'link',
        admissionHistory:[{ by:'Mich', field:'joinedAt', from:'2025-02-01', to:'2025-01-15' }], ...jugador },
      guardians:[{ id:'g1', firstName:'Laura', lastName:'Ortiz', phone:'+524771112233', relationship:'Mamá', isPrimary:true, canPickup:true, receivesBilling:true }],
      activeEnrollment:{ categoryId:'c10', categoryName:'T10', startsOn:'2025-01-15' }
    };
    window.__becas = becas ? [{ id:'b1', type:'scholarship_partial', percentage:50, fundingSource:'Don Trapo', startsOn:'2026-10-01', endsOn:'2027-03-31', active:true, notes:'Buen promedio' }, { id:'b2', type:'sponsor_funded', fixedAmount:300, sponsorName:'Curtidos', startsOn:'2026-10-01', active:true, notes:'Convenio' }] : [];
    window.__sols = [{ id:'s1', status:'pending', programSlug:'beca-academica', requestedAt:'2026-12-01', guardian:'Laura Ortiz', reason:'Promedio de 9.8 <b>' }];
    window.__evs = [{ id:'e1', date:'2026-11-20', scores:{ tecnica:4, inteligencia:3, intensidad:2, mentalidad:5, valores:3 }, notes:NOTAS[0], sportsObjective:'Mandar', formativeObjective:'Puntualidad', publishedAt:null },
      { id:'e0', date:'2026-08-20', scores:{ tecnica:3, inteligencia:3, intensidad:3, mentalidad:4, valores:3 }, notes:NOTAS[1], publishedAt:null }, { id:'ev', date:'2026-01-01', scores:{ tecnica:9, inteligencia:8 }, notes:'vieja' }].concat(guardado);
    window.__llamadas = []; window.__falla = falla; window.__storage = [];
    const gente = [['p1','Marcelo','Pedroza Ortiz'],['p2','Leo','Paz'],['p3','Baja','Vieja']].map(([id, f, l], i) => ({ id, first_name:f, last_name:l, status_value:i === 2 ? 'withdrawn' : 'active', status:i === 2 ? 'Baja' : 'Activo', category:'T10', jersey_number:String(5 + i), player_position:'Portero', guardian_phone:i === 1 ? null : '+524771112233', image_consent_status:'sin_preguntar', docs_missing:i }));
    const R = {
      v2_my_context:() => [{ user_id:'u1', display_name:'Mich', organization_id:'o1', organization_name:'Tannery City FC', role:quien.rol, is_owner:false }],
      v2_my_navigation:() => M(quien.nav), v2_my_modules:() => M(quien.mods), v2_can_set_joined_at:() => quien.rol === 'Presidencia',
      v2_players:() => clon(gente), v2_player_profile:a => { const c = clon(b); if (a.player_id !== 'p1') { const g = gente.find(x => x.id === a.player_id); Object.assign(c.player, { id:g.id, firstName:g.first_name, lastName:g.last_name }); } return c; },
      v2_player_categories:() => [{ id:'c10', name:'T10' }],
      v2_player_documents:() => [{ type:'birth_certificate', received:false }, { type:'curp', received:true, receivedAt:'2026-09-01' }, { type:'studies', received:true }],
      v2_player_account_statement:() => ({ canAdjust:quien.rol === 'Presidencia', player:{ id:'p1', first_name:b.player.firstName, last_name:b.player.lastName, status:b.player.status, category:'T10', jersey_number:'5', base_monthly_fee:800, photo_bucket:b.player.photoBucket, photo_path:b.player.photoPath, photo_thumb_path:b.player.photoThumbPath, guardians:[{ name:'Laura Ortiz', phone:'+524771112233', primary:true, relationship:'Mamá' }] },
        summary:{ balance:deuda, credit_available:0, by_type:deuda ? [{ type:'monthly_fee', pending:deuda }] : [] }, ledger:deuda ? [{ id:'c1', kind:'charge', subtype:'monthly_fee', period:'2026-12-01', date:'2026-12-05', amount:deuda, charge_balance:deuda, running_balance:deuda }] : [], documents:[{ type:'curp', received:true }], orders:[], academies:[] }),
      v2_player_package:() => ({ hasPackages:true, canEdit:true, canRenew:true, fee:400, price:800, discount:400, package:{ code:'t3', name:'3 días', days:3, audience:'campo' }, benefits:window.__becas.filter(x => x.active).map(x => ({ id:x.id, type:x.type, percentage:x.percentage, fixed:x.fixedAmount, reason:x.notes, endsOn:x.endsOn, daysLeft:x.endsOn ? 90 : null, counts:true })), upcoming:[] }),
      v2_player_benefits:() => clon(window.__becas), v2_benefit_requests:() => clon(window.__sols),
      v2_save_player_benefit:a => { const x = window.__becas.find(y => y.id === a.benefit_id) || { id:'b9', active:true }; if (!window.__becas.includes(x)) window.__becas.push(x); Object.assign(x, { type:a.benefit_type, percentage:a.percentage, fixedAmount:a.fixed_amount, fundingSource:a.funding_source, notes:a.notes, endsOn:a.ends_on }); return clon(window.__becas); },
      v2_configure_sponsor_funding:() => ({}), v2_end_player_benefit:a => { window.__becas.find(x => x.id === a.benefit_id).active = false; return []; }, v2_end_sponsor_funding:a => { window.__becas.find(x => x.id === a.benefit_id).active = false; return []; },
      v2_resolve_benefit_request:a => { window.__sols[0].status = a.status; return {}; },
      v2_withdraw_player:a => { Object.assign(b.player, { status:'withdrawn', withdrawnAt:a.withdrawn_at, withdrawalReason:a.reason }); }, v2_pause_player:a => { Object.assign(b.player, { status:'withdrawn', withdrawnAt:a.withdrawn_at, withdrawalReason:a.reason }); },
      v2_reactivate_player:() => { b.player.status = 'active'; }, v2_player_reactivation_info:() => ({ balanceDue:deuda, isPresidency:quien.rol === 'Presidencia', pauseUntil:null, isPauseActive:false }),
      v2_set_player_consent:a => { Object.assign(b.player, { dataConsent:a.data_consent, imageConsent:a.image_consent, imageConsentAt:'2026-12-23' }); },
      v2_set_player_photo:a => { Object.assign(b.player, { photoPath:a.photo_path, photoThumbPath:a.photo_thumb_path }); return clon(b.player); },
      v2_player_sports:() => ({ summary:{ played:7, minutes:310, goals:2, assists:1 }, evaluations:clon(window.__evs), canPublish:quien.rol === 'Presidencia' }),
      v2_publish_player_evaluation:a => { window.__evs.find(e => e.id === a.evaluation_id).publishedAt = a.publish ? '2026-12-23' : null; },
      v2_upsert_player_evaluation:() => ({}), v2_attendance_player:() => ({ current:{ scheduled:14, attended:12, marked:14, unmarked:0, pct:85.7 }, history:[
        // El día en León, como lo cuenta la ficha (no el de UTC, que de 6 pm a medianoche ya es otro).
        { status:'absent', startsAt:new Date(Date.parse(new Intl.DateTimeFormat('en-CA', { timeZone:'America/Mexico_City' }).format(new Date()) + 'T12:00:00Z') - 1 * 864e5).toISOString().slice(0, 10) + 'T18:00:00Z', categoryName:'T10' },
        { status:'present', startsAt:new Date(Date.parse(new Intl.DateTimeFormat('en-CA', { timeZone:'America/Mexico_City' }).format(new Date()) + 'T12:00:00Z') - 3 * 864e5).toISOString().slice(0, 10) + 'T18:00:00Z', categoryName:'T10' },
        { status:'present', startsAt:new Date(Date.parse(new Intl.DateTimeFormat('en-CA', { timeZone:'America/Mexico_City' }).format(new Date()) + 'T12:00:00Z') - 8 * 864e5).toISOString().slice(0, 10) + 'T18:00:00Z', categoryName:'T10' }] }),
      v2_goalkeepers:() => [{ id:'p1', inAcademy:true }], v2_academies:() => [{ academy_type:'goalkeeper', status:'active', schedule:{ days:'Martes', time:'5:00 pm' } }],
      v2_player_story:() => ({ siblings:[{ id:'p2', name:'Milan Pedroza', category:'Baby Tanner', status:'active' }], timeline:[{ kind:'withdrawn', date:'2026-06-01', title:'Baja del club', detail:'Se mudó <i>' }, { kind:'joined', date:'2025-01-15', title:'Entró al club' }] }),
      v2_withdrawal_requests:() => [{ request_id:'r1', player_id:'p1', player_name:'Marcelo', reason:'No ha venido', requested_by:'Profe', requested_at:'2026-12-20' }]
    };
    window.__fakeSupabase = {
      auth:{ getSession:async()=>({data:{session:{user:{id:'u1'}}}}), getUser:async()=>({data:{user:{id:'u1'}}}), onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}) },
      rpc:async(n, a) => { window.__llamadas.push({ n, a }); if (/save|set_|withdraw_|pause|reactivate_|end_|upsert/.test(n)) await new Promise(r => setTimeout(r, 40)); const f = window.__falla[n]; if (f) { delete window.__falla[n]; return { data:null, error:{ message:f } }; } return { data:R[n] ? R[n](a) ?? null : null, error:null }; },
      storage:{ from:() => ({ upload:async path => { window.__storage.push(['sube', path]); return { error:window.__falla.storage ? { message:window.__falla.storage } : null }; }, remove:async l => { window.__storage.push(['quita', ...l]); return {}; } }) },
      channel:()=>({ on(){return this;}, subscribe(){return this;} }), removeChannel(){}
    };
  }, { quien, jugador, deuda, falla, foto, becas, NOTAS:[NOTA('Cuerpo'), NOTA('Técnica')] });
  await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await p.route('**/v2/supabase-client.js', r => r.fulfill({ status:200, contentType:'text/javascript', body:'export function createClient(){ return window.__fakeSupabase; }' }));
  await p.route('**/v2/photo-cache.js', r => r.fulfill({ status:200, contentType:'text/javascript',
    body:'export async function getSignedPhotoUrls(){return {};}export async function getSignedPhotoUrl(s,b,p){return p?"/icon-512.png?"+p:null;}export async function getRawSignedPhotoUrl(){return null;}export async function clearPhotoCache(){}export function forgetPhoto(){}export async function firmaParaCompartir(){return {};}' }));
  await p.goto(BASE + url, { waitUntil:'domcontentloaded' });
  await p.waitForSelector(espera, { timeout:15000 });
  return p;
}
const de = (p, n) => p.evaluate(n => window.__llamadas.filter(l => l.n === n).map(l => l.a), n);
const texto = async (p, s) => ((await p.textContent(s)) || '').replace(/\s+/g, ' ');
const tab = (p, k) => p.click(`#tanTab-${k}`);
const hoja = async (p, sel) => { await p.click(sel); await p.waitForSelector('#pfForm'); };
const guarda = p => p.click('#pfForm .pres-primary[type=submit]');
const cerrada = p => p.waitForSelector('#pfSheet', { state:'hidden' }).then(() => true, () => false);
const error = p => p.$eval('#pfError', e => e.classList.contains('hidden') ? '' : e.textContent);
const cabe = p => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
const foto = async (p, n) => { if (FOTOS) { await p.waitForTimeout(350); await p.screenshot({ path:`${FOTOS}/${n}.png`, fullPage:!/hoja|tarjeta/.test(n) }); } };

async function estado() {
  const p = await abre({ deuda:800 });
  revisa('[pestañas] las cuatro, en una fila y sin desbordar', (await p.$$eval('[data-tan-tab]', b => b.map(x => x.textContent.replace(/\d/g, '')).join())) === 'Cuenta,Movimientos,Perfil,Deportivo' && await cabe(p) && await p.$$eval('[data-tan-tab]', b => new Set(b.map(x => x.offsetTop)).size === 1 && b.every(x => x.scrollWidth <= x.clientWidth + 1)));
  await tab(p, 'perfil'); await foto(p, 'perfil-390');
  revisa('[ver] hermano, permisos, credencial y baja en la misma pantalla', /Milan Pedroza/.test(await texto(p, '#tanPanel-perfil')) && await p.isVisible('[data-pf="permisos"]') && await p.isVisible('[data-credencial]') && await p.isVisible('[data-pf="baja"]'));
  revisa('[ver] el hermano abre en esta misma pantalla', await p.$eval('#tanPanel-perfil a[href*="p2"]', a => a.getAttribute('href')) === '/tanner/?id=p2#perfil');
  revisa('[docs] pide por WhatsApp sólo lo que falta', await p.$eval('#tanPanel-perfil a[href*="wa.me"][href*="expediente"]', a => { const t = decodeURIComponent(a.href); return /Acta de nacimiento/.test(t) && !/CURP/.test(t) && /524771112233/.test(t); }));
  await hoja(p, '[data-pf="baja"]'); await foto(p, 'hoja-baja');
  revisa('[baja] avisa que la deuda no se borra', /Debe \$800/.test(await texto(p, '#pfForm')) && /no borra/.test(await texto(p, '#pfForm')));
  await guarda(p);
  revisa('[baja] sin motivo no guarda', /Motivo/.test(await error(p)) && !(await de(p, 'v2_withdraw_player')).length, await error(p));
  await p.check('[name="modo"][value="pausa"]');
  revisa('[pausa] dice hasta cuándo puede regresar', /Regresa antes del/.test(await texto(p, '#pfPausa')) && /Poner en pausa/.test(await texto(p, '#pfForm .pres-primary')));
  await p.check('[name="modo"][value="baja"]'); await p.fill('[name="date"]', '2026-12-20'); await p.fill('[name="reason"]', 'Cambio de club');
  await p.evaluate(() => { const b = document.querySelector('#pfForm .pres-primary'); b.click(); b.click(); }); await cerrada(p);
  const w = await de(p, 'v2_withdraw_player');
  revisa('[baja] un doble toque la manda una sola vez, con fecha y motivo', w.length === 1 && w[0].withdrawn_at === '2026-12-20' && w[0].reason === 'Cambio de club' && !(await de(p, 'v2_pause_player')).length, w);
  await p.waitForSelector('.pf-baja');
  revisa('[baja] se dice arriba, con motivo y el alta a un toque', /Está de baja desde el 20 dic/.test(await texto(p, '.pf-baja')) && /Cambio de club/.test(await texto(p, '.pf-baja')) && await p.isVisible('.pf-baja [data-pf="alta"]'), await texto(p, '.pf-baja'));
  revisa('[baja] ya no ofrece baja, credencial ni evaluar', !(await p.$('[data-pf="baja"],[data-credencial],[data-evaluar]')));
  await foto(p, 'baja-390');
  await hoja(p, '[data-pf="alta"]');
  revisa('[alta] Presidencia puede con adeudo, pero dice por qué', /Debe \$800/.test(await texto(p, '#pfForm')) && await p.isVisible('[name="override"]'));
  await p.fill('[name="override"]', 'corto'); await guarda(p);
  revisa('[alta] un motivo de menos de 10 letras no pasa', !!(await error(p)) && !(await de(p, 'v2_reactivate_player')).length, await error(p));
  await p.fill('[name="override"]', 'Acordó pagar en enero'); await guarda(p); await cerrada(p); await p.waitForSelector('.pf-baja', { state:'detached' });
  revisa('[alta] regresa activo', (await de(p, 'v2_reactivate_player'))[0].override_reason === 'Acordó pagar en enero' && await p.isVisible('#tanPanel-perfil')); await p.close();

  const o = await abre({ quien:OPERA, deuda:800, jugador:{ status:'withdrawn', withdrawnAt:'2026-11-01' } });
  await hoja(o, '[data-pf="alta"]');
  revisa('[alta] sin ser Presidencia, con adeudo no hay botón y dice qué hacer', !(await o.$('#pfForm .pres-primary')) && /pide que Presidencia/.test(await texto(o, '#pfForm'))); await o.close();
  const q = await abre({ url:'/tanner/?id=p1#perfil', falla:{ v2_pause_player:'Solo Dirección Deportiva o Presidencia puede autorizar una Pausa Tanner' } });
  await hoja(q, '[data-pf="baja"]'); await q.check('[value="pausa"]'); await q.fill('[name="reason"]', 'Viaje'); await guarda(q); await q.waitForFunction(() => !document.querySelector('#pfError').classList.contains('hidden'));
  revisa('[pausa] si la base no deja, dice por qué y no se cierra', /Dirección Deportiva/.test(await error(q)) && await q.isVisible('#pfSheet') && await q.inputValue('[name="reason"]') === 'Viaje' && /Poner en pausa/.test(await texto(q, '#pfForm .pres-primary')), await error(q));
  await guarda(q); await cerrada(q); revisa('[pausa] al reintentar usa la función de pausa', (await de(q, 'v2_pause_player')).length === 2 && !(await de(q, 'v2_withdraw_player')).length); await q.close();
}

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
async function fotoYPermisos() {
  const p = await abre({ url:'/tanner/?id=p1#perfil' });
  await hoja(p, '.tan-face'); await foto(p, 'hoja-foto');
  revisa('[foto] tocarla la enseña grande, con cámara y galería', await p.isVisible('.pf-foto') && await p.$$eval('[data-pf-foto]', i => i.length === 2 && i[0].getAttribute('capture') === 'environment' && !i[1].hasAttribute('capture')));
  await p.setInputFiles('[data-pf-foto] >> nth=1', { name:'nota.txt', mimeType:'text/plain', buffer:Buffer.from('x') }); await p.waitForFunction(() => !document.querySelector('#pfError').classList.contains('hidden'));
  revisa('[foto] un archivo que no es imagen se rechaza', /imagen válida/.test(await error(p)) && !(await p.evaluate(() => window.__storage.length)), await error(p));
  await p.evaluate(() => { window.__falla.v2_set_player_photo = 'Not authorized'; });
  await p.setInputFiles('[data-pf-foto] >> nth=1', { name:'a.png', mimeType:'image/png', buffer:PNG }); await p.waitForFunction(() => /permiso/.test(document.querySelector('#pfError').textContent));
  revisa('[foto] si falla, quita lo que subió y deja la anterior', await p.evaluate(() => { const s = window.__storage; return s.length === 3 && s[2][0] === 'quita' && s[2].length === 3 && !s[2].some(x => /vieja/.test(x)); }), await p.evaluate(() => window.__storage));
  await p.evaluate(() => { window.__storage.length = 0; });
  await p.setInputFiles('[data-pf-foto] >> nth=0', { name:'a.png', mimeType:'image/png', buffer:PNG }); await cerrada(p);
  const f = (await de(p, 'v2_set_player_photo')).at(-1), s = await p.evaluate(() => window.__storage);
  revisa('[foto] sube completa y miniatura, y borra las viejas al final', /^organizations\/o1\/players\/p1\/profile-\d+\./.test(f.photo_path) && /-thumb\./.test(f.photo_thumb_path) && s.length === 3 && s[2].join().includes('vieja.webp'), s);
  await p.waitForFunction(() => /thumb/.test(document.querySelector('.tan-face img')?.src || '') && !/vieja/.test(document.querySelector('.tan-face img').src)).catch(() => {});
  revisa('[foto] la nueva se ve arriba', !/vieja/.test(await p.$eval('.tan-face img', i => i.src)));

  revisa('[permisos] arriba dice que no autoriza fotos', /No autoriza fotos/.test(await texto(p, '.tan-meta')), await texto(p, '.tan-meta'));
  await hoja(p, '[data-pf="permisos"]'); await p.check('[name="image_consent"]'); await guarda(p);
  revisa('[permisos] sin evidencia no se registra un sí', /evidencia/.test(await error(p)) && !(await de(p, 'v2_set_player_consent')).length);
  await p.fill('[name="evidence"]', 'WhatsApp de la mamá'); await guarda(p); await cerrada(p); const [c] = await de(p, 'v2_set_player_consent');
  revisa('[permisos] guarda sí, evidencia y aviso', c.image_consent === true && c.data_consent === true && c.evidence === 'WhatsApp de la mamá' && !!c.notice_version, c);
  await p.waitForFunction(() => !/No autoriza/.test(document.querySelector('.tan-meta').textContent)); revisa('[permisos] el aviso de arriba se quita', true);
  await hoja(p, '[data-pf="datos"]'); revisa('[datos] dice de dónde vino y quién movió la fecha', /formulario/.test(await texto(p, '.pf-rastro')) && /Mich cambió su entrada al club/.test(await texto(p, '.pf-rastro'))); await p.close();
  const v = await abre({ foto:false, jugador:{ legacyPhotoData:'data:image/png;base64,' + PNG.toString('base64') } }); await v.waitForSelector('.tan-face img');
  revisa('[foto] una del sistema anterior también se ve', /^data:/.test(await v.$eval('.tan-face img', i => i.src))); await v.close();
}

async function becas() {
  const p = await abre({ url:'/tanner/?id=p1#perfil' });
  revisa('[beca] la solicitud de la familia se ve, sin ejecutar su HTML', /Beca Académica/.test(await texto(p, '#tanPanel-perfil')));
  await hoja(p, '[data-pf="solicitud"]'); revisa('[solicitud] trae el motivo como texto', /9\.8 <b>/.test(await texto(p, '.pf-cita')));
  await guarda(p); revisa('[solicitud] hay que decidir', /Elige/.test(await error(p)));
  await p.check('[value="approved"]'); await guarda(p); await cerrada(p); revisa('[solicitud] responde', (await de(p, 'v2_resolve_benefit_request'))[0].status === 'approved');
  await p.waitForFunction(() => !document.querySelector('[data-pf="solicitud"]'));
  await hoja(p, '[data-pf="beca"]:not([data-id])'); await foto(p, 'hoja-beca');
  await p.selectOption('[name="type"]', 'scholarship_full'); revisa('[beca] la total se llena sola con 100%', await p.inputValue('[name="value"]') === '100');
  await p.selectOption('[name="type"]', 'scholarship_partial'); await p.fill('[name="value"]', '101'); await p.fill('[name="notes"]', 'Hermanos'); await guarda(p);
  revisa('[beca] más de 100% no pasa', !!(await error(p)) && !(await de(p, 'v2_save_player_benefit')).length, await error(p));
  await p.fill('[name="value"]', '100'); await p.fill('[name="starts_on"]', '2026-12-10'); await p.fill('[name="ends_on"]', '2026-12-09'); await guarda(p);
  revisa('[beca] no termina antes de empezar', /antes/.test(await error(p)));
  await p.fill('[name="ends_on"]', '2026-12-10'); await guarda(p); await cerrada(p); const a = (await de(p, 'v2_save_player_benefit'))[0];
  revisa('[beca] guarda porcentaje, no monto', a.percentage === 100 && a.fixed_amount === null && a.benefit_id === null && a.notes === 'Hermanos', a);
  await p.waitForSelector('[data-pf="beca"][data-id="b2"]'); await hoja(p, '[data-pf="beca"][data-id="b2"]');
  revisa('[patrocinio] pide la mensualidad y avisa que cambia el cobro', await p.isVisible('[name="monthly_total"]') && /sí cambia/.test(await texto(p, '#pfBecaNota')) && await p.inputValue('[name="monthly_total"]') === '800');
  await p.fill('[name="value"]', '801'); await guarda(p); revisa('[patrocinio] no cubre más que la mensualidad', /más que la mensualidad/.test(await error(p)));
  await p.fill('[name="value"]', '800'); await guarda(p); await cerrada(p); const s = (await de(p, 'v2_configure_sponsor_funding'))[0];
  revisa('[patrocinio] usa su función, con quién y cuánto', s.benefit_id === 'b2' && s.funding_source_name === 'Curtidos' && s.monthly_total === 800 && s.sponsor_value === 800 && s.funding_mode === 'fixed_amount', s);
  for (const [id, fn, dice] of [['b2', 'v2_end_sponsor_funding', /paga la mensualidad completa.*Curtidos/], ['b1', 'v2_end_player_benefit', /histórico se conserva/]]) {
    await p.waitForTimeout(150); await hoja(p, `[data-pf="beca"][data-id="${id}"]`); await p.click('[data-pf-ir="terminar"]'); await p.waitForSelector('#pfForm [name="reason"]');
    const t = await texto(p, '#pfForm'); await guarda(p); const sin = await error(p); await p.fill('[name="reason"]', 'Se acabó'); await guarda(p); await cerrada(p); const x = await de(p, fn);
    revisa(`[terminar] ${id}: pide motivo, avisa y usa ${fn}`, dice.test(t) && !!sin && x.length === 1 && x[0].reason === 'Se acabó' && x[0].benefit_id === id, [t, sin, x]);
  }
  await p.close();
  const o = await abre({ quien:OPERA, url:'/tanner/?id=p1#perfil' }); revisa('[beca] quien no lleva finanzas no ve botones que siempre fallan', !(await o.$('[data-pf="beca"]')) && await o.isVisible('[data-pf="baja"]')); await o.close();
}

async function deportivo() {
  const p = await abre({ url:'/tanner/?id=p1#deportivo' }); await p.waitForSelector('.dep-dim'); const t = await texto(p, '#tanDeportivo'); await foto(p, 'deportivo-390');
  // 23/12/2026: "me gustaría que aquí pudiera ver la fecha de su último entrenamiento".
  revisa('[deportivo] su último entrenamiento: la fecha, hace cuánto y si faltó después', /Último entrenamiento/.test(t) && /Vino el /.test(t) && /Hace 3 días/.test(t) && /después faltó 1 vez/.test(t), t);
  revisa('[deportivo] asistencia, partidos y portero', /86%/.test(t) && /12 de 14 con lista/.test(t) && /310 minutos/.test(t) && /Portero, con la academia/.test(t), t);
  revisa('[deportivo] cinco dimensiones, con tendencia contra la anterior', (await p.$$('.dep-dim')).length === 5 && /4 · Sobresale ↑/.test(await texto(p, '[data-dim="tecnica"]')) && /↓/.test(await texto(p, '[data-dim="intensidad"]')), t);
  revisa('[deportivo] la evaluación vieja de 1 a 10 no cuenta', !/ 9 /.test(t) && !!(await p.$('.dep-radar .antes')));
  revisa('[historia] con la baja y su motivo como texto', /Baja del club/.test(t) && /Se mudó <i>/.test(t));
  await p.click('[data-publicar]'); await p.waitForSelector('[data-publicar="0"]'); revisa('[publicar] la familia ya la ve', /ya la ve/.test(await texto(p, '.dep-publica')) && (await de(p, 'v2_publish_player_evaluation'))[0].publish === true);
  revisa('[deportivo] cabe en el celular', await cabe(p)); await p.close();
  const g = await abre({ ancho:1440, url:'/tanner/?id=p1#deportivo' }); await g.waitForSelector('.dep-dim'); await foto(g, 'deportivo-1440'); revisa('[deportivo] cabe en computadora', await cabe(g)); await tab(g, 'perfil'); await foto(g, 'perfil-1440'); await g.close();
}

async function profe() {
  const p = await abre({ quien:PROFE }); await p.waitForSelector('.dep-dim'); await foto(p, 'profe-390');
  revisa('[profe] entra directo a Deportivo, con dos pestañas', (await p.$$eval('[data-tan-tab]', b => b.map(x => x.textContent).join())) === 'Perfil,Deportivo' && await p.isVisible('#tanPanel-deportivo'));
  const pedidas = await p.evaluate(() => window.__llamadas.map(l => l.n));
  revisa('[profe] nunca se piden datos de dinero', !pedidas.some(n => /account_statement|collection|package|benefit|punctuality|change_history/.test(n)), pedidas);
  revisa('[profe] ni aparece un peso en la pantalla', !/\$\d/.test(await texto(p, '#tannerBody')) && !(await p.$('.tan-balance')));
  await tab(p, 'perfil'); const t = await texto(p, '#tanPanel-perfil');
  revisa('[profe] ve salud y a quién llamar, sin editar', /Cacahuate/.test(t) && /Laura Ortiz/.test(t) && await p.$$eval('[data-pf]', b => b.every(x => x.dataset.pf === 'foto')));
  revisa('[profe] y qué documentos faltan', /Documentos · 2 de 3/.test(t), t.slice(-300));
  await hoja(p, '.tan-face'); revisa('[profe] ve la foto pero no la cambia', !(await p.$('[data-pf-foto]')) && await p.isVisible('.pf-foto')); await p.keyboard.press('Escape');
  await p.goto(`${BASE}/tanner/?id=p1#movimientos`); await p.waitForSelector('.dep-dim'); await p.reload(); await p.waitForSelector('.dep-dim'); revisa('[profe] una liga a Movimientos lo deja en Deportivo', await p.isVisible('#tanPanel-deportivo') && !(await p.$('#tanPanel-movimientos')));
  await p.evaluate(() => localStorage.setItem('tanneros:coaching:TC_1.0:o1:u1', 'seen')); await p.click('[data-evaluar]'); await p.waitForSelector('#inlineEvaluationForm'); await foto(p, 'evaluar-390');
  revisa('[evaluar] cabe en el celular', await cabe(p));
  const m = async k => p.evaluate(([k, v]) => document.querySelector(`[data-profile-score="${k}"][value="${v}"]`).click(), k);
  for (const k of [['tecnica', '4'], ['inteligencia', '3'], ['intensidad', '3'], ['mentalidad', '5']]) await m(k);
  await p.click('#inlineEvaluationForm [type=submit]'); revisa('[evaluar] incompleta no se guarda', !(await de(p, 'v2_upsert_player_evaluation')).length);
  await p.click('[data-evaluar]'); revisa('[evaluar] tocar Evaluar otra vez no borra lo marcado', await p.isChecked('[data-profile-score="tecnica"][value="4"]'));
  await m(['valores', '']); await p.selectOption('#profileStrength', 'Pase'); await p.selectOption('#profilePriority', 'Regate');
  await p.evaluate(() => { const r = window.__fakeSupabase.rpc; window.__fakeSupabase.rpc = (n, a) => { if (n === 'v2_upsert_player_evaluation') sessionStorage.setItem('mandó', JSON.stringify(a)); return r(n, a); }; });
  await p.click('#inlineEvaluationForm [type=submit]'); await p.waitForURL(/id=p2/); await p.waitForSelector('#inlineEvaluationForm');
  const e = JSON.parse(await p.evaluate(() => sessionStorage.getItem('mandó')) || '{}');
  revisa('[evaluar] manda sólo lo que tiene evidencia', e.scores?.tecnica === 4 && !('valores' in (e.scores || {})) && /TC_1\.0/.test(e.notes), e);
  revisa('[evaluar] sigue el próximo activo de su categoría, ya abierto', /Evaluación guardada\. Sigue Leo Paz/.test(await texto(p, '#profileEvalMessage')) && !/evaluar=/.test(p.url()), p.url()); await p.close();
}

async function lista() {
  const p = await abre({ url:'/jugadores/', espera:'.jcard' }); await p.click('.jcard[data-player-id="p1"]'); await foto(p, 'tarjeta-390');
  const t = await texto(p, '#tarjetaTanner');
  revisa('[lista] vista rápida con quién es y qué le falta', /Marcelo Pedroza Ortiz/.test(t) && /T10 · #5 · Portero/.test(t) && /Sin permiso de fotos/.test(t), t);
  revisa('[lista] lleva a la pantalla única, a evaluar y a hablarle', await p.$$eval('#tarjetaTanner a', a => a.map(x => x.getAttribute('href').split('?text')[0]).join()) === '/tanner/?id=p1,/tanner/?id=p1&evaluar=1#deportivo,https://wa.me/524771112233,tel:+524771112233', await p.$$eval('#tarjetaTanner a', a => a.map(x => x.getAttribute('href'))));
  await p.keyboard.press('Escape'); revisa('[lista] Escape cierra y el foco regresa', await p.isHidden('#tarjetaTanner') && await p.evaluate(() => document.activeElement?.dataset?.playerId) === 'p1');
  await p.click('.jcard[data-player-id="p2"]'); revisa('[lista] sin teléfono no ofrece WhatsApp', !/WhatsApp|Llamar/.test(await texto(p, '#tarjetaTanner'))); revisa('[lista] cabe', await cabe(p));
  await p.click('.tj-ver'); await p.waitForURL(/\/tanner\/\?id=p2/); revisa('[lista] "Ver todo y editar" abre a ese Tanner', true); await p.close();
  // 23/12/2026: los reportados viven en su tarjeta del tablero; la lista se abre al tocarla.
  const b = await abre({ url:'/jugadores/', espera:'#verReportados' }); await b.click('#verReportados'); await b.waitForSelector('[data-baja-ver]', { state:'visible' }); await b.click('[data-baja-ver]'); await b.waitForURL(/\/tanner\/\?id=p1/); revisa('[lista] una baja reportada se revisa en la pantalla única', true); await b.close();
  const v = await abre({ url:'/jugadores/?player=p1' }); revisa('[ligas] una liga vieja llega a la pantalla única', /\/tanner\/\?id=p1/.test(v.url()), v.url()); await v.close();
}

const grupos = { estado, fotoYPermisos, becas, deportivo, profe, lista };
await Promise.all(Object.entries(grupos).map(([n, f]) => f().catch(e => revisa(`[${n}] corrió completo`, false, e.message.split('\n').slice(0, 6).join(' ')))));
await nav.close(); srv.close();
const malas = revisiones.filter(r => !r.ok);
malas.forEach(r => console.error(` - ${r.n}${r.d ? ` :: ${r.d.slice(0, 500)}` : ''}`)); errores.forEach(e => console.error(`   error: ${e}`));
console.log(malas.length || errores.length ? `Una sola ficha humo FAILED · ${malas.length} de ${revisiones.length}, ${errores.length} errores` : `Una sola ficha humo OK · ${revisiones.length} revisiones: baja y alta, foto, permisos, becas, deportivo, profes sin dinero y ligas`);
process.exit(malas.length || errores.length ? 1 : 0);
