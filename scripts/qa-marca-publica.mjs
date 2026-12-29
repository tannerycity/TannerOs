// Paso 2 de separar Mi Club FC (29/12/2026): lo que ve otro club en las
// páginas públicas, en la pestaña y en lo que se dibuja, no dice Tannery.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { vocabularioDelClub, traduce, tituloDelClub, lemaDelClub } from '../v2/vocabulario.js';
import { esOtroClub, nombrePublico } from '../v2/marca-publica.js';
import { aplicaInstalacion, construir } from './construir.mjs';

let n = 0;
const ok = (c, m) => { if (!c) { console.error(`FALLA: ${m}`); process.exit(1); } n++; };
const RAIZ = path.resolve(new URL('..', import.meta.url).pathname);
const halcones = (() => { const v = vocabularioDelClub({ brand: 'Halcones FC' }); return { ...v.noun, marca: v.marca }; })();
const tannery = (() => { const v = vocabularioDelClub({ brand: 'Tannery City FC' }); return { ...v.noun, marca: v.marca }; })();

// La pestaña
const HOME = 'Tannery City F.C. | Club y academia de fútbol en León, Gto. | Sitio oficial';
ok(tituloDelClub(HOME, halcones) === 'Halcones FC · Mi Club FC', 'la portada de otro club no habla de León ni de Tannery');
ok(tituloDelClub(HOME, tannery) === HOME, 'Tannery conserva su título');
ok(tituloDelClub('Registro Tanner · Tannery City', halcones) === 'Registro jugador · Halcones FC', 'títulos de páginas públicas');
ok(!/F\.C\./.test(traduce('Tienda oficial Tannery City F.C. | Jerseys', halcones)), 'sin "Halcones FC F.C."');

// "familia Tanner"
ok(traduce('Bienvenida, familia Tanner', halcones) === 'Bienvenida, familia', 'familia a secas');
ok(traduce('Gracias, familias Tanner', halcones) === 'Gracias, familias', 'familias a secas');
ok(traduce('Bienvenida, familia Tanner', tannery) === 'Bienvenida, familia Tanner', 'Tannery sigue diciendo familia Tanner');

// Lo que se dibuja: sin vocabulario instalado es Tannery
ok(lemaDelClub().tannery && lemaDelClub().hashtag === '#WeAreTanners', 'lema de Tannery por omisión');

// Quién es otro club
ok(esOtroClub({ brand: 'Halcones FC (demo)' }) && nombrePublico({ brand: 'Halcones FC (demo)' }) === 'Halcones FC', 'demo es otro club, sin "(demo)"');
ok(!esOtroClub({ brand: 'Tannery City FC' }) && !esOtroClub({}), 'Tannery y sin datos: nada cambia');

// La instalación
const base = () => new Map(['/v2/config-supabase.js', '/index.html', '/v2/index.html', '/manifest.webmanifest'].map(r => [r, fs.readFileSync(path.join(RAIZ, r))]));
const c0 = base();
ok(aplicaInstalacion(c0, {}) === null && c0.get('/index.html').equals(fs.readFileSync(path.join(RAIZ, 'index.html'))), 'sin INSTALACION nada cambia');
const c1 = base();
ok(aplicaInstalacion(c1, { INSTALACION: 'plataforma' }) === 'plataforma', 'acepta plataforma');
ok(c1.get('/v2/config-supabase.js').toString().includes("INSTALACION = 'plataforma'"), 'la config sabe que es Mi Club FC');
for (const r of ['/index.html', '/v2/index.html']) {
  const h = c1.get(r).toString(), head = h.slice(0, h.indexOf('</head>'));
  ok(/<title>Mi Club FC/.test(head), `${r}: título de Mi Club FC`);
  ok(!/Tannery|tannerycity|León|1850/.test(head.replace(/<!--[\s\S]*?-->/g, '')), `${r}: el <head> ya no anuncia a Tannery`);
}
ok(JSON.parse(c1.get('/manifest.webmanifest')).name === 'Mi Club FC', 'la app instalada se llama Mi Club FC');
let fallo = false; try { aplicaInstalacion(base(), { INSTALACION: 'otra' }); } catch { fallo = true; }
ok(fallo, 'INSTALACION desconocida no publica');

// Construcción completa en modo Tannery: el sitio de hoy no cambia
const destino = fs.mkdtempSync(path.join(os.tmpdir(), 'construye-'));
const previo = process.env.INSTALACION; delete process.env.INSTALACION;
try { construir(destino); } finally { if (previo !== undefined) process.env.INSTALACION = previo; }
ok(fs.readFileSync(path.join(destino, 'v2/config-supabase.js'), 'utf8').includes("INSTALACION = 'tannery'"), 'sin variables queda Tannery');
fs.rmSync(destino, { recursive: true, force: true });

console.log(`Marca pública OK · ${n} revisiones: título, familia, lema, otro club e instalación de Mi Club FC`);
