// Portal de familias, fase 1, en Chromium con Supabase falso (18/10/2026).
//
// "Quiero que la gente ya empiece a meterse." Revisa:
//   /invitaciones/  el avance (con cuenta / total), los filtros, invitar por
//                   WhatsApp (liga personal + mensaje), el envío rápido una por
//                   una y que sin permiso se ve el aviso.
//   /familias/      entrar con el teléfono como venga escrito, "¿Olvidaste tu
//                   contraseña?", la liga de invitación (#i=token): ve de quién
//                   es tutora, crea su contraseña, entra y cae en su portal;
//                   una liga usada lo dice. Nada se sale a 390px.
import { chromium } from 'playwright-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';

const RAIZ = path.resolve(new URL('..', import.meta.url).pathname);
const T = { '.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json','.png':'image/png','.woff2':'font/woff2','.webmanifest':'application/manifest+json' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(RAIZ, p);
  if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end('no'); return; }
  r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;

const revisiones = [], errores = [];
const revisa = (n, ok, d = '') => revisiones.push({ nombre: n, ok, detalle: d });
const nav = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args: ['--no-sandbox'] });
const ORG = '3776f3a6-8c3d-4f46-bd03-5f1e59deb6f8';
const TOKEN = '0123456789abcdef'.repeat(4);

