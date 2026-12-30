/* MENÚ POR SECCIONES (21/10/2026).
 *
 * Presidencia: "dale con todo ... simplificar cosas estilo Apple". El menú
 * pasó de ~29 entradas a secciones; cada pantalla vive dentro de la suya.
 *
 * Esta prueba monta el shell REAL (shell.js) con un Supabase falso y revisa:
 *   1. Presidencia ve sólo secciones arriba: Inicio, Jugadores,
 *      Partidos, Formación, Fichajes, Staff, Taquilla, Finanzas, Tienda,
 *      Utilería, Administración.
 *   2. Estando en Asistencia, Jugadores queda marcada y debajo salen sus
 *      pantallas (Asistencia, Becas); las de otras secciones no.
 *   3. Arriba de la pantalla salen las pestañas de la sección, con la actual
 *      marcada.
 *   4. Quien no ve la sección conserva su pantalla suelta (Formador con
 *      Asistencia sin Jugadores; Taquilla sin Finanzas conserva Dinero).
 *   5. Una sección de una sola pantalla no pinta pestañas.
 *   6. La Tienda trae sus propias pestañas: no se duplican.
 *   7. Menú por rol (19/11/2026): arriba lo del rol, en su orden; lo demás en
 *      "Más", cerrado, que se abre solo si estás en una de sus pantallas y
 *      recuerda si la persona lo dejó abierto. Con 7 o menos, sin "Más".
 */
import { chromium } from 'playwright-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';

const RAIZ = path.resolve(new URL('..', import.meta.url).pathname);
const T = { '.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json' };
const PAGINA = (active, extra = '') => `<!doctype html><html lang="es-MX"><head><meta charset="utf-8"></head><body>
<nav id="sidebarNav"></nav><main class="tos-content">${extra}<h1>Pantalla</h1></main>
<script type="module">
  import { renderShell } from '/v2/shell.js';
  renderShell({ ctx: window.__ctx, navigation: window.__nav, active: ${JSON.stringify(active)}, title: 'x' });
  window.__listo = true;
</script></body></html>`;
const srv = http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x');
  if (u.pathname === '/prueba.html') { r.writeHead(200, { 'content-type':'text/html' }); r.end(PAGINA(u.searchParams.get('active'), u.searchParams.get('tienda') ? '<nav class="tienda-tabs"></nav>' : '')); return; }
  let p = decodeURIComponent(u.pathname); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(RAIZ, p);
  if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end('no'); return; }
  r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' });
  r.end(fs.readFileSync(f));
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;

const mods = list => list.map(c => ({ module_code:c, enabled:true, can_read:true, can_write:true }));
const TODO = mods(['direccion','club','finanzas','taquilla','contabilidad','jugadores','asistencia','partidos','calendario','centro_tanner',
  'academias','formacion','prospectos','scouting','cursosVerano','tienda','catalogo','utileria','estacionamiento','patrocinadores','usuarios','admin','qa','encuestas','metricas','ideas']);
