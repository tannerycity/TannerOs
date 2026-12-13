// Tanner LIVE en Chromium (23/11/2026): las dos pantallas, de verdad.
//
// Sólo se sustituye el cliente de Supabase (igual que qa-humo-navegador). Lo
// demás —shell, app.js, reproductor, CSS— es el código real. Comprueba lo que
// "no revienta" no prueba:
//   1. El reproductor no arranca solo, va sin audio y sin descarga.
//   2. Sin gateway, el administrador puede ver una SEÑAL DE PRUEBA rotulada, y
//      el sello nunca dice "En vivo".
//   3. La familia sin gateway ve "Cámara aún no conectada": jamás la prueba.
//   4. La familia que no ha aceptado las reglas ve las reglas, no el video.
//   5. A 390 px (iPhone) no hay scroll horizontal.
//   6. El panel no acepta una IP pública ni contraseñas en las notas, y no
//      llama a la base cuando el formulario es inválido.
//   7. Pausar todo pide motivo y llama a v2_live_pausa.
//   8. Un motivo del servidor (fuera de horario) se dice en palabras del club.
//
// Uso:  npm i playwright-core   &&   node scripts/qa-humo-live.mjs
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const T = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.woff2': 'font/woff2' };
const STUB = `
const _u={id:'u-1',email:'qa@example.com',app_metadata:{},user_metadata:{}};
export const createClient=()=>({
  auth:{getUser:async()=>({data:{user:_u},error:null}),getSession:async()=>({data:{session:{user:_u,access_token:'x'}},error:null}),
    onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),refreshSession:async()=>({data:{session:null},error:null}),signOut:async()=>({error:null})},
  functions:{invoke:async()=>({data:{ok:true},error:null})},
  storage:{from:()=>({createSignedUrl:async()=>({data:{signedUrl:''},error:null}),createSignedUrls:async()=>({data:[],error:null}),list:async()=>({data:[],error:null})})},
  from:()=>({select:()=>({eq:async()=>({data:[],error:null})})}),
  rpc:async(name,params)=>{window.__rpc.push({name,params});const f=window.__fixtures[name];
    if(f===undefined)return {data:null,error:null};return {data:typeof f==='function'?f(params):f,error:null};},
});`;
const s = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  if (u === '/v2/supabase-client.js') { r.writeHead(200, { 'Content-Type': 'text/javascript' }); r.end(STUB); return; }
  let f = path.join(ROOT, u === '/' ? 'index.html' : u);
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'text/plain' }); fs.createReadStream(f).pipe(r);
});
await new Promise(r => s.listen(0, r));
const BASE = 'http://localhost:' + s.address().port;

const NAV = ['inicio', 'live', 'jugadores'].map((c, i) => ({ module_code: c, module_name: c, can_read: true, can_write: true, enabled: true, customized: false, sort_order: i }));
const CAM = { id: 'cam-1', nombre: 'Cancha 1', cancha: 'Cancha 1', motivo: 'ok', estado: 'sin_configurar', horario: [{ dia: 2, de: '17:00', a: '19:00' }] };
const PANEL = {
  ajustes: { pausado: false, gateway: null, ticket_seg: 120, sesion_min: 90, terminos_version: 1 }, presidencia: true,
  grabadores: [{ id: 'rec-1', nombre: 'Grabador del parque', tipo: 'desconocido', puerto: 554, codec: 'desconocido', substream: null, conectividad: 'sin_verificar' }],
  camaras: [{ id: 'cam-1', grabador: 'rec-1', nombre: 'Cancha 1', cancha: 'Cancha 1', perfil: 'sub', activa: false, sensible: false, categorias: ['T10'], roles: [], horario: [], estado: 'sin_configurar', viendo: 0 }],
  bloqueos: [], diagnosticos: [], categorias: ['T10', 'T12'], roles: ['Formadores', 'Presidencia']
};
const staff = (extra = {}) => ({
  v2_my_context: [{ user_id: 'u-1', display_name: 'QA', organization_id: 'org-1', organization_name: 'Club QA', organization_slug: 'club-qa', role: 'Presidencia', is_owner: true }],
  v2_my_navigation: NAV, v2_my_modules: [], v2_search_index: [], v2_club_config: { name: 'Club QA', slug: 'club-qa' }, v2_organization_settings: {},
  v2_live_mis_camaras: { pausado: false, terminos: { version: 1, aceptados: true }, camaras: [CAM] },
  v2_live_panel: PANEL, v2_live_ticket: { ok: false, motivo: 'sin_gateway' }, v2_live_pausa: { ok: true, sesiones_cortadas: 2 }, ...extra
});

