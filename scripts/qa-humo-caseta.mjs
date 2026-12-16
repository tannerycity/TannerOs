/* CASETA EN VIVO (16/12/2026, h131).
 *
 * Pedido de Mich: que el de la caseta, sin saber de tecnología, abra un link,
 * escriba la placa y vea si el auto puede entrar, siempre al día. Esta prueba
 * levanta la página REAL (/v2/caseta/) con la base simulada y revisa:
 *   · que la llave vaya después de # y viaje sola a v2_public_caseta;
 *   · verde / amarillo / rojo con la placa dibujada y en palabras simples;
 *   · que nunca enseñe nombres ni montos;
 *   · que «Siguiente auto» limpie y regrese el teclado a la placa;
 *   · que un link apagado o mal escrito lo diga claro y no deje consultar;
 *   · que en teléfono no haya scroll horizontal.
 * La lógica de textos (verifica.js) se prueba también sin navegador.
 */
import { chromium } from 'playwright-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { codigoDeLiga, limpiaPlaca, vistaDeCaseta } from '../v2/caseta/verifica.js';

const RAIZ = path.resolve(new URL('..', import.meta.url).pathname);
const T = { '.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(RAIZ, p);
  if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end('no'); return; }
  r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' });
  r.end(fs.readFileSync(f));
});
await new Promise(r => srv.listen(4823, r));

let fallos = 0, corridas = 0;
const revisa = (nombre, ok, detalle) => { corridas++; if (!ok) { fallos++; console.error(` - ${nombre}${detalle ? `\n   ${detalle}` : ''}`); } };

/* ===== LÓGICA SIN NAVEGADOR ===== */
revisa('la llave se lee después de #', codigoDeLiga('#AbCdEfGh12345678_-x') === 'AbCdEfGh12345678_-x');
revisa('una llave corta o rara no cuenta', codigoDeLiga('#abc') === '' && codigoDeLiga('#<script>alert(1)</script>xxxxxxxx') === '');
revisa('la placa se limpia: mayúsculas, sin espacios ni signos', limpiaPlaca(' gto 123.a ') === 'GTO123A');
revisa('un estado desconocido nunca dice que puede entrar', vistaDeCaseta({ estado:'puede_entrar_ya' }).estado === 'link_no_valido');
const vv = vistaDeCaseta({ estado:'puede_entrar', placas:'gto-1', tipo:'vip', folio:'VIP001', vence:'2026-12-31', nombre:'Matías', saldo:500 });
revisa('verde trae placa, tipo y folio, y nada más', vv.placas === 'GTO-1' && vv.tipo === 'vip' && vv.folio === 'VIP001' && !('nombre' in vv) && !('saldo' in vv), JSON.stringify(vv));
revisa('amarillo no trae folio ni vehículo', !('folio' in vistaDeCaseta({ estado:'falta_pagar', placas:'X', folio:'TC1', vehiculo:'CR-V' })));

