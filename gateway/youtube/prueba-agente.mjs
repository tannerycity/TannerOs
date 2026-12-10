// Tanner LIVE "un botón" · prueba de punta a punta en una sola máquina (10/12/2026).
//
//   DVR simulado (MediaMTX con usuario y clave, URL Dahua)
//   → agente.mjs (el código real de la laptop)
//   → "YouTube" simulado (OAuth + API v3 con las mismas rutas) y un receptor RTMP
//   → base local con h101 + h111 + h120, hablando por /rest/v1/rpc como Supabase.
//
// Comprueba: que el botón de Tanner LIVE prende la laptop, que los directos se
// crean no listados y "para niños", que llega video H.264 + audio, que el
// enlace se ve, que Detener apaga y borra los directos, que un error de
// YouTube llega en palabras al staff, y que la laptop nunca imprime claves.
//
// NO toca producción ni YouTube real.
//   PG="-h /ruta/socket -p 5432 -U postgres" MEDIAMTX=/ruta/mediamtx node gateway/youtube/prueba-agente.mjs
import { spawn, execFileSync } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const RAIZ = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const TMP = fs.mkdtempSync(path.join(process.env.PRUEBA_TMP || os.tmpdir(), 'tl-agente-'));
const PG = (process.env.PG || '').split(' ').filter(Boolean);
const DB = 'tanner_live_agente';
const MEDIAMTX = process.env.MEDIAMTX || 'mediamtx';
const DVR = { usuario: 'tannerlive', clave: 'clave.dvr#2026', rtsp: 8664, rtmp: 19361 };
const ORG = 'a0000000-0000-0000-0000-00000000000a', ADMIN = '11111111-0000-0000-0000-000000000001';
const procesos = [];
let fallos = 0, n = 0;
const revisa = (t, ok, d = '') => { n++; if (!ok) { fallos++; console.log(`✗ ${t}${d ? ` · ${d}` : ''}`); } else console.log(`✓ ${t}`); };
const espera = ms => new Promise(r => setTimeout(r, ms));
async function hasta(f, ms = 20000) { const fin = Date.now() + ms; while (Date.now() < fin) { const v = await f(); if (v) return v; await espera(300); } return null; }
const limpia = () => { for (const p of procesos) { try { p.kill('SIGKILL'); } catch (_) {} } };
process.on('exit', limpia);

// --- base local ---------------------------------------------------------------
const psql = (sql, db = DB) => execFileSync('psql', [...PG, '-d', db, '-v', 'ON_ERROR_STOP=1', '-At', '-q', '-c', sql], { encoding: 'utf8' }).trim();
const lit = v => v === null || v === undefined ? 'null' : `'${(typeof v === 'string' ? v : JSON.stringify(v)).replace(/'/g, "''")}'`;
const como = uid => uid
  ? `select set_config('request.jwt.claims', '{"sub":"${uid}","role":"authenticated"}', false), set_config('request.jwt.claim.sub', '${uid}', false); set role authenticated;`
  : `select set_config('request.jwt.claims', '', false), set_config('request.jwt.claim.sub', '', false); set role anon;`;
function llama(fn, params, uid = null) {
  const args = Object.entries(params || {}).map(([k, v]) => `${k} => ${lit(v)}${typeof v === 'object' && v !== null ? '::jsonb' : ''}`).join(', ');
  return JSON.parse(psql(`${como(uid)} select public.${fn}(${args});`).split('\n').pop() || 'null');
}
psql(`drop database if exists ${DB}`, 'postgres'); psql(`create database ${DB}`, 'postgres');
execFileSync('psql', [...PG, '-d', DB, '-q', '-v', 'ON_ERROR_STOP=1', '-f', path.join(RAIZ, 'supabase/tests/tanner-live/replica_local.sql')], { stdio: 'ignore' });
for (const f of fs.readdirSync(path.join(RAIZ, 'supabase/migrations')).filter(f => /_(h101[a-z]|h111_live|h120_live)_.*\.sql$/.test(f)).sort())
  execFileSync('psql', [...PG, '-d', DB, '-q', '-1', '-v', 'ON_ERROR_STOP=1', '-f', path.join(RAIZ, 'supabase/migrations', f)], { stdio: 'ignore' });
