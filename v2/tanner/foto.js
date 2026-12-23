// La foto del Tanner: se prepara en el celular y se sube al bucket privado.
//
// Salió de la ficha vieja (v2/jugadores/photos.js) tal cual en lo importante:
// una foto completa para el perfil y una miniatura para las listas, primero se
// suben las dos, luego se anota en la base y sólo al final se borran las
// anteriores. Si algo falla a la mitad, se quita lo que se alcanzó a subir.
import { encodeVariant, THUMB_MAX_SIDE, THUMB_MAX_BYTES, FULL_MAX_SIDE, FULL_MAX_BYTES, UPLOAD_CACHE_CONTROL } from '/v2/image-encode.js';

const PHOTO_BUCKET = 'tanneros-private';

export function errorDeFoto(error) {
  const m = String(error?.message || error || '');
  if (/row-level security|not authorized|permission denied/i.test(m)) return 'No tienes permiso para cambiar la foto de este Tanner.';
  if (/invalid photo path|photo upload not found/i.test(m)) return 'La foto no terminó de subir. Vuelve a intentarlo.';
  if (/payload too large|maximum allowed size|too large/i.test(m)) return 'La foto es demasiado pesada. Prueba con otra imagen.';
  if (/failed to fetch|networkerror|load failed/i.test(m)) return 'Se cortó la conexión. La foto anterior sigue ahí: vuelve a intentar.';
  return /^(Selecciona|No pudimos)/.test(m) ? m : 'No pudimos guardar la foto. Vuelve a intentar.';
}

function abreImagen(file) {
  return new Promise((ok, mal) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); ok(img); };
    img.onerror = () => { URL.revokeObjectURL(url); mal(new Error('No pudimos leer esa foto. Prueba con JPG, PNG o WebP.')); };
    img.src = url;
  });
}

export async function subeFoto({ supabase, org, playerId, player, file }) {
  if (!file) throw new Error('Selecciona una foto.');
  if (file.type && !String(file.type).startsWith('image/')) throw new Error('Selecciona una imagen válida.');
  const img = await abreImagen(file);
  if (!(img.naturalWidth || img.width) || !(img.naturalHeight || img.height)) throw new Error('No pudimos leer el tamaño de esa foto.');
  const full = await encodeVariant(img, FULL_MAX_SIDE, .82, FULL_MAX_BYTES), thumb = await encodeVariant(img, THUMB_MAX_SIDE, .75, THUMB_MAX_BYTES);
  const carpeta = `organizations/${org}/players/${playerId}/`, sello = Date.now();
  const uploadedPath = `organizations/${org}/players/${playerId}/profile-${sello}.${full.ext}`;
  const uploadedThumbPath = `organizations/${org}/players/${playerId}/profile-${sello}-thumb.${thumb.ext}`;
  const cubeta = supabase.storage.from(PHOTO_BUCKET);
  const quita = rutas => cubeta.remove(rutas).catch(() => {});
  const [a, b] = await Promise.all([
    supabase.storage.from(PHOTO_BUCKET).upload(uploadedPath, full.blob, { contentType: full.mime, cacheControl: UPLOAD_CACHE_CONTROL, upsert: false }),
    supabase.storage.from(PHOTO_BUCKET).upload(uploadedThumbPath, thumb.blob, { contentType: thumb.mime, cacheControl: UPLOAD_CACHE_CONTROL, upsert: false })
  ]);
  if (a.error || b.error) { await quita([uploadedPath, uploadedThumbPath]); throw a.error || b.error; }
  const { error } = await supabase.rpc('v2_set_player_photo', { organization_id: org, player_id: playerId, photo_path: uploadedPath, photo_thumb_path: uploadedThumbPath });
  if (error) { await quita([uploadedPath, uploadedThumbPath]); throw error; }
  // Las anteriores sólo si eran de este Tanner y de este bucket.
  if (player?.photoBucket === PHOTO_BUCKET) {
    const viejas = [player.photoPath, player.photoThumbPath].filter(r => r && r.startsWith(carpeta) && r !== uploadedPath && r !== uploadedThumbPath);
    if (viejas.length) await quita(viejas);
  }
}

// Guardar la foto: en iPhone, la hoja de compartir trae "Guardar imagen".
export async function guardaFoto(src, nombre) {
  const blob = await (await fetch(src)).blob();
  const archivo = new File([blob], `${nombre}.jpg`.replace(/[\\/:*?"<>|]+/g, ''), { type: blob.type || 'image/jpeg' });
  if (navigator.canShare?.({ files: [archivo] })) { await navigator.share({ files: [archivo] }).catch(() => {}); return; }
  const u = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = u; a.download = archivo.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000);
}