const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args: ['--no-sandbox'] });
let fallos = 0, n = 0;
const revisa = (t, ok, d = '') => { n++; if (!ok) { fallos++; console.log(`✗ ${t}${d ? ` · ${d}` : ''}`); } else console.log(`✓ ${t}`); };

async function abre(ruta, fixtures, viewport = { width: 1280, height: 900 }) {
  const p = await b.newPage({ viewport });
  const errs = [];
  p.on('pageerror', e => errs.push(String(e).split('\n')[0]));
  await p.addInitScript(f => { window.__rpc = []; window.__fixtures = f; }, fixtures);
  // Nada sale a internet (YouTube incluido): sólo el servidor de la prueba.
  await p.context().route(u => !u.href.startsWith(BASE), r => r.abort());
  await p.goto(BASE + ruta, { waitUntil: 'networkidle', timeout: 20000 });
  await p.waitForTimeout(500);
  return { p, errs };
}
const rpcs = p => p.evaluate(() => window.__rpc.map(x => x.name));
const sello = p => p.locator('.live-sello span').textContent();

// 1-2. Staff (administrador): reproductor y señal de prueba.
{
  const { p, errs } = await abre('/v2/live/', staff());
  revisa('staff: la pantalla abre sin errores', !errs.length, errs.join(' | '));
  const v = await p.evaluate(() => { const v = document.querySelector('.live-video video'); return v && { autoplay: v.autoplay || v.hasAttribute('autoplay'), muted: v.muted, pip: v.hasAttribute('disablepictureinpicture'), cl: v.getAttribute('controlslist') || '', paused: v.paused, src: v.currentSrc || '' }; });
  revisa('el video no arranca solo', v && !v.autoplay && v.paused && !v.src, JSON.stringify(v));
  revisa('el video va sin audio, sin descarga y sin imagen en imagen', v && v.muted && v.pip && /nodownload/.test(v.cl), JSON.stringify(v));
  revisa('al abrir no se pidió ningún ticket', !(await rpcs(p)).includes('v2_live_ticket'));
  revisa('el sello no dice "En vivo" al abrir', !/en vivo/i.test(await sello(p)));
  await p.click('.live-play');
  await p.waitForSelector('.tosdlg', { timeout: 5000 });
  revisa('sin gateway, al administrador se le ofrece la señal de prueba', /señal de prueba/i.test(await p.locator('.tosdlg').textContent()));
  await p.click('.tosdlg-ok');
  await p.waitForTimeout(400);
  const est = await p.locator('.live-video').getAttribute('data-estado');
  revisa('la señal de prueba se rotula como prueba', est === 'prueba' && /prueba/i.test(await sello(p)), `${est} / ${await sello(p)}`);
  revisa('la señal de prueba nunca dice "En vivo"', !/en vivo/i.test(await sello(p)));
  revisa('se pidió ticket sólo al tocar reproducir', (await rpcs(p)).filter(x => x === 'v2_live_ticket').length === 1);
  await p.click('.live-play');
  revisa('pausar la prueba deja el reproductor en pausa', await p.locator('.live-video').getAttribute('data-estado') === 'pausado');

  // 6. Panel: validación antes de llamar a la base.
  await p.click('[data-ir="ajustes"]');
  await p.click('[data-ir="camaras"]');
  await p.click('[data-nueva="grabador"]');
  await p.fill('[data-form="grabador"] [name=nombre]', 'Grabador QA');
  await p.fill('[data-form="grabador"] [name=ip]', '8.8.8.8');
  await p.fill('[data-form="grabador"] [name=notas]', 'rtsp://admin:1234@192.168.1.10');
  await p.click('[data-form="grabador"] button[type=submit]');
  const errTxt = await p.locator('[data-form="grabador"] .live-errores').textContent();
  revisa('el panel rechaza IP pública y credenciales en notas', /red local/.test(errTxt) && /contraseñas/.test(errTxt), errTxt);
  revisa('con datos inválidos no se llama a la base', !(await rpcs(p)).includes('v2_live_guardar_grabador'));
  await p.click('[data-cancela]');
  await p.click('[data-ir="ajustes"]');
  await p.click('[data-ir="diagnostico"]');
  const diag = await p.locator('.live-vista').textContent();
  revisa('diagnóstico: sin pruebas no se inventan resultados', /no se inventan resultados/i.test(diag) && /0 de 6 verificados/.test(diag), diag.slice(0, 200));
  revisa('diagnóstico: la plantilla RTSP no trae credenciales reales', /USUARIO:CLAVE@IP_DEL_GRABADOR/.test(diag));

  // 7. Pausar todo pide motivo (vive en Ajustes).
  await p.click('[data-ir="ajustes"]');
  await p.click('[data-pausa]');
  await p.waitForSelector('.tosdlg-field');
  await p.click('.tosdlg-ok');
  revisa('pausar sin motivo no se permite', (await p.locator('.tosdlg-req').textContent()).length > 0 && !(await rpcs(p)).includes('v2_live_pausa'));
  await p.fill('.tosdlg-field', 'Prueba de botón de pánico');
  await p.click('.tosdlg-ok');
  await p.waitForTimeout(300);
  const pausa = await p.evaluate(() => window.__rpc.find(x => x.name === 'v2_live_pausa')?.params);
  revisa('pausar llama a v2_live_pausa con motivo', pausa?.pausar === true && /pánico/.test(pausa?.motivo || ''), JSON.stringify(pausa));
  await p.close();
}