async function abre(ruta, opts = {}) {
  const p = await nav.newPage({ viewport: { width: opts.ancho || 390, height: 844 } });
  p.on('pageerror', e => errores.push(`pageerror: ${e.message}`));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errores.push(`console: ${m.text()}`); });
  await p.addInitScript(({ opts, ORG, TOKEN }) => {
    if (opts.conSesion) sessionStorage.setItem('__sesion', '1');
    const guarda = (n, prm) => { const l = JSON.parse(sessionStorage.getItem('__llamadas') || '[]'); l.push({ n, prm }); sessionStorage.setItem('__llamadas', JSON.stringify(l)); };
    window.__abiertas = [];
    window.open = () => { const w = { closed: false, location: { set href(v) { window.__abiertas.push(v); } }, close() { this.closed = true; } }; return w; };
    const tutores = [
      { id: 'g1', nombre: 'Adriana Elizabeth Sánchez', primerNombre: 'Adriana Elizabeth', telefono: '4773979631', hijos: [{ nombre: 'Jorge Alfonso', primerNombre: 'Jorge Alfonso', categoria: 'T10' }], tieneCuenta: false, invitada: null },
      { id: 'g2', nombre: 'Carlos Ruiz', primerNombre: 'Carlos', telefono: '4771112233', hijos: [{ nombre: 'Leo Ruiz', primerNombre: 'Leo', categoria: 'Baby Tanner' }], tieneCuenta: false, invitada: null },
      { id: 'g3', nombre: 'Laura Gómez', primerNombre: 'Laura', telefono: '4775556677', hijos: [{ nombre: 'Ana Gómez', primerNombre: 'Ana', categoria: 'T6' }], tieneCuenta: false, invitada: '2026-10-17T10:00:00Z' },
      { id: 'g4', nombre: 'Mich Enríquez', primerNombre: 'Mich', telefono: '4779998877', hijos: [{ nombre: 'Gianluca', primerNombre: 'Gianluca', categoria: 'T10' }], tieneCuenta: true, usuario: '4779998877', ultimaEntrada: new Date().toISOString() },
      { id: 'g5', nombre: 'Sin Tel', primerNombre: 'Sin', telefono: null, hijos: [{ nombre: 'Max', primerNombre: 'Max', categoria: 'T12' }], tieneCuenta: false }];
    // Ficha del Tanner (h180): cómo va cada hijo y las correcciones por revisar.
    if (opts.fichas) {
      const F = { g1: { estado: 'sin_empezar', faltan: 5 }, g2: { estado: 'a_medias', faltan: 2 }, g3: { estado: 'completa', faltan: 0 }, g4: { estado: 'a_medias', faltan: 3 }, g5: { estado: 'sin_empezar', faltan: 4 } };
      tutores.forEach(t => t.hijos.forEach((h, i) => { h.id = `${t.id}-h${i}`; h.ficha = F[t.id]; }));
    }
    window.__solicitudes = opts.fichas ? [
      { id: 's1', playerId: 'g4-h0', jugador: 'Gianluca', categoria: 'T10', campo: 'nombre', actual: 'Gianluca', pedido: { nombre: 'Gianluca Michel', apellidos: 'Enríquez' }, nota: 'Le falta su segundo nombre', at: '2026-12-27T10:00:00Z' },
      { id: 's2', playerId: 'g3-h0', jugador: 'Ana Gómez', categoria: 'T6', campo: 'fecha_nacimiento', actual: '2019-02-10', pedido: { fecha: '2019-02-01' }, nota: null, at: '2026-12-27T11:00:00Z' }] : [];
    const R = {
      v2_resolver_correccion_ficha: prm => { window.__solicitudes = window.__solicitudes.filter(x => x.id !== prm.solicitud_id); return { ok: true }; },
      v2_my_context: () => [{ user_id: 'u1', display_name: 'Mich', organization_id: ORG, organization_name: 'Tannery City FC', organization_slug: 'tannery-city-fc', role: opts.rol || 'Presidencia', is_owner: !opts.rol }],
      v2_my_navigation: () => ['inicio', 'usuarios'].map(c => ({ module_code: c, enabled: true, can_read: true, can_write: true })),
      v2_family_portal_overview: () => { if (opts.rol) throw new Error('Not authorized'); return { total: 5, conCuenta: 1, entraron30: 1, invitadas: 1, tutores: JSON.parse(JSON.stringify(tutores)), solicitudes: JSON.parse(JSON.stringify(window.__solicitudes)) }; },
      v2_family_invite_link: prm => { const t = tutores.find(x => x.id === prm.guardian_id); return { token: TOKEN, purpose: t.tieneCuenta ? 'reset' : 'invite', telefono: t.telefono, usuario: t.usuario || t.telefono }; },
      v2_public_context: () => ({ organizationId: ORG, organizationName: 'Tannery City FC', slug: 'tannery-city-fc', whatsappNumber: '524792651338' }),
      v2_public_family_invite: () => opts.usada ? { valid: false, reason: 'used' } : { valid: true, purpose: 'invite', primerNombre: 'Adriana Elizabeth Sánchez Alvarado', club: 'Tannery City FC', usuario: '4773979631', hijos: [{ primerNombre: 'Adrian Mateo', categoria: 'T6' }, { primerNombre: 'Jorge Alfonso', categoria: 'T10' }] },
      v2_public_family_login: prm => ({ login: prm.contrasena === 'Buena-1850' ? '4773979631@familias.tanneros.invalid' : null }),
      v2_save_my_contact_email: prm => ({ ok: true, email: prm.email }),
      v2_portal_home: () => { if (opts.caido && !window.__reintento) throw new Error('Failed to fetch'); return { guardian: { name: 'Adriana Elizabeth Sánchez', phone: '+524773979631', email: null }, organization: { name: 'Tannery City FC', whatsapp: '524792651338', transfer: { bank: 'Banregio / Hey Banco', clabe: '167210000079567650', holder: 'Proyecto Leyenda SA de CV' } }, players: [{ id: 'p1', first_name: 'Jorge Alfonso', last_name: 'Sánchez', category: 'T10', jersey_number: '9', ...(opts.debe ? { photo_bucket: 'tanneros-private', photo_thumb_path: 'organizations/o/players/p1/t.webp', photo_path: 'organizations/o/players/p1/p.webp' } : {}) }, ...(opts.hermanos ? [{ id: 'p2', first_name: 'Ana Sofía', last_name: 'Sánchez', category: 'T6' }] : [])] }; },
      // h128: lo que debe toda la familia, con el niño y el mes de cada concepto.
      v2_portal_family_online_payment: () => ({ enabled: true, total: 2300, credito: 200, hijos: [{ id: 'p2', nombre: 'Ana Sofía' }, { id: 'p1', nombre: 'Jorge Alfonso' }], cargos: [
        { chargeId: 'f1', playerId: 'p2', playerName: 'Ana Sofía', period: '2026-11-01', label: 'Mensualidad nov', amount: 400 },
        { chargeId: 'f2', playerId: 'p1', playerName: 'Jorge Alfonso', period: '2026-12-01', label: 'Mensualidad dic', amount: 750 },
        { chargeId: 'f3', playerId: 'p2', playerName: 'Ana Sofía', period: '2026-12-01', label: 'Mensualidad dic', amount: 750 },
        { chargeId: 'f4', playerId: 'p1', playerName: 'Jorge Alfonso', period: '2026-12-01', label: 'Recargo dic', amount: 100 },
        { chargeId: 'f5', playerId: 'p2', playerName: 'Ana Sofía', period: '2026-12-01', label: 'Recargo dic', amount: 100 },
        { chargeId: 'f6', playerId: 'p1', playerName: 'Jorge Alfonso', period: null, label: 'Inscripción', amount: 400 }] }),
      v2_portal_statement: () => ({ summary: { balance: opts.debe ? 1250 : 0 }, ledger: [], documents: [] }),
      v2_portal_paperwork: () => opts.debe ? { image_consent: { status: sessionStorage.getItem('__fotos') || 'sin_preguntar' }, consents: [{ code: 'reglamento', title: 'Reglamento del club', body: 'Texto', required: true, accepted_at: sessionStorage.getItem('__firmado') },
        ...(opts.juntos ? [{ code: 'codigo_jugador', title: 'Código del Jugador Tanner', body: 'Para la familia.\n\nVersión para el niño (60 segundos): «Soy Tanner. Me gusta jugar y ser equipo.»\n\nFÚTBOL CURTIDO', required: true, accepted_at: sessionStorage.getItem('__juntos') }] : [])] } : {},
      // Todo en un toque (08/12/2026): firmar y contestar las fotos desde Inicio.
      v2_portal_accept_consent: prm => { sessionStorage.setItem(prm.code === 'codigo_jugador' ? '__juntos' : '__firmado', '2026-12-08T12:00:00Z'); return { ok: true }; },
      v2_portal_decide_image_permissions: prm => { sessionStorage.setItem('__fotos', prm.decisiones.redes ? 'autoriza' : 'no_autoriza'); return { ok: true }; },
      v2_portal_avisos: () => [{ id: 'a1', title: 'No hay entrenamiento el lunes', body: 'Por el puente.', categoria: 'T10', author: 'Mich', publishedAt: new Date().toISOString(), unread: true },
                               { id: 'a2', title: 'Foto oficial', body: null, author: 'Mich', publishedAt: '2026-10-01T12:00:00Z', unread: false }],
      v2_portal_calendar: prm => { const m = new Date(); m.setDate(m.getDate() + 1); if (m.getMonth() !== new Date().getMonth()) { m.setDate(m.getDate() - 1); m.setHours(23, 59, 0, 0); } else m.setHours(17, 0, 0, 0); /* el último día del mes queda en hoy: a las 23:59 para no quedar en el pasado si la prueba corre en la tarde */ const desde = prm?.from_at ? new Date(prm.from_at) : new Date(0), c = new Date(desde.getFullYear(), desde.getMonth(), [20, 10].find(d => d !== new Date().getDate() && d !== m.getDate()), 9); // el cumple nunca cae hoy ni el día del entrenamiento: el calendario abre en hoy si hoy hay algo
        return [{ kind: 'session', title: 'Entrenamiento T10', starts_at: m.toISOString(), location: 'Cancha 1', category: 'T10', challenge: '1V1' }, { kind: 'birthday', title: 'Cumple Leo', starts_at: c.toISOString(), category: 'T10', mine: true }]
          .filter(e => !prm?.from_at || (new Date(e.starts_at) >= new Date(prm.from_at) && new Date(e.starts_at) < new Date(prm.to_at))); },
      v2_portal_parking: () => ({ price: 500, season: 2026, passes: opts.debe ? [
        { id: 'g1', folio: 'TC002', status: 'issued', season: 2026, plate: 'ABC189189', vehicle: 'Honda', expires_on: '2099-12-31', player: 'Jorge Alfonso Sánchez', balance: 0, verify_token: 'TokenDePrueba1234567890' },
        { id: 'g2', folio: 'TC003', status: 'approved', season: 2026, plate: 'XYZ123', vehicle: null, expires_on: '2099-12-31', player: 'Jorge Alfonso Sánchez', balance: 500, verify_token: 'OtroTokenDePrueba12345' },
        { id: 'g3', folio: 'TC001', status: 'revoked', season: 2026, plate: 'OLD111', close_reason: 'Cambio de auto', balance: 0 }] : [] }),
      v2_public_gafete: prm => prm.token === 'TokenDePrueba1234567890' ? { estado: 'vigente', club: 'Tannery City FC', placas: 'ABC189189', vehiculo: 'Honda', folio: 'TC002', temporada: 2026, vence: '2026-12-31', cortesia: false }
        : prm.token === 'OtroTokenDePrueba12345' ? { estado: 'no_disponible', club: 'Tannery City FC', placas: 'XYZ123', folio: 'TC003', temporada: 2026 } : { estado: 'no_valido' },
      v2_portal_catalog: () => ({ products: ['Jersey Local', 'Jersey Visita', 'Short', 'Sudadera'].map((name, i) => ({ id: 'pr' + i, name, category: 'uniforme', price: 699, sizes: ['10', '12'], photo_bucket: 'tanneros-private', photo_thumb_path: 'organizations/o/products/pr' + i + '/t.webp' })), bundles: [] }),
      v2_portal_last_order: () => null,
      v2_portal_staff: () => [{ id: 's1', fullName: 'Christian Villalobos', title: 'Formador', level: 'formador', categories: ['T10'] }, { id: 's2', fullName: 'Brandon Andrade', title: 'Operaciones', level: 'direccion', categories: [] }],
      v2_portal_progress: () => ({ recent: [], evaluations: opts.debe ? [
        { date: '2026-10-05', by: 'Christian', scores: { tecnica: 3, valores: 5, intensidad: 2, mentalidad: 4, inteligencia: 3 } },
        { date: '2026-07-07', by: 'Michel', scores: { tecnica: 8, valores: 8, intensidad: 3, mentalidad: 7, inteligencia: 8 }, sports_objective: 'Mejorar su técnica individual' }] : [] }),
      // Expediente (08/12/2026): tiempo en el club, beca y sus avisos.
      v2_portal_expediente: () => ({ joined_at: '2025-03-10', beca: opts.debe ? { type: 'scholarship_partial', modality: 'academica', percentage: 25, monthly: 975, since: '2026-08-01', until: '2027-01-31', max_warnings: 3, warnings: [{ cause: 'ausentismo', at: '2026-11-03T12:00:00Z' }] } : null })
    };
    const sesion = () => sessionStorage.getItem('__sesion') ? { user: { id: 'u9', app_metadata: {} } } : (opts.staff ? { user: { id: 'u1' } } : null);
    window.__fakeSupabase = {
      auth: {
        getSession: async () => ({ data: { session: sesion() } }),
        getUser: async () => ({ data: { user: sesion()?.user || null } }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
        signInWithPassword: async prm => { guarda('signIn', prm); if (prm.password === 'mala') return { error: { message: 'Invalid login credentials' } }; sessionStorage.setItem('__sesion', '1'); return { data: {}, error: null }; },
        signOut: async () => { sessionStorage.removeItem('__sesion'); return {}; }, refreshSession: async () => ({})
      },
      functions: { invoke: async (n, o) => { guarda('fn:' + n, o.body); return { data: { ok: true, login: '4773979631@familias.tanneros.invalid', usuario: '4773979631' }, error: null }; } },
      rpc: async (n, prm) => { guarda(n, JSON.parse(JSON.stringify(prm || {}))); try { return { data: R[n] ? R[n](prm) : null, error: null }; } catch (e) { return { data: null, error: { message: e.message } }; } },
      from: () => ({ select() { return this; }, eq() { return this; }, then(r) { return Promise.resolve({ data: [], error: null }).then(r); } }),
      storage: { from: () => ({ createSignedUrls: async paths => ({ data: paths.map(path => ({ path, signedUrl: 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="50"><rect width="40" height="50" fill="' + (path.endsWith('p.webp') ? '#c6ac5c' : '#087486') + '"/></svg>') })), error: null }) }) }, channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel() {}
    };
  }, { opts, ORG, TOKEN });
  await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await p.route('**/v2/supabase-client.js', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: 'export function createClient(){ return window.__fakeSupabase; }' }));
  await p.goto(BASE + ruta, { waitUntil: 'domcontentloaded' });
  return p;
}
const llamadas = (p, n) => p.evaluate(n => JSON.parse(sessionStorage.getItem('__llamadas') || '[]').filter(x => x.n === n).map(x => x.prm), n);
const cabe = p => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);

{ // Staff: invitar familias
  const p = await abre('/v2/invitaciones/index.html', { staff: true });
  await p.waitForSelector('.inv-fam', { timeout: 6000 });
  if (process.env.QA_CAPTURA) await p.screenshot({ path: process.env.QA_CAPTURA, fullPage: true });
  // Misión (24/12/2026): título de misión y botones grandes con relieve.
  const alto = async sel => p.$$eval(sel, es => Math.max(0, ...es.map(e => e.getBoundingClientRect().height))).catch(() => 0);
  revisa('[misión] arriba dice "Invita a tus familias"', /Invita a tus familias/i.test(await p.textContent('.inv-hero h1')));
  revisa('[misión] "Invitar a las que faltan" es un botón grande (≥70px) y cada WhatsApp ≥56px', await p.isVisible('#invRapido') ? (await alto('#invRapido')) >= 70 && (await alto('.inv-lista [data-enviar]')) >= 56 : (await alto('.inv-lista [data-enviar]')) >= 56, `${await alto('#invRapido')} / ${await alto('.inv-lista [data-enviar]')}`);
  revisa('[staff] avance: 1 de 5 con cuenta', /1\s*de 5/.test(await p.textContent('#invAvance')), await p.textContent('#invAvance'));
  revisa('[staff] arranca en "Sin invitar" con las 2 que faltan', (await p.locator('.inv-fam').count()) === 2 && /Sin invitar\s*2/.test(await p.textContent('#invFiltros')));
  revisa('[staff] la tarjeta dice los hijos con su categoría', /Jorge \(T10\)/.test(await p.textContent('.inv-fam[data-id="g1"]')));
  await p.click('.inv-fam[data-id="g1"] [data-enviar]');
  await p.waitForFunction(() => window.__abiertas.length > 0, null, { timeout: 4000 });
  const url = (await p.evaluate(() => window.__abiertas))[0] || '';
  const texto = decodeURIComponent(url.split('text=')[1] || '');
  revisa('[staff] abre WhatsApp al teléfono del tutor', url.startsWith('https://wa.me/524773979631?text='), url.slice(0, 60));
  revisa('[staff] el mensaje saluda por su nombre y trae la liga personal', /^Hola Adriana, te saluda Tannery City FC/.test(texto) && texto.includes(`/familias/#i=${TOKEN}`) && /477 397 9631/.test(texto), texto);
  revisa('[staff] se pidió la liga de ese tutor', (await llamadas(p, 'v2_family_invite_link'))[0]?.guardian_id === 'g1');
  revisa('[staff] ya no aparece en "Sin invitar"', (await p.locator('.inv-fam').count()) === 1 && /Invitadas\s*2/.test(await p.textContent('#invFiltros')));
  // Envío rápido: la que queda.
  await p.click('#invRapido');
  await p.waitForSelector('.inv-envio-card [data-envio]');
  revisa('[rápido] una por una: 1 de 1 con su nombre', /1 de 1/.test(await p.textContent('.inv-envio-card')) && /Carlos Ruiz/.test(await p.textContent('.inv-envio-card')));
  await p.click('.inv-envio-card [data-envio]');
  await p.waitForSelector('.inv-envio-card [data-cerrar]:not(.inv-x)', { timeout: 4000 });
  revisa('[rápido] al terminar lo dice', /Ya les escribiste a 1 familia/.test(await p.textContent('.inv-envio-card')) && (await p.evaluate(() => window.__abiertas.length)) === 2);
  await p.click('.inv-envio-card [data-cerrar]');
  await p.click('[data-filtro="todas"]');
  revisa('[staff] a quien ya tiene cuenta se le manda la liga de contraseña', /Mandar liga de contraseña/.test(await p.textContent('.inv-fam[data-id="g4"]')));
  revisa('[staff] sin teléfono: copiar la liga', (await p.locator('.inv-fam[data-id="g5"] [data-copiar]').count()) === 1);
  revisa('[staff] cabe a 390px', await cabe(p));
  await p.close();
}

{ // Ficha del Tanner (h180): el club ve cómo va cada hijo, sin datos de salud
  const p = await abre('/v2/invitaciones/index.html', { staff: true, fichas: true });
  await p.waitForSelector('.inv-fichas-resumen', { timeout: 6000 });
  const resumen = (await p.textContent('.inv-fichas-resumen')).replace(/\s+/g, ' ');
  revisa('[ficha] conteo: 1 completa, 2 a medias, 2 sin empezar', /1\s*completas/.test(resumen) && /2\s*a medias/.test(resumen) && /2\s*sin empezar/.test(resumen), resumen);
  revisa('[ficha] las correcciones dicen qué pidieron', /Gianluca Michel Enríquez/.test(resumen) && /01\/02\/2019/.test(resumen) && /Le falta su segundo nombre/.test(resumen), resumen);
  await p.click('[data-filtro="ficha"]');
  revisa('[ficha] filtro "Ficha pendiente": 4 familias', (await p.locator('.inv-fam').count()) === 4 && /Ficha pendiente\s*4/.test(await p.textContent('#invFiltros')));
  revisa('[ficha] la tarjeta dice "A medias · faltan 3 datos"', /A medias · faltan 3 datos/.test(await p.textContent('.inv-fam[data-id="g4"]')));
  revisa('[ficha] recordar sólo a quien ya tiene cuenta', (await p.locator('[data-ficha-wa]').count()) === 1 && (await p.locator('.inv-fam[data-id="g4"] [data-ficha-wa]').count()) === 1);
  if (process.env.QA_CAPTURA) await p.screenshot({ path: process.env.QA_CAPTURA.replace(/\.png$/, '-fichas.png'), fullPage: true });
  await p.click('[data-ficha-wa="g4"]');
  await p.waitForFunction(() => window.__abiertas.length > 0, null, { timeout: 4000 });
  const wa = decodeURIComponent(((await p.evaluate(() => window.__abiertas))[0] || '').split('text=')[1] || '');
  revisa('[ficha] el recordatorio va a su WhatsApp, con el portal y sin datos de salud', (await p.evaluate(() => window.__abiertas))[0].startsWith('https://wa.me/524779998877') && /completar la ficha de Gianluca/.test(wa) && /\/familias\//.test(wa), wa);
  await p.click('[data-aprobar="s1"]');
  await p.waitForFunction(() => !document.querySelector('[data-sol="s1"]'), null, { timeout: 4000 });
  revisa('[ficha] Aprobar manda la decisión al servidor y la quita de la lista', JSON.stringify((await llamadas(p, 'v2_resolver_correccion_ficha'))[0]) === JSON.stringify({ organization_id: ORG, solicitud_id: 's1', aprobar: true, nota: null }));
  await p.click('[data-rechazar="s2"]');
  await p.waitForFunction(() => !document.querySelector('.inv-sol'), null, { timeout: 4000 });
  revisa('[ficha] Rechazar también', (await llamadas(p, 'v2_resolver_correccion_ficha'))[1]?.aprobar === false);
  revisa('[ficha] cabe a 390px', await cabe(p));
  await p.close();
}

{ // Sin permiso
  const p = await abre('/v2/invitaciones/index.html', { staff: true, rol: 'Operaciones' });
  await p.waitForSelector('#invDenied:not(.hidden)', { timeout: 6000 }).catch(() => {});
  revisa('[acceso] sin permiso ve el aviso', await p.isVisible('#invDenied'));
  for (let i = errores.length - 1; i >= 0; i--) if (errores[i] === 'pageerror: No access') errores.splice(i, 1);
  await p.close();
}

{ // Portal: entrar con el teléfono, y "¿Olvidaste tu contraseña?"
  const p = await abre('/v2/familias/index.html');
  await p.waitForSelector('#loginView:not(.hidden)', { timeout: 6000 });
  await p.waitForFunction(() => /Tannery City FC/.test(document.querySelector('[data-club]')?.textContent || ''), null, { timeout: 4000 }).catch(() => {});
  if (process.env.QA_CAPTURA) await p.screenshot({ path: process.env.QA_CAPTURA.replace(/\.png$/, '-login.png'), fullPage: true });
  // 24/12/2026: "todos son nuevos... déjalo más fácil". Abre en "Es mi primera vez".
  revisa('[primera vez] la pantalla abre en "Es mi primera vez", con 3 pasos', await p.isVisible('#modoNuevo') && await p.isHidden('#loginForm') && (await p.$$('.fam-primera-pasos li')).length === 3 && await p.getAttribute('.fam-modo [data-modo="nuevo"]', 'aria-selected') === 'true');
  await p.fill('#telNuevo', '477 555 0101');
  const pide = await p.getAttribute('#pideLiga', 'href');
  revisa('[primera vez] el botón grande pide su acceso por WhatsApp, con su celular', await p.isVisible('#pideLiga') && pide.startsWith('https://wa.me/524792651338') && /primera%20vez/.test(pide) && /477%20555%200101/.test(pide), pide);
  if (process.env.QA_CAPTURA) await p.screenshot({ path: process.env.QA_CAPTURA.replace('.png', '-primera-vez.png'), fullPage: true });
  await p.click('.fam-modo [data-modo="entrar"]');
  revisa('[login] dice el club y pide "Tu teléfono o correo"', /Tannery City FC/.test(await p.textContent('#loginView')) && /Tu teléfono o correo/.test(await p.textContent("#loginForm")) && await p.isVisible('#loginForm'));
  await p.fill('#email', '477 123 4567'); await p.fill('#password', 'mala');
  await p.click('[data-ver="password"]');
  revisa('[login] "Ver" enseña la contraseña', (await p.getAttribute('#password', 'type')) === 'text');
  await p.click('#loginSubmit');
  await p.waitForSelector('#loginMessage:not(.hidden)', { timeout: 4000 });
  revisa('[login] el teléfono como venga escrito se vuelve su usuario', (await llamadas(p, 'signIn'))[0]?.email === '4771234567@familias.tanneros.invalid', JSON.stringify(await llamadas(p, 'signIn')));
  revisa('[login] si falla, sugiere "¿Olvidaste tu contraseña?"', /Olvidaste/.test(await p.textContent('#loginMessage')));
  await p.click('#olvide');
  const wa = await p.getAttribute('#ayudaWa', 'href');
  revisa('[olvidé] WhatsApp al club con su teléfono', await p.isVisible('#ayudaAcceso') && wa.startsWith('https://wa.me/524792651338') && /477%20123%204567/.test(wa), wa);
  await p.click('#modoEntrar [data-modo="nuevo"]');
  revisa('[primera vez] desde "Entrar" se regresa a pedir el acceso', await p.isVisible('#modoNuevo') && await p.isHidden('#loginForm'));
  revisa('[login] cabe a 390px', await cabe(p));
  await p.close();
}

{ // Portal: la liga de invitación
  const p = await abre(`/v2/familias/index.html#i=${TOKEN}`);
  await p.waitForSelector('#inviteForm', { timeout: 6000 });
  if (process.env.QA_CAPTURA) await p.screenshot({ path: process.env.QA_CAPTURA.replace(/\.png$/, '-invitacion.png'), fullPage: true });
  revisa('[invitación] saluda con su primer nombre', /Hola, Adriana/.test(await p.textContent('#inviteCard')));
  revisa('[invitación] enseña a sus hijos con su categoría', JSON.stringify(await p.$$eval('.fam-inv-hijos li', l => l.map(x => x.innerText.replace(/\s+/g, ' ')))) === '["Adrian T6","Jorge T10"]');
  revisa('[invitación] su usuario es su teléfono', /477 397 9631/.test(await p.textContent('.fam-inv-usuario')) && /tu teléfono/.test(await p.textContent('.fam-inv-usuario')));
  await p.fill('#invPass', 'Tanner2026'); await p.fill('#invPass2', 'Tanner2027');
  await p.click('#invSubmit');
  revisa('[invitación] si no coinciden, lo dice', /no coinciden/.test(await p.textContent('#invMessage')) && (await llamadas(p, 'fn:family-access')).length === 0);
  await p.fill('#invPass2', 'Tanner2026');
  await p.fill('#invCorreo', 'adriana@');
  await p.click('#invSubmit');
  revisa('[invitación] un correo incompleto no envía', (await llamadas(p, 'fn:family-access')).length === 0);
  await p.fill('#invCorreo', ' Adriana@Correo.mx ');
  await p.click('#invSubmit');
  await p.waitForSelector('#appView:not(.hidden)', { timeout: 8000 }).catch(() => {});
  revisa('[invitación] guarda su correo (opcional) al entrar', (await llamadas(p, 'v2_save_my_contact_email'))[0]?.email === 'adriana@correo.mx', JSON.stringify(await llamadas(p, 'v2_save_my_contact_email')));
  const fn = (await llamadas(p, 'fn:family-access'))[0] || {};
  revisa('[invitación] manda el token y la contraseña', fn.action === 'claim' && fn.token === TOKEN && fn.password === 'Tanner2026', JSON.stringify(fn));
  revisa('[invitación] entra con el usuario que le dieron', (await llamadas(p, 'signIn')).at(-1)?.email === '4773979631@familias.tanneros.invalid');
  revisa('[invitación] cae en su portal y la liga sale de la barra', await p.isVisible('#appView') && !/#i=/.test(p.url()), p.url());
  await p.close();
}

{ // Una liga ya usada
  const p = await abre(`/v2/familias/index.html#i=${TOKEN}`, { usada: true });
  await p.waitForSelector('[data-ir-entrar]', { timeout: 6000 });
  revisa('[usada] dice que ya se usó y lleva a entrar', /ya se usó/.test(await p.textContent('#inviteCard')));
  await p.click('[data-ir-entrar]');
  await p.waitForSelector('#loginView:not(.hidden)', { timeout: 6000 }).catch(() => {});
  revisa('[usada] "Ir a entrar" abre el login', await p.isVisible('#loginView'));
  await p.close();
}

{ // Entrar con el correo: el servidor dice con qué cuenta (sólo si la contraseña es buena)
  const p = await abre('/v2/familias/index.html');
  await p.waitForSelector('#loginView:not(.hidden)', { timeout: 6000 });
  await p.click('.fam-modo [data-modo="entrar"]');
  await p.waitForSelector('#modoEntrar:not(.hidden) #email', { state: 'visible', timeout: 6000 });
  await p.fill('#email', ' Adriana@Correo.mx '); await p.fill('#password', 'Buena-1850');
  await p.click('#loginSubmit');
  await p.waitForSelector('#appView:not(.hidden)', { timeout: 15000 }).catch(() => {});
  revisa('[correo] pregunta al servidor con lo que escribió', (await llamadas(p, 'v2_public_family_login'))[0]?.identificador === ' Adriana@Correo.mx ');
  revisa('[correo] entra con la cuenta que le corresponde', (await llamadas(p, 'signIn'))[0]?.email === '4773979631@familias.tanneros.invalid', JSON.stringify(await llamadas(p, 'signIn')));
  revisa('[correo] cae en su portal', await p.isVisible('#appView'));
  await p.close();
}

{ // Sin señal: la sesión no se cierra, se reintenta
  const p = await abre('/v2/familias/index.html', { conSesion: true, caido: true });
  await p.waitForSelector('#famReintentar', { timeout: 6000 }).catch(() => {});
  revisa('[sin señal] dice que la sesión sigue abierta', /Tu sesión sigue abierta/.test(await p.textContent('#famBody')) && !(await p.isVisible('#loginView')));
  revisa('[sin señal] no cierra la sesión', await p.evaluate(() => !!sessionStorage.getItem('__sesion')));
  await p.close();
}

{ // Cuenta: Tu acceso, con qué entra y su correo
  const p = await abre('/v2/familias/index.html?tab=cuenta', { conSesion: true });
  // Rediseño 08/12/2026: "Tu acceso" vive en la pestaña Trámites de Cuenta.
  await p.waitForSelector('[data-cuenta="tramites"]', { timeout: 8000 });
  await p.click('[data-cuenta="tramites"]');
  await p.waitForSelector('#famAcceso', { timeout: 8000 });
  revisa('[acceso] dice que entra con su teléfono', /477 397 9631/.test(await p.textContent('#famAcceso')));
  revisa('[acceso] explica cuánto dura la sesión', /hasta que toques\s*Salir/.test(await p.textContent('#famAcceso')));
  await p.fill('#famCorreo', 'Adriana@Correo.mx'); await p.click('#famCorreoGuardar');
  await p.waitForFunction(() => /adriana@correo\.mx/.test(document.querySelector('#famAcceso')?.textContent || ''), null, { timeout: 4000 }).catch(() => {});
  revisa('[acceso] guarda el correo y ya entra con él', (await llamadas(p, 'v2_save_my_contact_email'))[0]?.email === 'adriana@correo.mx' && /tu correo\s*adriana@correo\.mx/.test(await p.textContent('#famAcceso')) && /Listo/.test(await p.textContent('#famCorreoMsg')));
  revisa('[acceso] cabe a 390px', await cabe(p));
  await p.close();
}

{ // Fase 2: Inicio con pendientes, avisos y lo próximo
  const p = await abre('/v2/familias/index.html', { conSesion: true, debe: true });
  await p.waitForSelector('.fam-pendientes', { timeout: 8000 });
  if (process.env.QA_CAPTURA) await p.screenshot({ path: process.env.QA_CAPTURA.replace(/\.png$/, '-inicio.png'), fullPage: true });
  revisa('[inicio] abre en Inicio y saluda a la tutora', await p.getAttribute('.fam-nav-item[data-tab="inicio"]', 'aria-current') === 'page' && /Adriana/.test(await p.textContent('.fam-inicio-hero')));
  revisa('[inicio] la ficha de su hijo con categoría y número', /Jorge/.test(await p.textContent('.fam-ficha')) && /T10 · #9/.test(await p.textContent('.fam-ficha')));
  const pend = await p.$$eval('.fam-pend', b => b.map(x => x.dataset.tipo));
  revisa('[un lugar] Pendientes sólo cobra: los trámites viven en "Completar ahora"', JSON.stringify(pend) === '["pago"]' && /Completar ahora · 2 pasos/.test(await p.textContent('[data-jugar]')), JSON.stringify(pend));
  revisa('[inicio] el pago dice cuánto', /\$1,250\.00/.test(await p.textContent('.fam-pend[data-tipo="pago"]')));
  // El último día del mes el entrenamiento de ejemplo se queda en hoy, para no salirse del mes del calendario.
  const manana = new Date(); manana.setDate(manana.getDate() + 1); const cuando = manana.getDate() === 1 ? 'Hoy' : 'Mañana';
  revisa(`[inicio] lo próximo: ${cuando.toLowerCase()}, con lugar`, (await p.textContent('.fam-prox')).includes(cuando) && /Cancha 1/.test(await p.textContent('.fam-prox')));
  revisa('[avisos] el nuevo se marca y dice su categoría', /Nuevo/.test(await p.textContent('.fam-aviso-item.nuevo')) && /Para T10/.test(await p.textContent('.fam-aviso-item.nuevo')));
  await p.waitForTimeout(300);
  revisa('[avisos] abrir Inicio los marca como vistos', (await llamadas(p, 'v2_portal_avisos_vistos')).length === 1);
  revisa('[push] ofrece activar los avisos en el celular', await p.isVisible('.fam-push [data-push]'));
  revisa('[inicio] cabe a 390px', await cabe(p));
  /* Todo en un toque (08/12/2026): el pago, la firma y las fotos se
     resuelven en Inicio, sin cambiar de pestaña. */
  const pagoInicio = await p.$$eval('.fam-pend[data-tipo="pago"] button, .fam-pend[data-tipo="pago"] a', els => els.map(e => e.textContent.replace(/\s+/g, ' ').trim()));
  if (process.env.QA_CAPTURA) await p.locator('.fam-pend[data-tipo="pago"]').screenshot({ path: process.env.QA_CAPTURA.replace(/\.png$/, '-inicio-pago.png') });
  revisa('[un lugar] en Inicio el pago es UN botón "Pagar", sin CLABE ni comprobante', JSON.stringify(pagoInicio) === '["Pagar $1,250.00"]', JSON.stringify(pagoInicio));
  revisa('[un toque] cabe a 390px', await cabe(p));
  await p.click('.fam-pend[data-tipo="pago"] [data-ir-pagar]');
  await p.waitForSelector('#famSaldo', { timeout: 4000 }).catch(() => {});
  revisa('[un lugar] "Pagar" lleva a Cuenta › Pagos, a su saldo', await p.getAttribute('.fam-nav-item[data-tab="cuenta"]', 'aria-current') === 'page' && await p.isVisible('#famSaldo'));
  await p.waitForSelector('#famComoPagar', { timeout: 4000 }).catch(() => {});
  revisa('[pagar] sin Mercado Pago, la transferencia es LA forma y va abierta', await p.getAttribute('#famComoPagar .fam-pago-trans', 'open') !== null);
  revisa('[pagar] enseña banco, CLABE en bloques y a nombre de quién', /1672 1000 0079 5676 50/.test(await p.textContent('#famComoPagar')) && /Banregio/.test(await p.textContent('#famComoPagar')) && /Proyecto Leyenda/.test(await p.textContent('#famComoPagar')));
  const waPago = decodeURIComponent(await p.getAttribute('#famComoPagar .fam-btn-wa', 'href') || '');
  revisa('[pagar] el comprobante va por WhatsApp con el mensaje escrito', waPago.startsWith('https://wa.me/524792651338?text=') && /Hola, soy Adriana, de la familia de Jorge \(T10\)\. Te mando el comprobante de mi pago por \$1,250\.00/.test(waPago), waPago);
  await p.evaluate(() => { navigator.clipboard.writeText = async t => { window.__copiado = t; }; });
  await p.click('[data-copiar-clabe]');
  revisa('[pagar] "Copiar" copia la CLABE sin espacios', await p.evaluate(() => window.__copiado) === '167210000079567650' && /Copiada/.test(await p.textContent('[data-copiar-clabe]')));
  revisa('[pagar] cabe a 390px', await cabe(p));
  /* Reacomodo 15/12/2026: Calendario, Parking y Escuela en la barra de abajo. */
  revisa('[barra] 6 secciones: Inicio, Mi Carrera, Calendario, Credencial, Escuela y Cuenta',
    JSON.stringify(await p.$$eval('.fam-nav-item', x => x.map(b => b.textContent.replace(/\d+/g, '').trim()))) === '["Inicio","Mi Carrera","Calendario","Credencial","Escuela","Cuenta"]');
  await p.click('.fam-nav-item[data-sub="calendario"]');
  await p.waitForSelector('.fam-cal-grid', { timeout: 4000 });
  revisa('[club] el calendario trae el entrenamiento', /Entrenamiento T10/.test(await p.textContent('#famBody')));
  await p.click('.fam-nav-item[data-sub="credencial"]');
  await p.waitForSelector('#famPedirGafete', { timeout: 4000 }).catch(() => {});
  revisa('[club] sin beneficios, Credencial abre Parking', await p.isVisible('#famPedirGafete') && await p.getAttribute('.fam-nav-item[data-sub="credencial"]', 'aria-current') === 'page');
  revisa('[atrás] se ve el botón Atrás fuera de Inicio', await p.isVisible('#famAtras'));
  await p.click('#famAtras');
  await p.waitForSelector('.fam-cal-grid', { timeout: 4000 }).catch(() => {});
  revisa('[atrás] Atrás regresa a la pantalla anterior (Calendario)', await p.getAttribute('.fam-nav-item[data-sub="calendario"]', 'aria-current') === 'page');
  await p.goBack();
  await p.waitForSelector('#famSaldo', { timeout: 4000 }).catch(() => {});
  revisa('[atrás] el botón del navegador también regresa, sin salir del portal', /\/familias\//.test(p.url()) && await p.getAttribute('.fam-nav-item[data-tab="cuenta"]', 'aria-current') === 'page');
  await p.close();
}

{ // Temporada Tanner (08/12/2026): los trámites como videojuego
  const p = await abre('/v2/familias/index.html', { conSesion: true, debe: true });
  await p.waitForSelector('.fam-temporada', { timeout: 8000 });
  const orden = await p.$$eval('#famBody section', s => s.map(x => x.className));
  revisa('[adn] Inicio trae el valor Tanner de la semana', await p.isVisible('.fam-adn-mini') && /Valor Tanner de la semana/.test(await p.textContent('.fam-adn-mini')));
  revisa('[P0] sin rango en la tarjeta del hijo mientras falten trámites', !(await p.$('.fam-ficha .fam-insignia')));
  revisa('[P0] el expediente no da puntos ni rangos', /Expediente de temporada/.test(await p.textContent('.fam-temporada')) && !/pts|Familia (Cantera|Titular|Capitán|Leyenda)|Jugar/.test(await p.textContent('.fam-temporada')));
  revisa('[juego] la temporada va arriba, antes de los pendientes', orden.findIndex(c => /fam-temporada/.test(c)) < orden.findIndex(c => /fam-pendientes/.test(c)), JSON.stringify(orden));
  revisa('[P0] "Completar ahora · 2 pasos": el pago no es un paso', /0 de 2 trámites listos/.test(await p.textContent('.fam-temporada')) && /Completar ahora · 2 pasos/.test(await p.textContent('[data-jugar]')));
  if (process.env.QA_CAPTURA) await p.screenshot({ path: process.env.QA_CAPTURA.replace(/\.png$/, '-temporada.png') });
  await p.click('[data-jugar]');
  await p.waitForSelector('#famMision .fam-mision-cuerpo[data-tipo="firma"]', { timeout: 4000 });
  revisa('[juego] la misión es una ventana con cabeza y cerrar', await p.isVisible('#famMision.modal-backdrop .ventana-cabeza .ventana-cerrar') && /Paso 1 de 2/.test(await p.textContent('.fam-mision-num')));
  revisa('[juego] trae el texto para leer ahí mismo', /Reglamento del club/.test(await p.textContent('#famMision')) && await p.isVisible('.fam-mision-texto'));
  await p.waitForTimeout(450);
  if (process.env.QA_CAPTURA) await p.screenshot({ path: process.env.QA_CAPTURA.replace(/\.png$/, '-mision.png') });
  revisa('[juego] cabe a 390px', await cabe(p));
  await p.click('[data-m="firmar"]');
  await p.waitForSelector('.fam-mision-cuerpo[data-tipo="fotos"]', { timeout: 4000 }).catch(() => {});
  revisa('[juego] firmar guarda, sin puntos, y pasa al siguiente', JSON.stringify(await llamadas(p, 'v2_portal_accept_consent')) === JSON.stringify([{ player_id: 'p1', code: 'reglamento' }]) && !(await p.$('.fam-mision-pts')) && !(await p.$('.fam-xp-flota')));
  revisa('[permisos] en el recorrido: 4 usos en una pantalla, ninguno marcado', (await p.$$('#famMision .fam-perm-fila')).length === 4 && !(await p.$('#famMision .fam-perm-op[aria-pressed="true"]')) && await cabe(p));
  await p.$$eval('#famMision .fam-perm-op[data-val="si"]', bs => bs.forEach(b => b.click()));
  await p.click('#famMision [data-perm-guardar]');
  await p.waitForSelector('.fam-victoria', { timeout: 5000 }).catch(() => {});
  revisa('[P0] las fotos se contestan y el pago NO aparece en el recorrido', JSON.stringify(await llamadas(p, 'v2_portal_decide_image_permissions')) === JSON.stringify([{ player_id: 'p1', decisiones: { club: true, redes: true, publicidad: true, patrocinadores: true } }]) && !(await p.$('.fam-mision-cuerpo[data-tipo="pago"]')));
  revisa('[juego] al terminar: "Expediente al día", sin rango ni puntos', await p.isVisible('.fam-victoria') && /Expediente al día/.test(await p.textContent('.fam-victoria')) && !/pts|rango|Leyenda/.test(await p.textContent('.fam-victoria')));
  await p.waitForTimeout(700);
  if (process.env.QA_CAPTURA) await p.screenshot({ path: process.env.QA_CAPTURA.replace(/\.png$/, '-victoria.png') });
  await p.click('.fam-victoria .fam-mision-btn');
  await p.waitForFunction(() => !document.getElementById('famMision'), null, { timeout: 4000 }).catch(() => {});
  const quedan = await p.$$eval('.fam-pend', b => b.map(x => x.dataset.tipo));
  revisa('[juego] al volver ya no están la firma ni las fotos', !(await p.$('#famMision')) && JSON.stringify(quedan) === '["pago"]', JSON.stringify(quedan));
  revisa('[juego] Escape no deja la página sin scroll', !(await p.evaluate(() => document.body.classList.contains('fam-sin-scroll'))));
  revisa('[insignia] con todo listo sale el sello "Expediente al día"', /Expediente al día/.test(await p.textContent('.fam-ficha .fam-insignia')));
  await p.click('.fam-nav-item[data-tab="progreso"]');
  await p.waitForSelector('.fam-player-profile .fam-insignia', { timeout: 5000 }).catch(() => {});
  revisa('[insignia] en la credencial de Mi Tanner', /Expediente al día/.test(await p.textContent('.fam-player-profile .fam-insignia').catch(() => '')));
  if (process.env.QA_CAPTURA) await p.screenshot({ path: process.env.QA_CAPTURA.replace(/\.png$/, '-insignia.png') });
  /* Guía Tanner y expediente (08/12/2026) */
  await p.waitForSelector('.fam-tiempo', { timeout: 5000 }).catch(() => {});
  revisa('[expediente] tiempo en el club en grande', /^\s*\d+\s*$/.test(await p.textContent('.fam-tiempo-cifra b').catch(() => '')) && /1 año y \d+ meses/.test(await p.textContent('.fam-tiempo')));
  revisa('[un lugar] Mi Tanner ya no repite la beca', !(await p.$('.fam-beca')) && !/Beca Lealtad/.test(await p.textContent('#famBody')));
  revisa('[expediente] cabe a 390px', await cabe(p));
  /* Foto, profes y valoración tipo futbolista (09/12/2026) */
  await p.waitForSelector('.fam-player-profile .fam-profile-photo img', { timeout: 5000 }).catch(() => {});
  revisa('[foto] sale la foto del niño en su credencial', await p.isVisible('.fam-player-profile button.fam-profile-photo img'));
  await p.click('.fam-player-profile [data-ver-foto]');
  await p.waitForSelector('#famFoto .fam-foto-marco img', { timeout: 4000 }).catch(() => {});
  revisa('[foto] al tocarla se abre en grande con la original', await p.isVisible('#famFoto .fam-foto-marco img') && await p.isVisible('#famFoto .ventana-cerrar') && (await llamadas(p, '__fotos')).length === 0 && await p.evaluate(() => (document.querySelector('#famFoto .fam-foto-marco img')?.naturalWidth || 0) > 0));
  if (process.env.QA_CAPTURA) { await p.waitForTimeout(400); await p.screenshot({ path: process.env.QA_CAPTURA.replace(/\.png$/, '-foto.png') }); }
  await p.keyboard.press('Escape');
  revisa('[foto] Escape la cierra', !(await p.$('#famFoto')) && !(await p.evaluate(() => document.body.classList.contains('fam-sin-scroll'))));
  await p.waitForSelector('.fam-profes', { timeout: 5000 }).catch(() => {});
  const profes = await p.textContent('.fam-profes').catch(() => '');
  revisa('[profes] formadores y dirección deportiva por su puesto, no "Operaciones"', /Formadores/.test(profes) && /Brandon Andrade\s*Dirección deportiva/.test(profes) && !/Operaciones/.test(profes), profes);
  revisa('[profes] organigrama como "Próximamente"', /Organigrama del club/.test(profes) && /Próximamente/.test(profes));
  revisa('[valoración] radar con la actual y la anterior', (await p.$$('.fam-valoracion:not(.anterior) .fam-radar .rad-ahora')).length === 1 && (await p.$$('.fam-valoracion:not(.anterior) .fam-radar .rad-antes')).length === 1);
  const sube = await p.getAttribute('.fam-valoracion:not(.anterior) [data-vertiente="valores"] .fam-val-tend', 'data-t').catch(() => '');
  const baja = await p.getAttribute('.fam-valoracion:not(.anterior) [data-vertiente="inteligencia"] .fam-val-tend', 'data-t').catch(() => '');
  revisa('[valoración] cada vertiente dice si subió o bajó (8/10 de antes = 4/5)', sube === 'sube' && baja === 'baja', `${sube} ${baja}`);
  revisa('[valoración] su fuerte va sobre 5, no sobre 10', /\/5/.test(await p.textContent('.fam-tablero-fuerte').catch(() => '')) && !/\/10/.test(await p.textContent('.fam-tablero-fuerte').catch(() => '')));
  revisa('[valoración] cabe a 390px', await cabe(p));
  if (process.env.QA_CAPTURA) { const el = await p.$('.fam-valoracion'); if (el) await el.screenshot({ path: process.env.QA_CAPTURA.replace(/\.png$/, '-valoracion.png') }); }
  if (process.env.QA_CAPTURA) await p.screenshot({ path: process.env.QA_CAPTURA.replace(/\.png$/, '-expediente.png'), fullPage: true });
  /* ADN Tanner (08/12/2026): lo que aprende en Mi Tanner, el índice en Club */
  revisa('[adn] Mi Tanner dice lo que aprende con las 5 del Perfil Tanner', (await p.$$('.fam-aprende-dims li')).length === 5 && /Tengo herramientas/.test(await p.textContent('.fam-aprende')));
  await p.click('.fam-aprende [data-ir-adn]');
  await p.waitForSelector('.fam-adn-valores', { timeout: 5000 }).catch(() => {});
  revisa('[adn] "Sus valores Tanner" abre Club › ADN Tanner', await p.getAttribute('[data-club="adn"]', 'aria-selected') === 'true');
  revisa('[adn] los 8 valores del Once Ideal, uno marcado como el de esta semana', (await p.$$('.fam-adn-valor')).length === 8 && (await p.$$('.fam-adn-valor.semana')).length === 1);
  revisa('[adn] índice: botones grandes y reglas hacia Centro Tanner', (await p.$$('.fam-adn-tile[href^="/centro-tanner/"]')).length === 6 && (await p.$$('.fam-adn-regla[href^="/centro-tanner/"]')).length === 8);
  revisa('[adn] sin puntos ni marcador', !/\+\d+|puntos|XP/.test(await p.textContent('#famBody')));
  revisa('[adn] cabe a 390px', await cabe(p));
  if (process.env.QA_CAPTURA) await p.screenshot({ path: process.env.QA_CAPTURA.replace(/\.png$/, '-adn.png'), fullPage: true });
  await p.click('details.fam-adn-dim[data-dim="mentalidad"] summary');
  revisa('[adn] tocar una dimensión enseña lo que observa su profe', await p.isVisible('details.fam-adn-dim[data-dim="mentalidad"] .fam-adn-dim-mas li'));
  await p.click('.fam-adn-valor[data-v="curtibrother"]');
  await p.waitForSelector('#famMision .fam-valor-hoja', { timeout: 4000 }).catch(() => {});
  revisa('[adn] cada valor abre su hoja: cancha, lo que forma y pregúntale hoy', /Curtibrother/.test(await p.textContent('#famMisionT')) && /Pregúntale hoy/.test(await p.textContent('.fam-valor-cuerpo')) && await p.isVisible('#famMision .ventana-cerrar'));
  if (process.env.QA_CAPTURA) { await p.waitForTimeout(600); await p.screenshot({ path: process.env.QA_CAPTURA.replace(/\.png$/, '-valor.png') }); }
  await p.click('[data-vh="sig"]');
  revisa('[adn] se recorre al siguiente valor', /Tribunero/.test(await p.textContent('#famMisionT')));
  await p.keyboard.press('ArrowLeft');
  revisa('[adn] con flechas también', /Curtibrother/.test(await p.textContent('#famMisionT')));
  await p.keyboard.press('Escape');
  revisa('[adn] Escape cierra y regresa el scroll', !(await p.$('#famMision')) && !(await p.evaluate(() => document.body.classList.contains('fam-sin-scroll'))));
  await p.click('.fam-nav-item[data-sub="guia"]');
  await p.click('[data-club="guia"]');
  await p.waitForSelector('.fam-j12', { timeout: 5000 });
  revisa('[guía] Conducta Tanner con liga a cada regla en Centro Tanner', (await p.$$('.fam-guia-reglas a[href^="/centro-tanner/p/"]')).length >= 5);
  revisa('[un lugar] la Guía ya no repite cómo pedir una beca', !(await p.$('#famGuiaBeca')) && !(await p.$('[data-guia-beca]')));
  revisa('[guía] qué pasa si hay una falta', /Revisión de permanencia/.test(await p.textContent('#famBody')) && /no sanciona al hijo/.test(await p.textContent('#famBody')));
  revisa('[guía] cabe a 390px', await cabe(p));
  if (process.env.QA_CAPTURA) await p.screenshot({ path: process.env.QA_CAPTURA.replace(/\.png$/, '-guia.png'), fullPage: true });
  await p.click('[data-j12]');
  await p.waitForSelector('#famMision [data-tipo="j12"]', { timeout: 4000 });
  revisa('[jugador 12] la situación abre en ventana con cerrar', await p.isVisible('#famMision.modal-backdrop .ventana-cerrar') && /Situación 1 de 7/.test(await p.textContent('.fam-mision-num')));
  await p.click('[data-op="1"]');
  revisa('[jugador 12] acertar explica por qué y liga a la regla', /Eso es Tanner/.test(await p.textContent('.fam-j12-porque')) && await p.getAttribute('.fam-j12-porque a', 'href') === '/centro-tanner/p/arbitros-y-rivales');
  await p.waitForTimeout(250);
  if (process.env.QA_CAPTURA) await p.screenshot({ path: process.env.QA_CAPTURA.replace(/\.png$/, '-j12.png') });
  await p.click('[data-j="sigue"]');
  await p.click('[data-op="0"]');
  revisa('[jugador 12] fallar no castiga: marca la correcta y explica', /respuesta Tanner/.test(await p.textContent('.fam-j12-porque')) && (await p.$$('.fam-j12-op.bien')).length === 1);
  for (let k = 2; k < 7; k++) { await p.click('[data-j="sigue"]'); await p.click('[data-op="1"]'); }
  await p.click('[data-j="sigue"]');
  await p.waitForSelector('.fam-victoria', { timeout: 3000 }).catch(() => {});
  const marca = await p.textContent('.fam-victoria').catch(() => '');
  revisa('[jugador 12] resultado con título', /Jugador 12 en forma|Jugador 12 de élite|pretemporada/.test(marca), marca.slice(0, 80));
  await p.click('.fam-victoria [data-j="cerrar"]');
  await p.waitForFunction(() => !document.getElementById('famMision'), null, { timeout: 3000 }).catch(() => {});
  revisa('[jugador 12] queda su marca en la Guía', /Tu marca: \d de 7/.test(await p.textContent('.fam-j12')) && !(await p.evaluate(() => document.body.classList.contains('fam-sin-scroll'))));
  /* Un lugar para la beca (10/12/2026): Cuenta › Beca */
  await p.click('.fam-nav-item[data-tab="cuenta"]');
  await p.click('[data-cuenta="becas"]');
  await p.waitForSelector('#famBecas', { timeout: 4000 }).catch(() => {});
  revisa('[beca] Cuenta › Beca: modalidad, pagas $975 al mes y 1 de 3 avisos', /Beca Académica/.test(await p.textContent('#famBecas')) && /Pagas\s*\$975\.00\s*al mes/.test(await p.textContent('#famBecas')) && !/25%/.test(await p.textContent('#famBecas')) && /1 de 3 avisos/.test(await p.textContent('#famBecas')) && /Asistencia/.test(await p.textContent('.fam-beca-avisos')));
  await p.click('[data-cuenta="tramites"]');
  await p.waitForSelector('[data-cuenta="tramites"][aria-selected="true"]', { timeout: 4000 }).catch(() => {});
  revisa('[un lugar] Trámites ya no trae la beca', !(await p.$('#famBecas')));
  revisa('[beca] cabe a 390px', await cabe(p));
  if (process.env.QA_CAPTURA) { await p.click('[data-cuenta="becas"]'); await p.waitForSelector('#famBecas'); await p.evaluate(() => scrollTo(0, 0)); await p.screenshot({ path: process.env.QA_CAPTURA.replace(/\.png$/, '-beca.png'), fullPage: true }); }
  /* Tienda con vitrina y una sola puerta (09/12/2026) */
  await p.click('.fam-nav-item[data-tab="inicio"]');
  await p.waitForSelector('[data-ir-tienda]', { timeout: 5000 });
  await p.click('[data-ir-tienda]');
  await p.waitForSelector('.fam-vit-foto.con-foto', { timeout: 5000 }).catch(() => {});
  revisa('[tienda] la vitrina enseña las fotos reales de la tienda', (await p.$$('.fam-vit-foto.con-foto')).length === 4);
  revisa('[tienda] una sola puerta a la tienda oficial', (await p.$$('[data-tienda-oficial]')).length === 1 && await p.getAttribute('[data-tienda-oficial]', 'href') === '/tienda');
  revisa('[tienda] cabe a 390px', await cabe(p));
  if (process.env.QA_CAPTURA) { await p.evaluate(() => scrollTo(0, 0)); await p.screenshot({ path: process.env.QA_CAPTURA.replace(/\.png$/, '-tienda.png') }); }
  /* Calendario en mes y gafete como pase (09/12/2026) */
  await p.click('.fam-nav-item[data-sub="calendario"]');
  await p.waitForSelector('.fam-cal-grid', { timeout: 5000 }).catch(() => {});
  revisa('[calendario] se ve el mes en cuadrícula, como el del staff', (await p.$$('.fam-cal-grid .fam-cal-dia:not(.blank)')).length >= 28 && (await p.$$('.fam-cal-sem')).length === 7);
  revisa('[calendario] el día con entrenamiento enseña su hora', (await p.$$('.fam-cal-chip')).length >= 1);
  revisa('[calendario] los cumpleaños salen con su pastel', (await p.$$('.fam-cal-grid .fam-cal-pastel')).length >= 1);
  await p.click('.fam-cal-dia:has(.fam-cal-chip)');
  revisa('[calendario] tocar el día enseña su agenda con el Reto', /Entrenamiento T10/.test(await p.textContent('.fam-cal-agenda')) && /Reto de la semana: 1V1/.test(await p.textContent('.fam-cal-agenda')));
  if (process.env.QA_CAPTURA) await p.screenshot({ path: process.env.QA_CAPTURA.replace(/\.png$/, '-calendario.png'), fullPage: true });
  await p.click('.fam-cal-filtro');
  revisa('[calendario] el interruptor quita los cumpleaños y se recuerda', (await p.$$('.fam-cal-grid .fam-cal-pastel')).length === 0 && await p.evaluate(() => localStorage.getItem('tc-familias-cumples')) === 'no');
  await p.click('.fam-cal-filtro');
  const mes = await p.textContent('.fam-cal-cab h2');
  await p.click('[data-mes="1"]');
  await p.waitForFunction(m => document.querySelector('.fam-cal-cab h2')?.textContent !== m, mes, { timeout: 4000 }).catch(() => {});
  revisa('[calendario] cambia de mes y pide sólo ese mes', (await p.textContent('.fam-cal-cab h2')) !== mes && (await llamadas(p, 'v2_portal_calendar')).some(x => new Date(x.from_at).getDate() === 1));
  revisa('[calendario] cabe a 390px', await cabe(p));
  await p.click('.fam-nav-item[data-sub="credencial"]');
  await p.waitForSelector('.fam-pase', { timeout: 5000 }).catch(() => {});
  const pases = await p.$$eval('.fam-pase', x => x.map(e => e.dataset.estado));
  revisa('[gafete] pases vigentes primero, el cancelado va a "anteriores"', JSON.stringify(pases) === '["vigente","por_pagar"]' && /OLD111/.test(await p.textContent('.fam-pase-viejos')), JSON.stringify(pases));
  // El QR se dibuja después (import dinámico): en el CI tarda más que aquí.
  await p.waitForSelector('.fam-pase[data-estado="vigente"] .fam-pase-qr svg', { timeout: 8000 }).catch(() => {});
  revisa('[gafete] el pase trae placas, auto y QR', /ABC189189/.test(await p.textContent('.fam-pase[data-estado="vigente"] .fam-pase-placa')) && /Honda/.test(await p.textContent('.fam-pase[data-estado="vigente"]')) && await p.isVisible('.fam-pase[data-estado="vigente"] .fam-pase-qr svg'));
  revisa('[gafete] el QR lleva a la verificación pública', String(await p.getAttribute('.fam-pase[data-estado="vigente"] .fam-pase-acciones a', 'href')).endsWith('/gafete/#TokenDePrueba1234567890'));
  revisa('[gafete] si falta pagar lo dice, lleva a pagar y no enseña QR', /Por pagar/.test(await p.textContent('.fam-pase[data-estado="por_pagar"]')) && await p.isVisible('.fam-pase[data-estado="por_pagar"] [data-pase-pagar]') && !(await p.$('.fam-pase[data-estado="por_pagar"] .fam-pase-qr')) && !(await p.$('.fam-pase[data-estado="por_pagar"] [data-pase-bajar]')));
  revisa('[gafete] "Solicitar otro gafete" está a un toque', /Solicitar otro gafete/.test(await p.textContent('#famPedirGafete summary')));
  revisa('[gafete] cabe a 390px', await cabe(p));
  if (process.env.QA_CAPTURA) await p.screenshot({ path: process.env.QA_CAPTURA.replace(/\.png$/, '-gafete.png'), fullPage: true });
  const [bajada] = await Promise.all([p.waitForEvent('download', { timeout: 12000 }).catch(() => null), p.click('[data-pase-bajar="g1"]')]);
  revisa('[gafete] "Guardar pase" descarga la imagen del pase', !!bajada && /^gafete-ABC189189\.png$/.test(bajada.suggestedFilename()));
  if (bajada && process.env.QA_CAPTURA) await bajada.saveAs(process.env.QA_CAPTURA.replace(/\.png$/, '-gafete-descarga.png'));
  await p.close();
}

{ // Cobro por familia (h128, 15/12/2026): hermanos Tanner pagan juntos, un total y un botón
  const p = await abre('/v2/familias/index.html', { conSesion: true, debe: true, hermanos: true });
  await p.waitForSelector('.fam-pend[data-tipo="pago"]', { timeout: 6000 });
  const pago = (await p.textContent('.fam-pend[data-tipo="pago"]')).replace(/\s+/g, ' ');
  revisa('[familia] Inicio: el botón ya trae el saldo a favor descontado', (await p.textContent('.fam-pend[data-tipo="pago"] [data-ir-pagar]')).trim() === 'Pagar $2,300.00' && /Saldo a favor −\$200\.00/.test(pago), pago);
  revisa('[familia] Inicio: un total por concepto, no "uno paga tanto y otro tanto"', /Saldo de la familia/.test(pago) && /Mensualidad dic \$1,500\.00/.test(pago) && !/Jorge \$/.test(pago), pago);
  await p.click('.fam-pend[data-tipo="pago"] [data-ir-pagar]');
  await p.waitForSelector('.fam-familia', { timeout: 5000 }).catch(() => {});
  const fam = (await p.textContent('.fam-familia').catch(() => '')).replace(/\s+/g, ' ');
  revisa('[familia] Cuenta: "Saldo de la familia" con los nombres en cada concepto', /Saldo de la familia/.test(fam) && /Mensualidad dic\s*Jorge y Ana/.test(fam), fam);
  // h134: $2,500 en cargos y $200 a favor → se pagan $2,300, no $2,500.
  revisa('[familia] descuenta el saldo a favor: se ve la línea y el total queda en $2,300', /Saldo a favor\s*ya descontado\s*−\$200\.00/.test(fam) && /\$2,300\.00/.test(fam) && !/\$2,500\.00/.test(fam), fam);
  revisa('[familia] un solo botón paga a los dos, ya con el saldo a favor', (await p.textContent('.fam-familia [data-familia]')).trim() === 'Pagar $2,300.00');
  revisa('[familia] cabe a 390px', await cabe(p));
  if (process.env.QA_CAPTURA) await p.screenshot({ path: process.env.QA_CAPTURA.replace(/\.png$/, '-familia.png'), fullPage: true });
  await p.click('.fam-familia [data-familia]');
  await p.waitForFunction(() => JSON.parse(sessionStorage.getItem('__llamadas') || '[]').some(x => x.n === 'fn:pago-en-linea'), null, { timeout: 4000 }).catch(() => {});
  const envio = (await llamadas(p, 'fn:pago-en-linea'))[0] || {};
  revisa('[familia] manda los 6 conceptos de los dos hermanos; el monto lo calcula el servidor', JSON.stringify(envio.chargeIds) === '["f1","f2","f3","f4","f5","f6"]' && envio.action === 'portal', JSON.stringify(envio));
  await p.close();
}

{ // Leer con el niño (08/12/2026): el Código del Jugador va al final y se lee juntos
  const p = await abre('/v2/familias/index.html', { conSesion: true, debe: true, juntos: true });
  await p.waitForSelector('.fam-temporada', { timeout: 8000 });
  const pend = await p.$$eval('.fam-pend', b => b.map(x => x.dataset.tipo));
  revisa('[juntos] en Inicio no se repite: va dentro de "Completar ahora · 3 pasos"', JSON.stringify(pend) === '["pago"]' && /Completar ahora · 3 pasos/.test(await p.textContent('[data-jugar]')), JSON.stringify(pend));
  await p.click('[data-jugar]');
  await p.waitForSelector('#famMision .fam-mision-cuerpo', { timeout: 4000 });
  await p.click('[data-m="firmar"]');
  await p.waitForSelector('.fam-mision-cuerpo[data-tipo="fotos"]', { timeout: 4000 });
  await p.$$eval('#famMision .fam-perm-op[data-val="si"]', bs => bs.forEach(b => b.click()));
  await p.click('#famMision [data-perm-guardar]');
  await p.waitForSelector('.fam-mision-nino', { timeout: 4000 }).catch(() => {});
  revisa('[juntos] es el último paso de papeles', /Léanlo juntos · Jorge/.test(await p.textContent('.fam-mision-kicker')) && /Paso 3 de 3/.test(await p.textContent('.fam-mision-num')));
  revisa('[juntos] la versión para el niño en grande y el código completo plegado', /Soy Tanner/.test(await p.textContent('.fam-mision-nino')) && !(await p.isVisible('.fam-mision-completo .fam-mision-texto')));
  revisa('[juntos] leer juntos es pedagógico y la firma es del tutor: "Acepto como tutor" y "Primero lo leo con Jorge"', /Acepto como tutor/.test(await p.textContent('[data-m="firmar"]')) && !/leímos/i.test(await p.textContent('#famMision')) && /no firma/.test(await p.textContent('#famMision')) && /Primero lo leo con Jorge/.test(await p.textContent('.fam-mision-cuerpo [data-m="saltar"]')));
  revisa('[juntos] cabe a 390px', await cabe(p));
  if (process.env.QA_CAPTURA) await p.screenshot({ path: process.env.QA_CAPTURA.replace(/\.png$/, '-juntos.png') });
  await p.click('.fam-mision-cuerpo [data-m="saltar"]');
  await p.waitForSelector('.fam-victoria', { timeout: 5000 }).catch(() => {});
  revisa('[juntos] "en otro momento" no firma y termina (sin pago)', !(await llamadas(p, 'v2_portal_accept_consent')).some(x => x.code === 'codigo_jugador') && await p.isVisible('.fam-victoria'));
  await p.click('.fam-victoria .fam-mision-btn');
  await p.waitForFunction(() => !document.getElementById('famMision'), null, { timeout: 4000 }).catch(() => {});
  await p.waitForSelector('[data-jugar]', { timeout: 4000 }).catch(() => {});
  revisa('[juntos] se queda pendiente: "Completar ahora · 1 paso"', /Completar ahora · 1 paso/.test(await p.textContent('[data-jugar]').catch(() => '')));
  await p.click('[data-jugar]');
  await p.waitForSelector('.fam-mision-nino', { timeout: 4000 }).catch(() => {});
  await p.click('[data-m="firmar"]');
  await p.waitForSelector('.fam-victoria', { timeout: 5000 }).catch(() => {});
  revisa('[juntos] "Acepto como tutor" lo acepta', (await llamadas(p, 'v2_portal_accept_consent')).some(x => x.code === 'codigo_jugador'));
  await p.close();
}

{ // Al día: sin pendientes lo dice
  const p = await abre('/v2/familias/index.html', { conSesion: true });
  await p.waitForSelector('.fam-pendientes', { timeout: 8000 });
  revisa('[inicio] el saludo es el título y el club va una sola vez', /Adriana/.test(await p.textContent('.fam-inicio-hero h1')) && !(await p.$('.fam-inicio-hero p')));
  revisa('[inicio] sin pendientes dice "Todo al día"', /Todo al día/.test(await p.textContent('.fam-pendientes')) && (await p.locator('.fam-pend').count()) === 0);
  await p.close();
}

{ // Gafete: la página pública que abre el QR (09/12/2026, h117)
  const p = await abre('/v2/gafete/index.html#TokenDePrueba1234567890', {});
  await p.waitForSelector('.cr-sello', { timeout: 6000 }).catch(() => {});
  const txt = await p.textContent('#crCard').catch(() => '');
  revisa('[gafete público] vigente: "Puede entrar" con placas, folio y temporada', /Puede entrar/.test(txt) && /ABC189189/.test(txt) && /TC002/.test(txt) && /2026/.test(txt), txt);
  revisa('[gafete público] no enseña nombre del niño ni dinero', !/Jorge|Sánchez|\$/.test(txt));
  revisa('[gafete público] pidió la verificación con el código del QR', (await llamadas(p, 'v2_public_gafete'))[0]?.token === 'TokenDePrueba1234567890');
  revisa('[gafete público] cabe a 390px', await cabe(p));
  if (process.env.QA_CAPTURA) await p.screenshot({ path: process.env.QA_CAPTURA.replace(/\.png$/, '-gafete-publico.png') });
  await p.close();
  const q = await abre('/v2/gafete/index.html#OtroTokenDePrueba12345', {});
  await q.waitForSelector('.cr-sello', { timeout: 6000 }).catch(() => {});
  revisa('[gafete público] sin pagar dice "No disponible" sin decir por qué', /No disponible/.test(await q.textContent('#crCard')) && !/pag/i.test(await q.textContent('.cr-sello')));
  await q.close();
  const r = await abre('/v2/gafete/index.html#corto', {});
  await r.waitForSelector('.cr-sello', { timeout: 6000 }).catch(() => {});
  revisa('[gafete público] código inválido: "no válido" sin preguntar al servidor', /no válido/.test(await r.textContent('#crCard')) && (await llamadas(r, 'v2_public_gafete')).length === 0);
  await r.close();
}

await nav.close(); srv.close();
let mal = 0;
for (const r of revisiones) if (!r.ok) { mal++; console.error(` - ${r.nombre}${r.detalle ? ' :: ' + r.detalle : ''}`); }
if (errores.length) { console.error('ERRORES DEL NAVEGADOR:'); errores.forEach(e => console.error('   ' + e)); }
if (mal || errores.length) { console.error(`Invitaciones humo FAILED · ${mal} de ${revisiones.length}, ${errores.length} errores`); process.exit(1); }
console.log(`Invitaciones humo OK · ${revisiones.length} revisiones: invitar por WhatsApp, envío rápido, entrar con el teléfono o el correo, sin señal sin cerrar sesión, Tu acceso, olvidé mi contraseña, la liga de invitación e Inicio con pendientes y avisos`);