/* ===== LA PÁGINA ===== */
const LLAVE = 'LlaveDeCasetaPrueba_123';
const RESP = {
  'GTO123A': { estado:'puede_entrar', placas:'GTO-123-A', vehiculo:'CR-V gris', folio:'TC001', tipo:'tanner', vence:'2026-12-31' },
  'JAL555B': { estado:'falta_pagar', placas:'JAL-555-B' },
};
const nav = await chromium.launch({ executablePath:process.env.CHROME_PATH||'/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args:['--no-sandbox'] });

async function abre(hash, { apagado = false } = {}) {
  const pg = await nav.newPage({ viewport:{ width:390, height:844 }, hasTouch:true, isMobile:true });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.addInitScript(({ RESP, apagado }) => {
    window.__rpc = [];
    window.__fake = { rpc: async (name, params) => {
      window.__rpc.push({ name, params });
      const base = { club:'Tannery City FC', marca:{ colors:{ primary:'#184159' } } };
      if (apagado) return { data:{ estado:'link_no_valido' }, error:null };
      if (!params.placa) return { data:{ ...base, estado:'listo' }, error:null };
      const k = String(params.placa).replace(/[^A-Z0-9]/g, '');
      return { data:{ ...base, ...(RESP[k] || { estado:'sin_gafete', placas:params.placa }) }, error:null };
    } };
  }, { RESP, apagado });
  await pg.route('**/v2/supabase-client.js', r => r.fulfill({ status:200, contentType:'text/javascript', body:'export function createClient(){ return window.__fake; }' }));
  await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await pg.goto(`http://127.0.0.1:4823/v2/caseta/${hash}`, { waitUntil:'networkidle' });
  await pg.waitForTimeout(200);
  return { pg, errs };
}
const rpcs = pg => pg.evaluate(() => window.__rpc);

{
  const { pg, errs } = await abre(`#${LLAVE}`);
  revisa('abre con el nombre del club', (await pg.textContent('#csClub')) === 'Tannery City FC');
  revisa('sin indicador "En vivo" (REGLAS_UI §2)', !/en vivo/i.test(await pg.textContent('body')) && !(await pg.$('.cs-vivo')));
  revisa('el teclado va directo a la placa', await pg.evaluate(() => document.activeElement?.id) === 'csPlaca');
  revisa('sin placa el botón no deja revisar', await pg.isDisabled('#csBtn'));
  const primera = (await rpcs(pg))[0] || {};
  revisa('la llave viaja sola a v2_public_caseta', primera.name === 'v2_public_caseta' && primera.params.token === LLAVE && primera.params.placa === null, JSON.stringify(primera));
  if (process.env.QA_CAPTURA) await pg.screenshot({ path:process.env.QA_CAPTURA.replace('.png','-caseta-inicio.png') });

  await pg.fill('#csPlaca', 'gto 123 a');
  revisa('lo que escribe se ve en mayúsculas y limpio', await pg.inputValue('#csPlaca') === 'GTO123A');
  await pg.click('#csBtn'); await pg.waitForTimeout(250);
  const verde = (await pg.textContent('#csRes')).replace(/\s+/g, ' ');
  revisa('verde: "Puede entrar" con la placa dibujada', await pg.getAttribute('#csRes', 'data-tono') === 'bien' && /Puede entrar/.test(verde) && /TANNER PASS/.test(verde) && /GTO-123-A/.test(verde), verde);
  revisa('dice vehículo y folio, nunca nombres ni dinero', /CR-V gris/.test(verde) && /Folio TC001/.test(verde) && !/\$/.test(verde), verde);
  revisa('"Siguiente auto" queda listo para el dedo', await pg.evaluate(() => document.activeElement?.id) === 'csOtra');
  if (process.env.QA_CAPTURA) await pg.screenshot({ path:process.env.QA_CAPTURA.replace('.png','-caseta-verde.png') });
  await pg.click('#csOtra');
  revisa('"Siguiente auto" limpia y regresa a la placa', await pg.inputValue('#csPlaca') === '' && await pg.evaluate(() => document.activeElement?.id) === 'csPlaca');

  await pg.fill('#csPlaca', 'JAL555B'); await pg.press('#csPlaca', 'Enter'); await pg.waitForTimeout(250);
  revisa('amarillo: "Todavía no", que pase a la oficina', await pg.getAttribute('#csRes', 'data-tono') === 'aviso' && /Todavía no/.test(await pg.textContent('#csRes')) && /oficina/.test(await pg.textContent('#csRes')));
  if (process.env.QA_CAPTURA) await pg.screenshot({ path:process.env.QA_CAPTURA.replace('.png','-caseta-amarillo.png') });
  await pg.click('#csOtra');
  await pg.fill('#csPlaca', 'ZZZ999X'); await pg.click('#csBtn'); await pg.waitForTimeout(250);
  revisa('rojo: "No tiene gafete", cobra la entrada', await pg.getAttribute('#csRes', 'data-tono') === 'mal' && /No tiene gafete/.test(await pg.textContent('#csRes')) && /Cobra la entrada/.test(await pg.textContent('#csRes')));
  if (process.env.QA_CAPTURA) await pg.screenshot({ path:process.env.QA_CAPTURA.replace('.png','-caseta-rojo.png') });
  await pg.click('#csOtra');
  const hist = await pg.$$eval('.cs-hist li', e => e.map(x => x.dataset.tono + ':' + x.querySelector('b').textContent));
  revisa('abajo quedan las últimas placas con su color', hist.join('|') === 'mal:ZZZ999X|aviso:JAL-555-B|bien:GTO-123-A', hist.join('|'));
  const ancho = await pg.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  revisa('en teléfono no hay scroll horizontal', ancho <= 0, `sobran ${ancho}px`);
  revisa('sin errores de consola', errs.length === 0, errs.join(' | '));
  await pg.close();
}
{
  const { pg } = await abre('#llave-mala');
  revisa('un link mal escrito dice que ya no sirve y no pregunta a la base', /ya no sirve/.test(await pg.textContent('#csRes')) && (await rpcs(pg)).length === 0 && !(await pg.isVisible('#csForm')));
  await pg.close();
}
{
  const { pg } = await abre(`#${LLAVE}`, { apagado:true });
  revisa('un link apagado dice que pidan el nuevo a la oficina', /Pide el link nuevo/.test(await pg.textContent('#csRes')) && !(await pg.isVisible('#csForm')));
  await pg.close();
}

await nav.close(); srv.close();
console.log(fallos
  ? `Caseta humo FAILED · ${fallos} de ${corridas}`
  : `Caseta humo OK · ${corridas} revisiones: placa → verde, amarillo o rojo, sin nombres ni montos`);
process.exit(fallos ? 1 : 0);