// 3. Familia sin gateway: nunca la señal de prueba.
{
  const fx = { v2_live_mis_camaras: { pausado: false, terminos: { version: 1, aceptados: true }, camaras: [CAM] }, v2_live_ticket: { ok: false, motivo: 'sin_gateway' } };
  const { p, errs } = await abre('/v2/familias/live/', fx, { width: 390, height: 844 });
  revisa('familia: la pantalla abre sin errores', !errs.length, errs.join(' | '));
  await p.click('.live-play');
  await p.waitForTimeout(400);
  revisa('familia sin gateway: no hay diálogo de señal de prueba', await p.locator('.tosdlg').count() === 0);
  revisa('familia sin gateway: se le dice que la cámara no está conectada', /aún no conectada|todavía no está conectada/i.test(await p.locator('#liveBody').textContent()));
  revisa('familia: el sello nunca dice prueba ni en vivo', !/prueba|en vivo/i.test(await sello(p)), await sello(p));
  // 5. Móvil.
  const ancho = await p.evaluate(() => document.documentElement.scrollWidth);
  revisa('familia a 390 px: sin scroll horizontal', ancho <= 390, String(ancho));
  await p.close();
}

// 11. Pantalla completa en iPhone (sin requestFullscreen): modo cine que cubre todo.
//     Con ticket válido (el servidor de video no responde aquí: se queda
//     conectando, que es lo que importa para la pantalla).
{
  const fx = { v2_live_mis_camaras: { pausado: false, terminos: { version: 1, aceptados: true }, camaras: [CAM] }, v2_live_ticket: { ok: true, ticket: 't', whep: 'http://127.0.0.1:9/tc/whep' } };
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  await p.addInitScript(f => { window.__rpc = []; window.__fixtures = f; delete Element.prototype.requestFullscreen; delete Element.prototype.webkitRequestFullscreen; delete HTMLVideoElement.prototype.webkitEnterFullscreen; }, fx);
  await p.goto(BASE + '/v2/familias/live/', { waitUntil: 'networkidle' }); await p.waitForTimeout(500);
  revisa('el botón de expandir se ve antes de reproducir', await p.locator('.live-full').isVisible());
  await p.click('.live-full'); await p.waitForTimeout(300);
  const r = await p.evaluate(() => { const c = document.querySelector('.live-video').getBoundingClientRect(); return { cine: document.querySelector('.live-video').classList.contains('cine'), w: c.width, h: c.height, x: c.x, y: c.y }; });
  revisa('iPhone: expandir cubre toda la pantalla', r.cine && r.w === 390 && r.h === 844 && r.x === 0 && r.y === 0, JSON.stringify(r));
  revisa('expandir antes de reproducir también pide la transmisión', (await rpcs(p)).includes('v2_live_ticket'));
  await p.click('.live-full'); await p.waitForTimeout(200);
  revisa('tocar otra vez regresa a la vista normal', !(await p.evaluate(() => document.querySelector('.live-video').classList.contains('cine'))));
  await p.close();
}
// 12. Si el servidor dice que no, se sale de pantalla completa para explicarlo.
{
  const fx = { v2_live_mis_camaras: { pausado: false, terminos: { version: 1, aceptados: true }, camaras: [CAM] }, v2_live_ticket: { ok: false, motivo: 'fuera_de_horario' } };
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  await p.addInitScript(f => { window.__rpc = []; window.__fixtures = f; delete Element.prototype.requestFullscreen; delete Element.prototype.webkitRequestFullscreen; }, fx);
  await p.goto(BASE + '/v2/familias/live/', { waitUntil: 'networkidle' }); await p.waitForTimeout(500);
  await p.click('.live-full'); await p.waitForTimeout(400);
  revisa('un "no" del servidor no queda escondido en pantalla completa', !(await p.evaluate(() => document.querySelector('.live-video').classList.contains('cine'))) && /horario/i.test(await p.locator('.live-msg').textContent()));
  await p.close();
}

