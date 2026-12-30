// /ficha/<código>: la ficha que la familia manda por WhatsApp (24/12/2026).
// WhatsApp lee de aquí la vista previa y así la credencial sale en el chat.
// Quien la abre ve la misma imagen. No trae teléfono ni datos de contacto.
// Por dominio (30/12/2026): en app.miclubfc.mx la imagen sale de la base de Mi Club FC.
const { instalacionDe, TANNERY } = require('./_instalacion.js');
function armaFicha(codigo, origen, inst = TANNERY) {
  const img = `${inst.url}/functions/v1/ficha?c=` + codigo, url = `${origen}/ficha/${codigo}`;
  const club = inst.plataforma ? 'Mi Club FC' : 'Tannery City FC', texto = inst.plataforma ? 'Un nuevo jugador quiere venir a la cancha.' : 'Un nuevo Tanner quiere venir a la cancha.';
  return `<!doctype html>
<html lang="es-MX"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Ficha de registro · ${club}</title>
<meta name="robots" content="noindex,nofollow,noimageindex"><meta name="referrer" content="no-referrer">
<meta property="og:type" content="website"><meta property="og:site_name" content="${club}">
<meta property="og:title" content="Ficha de registro · ${club}">
<meta property="og:description" content="${texto}">
<meta property="og:url" content="${url}"><meta property="og:image" content="${img}">
<meta property="og:image:type" content="image/jpeg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#07191e;color:#fff;font-family:system-ui,sans-serif}img{display:block;width:min(1200px,100vw);height:auto}</style>
</head><body><img src="${img}" width="1200" height="630" alt="Ficha de registro. Si no la ves, ya venció: está disponible 14 días."></body></html>`;
}
module.exports = (req, res) => {
  const codigo = String(req.query?.codigo || '');
  res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Robots-Tag', 'noindex, nofollow, noimageindex');
  if (!/^[0-9a-f]{64}$/.test(codigo)) { res.status(404).send('Ficha no encontrada'); return; }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  const inst = instalacionDe(req);
  res.status(200).send(armaFicha(codigo, `https://${req.headers?.['x-forwarded-host'] || req.headers?.host || new URL(inst.sitio).host}`, inst));
};
module.exports.armaFicha = armaFicha;
