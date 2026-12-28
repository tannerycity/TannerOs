/* REGISTRAR A OTRO HIJO (19/11/2026, carga cognitiva fase 3).
 *
 * Presidencia: "¿cómo mejoramos la carga cognitiva de nuestra app?". Los
 * hermanos comparten papá, teléfono, correo y casi siempre escuela y cómo nos
 * conocieron. Después de registrar a un hijo, "Registrar a otro hijo" abre el
 * formulario con eso ya escrito.
 *
 * Esta prueba levanta el registro REAL (/registro/ + public-form.js) con un
 * Supabase falso y revisa:
 *   1. Registrar al primer hijo funciona y la pantalla de éxito trae el botón.
 *   2. El segundo formulario llega con papá, teléfono, correo, escuela, cómo
 *      nos conociste (y quién recomendó) y el apellido ya escritos.
 *   3. Lo del niño llega vacío: nombre, fecha, foto.
 *   4. Los permisos de privacidad e imagen NO se dan por aceptados: se
 *      vuelven a marcar por cada niño.
 *   5. El segundo registro se manda con los datos de la familia.
 *   6. Nada de la familia se guarda en el teléfono (localStorage ni
 *      sessionStorage).
 *  17. El conteo anónimo del registro (h177): qué campo, nunca qué dice.
 *  16. Escuela: sugiere las del club, acepta una nueva y "todavía no va".
 *   7. Categoría sugerida por la edad (h94): con la fecha de nacimiento se
 *      elige sola y lo dice; si la familia eligió otra a mano, no se toca.
 */
import { chromium } from 'playwright-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';

const RAIZ = path.resolve(new URL('..', import.meta.url).pathname);
const T = { '.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json','.png':'image/png','.woff2':'font/woff2' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(RAIZ, p);
  if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end('no'); return; }
  r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;

const FAKE = `export function createClient(){
  return {
    auth:{getSession:async()=>({data:{session:null}}),onAuthStateChange(){return{data:{subscription:{unsubscribe(){}}}}}},
    rpc:async(name,params)=>{(window.__llamadas=window.__llamadas||[]).push({name,params});
      if(name==='v2_public_context')return{data:{organizationId:'o1',organizationName:'Tannery City FC',categories:['T10','T12'],categoryAges:[{name:'T10',minAge:7,maxAge:10},{name:'T12',minAge:11,maxAge:12}],whatsappNumber:'524790000000'},error:null};
      if(name==='v2_public_register_enhanced'){const n=window.__llamadas.filter(l=>l.name===name).length;return{data:{id:'p'+n,folio:'TC-000'+n},error:null};}
      if(name==='v2_public_schools')return{data:['Colegio Miraflores','Instituto Lux','La Salle Peñitas'],error:null};
      if(name==='v2_public_class_times'){const m=await import('/registro/primera-clase.js');return{data:{[m.diasPrimeraClase()[0]]:'17:30'},error:null};}
      if(name==='v2_public_pase_muestra'){const m=await import('/registro/primera-clase.js');const d=m.diasPrimeraClase();return{data:{estado:'muestra_otro_dia',token:'Pase'.repeat(8),placas:params.plate,vehiculo:(params.kind==='moto'?'Moto':'Coche')+' · '+params.brand+' · '+params.color,total:4,usados:0,dias:[...d,new Date(Date.parse(d[2])+864e5).toISOString().slice(0,10)].map(dia=>({dia,usado:false}))},error:null};}
      if(name==='v2_public_ficha_liga')return{data:'ab12'.repeat(16),error:null};
      return{data:null,error:null};},
    storage:{from(){return{upload:async(ruta,b)=>{(window.__subidas=window.__subidas||[]).push({ruta,tipo:b.type,peso:b.size,blob:b});return{data:{},error:null}},createSignedUrls:async()=>({data:[]})}}},
    from(){const q={select(){return q},eq(){return q},order(){return q},limit(){return q},then(r){r({data:[],error:null})}};return q},
    channel(){const c={on(){return c},subscribe(){return c}};return c},removeChannel(){}
  };
}`;

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args: ['--no-sandbox'] });
let fallos = 0, corridas = 0;
const revisa = (n, ok, d) => { corridas++; if (!ok) { fallos++; console.error(` - ${n}${d !== undefined ? `\n   ${typeof d === 'string' ? d : JSON.stringify(d)}` : ''}`); } };