// 4. Familia sin aceptar reglas: reglas, no video.
{
  const fx = { v2_live_mis_camaras: { pausado: false, terminos: { version: 1, aceptados: false }, camaras: [{ ...CAM, motivo: 'sin_terminos' }] }, v2_live_aceptar_terminos: { ok: true, version: 1 } };
  const { p } = await abre('/v2/familias/live/', fx, { width: 390, height: 844 });
  revisa('sin reglas aceptadas: se muestran las reglas', await p.locator('.live-reglas').count() === 1);
  revisa('sin reglas aceptadas: no hay reproductor', await p.locator('.live-video').count() === 0);
  await p.click('[data-acepta]');
  await p.waitForTimeout(300);
  const acepta = await p.evaluate(() => window.__rpc.find(x => x.name === 'v2_live_aceptar_terminos')?.params);
  revisa('aceptar manda la versión de las reglas, no ids de jugador', acepta?.version === 1 && !('player_id' in (acepta || {})), JSON.stringify(acepta));
  await p.close();
}

// 8. Motivo del servidor en palabras del club.
{
  const fx = { v2_live_mis_camaras: { pausado: false, terminos: { version: 1, aceptados: true }, camaras: [{ ...CAM, motivo: 'fuera_de_horario' }] }, v2_live_ticket: { ok: false, motivo: 'fuera_de_horario' } };
  const { p } = await abre('/v2/familias/live/', fx, { width: 390, height: 844 });
  revisa('fuera de horario: se explica con palabras', /sólo transmite en el horario/i.test(await p.locator('#liveBody').textContent()));
  revisa('fuera de horario: dice cuándo es el siguiente', /Martes|Hoy|Mañana|Ahora/.test(await p.locator('.tv-sub').textContent()));
  await p.close();
}

// 9. Botón Transmitir (24/11/2026).
const C = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
{
  const { p, errs } = await abre('/v2/live/', staff({ v2_live_transmitir: { ok: true, id: 'b-1', modo: 'enlace', enlace: C, termina: '2026-11-25T05:00:00Z' } }));
  revisa('Transmitir: un solo botón en la pantalla', await p.locator('[data-abrir-tx]').count() === 1, errs.join(' | '));
  await p.click('[data-abrir-tx]');
  revisa('sin servidor de video, Transmitir abre en YouTube', await p.locator('[data-tx-via="youtube"][aria-checked="true"]').count() === 1);
  await p.click('[data-tx-via="parque"]');
  await p.click('[data-tx-dura="120"]');
  await p.fill('[data-tx-titulo]', 'Final Copa TCP');
  await p.click('[data-transmitir]');
  await p.waitForSelector('.live-hoja-enlace', { timeout: 5000 });
  const tx = await p.evaluate(() => window.__rpc.find(x => x.name === 'v2_live_transmitir')?.params);
  revisa('Transmitir manda cámara, modo enlace, 120 min y nombre', tx?.camera_id === 'cam-1' && tx?.modo === 'enlace' && tx?.minutos === 120 && tx?.titulo === 'Final Copa TCP', JSON.stringify(tx));
  const campo = (await p.locator('.live-hoja-enlace').textContent()).trim();
  revisa('Transmitir entrega el enlace para compartir', campo.endsWith(`/ver/#${C}`), campo);
  await p.close();
}
{
  const activa = { id: 'b-1', camara_id: 'cam-1', camara: 'Cancha 1', modo: 'enlace', titulo: 'Final Copa TCP', enlace: C, desde: '2026-11-25T03:00:00Z', termina: '2026-11-25T05:00:00Z', viendo: 7 };
  const { p } = await abre('/v2/live/', staff({ v2_live_panel: { ...PANEL, transmisiones: [activa] }, v2_live_detener: { ok: true, sesiones_cortadas: 7 } }));
  const txt = await p.locator('.live-activa').textContent();
  revisa('la transmisión activa dice qué es y cuánta gente la ve', /Final Copa TCP/.test(txt) && /7 viendo/.test(txt), txt);
  // Transmitir sigue a la mano (YouTube no depende de una cámara libre), pero
  // la cámara que ya transmite no se ofrece otra vez por el servidor del club.
  await p.click('[data-abrir-tx]');
  await p.click('[data-tx-via="parque"]');
  revisa('una cámara que ya transmite no se ofrece otra vez', await p.locator('[data-tx-cam="cam-1"]').count() === 0
    && /No hay cámaras libres/.test(await p.locator('.tv-hoja').textContent()) && await p.locator('[data-transmitir]').isDisabled());
  await p.click('.tv-hoja [data-cerrar]');
  await p.click('[data-copia]');
  revisa('Compartir muestra el enlace', (await p.locator('.live-hoja-enlace').textContent()).includes(`/ver/#${C}`));
  const wa = await p.locator('.tv-hoja a[href^="https://wa.me"]').getAttribute('href');
  revisa('WhatsApp lleva el enlace', wa.startsWith('https://wa.me/?text=') && decodeURIComponent(wa).includes(`/ver/#${C}`), wa);
  await p.click('.tv-hoja [data-cerrar]');
  await p.click('[data-detener]');
  await p.waitForSelector('.tosdlg');
  await p.click('.tosdlg-ok');
  await p.waitForTimeout(300);
  revisa('Detener llama a v2_live_detener', (await p.evaluate(() => window.__rpc.find(x => x.name === 'v2_live_detener')?.params?.broadcast_id)) === 'b-1');
  await p.close();
}

