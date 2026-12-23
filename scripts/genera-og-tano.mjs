/* Vistas previas del registro con Tano (23/12/2026): lo que se ve al pegar el
 * link en WhatsApp. Una por link: registro, jugadores y porteros. La imagen
 * general del club (og-registro.jpg) la hace genera-og.mjs y la usan tienda,
 * agenda, programas y demás.
 *
 *   node scripts/genera-og-tano.mjs
 *
 * WhatsApp guarda la imagen por dirección: si cambia el diseño, cambia también
 * el nombre del archivo o seguirá saliendo la anterior. */
import { chromium } from 'playwright-core';
import fs from 'node:fs'; import path from 'node:path';

const RAIZ = path.resolve(new URL('..', import.meta.url).pathname);
const dato = (f, t) => `data:${t};base64,${fs.readFileSync(path.join(RAIZ, f)).toString('base64')}`;
const PIEZAS = [
  ['brand/og-semana-gratis.jpg', ['¡Bienvenidos', 'a Tannery City!'], 'Regístrate y ten', 'tu semana gratis'],
  ['brand/og-jugadores.jpg', ['Buscamos', 'jugadores'], 'Captación', 'León, Guanajuato'],
  ['brand/og-porteros.jpg', ['Buscamos', 'porteros'], 'Captación', 'León, Guanajuato']
];
const nav = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
const pg = await nav.newPage({ viewport: { width: 1200, height: 630 } });
for (const [salida, [uno, dos], chico, grande] of PIEZAS) {
  await pg.setContent(`<style>
    @font-face{font-family:B;src:url(${dato('fonts/barlow-condensed-800.woff2', 'font/woff2')})}
    *{box-sizing:border-box;margin:0}body{width:1200px;height:630px;overflow:hidden;position:relative;background:#0e2634;font-family:B;text-transform:uppercase;color:#fff}
    .w{position:absolute;left:56px;top:48px;height:84px}.t{position:absolute;right:12px;bottom:120px;width:540px}
    h1{position:absolute;left:56px;top:218px;font-size:${uno.length > 9 ? 106 : 132}px;line-height:.92;font-weight:400;white-space:nowrap}h1 b{display:block;font-weight:400;color:#c6ac5c;${uno.length > 9 ? 'font-size:.845em' : ''}}
    p{position:absolute;inset:auto 0 0;height:126px;background:#c6ac5c;color:#0e2634;display:flex;align-items:center;justify-content:center;gap:22px;font-size:54px;line-height:1}p b{font-size:96px;font-weight:400}
  </style><img class="w" src="${dato('brand/wordmark-gold.png', 'image/png')}"><h1>${uno}<b>${dos}</b></h1><img class="t" src="${dato('brand/tano/tano-abrazo.webp', 'image/webp')}"><p>${chico} <b>${grande}</b></p>`);
  await pg.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map(i => i.decode())]));
  await pg.screenshot({ path: path.join(RAIZ, salida), type: 'jpeg', quality: 88 });
  console.log(salida, `${Math.round(fs.statSync(path.join(RAIZ, salida)).size / 1024)} KB`);
}
await nav.close();