const pg = await browser.newPage({ viewport: { width: 390, height: 844 } });
const errs = []; pg.on('pageerror', e => errs.push(e.message));
await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
await pg.route('**/v2/supabase-client.js', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: FAKE }));
await pg.addInitScript(() => { const f = window.fetch; window.__toques = []; window.__tosToquesPrueba = true; window.fetch = (u, o) => /v2_public_toque/.test(u) ? (window.__toques.push(JSON.parse(o.body)), Promise.resolve(new Response('null'))) : f(u, o); });
await pg.goto(`${BASE}/registro/`, { waitUntil: 'domcontentloaded' });
await pg.waitForSelector('#regForm', { timeout: 8000 });

const FOTO = process.env.QA_FOTO_NINO || path.join(RAIZ, 'icon-512.png');
// Fechas relativas a hoy: 8 años y 2 meses (T10) y 11 años y 2 meses (T12).
const hace = (anios) => { const d = new Date(); d.setFullYear(d.getFullYear() - anios); d.setMonth(d.getMonth() - 2); return d.toISOString().slice(0, 10); };
async function llenaNino(nombre, fecha) {
  await pg.setInputFiles('#photoUpload', FOTO);
  await pg.selectOption('#registrationType', 'player');
  await pg.fill('#firstName', nombre);
  await pg.fill('#birthDate', fecha);
  for (const id of ['#sex', '#purpose', '#dominantFoot']) await pg.selectOption(id, { index: 1 });
  await pg.check('#regDataConsent');
}

