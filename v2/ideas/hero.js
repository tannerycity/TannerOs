/* La cara del club en Ideas y en el inicio de Marketing (24/12/2026,
 * Presidencia: "que tuviera personalidad la marca"). Es machote: Tannery sale
 * con Tano y su escudo; cualquier otro club, con el suyo y sus colores. Hasta
 * que se sabe de qué club es, no sale ninguno. */
import { esTannery } from '/v2/plataforma.js';
import { brandingAssetUrl } from '/v2/branding.js';
import { primerNombre } from '/v2/ideas/ideas.js';

export function arteDelClub(marca) {
  if (!marca) return { figura: null, sello: null, propia: false };
  const sello = brandingAssetUrl(marca.assets?.mark || marca.assets?.logoDark || marca.assets?.logo);
  return esTannery(marca) ? { figura: '/brand/tano/tano-abrazo.webp', sello: '/brand/crest-gold.png', propia: true } : { figura: sello, sello, propia: false };
}
export function ponArte(raiz = document) {
  const pinta = () => {
    const a = arteDelClub(window.__tosBranding);
    document.documentElement.style.setProperty('--id-sello', a.sello ? `url("${a.sello}")` : 'none');
    raiz.querySelectorAll('[data-arte]').forEach(m => {
      if (m.dataset.arte === (a.figura || '')) return; m.dataset.arte = a.figura || '';
      m.innerHTML = a.figura ? `<img src="${a.figura}" alt="" decoding="async">` : ''; m.classList.toggle('propia', a.propia);
    });
  };
  window.addEventListener('tanneros:branding', pinta); pinta(); return pinta;
}
// Una cuenta compartida se llama como su rol ("Presidencia") o como el aparato: no es el nombre de nadie.
export const quienEs = (nombre, rol = '') => { const n = String(nombre || '').trim(); return !n || n.toLowerCase() === String(rol || '').trim().toLowerCase() || /^(ipad|iphone|tablet|taquilla|presidencia)$/i.test(n) ? '' : primerNombre(n); };
export function saludo(nombre, n, rol = '') {
  const quien = quienEs(nombre, rol), pre = quien ? `${quien}, ` : '';
  const t = n === 0 ? `${pre}vas al día` : n === 1 ? `${pre}te toca 1` : `${pre}te tocan ${n}`;
  return t[0].toUpperCase() + t.slice(1);
}
// El título se achica con la palabra más larga: un nombre nunca se parte a la mitad.
export function ponTitulo(el, texto) {
  el.textContent = texto; el.style.setProperty('--letras', Math.max(6, ...texto.split(/\s+/).map(p => p.length)));
}
