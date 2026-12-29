// Tanner LIVE · las cámaras del DVR a YouTube (02/12/2026).
//
// Corre en una laptop o mini PC DEL PARQUE (misma red que el DVR). Toma cada
// cámara del DVR con el usuario limitado que dio el instalador y la manda a un
// directo NO LISTADO de YouTube. YouTube reparte el video a quien lo vea: el
// internet del parque sube cada cámara una sola vez, vean 5 o 500 personas.
// Después, en Tanner LIVE › Transmitir › YouTube, se pegan los enlaces de los
// directos y sale el enlace de Tanner LIVE para compartir.
//
//   node transmite.mjs            las cámaras de config.json
//   node transmite.mjs 1 3        sólo la 1 y la 3
//   node transmite.mjs --revisar  sólo revisa que el DVR responde (no transmite)
//
// Requisitos: Node 18+ y ffmpeg (ver docs/tanner-live/YOUTUBE.md).
//
// Reglas que este archivo no rompe:
//   * La clave del DVR y las claves de YouTube viven SÓLO en config.json de
//     esta computadora (está en .gitignore). Nunca se imprimen: en pantalla
//     salen tapadas.
//   * No se graba nada en disco: sólo se reenvía.
//   * El video no se toca (copia directa), salvo "recodificar": true.
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
export const SERVIDOR_YOUTUBE = 'rtmps://a.rtmps.youtube.com/live2';
// Los mismos datos públicos que usa la página del enlace (/ver/). La laptop
// entra como anónima y sólo puede usar su código.
export const SUPABASE_URL = process.env.SUPABASE_URL || 'https://pacnegivzgxpanphrnwp.supabase.co';
export const SUPABASE_PUBLICA = process.env.SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_XG-mi_NVeit5BSco9t9AaQ_pk8CU0QG';
export const AQUI_YT = AQUI;

// --------------------------------------------------------- piezas puras ----

// modo 'manual': cada cámara trae su clave_youtube (transmite.mjs).
// modo 'agente': la laptop crea los directos sola con la cuenta del club
// (agente.mjs); pide el código de Tanner LIVE y el cliente OAuth de YouTube.
export function leeConfig(texto, { modo = 'manual' } = {}) {
  let c;
  // Un config.json guardado con Bloc de notas puede traer BOM al inicio.
  try { c = JSON.parse(String(texto).replace(/^\uFEFF/, '')); } catch (_) { throw new Error('config.json no es JSON válido. Cópialo otra vez de config.ejemplo.json.'); }
  const errores = [];
  if (!c?.dvr?.host) errores.push('Falta dvr.host (la IP del DVR, ej. 192.168.100.200).');
  if (!c?.dvr?.usuario || /ESCRIBE/i.test(c.dvr.usuario)) errores.push('Falta dvr.usuario (el usuario limitado del DVR).');
  if (!c?.dvr?.clave || /ESCRIBE/i.test(c.dvr.clave)) errores.push('Falta dvr.clave (la contraseña de ese usuario).');
  const cams = Array.isArray(c?.camaras) ? c.camaras : [];
  if (!cams.length) errores.push('No hay cámaras en "camaras".');
  cams.forEach((k, i) => {
    if (!Number.isInteger(k?.canal) || k.canal < 1 || k.canal > 64) errores.push(`Cámara ${i + 1}: "canal" debe ser el número del DVR (1 a 64).`);
    if (modo === 'manual' && (!k?.clave_youtube || /ESCRIBE/i.test(k.clave_youtube))) errores.push(`Cámara ${i + 1}: falta "clave_youtube" (YouTube Studio › Emitir en directo › Clave de transmisión).`);
  });
  if (cams.length > 8) errores.push('Máximo 8 cámaras.');
  if (modo === 'agente') {
    if (!/^[0-9a-f]{64}$/.test(String(c?.tanner?.codigo || ''))) errores.push('Falta tanner.codigo: en Tanner LIVE › Ajustes › Laptop del parque › Conectar una laptop.');
    if (!c?.youtube?.client_id || /ESCRIBE/i.test(c.youtube.client_id)) errores.push('Falta youtube.client_id (ver docs/tanner-live/YOUTUBE.md, "Conectar YouTube").');
    if (!c?.youtube?.client_secret || /ESCRIBE/i.test(c.youtube.client_secret)) errores.push('Falta youtube.client_secret.');
  }
  if (errores.length) throw new Error(errores.join('\n'));
  return {
    dvr: { host: String(c.dvr.host), puerto: Number(c.dvr.puerto || 554), usuario: String(c.dvr.usuario), clave: String(c.dvr.clave) },
    calidad: c.calidad === 'secundaria' ? 'secundaria' : 'principal',
    recodificar: c.recodificar === true,
    servidor: String(c.servidor || SERVIDOR_YOUTUBE).replace(/\/+$/, ''),
    ffmpeg: c.ffmpeg ? String(c.ffmpeg) : 'ffmpeg',
    camaras: cams.map((k, i) => ({ n: i + 1, nombre: String(k.nombre || `Cámara ${i + 1}`), canal: k.canal, clave: k.clave_youtube ? String(k.clave_youtube) : '' })),
    tanner: { codigo: String(c?.tanner?.codigo || ''), url: String(c?.tanner?.url || SUPABASE_URL).replace(/\/+$/, ''), clave_publica: String(c?.tanner?.clave_publica || SUPABASE_PUBLICA) },
    youtube: {
      client_id: String(c?.youtube?.client_id || ''), client_secret: String(c?.youtube?.client_secret || ''),
      // Por omisión: marcado como contenido para niños (sin chat ni comentarios)
      // y se borra de YouTube al terminar (Tanner LIVE no graba).
      hecho_para_ninos: c?.youtube?.hecho_para_ninos !== false, borrar_al_terminar: c?.youtube?.borrar_al_terminar !== false
    }
  };
}

