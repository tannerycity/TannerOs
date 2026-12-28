/* La ficha que la familia manda al WhatsApp del club (24/12/2026).
   Presidencia: "me gustaría confirmar la ida de mi hijo a tal día, tal hora",
   y que llegue con la imagen de su credencial. */
import { diaLargo, hora12 } from '/registro/primera-clase.js';
import { ligaDeGafete } from '/v2/gafete/verifica.js';

export function mensajeFicha(d, club) {
  const tipos = { player: 'Jugador', goalkeeper: 'Portero', general: 'Academia / otra actividad' };
  const nombre = `${d.firstName} ${d.lastName}`.trim(), p = d.purpose || '';
  const pide = /informaci/i.test(p) ? `Ya registré a *${nombre}* y me gustaría recibir más información.`
    : /visor/i.test(p) ? `Me gustaría confirmar la visoría de *${nombre}*. ¿Qué día y a qué hora nos esperan?`
    : !d.firstClassOn ? `Me gustaría agendar la primera clase de *${nombre}*. ¿Qué día y a qué hora nos esperan?`
    : d.firstClassTime ? `Me gustaría confirmar la primera clase de *${nombre}* el *${diaLargo(d.firstClassOn)} a ${hora12(d.firstClassTime, true)}*. ¿Nos esperan?`
    : `Me gustaría confirmar la primera clase de *${nombre}* el *${diaLargo(d.firstClassOn)}*. ¿A qué hora nos esperan?`;
  const datos = [['Folio', d.folio], ['Categoría', d.category || 'Por definir'], ['Registro', tipos[d.registrationType]], ['Papá, mamá o tutor', d.guardian], ['Teléfono', d.phone]]
    .filter(([, v]) => v).map(([k, v]) => `*${k}:* ${v}`).join('\n');
  // WhatsApp hace la imagen con la PRIMERA liga: la ficha va antes que el pase.
  const pase = d.pase?.token ? `\n\nMi pase de estacionamiento (${[d.pase.vehiculo, d.pase.placas].filter(Boolean).join(' · ')}):\n${ligaDeGafete(location.origin, d.pase.token)}` : '';
  return `¡Hola, ${club}! ${pide}\n\n${datos}${d.fichaUrl ? `\n\n${d.fichaUrl}` : ''}${pase}`;
}

const carga = src => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });

// 1200×630, lo que WhatsApp enseña completo: su foto en grande y su día. La
// credencial entera no: en el chat no se leería, y trae la escuela y el QR.
export async function imagenFicha(d) {
  const c = document.createElement('canvas'); c.width = 1200; c.height = 630;
  const x = c.getContext('2d'), [escudo, foto] = await Promise.all([carga('/brand/crest-gold.png'), carga(d.photoUrl)]);
  if (!foto) throw new Error('sin foto');
  x.fillStyle = '#07191e'; x.fillRect(0, 0, 1200, 630);
  x.fillStyle = '#c4a65a'; x.fillRect(0, 618, 1200, 12);
  const w = 470, h = 618, k = Math.max(w / foto.width, h / foto.height);
  // Igual que en la credencial: si sobra alto, se cuida la cara (arriba).
  x.save(); x.beginPath(); x.rect(1200 - w, 0, w, h); x.clip();
  x.drawImage(foto, 1200 - w + (w - foto.width * k) / 2, (h - foto.height * k) * .25, foto.width * k, foto.height * k);
  x.restore();
  x.fillStyle = '#c4a65a'; x.fillRect(1200 - w - 8, 0, 8, h);
  if (escudo) x.drawImage(escudo, 60, 48, 84 * escudo.width / escudo.height, 84);
  const ancho = 1200 - w - 8 - 60 - 40;
  const linea = (t, y, tam, color, peso = 800) => {
    do { x.font = `${peso} ${tam}px "Barlow Condensed", Inter, sans-serif`; tam -= 2; } while (x.measureText(t).width > ancho && tam > 24);
    x.fillStyle = color; x.fillText(t, 60, y);
  };
  const clase = !/visor|informaci/i.test(d.purpose || '');
  linea(/visor/i.test(d.purpose || '') ? 'VIENE A VISORÍA' : clase ? 'VIENE A SU PRIMERA CLASE' : 'NUEVO REGISTRO', 216, 44, '#c4a65a');
  linea(d.firstName.toUpperCase(), 330, 124, '#ffffff');
  linea(d.lastName.toUpperCase(), 400, 64, '#ffffff', 700);
  const dia = d.firstClassOn ? diaLargo(d.firstClassOn).toUpperCase() : clase ? 'DÍA POR CONFIRMAR' : `FOLIO ${d.folio || ''}`;
  linea(dia, 490, 56, '#c4a65a');
  linea([d.firstClassOn && d.firstClassTime && hora12(d.firstClassTime), d.category].filter(Boolean).join('  ·  '), 556, 50, '#ffffff', 700);
  return new Promise((ok, mal) => c.toBlob(b => (b ? ok(b) : mal(new Error('sin imagen'))), 'image/jpeg', .84));
}
