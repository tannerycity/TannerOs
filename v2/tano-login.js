/* Tano en el inicio de sesión (28/12/2026).

   Presidencia: "una experiencia interactiva con nuestra mascota". Tano acompaña
   al que entra: sigue lo que escribe, se tapa los ojos en la contraseña y
   celebra como gol cuando de verdad entró.

   Reglas de este archivo:
     · Sólo MIRA la pantalla: foco, posición del cursor, el botón ocupado y el
       mensaje de error que ya pone la app. No toca el login ni lo retrasa.
     · Nunca lee lo escrito. Del campo sólo toma en qué letra va el cursor.
     · Si algo falla, Tano se quita y la tarjeta queda como siempre.

   La cabeza, el uniforme y los guantes son el arte oficial (brand/tano), sin
   redibujar. En SVG va lo que se mueve: pupilas, párpados, boca y mangas. */
import { esCasaDeTano, apartaLugar } from './tano-lugar.js';

const NS = 'http://www.w3.org/2000/svg';
const quieto = () => !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/* ---- La máquina de estados: sin DOM, para poder probarla ---- */
export const MENSAJES = {
  bienvenida: '¡Hola, Tanner!',
  contrasena: '¡Prometo no mirar!',
  mostrar: '¡Sigo sin ver nada!',
  exito: '¡Gooooool! ¡Bienvenido, Tanner!',
  animo: '¡Vamos! Inténtalo de nuevo.'
};
/* Lo que se ve en la tarjeta → en qué estado va Tano. El orden manda: lo que
   contestó el sistema pesa más que el campo donde está el cursor. */
export function estadoDe({ ocupado = false, entro = false, fallo = null, campo = null } = {}) {
  if (entro) return 'exito';
  if (ocupado) return 'cargando';
  if (fallo === 'triste') return 'fallo';
  if (fallo === 'animo') return 'animo';
  if (campo === 'contrasena') return 'contrasena';
  if (campo === 'mostrar') return 'mostrar';
  if (campo === 'texto') return 'correo';
  return 'reposo';
}
/* Dónde va el cursor dentro del campo, de 0 a 1, sin leer el texto. */
export function avance({ letra, ancho, porLetra = 9, recorrido = 0 }) {
  if (!Number.isFinite(letra) || !(ancho > 0)) return 0.5;
  return Math.min(1, Math.max(0, (letra * porLetra - recorrido) / ancho));
}

/* ---- Las poses ---- (brazo izquierdo; el derecho es su espejo)
   cx,cy codo · mx,my muñeca · ma giro del guante · ty,giro cabeza ·
   parp párpado 0-1 · ceja: + decidido, − preocupado */
const LISTO = { cx: 470, cy: 845, mx: 398, my: 800, ma: 62 };
const TAPA = { cx: 392, cy: 668, mx: 484, my: 436, ma: 108 };
const ARRIBA = { cx: 392, cy: 590, mx: 346, my: 392, ma: 74 };
const JUNTAS = { cx: 440, cy: 850, mx: 520, my: 860, ma: 92 };
const ABAJO = { cx: 440, cy: 860, mx: 452, my: 985, ma: 40 };
const POSES = {
  reposo:     { i: LISTO, d: LISTO, ty: 0, giro: 0, parp: 0, ceja: 0, ojos: 'normal', boca: 'sonrisa' },
  correo:     { i: LISTO, d: LISTO, ty: 6, giro: 0, parp: 0, ceja: 0, ojos: 'normal', boca: 'cerrada' },
  contrasena: { i: TAPA, d: TAPA, ty: 4, giro: 0, parp: 0, ceja: 0, ojos: 'feliz', boca: 'cerrada' },
  mostrar:    { i: { ...TAPA, my: 442, ma: 111 }, d: { ...TAPA, my: 430, ma: 105 }, ty: 4, giro: -2, parp: 0, ceja: 0, ojos: 'apretado', boca: 'sonrisa' },
  cargando:   { i: JUNTAS, d: JUNTAS, ty: 8, giro: 0, parp: .34, ceja: 8, ojos: 'normal', boca: 'atento' },
  exito:      { i: ARRIBA, d: ARRIBA, ty: -10, giro: 0, parp: 0, ceja: 0, ojos: 'feliz', boca: 'grito' },
  fallo:      { i: ABAJO, d: ABAJO, ty: 26, giro: 4, parp: .3, ceja: -11, ojos: 'normal', boca: 'triste' },
  animo:      { i: LISTO, d: ARRIBA, ty: 0, giro: -3, parp: 0, ceja: 0, ojos: 'normal', boca: 'sonrisa' }
};
const planas = p => ({
  icx: p.i.cx, icy: p.i.cy, imx: p.i.mx, imy: p.i.my, ima: p.i.ma,
  dcx: p.d.cx, dcy: p.d.cy, dmx: p.d.mx, dmy: p.d.my, dma: p.d.ma,
  ty: p.ty, giro: p.giro, parp: p.parp, ceja: p.ceja
});