// URL del DVR Dahua. principal = subtype 0 (mejor imagen), secundaria = 1.
export function urlDvr(cfg, canal) {
  const { host, puerto, usuario, clave } = cfg.dvr;
  return `rtsp://${encodeURIComponent(usuario)}:${encodeURIComponent(clave)}@${host}:${puerto}/cam/realmonitor?channel=${canal}&subtype=${cfg.calidad === 'secundaria' ? 1 : 0}`;
}

// Lo que se le pasa a ffmpeg para una cámara. YouTube pide audio: como las
// cámaras no llevan, se agrega silencio.
export function argumentosFfmpeg(cfg, cam, destino = `${cfg.servidor}/${cam.clave}`) {
  const video = cfg.recodificar
    ? ['-c:v', 'libx264', '-preset', 'veryfast', '-b:v', '3000k', '-maxrate', '3000k', '-bufsize', '6000k',
       '-g', '50', '-keyint_min', '50', '-sc_threshold', '0', '-pix_fmt', 'yuv420p']
    : ['-c:v', 'copy'];
  return ['-hide_banner', '-loglevel', 'error', '-nostats', '-progress', 'pipe:2', '-stats_period', '5',
    '-rtsp_transport', 'tcp', '-timeout', '10000000', '-fflags', '+genpts', '-i', urlDvr(cfg, cam.canal),
    '-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100',
    '-map', '0:v:0', '-map', '1:a:0', ...video, '-c:a', 'aac', '-b:a', '128k',
    // El silencio espera al video: si el video se congela, la salida también
    // (y el vigilante de transmitir() lo nota y reinicia).
    '-max_interleave_delta', '0',
    '-f', 'flv', destino];
}

