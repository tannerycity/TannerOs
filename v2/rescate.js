/* Una pantalla que no arranca se repara sola (26/12/2026).
 *
 * Mich: "no puedo entrar a ninguna pantalla más que al inicio"; en privado sí
 * abría. Un solo archivo guardado en el teléfono, dañado o de otra versión,
 * deja la pantalla cargando para siempre: como lleva huella, nadie lo vuelve a
 * pedir. Aquí, si el código de la pantalla no se pudo cargar:
 *   1. se tira lo guardado, se vuelve a bajar y se recarga (una vez cada 10 min);
 *   2. si aun así no abre, se dice y se ofrece reintentar.
 * No toca la sesión ni ningún dato. La construcción lo pone en cada pantalla
 * (scripts/construir.mjs); va sin módulos para que él sí corra. */
(function () {
  var LLAVE = 'tos:rescate:' + location.pathname, CADA = 10 * 60 * 1000, corre = false;
  function propio(u) { try { var x = new URL(u, location.href); return x.origin === location.origin && /\.m?js$/.test(x.pathname); } catch (e) { return false; } }
  function aviso() {
    if (document.getElementById('tosRescate')) return;
    var d = document.createElement('div'), b = document.createElement('button');
    d.id = 'tosRescate'; d.setAttribute('role', 'alert');
    d.style.cssText = 'position:fixed;left:16px;right:16px;bottom:calc(16px + env(safe-area-inset-bottom));z-index:9999;display:flex;gap:12px;align-items:center;justify-content:space-between;padding:14px 16px;border-radius:16px;background:var(--tos-navy,black);color:white;font:600 15px/1.35 system-ui,sans-serif';
    d.appendChild(document.createTextNode('No pudimos abrir esta pantalla.'));
    b.type = 'button'; b.textContent = 'Reintentar';
    b.style.cssText = 'min-height:44px;padding:0 16px;border:0;border-radius:12px;background:oklab(from white max(0.12, l + var(--tos-oscuro,0) * (l - 1.76)) a b);color:black;font:inherit';
    b.onclick = function () { b.disabled = true; b.textContent = 'Reintentando…'; repara(); };
    d.appendChild(b); document.body.appendChild(d);
  }
  function repara() {
    var urls = {};
    try { performance.getEntriesByType('resource').forEach(function (r) { if (propio(r.name)) urls[r.name] = 1; }); } catch (e) { /* sin lista */ }
    [].forEach.call(document.querySelectorAll('script[src]'), function (s) { if (propio(s.src)) urls[s.src] = 1; });
    var tira = window.caches ? caches.keys().then(function (ks) {
      return Promise.all(ks.filter(function (k) { return k.indexOf('tanneros-archivos-') === 0; }).map(function (k) { return caches.delete(k); }));
    }).catch(function () {}) : Promise.resolve();
    var tope = new Promise(function (r) { setTimeout(r, 8000); });
    var baja = tira.then(function () { return Promise.all(Object.keys(urls).map(function (u) { return fetch(u, { cache: 'reload' }).catch(function () {}); })); });
    Promise.race([baja, tope]).then(function () { location.reload(); });
  }
  function alFallar(e) {
    var t = e.target, archivo = t && t.tagName === 'SCRIPT' && t.type === 'module' && propio(t.src);
    if (!archivo && !(e.error instanceof SyntaxError) && !/^(Uncaught )?SyntaxError/.test(e.message || '')) return;
    if (corre) return; corre = true;
    var antes = 0, ahora = Date.now();
    try { antes = Number(sessionStorage.getItem(LLAVE)) || 0; sessionStorage.setItem(LLAVE, String(ahora)); } catch (x) { antes = ahora; }
    if (navigator.onLine === false || ahora - antes < CADA) { if (document.body) aviso(); else addEventListener('DOMContentLoaded', aviso); return; }
    repara();
  }
  addEventListener('error', alFallar, true);
  // El código de la pantalla se carga antes de "load": después, un error ya es otra cosa.
  addEventListener('load', function () { removeEventListener('error', alFallar, true); });
})();
