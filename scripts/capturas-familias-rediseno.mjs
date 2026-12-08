// Capturas del rediseño de Familias (08/12/2026): dos hermanos con su color,
// sus métricas y Tanner LIVE. Reusa el shell de prueba de qa-humo-familias.
// Uso: CHROME_PATH=... node scripts/capturas-familias-rediseno.mjs <carpeta>
import { chromium } from 'playwright-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const RAIZ = path.resolve(new URL('..', import.meta.url).pathname);
const SALIDA = path.resolve(process.argv[2] || path.join(RAIZ, 'docs/evidencias/rediseno-familias'));
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(RAIZ, p);
  if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('no'); return; }
  res.writeHead(200, { 'content-type': TIPOS[path.extname(f)] || 'application/octet-stream' });
  res.end(fs.readFileSync(f));
});
await new Promise(r => server.listen(4611, r));

const humo = fs.readFileSync(path.join(RAIZ, 'scripts/qa-humo-familias.mjs'), 'utf8');
let shell = humo.match(/route\.fulfill\(\{\s*status: 200, contentType: 'text\/javascript',\s*body: `([\s\S]*?)`\s*\}\)\);/)[1];
shell = shell
  .replace(/players:\[\{id:'p1'[^\]]*\]/, `players:[{id:'p1',first_name:'Ana Sofía',last_name:'Enríquez',category:'T6',jersey_number:'7',balance:0,joined_at:'2025-02-10'},{id:'p2',first_name:'Gianluca',last_name:'Enríquez',category:'Baby Tanner',jersey_number:'10',balance:0,joined_at:'2026-01-15'}]`)
  .replace(/const PROGRESS = \{[\s\S]*?evaluations:\[\] \};/, `const PROGRESS = { attendance:{present:34,absent:4,total:38,percent:89},
      recent:['present','present','present','late','present','present','absent','present','present','present'].map((s,i)=>({date:'2026-11-'+(28-i*2),status:s,title:'Entrenamiento'})),
      evaluations:[{date:'2026-11-20',by:'Profe Luis',scores:{tecnica:7,valores:9,intensidad:8,mentalidad:7,inteligencia:8}}] };`)
  .replace("export async function rpc(name, params={}){", `export async function rpc(name, params={}){
      if(name==='v2_live_mis_camaras') return { pausado:false, terminos:{aceptados:true}, camaras:[{id:'c1',nombre:'Cancha 1',cancha:'Cancha 1',motivo:'ok',estado:'online',horario:[0,1,2,3,4,5,6].map(d=>({dia:d,de:'00:00',a:'23:59'}))},{id:'c2',nombre:'Cancha 2',cancha:'Cancha 2',motivo:'ok',estado:'offline',horario:[]}] };
      if(name==='v2_portal_progress' && params.player_id==='p2') return { attendance:{present:9,absent:3,total:12,percent:75}, recent:['present','absent','present','present','excused','present'].map((s,i)=>({date:'2026-11-'+(28-i*2),status:s})), evaluations:[] };
      if(name==='v2_portal_week' && params.player_id==='p2') return { category:'Baby Tanner', baby:true, primary:{ name:'Movimiento', phrase:'Conocer y controlar su cuerpo.' } };
      if(name==='v2_portal_expediente') return { joined_at: params.player_id==='p2'?'2026-01-15':'2025-02-10', beca:null };`);

const nav = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] });
const errores = [];
async function toma(nombre, ruta, { ancho = 390, alto = 844, completa = true, antes } = {}) {
  const p = await nav.newPage({ viewport: { width: ancho, height: alto }, deviceScaleFactor: 2 });
  p.on('pageerror', e => errores.push(`${nombre}: ${e.message}`));
  await p.route('**/v2/shell.js', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: shell }));
  await p.goto(`http://127.0.0.1:4611${ruta}`, { waitUntil: 'networkidle' });
  await p.waitForTimeout(700);
  if (antes) await antes(p);
  await p.screenshot({ path: path.join(SALIDA, `${nombre}.png`), fullPage: completa });
  await p.close();
}
fs.mkdirSync(SALIDA, { recursive: true });
await toma('rediseno-inicio-hermanos', '/v2/familias/', { completa: false });
await toma('rediseno-inicio-completo', '/v2/familias/');
await toma('rediseno-mi-tanner', '/v2/familias/?tab=progreso', { completa: false });
await toma('rediseno-mi-tanner-hermano', '/v2/familias/?tab=progreso', { completa: false, antes: async p => { await p.click('#playerTabs [data-player="p2"]'); await p.waitForTimeout(700); } });
await toma('rediseno-escritorio', '/v2/familias/', { ancho: 1280, alto: 900, completa: false });
await nav.close(); server.close();
if (errores.length) { console.error(errores.join('\n')); process.exit(1); }
console.log(`Capturas en ${SALIDA}`);
