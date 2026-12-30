// Construye lo que publica Vercel en dist/: el mismo sitio, con una huella de
// contenido en cada archivo que piden las pantallas.
//
// Por qué existe: cada pantalla pedía 20-30 archivos (JS, CSS, fuentes) y el
// navegador tenía que preguntarle a Vercel por cada uno en cada visita
// ("no-cache"). Las versiones a mano (?v=20260821f) se olvidaban, y el mismo
// archivo llegaba con y sin versión, así que se bajaba dos veces.
//
// Aquí cada referencia "/v2/shell.js" (con o sin ?v= viejo) se vuelve
// "/v2/shell.js?v=<huella>". La huella sale del contenido del archivo y de
// todo lo que importa, así que:
//   - si el archivo no cambió, la URL es la misma y el navegador lo usa de su
//     caché sin preguntar (vercel.json lo marca "immutable" un año);
//   - si cambió él o algo que importa, la URL cambia y se baja la nueva.
// El HTML nunca lleva huella: siempre se revisa, y es el que apunta a lo nuevo.
//
// El repositorio no cambia: las pruebas corren contra el código tal cual y la
// huella sólo existe en dist/.
//
// Uso:  node scripts/construir.mjs [carpeta-destino]   (por omisión dist/)

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const RAIZ = path.resolve(new URL('..', import.meta.url).pathname);
const DESTINO = path.resolve(RAIZ, process.argv[2] || 'dist');

// Lo que no es sitio: herramientas, documentación, la base, las funciones de
// servidor (Vercel las toma de api/ en la raíz) y el propio destino.
const FUERA = new Set(['.git', '.github', '.claude', 'node_modules', 'docs', 'scripts', 'supabase', 'api',
  'dist', 'README.md', 'vercel.json', '.gitignore', '.vercelignore']);

// Lo que se reescribe: donde viven las referencias.
const CON_REFERENCIAS = new Set(['.html', '.js', '.css']);

// Archivos cuya URL no puede cambiar nunca: el service worker se registra por
// su URL; con otra, el navegador instalaría uno nuevo en cada publicación.
const URL_FIJA = new Set(['/sw.js']);

