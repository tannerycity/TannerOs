// Primeros pasos del dueño (/admin/onboarding/) y datos para cobrar
// (/admin/club/#cobro) en Chromium, con Supabase falso.
//
// Presidencia, 10/10/2026: que la app guíe al dueño de un club nuevo. Revisa:
//   · los retos van numerados y en orden; el primero que falta es el único
//     con botón grande y lleva a donde se resuelve (Pretemporada, 24/12/2026);
//   · nivel, puntos, el trofeo al final y el festejo de campeón una sola vez;
//   · la liga de registro del club se puede copiar y mandar por WhatsApp;
//   · los datos de pago: una CLABE mal escrita no llega al servidor, una
//     buena se guarda con banco, titular y métodos;
//   · nada se sale a 390px.
import { chromium } from 'playwright-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';

const RAIZ = path.resolve(new URL('..', import.meta.url).pathname);
const T = { '.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json','.png':'image/png' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(RAIZ, p);
  if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end('no'); return; }
  r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;

const revisiones = [], errores = [];
const revisa = (n, ok, d = '') => revisiones.push({ nombre: n, ok, detalle: d });
const nav = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args: ['--no-sandbox'] });

async function abre(ruta, { pasos } = {}) {
  const p = await nav.newPage({ viewport: { width: 390, height: 844 } });
  p.on('pageerror', e => errores.push(`pageerror: ${e.message}`));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errores.push(`console: ${m.text()}`); });
  await p.addInitScript(({ pasos }) => {
    window.__llamadas = [];
    let pago = { methods: ['Efectivo'] };
    let notas = ['Uniforme: playera negra, short negro y medias blancas.', 'Calzado: multitacos, no tachones.'];
    const R = {
      v2_my_context: () => [{ user_id: 'u1', display_name: 'Ana', organization_id: 'o9', organization_name: 'Halcones FC', organization_slug: 'halcones', role: 'Presidencia', is_owner: true }],
      v2_my_navigation: () => ['admin', 'inicio', 'jugadores', 'usuarios', 'taquilla', 'centro_tanner'].map(c => ({ module_code: c, enabled: true, can_read: true, can_write: true })),
      v2_onboarding_readiness: () => pasos,
      v2_organization_settings: () => ({ name: 'Halcones FC', timezone: 'America/Mexico_City', locale: 'es-MX', currency: 'MXN' }),
      v2_club_config: () => ({ name: 'Halcones FC', whatsapp: '524771112233', passwordPrefix: 'HF', storeUrl: null, paymentInstructions: pago }),
      v2_registration_notes: () => notas,
      v2_update_registration_notes: prm => { notas = prm.notes.slice(0, 6); return notas; },
      v2_update_organization_settings: () => ({}),
      v2_update_club_config: () => ({}),
      v2_branding: () => ({ brand: 'Halcones FC', product: 'TannerOS', appName: 'Halcones', colors: { primary: '#012A3A', secondary: '#087D8E', accent: '#C6AC5C', background: '#F5F3EB' }, assets: {} }),
      v2_update_branding: prm => prm.branding,
      v2_centro_tanner_admin_list: () => ({ policies: [], faqs: [], changes: [], searchMisses: [], feedback: [], documents: [
        { code: 'privacidad', title: 'Aviso de privacidad', required: true, version: 1, effectiveDate: '2026-12-01', body: 'Domicilio: [PENDIENTE: calle, número, colonia y código postal]. Correo: [PENDIENTE: correo de contacto del club].' },
        { code: 'reglamento', title: 'Reglamento', required: true, version: 1, body: 'Dudas a [PENDIENTE: correo de contacto del club].' }] }),
      v2_centro_tanner_document_upsert: () => ({}),
      v2_update_payment_info: prm => { pago = { methods: prm.info.methods, transfer: { bank: prm.info.bank, clabe: prm.info.clabe, holder: prm.info.holder } }; return {}; }
    };
    window.__fakeSupabase = {
      auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }), getUser: async () => ({ data: { user: { id: 'u1' } } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) },
      rpc: async (n, prm) => { window.__llamadas.push({ n, prm: JSON.parse(JSON.stringify(prm || {})) }); return { data: R[n] ? R[n](prm) : null, error: null }; },
      from: () => ({ select() { return this; }, eq() { return this; }, then(r) { return Promise.resolve({ data: [], error: null }).then(r); } }),
      channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel() {}
    };
  }, { pasos });
  await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await p.route('**/v2/supabase-client.js', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: 'export function createClient(){ return window.__fakeSupabase; }' }));
  await p.route('**/v2/photo-cache.js', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: 'export async function getSignedPhotoUrls(){return {};}export async function getSignedPhotoUrl(){return null;}export function clearPhotoCache(){}' }));
  await p.goto(BASE + ruta, { waitUntil: 'domcontentloaded' });
  return p;
}
const llamadas = (p, n) => p.evaluate(n => window.__llamadas.filter(x => x.n === n), n);
const PASOS = { percent: 17, ready: 1, total: 6, checks: [
  { code: 'escudo', label: 'Tu escudo y colores', status: 'ready', detail: 'Listo', href: '/admin/branding/', cta: 'Subir escudo' },
  { code: 'aviso', label: 'Tu aviso de privacidad', status: 'blocker', detail: 'Falta tu domicilio y tu correo de contacto.', href: '/admin/centro-tanner/', cta: 'Completar aviso' },
  { code: 'cuotas', label: 'Cuotas por categoría', status: 'warning', detail: '1 de 2 categorías sin mensualidad.', href: '/taquilla/?ver=montos', cta: 'Poner cuotas' },
  { code: 'cobro', label: 'Datos para que te paguen', status: 'warning', detail: 'Pon tu banco y CLABE.', href: '/admin/club/#cobro', cta: 'Poner datos de pago' },
  { code: 'jugadores', label: 'Tus jugadores', status: 'blocker', detail: 'Trae tu lista de Excel.', href: '/jugadores/importar/', cta: 'Importar desde Excel' },
  { code: 'equipo', label: 'Tu equipo', status: 'warning', detail: 'Invita a tus profes.', href: '/usuarios/', cta: 'Invitar' }] };

