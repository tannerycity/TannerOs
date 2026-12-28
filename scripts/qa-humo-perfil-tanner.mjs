/* PERFIL DEL TANNER: SE EDITA EN LA MISMA PANTALLA.
 *
 * Pedido (22/12/2026): "que se pudiera editar desde la pantalla... un botón de
 * agregar papá... una versión de la verdad". Levanta /v2/tanner/ REAL con un
 * Supabase falso que sí guarda, y revisa:
 *   · guardar una sección no borra lo demás ni pisa lo que otro cambió;
 *   · agregar, editar, ligar y quitar papás; al quitar al principal se elige quién queda;
 *   · permisos: con todo, sólo cancha, sólo lectura y sin Jugadores;
 *   · errores: campos vacíos, teléfono corto, red caída, doble toque;
 *   · cerrar con cambios avisa; Escape; foco de regreso; celular y computadora.
 */
import { chromium } from 'playwright-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';

const RAIZ = path.resolve(new URL('..', import.meta.url).pathname);
const T = { '.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(RAIZ, p);
  if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end('no'); return; }
  r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
});
await new Promise(r => srv.listen(0, r));
const PUERTO = srv.address().port;
const revisiones = [], errores = [];
const revisa = (n, ok, d = '') => revisiones.push({ n, ok: !!ok, d: typeof d === 'string' ? d : JSON.stringify(d) });
const nav = await chromium.launch({ executablePath:process.env.CHROME_PATH||'/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args:['--no-sandbox'] });

const TODO = [['players', true], ['jugadores_familia', true]];
async function abre({ ancho = 390, mods = TODO, ingreso = true, papas = 1, jugadores = true, jugador = {} } = {}) {
  const p = await nav.newPage({ viewport:{ width:ancho, height:844 } });
  p.setDefaultTimeout(8000);
  p.on('pageerror', e => errores.push(e.message));
  await p.addInitScript(({ mods, ingreso, papas, jugadores, jugador }) => {
    const clon = x => JSON.parse(JSON.stringify(x));
    const b = window.__base = {
      player:{ id:'p1', firstName:'Iñaki', lastName:'Carpio "Kike" <b>', birthDate:'2014-05-10', sex:'M', status:'active', category:'T12', position:'Mediocampista', dominantFoot:'right', jerseyNumber:'5', school:'Colegio',
        bloodType:'O+', allergies:'Cacahuate', address:'Calle 1', emergencyContactName:'Tía Rosa', emergencyContactPhone:'+524779998877', notes:'Nota vieja', joinedAt:'2025-01-15', registeredAt:'2026-08-19', ...jugador },
      guardians:[{ id:'g1', firstName:'Laura', lastName:'Ruiz', phone:'+524771234567', email:'l@x.mx', relationship:'Mamá', isPrimary:true, canPickup:true, receivesBilling:true },
        { id:'g2', firstName:'Pedro Carpio', phone:'+524770001122', email:null, relationship:'guardian', isPrimary:false, canPickup:false, receivesBilling:false }].slice(0, papas),
      activeEnrollment:{ categoryId:'c12', categoryName:'T12' }, documents:[{ type:'curp', received:true, receivedAt:'2026-09-01', notes:'Copia' }]
    };
    window.__llamadas = []; window.__falla = {}; window.__abierto = [];
    const R = {
      v2_my_context:() => [{ user_id:'u1', display_name:'Mich', organization_id:'o1', organization_name:'Tannery City FC', role:'Operaciones', is_owner:false }],
      v2_my_navigation:() => ['taquilla', 'cobranza', ...(jugadores ? ['jugadores'] : [])].map(c => ({ module_code:c, enabled:true, can_read:true, can_write:c !== 'jugadores' || mods.some(m => m[1]) })),
      v2_my_modules:() => mods.map(([c, w]) => ({ module_code:c, enabled:true, can_read:true, can_write:w })),
      v2_can_set_joined_at:() => ingreso,
      v2_player_profile:() => clon(b),
      v2_player_categories:() => [{ id:'c12', name:'T12' }, { id:'c14', name:'T14' }],
      v2_jersey_board:a => ({ taken:a.category === 'T14' ? [{ number:'5', name:'Oscar', playerId:'p9' }] : [{ number:'5', name:'Iñaki', playerId:'p1' }, { number:'8', name:'Leo', playerId:'p8' }], suggested:['7'] }),
      v2_player_documents:() => clon(b.documents),
      v2_player_account_statement:() => ({ canAdjust:false, player:{ id:'p1', first_name:b.player.firstName, last_name:b.player.lastName, status:'active', category:b.activeEnrollment.categoryName, jersey_number:b.player.jerseyNumber,
        guardians:b.guardians.map(g => ({ name:[g.firstName, g.lastName].filter(Boolean).join(' '), phone:g.phone, primary:g.isPrimary, relationship:g.relationship })) },
        summary:{ balance:0, credit_available:0, by_type:[] }, ledger:[], documents:b.documents.map(d => ({ type:d.type, received:d.received, received_at:d.receivedAt })), orders:[], academies:[] }),
      v2_save_player_profile:a => {
        Object.assign(b.player, { firstName:a.first_name, lastName:a.last_name, birthDate:a.birth_date, position:a.player_position, dominantFoot:a.dominant_foot, jerseyNumber:a.jersey_number, school:a.school, bloodType:a.blood_type, allergies:a.allergies,
          address:a.address, emergencyContactName:a.emergency_contact_name, emergencyContactPhone:a.emergency_contact_phone, notes:a.notes, sex:a.sex || b.player.sex, joinedAt:a.joined_at || b.player.joinedAt });
        if (a.category_id) b.activeEnrollment = { categoryId:a.category_id, categoryName:'T14' };
        return clon(b);
      },
      v2_save_player_guardian:a => {
        const ligado = a.phone.replace(/\D/g, '') === '4775550000';
        const g = b.guardians.find(x => x.id === a.guardian_id) || { id:'g' + (b.guardians.length + 7) };
        if (!b.guardians.includes(g)) b.guardians.push(g);
        const primero = b.guardians.length === 1;
        if (a.is_primary) b.guardians.forEach(x => { x.isPrimary = false; });
        Object.assign(g, { firstName:ligado ? 'Ana Ya Estaba' : a.name, lastName:null, phone:a.phone, email:a.email, relationship:a.relationship, isPrimary:a.is_primary || primero, canPickup:a.can_pickup, receivesBilling:a.receives_billing });
        return { ...clon(b), savedGuardianId:g.id, linkedExisting:ligado };
      },
      v2_remove_player_guardian:a => { b.guardians = b.guardians.filter(g => g.id !== a.guardian_id); return clon(b); },
      v2_set_player_document:a => { b.documents = b.documents.filter(d => d.type !== a.document_type).concat({ type:a.document_type, received:a.received, notes:a.notes }); return clon(b.documents); }
    };
    window.__fakeSupabase = {
      auth:{ getSession:async()=>({data:{session:{user:{id:'u1'}}}}), getUser:async()=>({data:{user:{id:'u1'}}}), onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}) },
      rpc:async(n, a) => {
        window.__llamadas.push({ n, a });
        if (/save|remove|set_player_doc/.test(n)) await new Promise(r => setTimeout(r, 40));
        const f = window.__falla[n]?.shift(); if (f) return { data:null, error:{ message:f } };
        return { data:R[n] ? R[n](a) : null, error:null };
      },
      channel:()=>({ on(){return this;}, subscribe(){return this;} }), removeChannel(){}
    };
  }, { mods, ingreso, papas, jugadores, jugador });
  await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await p.route('**/v2/supabase-client.js', r => r.fulfill({ status:200, contentType:'text/javascript', body:'export function createClient(){ return window.__fakeSupabase; }' }));
  await p.route('**/v2/photo-cache.js', r => r.fulfill({ status:200, contentType:'text/javascript',
    body:'export async function getSignedPhotoUrls(){return {};}export async function getSignedPhotoUrl(){return null;}export async function getRawSignedPhotoUrl(){return null;}export async function clearPhotoCache(){}export function forgetPhoto(){}' }));
  await p.goto(`http://127.0.0.1:${PUERTO}/v2/tanner/?id=p1#perfil`, { waitUntil:'domcontentloaded' });
  await p.waitForSelector('.tan-balance', { timeout:15000 });
  return p;
}
const llamadas = (p, n) => p.evaluate(n => window.__llamadas.filter(l => l.n === n).map(l => l.a), n);
const texto = async (p, s = '#tanPanel-perfil') => ((await p.textContent(s)) || '').replace(/\s+/g, ' ');
const hoja = async (p, sel) => { await p.click(sel); await p.waitForSelector('#pfForm'); };
const guarda = p => p.click('#pfForm .pres-primary');
const cerrada = p => p.waitForSelector('#pfSheet', { state:'hidden', timeout:5000 }).then(() => true, () => false);
const error = async p => (await p.$eval('#pfError', e => e.classList.contains('hidden') ? '' : e.textContent));
const NUEVO = '[data-pf="papa"]:not([data-papa])';