// "/ruta/archivo.ext" entre comillas o dentro de url(...), con o sin un ?v=
// viejo. Las rutas armadas con ${...} no entran: se quedan sin huella y se
// revisan en cada visita, que es lo seguro.
const REF = /(['"`(])(\/[A-Za-z0-9_\-./]+\.(?:js|mjs|css|png|svg|jpg|jpeg|webp|woff2))(?:\?v=[A-Za-z0-9._-]*)?(?=['"`)])/g;

// import ... from './x.js' (26/12/2026). Se quedaban sin huella: el mismo módulo
// se bajaba y se ejecutaba dos veces, una por "/v2/x.js?v=..." y otra por
// "/v2/x.js". Se vuelven absolutas y siguen la regla de todas.
const RELATIVA = /(\bfrom\s*)(['"])(\.{1,2}\/[A-Za-z0-9_\-./]+\.m?js)(?:\?v=[A-Za-z0-9._-]*)?\2/g;

// Imports que el navegador necesita sí o sí para arrancar (no import()).
const ESTATICO = /(?:\bfrom|\bimport)\s*['"](\/[A-Za-z0-9_\-./]+\.m?js)(?:\?v=[A-Za-z0-9._-]*)?['"]/g;

// Pantallas que anuncian desde el HTML todos sus módulos. Sin esto el navegador
// los descubre en cascada (app → shell → cliente → librería): cinco vueltas a
// la red antes de pintar. Es la puerta principal de los papás.
const PRECARGA = new Set(['/v2/familias/index.html']);

function archivos(dir, rel = '') {
  const lista = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!rel && FUERA.has(e.name)) continue;
    const r = rel + '/' + e.name;
    if (e.isDirectory()) lista.push(...archivos(path.join(dir, e.name), r));
    else if (e.isFile()) lista.push(r);
  }
  return lista;
}

const RESCATE = '/v2/rescate.js';

// A qué Supabase apunta esta instalación (29/12/2026). Un solo código, dos
// instalaciones: Tannery y Mi Club FC. Si Vercel trae SUPABASE_URL y
// SUPABASE_PUBLISHABLE_KEY, se escriben en /v2/config-supabase.js (el único
// archivo del navegador que las nombra) y en los <link preconnect> del HTML.
// Sin ellas no cambia nada: queda el de Tannery.
const CONFIG = '/v2/config-supabase.js';
export function aplicaSupabase(contenido, env = process.env) {
  const url = String(env.SUPABASE_URL || '').trim().replace(/\/+$/, ''), llave = String(env.SUPABASE_PUBLISHABLE_KEY || '').trim();
  if (!url && !llave) return null;
  if (!url || !llave) throw new Error('SUPABASE_URL y SUPABASE_PUBLISHABLE_KEY van juntas: falta una');
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)) throw new Error(`SUPABASE_URL no parece de Supabase: ${url}`);
  if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(llave)) throw new Error('SUPABASE_PUBLISHABLE_KEY debe ser la llave publicable (sb_publishable_...), nunca la secreta');
  const conf = contenido.get(CONFIG).toString('utf8');
  const antes = conf.match(/SUPABASE_URL = '([^']+)'/)?.[1];
  if (!antes) throw new Error(`${CONFIG} ya no declara SUPABASE_URL = '...'`);
  contenido.set(CONFIG, Buffer.from(conf
    .replace(/SUPABASE_URL = '[^']+'/, `SUPABASE_URL = '${url}'`)
    .replace(/SUPABASE_LLAVE = '[^']+'/, `SUPABASE_LLAVE = '${llave}'`)));
  for (const [r, buf] of contenido) {
    if (!r.endsWith('.html')) continue;
    const html = buf.toString('utf8');
    if (html.includes(antes)) contenido.set(r, Buffer.from(html.split(antes).join(url)));
  }
  return url;
}

// Qué instalación es (paso 2, 29/12/2026): INSTALACION=plataforma es Mi Club
// FC. La config lo sabe (la entrada sin ?club= es la de la plataforma y las
// páginas públicas no caen en Tannery) y la portada deja de anunciarse como el
// sitio de Tannery en Google y en las vistas previas de WhatsApp.
const INSTALACIONES = new Set(['tannery', 'plataforma']);
const PORTADAS = ['/index.html', '/v2/index.html'];
const SEO_PLATAFORMA = {
  titulo: 'Mi Club FC · La app de tu club de fútbol',
  descripcion: 'Mi Club FC: cobranza, jugadores, asistencia, tienda y portal de familias para clubes y academias de fútbol.',
};
// La dirección del sitio (30/12/2026): SITIO_URL=https://... en Vercel. Las
// ligas que se mandan a familias y staff llevan a esta instalación.
export function aplicaSitio(contenido, env = process.env) {
  const sitio = String(env.SITIO_URL || '').trim().replace(/\/+$/, '');
  if (!sitio) return null;
  if (!/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}$/i.test(sitio)) throw new Error(`SITIO_URL debe ser https://dominio, sin ruta: "${sitio}"`);
  const conf = contenido.get(CONFIG).toString('utf8');
  if (!/SITIO = '[^']*'/.test(conf)) throw new Error(`${CONFIG} ya no declara SITIO = '...'`);
  contenido.set(CONFIG, Buffer.from(conf.replace(/SITIO = '[^']*'/, `SITIO = '${sitio}'`)));
  return sitio;
}

export function aplicaInstalacion(contenido, env = process.env) {
  const inst = String(env.INSTALACION || '').trim().toLowerCase();
  if (!inst) return null;
  if (!INSTALACIONES.has(inst)) throw new Error(`INSTALACION debe ser tannery o plataforma, no "${inst}"`);
  const conf = contenido.get(CONFIG).toString('utf8');
  if (!/INSTALACION = '[^']*'/.test(conf)) throw new Error(`${CONFIG} ya no declara INSTALACION = '...'`);
  contenido.set(CONFIG, Buffer.from(conf.replace(/INSTALACION = '[^']*'/, `INSTALACION = '${inst}'`)));
  if (inst !== 'plataforma') return inst;
  const { titulo, descripcion } = SEO_PLATAFORMA;
  for (const r of PORTADAS) {
    if (!contenido.has(r)) continue;
    const html = contenido.get(r).toString('utf8')
      .replace(/<title>[^<]*<\/title>/, `<title>${titulo}</title>`)
      .replace(/(<meta name="description" content=")[^"]*/, `$1${descripcion}`)
      .replace(/(<meta name="apple-mobile-web-app-title" content=")[^"]*/, '$1Mi Club FC')
      .replace(/(<meta property="og:site_name" content=")[^"]*/, '$1Mi Club FC')
      .replace(/(<meta property="og:title" content=")[^"]*/, `$1${titulo}`)
      .replace(/(<meta property="og:description" content=")[^"]*/, `$1${descripcion}`)
      // El dominio propio se sabe al comprarlo: sin canonical ni og:url fijos a Tannery.
      .replace(/\s*<link rel="canonical"[^>]*>/, '')
      .replace(/\s*<meta property="og:url"[^>]*>/, '')
      .replace(/(<meta property="og:image" content=")https:\/\/app\.tannerycity\.com/, '$1')
      // Los datos de Tannery para Google (dirección, teléfono, escudo) no van.
      .replace(/\s*<script type="application\/ld\+json">[\s\S]*?<\/script>/, '');
    contenido.set(r, Buffer.from(html));
  }
  if (contenido.has('/manifest.webmanifest')) {
    const m = JSON.parse(contenido.get('/manifest.webmanifest').toString('utf8'));
    Object.assign(m, { name: 'Mi Club FC', short_name: 'Mi Club FC', description: 'La app de tu club de fútbol' });
    contenido.set('/manifest.webmanifest', Buffer.from(JSON.stringify(m, null, 2)));
  }
  return inst;
}

export function construir(destino = DESTINO) {
  const todos = archivos(RAIZ);
  const existe = new Set(todos);
  const contenido = new Map(todos.map(r => [r, fs.readFileSync(path.join(RAIZ, r))]));
  const supabase = aplicaSupabase(contenido);
  if (supabase) console.log(`Supabase de esta instalación: ${supabase}`);
  const instalacion = aplicaInstalacion(contenido);
  if (instalacion) console.log(`Instalación: ${instalacion}`);
  const sitio = aplicaSitio(contenido);
  if (sitio) console.log(`Sitio: ${sitio}`);
  const conRefs = r => CON_REFERENCIAS.has(path.extname(r));
  for (const r of todos) {
    if (path.extname(r) !== '.js') continue;
    const antes = contenido.get(r).toString('utf8');
    const texto = antes.replace(RELATIVA, (todo, from, comilla, ruta) => {
      const absoluta = path.posix.join(path.posix.dirname(r), ruta);
      return existe.has(absoluta) ? `${from}${comilla}${absoluta}${comilla}` : todo;
    });
    if (texto !== antes) contenido.set(r, Buffer.from(texto));
  }
  // Cada pantalla con módulos lleva el rescate hasta arriba: si su código no carga
  // (un guardado dañado en el teléfono), se repara sola. Home no: tiene el suyo.
  for (const r of todos) {
    if (!r.endsWith('.html') || r === '/index.html' || r === '/v2/index.html') continue;
    const antes = contenido.get(r).toString('utf8');
    if (/<script[^>]+type="module"/.test(antes) && !antes.includes(RESCATE)) contenido.set(r, Buffer.from(antes.replace(/<meta charset[^>]*>/i, m => `${m}<script src="${RESCATE}"></script>`)));
  }
  const deps = new Map();
  for (const r of todos) {
    if (!conRefs(r)) { deps.set(r, []); continue; }
    const d = new Set();
    for (const m of contenido.get(r).toString('utf8').matchAll(REF)) {
      if (existe.has(m[2]) && !URL_FIJA.has(m[2])) d.add(m[2]);
    }
    deps.set(r, [...d]);
  }

  // Huella = contenido propio + contenido de todo lo alcanzable. Sobre el
  // contenido original, no el reescrito: así los ciclos de imports no estorban.
  const propia = new Map(todos.map(r => [r, crypto.createHash('sha256').update(contenido.get(r)).digest('hex')]));
  const huella = new Map();
  const huellaDe = r => {
    if (huella.has(r)) return huella.get(r);
    const visto = new Set([r]), pila = [r];
    while (pila.length) for (const d of deps.get(pila.pop())) if (!visto.has(d)) { visto.add(d); pila.push(d); }
    const h = crypto.createHash('sha256');
    for (const v of [...visto].sort()) h.update(v + '\0' + propia.get(v) + '\0');
    const valor = h.digest('hex').slice(0, 12);
    huella.set(r, valor);
    return valor;
  };

  // Los módulos de una pantalla, en el orden en que se descubren.
  const modulosDe = html => {
    const vistos = new Set();
    let capa = [...html.matchAll(/<script type="module" src="(\/[^"?]+)/g)].map(m => m[1]);
    while (capa.length) {
      const siguiente = [];
      for (const m of capa) {
        if (vistos.has(m) || !existe.has(m)) continue;
        vistos.add(m);
        if (conRefs(m)) for (const i of contenido.get(m).toString('utf8').matchAll(ESTATICO)) siguiente.push(i[1]);
      }
      capa = siguiente;
    }
    return [...vistos];
  };

  fs.rmSync(destino, { recursive: true, force: true });
  let referencias = 0;
  for (const r of todos) {
    const sale = path.join(destino, r);
    fs.mkdirSync(path.dirname(sale), { recursive: true });
    if (!conRefs(r)) { fs.writeFileSync(sale, contenido.get(r)); continue; }
    let original = contenido.get(r).toString('utf8');
    if (PRECARGA.has(r)) original = original.replace('</head>', modulosDe(original).map(m => `<link rel="modulepreload" href="${m}">`).join('') + '</head>');
    const texto = original.replace(REF, (todo, abre, ruta) => {
      if (!existe.has(ruta) || URL_FIJA.has(ruta)) return todo;
      referencias++;
      return `${abre}${ruta}?v=${huellaDe(ruta)}`;
    });
    fs.writeFileSync(sale, texto);
  }
  return { archivos: todos.length, referencias, huella };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { archivos: n, referencias } = construir();
  console.log(`Construido ${path.relative(RAIZ, DESTINO) || '.'}: ${n} archivos, ${referencias} referencias con huella`);
}
