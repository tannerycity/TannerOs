/* El lugar de Tano en la entrada (28/12/2026). La tarjeta se acomoda al
   abrirse, antes de que Tano cargue: si se acomodara al llegar él, el botón
   «Entrar» se movería debajo del dedo y el toque se perdería. */
import { clubDeLaLiga } from './club-publico.js';
import { esDominioPlataforma } from './plataforma.js';

// Tano es la mascota de un solo club.
export function esCasaDeTano() {
  const club = clubDeLaLiga();
  return club ? club === 'tannery-city-fc' : !esDominioPlataforma();
}
export function apartaLugar(tarjeta) { if (tarjeta && esCasaDeTano()) tarjeta.classList.add('lugar-tano'); }
