// Nuestra historia (30/12/2026). Presidencia: "son botones, cero branding, cero
// emoción... parece un sistema. Somos un club de fútbol que debe contar cosas".
//
// Antes: un índice de 8 tarjetas y 8 páginas de texto. Ahora: un solo recorrido
// con fotos del club, el uniforme, el escudo y Tano. Las ligas de siempre
// (/centro-tanner/historia/<tema>) siguen vivas: abren el recorrido en ese capítulo.
//
// Los textos son los que el club ya tenía publicados. Fotos: sólo del parque y
// del uniforme, sin caras de niños (la grada va desenfocada desde el archivo).

const ONCE = [
  { n: '01', x: 50, y: 88, nombre: 'Misión', frase: 'Formamos futbolistas y personas capaces de alcanzar grandes sueños.' },
  { n: '02', x: 13, y: 66, nombre: 'Amor por el fútbol', frase: 'Juego porque me encanta.', cancha: 'Perdimos, pero quiero seguir jugando y aprendiendo.', suma: 'Disfrute, pasión y motivación por el juego.' },
  { n: '03', x: 38, y: 70, nombre: 'Capitán', frase: 'Doy el ejemplo.', cancha: 'Ayudo a recoger los conos aunque nadie me lo pida.', suma: 'Liderazgo, disciplina, responsabilidad y humildad.' },
  { n: '04', x: 62, y: 70, nombre: 'De palabra', frase: 'Digo la verdad y cumplo.', cancha: 'Reconozco que fui el último en tocar el balón.', suma: 'Honestidad, compromiso y juego limpio.' },
  { n: '05', x: 87, y: 66, nombre: 'Curtibrother', frase: 'Cuento contigo y tú conmigo.', cancha: 'Acompaño a mi amigo después de fallar un penal.', suma: 'Amistad, lealtad, servicio y gratitud.' },
  { n: '06', x: 22, y: 43, nombre: 'Tribunero', frase: 'Juego con alegría y me atrevo a emocionar.', cancha: 'Intento una jugada creativa sin faltar al respeto.', suma: 'Juego expresivo, valiente y disfrutable.' },
  { n: '07', x: 50, y: 48, nombre: 'Energía', frase: 'Encuentro las ganas de empezar.', cancha: 'Aunque hoy me cueste arrancar, participo a mi ritmo.', suma: 'Iniciativa, entusiasmo y hábitos de acción.' },
  { n: '08', x: 78, y: 43, nombre: 'Aura', frase: 'Doy ese extra que hace la diferencia.', cancha: 'Cuando el equipo se desanima, lo aliento.', suma: 'Confianza, resiliencia e influencia positiva.' },
  { n: '09', x: 18, y: 18, nombre: 'Libre', frase: 'Me atrevo a pensar y crear.', cancha: 'Pruebo un pase distinto y aprendo si no me sale.', suma: 'Autonomía, imaginación y toma de decisiones.' },
  { n: '10', x: 50, y: 22, nombre: 'Fútbol Curtido', frase: 'Aprendo a jugar, pensar y resolver.' },
  { n: '11', x: 82, y: 18, nombre: 'Visión 2034+', frase: 'Soñamos con formar campeones de la Copa del Mundo.', cancha: '', nota: '2034 es nuestro horizonte y nuestra ambición. No es una garantía de título ni una fecha límite para ningún jugador en formación.' }
];
const PAISES = [
  ['Formar', 'Países Bajos', 'Formar por etapas: primero crecer, luego competir.'],
  ['Entender', 'España', 'Entender, relacionarse y decidir dentro del juego.'],
  ['Proyectar', 'Pachuca, México', 'Proyectar oportunidades de alto rendimiento.'],
  ['Representar', 'Italia', 'Representar una identidad con orgullo.'],
  ['Competir', 'Inglaterra', 'Competir con intensidad y valentía.'],
  ['Pertenecer', 'León', 'Pertenecer: raíces, familia, amistad y ciudad.']
];
const PARTES = [
  ['corona', 'La corona de León', 'La parte superior se asemeja a una corona mural, como la de la bandera de León: un tributo a la ciudad que nos vio nacer. Representa fortaleza, historia y grandeza.'],
  ['retazo', 'Los retazos del cuero', 'Está formado por las partes sobrantes del cuero, lo mismo que los artesanos de León usan para dar forma al calzado, las chamarras y otros productos que pusieron a nuestra ciudad en el mapa mundial.'],
  ['silueta', 'La silueta de la piel', 'Un homenaje a los curtidores que han dado vida a la ciudad de León. Es la piel de nuestra historia y compromiso con la excelencia.'],
  ['ascenso', 'El ascenso', 'Las astas de las T suben desde la base y convergen en el travesaño, como dos caminos separados que gradualmente se encuentran: crecimiento constante, ambición y deseo de alcanzar nuevos desafíos.'],
  ['union', 'Dos T, un club', 'Es un monograma de dos letras T unidas y espejadas: la unión de la tradición y la modernidad, herencia y evolución.']
];
const FRASES = ['¡Qué onda, Curtibrother!', '¡De la tenería a la portería!', '¡Andamos al 200%!', '¡Otra vez, Tanner!', 'Aquí nos curtimos jugando', 'El trabajo todo lo vence'];
const CAPITULOS = [
  ['raices', 'Nuestras raíces'], ['origen', 'La fórmula'], ['valores', 'Nuestro Once Ideal'], ['escudo', 'Nuestro escudo'],
  ['adn', 'Fútbol Curtido'], ['canchas', 'Nuestras canchas'], ['tano', 'Tano el Tanner'], ['lema', 'Una vez Tanner']
];

