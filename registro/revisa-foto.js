// Aviso de foto oscura o chica (23/12/2026). Sólo aconseja: nunca impide
// avanzar. Presidencia: "no quiero que digan no puedo avanzar por la foto".
// La foto se mide en el teléfono de la familia; no se manda a ningún lado.
export function consejo({ ancho, alto, luz }) {
  if (luz < 48) return 'Salió algo oscura. Si puedes, tómala otra vez con más luz.';
  if (Math.min(ancho, alto) < 400) return 'La foto es muy chica y se puede ver borrosa. Si tienes una más grande, súbela.';
  return '';
}
export async function revisaFoto(file) {
  try {
    const img = await createImageBitmap(file), c = document.createElement('canvas');
    c.width = c.height = 32;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(img, 0, 0, 32, 32);
    const d = x.getImageData(0, 0, 32, 32).data;
    let luz = 0;
    for (let i = 0; i < d.length; i += 4) luz += .2126 * d[i] + .7152 * d[i + 1] + .0722 * d[i + 2];
    const r = { ancho: img.width, alto: img.height, luz: luz / 1024 };
    img.close();
    return consejo(r);
  } catch { return ''; }
}