const ROLES = {
  Presidencia:{ ctx:{ organization_id:'o1', organization_slug:'tannery-city-fc', role:'Presidencia', is_owner:true, display_name:'Mich' }, nav:TODO },
  Formadores:{ ctx:{ organization_id:'o1', organization_slug:'tannery-city-fc', role:'Formadores', display_name:'Profe' }, nav:mods(['asistencia','partidos']) },
  // El Formador real: lo que hoy le da su rol (revisado en Usuarios, 19/11/2026).
  ProfeAcademia:{ ctx:{ organization_id:'o1', organization_slug:'tannery-city-fc', role:'Academia', display_name:'Profe' }, nav:[...mods(['asistencia','calendario']), { module_code:'academias', enabled:true, can_read:true, can_write:false }] },
  Profe:{ ctx:{ organization_id:'o1', organization_slug:'tannery-city-fc', role:'Formadores', display_name:'Profe' }, nav:mods(['club','jugadores','asistencia','callups','calendario','academias','scouting','formacion','utileria','centro_tanner']) },
  Marketing:{ ctx:{ organization_id:'o1', organization_slug:'tannery-city-fc', role:'Marketing', display_name:'Mkt' }, nav:mods(['patrocinadores','metricas','ideas','calendario','catalogo','tienda','centro_tanner']) },
  SoloMetricas:{ ctx:{ organization_id:'o1', organization_slug:'tannery-city-fc', role:'Operaciones', display_name:'Zul' }, nav:mods(['metricas','tienda']) },
  SoloIdeas:{ ctx:{ organization_id:'o1', organization_slug:'tannery-city-fc', role:'Dirección deportiva', display_name:'Dir' }, nav:mods(['asistencia','ideas']) },
  // Club demo de Mi Club FC (30/12/2026): lo de la casa (Marketing, Crecer, Beneficios) no sale.
  DemoPresidencia:{ ctx:{ organization_id:'o9', organization_slug:'demo-halcones', role:'Presidencia', is_owner:true, display_name:'Demo' }, nav:TODO },
  Taquilla:{ ctx:{ organization_id:'o1', organization_slug:'tannery-city-fc', role:'Taquilla', display_name:'iPad' }, nav:mods(['taquilla','finanzas','contabilidad','estacionamiento']) }
};
const FAKE = `export function createClient(){return{auth:{getSession:async()=>({data:{session:null}}),onAuthStateChange(){return{data:{subscription:{unsubscribe(){}}}}},signOut:async()=>({})},
  rpc:async()=>({data:null,error:null}),from(){const q={select(){return q},eq(){return q},order(){return q},limit(){return q},then(r){r({data:[],error:null})}};return q},
  channel(){const c={on(){return c},subscribe(){return c}};return c},removeChannel(){},storage:{from(){return{createSignedUrls:async()=>({data:[]})}}}}}`;