/* ---- El dibujo ---- medidas de la hoja de personaje */
const OJO = 'M500 275 L649 293 L644 364 L574 379 Q505 370 479 326 Z';
const espejo = 'translate(1402.4 0) scale(-1 1)';
const ojo = (lado) => `
  <g clip-path="url(#tlOjo)">
    <path d="${OJO}" fill="#f6f2e6"/>
    <g data-o="normal"><g data-pupila="${lado}"><circle cx="572" cy="318" r="33" fill="#151515"/><circle cx="${lado === 'i' ? 584 : 560}" cy="305" r="11" fill="#fff"/></g></g>
    <path data-o="feliz" d="M520 346 Q566 282 616 346" fill="none" stroke="#151515" stroke-width="19" stroke-linecap="round"/>
    <path data-o="apretado" d="M520 296 L608 327 L520 360" fill="none" stroke="#151515" stroke-width="19" stroke-linecap="round" stroke-linejoin="round"/>
    <g data-parpado><path d="M440 130 H690 V262 H440 Z" fill="#1d5266"/><path d="M440 262 H690" stroke="#151515" stroke-width="9"/></g>
  </g>
  <path d="${OJO}" fill="none" stroke="#c9a249" stroke-width="9" stroke-linejoin="round"/>`;
const BORDE = 'stroke="#222" stroke-width="13" stroke-linejoin="round" stroke-linecap="round"';
const DIBUJO = `
<defs>
  <clipPath id="tlOjo"><path d="${OJO}"/></clipPath>
  <clipPath id="tlValla"><rect x="0" y="-400" width="1403" height="1290"/></clipPath>
  <clipPath id="tlGrito"><path d="M623 478 Q701 462 781 478 Q788 574 701 607 Q614 574 623 478 Z"/></clipPath>
  <clipPath id="tlSonrisa"><path d="M620 508 Q701 536 783 508 Q776 584 701 597 Q626 584 620 508 Z"/></clipPath>
</defs>
<g clip-path="url(#tlValla)"><g data-salta><g data-respira>
  <g fill="none" stroke="#fff" stroke-linecap="round" stroke-linejoin="round">
    <ellipse data-cabeza cx="701" cy="340" rx="286" ry="300" fill="#fff" stroke-width="46"/>
    <rect x="516" y="640" width="370" height="330" rx="40" fill="#fff" stroke-width="46"/>
    <path data-manga="i" stroke-width="150"/><path data-manga="d" stroke-width="150"/>
    <g data-guante="i"><image href="/brand/tano/login-guante-orilla.webp" x="-30" y="310" width="430" height="420"/></g>
    <g data-guante="d"><image href="/brand/tano/login-guante-orilla.webp" x="-30" y="310" width="430" height="420"/></g>
  </g>
  <image href="/brand/tano/login-cuerpo.webp" x="505" y="600" width="394" height="335"/>
  <g data-cabeza>
    <image href="/brand/tano/login-cabeza.webp" x="410" y="35" width="582" height="610"/>
    <g>${ojo('i')}</g><g transform="${espejo}">${ojo('d')}</g>
    <path data-b="cerrada" d="M642 536 Q701 580 762 536" fill="none" ${BORDE}/>
    <path data-b="atento" d="M668 552 H736" fill="none" ${BORDE}/>
    <path data-b="triste" d="M658 566 Q701 534 746 566" fill="none" ${BORDE}/>
    <g data-b="sonrisa"><g clip-path="url(#tlSonrisa)"><path d="M600 480 H800 V620 H600 Z" fill="#46222a"/><path d="M600 480 H800 V536 Q701 566 600 536 Z" fill="#f4f4f2"/><ellipse cx="701" cy="604" rx="46" ry="30" fill="#cb5e6b"/></g><path d="M620 508 Q701 536 783 508 Q776 584 701 597 Q626 584 620 508 Z" fill="none" ${BORDE}/></g>
    <g data-b="grito"><g clip-path="url(#tlGrito)"><path d="M600 450 H800 V620 H600 Z" fill="#46222a"/><path d="M633 480 Q701 468 771 480 L767 510 Q701 500 637 510 Z" fill="#f4f4f2"/><ellipse cx="701" cy="604" rx="50" ry="36" fill="#cb5e6b"/></g><path d="M623 478 Q701 462 781 478 Q788 574 701 607 Q614 574 623 478 Z" fill="none" ${BORDE}/></g>
  </g>
  <g fill="none" stroke-linecap="round" stroke-linejoin="round">
    <path data-manga="i" stroke="#141414" stroke-width="106"/><path data-manga="d" stroke="#141414" stroke-width="106"/>
    <path data-manga="i" stroke="#1f1f19" stroke-width="84"/><path data-manga="d" stroke="#1f1f19" stroke-width="84"/>
    <g opacity=".28" transform="translate(-16 -20)"><path data-manga="i" stroke="#a9a9a4" stroke-width="22"/><path data-manga="d" stroke="#a9a9a4" stroke-width="22"/></g>
  </g>
  <g data-guante="i"><image href="/brand/tano/login-guante.webp" x="20" y="360" width="330" height="320"/></g>
  <g data-guante="d"><image href="/brand/tano/login-guante.webp" x="20" y="360" width="330" height="320"/></g>
</g></g></g>`;

