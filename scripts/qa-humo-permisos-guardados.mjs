/* PERMISOS GUARDADOS (26/12/2026). Mich: "que sea más rápido". La siguiente
 * pantalla arranca con quién soy y qué puedo abrir ya sabidos. Aquí se cuida lo
 * que no puede pasar: permisos de otra cuenta, viejos para siempre o de un error. */
import { chromium } from 'playwright-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
let casos = 0, fallos = 0;
const revisa = (n, ok, d = '') => { casos++; if (!ok) { fallos++; console.error(` - ${n} :: ${JSON.stringify(d)}`); } };
const RAIZ = path.resolve(new URL('..', import.meta.url).pathname);
const srv = http.createServer((q, r) => { const p = q.url.split('?')[0], f = path.join(RAIZ, p);
  if (p === '/') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end('<!doctype html><title>x</title>'); }
  if (!f.startsWith(RAIZ) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': 'text/javascript' }); r.end(fs.readFileSync(f)); });
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const nav = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args: ['--no-sandbox'] });
const pg = await nav.newPage(); await pg.goto(`http://127.0.0.1:${srv.address().port}/`);
const x = await pg.evaluate(async () => {
  const { conPermisosGuardados } = await import('/v2/permisos-guardados.js');
  const soy = id => localStorage.setItem('sb-pacnegivzgxpanphrnwp-auth-token', JSON.stringify({ user: { id } }));
  const base = { rol: 'Presidencia', error: null, llamadas: [], tarda: 0 };
  let sale;
  const cliente = () => conPermisosGuardados({ auth: { onAuthStateChange: f => { sale = () => f('SIGNED_OUT'); } },
    rpc: async (n, a) => { base.llamadas.push(n); const { rol, error, tarda } = base; await new Promise(r => setTimeout(r, tarda)); return error ? { data: null, error } : { data: rol ? [{ role: rol }] : [], error: null }; } });
  const rol = async (c, n = 'v2_my_context', a) => (await c.rpc(n, a)).data?.[0]?.role ?? null;
  const calma = () => new Promise(r => setTimeout(r, 30));
  const s = {}; const c = cliente(), otro = cliente();
  soy('mich');
  await Promise.all([rol(c), rol(c)]); s.juntas = base.llamadas.length;
  const filas = (await c.rpc('v2_my_context')).data; filas[0].role = 'hackeado'; await calma(); s.copia = await rol(c); await calma();
  base.llamadas = []; base.tarda = 200; const t = performance.now(); s.guardado = await rol(otro); s.ms = performance.now() - t; s.revisa = base.llamadas.length; base.tarda = 0;
  await new Promise(r => setTimeout(r, 230));
  base.rol = 'Taquilla'; s.unaVez = await rol(c); await calma(); s.siguiente = await rol(c); await calma();
  soy('zul'); base.rol = 'Formadores'; s.otraCuenta = await rol(c); await calma();
  s.porClub = [await rol(c, 'v2_my_navigation', { organization_id: 'a' })]; base.rol = 'Academia'; s.porClub.push(await rol(c, 'v2_my_navigation', { organization_id: 'b' }));
  await c.rpc('v2_update_membership', {}); s.trasCambio = await rol(c); await calma();
  sale(); s.alSalir = Object.keys(sessionStorage).filter(k => k.startsWith('tc-permisos')).length;
  base.error = { message: 'red' }; s.error = !!(await c.rpc('v2_my_context')).error; base.error = null; base.rol = ''; await rol(c); s.sinClub = Object.keys(sessionStorage).length;
  base.rol = 'Marketing'; await rol(c); const k = Object.keys(sessionStorage)[0]; const g = JSON.parse(sessionStorage.getItem(k)); g.t -= 6 * 60000; sessionStorage.setItem(k, JSON.stringify(g)); base.rol = 'Scouting'; s.vencido = await rol(c);
  base.tarda = 60; sessionStorage.clear(); const tarde = rol(c); sale(); await tarde; await calma(); s.tardia = Object.keys(sessionStorage).length; base.tarda = 0;
  base.llamadas = []; await c.rpc('v2_players', {}); await c.rpc('v2_players', {}); s.datos = base.llamadas.length;
  localStorage.clear(); base.llamadas = []; await rol(c); await rol(c); s.anonimo = base.llamadas.length;
  return s;
});
revisa('el marco y el módulo preguntan una sola vez', x.juntas === 1, x);
revisa('nadie le cambia los permisos a otro', x.copia === 'Presidencia', x);
revisa('la siguiente pantalla no espera, y se revisa por detrás', x.guardado === 'Presidencia' && x.ms < 100 && x.revisa === 1, x);
revisa('un cambio de permisos entra en la pantalla que sigue', x.siguiente === 'Taquilla', x);
revisa('otra cuenta nunca hereda los permisos', x.otraCuenta === 'Formadores', x);
revisa('cada club, los suyos', x.porClub.join() === 'Formadores,Academia', x);
revisa('al cambiar un acceso se olvida lo guardado', x.trasCambio === 'Academia', x);
revisa('al cerrar sesión no queda nada, ni lo que venía en camino', x.alSalir === 0 && x.tardia === 0, x);
revisa('un error o "sin club" no se guarda', x.error && x.sinClub === 0, x);
revisa('a los 5 minutos se vuelve a preguntar', x.vencido === 'Scouting', x);
revisa('los datos del club nunca se guardan aquí', x.datos === 2, x);
revisa('sin sesión, todo como siempre', x.anonimo === 2, x);
await nav.close(); srv.close();
if (fallos) { console.error(`Permisos guardados FAILED · ${fallos} de ${casos}`); process.exit(1); }
console.log(`Permisos guardados OK · ${casos} revisiones: rápido, por cuenta y por club, y nada queda al salir`);
