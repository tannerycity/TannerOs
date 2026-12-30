// Un sitio, dos dominios (30/12/2026): app.tannerycity.com → Tannery,
// app.miclubfc.mx → Mi Club FC (su base, su marca, su sitio).
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const inst = require('../api/_instalacion.js');
const vista = require('../api/vista-previa.js');
const ficha = require('../api/ficha.js');
import { MI_CLUB_FC, esDominioMiClubFC, SUPABASE_URL, INSTALACION, SITIO } from '../v2/config-supabase.js';
import { esDominioPlataforma } from '../v2/plataforma.js';

let n = 0;
const ok = (c, m) => { if (!c) { console.error(`FALLA: ${m}`); process.exit(1); } n++; };
const req = host => ({ headers: { host } });

// Navegador
ok(SUPABASE_URL.includes('pacnegivzgxpanphrnwp') && INSTALACION === 'tannery' && SITIO === 'https://app.tannerycity.com', 'sin dominio de Mi Club FC: Tannery');
for (const h of ['app.miclubfc.mx', 'miclubfc.mx', 'www.miclubfc.mx', 'APP.MICLUBFC.MX']) ok(esDominioMiClubFC(h), `${h} es de Mi Club FC`);
for (const h of ['app.tannerycity.com', 'tanneros-x-tannery-city.vercel.app', 'miclubfc.mx.evil.com', 'localhost', '']) ok(!esDominioMiClubFC(h), `${h || '(vacío)'} no es de Mi Club FC`);
ok(esDominioPlataforma('app.miclubfc.mx') && esDominioPlataforma('www.miclubfc.mx') && !esDominioPlataforma('app.tannerycity.com'), 'la portada de la plataforma sale en miclubfc.mx');
ok(/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(MI_CLUB_FC.url) && MI_CLUB_FC.sitio === 'https://app.miclubfc.mx', 'datos de Mi Club FC bien formados');
ok(MI_CLUB_FC.llave === '' || /^sb_publishable_[A-Za-z0-9_-]+$/.test(MI_CLUB_FC.llave), 'la llave de Mi Club FC es la publicable, nunca la secreta');

// Servidor: mismos valores que el navegador
ok(inst.MI_CLUB_FC.url === MI_CLUB_FC.url && inst.MI_CLUB_FC.llave === MI_CLUB_FC.llave && inst.MI_CLUB_FC.sitio === MI_CLUB_FC.sitio, 'api/_instalacion.js y v2/config-supabase.js dicen lo mismo de Mi Club FC');
ok([...inst.DOMINIOS_MI_CLUB_FC].sort().join() === [...MI_CLUB_FC.dominios].sort().join(), 'los mismos dominios');
ok(inst.instalacionDe(req('app.tannerycity.com')) === inst.TANNERY, 'Tannery por su dominio');
ok(inst.instalacionDe({}) === inst.TANNERY, 'sin host: Tannery');
ok(inst.instalacionDe(req('app.miclubfc.mx')) === (MI_CLUB_FC.llave ? inst.MI_CLUB_FC : inst.TANNERY), 'Mi Club FC por su dominio (cuando ya tiene llave)');
ok(inst.hostDe({ headers: { 'x-forwarded-host': 'App.MiClubFC.mx:443, otro' } }) === 'app.miclubfc.mx', 'lee el host detrás de Vercel');

// Vistas previas
const portada = vista.armaPortadaPlataforma('https://app.miclubfc.mx');
ok(portada.includes('Mi Club FC') && !/tannery/i.test(portada), 'la portada de Mi Club FC para WhatsApp no dice Tannery');
ok(vista.logoDe({ assets: { logo: 'o/l.png' } }, inst.MI_CLUB_FC).startsWith(MI_CLUB_FC.url), 'el logo sale de la base de cada quien');
const f = ficha.armaFicha('a'.repeat(64), 'https://app.miclubfc.mx', inst.MI_CLUB_FC);
ok(f.includes(`${MI_CLUB_FC.url}/functions/v1/ficha`) && !/tannery|tanner\b/i.test(f), 'la ficha en Mi Club FC: su base, sin Tannery');
ok(ficha.armaFicha('a'.repeat(64), 'https://app.tannerycity.com').includes('Tannery City FC'), 'la ficha de Tannery igual que antes');