/* ---------- 1. Primer hijo ---------- */
await llenaNino('Mateo', hace(8));
const sug1 = await pg.evaluate(() => ({ cat: document.getElementById('category').value, nota: document.getElementById('categoriaSugerida')?.textContent || '', visible: !document.getElementById('categoriaSugerida')?.classList.contains('hidden') }));
revisa('7. con la fecha, la categoría se elige sola (8 años: T10) y lo dice', sug1.cat === 'T10' && sug1.visible && /Sugerida por su edad \(8 años\)/.test(sug1.nota), sug1);
await pg.selectOption('#category', 'T12');
await pg.fill('#birthDate', hace(9));
revisa('7. si la familia eligió otra a mano, cambiar la fecha no se la mueve', (await pg.inputValue('#category')) === 'T12');
await pg.selectOption('#category', '');
await pg.fill('#birthDate', hace(8));
revisa('7. con la categoría vacía, la vuelve a sugerir', (await pg.inputValue('#category')) === 'T10');
// 11. Todo derecho. El iPhone le da a la fecha un ancho propio; aquí se imita
// con una regla de la menor prioridad, que el CSS de la página debe vencer.
await pg.addStyleTag({ content: ':where(input[type=date]){min-width:460px}' });
for (const w of [320, 375, 390, 430]) {
  await pg.setViewportSize({ width: w, height: 844 });
  const m = await pg.evaluate(() => { const c = [...document.querySelectorAll('#regForm.form-grid>label>input:not(.fn-real),#regForm.form-grid>label>select,#regForm .fn,#regForm .phone-control')].filter(e => e.offsetParent).map(e => e.getBoundingClientRect()); const u = f => [...new Set(c.map(r => Math.round(f(r))))].join(); return { izq: u(r => r.left), der: u(r => r.right), ancho: document.documentElement.scrollWidth, n: c.length }; });
  revisa(`11. a ${w}px todos los campos empiezan y terminan igual`, m.n > 9 && !/,/.test(m.izq + m.der) && m.ancho <= w, m);
}
const altos = await pg.$$eval('#regForm>label>input:not([type=checkbox]):not(.fn-real),#regForm>label>select,#regForm .fn select', x => [...new Set(x.filter(e => e.offsetParent).map(e => Math.round(e.getBoundingClientRect().height)))]);
revisa('11. y miden lo mismo de alto', altos.length === 1, altos);
await pg.setViewportSize({ width: 390, height: 844 });
const ops = id => pg.$$eval(`#${id} option`, x => x.map(o => o.textContent).join('|'));
revisa('12. sólo jugador o portero', (await ops('registrationType')) === 'Elige una opción|Jugador|Portero', await ops('registrationType'));
revisa('12. T8 sale entre T6 y T10, una sola vez', /T8\|T10/.test(await ops('category')) && (await ops('category')).split('T8').length === 2, await ops('category'));
revisa('12. a los 8 años se sigue sugiriendo T10', (await pg.inputValue('#category')) === 'T10');
revisa('9. cómo nos conociste llega sin elegir', (await pg.inputValue('#source')) === '');
await pg.waitForSelector('#primeraClase:not(.hidden)', { timeout: 3000 }).catch(() => {});
revisa('9. siempre lunes, martes y miércoles, sin horario publicado', /^lunes.*martes.*miércoles.*Todavía no sé$/s.test(await pg.textContent('#diasOpciones')) && (await pg.$$('#diasOpciones label')).length === 4, await pg.textContent('#diasOpciones'));
await pg.selectOption('#purpose', 'Visoría / captación');
await pg.waitForTimeout(50);
revisa('9. en visoría no se pregunta el día', !(await pg.isVisible('#primeraClase')));
await pg.selectOption('#purpose', { index: 1 });
// Una foto negra y chica avisa, pero no detiene el registro (se manda abajo).
await pg.setInputFiles('#photoUpload', process.env.QA_FOTO_NINO || { name: 'n.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEAX+XDSwAAAABJRU5ErkJggg==', 'base64') });
await pg.waitForSelector('#photoAviso:not(.hidden)', { timeout: 3000 }).catch(() => {});
revisa('10. la foto oscura avisa y deja seguir', /oscura/.test(await pg.textContent('#photoAviso')) && /puedes seguir/.test(await pg.textContent('#photoAviso')) && await pg.isEnabled('#regSubmit'));
await pg.fill('#lastName', 'Pérez Luna');
await pg.fill('#guardian', 'Laura Luna');
await pg.fill('#phone', '4771234567');
await pg.fill('#email', 'laura@example.com');
/* ---------- 16. Su escuela: se elige, se escribe o todavía no va ---------- */
const opcEsc = () => pg.$$eval('.esc-lista:not([hidden]) .esc-op', o => o.map(x => x.textContent));
await pg.click('#school'); revisa('16. al tocar salen las del club y "todavía no va"', (await opcEsc()).join('|') === 'Colegio Miraflores|Instituto Lux|La Salle Peñitas|Todavía no va a la escuela', await opcEsc());
revisa('16. cada opción mide lo que un dedo y nada se sale', await pg.$$eval('.esc-op', o => o.every(x => x.getBoundingClientRect().height >= 44)) && !(await pg.evaluate(() => document.documentElement.scrollWidth > innerWidth)));
if (process.env.SHOTS) { await pg.locator('#school').evaluate(e => e.scrollIntoView({ block:'center' })); await pg.screenshot({ path:`${process.env.SHOTS}/registro-escuela.png` }); }
await pg.keyboard.type('penitas'); revisa('16. busca sin acentos', (await opcEsc())[0] === 'La Salle Peñitas', await opcEsc());
await pg.click('.esc-op >> nth=0'); await pg.waitForTimeout(120); revisa('16. un toque la elige y cierra', await pg.inputValue('#school') === 'La Salle Peñitas' && !(await opcEsc()).length);
await pg.fill('#school', ''); await pg.click('#school'); await pg.keyboard.type('Colegio Nuevo Sol'); revisa('16. si no está, se usa la que escribió', /No está en la lista. Usar:Colegio Nuevo Sol/.test((await opcEsc())[0]), await opcEsc());
if (process.env.SHOTS) await pg.screenshot({ path:`${process.env.SHOTS}/registro-escuela-nueva.png` });
await pg.click('.esc-op.nueva'); revisa('16. y queda escrita', await pg.inputValue('#school') === 'Colegio Nuevo Sol');
await pg.fill('#school', ''); await pg.click('#school'); await pg.keyboard.type('lux'); await pg.focus('#guardian'); revisa('16. "lux" a mano queda como Instituto Lux', await pg.inputValue('#school') === 'Instituto Lux');
await pg.focus('#school'); await pg.keyboard.press('ArrowDown'); await pg.keyboard.press('Enter'); revisa('16. también con teclado', await pg.inputValue('#school') === 'Colegio Miraflores' && !(await opcEsc()).length, await pg.inputValue('#school'));
await pg.fill('#school', 'Colegio Miraflores');
await pg.selectOption('#source', 'Recomendación');
await pg.fill('#referralName', 'Familia Ruiz');
await pg.click('#regSubmit');
await pg.waitForSelector('#formMessage:not(.hidden)', { timeout: 3000 }).catch(() => {});
revisa('9. sin día elegido, lo pide y no se manda', /Día de tu primera clase/.test(await pg.textContent('#formMessage')) && !(await pg.evaluate(() => window.__llamadas.some(l => l.name === 'v2_public_register_enhanced'))));
revisa('13. el día dice la hora de su categoría, y sin horario no inventa', /5:30 pm/.test(await pg.textContent('#diasOpciones label:nth-child(1)')) && !/pm|am/.test(await pg.textContent('#diasOpciones label:nth-child(2)')), await pg.textContent('#diasOpciones'));
/* ---------- 18. Pase de muestra: estacionamiento ---------- */
revisa('18. a un T10 le ofrece 4 días de estacionamiento', /4 días/.test(await pg.textContent('#paseDias')) && await pg.isVisible('#vehiculo') && !(await pg.isVisible('#placa')), await pg.textContent('#paseDias'));
const dm = await pg.evaluate(async () => { const { diasDeMuestra: d, placaVale: v } = await import('/registro/pase-muestra.js'); const a = n => { const f = new Date(); f.setFullYear(f.getFullYear() - n); return `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`; };
  return { d: [d('Baby Tanner'), d('T6'), d('T8'), d('T12'), d('', a(6)), d('', a(7)), d('', '')].join(), v: ['ABCD', 'ABCDE', 'GTO-123-A', 'A'.repeat(12), 'A'.repeat(13), '-----'].map(v).join() }; });
