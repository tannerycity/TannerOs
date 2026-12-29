/* LA VOZ TANNER (Presidencia, 29/12/2026): "esta es la máster... 2 veces al
 * año... para que la gente nos conteste con un link".
 *
 * Una pregunta por pantalla, un toque y sigue. La liga de cada familia trae su
 * pase después del #, que el navegador nunca manda al servidor de la página.
 * El pase sólo sirve para pedir una boleta anónima (boleta.js); las respuestas
 * viajan con la boleta, sin el pase. Lo que falta por mandar vive sólo en este
 * teléfono, 7 días, y se borra al enviar.
 *
 * Aquí NO va analítica ni sesión: ni toques-publicos.js, ni Meta, ni Google.
 * Tano siempre tiene la misma cara: no reacciona a una calificación. */
import { createClient } from '/v2/supabase-client.js';
import { SUPABASE_URL, SUPABASE_LLAVE } from '/v2/config-supabase.js';
import { llaveDeLiga } from '/v2/club-publico.js';
import { ruta, marca, limpia, contestada, preocupa } from '/voz/motor.js';
import { nuevaBoleta, destapa } from '/voz/boleta.js';

const supabase = createClient(SUPABASE_URL, SUPABASE_LLAVE,
  { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
const rpc = async (n, p) => { const { data, error } = await supabase.rpc(n, p); if (error) throw error; return data; };
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const caja = document.getElementById('voz'), CLUB = llaveDeLiga(), params = new URLSearchParams(location.search);
const PREVIA = params.has('previa'), TOKEN = new URLSearchParams(location.hash.slice(1)).get('i') || null;
const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
const DIAS = 7 * 864e5;

let ed = null, club = {}, S = null, reloj = 0;
const nuevo = () => ({ r: {}, i: 0, fase: 'inicio', seg: 0, mas: false, comentario: '', visto: Date.now() });
const llave = () => `voz:${ed.slug}:${ed.version}`;
const guarda = () => { if (PREVIA) return; S.visto = Date.now(); try { localStorage.setItem(llave(), JSON.stringify(S)); } catch { /* sin almacenamiento: sigue en memoria */ } };
const borra = () => { try { localStorage.removeItem(llave()); } catch { /* nada que borrar */ } };
const recupera = () => { try { const x = JSON.parse(localStorage.getItem(llave())); if (x && Date.now() - x.visto < DIAS) return x; localStorage.removeItem(llave()); } catch { /* ilegible */ } return null; };
/* Tiempo real contestando: cada pantalla cuenta hasta 90 segundos. */
const corre = () => { const n = performance.now(); if (reloj) S.seg += Math.min(90, (n - reloj) / 1000); reloj = document.hidden ? 0 : n; };
document.addEventListener('visibilitychange', () => { if (S && !['inicio', 'fin'].includes(S.fase)) corre(); });

function pon(html, clase = '') {
  caja.className = clase; caja.innerHTML = html;
  if (!quieto) { caja.classList.remove('entra'); void caja.offsetWidth; caja.classList.add('entra'); }
  scrollTo(0, 0); caja.querySelector('[data-foco]')?.focus({ preventScroll: true });
}
const tano = chico => club.tannery ? `<img class="vz-tano${chico ? ' chico' : ''}" src="/brand/tano/${chico ? 'tano-cabeza' : 'tano-abrazo'}.webp" alt="${chico ? '' : 'Tano el Tanner'}">` : '';
const portada = (titulo, cuerpo, conTano = true) => pon(`<main class="vz-portada">${conTano ? tano() : ''}<p class="vz-marca">La Voz Tanner</p><h1 tabindex="-1" data-foco>${titulo}</h1>${cuerpo}</main>`, 'noche');
const escuchamos = l => l?.length ? `<section class="vz-escuchamos"><h2>Ustedes hablaron. Nosotros escuchamos.</h2><ul>${l.map(x => `<li><b>${esc(x.escuchamos)}</b><span>${esc(x.haremos)}</span></li>`).join('')}</ul></section>` : '';

function inicio(previo) {
  portada(esc(ed.nombre), `
    <p class="vz-lema">Tu voz también construye nuestro club.</p>
    <p>Queremos conocer tu experiencia, escuchar tus opiniones y seguir construyendo un mejor club para nuestros Tanners y sus familias.</p>
    <p>Esta encuesta es <b>anónima y voluntaria</b>. No existen respuestas correctas o incorrectas. Queremos conocer tu opinión.</p>
    <p class="vz-tiempo">Tiempo estimado: 5 minutos</p>
    <button type="button" class="vz-cta" data-a="${previo ? 'seguir' : 'comenzar'}">${previo ? 'Continuar donde me quedé' : 'Comenzar'}</button>
    ${previo ? '<button type="button" class="vz-link" data-a="comenzar">Empezar de nuevo</button>' : ''}
    <details class="vz-como"><summary>¿Cómo es que es anónima?</summary><p>Tu liga sólo sirve para que cada familia participe una vez. Al enviar, tu teléfono pide una boleta sellada: el club la firma sin ver cuál es, y tus respuestas entran a la urna con esa boleta, sin tu nombre ni tu liga. Sabemos quién ya participó, nunca qué contestó.</p></details>`);
}

const camino = () => ruta(ed.cuestionario, S.r);
/* Las pantallas de la fase actual: la ruta principal o los temas elegidos. */
const lista = () => S.fase === 'temas' ? camino().temas.filter(t => S.temas.includes(t.k)).flatMap(t => t.preguntas) : camino().principal;
const bloqueDe = q => ed.cuestionario.bloques.find(b => b.k === (S.fase === 'preguntas' && q.nivel === 'extra' ? 'S' : q.bloque))?.t || '';

function opciones(q) {
  const v = S.r[q.codigo], esta = o => Array.isArray(v) ? v.includes(o.v) : v === o.v;
  if (q.tipo === 'nps') return `<div class="vz-nps" role="group" aria-labelledby="vzP">${q.opciones.map(o => `<button type="button" data-v="${o.v}" aria-pressed="${esta(o)}">${o.t}</button>`).join('')}</div>
    <p class="vz-extremos"><span>0 = ${esc(q.extremos?.[0] || 'Nada probable')}</span><span>10 = ${esc(q.extremos?.[1] || 'Totalmente probable')}</span></p>`;
  const botones = `<div class="vz-ops${q.tipo === 'varias' ? ' varias' : ''}${q.opciones.length > 7 ? ' dos' : ''}" role="group" aria-labelledby="vzP">${q.opciones.map(o => `<button type="button" data-v="${esc(o.v)}" aria-pressed="${esta(o)}" class="${(q.na || []).includes(o.v) ? 'na' : ''}">${esc(o.t)}</button>`).join('')}</div>`;
  if (q.tipo !== 'colonia') return botones;
  return `${ed.colonias === false ? '' : `<label class="vz-busca"><span>Busca tu colonia</span><input id="vzCol" type="search" autocomplete="off" autocapitalize="words" enterkeyhint="search" maxlength="60" placeholder="Escribe las primeras letras" value="${esc(S.colonia || '')}"></label><div id="vzCols" class="vz-ops" aria-live="polite">${v && !q.opciones.some(o => o.v === v) ? `<button type="button" data-v="${esc(v)}" aria-pressed="true">${esc(S.colonia)}</button>` : ''}</div>`}${botones}`;
}

function pregunta() {
  const l = lista();
  if (S.i >= l.length) return S.fase === 'temas' ? cierre() : camino().temas.length ? mas() : cierre();
  const q = l[S.i], ya = contestada(q, S.r), n = l.length;
  pon(`<header class="vz-barra"><button type="button" class="vz-atras" data-a="atras" aria-label="Regresar"${S.i || S.fase === 'temas' ? '' : ' disabled'}>‹</button>
      <div class="vz-avance" role="progressbar" aria-label="Avance" aria-valuemin="0" aria-valuemax="${n}" aria-valuenow="${S.i}"><i style="width:${S.i / n * 100}%"></i></div><span>${S.i + 1} de ${n}</span></header>
    <main class="vz-pregunta"><p class="vz-bloque">${tano(true)}${esc(bloqueDe(q))}</p>
      <h1 id="vzP" tabindex="-1" data-foco>${esc(q.texto)}</h1>
      ${q.nota ? `<p class="vz-nota">${esc(q.nota)}</p>` : ''}${q.tipo === 'varias' ? '<p class="vz-nota">Puedes elegir varias.</p>' : ''}
      ${opciones(q)}<div id="vzAyuda">${preocupa(q, S.r) ? ayuda() : ''}</div></main>
    <footer class="vz-pie"><button type="button" class="vz-link" data-a="saltar"${ya ? ' hidden' : ''}>Prefiero saltarla</button>
      <button type="button" class="vz-cta" data-a="siguiente"${ya ? '' : ' hidden'}>Siguiente</button></footer>`);
  if (q.tipo === 'colonia') buscaColonia(q);
}
/* Seguridad o trato: el canal oficial, sin identificar a nadie. */
const ayuda = () => { const w = String(club.whatsapp || '').replace(/\D/g, '').slice(-10);
  return `<aside class="vz-ayuda"><p>Si hay una situación que debamos atender, cuéntanosla directamente. Esta encuesta es anónima: por aquí no podemos saber de quién se trata ni ayudarte a tiempo.</p>${w.length === 10 ? `<a href="https://wa.me/52${w}" target="_blank" rel="noopener noreferrer">Escribir al club por WhatsApp</a>` : ''}<p>En una emergencia, llama al 911.</p></aside>`; };

function buscaColonia(q) {
  const inp = document.getElementById('vzCol'), res = document.getElementById('vzCols'); if (!inp) return; let t = 0, vuelta = 0;
  inp.addEventListener('input', () => {
    clearTimeout(t); const mia = ++vuelta, b = inp.value.trim(); if (b.length < 2) { res.innerHTML = ''; return; }
    t = setTimeout(async () => {
      let l = null; try { l = PREVIA ? [] : await rpc('v2_public_voz_colonias', { busca: b }); } catch { /* sin señal */ }
      if (mia !== vuelta) return;
      res.innerHTML = l?.length ? l.map(c => `<button type="button" data-v="${esc(c.id)}" data-t="${esc(c.nombre)}" aria-pressed="${S.r[q.codigo] === c.id}">${esc(c.nombre)}<small>${esc([c.municipio, c.cp && `C.P. ${c.cp}`].filter(Boolean).join(' · '))}</small></button>`).join('')
        : `<p class="vz-nota">${l ? 'No la encontramos con ese nombre. Prueba con otra parte del nombre o elige una opción de abajo.' : 'No se pudo buscar. Revisa tu señal o elige una opción de abajo.'}</p>`;
    }, 220);
  });
}

function mas(elige = false) {
  S.fase = 'mas'; guarda();
  if (!elige) return pon(`<main class="vz-mas">${tano(true)}<h1 tabindex="-1" data-foco>¿Tienes un poco más de tiempo?</h1><p>Nos encantaría conocer más de tu experiencia en Tannery City.</p><div class="vz-dos"><button type="button" class="vz-cta" data-a="temas">Compartir más opiniones</button><button type="button" class="vz-cta otra" data-a="cerrar">Continuar al cierre</button></div></main>`);
  pon(`<main class="vz-mas">${tano(true)}<h1 tabindex="-1" data-foco>¿De qué te gustaría platicarnos?</h1><p>Elige los temas que quieras.</p>
    <div class="vz-ops varias dos" role="group" aria-label="Temas">${camino().temas.map(t => `<button type="button" data-tema="${esc(t.k)}" aria-pressed="${(S.temas || []).includes(t.k)}">${esc(t.t)}<small>${t.preguntas.length} ${t.preguntas.length === 1 ? 'pregunta' : 'preguntas'}</small></button>`).join('')}</div>
    <div class="vz-dos"><button type="button" class="vz-cta" data-a="opinar"${S.temas?.length ? '' : ' disabled'}>Empezar</button><button type="button" class="vz-cta otra" data-a="cerrar">Continuar al cierre</button></div></main>`);
}
function cierre() {
  S.fase = 'cierre'; guarda();
  pon(`<main class="vz-cierre">${tano(true)}<h1 tabindex="-1" data-foco>Ahora, te escuchamos.</h1><p>Más allá de los entrenamientos, los partidos y los resultados, queremos saber qué significa Tannery City para ti y tu familia.</p>
    <label class="vz-texto"><b>Si pudieras decirle algo a Tannery City, ¿qué nos dirías?</b><textarea id="vzTexto" maxlength="1500" rows="6" placeholder="Opcional">${esc(S.comentario)}</textarea></label>
    <p class="vz-nota">Para cuidar tu anonimato, no incluyas nombres, información médica ni datos personales.</p>
    <p id="vzError" class="vz-error" role="alert" hidden></p>
    <button type="button" class="vz-cta" data-a="enviar">${PREVIA ? 'Terminar vista previa' : 'Enviar mi opinión'}</button><button type="button" class="vz-link" data-a="volver">Revisar mis respuestas</button></main>`);
}
function fin() {
  S = { ...nuevo(), fase: 'fin' };
  portada('Gracias por ser parte de nuestra historia.', `<p class="vz-lema">Tu voz también construye nuestro club.</p><p class="vz-grito">To our city. To our family. To our Tanners.<b>We are Tanners.</b></p>${PREVIA ? '<p>Fue una vista previa: no se guardó nada.</p>' : ''}`);
}

async function envia(btn) {
  S.comentario = document.getElementById('vzTexto').value; corre(); guarda();
  if (PREVIA) return fin();
  const err = document.getElementById('vzError'); err.hidden = true; btn.disabled = true; btn.textContent = 'Enviando…';
  try {
    /* La boleta y su firma se guardan antes de seguir: si se va la señal, el
       reintento usa la misma y no se pierde ni se cuenta dos veces. */
    if (!S.b) { S.b = await nuevaBoleta(ed.llave); guarda(); }
    if (!S.firma) { const f = await rpc('v2_public_voz_boleta', { club_key: CLUB, edicion: ed.slug, token: TOKEN, tapado: S.b.tapado }); S.firma = await destapa(S.b, f.firma, ed.llave); guarda(); }
    await rpc('v2_public_voz_enviar', { club_key: CLUB, edicion: ed.slug, boleta: S.b.boleta, firma: S.firma, respuestas: limpia(ed.cuestionario, S.r),
      extra: { profundizo: !!S.mas, segundos: Math.round(S.principal || S.seg), comentario: S.comentario.trim() } });
    borra(); if (ed.pase === 'abierta') try { localStorage.setItem(`voz-lista:${ed.slug}`, '1'); } catch { /* sin almacenamiento */ }
    fin();
  } catch (e) {
    err.textContent = /fetch|network|load failed/i.test(e.message || '') ? 'Se fue la señal. Tus respuestas siguen aquí: intenta de nuevo.' : (e.message || 'No se pudo enviar. Intenta de nuevo.');
    err.hidden = false; btn.disabled = false; btn.textContent = 'Enviar mi opinión';
  }
}

const avanza = d => { corre(); S.i = Math.max(0, S.i + d); if (S.fase === 'preguntas' && S.i >= lista().length) S.principal = S.seg; guarda(); pregunta(); };
let espera = 0;
caja.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return; const a = b.dataset.a;
  if (b.dataset.tema) { S.temas = marca({}, S.temas, b.dataset.tema); b.setAttribute('aria-pressed', S.temas.includes(b.dataset.tema)); caja.querySelector('[data-a="opinar"]').disabled = !S.temas.length; guarda(); return; }
  if ('v' in b.dataset) {
    const q = lista()[S.i]; if (!q || espera) return;
    if (q.tipo === 'varias') S.r[q.codigo] = marca(q, S.r[q.codigo], b.dataset.v); else S.r[q.codigo] = b.dataset.v;
    if (q.tipo === 'colonia') S.colonia = b.dataset.t || '';
    S.r = limpia(ed.cuestionario, S.r); guarda();
    const v = S.r[q.codigo], hay = contestada(q, S.r);
    caja.querySelectorAll('[data-v]').forEach(x => x.setAttribute('aria-pressed', Array.isArray(v) ? v.includes(x.dataset.v) : v === x.dataset.v));
    caja.querySelector('[data-a="saltar"]').hidden = hay; caja.querySelector('[data-a="siguiente"]').hidden = !hay;
    const alerta = preocupa(q, S.r); document.getElementById('vzAyuda').innerHTML = alerta ? ayuda() : '';
    if (q.tipo !== 'varias' && !alerta) espera = setTimeout(() => { espera = 0; avanza(1); }, quieto ? 0 : 200);
    return;
  }
  if (espera) return;
  if (a === 'comenzar') { borra(); S = nuevo(); S.fase = 'preguntas'; reloj = performance.now(); if (!PREVIA) rpc('v2_public_voz_inicio', { club_key: CLUB, edicion: ed.slug }).catch(() => {}); guarda(); pregunta(); }
  else if (a === 'seguir') { reloj = performance.now(); S.fase === 'mas' ? mas() : S.fase === 'cierre' ? cierre() : pregunta(); }
  else if (a === 'atras') { if (S.fase === 'temas' && !S.i) mas(true); else avanza(-1); }
  else if (a === 'saltar') { delete S.r[lista()[S.i].codigo]; S.r = limpia(ed.cuestionario, S.r); avanza(1); }
  else if (a === 'siguiente') avanza(1);
  else if (a === 'temas') mas(true);
  else if (a === 'opinar') { S.fase = 'temas'; S.mas = true; S.i = 0; guarda(); pregunta(); }
  else if (a === 'cerrar') cierre();
  else if (a === 'volver') { S.comentario = document.getElementById('vzTexto').value; S.fase = 'preguntas'; S.i = 0; guarda(); pregunta(); }
  else if (a === 'enviar') envia(b);
});