// La playera del club: rosa con vivos celestes, como la de juego.
const playera = (n) => `<svg class="nh-playera" viewBox="0 0 64 60" aria-hidden="true">
  <path class="nh-pl-tela" d="M22 4 4 13l6 15 7-3v32h30V25l7 3 6-15L42 4c-2 5-6 7-10 7s-8-2-10-7Z"/>
  <path class="nh-pl-franja" d="M17 18h30v9H17z"/>
  <path class="nh-pl-vivo" d="m4 13 6 15 4-1.700L7.700 11.200ZM60 13l-6 15-4-1.700 6.300-15.100ZM22 4c2 5 6 7 10 7s8-2 10-7l-3-1c-1 3-4 5-7 5s-6-2-7-5Z"/>
  <text x="32" y="47" text-anchor="middle">${Number(n)}</text></svg>`;

const balonViejo = `<svg class="nh-balon" viewBox="0 0 100 100" aria-hidden="true">
  <circle class="nh-bl-cuero" cx="50" cy="50" r="48"/>
  <path class="nh-bl-gajo" d="M50 2v26M50 72v26M2 50h26M72 50h26M28 28h44v44H28zM16 16l12 12M84 16 72 28M16 84l12-12M84 84 72 72"/>
  <path class="nh-bl-aguja" d="M38 50h24M42 45v10M47 45v10M52 45v10M57 45v10"/></svg>`;

const fichaOnce = (v) => `<span class="nh-ficha-n" aria-hidden="true">${v.n}</span>
  <h3>${v.nombre}</h3><p class="nh-ficha-frase">${v.frase}</p>
  ${v.cancha ? `<p><b>En la cancha</b>${v.cancha}</p>` : ''}${v.suma ? `<p><b>Lo que se forma</b>${v.suma}</p>` : ''}${v.nota ? `<p>${v.nota}</p>` : ''}`;

