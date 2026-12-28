/* Teléfonos: valores frontera (28/12/2026). Lo corre qa-humo-login-telefono.mjs
 * para no abrir otra suite. Regla: México 10 dígitos; de otro país, + y su lada. */
import { revisaTelefono as r, mascara, conPais, cuantosFaltan } from '../v2/telefono.js';
import * as lib from '../vendor/libphonenumber-js.mjs';

const teclea = texto => [...texto].reduce(([v, a], c) => { const x = mascara(v + c, a).valor; return [x, x.replace(/\D/g, '').length]; }, ['', 0])[0];

export async function casosTelefono({ navegador, base, revisa, errores }) {
  const son = (t, casos) => casos.forEach(([a, b, dice]) => revisa(`[tel] ${t}: ${dice || a}`, a === b, `${a} ≠ ${b}`));
  son('acepta y deja 10 dígitos', ['4771234567', '477 123 4567', '(477) 123-4567', '+52 477 123 4567', '524771234567', '+521 477 123 4567', '5214771234567', '0444771234567', '014771234567', '0052 4771234567'].map(v => [r(v).numero, '4771234567', v]));
  son('no pasa', [['1', 9], ['477123456', 1], ['47712345678', -1], ['+52477123456', 1], ['+5247712345678', -1]].map(([v, n]) => [r(v).error.split(':')[0], n === 1 ? 'Te falta 1 dígito' : n < 0 ? 'Sobra 1 dígito' : `Te faltan ${n} dígitos`, v]));
  son('de otro país', [['+1234567', false], ['+3461234', false], ['+34612345', true], ['+346123456789012', true], ['+3461234567890123', false], ['+1512555012', false], ['+15125550123', true], ['+151255501234', false], ['+0123456789', false]].map(([v, ok]) => [r(v).ok, ok, `${v} ${ok ? 'pasa' : 'no pasa'}`]));
  son('vacío no estorba; letras sí', [[r('  ').vacio && r('').ok, true, 'vacío'], [r('abc').ok, false, 'letras'], [r('0771234567').ok, false, 'empieza con 0']]);
  son('al teclear', [[teclea('47712345678'), '477 123 4567', 'el dígito 11 no entra'], [teclea('+524771234567'), '+524771234567', '+52 completo'], [teclea('+346123456789012345'), '+346123456789012', 'otro país topa en 15'],
    [mascara('+52 1 (477) 123-4567').valor, '477 123 4567', 'pegado con +52 lo quita'], [mascara('47712345678').valor, '47712345678', 'pegado de más no se recorta en silencio']]);
  const p = (v, pais, a = 0) => { const x = conPais(v, pais, a, lib); return `${x.pais} ${x.valor.replace(/[^\d+]/g, '')}`; };
  son('con selector de país', [[p('+52 477 123 4567', 'MX'), 'MX 4771234567'], [p('524771234567', 'MX'), 'MX 4771234567'], [p('47712345678', 'MX', 10), 'MX 4771234567', 'el 11 no entra'], [p('+1 512 555 0123', 'MX'), 'US 5125550123', 'el + elige su país'], [p('477', 'MX', 2), 'MX 477'],
    [cuantosFaltan('477 123 456', 'MX'), 'Te falta 1 dígito: son 10.'], [cuantosFaltan('477 123 4567', 'MX'), '', '10 no avisa'], [cuantosFaltan('512', 'US'), '', 'otro país no cuenta a 10']]);

  // En la entrada de las familias, con teclas de verdad.
  const pg = await navegador.newPage({ viewport: { width: 390, height: 844 } });
  pg.on('pageerror', e => errores.push('tel: ' + e.message));
  await pg.route('**/v2/supabase-client.js', q => q.fulfill({ status: 200, contentType: 'text/javascript', body: 'const n=async()=>({data:null,error:null});export function createClient(){return{auth:{getSession:async()=>({data:{session:null}}),getUser:async()=>({data:{user:null}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},rpc:n,from:()=>({select:n}),channel:()=>({on(){return this},subscribe(){return this}}),removeChannel(){}}}' }));
  await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, q => q.abort());
  await pg.goto(`${base}/v2/familias/`, { waitUntil: 'domcontentloaded' });
  await pg.waitForFunction(() => document.querySelector('#telNuevo'), null, { timeout: 8000 });
  await pg.evaluate(() => { for (let e = document.querySelector('#telNuevo'); e; e = e.parentElement) { e.hidden = false; e.classList.remove('hidden'); if (e.tagName === 'DETAILS') e.open = true; } document.querySelector('#pideLiga').addEventListener('click', e => { window.__salio = !e.defaultPrevented; e.preventDefault(); }); });
  await pg.waitForTimeout(300);
  const campo = pg.locator('#telNuevo'), nota = () => pg.evaluate(() => { const n = document.querySelector('#telNuevo + .tel-nota'); return n && !n.hidden ? n.textContent : ''; });
  await campo.pressSequentially('477123456'); await pg.evaluate(() => document.querySelector('#pideLiga').click());
  revisa('[tel] pantalla: con 9 dígitos avisa y no abre WhatsApp', /Te falta 1 dígito/.test(await nota()) && await pg.evaluate(() => window.__salio === false), await nota());
  await campo.press('End'); await campo.pressSequentially('7');
  revisa('[tel] pantalla: con 10 se quita el aviso', await nota() === '' && await campo.inputValue() === '477 123 4567', await campo.inputValue());
  await campo.pressSequentially('8');
  revisa('[tel] pantalla: el 11 no entra y dice por qué', /Son 10 dígitos/.test(await nota()) && await campo.inputValue() === '477 123 4567', await nota());
  await campo.evaluate(e => e.setSelectionRange(2, 2)); await campo.press('Backspace'); await campo.pressSequentially('2');
  revisa('[tel] pantalla: corregir en medio no manda el cursor al final', await campo.inputValue() === '427 123 4567' && await campo.evaluate(e => e.selectionStart) === 2, await campo.inputValue());
  await pg.evaluate(() => document.querySelector('#pideLiga').click());
  revisa('[tel] pantalla: completo, sí abre WhatsApp', await pg.evaluate(() => window.__salio === true));
  if (process.env.SHOTS) { await campo.fill('477 123 456'); await campo.blur(); await pg.waitForTimeout(500); await campo.evaluate(e => e.scrollIntoView({ block: 'center' })); await pg.screenshot({ path: `${process.env.SHOTS}/tel-nota.png` }); }
  await pg.close();
}
