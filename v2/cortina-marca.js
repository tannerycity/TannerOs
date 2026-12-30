/* Cortina de marca (30/12/2026). Presidencia: "en un milisegundo dice Tannery
   City" al abrir app.miclubfc.mx. La portada nace con el HTML de Tannery y el
   JavaScript la cambia a Mi Club FC. En el dominio de Mi Club FC esta cortina
   deja la página invisible hasta que la marca ya está puesta (la marca deja
   data-plataforma o data-marca-publica en <html>), y como mucho 1.2 s, para no
   dejar a nadie viendo una pantalla vacía si algo falla. En Tannery no hace
   nada. Se carga sin defer en el <head>: corre antes de pintar. */
(function () {
  if (!/(^|\.)miclubfc\.mx$/i.test(location.hostname)) return;
  var html = document.documentElement;
  if (html.dataset.plataforma || html.dataset.marcaPublica) return;
  document.title = 'Mi Club FC';
  var app = document.querySelector('meta[name="apple-mobile-web-app-title"]');
  if (app) app.content = 'Mi Club FC';
  var estilo = document.createElement('style');
  estilo.textContent = 'html.mcfc-cortina body{visibility:hidden}';
  document.head.appendChild(estilo);
  html.classList.add('mcfc-cortina');
  var abre = function () { html.classList.remove('mcfc-cortina'); obs.disconnect(); };
  var obs = new MutationObserver(function () { if (html.dataset.plataforma || html.dataset.marcaPublica) abre(); });
  obs.observe(html, { attributes: true, attributeFilter: ['data-plataforma', 'data-marca-publica'] });
  setTimeout(abre, 1200);
})();
