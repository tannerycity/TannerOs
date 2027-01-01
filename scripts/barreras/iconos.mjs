/* EL ÍCONO, EN TODOS LADOS (27/12/2026). Presidencia: "que en todos lados salga
   el ícono de Tannery City". La pestaña traía una T genérica y el navegador
   pedía /favicon.ico y no existía. Que no vuelva a pasar:
   - Toda pantalla declara su ícono.
   - Los archivos que piden navegadores, celulares y avisos existen.
   - Lo que se vende a otros clubes no lleva el escudo de Tannery. */
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const NO_SON_PANTALLA = /^(docs|supabase|node_modules)\//;
// ayuda/: se manda a clubes de Mi Club FC y de Tannery; lleva el neutro.
const DE_LA_PLATAFORMA = ['demo/index.html', 'precios/index.html', 'crear/index.html', 'panel/index.html', 'ayuda/index.html'];

export default function iconos() {
  const errores = [];
  for (const f of ['icon.svg', 'icon-plataforma.svg', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'icon-aviso-96.png', 'favicon.ico', 'apple-touch-icon.png'])
    if (!existsSync(f)) errores.push(`Íconos: falta /${f}`);
  if (existsSync('icon.svg') && !/aria-label="Tannery City"/.test(readFileSync('icon.svg', 'utf8'))) errores.push('Íconos: /icon.svg ya no es el escudo de Tannery City');
  const paginas = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '*.html'], { encoding: 'utf8' }).split('\n').filter(f => f && existsSync(f) && !NO_SON_PANTALLA.test(f));
  for (const f of paginas) {
    const s = readFileSync(f, 'utf8'), liga = s.match(/<link rel="icon" href="([^"?]+)/g)?.join(' ') || '';
    if (!liga) errores.push(`Íconos: ${f} no trae <link rel="icon">`);
    else if (DE_LA_PLATAFORMA.includes(f) !== liga.includes('/icon-plataforma.svg')) errores.push(`Íconos: ${f} trae el ícono equivocado`);
  }
  return errores;
}