// Todo lo que sale en pantalla pasa por aquí: tapa la clave del DVR y las de
// YouTube aunque ffmpeg las repita en un error.
export function tapa(texto, cfg) {
  let t = String(texto ?? '').replace(/rtsp:\/\/[^\s@/]*@/gi, 'rtsp://').replace(/(live2\/)[^\s'"]+/gi, '$1••••');
  const secretos = [cfg?.dvr?.clave, cfg?.dvr?.clave && encodeURIComponent(cfg.dvr.clave), ...(cfg?.camaras || []).map(c => c.clave),
    cfg?.tanner?.codigo, cfg?.youtube?.client_secret, ...(cfg?.extras || [])].filter(s => s && s.length >= 4);
  for (const s of secretos) t = t.split(s).join('••••');
  return t;
}

export function eligeCamaras(cfg, args) {
  const pedidas = args.filter(a => /^\d+$/.test(a)).map(Number);
  if (!pedidas.length) return cfg.camaras;
  const fuera = pedidas.filter(n => !cfg.camaras.some(c => c.n === n));
  if (fuera.length) throw new Error(`No existe la cámara ${fuera.join(', ')} en config.json.`);
  return cfg.camaras.filter(c => pedidas.includes(c.n));
}

// ------------------------------------------------------------- programa ----

export function rutaConfig() { return process.env.TANNER_YT_CONFIG || path.join(AQUI, 'config.json'); }
export function cargaConfig(opciones) {
  const ruta = rutaConfig();
  if (!fs.existsSync(ruta)) throw new Error(`No encuentro ${ruta}.\nCopia config.ejemplo.json como config.json y llénalo (ver docs/tanner-live/YOUTUBE.md).`);
  return leeConfig(fs.readFileSync(ruta, 'utf8'), opciones);
}

export function revisaFfmpeg(cfg) {
  try { execFileSync(cfg.ffmpeg, ['-hide_banner', '-version'], { stdio: 'ignore' }); }
  catch (_) { throw new Error('No encuentro ffmpeg. Instálalo (ver docs/tanner-live/YOUTUBE.md) y vuelve a abrir esta ventana.'); }
}

export const hora = () => new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

// Revisa que el DVR entrega cada cámara y en qué formato (sin transmitir).
export async function revisar(cfg, camaras) {
  const ffprobe = cfg.ffmpeg.replace(/ffmpeg(\.exe)?$/i, m => m.replace(/ffmpeg/i, 'ffprobe'));
  let malas = 0;
  for (const cam of camaras) {
    process.stdout.write(`${cam.nombre} (canal ${cam.canal})… `);
    try {
      const out = execFileSync(ffprobe, ['-v', 'error', '-rtsp_transport', 'tcp', '-timeout', '8000000', '-select_streams', 'v:0',
        '-show_entries', 'stream=codec_name,width,height,avg_frame_rate', '-of', 'json', urlDvr(cfg, cam.canal)],
        { encoding: 'utf8', timeout: 20000, stdio: ['ignore', 'pipe', 'pipe'] }); // stderr capturado: trae la URL con la clave
      const s = JSON.parse(out).streams?.[0];
      if (!s) throw new Error('no llegó video');
      const [a, b] = String(s.avg_frame_rate || '0/1').split('/').map(Number);
      const fps = b ? Math.round(a / b) : 0;
      const h264 = s.codec_name === 'h264';
      if (!h264 && !cfg.recodificar) malas++;
      console.log(`${h264 ? 'bien' : 'OJO'} · ${s.codec_name} ${s.width}x${s.height} ${fps} fps${h264 || cfg.recodificar ? '' : ' → YouTube necesita H.264: cámbialo en el DVR o pon "recodificar": true'}`);
    } catch (e) {
      malas++;
      console.log(`NO RESPONDE · ${tapa(e.stderr || e.message, cfg).split('\n').filter(Boolean).slice(-1)[0] || 'sin detalle'}`);
    }
  }
  console.log(malas ? `\n${malas} cámara(s) con problema. Revisa usuario, contraseña, canal y que esta computadora esté en la red del parque.` : '\nTodo bien: ya puedes transmitir.');
  return malas;
}

// Una cámara al aire hacia `destino`, con reintentos y vigilante. Devuelve
// { para() }. avisa(texto) recibe sólo texto ya tapado.
export function arrancaCamara(cfg, cam, destino, avisa = console.log) {
  let parado = false, p = null, reintento = 0;
  const arranca = (espera = 5) => {
    if (parado) return;
    let alAire = false, ultimo = '', tam = 0, crecio = Date.now();
    p = spawn(cfg.ffmpeg, argumentosFfmpeg(cfg, cam, destino), { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
    p.stderr.setEncoding('utf8');
    p.stderr.on('data', d => {
      for (const linea of d.split(/[\r\n]+/).filter(Boolean)) {
        // -progress manda "clave=valor" cada 5 s. Con copia directa no hay
        // "frame=": lo que dice que ya sale video es que total_size crece.
        const kv = /^([a-z_]+)=(.*)$/.exec(linea.trim());
        if (kv) {
          if (kv[1] === 'total_size' && Number(kv[2]) > tam) {
            tam = Number(kv[2]); crecio = Date.now();
            if (!alAire) { alAire = true; espera = 5; avisa(`[${hora()}] ${cam.nombre}: AL AIRE`); }
          }
        } else ultimo = tapa(linea, cfg).slice(0, 300);
      }
    });
    // Vigilante: si el video deja de avanzar (la cámara se cayó pero el DVR
    // sigue conectado), se reinicia. 20 s al aire o 45 s sin arrancar.
    const vigila = setInterval(() => {
      if (Date.now() - crecio > (alAire ? 20000 : 45000)) { ultimo = alAire ? 'el video se congeló' : 'el DVR no mandó video'; p.kill('SIGKILL'); }
    }, 5000);
    p.on('error', e => { ultimo = tapa(e.message, cfg); });
    p.on('exit', () => {
      clearInterval(vigila);
      if (parado) return;
      avisa(`[${hora()}] ${cam.nombre}: se cortó${ultimo ? ` (${ultimo})` : ''}. Reintento en ${espera} s.`);
      reintento = setTimeout(() => arranca(Math.min(espera * 2, 60)), espera * 1000);
    });
  };
  arranca();
  return { para() { parado = true; clearTimeout(reintento); try { p?.kill('SIGINT'); } catch (_) {} } };
}

function transmitir(cfg, camaras) {
  console.log(`Tanner LIVE → YouTube · ${camaras.length} cámara(s) · calidad ${cfg.calidad}${cfg.recodificar ? ' · recodificando' : ''}`);
  console.log('Para parar: cierra esta ventana o presiona Ctrl+C.\n');
  const vivos = camaras.map(c => arrancaCamara(cfg, c, `${cfg.servidor}/${c.clave}`));
  let saliendo = false;
  const para = () => {
    if (saliendo) return;
    saliendo = true;
    console.log('\nParando…');
    vivos.forEach(v => v.para());
    setTimeout(() => process.exit(0), 3000).unref();
  };
  process.on('SIGINT', para);
  process.on('SIGTERM', para);
}

async function main() {
  const args = process.argv.slice(2);
  let cfg;
  try { cfg = cargaConfig(); revisaFfmpeg(cfg); }
  catch (e) { console.error(`\n${e.message}\n`); process.exitCode = 1; return; }
  let camaras;
  try { camaras = eligeCamaras(cfg, args); } catch (e) { console.error(e.message); process.exitCode = 1; return; }
  if (args.includes('--revisar')) { process.exitCode = (await revisar(cfg, camaras)) ? 1 : 0; return; }
  transmitir(cfg, camaras);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