export const htmlHistoria = () => `<article class="nh" id="nh">
  <header class="nh-portada">
    <div class="nh-foto nh-portada-foto"></div>
    <div class="nh-portada-txt"><h1>Nuestra historia</h1><p>León, Guanajuato. Cuero, amigos y un balón.</p></div>
    <div class="nh-1850" aria-hidden="true"><span>1</span><span>8</span><span>5</span><span>0</span></div>
    <img class="nh-portada-tano" src="/brand/tano/tano-abrazo.webp" width="1100" height="754" alt="Tano el Tanner, nuestra mascota, con los brazos abiertos" fetchpriority="high">
  </header>

  <section class="nh-cap nh-raices" id="nh-raices">
    <div class="nh-ancho">
      <h2 class="nh-cartel">Cuentan que, por allá de 1850…</h2>
      <div class="nh-relato">
        <p>Un grupo de ingleses llegó a León con historias, costumbres y un juego de pelota. En su camino se encontraron con los curtidores de la ciudad.</p>
        <p>Entre conversaciones, cuero y fútbol, imaginaron un equipo que uniera ambos mundos: <strong>Tannery City, la Ciudad de las Tenerías.</strong></p>
        <p>Dicen que incluso existió un escudo, perdido con el paso de los años. La idea quedó atrás; la pasión por el fútbol siguió viva.</p>
      </div>
    </div>
    <div class="nh-rodada" aria-hidden="true"><i></i>${balonViejo}</div>
    <div class="nh-ancho nh-hoy">
      <p>Generaciones después, esa pasión encontró nuevos capítulos en la familia Chavicos, profundamente ligada al fútbol de León, y se convirtió también en amistad: charlas interminables, experiencias compartidas y personas que creyeron en construir un club propio. Así nació el Tannery City de hoy.</p>
      <p>No olvidamos nuestras raíces, porque nos recuerdan de dónde venimos, y porque esta es una historia de toda la comunidad.</p>
      <blockquote>“El trabajo todo lo vence”<cite>El lema que define a León</cite></blockquote>
    </div>
  </section>

  <section class="nh-cap nh-origen" id="nh-origen">
    <div class="nh-ancho">
      <h2 class="nh-sub">Tomamos una idea de cada lugar y la curtimos en León</h2>
      <ol class="nh-paises">${PAISES.map(([v, p, d]) => `<li data-prende><strong>${v}</strong><span><b>${p}</b>${d}</span></li>`).join('')}</ol>
      <p class="nh-suma">Curtimos futbolistas. Formamos personas.</p>
      <p class="nh-letra-chica">Son influencias narrativas y metodológicas que elegimos como club. No implican afiliación, certificación ni enseñanza recibida de esas instituciones.</p>
    </div>
  </section>

  <section class="nh-cap nh-once" id="nh-valores">
    <div class="nh-ancho">
      <h2 class="nh-cartel">11 nos definen.<br>El 12 nos une.</h2>
      <p class="nh-entrada">Este es nuestro Once Ideal: lo que todo Tanner lleva dentro y fuera de la cancha. Toca una playera.</p>
      <div class="nh-juego">
        <div class="nh-cancha" role="group" aria-label="Alineación del Once Ideal">
          <svg class="nh-lineas" viewBox="0 0 300 360" preserveAspectRatio="none" aria-hidden="true"><path d="M8 8h284v344H8zM8 180h284M80 8v52h140V8M80 352v-52h140v52M115 8v20h70V8M115 352v-20h70v20"/><circle cx="150" cy="180" r="40"/></svg>
          ${ONCE.map((v, i) => `<button type="button" class="nh-jugador" style="left:${v.x}%;top:${v.y}%" data-once="${i}" aria-pressed="${i === 1}">${playera(v.n)}<span>${v.nombre}</span></button>`).join('')}
        </div>
        <div class="nh-ficha" id="nhFicha" aria-live="polite">${fichaOnce(ONCE[1])}</div>
      </div>
    </div>
    <div class="nh-doce"><div class="nh-foto nh-doce-foto"></div><div class="nh-ancho">
      <strong>12</strong><div><h3>La grada</h3><p>Las familias, amistades, afición, barrio y ciudad son nuestro jugador 12: la grada anima, no dirige. Y la pertenencia de ningún niño depende de que su familia pueda asistir a los partidos.</p></div>
    </div></div>
    <p class="nh-trifuerza"><span>Mente</span><span>Cuerpo</span><span>Espíritu</span></p>
  </section>

  <section class="nh-cap nh-escudo" id="nh-escudo" data-parte="corona">
    <div class="nh-ancho">
      <div class="nh-escudo-fijo"><div class="nh-escudo-dibujo" role="img" aria-label="Escudo de Tannery City: dos letras T unidas"><i class="nh-e-base"></i><i class="nh-e-izq"></i><i class="nh-e-der"></i></div></div>
      <div class="nh-partes"><h2 class="nh-sub">Cada parte de nuestro escudo cuenta algo</h2>
        ${PARTES.map(([k, t, d]) => `<div class="nh-parte" data-k="${k}"><h3>${t}</h3><p>${d}</p></div>`).join('')}
        <p class="nh-letra-chica">Este es el escudo que usamos hoy, distinto al que, cuenta la leyenda, se perdió con el paso de los años.</p></div>
    </div>
  </section>

  <section class="nh-cap nh-adn" id="nh-adn">
    <div class="nh-ancho">
      <h2 class="nh-sub">Fútbol Curtido es la forma en que enseñamos a jugar, pensar y resolver</h2>
      <dl>
        <div data-prende><dt>Energía</dt><dd>Para competir con intensidad, sin bajar los brazos.</dd></div>
        <div data-prende><dt>Inteligencia</dt><dd>Para decidir: jugando pensando, no solo corriendo.</dd></div>
        <div data-prende><dt>Libertad</dt><dd>Para resolver con autonomía y creatividad dentro del sistema.</dd></div>
      </dl>
      <p>Se inspira en las mejores academias del mundo y está arraigado en la cultura mexicana y leonesa. El perfil Tanner suma técnica, juego, cuerpo, mentalidad y espíritu.</p>
    </div>
  </section>

  <section class="nh-cap nh-canchas" id="nh-canchas">
    <div class="nh-ancho"><h2 class="nh-cartel">Nuestras canchas tienen nombre</h2>
      <p class="nh-entrada">Siempre en honor a alguien o a algo que representa nuestras raíces. Así la historia del club se sigue contando cada vez que alguien juega en ellas.</p></div>
    <figure class="nh-campo">
      <div class="nh-campo-foto"><img src="/brand/historia/chavicos-dia.webp" width="900" height="506" loading="lazy" alt="Cancha Chavicos Enríquez de día, con su placa en la entrada"></div>
      <figcaption><h3>“Chavicos” Enríquez</h3><p>En honor a Ricardo “Chavicos” Enríquez, por su invaluable contribución al desarrollo y fomento del fútbol en la ciudad de León, Guanajuato.</p><p>Su pasión, entrega, éxitos y legado seguirán inspirando a las futuras generaciones de futbolistas.</p><small>Fundada el 15 de agosto de 2025. Dedicada por Tannery City, Salvador “Chavicos” Enríquez y su familia.</small></figcaption>
    </figure>
    <figure class="nh-campo nh-campo-2">
      <div class="nh-campo-foto"><img src="/brand/historia/lechuguilla-noche.webp" width="900" height="548" loading="lazy" alt="Cancha La Lechuguilla de noche, con las luces encendidas"></div>
      <figcaption><h3>“La Lechuguilla”</h3><p>Homenaje a nuestras raíces, a la identidad del Bajío y al espíritu de nuestra ciudad. Representa origen, barrio, tradición y pertenencia.</p><p>Es un símbolo de quienes trabajan, sueñan y construyen todos los días con humildad, carácter y pasión por el fútbol. Que siga formando jugadores, familias y futuras generaciones que honren a León.</p><small>Fundada el 20 de junio de 2026. Nombrada por Tannery City y su comunidad.</small></figcaption>
    </figure>
  </section>

  <section class="nh-cap nh-tano" id="nh-tano">
    <div class="nh-ancho">
      <div class="nh-tano-txt">
        <h2 class="nh-cartel">Tano el Tanner</h2>
        <p class="nh-entrada">Portero y luchador de León. Su nombre viene de Antonio, en homenaje a Antonio «La Tota» Carbajal.</p>
        <ul class="nh-dia"><li><b>Mañana</b>Va a la tenería</li><li><b>Tarde</b>Juega fútbol</li><li><b>Noche</b>Se sube al ring</li></ul>
      </div>
      <button type="button" class="nh-tano-toca" id="nhTano"><span class="nh-globo" id="nhGlobo" aria-live="polite">${FRASES[0]}</span>
        <img src="/brand/tano/tano-abrazo.webp" width="1100" height="754" loading="lazy" alt="Tano el Tanner"><small>Tócalo para que hable</small></button>
      <ul class="nh-rasgos"><li><b>Juguetón</b>Bromea, baila y canta con la afición.</li><li><b>Valiente</b>Se avienta por cada balón, al 200%.</li><li><b>Compañero</b>Anima a los niños y nunca regaña.</li><li><b>Leonés</b>Cuero, guacamayas y lechuguilla.</li></ul>
    </div>
  </section>

  <section class="nh-cap nh-lema" id="nh-lema">
    <div class="nh-foto nh-lema-foto"></div>
    <div class="nh-ancho">
      <h2 class="nh-cartel">Curtimos campeones del mundo.</h2>
      <p class="nh-siempre">Una vez Tanner, siempre Tanner.</p>
      <p class="nh-city"><span lang="en">To our City, to our Family, to our Tanners.</span><br>Por nuestra ciudad. Por nuestra familia. Por nuestros Tanners.</p>
      <p class="nh-tuya">Heredamos una historia. Ahora te toca escribir la tuya.</p>
      <a class="nh-boton" href="/registro/">Quiero ser Tanner</a>
    </div>
  </section>

  <nav class="nh-hilo" id="nhHilo" aria-label="Capítulos de nuestra historia">
    <div class="nh-lista" id="nhLista" hidden>${CAPITULOS.map(([k, t]) => `<button type="button" data-ir="${k}">${t}</button>`).join('')}</div>
    <i class="nh-hilo-linea"></i><i class="nh-hilo-cosido"></i>
    <button type="button" class="nh-rueda" id="nhRueda" aria-expanded="false" aria-controls="nhLista" aria-label="Ver capítulos"><img src="/brand/tano/tano-cabeza.webp" width="160" height="160" alt=""></button>
    <span class="nh-hilo-cap" id="nhCap" aria-hidden="true"></span>
  </nav>
</article>`;

