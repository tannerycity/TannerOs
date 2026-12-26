// Home en Métricas y textos de Home (26/12/2026, h173), sin navegador.
import { total, porCien, ranking, cambioHome, serieVisitas } from '../v2/metricas/home-calculo.js';
import { textoFamilia } from '../v2/entrada-entreno.js';
import { ligaDeMarca } from '../v2/patrocinadores/liga.js';
import { readFileSync } from 'node:fs';
let casos = 0, fallos = 0;
const revisa = (n, ok, d = '') => { casos++; if (!ok) { fallos++; console.error(` - ${n} ${d}`); } };
const t = (evento, aparato, quien, n) => ({ evento, aparato, quien, total: n });
const d = { desde: '2026-12-20', hasta: '2026-12-26', dias: 7, midiendoDesde: '2026-12-24', visitas: [{ dia: '2026-12-24', valor: 60 }, { dia: '2026-12-26', valor: 40 }],
  toques: [t('visita', 'celular', 'sin_sesion', 70), t('visita', 'web', 'familia', 30), t('inscribir', 'celular', 'sin_sesion', 14), t('familias', 'web', 'familia', 24)], antes: { visita: 50 } };
revisa('suma por botón', total(d, 'visita') === 100 && total(d, 'visita', { quien: 'familia' }) === 30 && total(d, 'visita', { aparato: 'celular' }) === 70);
revisa('por cada 100, y sin visitas no inventa', porCien(14, 70) === 20 && porCien(3, 0) === null);
revisa('el ranking va de mayor a menor y usa las visitas de ese grupo', ranking(d)[0].k === 'familias' && ranking(d, 'familia')[0].porCien === 80);
revisa('no compara contra un periodo que no se midió completo', cambioHome(d, 'visita') === null);
revisa('compara cuando sí se midió', cambioHome({ ...d, midiendoDesde: '2026-12-01' }, 'visita') === 100);
revisa('la serie empieza el día que se empezó a medir y marca 0 donde no hubo', JSON.stringify(serieVisitas(d).map(x => x.valor)) === '[60,0,40]');
revisa('sin medir, sin serie', serieVisitas({ ...d, midiendoDesde: null }).length === 0);
// El entrenamiento del papá (h174): uno, dos hijos el mismo día, dos hijos en días distintos.
const e = (dia, hora, cat, hoy = '2026-12-26') => ({ dia, hoy, bloques: [{ hora, categorias: [cat] }] });
const uno = textoFamilia([e('2026-12-28', '17:30', 'T10')]), dos = textoFamilia([e('2026-12-28', '17:00', 'T6'), e('2026-12-28', '17:30', 'T10')]);
revisa('un hijo: su día y su hora', uno.titulo === 'Tu Tanner entrena el lunes' && uno.bloques.length === 1 && uno.bloques[0].hora === '5:30 p.m.', JSON.stringify(uno));
revisa('dos hijos: salen los dos', dos.titulo === 'Tus Tanners entrenan el lunes' && dos.bloques.map(b => b.categorias).join() === 'T6,T10', JSON.stringify(dos));
const dias = textoFamilia([e('2027-01-07', '17:00', 'T10', '2027-01-05'), e('2027-01-06', '17:00', 'Baby Tanner', '2027-01-05')]);
revisa('dos hijos en días distintos: cada uno con su día', dias.titulo === 'Próximos entrenamientos' && dias.numero === '6' && dias.bloques[1].hora === 'jue 7, 5:00 p.m.', JSON.stringify(dias));
revisa('hoy y mañana se dicen así', textoFamilia([e('2026-12-26', '17:00', 'T6')]).titulo === 'Tu Tanner entrena hoy' && textoFamilia([e('2026-12-27', '17:00', 'T6')]).titulo === 'Tu Tanner entrena mañana');
revisa('sin entrenamientos, nada', textoFamilia(null) === null && textoFamilia([]) === null);
// La liga de la marca (h174): se acepta como la gente la escribe; nada peligroso.
const no = t => { try { ligaDeMarca(t); return false; } catch { return true; } };
revisa('ligas de marca', ligaDeMarca('@don.trapo') === 'https://www.instagram.com/don.trapo' && ligaDeMarca('marca.com') === 'https://marca.com/' && ligaDeMarca('http://marca.mx/x') === 'https://marca.mx/x' && ligaDeMarca(' ') === null);
revisa('ligas que no se aceptan', ['javascript:alert(1)', 'data:text/html,x', 'hola', 'https://a@b.com', 'dos palabras.com'].every(no));
// La página y la base cuentan los mismos botones.
const js = readFileSync('v2/entrada-home.js', 'utf8'), sql = readFileSync('supabase/migrations/20261226130530_h173_home_metricas_entreno_patrocinadores.sql', 'utf8');
const lista = new Set(sql.match(/select array\[([^\]]+)\]/)[1].match(/[a-z_]+/g));
const manda = [...js.match(/const EVENTO = \{([^}]+)\}/)[1].matchAll(/: '([a-z]+)'/g)].map(m => m[1]).concat('visita', 'staff', 'redes', 'patrocinadores');
revisa('cada toque que manda Home existe en la base', manda.every(e => lista.has(e)) && manda.length === lista.size, JSON.stringify(manda));
console.log(fallos ? `Home en Métricas FAILED · ${fallos} de ${casos}` : `Home en Métricas OK · ${casos} revisiones`);
process.exit(fallos ? 1 : 0);