const browser = await chromium.launch({ executablePath:process.env.CHROME_PATH||'/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args:['--no-sandbox'] });
let fallos = 0, corridas = 0;
const revisa = (n, ok, d) => { corridas++; if (!ok) { fallos++; console.error(` - ${n}${d ? `\n   ${d}` : ''}`); } };

async function menu(rol, active, opts = '', { masRecordado = null } = {}) {
  const pg = await browser.newPage();
  if (masRecordado != null) await pg.addInitScript(v => { try { localStorage.setItem('tos:nav-mas', v); } catch {} }, masRecordado);
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await pg.route('**/v2/supabase-client.js', r => r.fulfill({ status:200, contentType:'text/javascript', body:FAKE }));
  await pg.addInitScript(([c, n]) => { window.__ctx = c; window.__nav = n; }, [ROLES[rol].ctx, ROLES[rol].nav]);
  await pg.goto(`${BASE}/prueba.html?active=${active}${opts}`, { waitUntil:'domcontentloaded' });
  await pg.waitForFunction(() => window.__listo, null, { timeout:8000 }).catch(() => {});
  const r = await pg.evaluate(() => ({
    arriba: [...document.querySelectorAll('#sidebarNav a.tos-nav-item:not(.tos-nav-sub),#sidebarNav .tos-nav-grupo>summary')].filter(a => a.matches('summary') || !a.closest('.tos-nav-grupo')).map(a => (a.matches('summary') ? a.children[1] : a).textContent.trim()),
    principal: [...document.querySelectorAll('#sidebarNav .tos-nav-section-principal a.tos-nav-item:not(.tos-nav-sub),#sidebarNav .tos-nav-section-principal .tos-nav-grupo>summary')].filter(a => a.matches('summary') || !a.closest('.tos-nav-grupo')).map(a => (a.matches('summary') ? a.children[1] : a).textContent.trim()),
    mas: [...document.querySelectorAll('#sidebarNav .tos-nav-mas a.tos-nav-item:not(.tos-nav-sub)')].map(a => a.textContent.trim()),
    hayMas: !!document.querySelector('#sidebarNav .tos-nav-mas'),
    masAbierto: !!document.querySelector('#sidebarNav .tos-nav-mas')?.open,
    masCuenta: document.querySelector('#sidebarNav .tos-nav-mas>summary small')?.textContent.trim() || null,
    masAlto: document.querySelector('#sidebarNav .tos-nav-mas>summary')?.getBoundingClientRect().height || 0,
    sub: [...document.querySelectorAll('#sidebarNav .tos-nav-sub')].filter(a => !a.closest('.tos-nav-grupo')).map(a => a.textContent.trim()),
    marketing: [...document.querySelectorAll('#sidebarNav .tos-nav-grupo a.tos-nav-item')].map(a => a.textContent.trim()),
    marketingBoton: document.querySelector('#sidebarNav .tos-nav-grupo>summary')?.textContent.trim() || null,
    marketingAbierto: !!document.querySelector('#sidebarNav .tos-nav-grupo')?.open,
    activa: [...document.querySelectorAll('#sidebarNav .tos-nav-item.active')].map(a => a.textContent.trim()),
    tabs: [...document.querySelectorAll('#tosSeccion a')].map(a => a.textContent.trim()),
    actual: document.querySelector('#tosSeccion a[aria-current="page"]')?.textContent.trim() || null,
    encendidas: [...document.querySelectorAll('#tosSeccion a[aria-current="page"]')].map(a => a.textContent.trim()).join()
  }));
  await pg.close();
  return { ...r, errs };
}

{
  const m = await menu('DemoPresidencia', 'asistencia');
  const todo = [...m.arriba, ...m.mas, ...m.marketing, m.marketingBoton || ''].join('|');
  revisa('[otro club] no ve lo de la casa (Cómo vamos, Crecer, Beneficios, Planificación)', !/Cómo vamos|Crecer|Beneficios|Planificación/.test(todo), todo);
  revisa('[otro club] pero sí Patrocinadores y Encuestas de su paquete', /Patrocinadores/.test(todo) && /Encuestas/.test(todo), todo);
  revisa('[otro club] sin errores', !m.errs.length, m.errs.join());
}

{
  const m = await menu('Presidencia', 'asistencia');
  // Marketing (22/10/2026): Patrocinadores e Ideas tienen su sección.
  // Métricas en una hoja (26/11/2026): Métricas sube a los 7 de arriba y
  // Finanzas se va del menú (todo lo suyo vive en Métricas); Contabilidad,
  // que vivía dentro de Finanzas, queda sola en "Más".
  // Calendario (30/11/2026): "que exista el calendario en esta barra".
  // Dinero (18/12/2026): todo el dinero en una pantalla, arriba junto a
  // Taquilla; Contabilidad vive dentro de Dinero (sale como su pestaña).
  const principal = ['Inicio','Jugadores','Taquilla','Tienda','Fichajes','Dinero','Calendario','Marketing','Mensajes'];
  const mas = ['Partidos','Formación','Staff','Utilería','Administración'];
  revisa('1. Presidencia: arriba sólo sus 9 (con Calendario, Dinero y Marketing), en el orden de lo que más usa', JSON.stringify(m.principal) === JSON.stringify(principal), JSON.stringify(m.principal));
  revisa('7. lo demás vive en "Más" (no se pierde nada: 14 en total; Ideas, Patrocinadores, Métricas y Encuestas viven en Marketing)', JSON.stringify(m.mas) === JSON.stringify(mas) && m.arriba.length === 14 && m.masCuenta === '5', JSON.stringify(m));
  revisa('7. estando en Asistencia (arriba), "Más" sigue cerrado', m.masAbierto === false);
  revisa('7. "Más" mide lo que un dedo', m.masAlto >= 44, String(m.masAlto));
  revisa('2. en Asistencia, Jugadores queda marcada', m.activa.includes('Jugadores') && m.activa.includes('Asistencia'), JSON.stringify(m.activa));
  revisa('2. y debajo sólo sus pantallas', JSON.stringify(m.sub) === '["Asistencia","Becas"]', JSON.stringify(m.sub));
  revisa('3. pestañas de la sección arriba', JSON.stringify(m.tabs) === '["Jugadores","Asistencia","Becas"]' && m.actual === 'Asistencia', JSON.stringify(m));
  revisa('sin errores', !m.errs.length, m.errs.join(' | '));
}
{
  const m = await menu('Presidencia', 'inicio');
  // 24/12/2026: Encuestas se fue a Marketing.
  revisa('Inicio: Resumen, Club, Dirección y Cumpleaños', JSON.stringify(m.tabs) === '["Resumen","Club","Dirección","Cumpleaños"]' && m.actual === 'Resumen', JSON.stringify(m.tabs));
  revisa('Marketing es un botón que se abre, cerrado si no estás ahí', /^Marketing/.test(m.marketingBoton || '') && m.marketingAbierto === false, JSON.stringify([m.marketingBoton, m.marketingAbierto]));
  revisa('y al abrirlo trae Cómo vamos, Crecer, Planificación anual, Beneficios, Ideas, Patrocinadores, Métricas y Encuestas', JSON.stringify(m.marketing) === '["Cómo vamos","Crecer","Planificación anual","Beneficios","Ideas","Patrocinadores","Métricas","Encuestas"]', JSON.stringify(m.marketing));
  const s = await menu('Presidencia', 'scouting');
  revisa('Fichajes trae Scouting y Visorías', JSON.stringify(s.tabs) === '["Fichajes","Scouting","Visorías"]' && s.actual === 'Scouting' && s.activa.includes('Fichajes'), JSON.stringify(s));
  const pa = await menu('Presidencia', 'calendario');
  revisa('7. Calendario va arriba en la barra: estando ahí, "Más" sigue cerrado y Calendario queda marcado', !pa.masAbierto && pa.principal.includes('Calendario') && pa.activa.includes('Calendario'), JSON.stringify(pa));
  const re = await menu('Presidencia', 'taquilla', '', { masRecordado:'1' });
  revisa('7. si la persona dejó "Más" abierto, se queda abierto', re.masAbierto === true);
  // 24/12/2026: "es entrar al área de marketing y ahí tiene patrocinadores, ideas y así".
  const mk = await menu('Presidencia', 'metricas');
  const ORDEN = '["Cómo vamos","Crecer","Planificación anual","Beneficios","Ideas","Patrocinadores","Métricas","Encuestas"]';
  revisa('Marketing trae Cómo vamos, Crecer, Planificación anual, Beneficios, Ideas, Patrocinadores, Métricas y Encuestas', JSON.stringify(mk.tabs) === ORDEN && mk.actual === 'Métricas' && !mk.masAbierto, JSON.stringify(mk));
  revisa('estando en Métricas, el botón Marketing ya viene abierto y sólo ella marcada', mk.marketingAbierto === true && JSON.stringify(mk.activa) === '["Métricas"]', JSON.stringify(mk.activa));
  const en = await menu('Presidencia', 'encuestas');
  revisa('Encuestas vive en Marketing: abre el botón y marca su pestaña', en.marketingAbierto === true && en.actual === 'Encuestas', JSON.stringify([en.marketingAbierto, en.tabs, en.actual]));
  const ma = await menu('Marketing', 'patrocinadores');
  revisa('el rol Marketing entra por Marketing, no por Patrocinadores', /^Marketing/.test(ma.marketingBoton || '') && !ma.arriba.includes('Patrocinadores') && JSON.stringify(ma.tabs) === '["Cómo vamos","Crecer","Planificación anual","Beneficios","Ideas","Patrocinadores","Métricas"]', JSON.stringify(ma));
  const sm = await menu('SoloMetricas', 'inicio');
  revisa('con Métricas y sin Patrocinadores: sale suelta en el menú', sm.arriba.includes('Métricas') && !sm.arriba.includes('Ideas') && !sm.arriba.includes('Marketing'), JSON.stringify(sm.arriba));
  const si = await menu('SoloIdeas', 'ideas');
  // Desde Planificación anual (29/12/2026) quien escribe Ideas también planea el
  // año (private.can_plan_year), así que ya son dos puertas: van juntas en Marketing.
  revisa('con Ideas y sin Patrocinadores: Ideas y Planificación anual juntas en Marketing', si.arriba.includes('Marketing') && !si.arriba.includes('Patrocinadores') && !si.arriba.includes('Métricas'), JSON.stringify(si.arriba));
  const st = await menu('Presidencia', 'candidatos');
  revisa('Staff trae Candidatos', JSON.stringify(st.tabs) === '["Staff","Candidatos"]', JSON.stringify(st.tabs));
  const ad = await menu('Presidencia', 'usuarios');
  // h141: Cambios y QA se fueron al Cuarto de máquinas de la Oficina del club.
  revisa('Administración trae Usuarios y Familias en el portal (sin Cambios ni QA)', JSON.stringify(ad.tabs) === '["Administración","Usuarios","Familias en el portal"]', JSON.stringify(ad.tabs));
  const qa = await menu('Presidencia', 'qa');
  revisa('estando en QA, su pestaña sí sale y queda marcada', qa.tabs.includes('QA') && qa.actual === 'QA' && !qa.tabs.includes('Cambios'), JSON.stringify(qa));
}
{
  const m = await menu('Formadores', 'asistencia');
  revisa('4. el Formador sin Jugadores conserva Asistencia suelta', m.arriba.includes('Asistencia') && m.arriba.includes('Partidos') && !m.arriba.includes('Jugadores'), JSON.stringify(m.arriba));
  revisa('5. sección de una pantalla: sin pestañas', m.tabs.length === 0, JSON.stringify(m.tabs));
  revisa('7. con 7 o menos entradas no hay "Más"', !m.hayMas);
  // 24/12/2026: Academias le estorba a quien administra; el profesor de academia (sólo lectura) la conserva.
  const al = await menu('ProfeAcademia', 'asistencia');
  revisa('9. y Pasar lista va justo después de Inicio', al.arriba[1] === 'Pasar lista', JSON.stringify(al.arriba));
  revisa('8. el profesor de academia conserva su entrada a pasar lista', al.arriba.includes('Pasar lista') && !al.arriba.includes('Asistencia'), JSON.stringify(al.arriba));
  const jf = await menu('Presidencia', 'centro_tanner');
  revisa('8. Presidencia ya no ve Academias en Formación', jf.tabs.includes('Centro Tanner') && !jf.tabs.includes('Academias') && !jf.arriba.includes('Academias'), JSON.stringify(jf));
  const pr = await menu('Profe', 'asistencia');
  revisa('7. el Formador real: arriba Inicio, Asistencia, Calendario, Formación, Partidos, Jugadores, Mensajes', JSON.stringify(pr.principal) === '["Inicio","Asistencia","Calendario","Formación","Partidos","Jugadores","Mensajes"]', JSON.stringify(pr.principal));
  revisa('7. y en "Más" Staff, Scouting, Visorías y Utilería', JSON.stringify(pr.mas) === '["Staff","Scouting","Visorías","Utilería"]', JSON.stringify(pr.mas));
  const pas = await menu('Profe', 'asistencia');
  revisa('9. pasando lista, el Formador ve marcada sólo Asistencia y no repetida en Jugadores', JSON.stringify(pas.activa) === '["Asistencia"]' && !pas.sub.includes('Asistencia'), JSON.stringify([pas.activa, pas.sub]));
  revisa('7. sin errores (Formador)', !pr.errs.length, pr.errs.join(' | '));
  const t = await menu('Taquilla', 'taquilla');
  revisa('4. Taquilla sin Finanzas conserva el dinero (Dinero, con Contabilidad dentro)', t.arriba.includes('Dinero') && !t.arriba.includes('Finanzas'), JSON.stringify(t.arriba));
  revisa('9. Taquilla: su caja va justo después de Inicio y Mensajes al final de lo suyo', t.arriba[1] === 'Taquilla' && t.arriba.indexOf('Mensajes') > 1, JSON.stringify(t.arriba));
  revisa('4. y Estacionamiento sale debajo de Taquilla', JSON.stringify(t.sub) === '["Estacionamiento"]', JSON.stringify(t.sub));
}
{
  // 29/12/2026: en Tienda salían encendidas Tienda y Catálogo a la vez.
  const t = await menu('Presidencia', 'tienda'), c = await menu('Presidencia', 'catalogo');
  revisa('En Tienda sólo se enciende Tienda', t.encendidas === 'Tienda', t.encendidas);
  revisa('En Catálogo sólo se enciende Catálogo', c.encendidas === 'Catálogo', c.encendidas);
}
{
  const m = await menu('Presidencia', 'catalogo', '&tienda=1');
  revisa('6. la Tienda no duplica pestañas', m.tabs.length === 0 && m.activa.includes('Tienda'), JSON.stringify(m));
}

await browser.close(); srv.close();
console.log(fallos ? `Menú por secciones FAILED · ${fallos} de ${corridas}` : `Menú por secciones OK · ${corridas} revisiones: menú por rol con "Más", secciones, sus pantallas debajo y pestañas`);
process.exit(fallos ? 1 : 0);