async function secciones() {
  const p = await abre();
  const t = await texto(p);
  revisa('[ver] datos, cancha, familia, salud y documentos en una pantalla', ['Colegio', 'T12', '#5', 'Laura Ruiz', 'O+', 'Cacahuate', 'Acta de nacimiento', 'Documentos · 1 de 3'].every(x => t.includes(x)), t);
  revisa('[ver] ya no manda a otra pantalla para editar', !(await p.$('#tanPanel-perfil a[href*="/jugadores/"]')));
  revisa('[ver] un apellido con HTML se ve como texto', !(await p.$('#tanPanel-perfil b b, .tan-head h1 b')));
  // Otra persona cambia la escuela mientras ésta edita la salud.
  await hoja(p, '[data-pf="salud"]');
  await p.evaluate(() => { window.__base.player.school = 'Escuela nueva'; });
  await p.selectOption('[name="blood_type"]', 'A-'); await p.fill('[name="allergies"]', ''); await guarda(p); await cerrada(p);
  const [a] = await llamadas(p, 'v2_save_player_profile');
  revisa('[salud] guarda sólo lo suyo y respeta lo demás', a.blood_type === 'A-' && a.allergies === null && a.first_name === 'Iñaki' && a.address === 'Calle 1' && a.notes === 'Nota vieja' && a.emergency_contact_phone === '+524779998877' && a.player_position === 'Mediocampista' && a.sex === 'M', a);
  revisa('[salud] no pisa lo que otra persona cambió mientras tanto', a.school === 'Escuela nueva', a.school);
  revisa('[salud] no toca papás, categoría ni fechas', a.guardian_name === null && a.category_id === null && a.joined_at === null);
  await p.waitForFunction(() => /A-/.test(document.querySelector('#tanPanel-perfil').textContent));
  revisa('[salud] se ve al momento y sigues en Perfil', /Ninguna registrada/.test(await texto(p)) && await p.isVisible('#tanPanel-perfil'));
  revisa('[foco] regresa al botón de donde salió', await p.evaluate(() => document.activeElement?.dataset?.pf) === 'salud');

  await hoja(p, '[data-pf="datos"]');
  revisa('[datos] trae lo que hay, con comillas y todo', await p.inputValue('[name="last_name"]') === 'Carpio "Kike" <b>');
  await p.fill('[name="first_name"]', '  '); await guarda(p);
  revisa('[datos] sin nombre no guarda y dice qué falta', await error(p) === 'Falta: Nombre.' && (await llamadas(p, 'v2_save_player_profile')).length === 1, await error(p));
  await p.fill('[name="first_name"]', 'Iñaki'); await p.fill('[name="birth_date"]', '2099-01-01'); await guarda(p);
  revisa('[datos] nacimiento futuro no pasa', /futura/.test(await error(p)), await error(p));
  await p.fill('[name="birth_date"]', '2014-05-11'); await p.fill('[name="joined_at"]', ''); await guarda(p);
  revisa('[datos] la fecha de ingreso no se borra', /no borrar/.test(await error(p)));
  await p.fill('[name="joined_at"]', '2025-02-01'); await guarda(p); await cerrada(p);
  const b = (await llamadas(p, 'v2_save_player_profile'))[1];
  revisa('[datos] manda sólo la fecha que cambió', b.birth_date === '2014-05-11' && b.joined_at === '2025-02-01' && b.registered_at === null && b.blood_type === 'A-', b);

  await hoja(p, '[data-pf="datos"]'); await guarda(p);
  revisa('[datos] sin cambios sólo cierra', await cerrada(p) && (await llamadas(p, 'v2_save_player_profile')).length === 2);
  await hoja(p, '[data-pf="datos"]'); await p.fill('[name="school"]', 'X'); await p.keyboard.press('Escape'); // el primero cierra la lista de escuelas
  await p.keyboard.press('Escape');
  revisa('[cerrar] con cambios avisa antes', /cambios sin guardar/.test(await error(p)) && await p.isVisible('#pfSheet'));
  await p.keyboard.press('Escape');
  revisa('[cerrar] a la segunda descarta', await cerrada(p) && (await llamadas(p, 'v2_save_player_profile')).length === 2);
  await p.close();
}