// Vercel
const v = JSON.parse(fs.readFileSync('vercel.json', 'utf8'));
const deMcfc = v.redirects.filter(r => (r.has || []).some(h => h.type === 'host' && /miclubfc/.test(h.value)));
ok(deMcfc.some(r => r.source === '/' && r.destination.includes('pagina=portada') && r.has.some(h => h.key === 'user-agent')), 'sólo los robots de vista previa van a la portada de Mi Club FC');
ok(deMcfc.some(r => r.source === '/manifest.webmanifest' && r.destination === '/manifest-mi-club-fc.webmanifest'), 'el ícono de la app en Mi Club FC');
const m = JSON.parse(fs.readFileSync('manifest-mi-club-fc.webmanifest', 'utf8'));
ok(m.name === 'Mi Club FC' && m.icons.every(i => fs.existsSync(i.src.slice(1))), 'manifest de Mi Club FC con íconos que existen');
const tiendaTannery = v.redirects.find(r => r.destination.includes('club=tannery-city-fc'));
ok((tiendaTannery.missing || []).some(h => h.type === 'host' && /miclubfc/.test(h.value)), 'una liga de la tienda sin club en miclubfc.mx no cae en Tannery');

// Link corto de registro (30/12/2026): app.miclubfc.mx/<club> → /registro/?club=<club>.
{
  const { RUTAS_RESERVADAS, esReservada } = await import('../v2/rutas-reservadas.js');
  const corto = v.redirects.filter(r => r.source.startsWith('/:club(') && r.destination === '/registro/?club=:club');
  ok(corto.length === 1 && (corto[0].has || []).some(h => h.type === 'host' && /miclubfc/.test(h.value)), 'link corto: una sola regla y sólo en miclubfc.mx');
  const patron = corto[0].source.slice('/:club('.length, -1);
  const re = new RegExp(`^/(${patron})/?$`);
  const lleva = x => { const m = re.exec(x); return m ? m[1] : null; };
  ok(lleva('/titanes') === 'titanes' && lleva('/titanes/') === 'titanes' && lleva('/halcones-fc') === 'halcones-fc', 'link corto: /titanes lleva a su registro');
  // Ninguna pantalla ni carpeta de la app cae en el link corto.
  const segs = new Set();
  for (const k of ['redirects', 'rewrites']) for (const r of v[k]) { const m = /^\/([a-z0-9-]+)(?:\/|$)/.exec(r.source); if (m) segs.add(m[1]); }
  for (const d of fs.readdirSync('.', { withFileTypes: true })) if (d.isDirectory() && /^[a-z0-9-]+$/.test(d.name)) segs.add(d.name);
  const faltan = [...segs].filter(x => !RUTAS_RESERVADAS.includes(x));
  ok(!faltan.length, `link corto: rutas sin reservar en v2/rutas-reservadas.js: ${faltan.join(', ')}`);
  const choca = RUTAS_RESERVADAS.filter(x => lleva('/' + x) || lleva('/' + x + '/'));
  ok(!choca.length, `link corto: vercel.json deja pasar rutas reservadas: ${choca.join(', ')}`);
  ok(esReservada('Demo') && esReservada('panel') && !esReservada('titanes'), 'link corto: el alta rechaza nombres de pantallas');
  ok(!lleva('/a') && !lleva('/manifest.webmanifest') && !lleva('/icon-192.png'), 'link corto: archivos y nombres de una letra no caen');
}
console.log(`Dos dominios OK · ${n} revisiones: navegador y servidor eligen por dominio, vistas previas, manifest y link corto`);