try {
  const ctx = await rpc('v2_public_context', { club_key: CLUB });
  club = { tannery: ctx?.slug === 'tannery-city-fc', whatsapp: ctx?.whatsappNumber };
  ed = PREVIA ? JSON.parse(localStorage.getItem('voz-previa') || 'null') : await rpc('v2_public_voz', { club_key: CLUB, edicion: params.get('e') || null, token: TOKEN });
  const yaAbierta = (() => { try { return ed?.pase === 'abierta' && localStorage.getItem(`voz-lista:${ed.slug}`); } catch { return false; } })();
  if (!ed || ed.found === false) portada('No encontramos esta edición', '<p>Revisa la liga que te compartieron.</p>');
  else if (!PREVIA && ed.estado === 'cerrada') portada('Esta edición ya cerró', `<p>Gracias a todas las familias que participaron.</p>${escuchamos(ed.resumen)}`);
  else if (!PREVIA && !['publicada', 'piloto'].includes(ed.estado)) portada('Todavía no estamos recibiendo respuestas', '<p>Vuelve a abrir tu liga más tarde.</p>');
  else if (ed.pase === 'falta') portada('Necesitas la liga de tu familia', '<p>Cada familia tiene la suya, para que participe una sola vez. Ábrela desde el WhatsApp que te mandó el club o desde el Portal de Familias.</p><a class="vz-cta" href="/familias/">Ir al Portal de Familias</a>');
  else {
    S = PREVIA ? null : recupera();
    if (yaAbierta || (ed.pase === 'usado' && !S?.b)) portada('Tu familia ya participó', '<p>Gracias. Tu voz también construye nuestro club.</p>');
    else { const previo = !!S && S.fase !== 'inicio'; S ||= nuevo(); inicio(previo); }
  }
} catch { portada('No pudimos abrir La Voz Tanner', '<p>Revisa tu señal y vuelve a intentar.</p><button type="button" class="vz-cta" id="vzOtra">Intentar de nuevo</button>'); document.getElementById('vzOtra').onclick = () => location.reload(); }
