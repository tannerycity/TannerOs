/* Audiencia al día (24/12/2026): los datos de redes que ven las marcas salen de
 * la misma lectura diaria que Métricas (v2_bi_serie), no de una captura vieja.
 *
 * Sólo entra lo que se puede afirmar ante una marca: seguidores (último valor),
 * y visualizaciones e interacciones de Facebook sumadas en 28 días. El alcance
 * de Instagram NO entra: es la suma de cada día y repite personas.
 * Lo capturado a mano se conserva; gana el dato con el corte más reciente.
 */
import { rango, suma, ultimo } from '../metricas/metricas.js';

const NEGOCIO = { club: 'TC', tcp: 'TCP' };
const RED = { instagram: 'Instagram', facebook: 'Facebook' };
const DIAS = 28;

export function audienciaAlDia(manuales = [], serie = null, hoy) {
  const filas = serie?.filas || [], r = rango(DIAS, hoy), auto = [];
  const pon = (negocio, fuente, metric, value, extra) => auto.push({ id: `auto:${negocio}:${fuente}:${metric}`, automatico: true, entity: NEGOCIO[negocio], channel: RED[fuente],
    metric, value, validation: 'CONFIRMADO', source: 'Lectura diaria de Meta', notes: null, ...extra });
  for (const negocio of Object.keys(NEGOCIO)) {
    for (const fuente of Object.keys(RED)) {
      const u = ultimo(filas, fuente, negocio, 'seguidores', hoy);
      if (u) pon(negocio, fuente, 'seguidores_total', u.valor, { unit: 'cuentas', window: null, periodStart: null, periodEnd: u.dia });
    }
    for (const metrica of ['visualizaciones', 'interacciones']) {
      const s = suma(filas, 'facebook', negocio, metrica, r.desde, r.hasta);
      // Con huecos en el periodo el total saldría corto: mejor no usarlo.
      if (s.valor != null && s.dias >= Math.ceil(DIAS * 0.8)) pon(negocio, 'facebook', metrica, s.valor, { unit: 'conteo', window: `${DIAS} días`, periodStart: r.desde, periodEnd: r.hasta });
    }
  }
  return [...manuales, ...auto];
}
export const rangoAudiencia = (hoy) => rango(DIAS, hoy);