// 13. Por YouTube (02/12/2026): se pegan los enlaces y sale UN enlace de Tanner LIVE.
{
  const { p, errs } = await abre('/v2/live/', staff({ v2_live_youtube_transmitir: { ok: true, id: 'y-1', enlace: C, termina: '2026-11-25T05:00:00Z', canales: [] } }), { width: 390, height: 844 });
  await p.click('[data-abrir-tx]');
  revisa('YouTube: un campo por cámara', await p.locator('[data-tx-yt]').count() === PANEL.camaras.length, errs.join(' | '));
  await p.fill('[data-tx-yt="0"]', 'https://vimeo.com/123456');
  await p.click('[data-transmitir]');
  await p.waitForTimeout(200);
  revisa('YouTube: un enlace que no es de YouTube se avisa sin llamar a la base',
    /no es de un directo de YouTube/.test(await p.locator('.tv-hoja .live-errores').textContent()) && !(await rpcs(p)).includes('v2_live_youtube_transmitir'));
  await p.fill('[data-tx-yt="0"]', 'https://www.youtube.com/live/AAAAAAAAAA1?si=xyz');
  await p.fill('[data-tx-titulo]', 'Entrenamiento T10');
  await p.click('[data-transmitir]');
  await p.waitForSelector('.live-hoja-enlace', { timeout: 5000 });
  const tx = await p.evaluate(() => window.__rpc.find(x => x.name === 'v2_live_youtube_transmitir')?.params);
  revisa('YouTube: manda sólo el id del directo, el nombre de la cámara y la duración',
    tx?.canales?.length === 1 && tx.canales[0].video === 'AAAAAAAAAA1' && tx.canales[0].nombre === 'Cancha 1' && tx.minutos === 120 && tx.titulo === 'Entrenamiento T10', JSON.stringify(tx));
  revisa('YouTube: entrega el enlace de Tanner LIVE', (await p.locator('.live-hoja-enlace').textContent()).trim().endsWith(`/ver/#${C}`));
  revisa('YouTube: se puede abrir para ver cómo se ve', (await p.locator('[data-abrir-enlace]').getAttribute('href')).endsWith(`/ver/#${C}`));
  revisa('YouTube a 390 px: sin scroll horizontal', await p.evaluate(() => document.documentElement.scrollWidth) <= 390);
  await p.close();
}
{
  const yt = { id: 'y-1', titulo: 'Entrenamiento T10', enlace: C, desde: '2026-11-25T03:00:00Z', termina: '2026-11-25T05:00:00Z', canales: [{ nombre: 'Cámara 1', video: 'AAAAAAAAAA1' }, { nombre: 'Cámara 2', video: 'BBBBBBBBBB2' }] };
  const { p } = await abre('/v2/live/', staff({ v2_live_youtube_activas: [yt], v2_live_youtube_detener: { ok: true } }));
  const txt = await p.locator('.live-activa').first().textContent();
  revisa('la de YouTube aparece al aire con sus cámaras', /Entrenamiento T10/.test(txt) && /YouTube · 2 cámaras/.test(txt), txt);
  revisa('el encabezado cuenta la de YouTube', /1 en vivo/.test(await p.locator('.tv-cab').first().textContent()));
  revisa('al aire por YouTube, el staff ve el mismo video que la gente', /youtube-nocookie\.com\/embed\/AAAAAAAAAA1/.test(await p.locator('.tv-yt iframe').getAttribute('src')) && await p.locator('#liveReproductor').count() === 0);
  await p.click('[data-yt-canal="1"]');
  revisa('el staff también cambia de cámara', /embed\/BBBBBBBBBB2/.test(await p.locator('.tv-yt iframe').getAttribute('src')));
  await p.click('.live-activa [data-detener]');
  await p.waitForSelector('.tosdlg');
  revisa('al detener recuerda apagar la laptop del parque', /laptop del parque/.test(await p.locator('.tosdlg').textContent()));
  await p.click('.tosdlg-ok');
  await p.waitForTimeout(300);
  revisa('Detener llama a v2_live_youtube_detener', (await p.evaluate(() => window.__rpc.find(x => x.name === 'v2_live_youtube_detener')?.params?.youtube_id)) === 'y-1');
  await p.close();
}
{
  const fx = { v2_live_publico: { ok: false, motivo: 'no_existe' },
    v2_live_youtube_publico: { ok: true, motivo: 'ok', proveedor: 'youtube', titulo: 'Final Copa TCP', termina: '2026-11-25T05:00:00Z',
      canales: [{ nombre: 'Cámara 1', video: 'AAAAAAAAAA1' }, { nombre: 'Cámara 2', video: 'BBBBBBBBBB2' }] } };
  const { p, errs } = await abre(`/v2/ver/#${C}`, fx, { width: 390, height: 844 });
  revisa('enlace de YouTube: abre sin errores', !errs.length, errs.join(' | '));
  const src = await p.locator('.tv-yt iframe').getAttribute('src');
  revisa('enlace de YouTube: reproductor sin cookies con la cámara 1', /^https:\/\/www\.youtube-nocookie\.com\/embed\/AAAAAAAAAA1\?/.test(src) && !/autoplay=1/.test(src), src);
  revisa('enlace de YouTube: YouTube recibe el origen (si no, no reproduce)', await p.locator('.tv-yt iframe').getAttribute('referrerpolicy') === 'strict-origin-when-cross-origin');
  revisa('enlace de YouTube: no se pide ticket ni sesión', !(await rpcs(p)).some(n => /ticket|v2_my_context|mis_camaras/.test(n)));
  await p.click('[data-canal="1"]');
  revisa('enlace de YouTube: elegir Cámara 2 cambia el video', /embed\/BBBBBBBBBB2/.test(await p.locator('.tv-yt iframe').getAttribute('src')));
  revisa('enlace de YouTube: la hora es la del club', /hasta las 11:00/i.test(await p.locator('.tv-sub').textContent()));
  revisa('enlace de YouTube a 390 px: sin scroll horizontal', await p.evaluate(() => document.documentElement.scrollWidth) <= 390);
  await p.close();
}
{
  const fx = { v2_live_publico: { ok: false, motivo: 'no_existe' }, v2_live_youtube_publico: { ok: false, motivo: 'terminada', canales: [] } };
  const { p } = await abre(`/v2/ver/#${C}`, fx, { width: 390, height: 844 });
  revisa('enlace de YouTube detenido: dice que terminó y no hay video', /terminó/.test(await p.locator('#liveBody').textContent()) && await p.locator('iframe').count() === 0);
  await p.close();
}