psql(`insert into public.organizations(id, slug, name) values ('${ORG}', 'club-prueba', 'Club');
  insert into public.organization_module_overrides(organization_id, module_code, enabled) values ('${ORG}', 'live', true) on conflict (organization_id, module_code) do update set enabled = true;
  insert into public.role_module_permissions(organization_id, role, module_code, can_read, can_write) values ('${ORG}', 'Presidencia', 'live', true, true) on conflict do nothing;
  insert into public.organization_memberships(id, organization_id, user_id, role) values (gen_random_uuid(), '${ORG}', '${ADMIN}', 'Presidencia');`);

// --- Tanner LIVE por REST (como Supabase): sólo anon, como la laptop ---------
const rest = http.createServer((q, r) => {
  let cuerpo = ''; q.on('data', d => cuerpo += d); q.on('end', () => {
    const fn = q.url.replace(/^\/rest\/v1\/rpc\//, '');
    if (!/^v2_live_agente_(latido|reporta)$/.test(fn) || !q.headers.apikey) { r.writeHead(404); return r.end('{}'); }
    try { r.writeHead(200, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(llama(fn, JSON.parse(cuerpo || '{}')))); }
    catch (e) { r.writeHead(400); r.end(JSON.stringify({ message: String(e.stderr || e.message).slice(0, 200) })); }
  });
});
await new Promise(r => rest.listen(0, '127.0.0.1', r));

// --- "YouTube" simulado -------------------------------------------------------
const yt = { llamadas: [], falla: null, streams: 0, directos: 0 };
const ytSrv = http.createServer((q, r) => {
  let cuerpo = ''; q.on('data', d => cuerpo += d); q.on('end', () => {
    const u = new URL(q.url, 'http://x');
    const j = (s, d) => { r.writeHead(s, { 'Content-Type': 'application/json' }); r.end(d === undefined ? '' : JSON.stringify(d)); };
    yt.llamadas.push({ metodo: q.method, ruta: u.pathname, query: Object.fromEntries(u.searchParams), cuerpo: cuerpo && !cuerpo.startsWith('client_id') ? JSON.parse(cuerpo) : cuerpo, auth: q.headers.authorization });
    if (u.pathname === '/token') return j(200, { access_token: 'acceso-de-prueba', expires_in: 3600 });
    if (q.headers.authorization !== 'Bearer acceso-de-prueba') return j(401, { error: { errors: [{ reason: 'authError' }] } });
    if (yt.falla && u.pathname === '/liveBroadcasts' && q.method === 'POST') return j(403, { error: { errors: [{ reason: yt.falla }] } });
    if (u.pathname === '/liveStreams' && q.method === 'POST') { yt.streams++; return j(200, { id: `stream-${yt.streams}`, cdn: { ingestionInfo: { ingestionAddress: `rtmp://127.0.0.1:${DVR.rtmp}/live2`, streamName: `clave-yt-secreta-${yt.streams}` } } }); }
    if (u.pathname === '/liveStreams' && q.method === 'GET') return j(200, { items: [{ id: u.searchParams.get('id') }] });
    if (u.pathname === '/liveBroadcasts' && q.method === 'POST') { yt.directos++; return j(200, { id: `Directo${String(yt.directos).padStart(4, '0')}` }); }
    if (u.pathname === '/liveBroadcasts/bind') return j(200, { id: u.searchParams.get('id') });
    if (u.pathname === '/liveBroadcasts/transition') return j(200, {});
    if (u.pathname === '/liveBroadcasts' && q.method === 'DELETE') return j(204);
    j(404, { error: 'ruta' });
  });
});
await new Promise(r => ytSrv.listen(0, '127.0.0.1', r));
process.env.TANNER_YT_API = `http://127.0.0.1:${ytSrv.address().port}`;
process.env.TANNER_YT_TOKEN = `http://127.0.0.1:${ytSrv.address().port}/token`;

// --- DVR simulado + receptor RTMP ----------------------------------------------
fs.writeFileSync(path.join(TMP, 'mtx.yml'), `logLevel: error
rtsp: yes
rtspAddress: :${DVR.rtsp}
rtspTransports: [tcp]
rtmp: yes
rtmpAddress: :${DVR.rtmp}
hls: no
webrtc: no
srt: no
api: no
authInternalUsers:
  - user: ${DVR.usuario}
    pass: "${DVR.clave}"
    permissions:
      - action: read
  - user: any
    permissions:
      - action: publish
      - action: read
paths:
  all_others:
`);
procesos.push(spawn(MEDIAMTX, [path.join(TMP, 'mtx.yml')], { stdio: 'ignore', cwd: TMP })); // genera sus certificados en TMP, no en el repo
await espera(800);
procesos.push(spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-re', '-f', 'lavfi', '-i', 'testsrc2=size=1280x720:rate=25', '-c:v', 'libx264', '-preset', 'ultrafast',
  '-g', '50', '-pix_fmt', 'yuv420p', '-f', 'rtsp', '-rtsp_transport', 'tcp', `rtsp://127.0.0.1:${DVR.rtsp}/cam/realmonitor`], { stdio: 'ignore' }));
