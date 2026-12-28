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
 *
 * Caseta v2 (h132): placa o folio en el mismo campo, «Escanear QR del gafete»
 * (la cámara se simula con un QR real dibujado en un canvas y lo lee jsQR) y
 * «No puede entrar» con el motivo cuando el club bloqueó el gafete.
 */
import { chromium } from 'playwright-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { codigoDeLiga, limpiaPlaca, vistaDeCaseta, esFolio, sePuedeRevisar, gafeteDeQR } from '../v2/caseta/verifica.js';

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
revisa('sólo números es folio («12» = TC012)', esFolio('12') && esFolio('00012') && !esFolio('GTO123') && !esFolio('123456'));
revisa('se puede revisar un folio corto o una placa de 4+', sePuedeRevisar('7') && sePuedeRevisar('GTO1') && !sePuedeRevisar('GT1') && !sePuedeRevisar(''));
const TOKEN_QR = 'GafeteQRprueba_0123456789';
revisa('el QR del gafete da su llave', gafeteDeQR(`https://app.tannerycity.com/gafete/#${TOKEN_QR}`) === TOKEN_QR && gafeteDeQR(TOKEN_QR) === TOKEN_QR);
revisa('un QR de otra cosa no se manda', gafeteDeQR('https://otro-sitio.com/promo') === '' && gafeteDeQR('hola') === '' && gafeteDeQR('https://x.com/gafete/#<b>xxxxxxxxxxxxxxxx') === '');
const vb = vistaDeCaseta({ estado:'bloqueado', placas:'gto-1', folio:'TC001', motivo:'Multa por doble fila', nombre:'Matías' });
revisa('bloqueado: rojo, "No puede entrar" y el motivo, sin nombres', vb.tono === 'mal' && vb.titulo === 'No puede entrar' && /Multa por doble fila/.test(vb.texto) && !('nombre' in vb), JSON.stringify(vb));
const ve = vistaDeCaseta({ estado:'placa_en_espera', placas:'NUE-777-Z', activa:'2026-12-16T23:40:00Z' });
revisa('placa nueva en espera: amarillo con la hora en que se activa', ve.tono === 'aviso' && /se activa a las/.test(ve.texto) && /cobra la entrada/.test(ve.texto) && !/\.\./.test(ve.texto), ve.texto);
revisa('QR que no es del club: rojo', vistaDeCaseta({ estado:'qr_no_valido' }).tono === 'mal');
revisa('amarillo no trae folio ni vehículo', !('folio' in vistaDeCaseta({ estado:'falta_pagar', placas:'X', folio:'TC1', vehiculo:'CR-V' })));