{ // Primeros pasos: camino de retos (Pretemporada, 24/12/2026)
  const p = await abre('/v2/admin/onboarding/', { pasos: PASOS });
  await p.waitForSelector('#checkList .juego-reto', { timeout: 5000 });
  const retos = await p.$$eval('#checkList .juego-reto:not(.juego-meta)', ls => ls.map(l => ({ estado: l.dataset.estado, nodo: l.querySelector('.juego-nodo').textContent.trim(),
    etiqueta: l.querySelector('small').textContent, boton: l.querySelector('.juego-boton')?.getAttribute('href') || null,
    cta: l.querySelector('.juego-boton strong, .juego-reto-ir, .juego-reto-ver')?.textContent || '',
    liga: l.querySelector('a')?.getAttribute('href') || null })));
  revisa('[retos] seis, numerados y en orden', retos.length === 6 && retos.slice(1).map(x => x.nodo).join('') === '23456', JSON.stringify(retos.map(x => x.nodo)));
  revisa('[retos] el primero que falta es el siguiente, y sólo él', retos[1].estado === 'siguiente' && /SIGUIENTE/.test(retos[1].etiqueta) && retos.filter(x => x.estado === 'siguiente').length === 1, JSON.stringify(retos));
  revisa('[retos] sólo el siguiente trae el botón grande "Jugar este reto"', retos[1].boton === '/admin/centro-tanner/' && retos[1].cta === 'Completar aviso' && (await p.$$('#checkList .juego-boton')).length === 1);
  revisa('[retos] cada uno lleva a donde se resuelve', retos[4].liga === '/jugadores/importar/' && retos[4].cta === 'Importar desde Excel');
  revisa('[retos] lo hecho dice "Ver", lleva palomita y suma 100 puntos', retos[0].estado === 'hecho' && retos[0].cta === 'Ver' && retos[0].nodo === '' && /\+100 PUNTOS/.test(retos[0].etiqueta));
  revisa('[marcador] nivel, puntos y cuánto falta para subir', (await p.textContent('#heroNivel')) === 'PRETEMPORADA · NIVEL 1' && (await p.textContent('#readinessPuntos')) === '100'
    && (await p.textContent('#readinessText')) === '1 de 6 retos · 2 retos para Fase de grupos', await p.textContent('#readinessText'));
  revisa('[marcador] una barra por reto: 1 hecha y la siguiente marcada', JSON.stringify(await p.$$eval('#heroBarra i', is => is.map(i => i.dataset.estado))) === JSON.stringify(['hecho', 'siguiente', 'pendiente', 'pendiente', 'pendiente', 'pendiente']));
  revisa('[meta] al final espera el trofeo, bloqueado', (await p.getAttribute('#checkList .juego-meta', 'data-estado')) === 'bloqueado');
  revisa('[festejo] sin completar no hay festejo', await p.isHidden('#festejo'));
  const liga = await p.textContent('#ligaTexto');
  revisa('[liga] la liga de registro es la del club', /\/registro\/\?club=halcones$/.test(liga), liga);
  const wa = await p.getAttribute('#ligaWa', 'href');
  revisa('[liga] se manda por WhatsApp con el nombre del club', /^https:\/\/wa\.me\/\?text=/.test(wa) && /Halcones FC/.test(decodeURIComponent(wa)), wa);
  const fondo = await p.$eval('.onboarding-hero', e => getComputedStyle(e).backgroundImage + ' ' + getComputedStyle(e).backgroundColor);
  revisa('[encabezado] tiene fondo oscuro (el texto es blanco)', /gradient/.test(fondo), fondo);
  revisa('[sin desborde] los retos caben a 390px', !(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)));
  revisa('[encabezado] dice cuántos retos son de verdad', /Completa 6 retos/.test(await p.textContent('#heroPasos')), await p.textContent('#heroPasos'));
  const alto = await p.$eval('#checkList .juego-boton', e => e.getBoundingClientRect().height);
  revisa('[botón grande] el botón del reto mide al menos 64px de alto', alto >= 64, String(alto));
  if (process.env.QA_CAPTURA) await p.screenshot({ path: process.env.QA_CAPTURA, fullPage: true });
  await p.close();
}