await espera(1500);

// --- la laptop: el código real ---------------------------------------------------
const { leeConfig } = await import('./transmite.mjs');
const { creaAgente, creaTanner } = await import('./agente.mjs');
const { creaYoutube } = await import('./youtube.mjs');
const codigo = llama('v2_live_agente_crear', { organization_id: ORG, nombre: 'Laptop de prueba' }, ADMIN).codigo;
revisa('Tanner LIVE da el código de la laptop', /^[0-9a-f]{64}$/.test(codigo || ''));
const cfg = leeConfig(JSON.stringify({
  dvr: { host: '127.0.0.1', puerto: DVR.rtsp, usuario: DVR.usuario, clave: DVR.clave },
  camaras: [{ nombre: 'Cancha 1', canal: 9 }, { nombre: 'Cancha 2', canal: 10 }],
  tanner: { codigo, url: `http://127.0.0.1:${rest.address().port}`, clave_publica: 'clave-publica-de-prueba' },
  youtube: { client_id: 'cliente', client_secret: 'secreto-del-cliente-google' }
}), { modo: 'agente' });
fs.writeFileSync(path.join(TMP, 'youtube-token.json'), JSON.stringify({ refresh_token: 'refresh-token-secreto' }));
const bitacora = [];
const agente = creaAgente(cfg, { tanner: creaTanner(cfg), avisa: x => bitacora.push(x),
  yt: creaYoutube({ client_id: 'cliente', client_secret: 'secreto-del-cliente-google', rutaToken: path.join(TMP, 'youtube-token.json'), rutaEstado: path.join(TMP, 'youtube-estado.json') }) });
const probe = clave => { try { return execFileSync('ffprobe', ['-v', 'error', '-rw_timeout', '4000000', '-show_entries', 'stream=codec_name', '-of', 'csv=p=0', `rtmp://127.0.0.1:${DVR.rtmp}/live2/${clave}`], { encoding: 'utf8', timeout: 8000, stdio: ['ignore', 'pipe', 'ignore'] }).trim().split('\n').sort().join(','); } catch (_) { return ''; } };

await agente.ciclo();
const lap = llama('v2_live_agentes', { organization_id: ORG }, ADMIN)[0];
revisa('tras el primer latido, Tanner LIVE ve la laptop en línea con sus 2 cámaras', lap?.en_linea === true && lap.camaras.length === 2, JSON.stringify(lap));

// 1. Un botón.
const tx = llama('v2_live_youtube_automatico', { organization_id: ORG, camaras: [1, 2], titulo: 'Entrenamiento T10', minutos: 60 }, ADMIN);
revisa('el botón Transmitir › YouTube crea la transmisión pidiendo', tx?.ok && tx.estado === 'pidiendo', JSON.stringify(tx));
revisa('el enlace dice que se está preparando', llama('v2_live_youtube_publico', { enlace: tx.enlace }).motivo === 'preparando');
await agente.ciclo();
const pub = await hasta(() => { const p = llama('v2_live_youtube_publico', { enlace: tx.enlace }); return p.ok ? p : null; });
revisa('la laptop prende YouTube y el enlace ya enseña las 2 cámaras', pub?.canales?.length === 2 && pub.canales[0].video === 'Directo0001', JSON.stringify(pub));
const directo = yt.llamadas.find(l => l.ruta === '/liveBroadcasts' && l.metodo === 'POST')?.cuerpo;
revisa('el directo se crea NO LISTADO, para niños, empieza y termina solo, sin DVR',
  directo?.status?.privacyStatus === 'unlisted' && directo.status.selfDeclaredMadeForKids === true && directo.contentDetails.enableAutoStart && directo.contentDetails.enableAutoStop && directo.contentDetails.enableDvr === false, JSON.stringify(directo));
