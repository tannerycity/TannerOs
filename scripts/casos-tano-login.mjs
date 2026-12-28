/* Tano en el inicio de sesión (28/12/2026). Lo corre qa-humo-login-telefono.mjs
 * con la entrada REAL y un Supabase falso.
 *
 * Lo que se protege: cada estado sale de lo que pasa en la pantalla, los
 * resultados son los reales, el login no espera a Tano, y si Tano no carga se
 * entra igual. */
import fs from 'node:fs';
import { MENSAJES, acomodo, avance, estadoDe } from '../v2/tano-login.js';

export async function casosTanoLogin({ navegador, base, revisa, errores }) {
  // ---- La máquina, sola ----
  const tabla = [
    [{}, 'reposo'], [{ campo: 'texto' }, 'correo'], [{ campo: 'contrasena' }, 'contrasena'], [{ campo: 'mostrar' }, 'mostrar'],
    [{ campo: 'contrasena', ocupado: true }, 'cargando'], [{ campo: 'contrasena', fallo: 'triste' }, 'fallo'], [{ fallo: 'animo' }, 'animo'],
    [{ fallo: 'triste', ocupado: true }, 'cargando'], [{ entro: true, ocupado: true, fallo: 'triste' }, 'exito']
  ];
  for (const [e, va] of tabla) revisa(`[tano] ${JSON.stringify(e)} → ${va}`, estadoDe(e) === va, estadoDe(e));
  revisa('[tano] el cursor: principio 0, final 1, sin dato al centro', avance({ letra: 0, ancho: 200 }) === 0 && avance({ letra: 999, ancho: 200 }) === 1 && avance({ letra: NaN, ancho: 200 }) === .5 && avance({ letra: 3, ancho: 0 }) === .5);
  // El teclado: valores frontera (arriba de Tano, campo y botón, alto visible).
  for (const [e, va, que] of [
    [{ arriba: -100, campo: 170, boton: 230, alto: 435 }, -152, 'sobra lugar: baja y deja 52 arriba'],
    [{ arriba: 153, campo: 421, boton: 491, alto: 472, barras: 96 }, 127, 'el iPhone de la captura: caben los dos sobre las barras'],
    [{ arriba: 153, campo: 421, boton: 491, alto: 375, barras: 96 }, 149, 'si Safari ya descontó sus barras, también'],
    [{ arriba: 0, campo: 200, boton: 276, alto: 300 }, -12, 'el botón cabe exacto'],
    [{ arriba: 0, campo: 200, boton: 277, alto: 300 }, -52, 'por 1px no cabe: se queda el campo'],
    [{ arriba: 0, campo: 276, alto: 300 }, -12, 'el campo cabe exacto'],
    [{ arriba: 0, campo: 277, alto: 300 }, -11, 'por 1px no caben los dos: gana el campo'],
    [{ arriba: 0, campo: 400, alto: 300 }, 112, 'pantalla muy chica: gana el campo']
  ]) revisa(`[tano] teclado: ${que}`, acomodo(e) === va, String(acomodo(e)));
  const codigo = fs.readFileSync(new URL('../v2/tano-login.js', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
  revisa('[tano] nunca lee lo escrito, ni guarda, ni manda nada', !/\.value\b|FormData|localStorage|sessionStorage|fetch\(|sendBeacon|supabase/i.test(codigo));

  async function abre({ liga = '/', reducido = false, corta = null, tarda = 0, iphone = false } = {}) {
    const ctx = await navegador.newContext({ viewport: { width: 390, height: iphone ? 760 : 844 }, ...(iphone && { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1' }), reducedMotion: reducido ? 'reduce' : 'no-preference' });
    const p = await ctx.newPage(); const pidio = [];
    p.on('pageerror', e => errores.push('[tano] pageerror: ' + e.message));
    p.on('request', r => { if (/tano/.test(r.url()) && !/tano-lugar/.test(r.url())) pidio.push(r.url()); });
    if (iphone) await p.addInitScript(() => {
      const v = Object.assign(new EventTarget(), { height: 760, width: 390, offsetTop: 0, offsetLeft: 0, scale: 1 });
      Object.defineProperty(window, 'visualViewport', { value: v }); Object.defineProperty(screen, 'height', { get: () => 852 });
    });
    await p.addInitScript(() => {
      let s = null;
      const R = { v2_my_context: [{ user_id: 'u1', display_name: 'Ana', organization_id: 'o1', organization_name: 'Tannery City FC', role: 'Presidencia', is_owner: true }], v2_my_navigation: [],
        v2_public_context: { slug: 'tannery-city-fc', organizationName: 'Tannery City FC', whatsappNumber: '524770000000' }, v2_portal_home: { guardian: { name: 'Ana Prueba' }, organization: { name: 'Tannery City FC' }, players: [{ id: 'p1', first_name: 'Gael', last_name: 'Prueba', category: 'T10', balance: 0 }] } };
      window.__fakeSupabase = {
        auth: {
          getSession: async () => ({ data: { session: s } }), getUser: async () => ({ data: { user: s?.user || null } }),
          onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
          signInWithPassword: async ({ password }) => {
            await new Promise(r => setTimeout(r, 500));
            if (password !== 'Buena-2026') return { data: {}, error: { message: 'Invalid login credentials' } };
            s = { user: { id: 'u1', app_metadata: {} } }; return { data: {}, error: null };
          }
        },
        rpc: async n => ({ data: R[n] ?? null, error: null }), functions: { invoke: async () => ({ data: {} }) }, storage: { from: () => ({ createSignedUrl: async () => ({ data: null }) }) }, channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel() {}
      };
    });
    await p.route('**/v2/supabase-client.js', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: 'export function createClient(){ return window.__fakeSupabase; }' }));
    await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
    if (tarda) await p.route(/brand\/tano\/|v2\/tano-login\.js/, async r => { await new Promise(x => setTimeout(x, tarda)); await r.continue().catch(() => {}); });
    if (corta) await p.route(corta, r => r.abort());
    await p.goto(base + liga, { waitUntil: 'load' });
    return { p, pidio, cierra: () => ctx.close() };
  }
  const login = p => p.click('#abreStaff').then(() => p.waitForSelector('#email', { state: 'visible' }));
  const estado = (p, va) => p.waitForFunction(v => document.querySelector('.tano-login')?.dataset.estado === v, va, { timeout: 4000 }).then(() => true, () => false);
  const globo = p => p.evaluate(() => { const g = document.querySelector('.tano-globo.ver'); return g?.textContent || ''; });

  async function completo() {
    const { p, pidio, cierra } = await abre();
    await p.waitForTimeout(400);
    revisa('[tano] Home no baja a Tano hasta que se toca "Soy del staff"', pidio.length === 0, pidio.join(' '));
    await login(p); await p.waitForSelector('.tano-login svg');
    revisa('[tano] saluda', await globo(p) === MENSAJES.bienvenida, await globo(p));
    revisa('[tano] un lector de pantalla no lo lee, y no recibe toques ni foco', await p.evaluate(() => { const t = document.querySelector('.tano-login'); return t.getAttribute('aria-hidden') === 'true' && getComputedStyle(t).pointerEvents === 'none' && !t.querySelector('a,button,input,[tabindex]'); }));
    revisa('[tano] no pisa los campos ni hace la página más ancha', await p.evaluate(() => document.querySelector('.tano-login svg').getBoundingClientRect().bottom < document.querySelector('#email').getBoundingClientRect().top && document.documentElement.scrollWidth <= innerWidth));
    await p.focus('#email'); revisa('[tano] correo', await estado(p, 'correo'));
    const mira = () => p.evaluate(() => Number(/translate\((-?[\d.]+)/.exec(document.querySelector('[data-pupila="i"]').getAttribute('transform'))[1]));
    await p.waitForTimeout(700); const izq = await mira();
    await p.fill('#email', 'entrenador.tanner@correo.com'); await p.waitForTimeout(700); const der = await mira();
    revisa('[tano] sus pupilas siguen al cursor de izquierda a derecha', der > izq + 8, `${izq} → ${der}`);
    await p.keyboard.press('Tab'); revisa('[tano] con el teclado llega a la contraseña y se tapa', await p.evaluate(() => document.activeElement.id) === 'password' && await estado(p, 'contrasena'));
    revisa('[tano] promete no mirar', await globo(p) === MENSAJES.contrasena, await globo(p));
    await p.click('.tc-ver'); revisa('[tano] mostrar: sigue tapado', await estado(p, 'mostrar') && await p.getAttribute('#password', 'type') === 'text');
    await p.click('.tc-ver'); await estado(p, 'contrasena');
    await p.fill('#password', 'mala-mala'); await p.keyboard.press('Enter');
    revisa('[tano] espera mientras se valida', await estado(p, 'cargando'));
    revisa('[tano] si no entró, primero triste', await estado(p, 'fallo') && await p.isVisible('#authMessage'));
    revisa('[tano] y luego anima', await estado(p, 'animo') && await globo(p) === MENSAJES.animo, await globo(p));
    await p.fill('#password', 'Buena-2026'); revisa('[tano] al volver a escribir se tapa otra vez', await estado(p, 'contrasena'));
    await p.keyboard.press('Enter');
    await p.waitForSelector('#appView:not(.hidden)', { timeout: 5000 });
    const gol = await p.waitForSelector('.tano-gol', { state: 'attached', timeout: 1500 }).then(() => true, () => false);
    revisa('[tano] entró de verdad: gol encima de la app ya abierta', gol && await estado(p, 'exito') && await globo(p) === MENSAJES.exito, await globo(p));
    revisa('[tano] el gol no estorba al dedo', await p.evaluate(() => !document.elementFromPoint(innerWidth / 2, innerHeight - 60)?.closest('.tano-gol')));
    revisa('[tano] y se va solo', await p.waitForSelector('.tano-gol', { state: 'detached', timeout: 5000 }).then(() => true, () => false));
    await cierra();
  }
  async function roto(nombre, corta) {
    const { p, cierra } = await abre({ corta });
    await login(p); await p.waitForTimeout(600);
    const sin = await p.evaluate(() => !document.querySelector('.tano-login') && !document.querySelector('.con-tano'));
    await p.fill('#email', 'ana'); await p.fill('#password', 'Buena-2026'); await p.keyboard.press('Enter');
    const entro = await p.waitForSelector('#appView:not(.hidden)', { timeout: 6000 }).then(() => true, () => false);
    revisa(`[tano] sin ${nombre}: no aparece y se entra`, sin && entro, `sin Tano ${sin}, entró ${entro}`);
    await cierra();
  }
  async function quietecito() {
    const { p, cierra } = await abre({ reducido: true });
    await login(p); await p.waitForSelector('.tano-login svg'); await p.focus('#password'); await estado(p, 'contrasena');
    const r = await p.evaluate(async () => {
      const g = document.querySelectorAll('[data-guante="i"]')[1], a = g.getAttribute('transform'); await new Promise(x => setTimeout(x, 300));
      return { igual: a === g.getAttribute('transform'), anim: getComputedStyle(document.querySelector('[data-respira]')).animationName };
    });
    revisa('[tano] con "reducir movimiento" cambia de pose sin animarse', r.igual && r.anim === 'none', JSON.stringify(r));
    await cierra();
  }
  // El botón no se mueve debajo del dedo cuando Tano llega tarde (28/12/2026).
  async function llegaTarde(liga, boton, prepara) {
    const { p, cierra } = await abre({ liga, tarda: 3000 });
    await prepara(p); await p.waitForTimeout(900);
    const donde = () => p.evaluate(s => { const c = document.querySelector(s).getBoundingClientRect(); return [c.left, c.top, c.width].map(Math.round); }, boton);
    const aun = await p.locator('.tano-login').count() === 0, antes = await donde();
    await p.waitForSelector(".tano-login svg", { timeout: 9000 }); await p.waitForTimeout(200);
    const despues = await donde();
    revisa(`[tano] ${boton}: llega tarde y el botón no se mueve`, aun && antes.every((n, i) => Math.abs(n - despues[i]) <= 1), `${aun} ${antes} → ${despues}`);
    await cierra();
  }
  // Con el teclado abierto se ven los dos: Tano y lo que se escribe (28/12/2026).
  // El iPhone de verdad no encoge la página: tapa su mitad de abajo y encima flotan
  // la dirección de Safari y la barra del teclado. La página cabe entera, así que
  // si no se le hace lugar no tiene a dónde subir.
  async function iPhone(liga, campo, boton, corrido) {
    const { p, cierra } = await abre({ liga, iphone: true });
    await p.waitForSelector('.tano-login svg'); await p.waitForTimeout(400);
    await p.evaluate(([c, o]) => { const v = window.visualViewport; v.height = 472; v.offsetTop = o; document.querySelector(c).focus({ preventScroll: true }); v.dispatchEvent(new Event('resize')); }, [campo, corrido]);
    await p.waitForTimeout(900);
    const m = await p.evaluate(([c, b]) => { const y = s => document.querySelector(s).getBoundingClientRect(), o = window.visualViewport.offsetTop; return [y('.tano-login svg').top - o, y(c).bottom - o, y(b).bottom - o, scrollY]; }, [campo, boton]);
    revisa(`[tano] iPhone${corrido ? ' ya corrido' : ''}, ${campo}: Tano, el campo y el botón quedan sobre las barras`, m[0] >= 0 && m[2] <= 472 - 96 + 4, m.map(Math.round).join());
    if (process.env.SHOTS && !corrido) await p.screenshot({ path: `${process.env.SHOTS}/iphone${campo.replace('#', '-')}.png`, clip: { x: 0, y: 0, width: 390, height: 472 } });
    await p.evaluate(() => { const v = window.visualViewport; v.height = 760; v.offsetTop = 0; v.dispatchEvent(new Event('resize')); }); await p.waitForTimeout(400);
    revisa(`[tano] iPhone, ${campo}: al cerrar el teclado se quita el hueco`, await p.evaluate(() => !document.querySelector('.tano-login') || document.documentElement.scrollHeight < 1100), await p.evaluate(() => document.documentElement.scrollHeight));
    await cierra();
  }
  async function conTeclado(liga, campo, prepara) {
    const { p, cierra } = await abre({ liga });
    await p.evaluate(() => Object.defineProperty(screen, 'height', { get: () => 844 }));
    await prepara(p); await p.waitForSelector('.tano-login svg'); await p.waitForTimeout(400);
    if (/familias/.test(liga)) revisa(`[tano] ${campo}: el escudo no sale cortado`, await p.evaluate(() => { scrollTo(0, 0); return document.querySelector('#loginView .fam-auth-escudo').getBoundingClientRect().top >= 8; }));
    await p.focus(campo); await p.setViewportSize({ width: 390, height: 435 });
    await p.evaluate(c => document.querySelector(c).scrollIntoView({ block: 'center' }), campo); // así sube la página el iPhone
    const seVen = await p.waitForFunction(c => document.querySelector('.tano-login svg').getBoundingClientRect().top >= 8 && document.querySelector(c).getBoundingClientRect().bottom <= innerHeight - 8, campo, { timeout: 4000 }).then(() => true, () => false);
    revisa(`[tano] ${campo}: con el teclado abierto no se tapa`, seVen, await p.evaluate(c => [document.querySelector('.tano-login svg').getBoundingClientRect().top, document.querySelector(c).getBoundingClientRect().bottom].join(), campo));
    await cierra();
  }
  async function otroClub() {
    const { p, pidio, cierra } = await abre({ liga: '/?club=otro-club' });
    await login(p); await p.waitForTimeout(600);
    revisa('[tano] en otro club no sale', await p.evaluate(() => !document.querySelector('.tano-login')) && !pidio.some(u => /brand\/tano/.test(u)));
    await cierra();
  }
  async function familias() {
    const { p, cierra } = await abre({ liga: '/v2/familias/' });
    await p.waitForSelector('.fam-auth-card .tano-login svg', { timeout: 6000 });
    revisa('[tano] familias: saluda desde "Es mi primera vez"', await p.isVisible('#modoNuevo') && await globo(p) === MENSAJES.bienvenida);
    await p.click('.fam-modo [data-modo="entrar"]'); revisa('[tano] familias: teléfono o correo', await estado(p, 'correo'));
    revisa('[tano] familias: no tapa las pestañas ni ensancha la página', await p.evaluate(() => { const t = document.querySelector('.fam-modo').getBoundingClientRect(); return document.elementFromPoint(t.right - 40, t.top + 10)?.matches('[data-modo="entrar"]') && document.documentElement.scrollWidth <= innerWidth; }));
    await p.fill('#email', '4771234567'); await p.focus('#password'); revisa('[tano] familias: contraseña, se tapa', await estado(p, 'contrasena'));
    await p.click('.fam-ver'); revisa('[tano] familias: "Ver", sigue tapado', await p.getAttribute('#password', 'type') === 'text' && !['correo', 'reposo'].includes(await p.getAttribute('.tano-login', 'data-estado')));
    await p.click('.fam-ver'); await p.fill('#password', 'mala-mala'); await p.keyboard.press('Enter');
    revisa('[tano] familias: valida, se entristece y anima', await estado(p, 'cargando') && await estado(p, 'fallo') && await estado(p, 'animo'));
    await p.fill('#password', 'Buena-2026'); await p.keyboard.press('Enter');
    const gol = await p.waitForSelector('.tano-gol', { state: 'attached', timeout: 6000 }).then(() => true, () => false);
    revisa('[tano] familias: gol con el portal ya abierto', gol && await p.isVisible('#appView') && await globo(p) === MENSAJES.exito);
    await cierra();
  }
  const entrar = p => p.click('.fam-modo [data-modo="entrar"]');
  await Promise.all([iPhone('/v2/familias/', '#telNuevo', '#pideLiga', 0), iPhone('/v2/familias/', '#telNuevo', '#pideLiga', 60), conTeclado('/v2/familias/', '#telNuevo', async () => {}), conTeclado('/v2/familias/', '#password', entrar), conTeclado('/', '#password', login), llegaTarde('/', '#authSubmit', login), llegaTarde('/v2/familias/', '#loginSubmit', p => p.click('.fam-modo [data-modo="entrar"]')), familias(), completo(), roto('su código', '**/v2/tano-login.js'), roto('sus dibujos', '**/brand/tano/**'), quietecito(), otroClub()]);
}