{ // Campeón: todo listo → trofeo desbloqueado y festejo una sola vez
  const todo = { percent: 100, ready: 6, total: 6, checks: PASOS.checks.map(c => ({ ...c, status: 'ready' })) };
  const p = await abre('/v2/admin/onboarding/', { pasos: todo });
  await p.waitForSelector('#checkList .juego-reto', { timeout: 5000 });
  revisa('[campeón] nivel 4 Campeón con 600 puntos', (await p.textContent('#heroNivel')) === 'CAMPEÓN · NIVEL 4' && (await p.textContent('#readinessPuntos')) === '600');
  revisa('[campeón] el trofeo queda desbloqueado y no hay botón de reto', (await p.getAttribute('#checkList .juego-meta', 'data-estado')) === 'hecho' && (await p.$$('#checkList .juego-boton')).length === 0);
  revisa('[festejo] sale la primera vez', await p.isVisible('#festejo') && /Campeones/.test(await p.textContent('#festejoTitulo')));
  await p.click('#festejoCerrar');
  revisa('[festejo] "A jugar" lo cierra', await p.isHidden('#festejo'));
  await p.reload();
  await p.waitForSelector('#checkList .juego-reto', { timeout: 5000 });
  revisa('[festejo] no vuelve a salir al regresar', await p.isHidden('#festejo'));
  await p.close();
}

{ // h141: un reto sin liga, o con liga a esta misma pantalla, no es botón
  const sinLiga = { ...PASOS, total: 8, checks: [...PASOS.checks,
    { code: 'cutover', label: 'Despedir el sistema anterior', status: 'warning', detail: 'Lo cerramos contigo.', href: null, cta: null },
    { code: 'viejo', label: 'Liga a sí mismo', status: 'warning', detail: 'Antes era un ciclo.', href: '/admin/onboarding/', cta: 'Revisar' }] };
  const p = await abre('/v2/admin/onboarding/', { pasos: sinLiga });
  await p.waitForSelector('#checkList .juego-reto', { timeout: 5000 });
  const ult = await p.$$eval('#checkList .juego-reto:not(.juego-meta)', ls => ls.slice(-2).map(l => l.querySelectorAll('a').length));
  revisa('[retos] sin liga o hacia aquí mismo: no tiene botón', ult.every(n => n === 0), JSON.stringify(ult));
  revisa('[retos] los demás siguen llevando a su lugar', (await p.$$eval('#checkList .juego-reto:not(.juego-meta)', ls => ls.filter(l => l.querySelector('a')).length)) === 6);
  await p.close();
}

