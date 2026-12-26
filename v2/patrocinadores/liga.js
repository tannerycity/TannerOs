/* La página o red de una marca (h174): se escribe como salga y se guarda como
   liga https. "@marca" es su Instagram. Se prueba en scripts/qa-home-metricas.mjs. */
export function ligaDeMarca(texto) {
  const t = String(texto || '').trim();
  if (!t) return null;
  if (/^@[\w.]{1,30}$/.test(t)) return `https://www.instagram.com/${t.slice(1)}`;
  const conEsquema = /^[a-z][a-z0-9+.-]*:/i.test(t) && !/^[\w.-]+:\d/.test(t) ? t.replace(/^http:/i, 'https:') : `https://${t}`;
  let u; try { u = new URL(conEsquema); } catch { u = null; }
  if (!u || u.protocol !== 'https:' || u.username || !/^[^.]+(\.[^.]+)+$/.test(u.hostname) || u.href.length > 300)
    throw new Error('Escribe la página o el Instagram de la marca. Ejemplo: marca.com o @marca.');
  return u.href;
}