let corta = null;
export function desmontaHistoria() { corta?.abort(); corta = null; }

export function montaHistoria(slug) {
  desmontaHistoria();
  corta = new AbortController();
  const { signal } = corta, $ = (id) => document.getElementById(id), raiz = $('nh');
  const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const caps = CAPITULOS.map(([k, t]) => ({ k, t, el: $(`nh-${k}`) }));
  const irA = (k, suave) => $(`nh-${k}`)?.scrollIntoView({ behavior: suave && !quieto ? 'smooth' : 'instant' });
  if (!quieto) raiz.classList.add('nh-mueve');

  /* Once Ideal: tocar una playera cambia la ficha. */
  raiz.querySelector('.nh-cancha').addEventListener('click', (e) => {
    const b = e.target.closest('[data-once]'); if (!b) return;
    raiz.querySelectorAll('[data-once]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    $('nhFicha').innerHTML = fichaOnce(ONCE[Number(b.dataset.once)]);
  }, { signal });

  /* Tano habla. */
  let frase = 0;
  $('nhTano').addEventListener('click', () => {
    frase = (frase + 1) % FRASES.length; $('nhGlobo').textContent = FRASES[frase];
    if (!quieto) $('nhTano').querySelector('img').animate([{ transform: 'none' }, { transform: 'translateY(-9%) rotate(-3deg)', offset: .35 }, { transform: 'translateY(0) scale(1.040,.950)', offset: .75 }, { transform: 'none' }], { duration: 480, easing: 'ease-out' });
  }, { signal });

  /* Lista de capítulos: se abre tocando a Tano. */
  const abre = (si) => { $('nhLista').hidden = !si; $('nhRueda').setAttribute('aria-expanded', String(si)); };
  $('nhRueda').addEventListener('click', () => abre($('nhLista').hidden), { signal });
  $('nhLista').addEventListener('click', (e) => { const k = e.target.closest('[data-ir]')?.dataset.ir; if (k) { abre(false); irA(k, true); } }, { signal });
  document.addEventListener('click', (e) => { if (!e.target.closest('#nhHilo')) abre(false); }, { signal });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('nhLista').hidden) { abre(false); $('nhRueda').focus(); } }, { signal });

  /* Todo lo que depende del desplazamiento, en un solo cuadro. */
  const hilo = $('nhHilo'), rueda = $('nhRueda'), cara = rueda.firstElementChild, rodada = raiz.querySelector('.nh-rodada'), balon = rodada.querySelector('svg');
  const escudo = $('nh-escudo'), partes = [...raiz.querySelectorAll('.nh-parte')], prenden = [...raiz.querySelectorAll('[data-prende]')];
  let pedido = 0, reposo = 0, aviso = 0, capAntes = null;
  const pinta = () => {
    pedido = 0; if (signal.aborted) return;
    const alto = innerHeight, ancho = document.documentElement.clientWidth, total = raiz.offsetHeight - alto, y = -raiz.getBoundingClientRect().top;
    const p = Math.min(1, Math.max(0, y / total)), pista = ancho - rueda.offsetWidth - 24, x = pista * p;
    hilo.classList.toggle('nh-visible', y > alto * .6);
    hilo.style.setProperty('--nh-x', `${x}px`);
    // Rueda de verdad: gira lo que avanza. Al soltar el dedo se endereza.
    if (!quieto) {
      cara.style.transition = 'none'; const giro = x / (Math.PI * rueda.offsetWidth) * 360;
      cara.style.transform = `rotate(${giro}deg)`; clearTimeout(reposo);
      reposo = setTimeout(() => { cara.style.transition = 'transform .45s var(--tos-ease)'; cara.style.transform = `rotate(${Math.round(giro / 360) * 360}deg)`; }, 160);
    }
    const actual = caps.findLast((c) => c.el.getBoundingClientRect().top < alto * .5);
    // El nombre sale un momento al cambiar de capítulo y se quita para dejar leer.
    if (actual && actual !== capAntes) { capAntes = actual; $('nhCap').textContent = actual.t; hilo.classList.add('nh-anuncia'); clearTimeout(aviso); aviso = setTimeout(() => hilo.classList.remove('nh-anuncia'), 1800); }
    hilo.classList.toggle('nh-voltea', p > .5);
    raiz.querySelectorAll('[data-ir]').forEach((b) => b.toggleAttribute('aria-current', b.dataset.ir === actual?.k));
    const r = rodada.getBoundingClientRect(), q = Math.min(1, Math.max(0, (alto - r.top) / (alto + r.height))), bx = (ancho + balon.clientWidth) * q - balon.clientWidth;
    rodada.style.setProperty('--nh-bx', `${quieto ? ancho * .5 : bx}px`); if (!quieto) balon.style.rotate = `${bx / (Math.PI * balon.clientWidth) * 360}deg`;
    const parte = partes.findLast((d) => d.getBoundingClientRect().top < alto * (ancho < 860 ? .72 : .5)); if (parte || partes[0]) escudo.dataset.parte = (parte || partes[0]).dataset.k;
    prenden.forEach((d) => d.classList.toggle('nh-prendido', d.getBoundingClientRect().top < alto * .78));
  };
  const pide = () => { pedido ||= requestAnimationFrame(pinta); };
  addEventListener('scroll', pide, { passive: true, signal }); addEventListener('resize', pide, { signal });
  if (slug) {
    // Al entrar las letras la página cambia de alto: se vuelve a acomodar, salvo
    // que la persona ya se esté moviendo.
    irA(slug); let movio = false;
    for (const ev of ['wheel', 'touchstart', 'keydown', 'pointerdown']) addEventListener(ev, () => { movio = true; }, { once: true, passive: true, signal });
    document.fonts?.ready.then(() => { if (!movio && !signal.aborted) irA(slug); });
  }
  pinta();
}