{ // Oficina del club (/admin/): el marcador del juego y las fichas grandes
  const p = await abre('/v2/admin/', { pasos: PASOS });
  await p.waitForSelector('#marcador:not(.hidden)', { timeout: 6000 });
  revisa('[oficina] marcador: nivel 1 Pretemporada con 100 puntos', (await p.textContent('#nivelNum')) === 'NIVEL 1' && (await p.textContent('#nivelNombre')) === 'Pretemporada' && (await p.textContent('#nivelPuntos')) === '100');
  revisa('[oficina] dice cuánto falta para subir', /1 de 6 retos · 2 retos para Fase de grupos/.test(await p.textContent('#nivelLema')), await p.textContent('#nivelLema'));
  revisa('[oficina] un solo botón grande con el siguiente reto', await p.isVisible('#retoBoton') && (await p.textContent('#retoNombre')) === 'Tu aviso de privacidad' && (await p.getAttribute('#retoBoton', 'href')) === '/admin/centro-tanner/');
  const alto = await p.$eval('#retoBoton', e => e.getBoundingClientRect().height);
  revisa('[oficina] el botón del reto mide al menos 64px', alto >= 64, String(alto));
  const fichas = await p.$$eval('.oficina-ficha', fs => fs.map(f => ({ t: f.querySelector('strong').textContent, ok: f.classList.contains('ok'), falta: f.classList.contains('falta'), alto: f.getBoundingClientRect().height })));
  revisa('[oficina] los vestidores son fichas grandes (más de 110px)', fichas.length >= 6 && fichas.every(f => f.alto >= 110), JSON.stringify(fichas.map(f => f.alto)));
  revisa('[oficina] el escudo listo lleva palomita y el aviso pendiente se marca', fichas.find(f => f.t === 'Escudo y colores')?.ok && fichas.find(f => f.t === 'Aviso y documentos')?.falta, JSON.stringify(fichas));
  revisa('[oficina] nada se sale a 390px', !(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)));
  await p.close();
}
{ // Oficina campeona: trofeo y sin botón de reto
  const todo = { percent: 100, ready: 6, total: 6, checks: PASOS.checks.map(c => ({ ...c, status: 'ready' })) };
  const p = await abre('/v2/admin/', { pasos: todo });
  await p.waitForSelector('#marcador:not(.hidden)', { timeout: 6000 });
  revisa('[oficina campeón] nivel 4 Campeón, 600 puntos y sin botón de reto', (await p.textContent('#nivelNombre')) === 'Campeón' && (await p.textContent('#nivelPuntos')) === '600' && await p.isHidden('#retoBoton'));
  revisa('[oficina campeón] la barra completa', (await p.$$eval('#nivelBarra i[data-estado="hecho"]', is => is.length)) === 6);
  await p.close();
}