revisa('18. Baby y T6 son 3, los demás 4; frontera en 6 y 7 años', dm.d === '3,3,4,4,3,4,', dm);
revisa('18. frontera de la placa: 5 a 12 letras y números', dm.v === 'false,true,true,true,false,false', dm);
await pg.click('#diasOpciones label:first-child');
await pg.click('#regSubmit'); await pg.waitForTimeout(150);
revisa('18. pide en qué vienen, y todavía no color ni placas', /En qué vienen/.test(await pg.textContent('#formMessage')) && !/Color|Placas/.test(await pg.textContent('#formMessage')), await pg.textContent('#formMessage'));
await pg.selectOption('#vehiculo', 'no');
revisa('18. sin vehículo no pide nada más', !(await pg.isVisible('#placa')));
await pg.selectOption('#vehiculo', 'moto');
await pg.click('#regSubmit'); await pg.waitForTimeout(150);
revisa('18. con moto pide marca, color y placas', /Marca/.test(await pg.textContent('#formMessage')) && /Color/.test(await pg.textContent('#formMessage')) && /Placas/.test(await pg.textContent('#formMessage')), await pg.textContent('#formMessage'));
await pg.selectOption('#vehiculoColor', 'Rojo');
await pg.fill('#vehiculoMarca', '   '); await pg.click('#regSubmit'); await pg.waitForTimeout(700);
revisa('18. una marca de puros espacios no cuenta', /Marca/.test(await pg.textContent('#formMessage')), await pg.textContent('#formMessage'));
await pg.fill('#vehiculoMarca', ' Italika ');
await pg.fill('#placa', 'gt1');
await pg.check('#regImageConsent');
await pg.click('#regSubmit'); await pg.waitForTimeout(150);
revisa('18. una placa a medias se avisa y no se manda', /Revisa las placas/.test(await pg.textContent('#formMessage')) && !(await pg.evaluate(() => window.__llamadas.some(l => l.name === 'v2_public_register_enhanced'))));
await pg.fill('#placa', 'gto-123-a');
if (process.env.SHOTS) { await pg.locator('#paseMuestra').evaluate(e => e.scrollIntoView({ block: 'center' })); await pg.screenshot({ path: `${process.env.SHOTS}/pase-campo.png` }); }
await pg.check('#regImageConsent');
await pg.click('#regSubmit');
await pg.waitForSelector('#otroHijo', { timeout: 15000 }).catch(() => {});
revisa('1. el primer registro se manda', (await pg.evaluate(() => (window.__llamadas || []).filter(l => l.name === 'v2_public_register_enhanced').length)) === 1);
revisa('1. la pantalla de éxito trae "Registrar a otro hijo"', await pg.isVisible('#otroHijo'));
revisa('1. el botón mide lo que un dedo', await pg.$eval('#otroHijo', b => b.getBoundingClientRect().height >= 44).catch(() => false));

