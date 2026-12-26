// Home en Métricas y textos de Home (26/12/2026, h173), sin navegador.
import { total, porCien, ranking, cambioHome, serieVisitas } from '../v2/metricas/home-calculo.js';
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
// La página y la base cuentan los mismos botones.
const js = readFileSync('v2/entrada-home.js', 'utf8'), sql = readFileSync('supabase/migrations/20261226130530_h173_home_metricas_entreno_patrocinadores.sql', 'utf8');
const lista = new Set(sql.match(/select array\[([^\]]+)\]/)[1].match(/[a-z_]+/g));
const manda = [...js.match(/const EVENTO = \{([^}]+)\}/)[1].matchAll(/: '([a-z]+)'/g)].map(m => m[1]).concat('visita', 'staff', 'redes', 'patrocinadores');
revisa('cada toque que manda Home existe en la base', manda.every(e => lista.has(e)) && manda.length === lista.size, JSON.stringify(manda));
console.log(fallos ? `Home en Métricas FAILED · ${fallos} de ${casos}` : `Home en Métricas OK · ${casos} revisiones`);
process.exit(fallos ? 1 : 0);