{ // Datos para cobrar
  // La pantalla clásica sigue en "Ver todo junto" (?todo=1); la misión va abajo.
  const p = await abre('/v2/admin/club/?todo=1#cobro');
  await p.waitForSelector('#payForm', { timeout: 5000 });
  await p.waitForFunction(() => document.querySelector('.pay-metodos input[value="Efectivo"]')?.checked, null, { timeout: 4000 }).catch(() => {});
  revisa('[cobro] carga lo que ya tenía', await p.isChecked('.pay-metodos input[value="Efectivo"]') && !(await p.isChecked('.pay-metodos input[value="Tarjeta"]')));
  await p.fill('#payBank', 'Banregio'); await p.fill('#payHolder', 'Halcones AC');
  await p.fill('#payClabe', '167210000079567651');
  await p.click('#savePay');
  revisa('[cobro] una CLABE mal escrita no llega al servidor', /no es válida/.test(await p.textContent('#payMessage')) && (await llamadas(p, 'v2_update_payment_info')).length === 0);
  await p.fill('#payClabe', '1672 1000 0079 5676 50');
  await p.check('.pay-metodos input[value="Transferencia"]');
  await p.click('#savePay');
  await p.waitForFunction(() => /guardados/.test(document.getElementById('payMessage').textContent), null, { timeout: 4000 }).catch(() => {});
  const g = await llamadas(p, 'v2_update_payment_info');
  revisa('[cobro] una buena se guarda con banco, titular y métodos', g.length === 1 && g[0].prm.info.clabe === '167210000079567650' && g[0].prm.info.bank === 'Banregio'
    && g[0].prm.info.holder === 'Halcones AC' && JSON.stringify(g[0].prm.info.methods) === '["Transferencia","Efectivo"]', JSON.stringify(g));
  revisa('[cobro] y lo vuelve a mostrar', (await p.inputValue('#payClabe')) === '167210000079567650');
  // h141: una parte a la vez. #cobro abre sólo Cobro; la pestaña Registro cambia.
  const vis = await p.evaluate(() => [...document.querySelectorAll('[data-seccion]')].filter(e => !e.hidden).map(e => e.id || e.dataset.seccion));
  revisa('[partes] #cobro enseña sólo la parte de cobro', JSON.stringify(vis) === '["cobro"]', JSON.stringify(vis));
  revisa('[partes] la pestaña Cobro queda marcada', (await p.textContent('#orgTabs [aria-current="page"]')) === 'Cobro');
  await p.click('#orgTabs [data-tab="indicaciones"]');
  await p.waitForFunction(() => !document.getElementById('indicaciones').hidden && document.getElementById('cobro').hidden, null, { timeout: 3000 }).catch(() => {});
  revisa('[partes] tocar Registro cambia a las indicaciones', await p.isVisible('#notesInput') && !(await p.isVisible('#payForm')));
  revisa('[indicaciones] carga las del club, una por renglón', (await p.inputValue('#notesInput')) === 'Uniforme: playera negra, short negro y medias blancas.\nCalzado: multitacos, no tachones.');
  await p.fill('#notesInput', '1\n2\n3\n4\n5\n6\n7'); await p.click('#saveNotes');
  revisa('[indicaciones] más de 6 no llegan al servidor', /hasta 6/.test(await p.textContent('#notesMessage')) && (await llamadas(p, 'v2_update_registration_notes')).length === 0);
  await p.fill('#notesInput', '  Playera negra y short negro  \n\nMultitacos, no tachones\n'); await p.click('#saveNotes');
  await p.waitForFunction(() => /guardadas/.test(document.getElementById('notesMessage').textContent), null, { timeout: 4000 }).catch(() => {});
  const ind = await llamadas(p, 'v2_update_registration_notes');
  revisa('[indicaciones] se guardan limpias y en orden', ind.length === 1 && JSON.stringify(ind[0].prm.notes) === '["Playera negra y short negro","Multitacos, no tachones"]', JSON.stringify(ind));
  revisa('[sin desborde] el formulario cabe a 390px', !(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)));
  await p.close();
}