/* ---- El muñeco: recibe un estado y se mueve hacia él ---- */
function creaTano() {
  const caja = document.createElement('div');
  caja.className = 'tano-login'; caja.setAttribute('aria-hidden', 'true');
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '330 0 742 890'); svg.setAttribute('focusable', 'false');
  svg.innerHTML = DIBUJO;
  const globo = document.createElement('span'); globo.className = 'tano-globo';
  caja.append(svg, globo);
  const T = s => [...svg.querySelectorAll(s)];
  const partes = {
    cabeza: T('[data-cabeza]'), pupila: { i: T('[data-pupila="i"]')[0], d: T('[data-pupila="d"]')[0] }, parpado: T('[data-parpado]'),
    manga: { i: T('[data-manga="i"]'), d: T('[data-manga="d"]') }, guante: { i: T('[data-guante="i"]'), d: T('[data-guante="d"]') },
    ojos: T('[data-o]'), bocas: T('[data-b]')
  };
  const ahora = { ...planas(POSES.reposo), px: 0, py: 0 }, meta = { ...ahora }, vel = {};
  let estado = '', cuadro = 0, antes = 0, relojGlobo = 0, relojParpadeo = 0, vivo = true;

  function pinta() {
    const a = ahora, n = v => v.toFixed(1);
    const cabeza = `translate(${n(a.px * 7)} ${n(a.ty + a.py * 5)}) rotate(${n(a.giro + a.px * 3)} 701 600)`;
    partes.cabeza.forEach(e => e.setAttribute('transform', cabeza));
    partes.pupila.i.setAttribute('transform', `translate(${n(a.px * 30)} ${n(a.py * 17)})`);
    partes.pupila.d.setAttribute('transform', `translate(${n(-a.px * 30)} ${n(a.py * 17)})`); // va en espejo
    partes.parpado.forEach(e => e.setAttribute('transform', `translate(0 ${n(a.parp * 125)}) rotate(${n(a.ceja)} 565 262)`));
    for (const l of ['i', 'd']) {
      const X = v => (l === 'i' ? v : 1402.4 - v);
      const d = `M${n(X(562))} 682 L${n(X(a[l + 'cx']))} ${n(a[l + 'cy'])} L${n(X(a[l + 'mx']))} ${n(a[l + 'my'])}`;
      partes.manga[l].forEach(e => e.setAttribute('d', d));
      const g = `${l === 'd' ? espejo + ' ' : ''}translate(${n(a[l + 'mx'] - 306)} ${n(a[l + 'my'] - 580)}) rotate(${n(a[l + 'ma'])} 306 580)`;
      partes.guante[l].forEach(e => e.setAttribute('transform', g));
    }
  }
  /* Resorte sin rebote. Sólo gasta cuadros mientras algo se mueve. */
  function paso(t) {
    cuadro = 0; if (!vivo) return;
    let falta = Math.min(.05, (t - antes) / 1000 || .016), mueve = false; antes = t;
    while (falta > 0) {
      const dt = Math.min(falta, 1 / 120); falta -= dt;
      for (const k in ahora) {
        const w = k === 'parp' ? 34 : k === 'px' || k === 'py' ? 16 : 13;
        vel[k] = (vel[k] || 0) + (w * w * (meta[k] - ahora[k]) - 2 * w * (vel[k] || 0)) * dt;
        ahora[k] += vel[k] * dt;
      }
    }
    for (const k in ahora) {
      const fino = k === 'px' || k === 'py' || k === 'parp' ? .004 : .15;
      if (Math.abs(meta[k] - ahora[k]) > fino || Math.abs(vel[k]) > fino * 10) mueve = true; else { ahora[k] = meta[k]; vel[k] = 0; }
    }
    pinta();
    if (mueve) cuadro = requestAnimationFrame(paso);
  }
  function anda() {
    if (quieto() || document.hidden) { Object.assign(ahora, meta); for (const k in vel) vel[k] = 0; pinta(); return; }
    if (!cuadro) { antes = performance.now(); cuadro = requestAnimationFrame(paso); }
  }
  function parpadea() {
    clearTimeout(relojParpadeo);
    relojParpadeo = setTimeout(() => {
      if (!vivo) return;
      if (!quieto() && !document.hidden && POSES[estado]?.ojos === 'normal') {
        meta.parp = 1; anda();
        setTimeout(() => { meta.parp = POSES[estado].parp; anda(); }, 110);
      }
      parpadea();
    }, 2600 + Math.random() * 2600);
  }
  const tano = {
    caja, svg,
    get estado() { return estado; },
    pon(nuevo) {
      if (nuevo === estado) return;
      estado = nuevo; caja.dataset.estado = nuevo;
      const p = POSES[nuevo];
      Object.assign(meta, planas(p));
      if (nuevo !== 'correo') { meta.px = 0; meta.py = nuevo === 'fallo' ? .8 : nuevo === 'cargando' ? .5 : 0; }
      partes.ojos.forEach(e => e.classList.toggle('ver', e.dataset.o === p.ojos));
      partes.bocas.forEach(e => e.classList.toggle('ver', e.dataset.b === p.boca));
      anda();
    },
    mira(x, y) { meta.px = Math.max(-1, Math.min(1, x)); meta.py = Math.max(-1, Math.min(1, y)); anda(); },
    di(texto, dura = 2600) {
      clearTimeout(relojGlobo);
      if (texto) globo.textContent = texto;
      globo.classList.toggle('ver', !!texto);
      if (texto && dura) relojGlobo = setTimeout(() => globo.classList.remove('ver'), dura);
    },
    quita() { vivo = false; cancelAnimationFrame(cuadro); clearTimeout(relojGlobo); clearTimeout(relojParpadeo); caja.remove(); }
  };
  tano.pon('reposo'); pinta(); parpadea();
  return tano;
}