// 14. Un botón (10/12/2026): con la laptop conectada, Transmitir sólo pide cámaras.
const LAP = { id: 'lap-1', nombre: 'Laptop del parque', en_linea: true, ultimo: '2026-12-10T20:00:00Z', camaras: [1, 2, 3, 4].map(n => ({ n, nombre: `Cancha ${n}` })) };
{
  const { p, errs } = await abre('/v2/live/', staff({ v2_live_agentes: [LAP], v2_live_youtube_automatico: { ok: true, id: 'y-9', enlace: C, termina: '2026-11-25T05:00:00Z', estado: 'pidiendo' } }), { width: 390, height: 844 });
  await p.click('[data-abrir-tx]');
  revisa('un botón: con la laptop en línea no pide enlaces, sólo cámaras', await p.locator('[data-tx-yt]').count() === 0 && await p.locator('[data-tx-sel]').count() === 4, errs.join(' | '));
  revisa('un botón: las 4 canchas vienen marcadas', await p.locator('[data-tx-sel][aria-checked="true"]').count() === 4);
  await p.click('[data-tx-sel="3"]'); await p.click('[data-tx-sel="4"]');
  await p.fill('[data-tx-titulo]', 'Final Copa TCP');
  await p.click('[data-transmitir]');
  await p.waitForSelector('.live-hoja-enlace', { timeout: 5000 });
  const tx = await p.evaluate(() => window.__rpc.find(x => x.name === 'v2_live_youtube_automatico')?.params);
  revisa('un botón: manda sólo los números de cámara, el nombre y la duración', JSON.stringify(tx?.camaras) === '[1,2]' && tx.titulo === 'Final Copa TCP' && tx.minutos === 120, JSON.stringify(tx));
  revisa('un botón: el enlace sale de inmediato, aunque YouTube todavía se esté prendiendo', (await p.locator('.live-hoja-enlace').textContent()).includes(`/ver/#${C}`) && /prendiendo YouTube/.test(await p.locator('.tv-hoja').textContent()));
  await p.close();
}
{
  const { p } = await abre('/v2/live/', staff({ v2_live_agentes: [LAP] }), { width: 390, height: 844 });
  await p.click('[data-abrir-tx]');
  await p.click('[data-tx-manual]');
  revisa('un botón: se puede seguir pegando enlaces a mano', await p.locator('[data-tx-yt]').count() > 0);
  await p.close();
}
{
  const { p } = await abre('/v2/live/', staff({ v2_live_agentes: [] }), { width: 390, height: 844 });
  await p.click('[data-abrir-tx]');
  revisa('sin laptop conectada: dice cómo dejarlo de un botón', /Conecta la laptop del parque/.test(await p.locator('.tv-hoja').textContent()));
  await p.close();
}
{
  const yt = { id: 'y-9', titulo: 'Final Copa TCP', enlace: C, termina: '2026-11-25T05:00:00Z', estado: 'pidiendo', camaras: [{ n: 1, nombre: 'Cancha 1' }], canales: [], automatico: true };
  const { p } = await abre('/v2/live/', staff({ v2_live_youtube_activas: [yt], v2_live_agentes: [LAP] }));
  revisa('preparándose: el staff ve que la laptop está prendiendo YouTube', /Preparando la transmisión/.test(await p.locator('#liveBody').textContent()) && /Preparando…/.test(await p.locator('.live-activa').textContent()));
  await p.close();
  const { p: p2 } = await abre('/v2/live/', staff({ v2_live_youtube_activas: [{ ...yt, estado: 'error', error: 'El canal de YouTube todavía no tiene activados los directos.' }], v2_live_agentes: [LAP] }));
  revisa('si falló, el staff lee por qué', /no tiene activados los directos/.test(await p2.locator('#liveBody').textContent()));
  await p2.close();
}
{
  const { p, errs } = await abre('/v2/live/', staff({ v2_live_agentes: [], v2_live_agente_crear: { ok: true, id: 'lap-2', nombre: 'Laptop del parque', codigo: 'f'.repeat(64) } }), { width: 390, height: 844 });
  await p.click('[data-ir="ajustes"]');
  revisa('Ajustes dice si la laptop está conectada', /Sin conectar/.test(await p.locator('[data-ir="laptop"]').textContent()), errs.join(' | '));
  await p.click('[data-ir="laptop"]');
  await p.click('[data-nueva-laptop]');
  await p.waitForSelector('.tosdlg-field');
  await p.fill('.tosdlg-field', 'Laptop TCP');
  await p.click('.tosdlg-ok');
  await p.waitForSelector('[data-codigo]', { timeout: 5000 });
  revisa('conectar una laptop enseña su código una vez', (await p.locator('[data-codigo]').textContent()).trim() === 'f'.repeat(64) && (await p.evaluate(() => window.__rpc.find(x => x.name === 'v2_live_agente_crear')?.params?.nombre)) === 'Laptop TCP');
  await p.click('[data-oculta-codigo]');
  revisa('"Ya lo copié" lo esconde', await p.locator('[data-codigo]').count() === 0);
  revisa('laptop a 390 px: sin scroll horizontal', await p.evaluate(() => document.documentElement.scrollWidth) <= 390);
  await p.close();
}
{
  const fx = { v2_live_publico: { ok: false, motivo: 'no_existe' }, v2_live_youtube_publico: { ok: false, motivo: 'preparando', canales: [] } };
  const { p } = await abre(`/v2/ver/#${C}`, fx, { width: 390, height: 844 });
  revisa('enlace mientras se prepara: dice que está por empezar', /por empezar/.test(await p.locator('#liveBody').textContent()) && await p.locator('iframe').count() === 0);
  await p.evaluate(() => { window.__fixtures.v2_live_youtube_publico = { ok: true, motivo: 'ok', titulo: 'Final', termina: '2026-11-25T05:00:00Z', canales: [{ nombre: 'Cancha 1', video: 'AAAAAAAAAA1' }] }; });
  await p.waitForSelector('.tv-yt iframe', { timeout: 9000 });
  revisa('en cuanto la laptop prende YouTube, el video aparece solo', /embed\/AAAAAAAAAA1/.test(await p.locator('.tv-yt iframe').getAttribute('src')));
  await p.close();
}