/* ---------- 17. El conteo anónimo: qué campo, nunca qué dice ---------- */
const tq = await pg.evaluate(() => window.__toques), evs = tq.flatMap(t => t.eventos);
revisa('17. cuenta el intento, lo que faltó y que terminó', ['abrio', 'empezo', 'intento', 'falta:dia', 'campo:escuela', 'campo:tutor', 'campo:dia', 'termino'].every(e => evs.includes(e)) && !evs.includes('fallo'), evs.join());
revisa('17. cada evento sale una vez por visita', new Set(evs).size === evs.length, evs.join());
revisa('17. sólo viaja club, lugar, evento, origen y aparato; nada de lo que escribió', tq.every(t => Object.keys(t).sort().join() === 'aparato,club_key,eventos,lugar,origen') && !/Mateo|Pérez|Luna|Laura|4771234567|Miraflores|example/i.test(JSON.stringify(tq)), JSON.stringify(tq).slice(0, 300));

/* ---------- 8. La ficha por WhatsApp ---------- */
await pg.waitForSelector('#enviarFicha:not([aria-disabled])', { timeout: 10000 }).catch(() => {});
const ficha = new URL(await pg.getAttribute('#enviarFicha', 'href').catch(() => null) || 'https://x/');
const txt = ficha.searchParams.get('text') || '';
revisa('8. la ficha va al WhatsApp del club', ficha.host === 'wa.me' && ficha.pathname === '/524790000000', ficha.href);
await pg.waitForSelector('.rg-pase-qr svg', { timeout: 4000 }).catch(() => {});
const pase = (await pg.textContent('#pasePase').catch(() => '')).replace(/\s+/g, ' ');
revisa('18. sale su pase con placa, 4 días y lo que incluye la inscripción', /4 días de estacionamiento gratis/.test(pase) && /GTO-123-A/.test(pase) && /Moto · Italika · Rojo/.test(pase) && /Moto · Italika · Rojo · GTO-123-A/.test(txt) && (await pg.$$('#pasePase li')).length === 4 && /ya van incluidos tu Pase Tanner.*seguro.*\$500 al año/.test(pase), pase);
revisa('18. la liga de la ficha va primero y la del pase después', txt.indexOf('/ficha/') > 0 && txt.indexOf('/gafete/#') > txt.indexOf('/ficha/'), txt);
revisa('18. nada se sale de la pantalla', !(await pg.evaluate(() => document.documentElement.scrollWidth > innerWidth)));
if (process.env.SHOTS) await pg.locator('#pasePase').screenshot({ path: `${process.env.SHOTS}/pase-final.png` });
revisa('8. con los datos ya escritos y sin huecos', ['TC-0001', 'Mateo Pérez Luna', 'T10', 'Laura Luna', '4771234567'].every(x => txt.includes(x)) && !/undefined|null/.test(txt), txt);
revisa('8. pide confirmar día y hora', /confirmar la primera clase de \*Mateo Pérez Luna\* el \*lunes \d+ de [a-z]+ a las 5:30 pm\*\. ¿Nos esperan\?/.test(txt), txt);
const subida = await pg.evaluate(() => { const f = window.__subidas.filter(x => /ficha\.jpg$/.test(x.ruta)); return { n: f.length, ...f[0], blob: null }; });
const conFoto = await pg.evaluate(() => window.__llamadas.some(l => l.name === 'v2_public_ficha_liga'));
revisa('14. con permiso de imagen, la credencial va en la liga al final', subida.n === 1 && subida.ruta === 'organizations/o1/prospects/p1/ficha.jpg' && subida.tipo === 'image/jpeg' && subida.peso < 300000 && conFoto && txt.includes('/ficha/' + 'ab12'.repeat(16)), { ...subida, txt });
if (process.env.QA_FOTO) { const b = await pg.evaluate(async () => { const f = window.__subidas.find(x => /ficha/.test(x.ruta)).blob; return [...new Uint8Array(await f.arrayBuffer())]; }); fs.writeFileSync(process.env.QA_FOTO + '-ficha.jpg', Buffer.from(b)); }
const M = await pg.evaluate(async () => { const { mensajeFicha: m } = await import('/registro/ficha-whatsapp.js'); const { hora12 } = await import('/registro/primera-clase.js');
  const d = { firstName: 'Leo', lastName: 'Ruiz', purpose: 'Clase muestra', firstClassOn: '2026-12-28' };
  return { sinHora: m(d, 'C'), sinDia: m({ ...d, firstClassOn: null }, 'C'), visoria: m({ ...d, purpose: 'Visoría / captación' }, 'C'), info: m({ ...d, purpose: 'Información' }, 'C'), una: hora12('13:00', true), doce: hora12('12:00'), cero: hora12('00:00'), once: hora12('11:59') }; });