/* Tano entra cuando su estilo y su arte ya llegaron: nunca a medias. */
function listo(tano) {
  const estilo = document.createElement('link');
  estilo.rel = 'stylesheet'; estilo.href = '/v2/tano-login.css';
  const cargas = [new Promise((ok, no) => { estilo.onload = ok; estilo.onerror = no; document.head.append(estilo); })];
  for (const src of new Set([...tano.svg.querySelectorAll('image')].map(i => i.getAttribute('href')))) {
    cargas.push(new Promise((ok, no) => { const i = new Image(); i.onload = ok; i.onerror = no; i.src = src; }));
  }
  return Promise.all(cargas);
}

/* El gol se ve encima de la app ya abierta: no la tapa, no estorba al dedo y
   se va solo. Así nadie espera por una animación. */
function celebra(tano) {
  const capa = document.createElement('div');
  capa.className = 'tano-gol'; capa.setAttribute('aria-hidden', 'true');
  capa.append(tano.caja); document.body.append(capa);
  tano.pon('exito'); tano.di(MENSAJES.exito, 0);
  setTimeout(() => capa.classList.add('adios'), 2300);
  setTimeout(() => { tano.quita(); capa.remove(); }, 2800);
}

/* Las dos entradas: la del staff (index.html) y la de las familias. */
const ENTRADAS = {
  staff: { vista: 'authView', tarjeta: '.auth-card', antes: '.tabs', boton: 'authSubmit', mensaje: 'authMessage' },
  familias: { vista: 'loginView', tarjeta: '.fam-auth-card', antes: '.fam-modo', boton: 'loginSubmit', mensaje: 'loginMessage' }
};
let montado = null;
/* Con el teclado abierto el teléfono sube la página para enseñar el campo y se
   lleva a Tano. Dice cuánto moverla para verlos a los dos; si no caben, gana
   el campo (y su botón, si cabe). Todo en px de la pantalla visible. */