{ // Misión Datos de pago (24/12/2026): un paso a la vez, botones grandes
  const p = await abre('/v2/admin/club/#cobro');
  await p.waitForSelector('.mision .mision-paso', { timeout: 6000 });
  const n = () => p.textContent('.mision-n'), h2 = () => p.textContent('.mision-paso h2');
  revisa('[misión pago] arranca en el paso que falta (ya tenía Efectivo)', (await n()) === 'PASO 2 DE 3' && /cuenta/.test(await h2()), await n());
  revisa('[misión pago] marcador: misión, título y 1/3', (await p.textContent('.mision-cab-txt strong')) === 'Datos de pago' && (await p.textContent('.mision-cuenta strong')) === '1/3');
  revisa('[misión pago] el formulario clásico queda escondido', !(await p.isVisible('#savePay')) && !(await p.isVisible('#orgTabs')));
  await p.click('[data-accion="atras"]');
  revisa('[misión pago] Atrás regresa al paso 1', (await n()) === 'PASO 1 DE 3');
  const alto = await p.$eval('.mision-campos fieldset label', e => e.getBoundingClientRect().height);
  revisa('[misión pago] cada forma de pago es un botón grande (≥56px)', alto >= 56, String(alto));
  await p.click('.mision-campos input[value="Transferencia"]');
  await p.click('[data-accion="siguiente"]');
  await p.click('[data-accion="siguiente"]');
  revisa('[misión pago] con transferencia no deja seguir sin banco', /faltan el banco/.test(await p.textContent('.mision-error') || '') && (await n()) === 'PASO 2 DE 3');
  await p.fill('#payBank', 'Banregio'); await p.fill('#payHolder', 'Halcones AC');
  await p.press('#payHolder', 'Enter');
  revisa('[misión pago] Enter avanza al siguiente paso', (await n()) === 'PASO 3 DE 3' && (await p.textContent('.mision-nav .juego-boton')) === 'Terminar misión');
  await p.fill('#payClabe', '167210000079567651');
  await p.click('[data-accion="terminar"]');
  revisa('[misión pago] una CLABE mal escrita no llega al servidor', /no es válida/.test(await p.textContent('.mision-error') || '') && (await llamadas(p, 'v2_update_payment_info')).length === 0);
  await p.fill('#payClabe', '167210000079567650');
  await p.click('[data-accion="terminar"]');
  await p.waitForSelector('.mision-hecha', { timeout: 4000 }).catch(() => {});
  const g = await llamadas(p, 'v2_update_payment_info');
  revisa('[misión pago] guarda banco, titular, CLABE y métodos', g.length === 1 && g[0].prm.info.clabe === '167210000079567650' && g[0].prm.info.bank === 'Banregio' && JSON.stringify(g[0].prm.info.methods) === '["Transferencia","Efectivo"]', JSON.stringify(g));
  revisa('[misión pago] festejo: misión cumplida +100 puntos y volver a la Oficina', /MISIÓN CUMPLIDA · \+100 PUNTOS/.test(await p.textContent('.mision-hecha')) && (await p.getAttribute('.mision-hecha .juego-boton', 'href')) === '/admin/');
  await p.click('.mision-hecha [data-accion="tablero"]');
  const fichas = await p.$$eval('.mision-ficha', fs => fs.map(f => ({ ok: f.classList.contains('ok'), t: f.querySelector('small').textContent })));
  revisa('[misión pago] el tablero queda todo en verde con su resumen', fichas.length === 3 && fichas.every(f => f.ok) && fichas[2].t === 'Termina en 7650', JSON.stringify(fichas));
  revisa('[misión pago] nada se sale a 390px', !(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)));
  await p.close();
}
{ // Misión Datos del club ya configurada: abre el tablero y se edita un paso
  const p = await abre('/v2/admin/club/#club');
  await p.waitForSelector('.mision .mision-tablero', { timeout: 6000 });
  revisa('[misión club] todo listo abre el tablero de fichas', (await p.$$('.mision-ficha')).length === 4 && (await p.$$('.mision-ficha.falta')).length === 0);
  await p.click('.mision-ficha[data-editar="1"]');
  revisa('[misión club] tocar una ficha abre sólo ese paso', (await p.textContent('.mision-n')) === 'EDITAR' && await p.isVisible('#whatsappInput'));
  await p.fill('#whatsappInput', '4771112233');
  await p.click('[data-accion="guardar"]');
  revisa('[misión club] un WhatsApp sin lada no se guarda', /lada de país/.test(await p.textContent('.mision-error') || '') && (await llamadas(p, 'v2_update_club_config')).length === 0);
  await p.fill('#whatsappInput', '52 477 111 2244');
  await p.click('[data-accion="guardar"]');
  await p.waitForSelector('.mision-ok', { timeout: 4000 }).catch(() => {});
  const c = await llamadas(p, 'v2_update_club_config');
  revisa('[misión club] guarda y regresa al tablero con aviso', c.length === 1 && c[0].prm.whatsapp === '524771112244' && /guardado/.test(await p.textContent('.mision-ok') || ''), JSON.stringify(c));
  const todo = await p.getAttribute('.mision-todo', 'href');
  revisa('[misión club] "Ver todo junto" lleva a la misma pantalla en modo clásico', /^\/(v2\/)?admin\/club\/\?todo=1#club$/.test(todo), todo);
  await p.close();
}
{ // Misión Aviso de privacidad: los huecos [PENDIENTE: …] uno por uno
  const p = await abre('/v2/admin/centro-tanner/');
  await p.waitForSelector('.mision .mision-paso', { timeout: 6000 });
  revisa('[misión aviso] pregunta primero dónde está el club', (await p.textContent('.mision-paso h2')) === '¿Dónde está tu club?' && (await p.textContent('.mision-n')) === 'PASO 1 DE 2');
  await p.click('[data-accion="siguiente"]');
  revisa('[misión aviso] vacío no avanza', /Escribe este dato/.test(await p.textContent('.mision-error') || ''));
  await p.fill('.mision-campos input', 'Av. Hidalgo 12, Centro, 37000');
  await p.click('[data-accion="siguiente"]');
  revisa('[misión aviso] el correo se pregunta una sola vez', (await p.textContent('.mision-paso h2')) === '¿A qué correo escriben las familias?' && (await p.textContent('.mision-n')) === 'PASO 2 DE 2');
  await p.fill('.mision-campos input', 'hola@halcones');
  await p.click('[data-accion="terminar"]');
  revisa('[misión aviso] un correo incompleto no se guarda', /no se ve bien/.test(await p.textContent('.mision-error') || '') && (await llamadas(p, 'v2_centro_tanner_document_upsert')).length === 0);
  await p.fill('.mision-campos input', 'hola@halcones.mx');
  await p.click('[data-accion="terminar"]');
  await p.waitForSelector('.mision-hecha', { timeout: 4000 }).catch(() => {});
  const u = await llamadas(p, 'v2_centro_tanner_document_upsert');
  revisa('[misión aviso] rellena los dos documentos y no pide volver a firmar', u.length === 2 && u.every(x => !x.prm.body.includes('[PENDIENTE') && x.prm.bump_version === false)
    && u[0].prm.body.includes('Av. Hidalgo 12') && u[1].prm.body.includes('hola@halcones.mx'), JSON.stringify(u.map(x => x.prm.body)));
  await p.close();
}
{ // Misión Escudo y colores
  const p = await abre('/v2/admin/branding/');
  await p.waitForSelector('.mision .mision-paso', { timeout: 6000 });
  revisa('[misión escudo] sin escudo arranca en "Sube tu escudo"', (await p.textContent('.mision-paso h2')) === 'Sube tu escudo' && (await p.textContent('.mision-n')) === 'PASO 2 DE 4');
  await p.click('[data-accion="atras"]');
  await p.fill('#brandName', '');
  await p.click('[data-accion="siguiente"]');
  revisa('[misión escudo] sin nombre no avanza', /nombre del club/.test(await p.textContent('.mision-error') || ''));
  await p.fill('#brandName', 'Halcones FC');
  for (let i = 0; i < 3; i++) await p.click('[data-accion="siguiente"]');
  revisa('[misión escudo] el último paso termina la misión', (await p.textContent('.mision-n')) === 'PASO 4 DE 4' && await p.isVisible('[data-accion="terminar"]'));
  await p.click('[data-accion="terminar"]');
  await p.waitForSelector('.mision-hecha', { timeout: 4000 }).catch(() => {});
  const b = await llamadas(p, 'v2_update_branding');
  revisa('[misión escudo] guarda la identidad y festeja', b.length === 1 && b[0].prm.branding.brand === 'Halcones FC' && await p.isVisible('.mision-hecha'), JSON.stringify(b.map(x => x.prm.branding?.brand)));
  await p.close();
}

await nav.close(); srv.close();
let mal = 0;
for (const r of revisiones) if (!r.ok) { mal++; console.error(` - ${r.nombre}${r.detalle ? ' :: ' + r.detalle : ''}`); }
if (errores.length) { console.error('ERRORES DEL NAVEGADOR:'); errores.forEach(e => console.error('   ' + e)); }
if (mal || errores.length) { console.error(`Primeros pasos humo FAILED · ${mal} de ${revisiones.length}, ${errores.length} errores`); process.exit(1); }
console.log(`Primeros pasos humo OK · ${revisiones.length} revisiones: camino de retos, botón grande, nivel y puntos, festejo de campeón, liga de registro, datos para cobrar y misiones (pago, club, aviso y escudo)`);