revisa('15. sin hora la pregunta; sin día pregunta los dos; visoría e información, lo suyo', /28 de diciembre\*\. ¿A qué hora/.test(M.sinHora) && /¿Qué día y a qué hora/.test(M.sinDia) && /visoría/.test(M.visoria) && /más información/.test(M.info) && !/undefined|null|\/ficha\//.test(Object.values(M).join()), M);
revisa('15. frontera de la hora', M.una === 'la 1:00 pm' && M.doce === '12:00 pm' && M.cero === '12:00 am' && M.once === '11:59 am', M);
await pg.evaluate(() => document.getElementById('enviarFicha').addEventListener('click', e => e.preventDefault()));
await pg.click('#enviarFicha');
const llamo = await pg.evaluate(() => window.__llamadas.filter(l => /ficha/.test(l.name) && l.name !== 'v2_public_ficha_liga'));
revisa('8. guarda el día pedido y mide el toque a WhatsApp', llamo.length === 2 && llamo[0].params.first_class_on === (await pg.evaluate(async () => (await import('/registro/primera-clase.js')).diasPrimeraClase()[0])) && llamo[1].name === 'v2_public_ficha_whatsapp' && llamo[1].params.prospect_id === 'p1', llamo);

/* ---------- 2-4. El segundo formulario ---------- */
await pg.click('#otroHijo');
await pg.waitForSelector('#regForm', { timeout: 8000 });
await pg.waitForTimeout(300);
const v = await pg.evaluate(() => {
  const val = id => document.getElementById(id)?.value ?? null;
  return { guardian: val('guardian'), phone: val('phone'), email: val('email'), school: val('school'), source: val('source'), referral: val('referralName'),
    referralVisible: !document.getElementById('referralWrap')?.classList.contains('hidden'), lastName: val('lastName'),
    firstName: val('firstName'), birthDate: val('birthDate'), foto: !!document.querySelector('#photoPreview img'),
    datos: document.getElementById('regDataConsent')?.checked, imagen: document.getElementById('regImageConsent')?.checked,
    aviso: document.querySelector('.otro-hijo-aviso')?.textContent || '', foco: document.activeElement?.id };
});
revisa('2. papá o mamá ya escrito', v.guardian === 'Laura Luna', v);
revisa('2. teléfono ya escrito', String(v.phone).replace(/\D/g, '') === '4771234567', v.phone);
revisa('2. correo y escuela ya escritos', v.email === 'laura@example.com' && v.school === 'Colegio Miraflores', v);
revisa('2. cómo nos conociste y quién recomendó, ya escritos y visibles', v.source === 'Recomendación' && v.referral === 'Familia Ruiz' && v.referralVisible, v);
revisa('2. el apellido de los hermanos ya escrito (se puede cambiar)', v.lastName === 'Pérez Luna', v.lastName);
revisa('2. un aviso dice qué ya va escrito', /Ya escribimos tus datos/.test(v.aviso), v.aviso);
revisa('3. lo del niño llega vacío: nombre, fecha y foto', v.firstName === '' && v.birthDate === '' && !v.foto, v);
revisa('3. el cursor queda en el nombre del niño', v.foco === 'firstName', v.foco);
revisa('4. los permisos de privacidad e imagen se vuelven a aceptar', v.datos === false && v.imagen === false, v);

/* ---------- 5. Segundo hijo ---------- */
await llenaNino('Sofía', hace(11));
revisa('7. el segundo hijo trae su propia categoría por edad (11 años: T12)', (await pg.inputValue('#category')) === 'T12');
await pg.click('#diasOpciones .rg-dia-nose');
await pg.click('#regSubmit');
await pg.waitForSelector('#otroHijo', { timeout: 15000 }).catch(() => {});
const regs = await pg.evaluate(() => (window.__llamadas || []).filter(l => l.name === 'v2_public_register_enhanced').map(l => l.params));
const b = regs[1] || {};
revisa('5. el segundo registro se manda con la familia', regs.length === 2 && b.first_name === 'Sofía' && b.guardian_name === 'Laura Luna' && /4771234567/.test(b.phone || '') && b.email === 'laura@example.com' && b.school_name === 'Colegio Miraflores' && b.source_channel === 'Recomendación' && b.referral_name === 'Familia Ruiz' && b.last_name === 'Pérez Luna', b);
revisa('5. y con su propio permiso de privacidad', b.data_consent === true);
revisa('7. cada hijo se manda con su categoría', regs[0]?.category_interest === 'T10' && b.category_interest === 'T12', regs.map(r => r.category_interest));

/* ---------- 6. Nada en el teléfono ---------- */

const guardado = await pg.evaluate(() => { const t = []; for (const s of [localStorage, sessionStorage]) for (let i = 0; i < s.length; i++) t.push(s.getItem(s.key(i))); return t.join(' '); });
revisa('6. nada de la familia queda guardado en el teléfono', !/Laura|4771234567|laura@example|Miraflores/.test(guardado), guardado.slice(0, 200));
revisa('sin errores de página', !errs.length, errs.join(' | '));

/* ---------- 18. La liga de quien recomendó (Crecer, 27/12/2026) ---------- */
await pg.goto(`${BASE}/registro/?utm_source=whatsapp&recomienda=Rosa%20Paz`, { waitUntil: 'domcontentloaded' });
await pg.waitForSelector('#regForm', { timeout: 8000 });
revisa('18. ya trae quién lo recomendó, y se puede cambiar', await pg.inputValue('#source') === 'Recomendación' && await pg.inputValue('#referralName') === 'Rosa Paz' && await pg.isEditable('#referralName'));

await browser.close(); srv.close();
console.log(fallos ? `Registro hermano FAILED · ${fallos} de ${corridas}` : `Registro hermano OK · ${corridas} revisiones: papá, teléfono, correo, escuela y origen ya escritos; lo del niño y los permisos, de nuevo; nada en el teléfono`);
process.exit(fallos ? 1 : 0);