async function cancha() {
  const p = await abre();
  await hoja(p, '[data-pf="cancha"]');
  const pos = await p.$$eval('[name="player_position"] option', o => o.map(x => x.value));
  revisa('[cancha] Mediocampista es una opción más, una sola vez', await p.inputValue('[name="player_position"]') === 'Mediocampista' && pos.join() === ',Portero,Defensa,Mediocampista,Medio defensivo,Medio ofensivo,Delantero', pos.join());
  await p.fill('[name="jersey_number"]', '8'); await guarda(p); await p.waitForSelector('.dorsal-hoja');
  revisa('[número] ocupado: dice de quién es', /#8 ya es de Leo/.test(await texto(p, '.dorsal-hoja')));
  await p.keyboard.press('Escape'); await p.waitForSelector('.dorsal-hoja', { state:'detached' });
  revisa('[número] si no elige otro, no guarda y la hoja sigue abierta', /número libre/.test(await error(p)) && (await llamadas(p, 'v2_save_player_profile')).length === 0, await error(p));
  await p.fill('[name="jersey_number"]', '5'); await p.selectOption('[name="category_id"]', 'c14');
  revisa('[categoría] al cambiarla pregunta desde cuándo', await p.isVisible('[name="category_effective_date"]'));
  await guarda(p); await p.waitForSelector('.dorsal-sug'); await p.click('.dorsal-sug[data-n="7"]'); await cerrada(p);
  const [a] = await llamadas(p, 'v2_save_player_profile');
  revisa('[categoría] sube con número nuevo y fecha', a?.category_id === 'c14' && a.jersey_number === '7' && /^\d{4}-\d\d-\d\d$/.test(a.category_effective_date) && a.school === 'Colegio', a);
  await p.waitForFunction(() => /T14/.test(document.querySelector('#tanPanel-perfil').textContent));
  await p.close();
  const v = await abre({ jugador:{ status:'withdrawn' } }); await hoja(v, '[data-pf="cancha"]');
  revisa('[categoría] a uno de baja no se le cambia', await v.isDisabled('[name="category_id"]')); await v.close();
}

async function papas() {
  const p = await abre({ papas:2 });
  revisa('[familia] dice quién es principal y quién no puede recoger', /Mamá · principal/.test(await texto(p)) && /no puede recoger/.test(await texto(p)));
  await hoja(p, NUEVO);
  await guarda(p); revisa('[papá] vacío no se agrega', await error(p) === 'Falta: Nombre completo.', await error(p));
  await p.fill('[name="name"]', 'Beto Carpio'); await p.fill('[name="phone"]', '477 123'); await guarda(p);
  revisa('[papá] teléfono corto no pasa', /Te faltan 4 dígitos: son 10/.test(await error(p)) && !(await llamadas(p, 'v2_save_player_guardian')).length);
  await p.fill('[name="phone"]', '477 300 4000'); await p.fill('[name="email"]', 'no-es'); await guarda(p);
  revisa('[papá] correo mal escrito no pasa', /Correo/.test(await error(p)));
  await p.fill('[name="email"]', ''); await p.selectOption('[name="relationship"]', 'Papá');
  await p.evaluate(() => { window.__falla.v2_save_player_guardian = ['Failed to fetch']; });
  await guarda(p); await p.waitForFunction(() => /conexión/.test(document.querySelector('#pfError')?.textContent));
  revisa('[red] si se cae, lo escrito sigue ahí', await p.inputValue('[name="name"]') === 'Beto Carpio' && await p.isEnabled('#pfForm .pres-primary'));
  await p.evaluate(() => { const b = document.querySelector('#pfForm .pres-primary'); b.click(); b.click(); }); await cerrada(p);
  const g = await llamadas(p, 'v2_save_player_guardian');
  revisa('[papá] doble toque lo agrega una vez, sin quitar al principal', g.length === 2 && g[1].guardian_id === null && g[1].is_primary === false && g[1].relationship === 'Papá' && g[1].can_pickup === true && g[1].receives_billing === false, g);
  await p.waitForFunction(() => /Beto Carpio/.test(document.querySelector('#tanPanel-perfil').textContent));

  await hoja(p, NUEVO); await p.fill('[name="name"]', 'Otra'); await p.fill('[name="phone"]', '4775550000'); await guarda(p); await cerrada(p);
  revisa('[papá] si el teléfono ya era del club, avisa a quién se ligó', /se ligó a Ana Ya Estaba/.test(await texto(p, '#presToast')));
  await p.waitForSelector('[data-papa="g1"]');
  await hoja(p, '[data-papa="g1"]');
  revisa('[papá] al principal no se le quita lo principal desde aquí', !(await p.$('[name="is_primary"]')) && await p.inputValue('[name="phone"]') === '477 123 4567');
  await p.uncheck('[name="receives_billing"]'); await guarda(p); await cerrada(p);
  const e = (await llamadas(p, 'v2_save_player_guardian')).at(-1);
  revisa('[papá] editar conserva lo demás', e.guardian_id === 'g1' && e.name === 'Laura Ruiz' && e.is_primary === true && e.receives_billing === false && e.email === 'l@x.mx', e);
  await p.waitForSelector('[data-papa="g2"]'); await hoja(p, '[data-papa="g2"]');
  revisa('[papá] "guardian" heredado se lee Tutor', await p.inputValue('[name="relationship"]') === 'Tutor');
  await p.click('[data-pf-cerrar]');
  await hoja(p, '[data-pf="quitar"][data-papa="g2"]');
  revisa('[quitar] a la vista, y pide confirmar', !(await llamadas(p, 'v2_remove_player_guardian')).length && /Quitar a Pedro Carpio/.test(await texto(p, '#pfBody')) && !(await p.$('[name="principal"]')));
  if (process.env.FOTO) await p.screenshot({ path:process.env.FOTO + '-hoja.png' });
  await p.evaluate(() => { const b = document.querySelector('#pfForm .pres-primary'); b.click(); b.click(); }); await cerrada(p);
  await p.waitForFunction(() => !/Pedro Carpio/.test(document.querySelector('#tanPanel-perfil').textContent));
  revisa('[quitar] sólo a ése', (await llamadas(p, 'v2_remove_player_guardian')).map(x => x.guardian_id).join() === 'g2' && /Laura Ruiz/.test(await texto(p)));
  await p.close();

  // Quitar al principal: se elige quién queda y se nombra antes de quitar.
  const t = await abre({ papas:2 });
  if (process.env.FOTO) { await t.locator('.tan-contacto').first().scrollIntoViewIfNeeded(); await t.screenshot({ path:process.env.FOTO + '-fila.png' }); }
  revisa('[quitar] no se sale del celular', await t.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await hoja(t, '[data-papa="g1"]'); await t.click('[data-pf-ir="quitar"]'); await t.waitForSelector('[name="principal"]');
  await t.evaluate(() => { window.__falla.v2_remove_player_guardian = ['Failed to fetch']; });
  await guarda(t); await t.waitForFunction(() => /conexión/.test(document.querySelector('#pfError')?.textContent));
  await guarda(t); await cerrada(t);
  const n = (await llamadas(t, 'v2_save_player_guardian')).at(-1), q = (await llamadas(t, 'v2_remove_player_guardian')).at(-1);
  revisa('[quitar] al principal lo releva otro, con la cobranza y sin perder lo suyo', n.guardian_id === 'g2' && n.is_primary === true && n.receives_billing === true && n.can_pickup === false && n.name === 'Pedro Carpio' && q.guardian_id === 'g1', [n, q]);
  await t.waitForFunction(() => !/Laura Ruiz/.test(document.querySelector('#tanPanel-perfil').textContent) && /Pedro Carpio/.test(document.querySelector('#tanPanel-perfil').textContent));
  revisa('[quitar] al único contacto no se le ofrece', !(await t.$('[data-pf="quitar"]'))); await hoja(t, '[data-papa="g2"]');
  revisa('[quitar] y dice por qué', /primero agrega a otro/.test(await texto(t, '#pfBody')) && !(await t.$('[data-pf-ir="quitar"]'))); await t.close();

  const s = await abre({ papas:0 });
  revisa('[papá] sin contactos invita a agregar', /Agregar papá o mamá/.test(await texto(s)));
  await hoja(s, NUEVO);
  revisa('[papá] el primero recibe la cobranza', await s.isChecked('[name="receives_billing"]') && !(await s.$('[name="is_primary"]'))); await s.close();
}

async function documentos() {
  const p = await abre();
  await hoja(p, '[data-doc="curp"]');
  revisa('[documentos] trae su nota', await p.inputValue('[name="notes"]') === 'Copia'); await p.click('[data-pf-cerrar]');
  await hoja(p, '[data-doc="birth_certificate"]'); await p.check('[name="received"]'); await guarda(p); await cerrada(p);
  const [a] = await llamadas(p, 'v2_set_player_document');
  revisa('[documentos] se marca entregado', a.document_type === 'birth_certificate' && a.received === true);
  await p.waitForFunction(() => /2 de 3/.test(document.querySelector('#tanPanel-perfil').textContent)); await p.close();
}

async function permisos() {
  const abiertos = p => p.$$eval('[data-pf]', b => [...new Set(b.map(x => x.dataset.pf))].join());
  const d = await abre({ mods:[['players', true]] });
  revisa('[permisos] sin familia sólo edita la cancha', await abiertos(d) === 'foto,cancha,permisos', await abiertos(d)); await d.close();
  const l = await abre({ mods:[['players', false]] });
  revisa('[permisos] de lectura no edita nada: la foto sólo se ve', await abiertos(l) === 'foto' && /Laura Ruiz/.test(await texto(l))); await l.close();
  const c = await abre({ jugadores:false });
  revisa('[permisos] sin Jugadores ve el contacto pero no el expediente', await abiertos(c) === '' && /Laura Ruiz/.test(await texto(c)) && !/Cacahuate/.test(await texto(c))); await c.close();
  const o = await abre({ ingreso:false }); await hoja(o, '[data-pf="datos"]');
  revisa('[permisos] las fechas de ingreso sólo a Presidencia', !(await o.$('[name="joined_at"]')));
  await o.fill('[name="school"]', 'Y'); await o.evaluate(() => { window.__falla.v2_save_player_profile = ['Not authorized']; }); await guarda(o);
  await o.waitForFunction(() => /permiso/.test(document.querySelector('#pfError')?.textContent));
  revisa('[permisos] si la base lo niega, se dice claro', true); await o.close();
}

async function diseno() {
  for (const ancho of [360, 390, 820, 1440]) {
    const p = await abre({ ancho, papas:2 });
    const mide = () => p.evaluate(() => {
      const vis = s => [...document.querySelectorAll(s)].filter(e => e.offsetParent);
      const hoja = document.querySelector('#pfSheet:not(.hidden)');
      return { ancho:document.documentElement.scrollWidth - innerWidth, chicos:vis('.tan-editar,button.tan-fila,#pfSheet button,#pfSheet input:not([type=checkbox]):not(.fn-real),#pfSheet select').filter(e => e.getBoundingClientRect().height < (e.matches('.tan-pill') ? 34 : 44)).map(e => e.outerHTML.slice(0, 90)),
        encimados:vis('.tan-contacto').filter(f => { const t = f.querySelector('.tan-fila-txt').getBoundingClientRect(), a = f.querySelector('.tan-contacto-acciones').getBoundingClientRect(); return t.width < 90 || a.right > f.getBoundingClientRect().right + 1 || (t.right > a.left + 1 && t.bottom > a.top + 1); }).length,
        hoja:hoja ? hoja.scrollWidth - hoja.clientWidth : 0 };
    });
    const r = await mide(); revisa(`[diseño ${ancho}] nada se sale, se encima ni queda chico`, r.ancho <= 0 && !r.chicos.length && !r.encimados, r);
    if (process.env.FOTOS) await p.screenshot({ path:`${process.env.FOTOS}/perfil-${ancho}.png`, fullPage:true });
    for (const s of ['[data-pf="datos"]', '[data-pf="cancha"]', NUEVO]) {
      await hoja(p, s); const h = await mide();
      revisa(`[diseño ${ancho}] la hoja ${s} cabe`, h.hoja <= 0 && !h.chicos.length, h);
      if (process.env.FOTOS && ancho === 390) await p.screenshot({ path:`${process.env.FOTOS}/hoja-${s === NUEVO ? 'papa' : s.slice(10, 15)}.png` });
      await p.click('[data-pf-cerrar]'); await cerrada(p);
    }
    await p.close();
  }
}

await Promise.all([secciones(), cancha(), papas(), documentos(), permisos(), diseno()].map(x => x.catch(e => errores.push(e.stack.split('\n').slice(0, 9).join(' ')))));
await nav.close(); srv.close();
const mal = revisiones.filter(r => !r.ok);
mal.forEach(r => console.error(` - ${r.n}${r.d ? ' :: ' + r.d : ''}`)); errores.forEach(e => console.error('   error: ' + e));
if (mal.length || errores.length) { console.error(`Perfil del Tanner humo FAILED · ${mal.length} de ${revisiones.length}, ${errores.length} errores`); process.exit(1); }
console.log(`Perfil del Tanner humo OK · ${revisiones.length} revisiones: editar datos, cancha, salud, papás y documentos en la misma pantalla`);
