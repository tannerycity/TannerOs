/* =============================================================================
   TannerOS — Service Worker
   -----------------------------------------------------------------------------
   Administra únicamente el documento principal de TannerOS (/ y /index.html).
   Nunca conserva ni sirve shells legacy. Las rutas públicas quedan fuera.
   ========================================================================== */
const CACHE = 'tanneros-shell-final-20260821';
const SHELL_KEY = 'app-shell';
const NET_TIMEOUT_MS = 8000;
/* Con inicio guardado no se espera tanto (26/12/2026). Mich: "el home tarda en
   abrir". Quien ya nos visitó veía la pantalla vacía hasta 8 s con señal mala,
   teniendo el inicio en su teléfono. La red sigue yendo primero (con buena
   señal contesta antes de 1 s y nadie ve nada viejo); si se tarda más, sale el
   guardado y la versión nueva queda lista para la siguiente. */
const CON_GUARDADO_MS = 1000;
/* Los archivos de la página (19/11/2026). Presidencia mandó captura del inicio
   "en crudo": letras con serif, el logo con signo de interrogación e íconos
   enormes. Con señal mala, el service worker servía el HTML guardado, pero
   sus estilos, fuentes e imágenes no estaban guardados y también dependían de
   la red. Ahora:
     · Al guardar el inicio se guardan también los archivos que pide.
     · Los archivos con huella (?v=...) nunca cambian (la construcción les da
       una huella nueva cuando cambian), así que se sirven primero del
       guardado y, si no están, de la red.
   Sólo misma origen, sólo GET, sólo con ?v=. Nada de datos ni de Supabase. */
/* v2 (26/12/2026): un archivo guardado dañado o de otra versión dejaba muertas
   todas las pantallas menos el inicio, en cada visita. Cambiar el nombre tira
   lo guardado en todos los teléfonos (ver 'activate'). */
const ASSETS = 'tanneros-archivos-v2';
const MAX_ASSETS = 220;

