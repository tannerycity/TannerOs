/* Tanner LIVE por YouTube (02/12/2026).
 * Lo que se decide sin red: cómo la laptop del parque arma el envío de cada
 * cámara a YouTube, que nunca enseña la clave del DVR ni las de YouTube, y
 * que la pantalla reconoce los enlaces de YouTube igual que la base
 * (private.live_youtube_video). La cadena real (DVR simulado → ffmpeg →
 * receptor RTMP) se probó con MediaMTX en local; ver docs/tanner-live/YOUTUBE.md.
 */
import fs from 'node:fs';
import { leeConfig, urlDvr, argumentosFfmpeg, tapa, eligeCamaras, SERVIDOR_YOUTUBE } from '../gateway/youtube/transmite.mjs';
import { videoDeYoutube, embedYoutube } from '../v2/live/live.js';

let fallos = 0, n = 0;
const revisa = (t, ok, d = '') => { n++; if (!ok) { fallos++; console.error(` - ${t}${d ? ` · ${d}` : ''}`); } };
const lanza = f => { try { f(); return null; } catch (e) { return e.message; } };

const CLAVE = 'Dvr@2026:x/y#z';
const YT = ['abcd-efgh-ijkl-mnop-qrst', 'zyxw-vuts-rqpo-nmlk-jihg'];
const cfg = leeConfig(JSON.stringify({
  dvr: { host: '192.168.100.200', usuario: 'tannerlive', clave: CLAVE },
  camaras: [{ nombre: 'Cámara 1', canal: 9, clave_youtube: YT[0] }, { canal: 10, clave_youtube: YT[1] }]
}));

// Configuración.
revisa('por omisión: calidad principal, puerto 554, sin recodificar y a YouTube por RTMPS',
  cfg.calidad === 'principal' && cfg.dvr.puerto === 554 && !cfg.recodificar && cfg.servidor === SERVIDOR_YOUTUBE && SERVIDOR_YOUTUBE.startsWith('rtmps://'));
revisa('una cámara sin nombre se llama Cámara N', cfg.camaras[1].nombre === 'Cámara 2');
const ejemplo = fs.readFileSync(new URL('../gateway/youtube/config.ejemplo.json', import.meta.url), 'utf8');
revisa('el ejemplo, sin llenar, no arranca y dice qué falta', /dvr\.clave/.test(lanza(() => leeConfig(ejemplo)) || '') && /clave_youtube/.test(lanza(() => leeConfig(ejemplo)) || ''));
revisa('el ejemplo trae los canales 9 a 12 de la cancha', JSON.parse(ejemplo).camaras.map(c => c.canal).join() === '9,10,11,12');
revisa('el ejemplo no trae claves reales', !/rtsp:\/\/|[a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4}/i.test(ejemplo));
revisa('JSON roto se explica', /no es JSON/.test(lanza(() => leeConfig('{')) || ''));
revisa('canal fuera de rango se rechaza', /canal/.test(lanza(() => leeConfig(JSON.stringify({ dvr: { host: 'h', usuario: 'u', clave: 'c' }, camaras: [{ canal: 0, clave_youtube: 'k' }] }))) || ''));
revisa('config.json real no está en el repo', fs.readFileSync(new URL('../.gitignore', import.meta.url), 'utf8').includes('gateway/youtube/config.json'));

