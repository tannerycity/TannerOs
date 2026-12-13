// Tanner LIVE · conectar YouTube en la laptop del parque (una sola vez).
//
// Abre el navegador en la página de Google; la persona dueña del canal del
// club entra con SU cuenta y acepta. Google le regresa a esta laptop un
// permiso (refresh token) que se guarda en youtube-token.json. Nadie escribe
// la contraseña de Google en la laptop ni en Tanner LIVE.
//
//   node autoriza.mjs
//
// Para quitar el permiso: borrar youtube-token.json y, en la cuenta de Google,
// Seguridad › Apps con acceso a tu cuenta › quitar "Tanner LIVE".
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { cargaConfig, AQUI_YT } from './transmite.mjs';
import { AUTH_URL, TOKEN_URL, ALCANCE, rutasYoutube } from './youtube.mjs';

const b64url = b => b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

function abreNavegador(url) {
  const [cmd, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '""', url.replace(/&/g, '^&')]]
    : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  try { spawn(cmd, args, { stdio: 'ignore', detached: true }).unref(); } catch (_) {}
}

async function main() {
  let cfg;
  try { cfg = cargaConfig({ modo: 'agente' }); }
  catch (e) { console.error(`\n${e.message}\n`); process.exitCode = 1; return; }
  const verificador = b64url(crypto.randomBytes(32));
  const reto = b64url(crypto.createHash('sha256').update(verificador).digest());
  const estado = b64url(crypto.randomBytes(16));

  const servidor = http.createServer();
  await new Promise(r => servidor.listen(0, '127.0.0.1', r));
  const regreso = `http://127.0.0.1:${servidor.address().port}`;
  const url = `${AUTH_URL}?${new URLSearchParams({ client_id: cfg.youtube.client_id, redirect_uri: regreso, response_type: 'code', scope: ALCANCE,
    access_type: 'offline', prompt: 'consent', code_challenge: reto, code_challenge_method: 'S256', state: estado })}`;

  console.log('\nSe va a abrir el navegador. Entra con la cuenta de Google DUEÑA del canal de YouTube del club y acepta.');
  console.log('Si no se abre, copia esta dirección en el navegador de ESTA computadora:\n');
  console.log(url + '\n');
  abreNavegador(url);

  const codigo = await new Promise((resolve, reject) => {
    servidor.on('request', (q, r) => {
      const u = new URL(q.url, regreso);
      const fin = (msg) => { r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); r.end(`<!doctype html><meta charset="utf-8"><body style="font-family:system-ui;padding:40px"><h2>${msg}</h2><p>Ya puedes cerrar esta pestaña.</p>`); };
      if (u.searchParams.get('state') !== estado) { fin('Algo no coincide. Vuelve a dar doble clic en "Conectar YouTube".'); return; }
      if (u.searchParams.get('error')) { fin('No se dio el permiso.'); reject(new Error('No se dio el permiso en Google.')); return; }
      const c = u.searchParams.get('code');
      if (c) { fin('Listo: YouTube quedó conectado a Tanner LIVE.'); resolve(c); }
    });
    setTimeout(() => reject(new Error('Pasaron 5 minutos sin respuesta de Google. Vuelve a intentarlo.')), 300000).unref();
  }).finally(() => servidor.close());

  const r = await fetch(TOKEN_URL, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: cfg.youtube.client_id, client_secret: cfg.youtube.client_secret, code: codigo,
      code_verifier: verificador, redirect_uri: regreso, grant_type: 'authorization_code' }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.refresh_token) { console.error('\nGoogle no regresó el permiso completo. Vuelve a intentarlo (y acepta todas las casillas).\n'); process.exitCode = 1; return; }
  fs.writeFileSync(rutasYoutube(AQUI_YT).rutaToken, JSON.stringify({ refresh_token: j.refresh_token, conectado: new Date().toISOString() }, null, 2), { mode: 0o600 });
  console.log('\nListo: YouTube quedó conectado. Ahora deja prendido "Tanner LIVE (dejar prendido)".\n');
}

main().catch(e => { console.error(`\n${e.message}\n`); process.exitCode = 1; });
