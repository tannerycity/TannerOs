/* La foto de una idea (24/12/2026): agregar, cambiar o quitar. Bucket privado;
 * la ve quien ve la idea (h167). Se sube reducida, con miniatura. */
import { encodeVariant, FULL_MAX_SIDE, FULL_MAX_BYTES, UPLOAD_CACHE_CONTROL } from '/v2/image-encode.js';
export const BUCKET = 'tanneros-private';

function lee(file) {
  return new Promise((ok, no) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); ok(img); };
    img.onerror = () => { URL.revokeObjectURL(url); no(new Error('No pudimos leer esa foto. Prueba con otra.')); };
    img.src = url;
  });
}
const borra = (supabase, rutas) => { const r = rutas.filter(Boolean); return r.length ? supabase.storage.from(BUCKET).remove(r).catch(() => {}) : null; };

export async function subeFoto(supabase, rpc, org, idea, file) {
  if (!file || (file.type && !file.type.startsWith('image/'))) throw new Error('Elige una foto.');
  const img = await lee(file);
  // La portada de la tarjeta mide hasta 640 px: la miniatura de listas (260) se vería borrosa.
  const [full, mini] = [await encodeVariant(img, FULL_MAX_SIDE, .82, FULL_MAX_BYTES), await encodeVariant(img, 720, .76, 110 * 1024)];
  const base = `organizations/${org}/ideas/${idea.id}/foto-${Date.now()}`, ruta = `${base}.${full.ext}`, chica = `${base}-thumb.${mini.ext}`;
  const sube = (r, v) => supabase.storage.from(BUCKET).upload(r, v.blob, { contentType: v.mime, cacheControl: UPLOAD_CACHE_CONTROL, upsert: false });
  try {
    const [a, b] = await Promise.all([sube(ruta, full), sube(chica, mini)]);
    if (a.error || b.error) throw a.error || b.error;
    const fila = await rpc('v2_set_idea_photo', { organization_id: org, idea_id: idea.id, photo_path: ruta, photo_thumb_path: chica });
    borra(supabase, [idea.photoPath, idea.photoThumbPath]);
    return fila;
  } catch (e) { await borra(supabase, [ruta, chica]); throw e; }
}
export async function quitaFoto(supabase, rpc, org, idea) {
  const fila = await rpc('v2_set_idea_photo', { organization_id: org, idea_id: idea.id, photo_path: null, photo_thumb_path: null });
  borra(supabase, [idea.photoPath, idea.photoThumbPath]);
  return fila;
}