// 10. El enlace (/ver/), sin cuenta.
{
  const fx = { v2_live_publico: { ok: true, motivo: 'ok', titulo: 'Final Copa TCP', camara: 'Cancha 1', termina: '2026-11-25T05:00:00Z' }, v2_live_publico_ticket: { ok: false, motivo: 'sin_gateway' } };
  const { p, errs } = await abre(`/v2/ver/#${C}`, fx, { width: 390, height: 844 });
  revisa('enlace: abre sin errores', !errs.length, errs.join(' | '));
  revisa('enlace: dice qué se transmite', /Final Copa TCP/.test(await p.locator('#liveBody').textContent()));
  revisa('enlace: la hora es la del club (11 pm), no la del teléfono', /hasta las 11:00/i.test(await p.locator('#liveBody').textContent()), await p.locator('.tv-sub').textContent());
  revisa('enlace: no pide sesión del staff', !(await rpcs(p)).some(n => /v2_my_context|v2_live_mis_camaras/.test(n)));
  revisa('enlace: manda el código, no otra cosa', (await p.evaluate(() => window.__rpc.find(x => x.name === 'v2_live_publico')?.params?.enlace)) === C);
  const v = await p.evaluate(() => { const v = document.querySelector('video'); return v && { auto: v.autoplay, muted: v.muted, paused: v.paused }; });
  revisa('enlace: el video no arranca solo y va sin audio', v && !v.auto && v.muted && v.paused, JSON.stringify(v));
  await p.click('.live-play');
  await p.waitForTimeout(400);
  revisa('enlace sin gateway: nunca señal de prueba', await p.locator('.tosdlg').count() === 0 && !/prueba|en vivo/i.test(await sello(p)));
  revisa('enlace sin gateway: lo dice con palabras', /aún no conectada|todavía no está conectada/i.test(await p.locator('#liveBody').textContent()));
  const ancho = await p.evaluate(() => document.documentElement.scrollWidth);
  revisa('enlace a 390 px: sin scroll horizontal', ancho <= 390, String(ancho));
  await p.close();
}
{
  const { p } = await abre('/v2/ver/', { v2_live_publico: { ok: true } }, { width: 390, height: 844 });
  revisa('enlace sin código: lo dice y no llama a la base', /incompleto/i.test(await p.locator('#liveBody').textContent()) && !(await rpcs(p)).length);
  await p.close();
}
{
  const { p } = await abre(`/v2/ver/#${C}`, { v2_live_publico: { ok: false, motivo: 'terminada' } }, { width: 390, height: 844 });
  revisa('enlace terminado: lo dice y no enseña reproductor', /terminó/i.test(await p.locator('#liveBody').textContent()) && await p.locator('.live-video').count() === 0);
  await p.close();
}

// Staff a 390 px.
{
  const { p } = await abre('/v2/live/', staff(), { width: 390, height: 844 });
  const ancho = await p.evaluate(() => document.documentElement.scrollWidth);
  revisa('staff a 390 px: sin scroll horizontal', ancho <= 390, String(ancho));
  await p.close();
}

await b.close(); s.close();
console.log(`\nTanner LIVE en navegador · ${n - fallos}/${n}`);
if (fallos) process.exit(1);