/* ===== LA PÁGINA ===== */
const LLAVE = 'LlaveDeCasetaPrueba_123';
const RESP = {
  'GTO123A': { estado:'puede_entrar', placas:'GTO-123-A', vehiculo:'CR-V gris', folio:'TC001', tipo:'tanner', vence:'2026-12-31' },
  'JAL555B': { estado:'falta_pagar', placas:'JAL-555-B' },
  'MUL001A': { estado:'bloqueado', placas:'MUL-001-A', folio:'TC009', motivo:'Multa por doble fila' },
  'NUE777Z': { estado:'placa_en_espera', placas:'NUE-777-Z', activa:'2026-12-16T23:40:00Z' },
  'MUE111A': { estado:'muestra_entra', placas:'MUE-111-A', vehiculo:'Moto · Rojo', pase:'11111111-1111-4111-8111-111111111111', usados:0, total:4 },
  'MUE222B': { estado:'muestra_otro_dia', placas:'MUE-222-B', usados:0, total:3, dias:[{dia:'2026-12-28'},{dia:'2026-12-29'},{dia:'2026-12-30'}] },
  '12': { estado:'puede_entrar', por:'folio', placas:'SIN-PLACA', vehiculo:'Moto roja', folio:'TC012', tipo:'tanner', vence:'2026-12-31' },
};
const nav = await chromium.launch({ executablePath:process.env.CHROME_PATH||'/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args:['--no-sandbox'] });

async function abre(hash, { apagado = false } = {}) {
  const pg = await nav.newPage({ viewport:{ width:390, height:844 }, hasTouch:true, isMobile:true });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.addInitScript(({ RESP, apagado, TOKEN_QR }) => {
    window.__rpc = [];
    // La cámara: un canvas con el QR REAL del gafete; lo lee jsQR como en el celular.
    window.__qrTexto = `https://app.tannerycity.com/gafete/#${TOKEN_QR}`;
    navigator.mediaDevices.getUserMedia = async () => {
      const { default: qrcode } = await import('/vendor/qrcode.mjs');
      const qr = qrcode(0, 'M'); qr.addData(window.__qrTexto); qr.make();
      const n = qr.getModuleCount(), m = 8, borde = 4, lado = (n + borde * 2) * m;
      const c = document.createElement('canvas'); c.width = lado; c.height = lado;
      const g = c.getContext('2d');
      const pinta = () => { g.fillStyle = '#fff'; g.fillRect(0, 0, lado, lado); g.fillStyle = '#000'; if (window.__sinQR) return;
        for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (qr.isDark(r, k)) g.fillRect((k + borde) * m, (r + borde) * m, m, m); };
      pinta(); setInterval(pinta, 100);
      return c.captureStream(10);
    };
    window.__fake = { rpc: async (name, params) => {
      window.__rpc.push({ name, params });
      const base = { club:'Tannery City FC', marca:{ colors:{ primary:'#184159' } } };
      if (apagado) return { data:{ estado:'link_no_valido' }, error:null };
      if (name === 'v2_public_caseta_qr') return { data:{ ...base, por:'qr', ...(params.gafete === TOKEN_QR
        ? { estado:'puede_entrar', placas:'GTO-123-A', vehiculo:'CR-V gris', folio:'TC001', tipo:'tanner', vence:'2026-12-31' } : { estado:'qr_no_valido' }) }, error:null };
      if (name === 'v2_public_caseta_entrada') { const ya = window.__rpc.filter(c => c.name === name).length > 1; return { data:{ ...base, placas:'MUE-111-A', usados:1, total:4, pase:params.pase, entro:'2026-12-28T23:12:00Z', estado:ya ? 'muestra_ya_entro' : 'muestra_adentro' }, error:null }; }
      if (!params.placa) return { data:{ ...base, estado:'listo' }, error:null };
      const k = String(params.placa).replace(/[^A-Z0-9]/g, '');
      return { data:{ ...base, ...(RESP[k] || { estado:'sin_gafete', placas:params.placa }) }, error:null };
    } };
  }, { RESP, apagado, TOKEN_QR });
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
  revisa('con la placa escrita no hace falta el aviso de placas', !(await pg.$('.cs-ojo')));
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

  // h133: la familia cambió de placa hace menos de 2 horas.
  await pg.fill('#csPlaca', 'NUE777Z'); await pg.click('#csBtn'); await pg.waitForTimeout(250);
  const espera = (await pg.textContent('#csRes')).replace(/\s+/g, ' ');
  revisa('placa nueva antes de 2 h: amarillo "Todavía no" con la hora', await pg.getAttribute('#csRes', 'data-tono') === 'aviso' && /Todavía no/.test(espera) && /se activa a las/.test(espera) && /NUE-777-Z/.test(espera), espera);
  await pg.click('#csOtra');
  // h184: semana muestra. Revisar no gasta; sólo «dejar entrar» anota.
  const ve = async p => { await pg.fill('#csPlaca', p); await pg.click('#csBtn'); await pg.waitForTimeout(250); return (await pg.textContent('#csRes')).replace(/\s+/g, ' '); };
  const m1 = await ve('MUE111A');
  revisa('muestra: verde, placa en grande, qué día va y el aviso de placas', /Puede entrar/.test(m1) && /MUE-111-A/.test(m1) && /Día 1 de 4/.test(m1) && /Moto · Rojo/.test(m1) && /Si no son estas placas, cobra/.test(m1), m1);
  revisa('muestra: revisar no anota la entrada', !(await rpcs(pg)).some(c => c.name === 'v2_public_caseta_entrada'));
  if (process.env.QA_CAPTURA) await pg.screenshot({ path:process.env.QA_CAPTURA.replace('.png','-muestra-1.png') });
  await pg.click('#csEntra'); await pg.waitForTimeout(250);
  const m2 = (await pg.textContent('#csRes')).replace(/\s+/g, ' ');
  revisa('muestra: «dejar entrar» anota y lo dice', /Adelante/.test(m2) && /Lleva 1 de 4 días/.test(m2) && !(await pg.$('#csEntra')), m2);
  revisa('muestra: en la lista es un solo auto', (await pg.$$eval('.cs-hist b', b => b.filter(x => x.textContent === 'MUE-111-A').length)) === 1);
  await pg.click('#csOtra'); await ve('MUE111A'); await pg.click('#csEntra'); await pg.waitForTimeout(250);
  const m3 = (await pg.textContent('#csRes')).replace(/\s+/g, ' ');
  revisa('muestra: segunda vez el mismo día, rojo con la hora', await pg.getAttribute('#csRes', 'data-tono') === 'mal' && /Ya entró hoy/.test(m3) && /5:12/.test(m3), m3);
  if (process.env.QA_CAPTURA) await pg.screenshot({ path:process.env.QA_CAPTURA.replace('.png','-muestra-2.png') });
  await pg.click('#csOtra'); const m4 = await ve('MUE222B');
  revisa('muestra: otro día dice cuáles son los suyos', /Hoy no le toca/.test(m4) && /lun 28, mar 29, mié 30/.test(m4) && !(await pg.$('#csEntra')), m4);
  if (process.env.QA_CAPTURA) await pg.screenshot({ path:process.env.QA_CAPTURA.replace('.png','-muestra-3.png') });
  await pg.click('#csOtra');
  // Caseta v2: el auto no trae placa → folio del gafete.
  await pg.fill('#csPlaca', '12');
  revisa('con sólo el folio («12») ya deja revisar', !(await pg.isDisabled('#csBtn')));
  await pg.click('#csBtn'); await pg.waitForTimeout(250);
  const folio = (await pg.textContent('#csRes')).replace(/\s+/g, ' ');
  revisa('por folio: aviso grande "revisa las placas; si no son, cobra"', /No te olvides de revisar las placas/.test(folio) && /Si no son estas placas, cobra la entrada/.test(folio), folio);
  revisa('por folio: verde con el folio TC012', await pg.getAttribute('#csRes', 'data-tono') === 'bien' && /Folio TC012/.test(folio), folio);
  await pg.click('#csOtra');
  // Bloqueado: rojo con el motivo.
  await pg.fill('#csPlaca', 'MUL001A'); await pg.click('#csBtn'); await pg.waitForTimeout(250);
  const bloq = (await pg.textContent('#csRes')).replace(/\s+/g, ' ');
  revisa('bloqueado: rojo, "No puede entrar" y el motivo', await pg.getAttribute('#csRes', 'data-tono') === 'mal' && /No puede entrar/.test(bloq) && /Multa por doble fila/.test(bloq) && /MUL-001-A/.test(bloq), bloq);
  if (process.env.QA_CAPTURA) await pg.screenshot({ path:process.env.QA_CAPTURA.replace('.png','-caseta-bloqueado.png') });
  await pg.click('#csOtra');
  // QR del gafete con la cámara.
  revisa('el botón "Escanear QR del gafete" es el primero y el más grande', await pg.isVisible('#csQR')
    && await pg.evaluate(() => { const q = document.querySelector('#csQR').getBoundingClientRect(), p = document.querySelector('#csPlaca').getBoundingClientRect(), b = document.querySelector('#csBtn').getBoundingClientRect(); return q.top < p.top && q.height >= b.height; }));
  await pg.evaluate(() => { window.__sinQR = true; });
  await pg.click('#csQR'); await pg.waitForTimeout(400);
  revisa('abre el visor de la cámara y espera el QR', await pg.isVisible('#csCam') && await pg.isHidden('#csForm'));
  if (process.env.QA_CAPTURA) await pg.screenshot({ path:process.env.QA_CAPTURA.replace('.png','-caseta-camara.png') });
  await pg.click('#csCamCerrar');
  revisa('"Cancelar" cierra la cámara y regresa a la placa', await pg.isHidden('#csCam') && await pg.isVisible('#csForm')
    && await pg.evaluate(() => !document.querySelector('#csVideo').srcObject));
  await pg.evaluate(() => { window.__sinQR = false; });
  await pg.click('#csQR');
  await pg.waitForFunction(() => !document.querySelector('#csRes').hidden, null, { timeout:8000 }).catch(() => {});
  const qrc = (await rpcs(pg)).find(c => c.name === 'v2_public_caseta_qr');
  revisa('lee el QR y manda sólo la llave del gafete', qrc && qrc.params.gafete === TOKEN_QR && qrc.params.token === LLAVE, JSON.stringify(qrc));
  const qrTxt = (await pg.textContent('#csRes')).replace(/\s+/g, ' ');
  revisa('QR: verde "Puede entrar" con la placa y el aviso grande de revisar placas', await pg.getAttribute('#csRes', 'data-tono') === 'bien' && /Puede entrar/.test(qrTxt) && /GTO-123-A/.test(qrTxt) && /No te olvides de revisar las placas/.test(qrTxt) && /cobra/.test(qrTxt), qrTxt);
  if (process.env.QA_CAPTURA) await pg.screenshot({ path:process.env.QA_CAPTURA.replace('.png','-caseta-qr.png') });
  revisa('al leer, la cámara se apaga', await pg.evaluate(() => document.querySelector('#csCam').hidden && !document.querySelector('#csVideo').srcObject));
  await pg.click('#csOtra');
  await pg.evaluate(() => { window.__qrTexto = 'https://otro-sitio.com/promo'; });
  const antes = (await rpcs(pg)).length;
  await pg.click('#csQR');
  await pg.waitForFunction(() => !document.querySelector('#csRes').hidden, null, { timeout:8000 }).catch(() => {});
  revisa('un QR que no es gafete: rojo y no pregunta a la base', /QR no válido/.test(await pg.textContent('#csRes')) && (await rpcs(pg)).length === antes);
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