// URL del DVR y ffmpeg.
const url = urlDvr(cfg, 9);
revisa('URL Dahua principal del canal 9', url.endsWith('@192.168.100.200:554/cam/realmonitor?channel=9&subtype=0'), url);
revisa('una clave con símbolos no rompe la URL', url.includes(`tannerlive:${encodeURIComponent(CLAVE)}@`));
revisa('secundaria = subtype 1', urlDvr({ ...cfg, calidad: 'secundaria' }, 9).endsWith('subtype=1'));
const a = argumentosFfmpeg(cfg, cfg.camaras[0]);
const j = a.join(' ');
revisa('copia el video sin tocarlo', /-c:v copy/.test(j) && !/libx264/.test(j));
revisa('agrega audio en silencio (YouTube lo pide)', /anullsrc/.test(j) && /-c:a aac/.test(j));
revisa('el silencio espera al video (si se congela, se nota)', /-max_interleave_delta 0/.test(j));
revisa('RTSP por TCP con tiempo límite', /-rtsp_transport tcp/.test(j) && /-timeout \d+/.test(j));
revisa('manda a la clave de esa cámara', a.at(-1) === `${SERVIDOR_YOUTUBE}/${YT[0]}` && a[a.length - 2] === 'flv');
revisa('no graba en disco', !a.some(x => /\.(mp4|mkv|ts|flv)$/i.test(x)));
const r = argumentosFfmpeg({ ...cfg, recodificar: true }, cfg.camaras[0]).join(' ');
revisa('recodificar: H.264 con imagen completa cada 2 s', /libx264/.test(r) && /-g 50/.test(r) && /yuv420p/.test(r));

// Nunca enseña claves.
const visto = tapa(`Error opening input ${url} → ${SERVIDOR_YOUTUBE}/${YT[0]} y ${YT[1]} y ${CLAVE}`, cfg);
revisa('tapa la clave del DVR, la URL con usuario y las claves de YouTube',
  !visto.includes(CLAVE) && !visto.includes(encodeURIComponent(CLAVE)) && !YT.some(k => visto.includes(k)) && !/tannerlive:/.test(visto), visto);
const src = fs.readFileSync(new URL('../gateway/youtube/transmite.mjs', import.meta.url), 'utf8');
const salidas = [...src.matchAll(/console\.(?:log|error)\(([^;]*)\);/g)].map(m => m[1]).join('\n');
revisa('lo que imprime nunca lleva la config cruda', !/cfg\.dvr\.clave|cam\.clave|urlDvr\(|argumentosFfmpeg\(/.test(salidas));
revisa('el error de ffprobe se captura (no sale sin tapar)', /stdio: \['ignore', 'pipe', 'pipe'\]/.test(src));

// Elegir cámaras.
revisa('sin números: todas', eligeCamaras(cfg, []).length === 2);
revisa('"2": sólo la 2', eligeCamaras(cfg, ['2'])[0].canal === 10);
revisa('una que no existe se avisa', /No existe la cámara 7/.test(lanza(() => eligeCamaras(cfg, ['7'])) || ''));

// Enlaces de YouTube (mismo criterio que la base).
const ID = 'dQw4w9WgXcQ';
for (const ok of [`https://www.youtube.com/watch?v=${ID}&t=3`, `https://youtu.be/${ID}?si=abc`, `https://www.youtube.com/live/${ID}?feature=share`,
  ID, `https://m.youtube.com/watch?v=${ID}`, `youtube.com/live/${ID}`, `https://studio.youtube.com/video/${ID}/livestreaming`, ` ${ID} `])
  revisa(`reconoce ${ok.trim().slice(0, 40)}`, videoDeYoutube(ok) === ID);
for (const malo of [`https://evil.com/watch?v=${ID}`, 'https://www.youtube.com/watch?v=corto', '', null, 'javascript:alert(1)', `https://youtube.com.evil.com/live/${ID}`])
  revisa(`rechaza ${String(malo).slice(0, 40)}`, videoDeYoutube(malo) === null);
const emb = embedYoutube(ID);
revisa('reproductor sin cookies, en línea en iPhone, sin sugerencias y sin autoplay',
  emb.startsWith(`https://www.youtube-nocookie.com/embed/${ID}?`) && /playsinline=1/.test(emb) && /rel=0/.test(emb) && !/autoplay/.test(emb));
const vercel = fs.readFileSync(new URL('../vercel.json', import.meta.url), 'utf8');
revisa('la CSP sólo abre el reproductor sin cookies de YouTube', /frame-src 'self' https:\/\/www\.youtube-nocookie\.com;/.test(vercel) && !/frame-src[^;]*\*/.test(vercel));

console.log(`qa-youtube · ${n - fallos}/${n}`);
if (fallos) process.exit(1);
