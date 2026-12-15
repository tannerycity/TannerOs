/* La marca del club llega a todo desde 4 colores (14/12/2026).
 *
 * Lo que se protege: v2/branding.js sólo escribe --tos-marca-*, y /tokens.css
 * hace que los nombres viejos (--ink, --tos-ink, --tc-navy, --gold…) los sigan.
 * Si alguien vuelve a fijar uno de esos nombres en otra hoja, la marca de otro
 * club deja de verse ahí: eso lo vigila scripts/barreras/una-sola-fuente.mjs.
 * Aquí se prueba en un navegador de verdad que la cadena funciona.
 */
import fs from 'node:fs';
import { chromium } from 'playwright-core';

let fallos = 0, corridas = 0;
const revisa = (nombre, ok, detalle) => { corridas++; if (!ok) { fallos++; console.error(` - ${nombre}${detalle ? `\n   ${detalle}` : ''}`); } };

const tokens = fs.readFileSync(new URL('../tokens.css', import.meta.url), 'utf8');
const branding = fs.readFileSync(new URL('../v2/branding.js', import.meta.url), 'utf8');
// Los 4 viven en MARCA_VARS; applyBranding y el portal de Familias los escriben
// con aplicaColoresDeMarca. Ningún otro color se escribe a mano.
const mapa = (branding.match(/MARCA_VARS=\{([^}]*)\}/) || [])[1] || '';
const escritas = [...mapa.matchAll(/'(--[a-z0-9-]+)'/g)].map(m => m[1]);
revisa('branding.js escribe exactamente los 4 colores de marca',
  JSON.stringify(escritas.sort()) === JSON.stringify(['--tos-marca-acento', '--tos-marca-fondo', '--tos-marca-primario', '--tos-marca-secundario']), escritas.join(', '));
revisa('applyBranding usa aplicaColoresDeMarca', /aplicaColoresDeMarca\(c,root\)/.test(branding));
const sueltas = [...branding.matchAll(/setProperty\('(--(?:ink|teal|gold|tos-[a-z-]+))'/g)].map(m => m[1]).filter(v => !/^--tos-(barra)$/.test(v));
revisa('nadie más escribe --ink/--tos-* a mano en branding.js', !sueltas.length, sueltas.join(', '));

const navegador = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
try {
  const pagina = await navegador.newPage();
  await pagina.setContent(`<style>${tokens}</style><a id="a" style="color:var(--teal)">x</a><b id="b" style="background:var(--tos-ink-deep)">y</b>`);
  const lee = () => pagina.evaluate(() => {
    const r = getComputedStyle(document.documentElement), v = n => r.getPropertyValue(n).trim().toLowerCase();
    return { ink: v('--ink'), tosInk: v('--tos-ink'), tcNavy: v('--tc-navy'), gold: v('--gold'), tcGold: v('--tc-gold'), bg: v('--tos-bg'), tosTeal: v('--tos-teal'),
      enlace: getComputedStyle(document.getElementById('a')).color, hondo: getComputedStyle(document.getElementById('b')).backgroundColor };
  });
  const tc = await lee();
  revisa('sin club: los nombres viejos dan el azul del escudo', tc.ink === '#184159' && tc.tosInk === '#184159' && tc.tcNavy === '#184159', JSON.stringify(tc));
  revisa('sin club: el oro es el del escudo', tc.gold === '#c6ac5c' && tc.tcGold === '#c6ac5c', JSON.stringify(tc));

  await pagina.evaluate(() => {
    const s = document.documentElement.style;
    s.setProperty('--tos-marca-primario', '#23395b'); s.setProperty('--tos-marca-secundario', '#3b8e7a');
    s.setProperty('--tos-marca-acento', '#e0b23a'); s.setProperty('--tos-marca-fondo', '#ffffff');
  });
  const club = await lee();
  revisa('otro club: --ink, --tos-ink y --tc-navy siguen su primario', club.ink === '#23395b' && club.tosInk === '#23395b' && club.tcNavy === '#23395b', JSON.stringify(club));
  revisa('otro club: --gold y --tc-gold siguen su acento', club.gold === '#e0b23a' && club.tcGold === '#e0b23a', JSON.stringify(club));
  revisa('otro club: fondo y petróleo siguen su marca', club.bg === '#ffffff' && club.tosTeal === '#3b8e7a', JSON.stringify(club));
  revisa('el enlace usa el petróleo del club, oscurecido para leerse', club.enlace !== tc.enlace && /^(rgb|color)/.test(club.enlace), `${tc.enlace} → ${club.enlace}`);
  revisa('el azul hondo de la barra sigue al club', club.hondo !== tc.hondo, `${tc.hondo} → ${club.hondo}`);
} finally { await navegador.close(); }

if (fallos) { console.error(`Marca única: ${fallos} de ${corridas} fallaron`); process.exit(1); }
console.log(`Marca única QA OK · ${corridas} revisiones: 4 colores de marca llegan a los nombres viejos`);