export function acomodo({ arriba, campo, boton = campo, alto, barras = 0 }) {
  const aire = 12, sobra = abajo => alto - aire - (abajo - arriba);
  // barras: lo que Safari encima abajo (su dirección y la barra del teclado) sin
  // descontarlo de lo visible. Tano sube hasta la orilla para dejarles lugar.
  // Si aun así sobra, hasta 52px arriba: ahí van su globo y la hora del teléfono.
  for (const abajo of [boton, campo]) if (sobra(abajo) >= aire) return Math.round(arriba - Math.max(4, Math.min(52, sobra(abajo) - barras)));
  return Math.round(campo + aire - alto);
}
export function montaTano(entrada = 'staff') {
  montado ||= monta(ENTRADAS[entrada]).catch(error => { console.warn('Tano', error); return null; });
  return montado;
}
async function monta(en) {
  if (!esCasaDeTano()) return null;
  const vista = document.getElementById(en.vista), tarjeta = vista?.querySelector(en.tarjeta);
  const pestanas = tarjeta?.querySelector(en.antes), boton = document.getElementById(en.boton), mensaje = document.getElementById(en.mensaje);
  if (!pestanas || !boton || !mensaje) return null;
  apartaLugar(tarjeta);
  const tano = creaTano();
  try { await listo(tano); } catch (error) { tano.quita(); throw error; }
  pestanas.before(tano.caja);
  tarjeta.classList.add('con-tano');

  const ve = { ocupado: false, entro: false, fallo: null, campo: null };
  let intento = false, relojes = [], fin = false;
  const olvidaFallo = () => { relojes.forEach(clearTimeout); relojes = []; ve.fallo = null; };

  function campoActivo() {
    const el = document.activeElement;
    if (!el || !tarjeta.contains(el)) return null;
    const secreto = el.closest('.tc-pass,.fam-pass')?.querySelector('input') || (el.matches('input[type="password"]') ? el : null);
    if (secreto) return secreto.type === 'text' ? 'mostrar' : 'contrasena';
    return el.matches('input') ? 'texto' : null;
  }
  function sigue() {
    const el = document.activeElement;
    if (tano.estado !== 'correo' || !el?.matches?.('input')) return;
    const c = el.getBoundingClientRect(), t = tano.svg.getBoundingClientRect(), estilo = getComputedStyle(el);
    const orilla = parseFloat(estilo.paddingLeft) || 0;
    let letra = null; try { letra = el.selectionStart; } catch { /* tipo sin cursor */ }
    if (letra == null && el.type === 'email') letra = NaN;
    const x = c.left + orilla + (c.width - 2 * orilla) * avance({ letra, ancho: c.width - 2 * orilla, porLetra: parseFloat(estilo.fontSize) * .55, recorrido: el.scrollLeft });
    const dx = x - (t.left + t.width / 2), dy = c.top + c.height / 2 - (t.top + t.height * .36);
    tano.mira(dx / (c.width * .55), dy / 170);
  }
  function actualiza() {
    if (fin) return;
    ve.campo = campoActivo();
    const antes = tano.estado, va = estadoDe(ve);
    tano.pon(va);
    if (va !== antes) {
      if (va === 'contrasena' || va === 'mostrar') tano.di(MENSAJES[va]);
      else if (va === 'animo') tano.di(MENSAJES.animo, 3200);
      else if (va === 'cargando' || va === 'fallo') tano.di('');
    }
    sigue();
  }
  const seguro = f => (...a) => { try { f(...a); } catch (error) { console.warn('Tano', error); termina(); } };
  const pronto = seguro(actualiza), alEscribir = seguro(() => { if (ve.fallo) olvidaFallo(); actualiza(); });
  const enFoco = () => setTimeout(pronto, 0);

  /* Una vez por campo, cuando el teclado ya abrió: después manda el dedo. */
  const visible = globalThis.visualViewport; let reloj = 0, falta = null, vueltas = 0, relleno = null;
  const barras = /iP(hone|od)/.test(navigator.userAgent) ? 96 : 0;
  const abierto = () => visible.height <= screen.height * .72;
  // La página cabe entera y no tendría a dónde subir: el teléfono sólo desliza
  // su ventana. Con este hueco al final sí se puede acomodar, sin mover nada.
  const hueco = alto => {
    if (!alto) { relleno?.remove(); relleno = null; return; }
    if (!relleno) { relleno = document.createElement('div'); relleno.setAttribute('aria-hidden', 'true'); vista.after(relleno); }
    relleno.style.height = `${alto}px`;
  };
  const acomoda = seguro(() => {
    if (fin || !visible || visible.scale > 1.05) return;
    if (!abierto()) { hueco(0); return; }
    const el = document.activeElement;
    if (!falta || el !== falta) return;
    const y = n => n - visible.offsetTop, caja = el.getBoundingClientRect();
    const sigue = [...tarjeta.querySelectorAll('button[type="submit"],.fam-primera-wa')].find(b => b.offsetParent && b.getBoundingClientRect().top >= caja.bottom);
    const mueve = acomodo({ arriba: y(tano.svg.getBoundingClientRect().top), campo: y(caja.bottom), boton: sigue ? y(sigue.getBoundingClientRect().bottom) : undefined, alto: visible.height, barras });
    if (Math.abs(mueve) <= 4 || vueltas >= 3) { falta = null; return; }
    vueltas++;
    hueco(Math.max(160, Math.round(screen.height - visible.height)));
    // Derecho, sin deslizar: el teléfono corta un deslizamiento a medias.
    scrollTo(0, Math.max(0, scrollY + mueve));
    reloj = setTimeout(acomoda, 220);
  });
  const espera = () => { clearTimeout(reloj); reloj = setTimeout(acomoda, 260); };
  const alCampo = e => { falta = e.target.matches('input') ? e.target : null; vueltas = 0; espera(); };

  /* Los resultados reales: los pone la app, aquí sólo se leen. */
  const observa = new MutationObserver(seguro(() => {
    if (fin) return;
    const app = document.getElementById('appView');
    if (intento && vista.classList.contains('hidden') && app && !app.classList.contains('hidden')) {
      fin = true; suelta(); celebra(tano); return;
    }
    if (boton.disabled && !ve.ocupado) { ve.ocupado = true; intento = true; olvidaFallo(); }
    else if (!boton.disabled && ve.ocupado) {
      ve.ocupado = false;
      if (!vista.classList.contains('hidden') && !mensaje.classList.contains('hidden') && mensaje.dataset.type !== 'success') {
        ve.fallo = 'triste';
        relojes = [setTimeout(() => { ve.fallo = 'animo'; pronto(); }, 1100), setTimeout(() => { ve.fallo = null; pronto(); }, 4300)];
      }
    }
    actualiza();
  }));
  function suelta() {
    clearTimeout(reloj); hueco(0); tarjeta.removeEventListener('focusin', alCampo); visible?.removeEventListener('resize', espera);
    observa.disconnect(); relojes.forEach(clearTimeout);
    tarjeta.removeEventListener('focusin', enFoco); tarjeta.removeEventListener('focusout', enFoco);
    tarjeta.removeEventListener('input', alEscribir); document.removeEventListener('selectionchange', pronto);
    document.removeEventListener('visibilitychange', pronto);
  }
  function termina() { fin = true; suelta(); tano.quita(); tarjeta.classList.remove('con-tano'); }

  observa.observe(boton, { attributes: true, attributeFilter: ['disabled'] });
  observa.observe(mensaje, { attributes: true, attributeFilter: ['class'] });
  observa.observe(vista, { attributes: true, attributeFilter: ['class'] });
  if (document.getElementById('appView')) observa.observe(document.getElementById('appView'), { attributes: true, attributeFilter: ['class'] });
  observa.observe(tarjeta, { attributes: true, subtree: true, attributeFilter: ['type'] });
  tarjeta.addEventListener('focusin', alCampo); visible?.addEventListener('resize', espera);
  tarjeta.addEventListener('focusin', enFoco); tarjeta.addEventListener('focusout', enFoco);
  tarjeta.addEventListener('input', alEscribir);
  document.addEventListener('selectionchange', pronto); document.addEventListener('visibilitychange', pronto);

  actualiza();
  if (tano.estado !== 'contrasena') tano.di(MENSAJES.bienvenida);
  return tano;
}