revisa('el título dice qué es y qué cámara', directo?.snippet?.title === 'Entrenamiento T10 · Cancha 1');
revisa('cada directo se enlaza a la transmisión de su cámara', yt.llamadas.filter(l => l.ruta === '/liveBroadcasts/bind').map(l => l.query.streamId).join() === 'stream-1,stream-2');
const llega = await hasta(() => probe('clave-yt-secreta-1') === 'aac,h264' && probe('clave-yt-secreta-2') === 'aac,h264', 25000);
revisa('a "YouTube" llega video H.264 + audio de las 2 cámaras', !!llega);
const est = JSON.parse(fs.readFileSync(path.join(TMP, 'youtube-estado.json'), 'utf8'));
revisa('las transmisiones por cámara se guardan para reusarse', est.streams['1'].id === 'stream-1' && est.streams['2'].id === 'stream-2');

// 2. Detener.
llama('v2_live_youtube_detener', { organization_id: ORG, youtube_id: tx.id }, ADMIN);
await agente.ciclo();
revisa('Detener: la laptop termina los directos', yt.llamadas.filter(l => l.ruta === '/liveBroadcasts/transition' && l.query.broadcastStatus === 'complete').length === 2);
const corta = await hasta(() => !probe('clave-yt-secreta-1') && !probe('clave-yt-secreta-2'), 15000);
revisa('Detener: deja de subir video', !!corta);
for (const p of agente.porBorrar) p.desde = 0;
await agente.ciclo();
revisa('Detener: los directos se borran de YouTube', yt.llamadas.filter(l => l.ruta === '/liveBroadcasts' && l.metodo === 'DELETE').length === 2 && agente.porBorrar.length === 0);

// 3. Segunda vez: reusa las transmisiones (no crea claves nuevas).
const tx2 = llama('v2_live_youtube_automatico', { organization_id: ORG, camaras: [2], titulo: null, minutos: 30 }, ADMIN);
await agente.ciclo();
const pub2 = await hasta(() => { const p = llama('v2_live_youtube_publico', { enlace: tx2.enlace }); return p.ok ? p : null; });
revisa('la segunda vez reusa la transmisión de la cámara (sin crear otra)', pub2?.canales?.length === 1 && yt.streams === 2);
llama('v2_live_youtube_detener', { organization_id: ORG, youtube_id: tx2.id }, ADMIN);
await agente.ciclo();

// 4. YouTube sin directos activados: el staff lo ve en palabras.
yt.falla = 'liveStreamingNotEnabled';
const tx3 = llama('v2_live_youtube_automatico', { organization_id: ORG, camaras: [1], minutos: 30 }, ADMIN);
await agente.ciclo();
const mal = await hasta(() => { const a = llama('v2_live_youtube_activas', { organization_id: ORG }, ADMIN).find(x => x.id === tx3.id); return a?.estado === 'error' ? a : null; });
revisa('si YouTube no tiene directos activados, el staff lo lee en palabras', /no tiene activados los directos/.test(mal?.error || ''), JSON.stringify(mal));
revisa('y el enlace dice que falló', llama('v2_live_youtube_publico', { enlace: tx3.enlace }).motivo === 'fallo_transmision');
yt.falla = null;

// 5. Laptop desconectada en Tanner LIVE: su código deja de servir.
llama('v2_live_agente_revocar', { organization_id: ORG, agente_id: lap.id }, ADMIN);
const fuera = await agente.ciclo();
revisa('si desconectan la laptop en Tanner LIVE, ella se entera y no transmite', fuera === 'fuera' && agente.sesiones.size === 0);

// 6. Nada de claves en lo que imprime.
const todo = bitacora.join('\n');
revisa('la bitácora de la laptop dice lo que pasa', /AL AIRE/.test(todo) && /Al aire en YouTube/.test(todo) && /apagada/.test(todo), todo.slice(0, 300));
revisa('la laptop nunca imprime la clave del DVR, el código, el permiso de Google ni las claves de YouTube',
  ![DVR.clave, encodeURIComponent(DVR.clave), codigo, 'refresh-token-secreto', 'clave-yt-secreta', 'secreto-del-cliente-google'].some(s => todo.includes(s)));
fs.writeFileSync(path.join(TMP, 'bitacora.txt'), todo);

await agente.apagaTodo();
console.log(`\nUn botón · punta a punta · ${n - fallos}/${n} · bitácora en ${TMP}`);
limpia(); rest.close(); ytSrv.close();
process.exit(fallos ? 1 : 0);
