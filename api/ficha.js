// /ficha/<código>: la ficha que la familia manda por WhatsApp (24/12/2026).
// WhatsApp lee de aquí la vista previa y así la credencial sale en el chat.
// Quien la abre ve la misma imagen. No trae teléfono ni datos de contacto.
const IMAGEN = `${process.env.SUPABASE_URL || 'https://pacnegivzgxpanphrnwp.supabase.co'}/functions/v1/ficha?c=`;
function armaFicha(codigo, origen) {
  const img = IMAGEN + codigo, url = `${origen}/ficha/${codigo}`;
  return `<!doctype html>
<html lang="es-MX"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Ficha de registro · Tannery City FC</title>
<meta name="robots" content="noindex,nofollow,noimageindex"><meta name="referrer" content="no-referrer">
<meta property="og:type" content="website"><meta property="og:site_name" content="Tannery City FC">
<meta property="og:title" content="Ficha de registro · Tannery City FC">
<meta property="og:description" content="Un nuevo Tanner quiere venir a la cancha.">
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
  res.status(200).send(armaFicha(codigo, `https://${req.headers?.['x-forwarded-host'] || req.headers?.host || 'app.tannerycity.com'}`));
};
module.exports.armaFicha = armaFicha;