self.addEventListener('install', (e) => {
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    // El caché de fotos (v2/photo-cache.js) no es del shell y no se poda aquí:
    // si se borrara en cada activación, las familias volverían a descargar la
    // foto de su hijo en cada visita, que es justo lo que evita.
    await Promise.all(keys
      .filter((k) => k !== CACHE && k !== ASSETS && !k.startsWith('tanneros-fotos-'))
      .map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (_) { /* payload no era JSON */ }
  const title = data.title || 'TannerOS';
  event.waitUntil(self.registration.showNotification(title, {
    body: data.body || '',
    icon: '/icon-192.png',
    // La insignia de Android sólo usa la silueta: con un cuadro lleno sale una mancha blanca.
    badge: '/icon-aviso-96.png',
    data: { url: data.url || '/' },
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url || '/';
  event.waitUntil((async () => {
    const clientList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of clientList) {
      if (client.url.startsWith(self.location.origin) && 'focus' in client) {
        await client.focus();
        if ('navigate' in client) await client.navigate(targetUrl);
        return;
      }
    }
    if (self.clients.openWindow) await self.clients.openWindow(targetUrl);
  })());
});

function isInternalAppNavigation(request) {
  if (request.method !== 'GET') return false;
  const isDocument = request.mode === 'navigate' || request.destination === 'document';
  if (!isDocument) return false;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return false;

  return url.pathname === '/' || url.pathname === '/index.html';
}

async function isCurrentTannerOSShell(response) {
  try {
    const html = await response.clone().text();
    return html.includes('id="authView"') && html.includes('id="appView"') && html.includes('tos-layout');
  } catch (_) {
    return false;
  }
}

function isFingerprintedAsset(request) {
  if (request.method !== 'GET') return false;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return false;
  return url.searchParams.has('v') && /\.(css|js|mjs|png|svg|jpg|jpeg|webp|woff2)$/i.test(url.pathname);
}

// Un script o un estilo que en realidad es una página (un aviso del servidor) no se guarda.
const esLoQueDice = (r) => !/text\/html/i.test(r.headers.get('content-type') || '');

async function guardaAsset(request, copia) {
  try { const cache = await caches.open(ASSETS); await cache.put(request, copia); await trimAssets(cache); } catch (_) { /* sin espacio: se sirve igual */ }
}

async function cacheFirstAsset(event) {
  const { request } = event;
  // Si el guardado del teléfono falla o no contesta, se va a la red: nunca detiene.
  const hit = await Promise.race([
    caches.open(ASSETS).then((c) => c.match(request)).catch(() => null),
    espera(1500).then(() => null)
  ]);
  if (hit && esLoQueDice(hit)) return hit;
  const fresh = await fetch(request);
  // Se guarda por detrás: la pantalla no espera al disco.
  if (fresh && fresh.ok && fresh.type === 'basic' && esLoQueDice(fresh)) event.waitUntil(guardaAsset(request, fresh.clone()));
  return fresh;
}

async function trimAssets(cache) {
  const keys = await cache.keys();
  const sobran = keys.length - MAX_ASSETS;
  for (let i = 0; i < sobran; i++) await cache.delete(keys[i]);
}

// Lo que pide el HTML del inicio: estilos, scripts, fuentes e imágenes con huella.
function assetsOf(html) {
  const urls = new Set();
  const re = /(?:href|src)="(\/[^"?#]+\.(?:css|js|png|svg|jpg|jpeg|webp|woff2)\?v=[^"]+)"/g;
  let m;
  while ((m = re.exec(html))) urls.add(m[1]);
  return [...urls];
}

async function precacheShellAssets(html) {
  try {
    const cache = await caches.open(ASSETS);
    for (const u of assetsOf(html)) {
      if (await cache.match(u)) continue;
      try { const r = await fetch(u); if (r.ok && esLoQueDice(r)) await cache.put(u, r); } catch (_) { /* se intenta la próxima vez */ }
    }
    await trimAssets(cache);
  } catch (_) { /* nunca tumba la navegación */ }
}

self.addEventListener('fetch', (event) => {
  if (isFingerprintedAsset(event.request)) {
    event.respondWith(cacheFirstAsset(event));
    return;
  }
  if (!isInternalAppNavigation(event.request)) return;
  event.respondWith(networkFirstInternalApp(event.request, event));
});

/* Sin señal (26/12/2026). Presidencia mandó captura de "No se pudo abrir
   TannerOS" con 4G: el sitio estaba bien, pero la red tardó más de 8 s y no
   había inicio guardado, así que se rendía aunque el internet sí funcionaba.
   Ahora:
     · La red nunca se corta. A los 8 s, si hay inicio guardado se sirve ese;
       si no, sale "La señal viene lenta" y la descarga sigue por detrás: en
       cuanto llega se guarda y la pantalla entra sola.
     · Sin red de verdad: "Se nos fue la señal", reintenta sola y entra sola
       cuando vuelve, con el balón entrando a la portería.
     · Con el escudo del club (del guardado del inicio) y sin foquitos ni
       "Conectado" (docs/REGLAS_UI.md §2). */
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
// La pantalla de "señal lenta" avisa cuando el inicio ya quedó guardado: la
// siguiente carga lo sirve sin volver a esperar 8 s a la red.
let servirGuardadoHasta = 0;
self.addEventListener('message', (e) => {
  if (e.data === 'tanneros:entra-con-guardado') servirGuardadoHasta = Date.now() + 15000;
});

async function networkFirstInternalApp(request, event) {
  const cache = await caches.open(CACHE);
  const red = fetch(request, { cache: 'no-store' });
  // Se registra antes que la carrera: así la copia se saca antes de que el
  // navegador lea la respuesta.
  const guarda = red.then(async (fresh) => {
    if (!fresh || !fresh.ok) return;
    const copia = fresh.clone();
    if (!(await isCurrentTannerOSShell(copia))) return;
    await cache.put(SHELL_KEY, copia.clone());
    await precacheShellAssets(await copia.text());
  }).catch(() => {});
  if (event && event.waitUntil) event.waitUntil(guarda);

  if (Date.now() < servirGuardadoHasta) {
    servirGuardadoHasta = 0;
    const listo = await cache.match(SHELL_KEY);
    if (listo && await isCurrentTannerOSShell(listo)) return listo;
  }

  const contesta = red.then((x) => ({ x }), () => ({ caida: true }));
  // Las ligas viejas (/?registro=1, /?pedido=1) redirigen: esa respuesta no
  // trae ok, pero es buena. Antes se tiraba y salía el inicio guardado.
  const sirve = (a) => a.x && (a.x.ok || a.x.type === 'opaqueredirect');

  const guardado = await cache.match(SHELL_KEY);
  const cached = guardado && await isCurrentTannerOSShell(guardado) ? guardado : null;
  // Una liga con parámetros puede redirigir: ésa sí espera a la red.
  const paciencia = cached && !new URL(request.url).search ? CON_GUARDADO_MS : NET_TIMEOUT_MS;
  const r = await Promise.race([contesta, espera(paciencia).then(() => ({ lenta: true }))]);
  if (sirve(r)) return r.x;
  if (cached) return cached;

  return new Response(paginaSinSenal(r.lenta ? 'lenta' : 'sin', await escudoGuardado()), {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }
  });
}

// El escudo dorado que guardó el inicio, como data: (sin red no hay otra forma).
async function escudoGuardado() {
  try {
    const cache = await caches.open(ASSETS);
    // La ruta va en dos partes a propósito: la construcción le pone ?v= a
    // toda ruta de archivo que encuentra, y aquí se compara sólo el pathname.
    const escudo = '/brand/' + 'crest-gold.png';
    const llave = (await cache.keys()).find((k) => new URL(k.url).pathname === escudo);
    if (!llave) return '';
    const buf = new Uint8Array(await (await cache.match(llave)).arrayBuffer());
    let bin = '';
    for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
    return `data:image/png;base64,${btoa(bin)}`;
  } catch (_) {
    return '';
  }
}

const ICONO_T = '<svg viewBox="0 0 512 512" aria-hidden="true"><path fill="#173d4c" d="M94 72c0-22.1 17.9-40 40-40h244c22.1 0 40 17.9 40 40v66c0 22.1-17.9 40-40 40h-72v221.8c0 14.4-7.7 27.7-20.2 34.8l-30 17.1-30-17.1a40 40 0 0 1-20.2-34.8V178H134c-22.1 0-40-17.9-40-40V72Z"/></svg>';
const BALON = '<svg viewBox="0 0 100 100" aria-hidden="true"><defs><clipPath id="bc"><circle cx="50" cy="50" r="47"/></clipPath></defs><circle cx="50" cy="50" r="47" fill="#fffdf8"/><g clip-path="url(#bc)" fill="#0b1418"><polygon points="50.0,33.0 66.2,44.7 60.0,63.8 40.0,63.8 33.8,44.7"/><polygon points="50.0,18.0 34.8,6.9 40.6,-10.9 59.4,-10.9 65.2,6.9"/><polygon points="80.4,40.1 86.2,22.2 105.1,22.2 110.9,40.1 95.7,51.2"/><polygon points="68.8,75.9 87.6,75.9 93.4,93.8 78.2,104.8 63.0,93.8"/><polygon points="31.2,75.9 37.0,93.8 21.8,104.8 6.6,93.8 12.4,75.9"/><polygon points="19.6,40.1 4.3,51.2 -10.9,40.1 -5.1,22.2 13.8,22.2"/></g><circle cx="50" cy="50" r="46" fill="none" stroke="#fffdf8" stroke-width="4"/></svg>';

function paginaSinSenal(modo, escudo) {
  const marca = escudo ? `<img src="${escudo}" alt="">` : ICONO_T;
  return `<!doctype html><html lang="es"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#07191e"><title>TannerOS</title>
<style>
  *{box-sizing:border-box}
  html,body{height:100%}
  body{margin:0;min-height:100vh;background:radial-gradient(120% 60% at 50% 0%,#12424e 0%,#07191e 62%);color:#fffdf8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:28px 24px calc(28px + env(safe-area-inset-bottom));text-align:center;overflow:hidden}
  .cancha{position:fixed;inset:0;pointer-events:none;opacity:.08}
  .cancha:before{content:"";position:absolute;left:50%;top:50%;width:240px;height:240px;margin:-120px 0 0 -120px;border:2px solid #fffdf8;border-radius:50%}
  .cancha:after{content:"";position:absolute;left:0;right:0;top:50%;border-top:2px solid #fffdf8}
  main{position:relative;width:100%;max-width:360px;display:flex;flex-direction:column;align-items:center}
  .escudo{width:104px;height:104px;border-radius:30px;background:#fffdf8;display:grid;place-items:center;box-shadow:0 8px 0 #c9b26a,0 18px 40px rgba(0,0,0,.4)}
  .escudo img,.escudo svg{width:70px;height:70px;object-fit:contain}
  .juego{position:relative;width:230px;height:92px;margin:18px 0 10px}
  .balon{position:absolute;left:84px;top:0;width:52px;height:52px}
  .balon svg{width:52px;height:52px;display:block}
  .sombra{position:absolute;left:92px;bottom:6px;width:36px;height:7px;border-radius:50%;background:rgba(0,0,0,.45)}
  .porteria{position:absolute;right:0;bottom:6px;width:76px;height:58px;border:3px solid #fffdf8;border-bottom:0;border-radius:4px 4px 0 0;opacity:0;background:repeating-linear-gradient(90deg,rgba(255,253,248,.22) 0 2px,transparent 2px 9px),repeating-linear-gradient(0deg,rgba(255,253,248,.22) 0 2px,transparent 2px 9px)}
  [data-modo="lenta"] .balon{animation:bota 1s ease-in-out infinite}
  [data-modo="lenta"] .sombra{animation:sombra 1s ease-in-out infinite}
  [data-modo="sin"] .balon{animation:rueda 2.6s ease-in-out infinite}
  [data-modo="sin"] .sombra{animation:rueda-sombra 2.6s ease-in-out infinite}
  [data-modo="gol"] .porteria{opacity:1;animation:red .5s ease-out .75s}
  [data-modo="gol"] .balon{animation:gol .85s cubic-bezier(.3,.7,.4,1) forwards}
  [data-modo="gol"] .sombra{animation:gol-sombra .85s cubic-bezier(.3,.7,.4,1) forwards}
  @keyframes bota{0%,100%{transform:translateY(0)}50%{transform:translateY(-30px) rotate(180deg)}}
  @keyframes sombra{0%,100%{transform:scale(1);opacity:.7}50%{transform:scale(.5);opacity:.3}}
  @keyframes rueda{0%,100%{transform:translateX(-40px) rotate(-200deg)}50%{transform:translateX(40px) rotate(200deg)}}
  @keyframes rueda-sombra{0%,100%{transform:translateX(-40px)}50%{transform:translateX(40px)}}
  @keyframes gol{0%{transform:translate(-80px,0) rotate(0)}50%{transform:translate(4px,-30px) rotate(400deg)}100%{transform:translate(82px,30px) scale(.75) rotate(720deg)}}
  @keyframes gol-sombra{0%{transform:translateX(-80px)}50%{transform:translateX(4px) scale(.5);opacity:.3}100%{transform:translateX(82px);opacity:0}}
  @keyframes red{0%,100%{transform:scaleX(1)}35%{transform:scaleX(1.12) translateX(3px)}70%{transform:scaleX(.96)}}
  .k{display:block;font-size:12px;font-weight:900;letter-spacing:.14em;color:#d8c27a}
  h1{margin:6px 0 10px;font-size:32px;line-height:1.05;letter-spacing:-.03em}
  p{margin:0 0 14px;font-size:16px;line-height:1.45;color:rgba(255,253,248,.82)}
  .estado{min-height:22px;margin:0 0 20px;font-size:14px;font-weight:800;color:#d8c27a}
  button{width:100%;min-height:64px;border:0;border-radius:18px;background:#c9b26a;color:#07191e;font:inherit;font-size:18px;font-weight:900;box-shadow:0 6px 0 #8a7a45;cursor:pointer}
  button:active{transform:translateY(5px);box-shadow:0 1px 0 #8a7a45}
  .tip{position:fixed;left:20px;right:20px;bottom:calc(24px + env(safe-area-inset-bottom));max-width:420px;margin:0 auto;padding:14px 16px;border-radius:18px;background:rgba(255,253,248,.08);font-size:14px;line-height:1.4;color:rgba(255,253,248,.86);text-align:left;transition:opacity .3s}
  .tip b{display:block;color:#d8c27a;font-size:11px;letter-spacing:.12em}
  [data-modo="gol"] .tip,[data-modo="gol"] button,[data-modo="lenta"] button{display:none}
  .oculto{display:none}
  @media(max-height:640px){.tip{display:none}}
  @media(prefers-reduced-motion:reduce){.balon,.sombra,.porteria{animation:none!important}}
</style></head><body data-modo="${modo}">
  <div class="cancha" aria-hidden="true"></div>
  <main>
    <div class="escudo">${marca}</div>
    <div class="juego" aria-hidden="true"><span class="porteria"></span><span class="sombra"></span><span class="balon">${BALON}</span></div>
    <span class="k" id="k"></span>
    <h1 id="t"></h1>
    <p id="d"></p>
    <div class="estado" id="e" role="status" aria-live="polite"></div>
    <button type="button" id="b">Reintentar ahora</button>
  </main>
  <div class="tip" id="tip"><b id="tk">TIP</b><span id="tt"></span></div>
<script>
(function(){
  var CACHE=${JSON.stringify(CACHE)},LLAVE=${JSON.stringify(SHELL_KEY)};
  var TEXTOS={
    lenta:{k:'CALENTANDO EN LA BANCA',t:'La señal viene lenta',d:'Seguimos intentando. No cierres la app: entra sola en cuanto cargue.'},
    sin:{k:'FUERA DE LUGAR',t:'Se nos fue la señal',d:'No pierdes nada. En cuanto vuelva el internet, TannerOS entra solo.'},
    gol:{k:'DE VUELTA A LA CANCHA',t:'¡Golazo, ya hay señal!',d:'Entrando a TannerOS…'}
  };
  var TIPS=[
    ['TIP','Con el wifi del club carga más rápido.'],
    ['MIENTRAS TANTO','Revisa que no estés en modo avión o con los datos apagados.'],
    ['TIP','Si estás en la cancha, acércate a la oficina: ahí llega mejor la señal.'],
    ['DATO','Lo que ya guardaste no se pierde: está seguro en TannerOS.']
  ];
  var b=document.body,$=function(i){return document.getElementById(i);};
  var modo=b.dataset.modo,inicio=Date.now(),cuenta=5,listo=false,tip=0;
  function pinta(m){
    modo=m;b.dataset.modo=m;var x=TEXTOS[m];
    $('k').textContent=x.k;$('t').textContent=x.t;$('d').textContent=x.d;
    if(m==='gol')$('e').textContent='';
  }
  function gol(){
    if(listo)return;listo=true;pinta('gol');
    var rapido=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
    try{var sw=navigator.serviceWorker&&navigator.serviceWorker.controller;if(sw)sw.postMessage('tanneros:entra-con-guardado');}catch(e){}
    setTimeout(function(){location.reload();},rapido?300:1500);
  }
  function hayInicio(){
    if(!window.caches)return Promise.resolve(false);
    return caches.open(CACHE).then(function(c){return c.match(LLAVE);}).then(function(r){return !!r;}).catch(function(){return false;});
  }
  function hayRed(){
    return fetch('/manifest.webmanifest?senal='+Date.now(),{cache:'no-store'}).then(function(r){return r.ok;}).catch(function(){return false;});
  }
  function tic(){
    if(listo)return;
    if(modo==='lenta'){
      var s=Math.round((Date.now()-inicio)/1000)+8;
      $('e').textContent='Llevamos '+s+' s · seguimos';
      if(s%2===0)hayInicio().then(function(ok){if(ok)gol();});
      if(s>=45)pinta('sin');
      return;
    }
    cuenta--;
    if(cuenta<=0){
      $('e').textContent='Buscando señal…';
      cuenta=5;
      hayRed().then(function(ok){if(ok)gol();});
    }else $('e').textContent='Buscamos señal otra vez en '+cuenta+' s';
  }
  function cambiaTip(){
    var x=TIPS[tip++%TIPS.length];$('tk').textContent=x[0];$('tt').textContent=x[1];
  }
  $('b').onclick=function(){$('e').textContent='Buscando señal…';hayRed().then(function(ok){if(ok)gol();else $('e').textContent='Todavía no hay señal. Seguimos intentando.';});};
  window.addEventListener('online',function(){hayRed().then(function(ok){if(ok)gol();});});
  pinta(modo);cambiaTip();tic();
  setInterval(tic,1000);setInterval(cambiaTip,6000);
})();
</script>
</body></html>`;
}
