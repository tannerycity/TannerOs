// Ninguna suite se queda sin correr
//
// Una barrera por archivo, a proposito: ver scripts/barreras/README.md.
//
//
// Dos suites (qa-login-credencial y qa-utileria-baja) se perdieron de CI al
// resolver un conflicto entre dos PRs que tocaban el workflow. Siguieron en el
// repo, dejaron de correr, y CI siguio en verde: exactamente el fallo que esas
// suites existian para impedir.
//
// Y esta barrera se perdio a su vez, al resolver OTRO conflicto sobre este
// mismo archivo dos horas despues. El mecanismo de fondo —que el workflow las
// descubra solo— sobrevivio, asi que las suites siguieron corriendo; lo que
// desaparecio fue el vigilante. Dos veces seguidas por la misma via dice que
// el riesgo real de este archivo es la resolucion de conflictos, no el olvido.
//
// Ahora el workflow las descubre solas y esto vigila la unica grieta que
// queda: que alguien silencie una metiendola a la lista de exclusiones. El
// archivo obliga a escribir el motivo, y este contador obliga a que la lista
// no crezca sin que alguien lo note.
// El workflow tiene que seguir descubriendolas solo. Si alguien vuelve a
// escribir la lista a mano, esto lo caza antes de que se pierda otra.
import fs from 'node:fs';

export default function comprobar() {
  const errors = [];
  const suitesEnDisco = fs.readdirSync('scripts').filter(f => /^qa-.*\.mjs$/.test(f)).sort();
  const listaExclusiones = fs.readFileSync('scripts/qa-suites-excluidas.txt', 'utf8');
  const excluidas = listaExclusiones.split('\n').map(l => l.trim())
    .filter(l => l && !l.startsWith('#'));

  for (const nombre of excluidas) {
    if (!suitesEnDisco.includes(nombre)) errors.push(`Suites: se excluye "${nombre}", que ya no existe`);
  }
  const flujo = fs.readFileSync('.github/workflows/tanneros-qa.yml', 'utf8');
  if (!flujo.includes("find scripts -maxdepth 1 -name 'qa-*.mjs'"))
    errors.push('Suites: el workflow dejo de descubrirlas solo; una suite nueva podria no correr nunca');
  if (!flujo.includes('qa-suites-excluidas.txt'))
    errors.push('Suites: el workflow ya no lee la lista de exclusiones');

  // Sube a 9 por los cinco humos de navegador (asistencia, familias, montos,
  // conciliacion y evaluacion): necesitan Chromium y el job static-qa no lo
  // instala. Cada vez que este numero sube tiene que ser por una suite que SI
  // se corre a mano antes de subir, no por una que dejo de pasar.
  // Sube a 10 por qa-humo-mostrador.mjs: levantar un pedido con la familia
  // enfrente es dinero, y lo que protege —que elegir al Tanner baste y que
  // el jersey se estampe con su nombre— sólo se ve en un navegador.
  // Sube a 11 por qa-humo-catalogo.mjs. Presidencia subio las cuatro fotos de
  // los jerseys, la base las guardo con miniatura y la pantalla siguio
  // enseñando cuatro monitos identicos: la lista nunca leyo la miniatura. Que
  // una foto se vea, que sea la suya y no la del de al lado, y que se firme la
  // miniatura y no el original, no se puede comprobar sin pintar la pagina.
  // Sube a 12 por qa-humo-credencial.mjs. Lo que vigila es que el folio, la
  // escuela y la fecha de nacimiento de un menor NO viajen en la tarjeta que
  // la familia sube a una historia, y que esa tarjeta no se genere siquiera
  // sin permiso de imagen. Esa decision vive en el canvas: no hay forma de
  // comprobarla sin pintar la pagina.
  // Sube a 13 por qa-humo-link-publico.mjs. Es la unica tienda que le habla a
  // alguien SIN cuenta: si ahi algo no se puede tocar, la persona cierra la
  // pestaña y el club nunca se entera. Necesita navegador porque lo que vigila
  // —que el nombre estampado y el id legacy de cada pieza lleguen en la
  // llamada— solo existe despues de tocar la pantalla.
  // Sube a 14 por qa-humo-ficha-foto.mjs. Vigila que el boton de la foto del
  // Tanner diga la verdad: decia "Agregar foto" en los 52 Tanners que SI tienen
  // foto, porque la etiqueta se escribia dentro del span del icono. Necesita
  // navegador porque lo que se prueba es lo que una persona LEE en el boton.
  // Sube a 15 por qa-humo-posicion.mjs. Cambiarle la posicion a un Tanner le
  // BORRABA la posicion: el rail vivia dentro de un <label> y el reenvio del
  // click caia en el chip vacio. Necesita navegador porque el segundo click lo
  // genera el navegador, no el codigo — leyendo el JS no se ve.
  // Sube a 16 por qa-humo-fechas-ingreso.mjs. Vigila que solo Presidencia
  // pueda mover las dos fechas de ingreso, que la ficha diga quien las movio y
  // que un reingreso no toque la fecha. Lo que prueba es lo que la pantalla
  // HABILITA y ENSEÑA, asi que necesita pintarla.
  // Sube a 17 por qa-humo-taquilla-tienda.mjs. Vigila que el anticipo de un
  // uniforme se cobre LIGADO a su pedido, con quién de Tannery lo recibió y
  // sin pasarse del saldo. Antes se cobraba como "Otro ingreso · Uniforme" y
  // el pedido nunca se enteraba; eso sólo se ve tocando la pantalla.
  // Sube a 18 por qa-humo-estacionamiento.mjs. Vigila que dar un gafete sean
  // 3 toques, que alta, cobro y entrega viajen en un solo movimiento con
  // método, quién cobró y llave, y que "sin costo" exija motivo. Contar
  // toques sólo se puede tocando la pantalla.
  // Sube a 19 por qa-humo-mensajes.mjs. Vigila los chats internos: que lo
  // nuevo se vea, que reintentar no duplique (misma llave), las palomitas, el
  // "visto por" y que un mensaje con HTML no se ejecute. Todo eso es pintura.
  // Sube a 20 por qa-humo-inicio-cumple-fab.mjs. Vigila la franja de
  // cumpleaños bajo el saludo y el botón flotante: qué acciones ve cada rol,
  // que abra y cierre, y que el menú quepa en el teléfono. Es pintura.
  // Sube a 21 por qa-humo-historial-pagos.mjs. Vigila la sección Pagos de la
  // ficha (y que al profe no le salga), y el buscador de estado de cuenta en
  // Finanzas. Es pintura sobre el RPC de estado de cuenta.
  // Sube a 22 por qa-humo-ajustes-presidencia.mjs. Vigila que Presidencia
  // ajuste, agregue cargos, corrija pagos y aplique saldo a favor desde el
  // estado de cuenta, con motivo y la misma llave al reintentar. Es pintura.
  // Sube a 23 por qa-humo-ficha-tanner.mjs. Vigila el rediseño de la ficha:
  // carta al tocar la foto, beca visible, adeudo por meses, pestañas por rol,
  // familia, documentos e historia. Es pintura.
  // Sube a 24 por qa-humo-terminar-patrocinio.mjs. Vigila el botón "Terminar
  // patrocinio": aviso a la familia, motivo y que llame a la función correcta.
  // Es pintura sobre v2_end_sponsor_funding.
  // Sube a 25 por qa-humo-fichajes-olvidados.mjs. Vigila la tarjeta y la
  // etiqueta de prospectos olvidados en Fichajes y el botón flotante de
  // Operaciones. Es pintura sobre v2_stale_prospects.
  // Sube a 26 por qa-humo-asistencia-fotos.mjs. Vigila que al tomar lista se
  // vean las caras con miniatura y que nunca se firme la foto original
  // (egress). Es pintura sobre v2_attendance_roster_thumbs.
  // Sube a 27 por qa-humo-numeros.mjs. Vigila la hoja de números libres en
  // Levantar pedido y Fichar, y que el número se guarde en el expediente sólo
  // cuando el Tanner no tenía. Es pintura sobre v2_jersey_board.
  // Sube a 28 por qa-humo-pedidos-por-revisar.mjs. Vigila que el link de la
  // tienda diga cómo pagar y que Pedidos avise y confirme por WhatsApp. Es
  // pintura sobre v2_orders_to_review y v2_public_payment_info.
  // Sube a 29 por qa-humo-utileria.mjs. Vigila la Utilería rediseñada (qué
  // tenemos, quién lo tiene, reportes; entregar en tres toques) y que ajustar
  // la cantidad no borre la foto. Es pintura sobre v2_equipment_*.
  // Sube a 30 por qa-humo-asistencia-lista.mjs. Vigila pasar lista en tres
  // toques: todos presentes de entrada, tocar a los que faltaron, opciones
  // con toque largo y mis categorías primero. Es pintura sobre v2_attendance_*.
  // Sube a 31 por qa-humo-becas.mjs. Vigila el portal de becados: que sólo
  // lo abran Presidencia y Dirección, el orden de lo que hay que atender y
  // el mensaje a la familia. Es pintura sobre v2_scholarship_portal.
  // Sube a 32 por qa-humo-partidos.mjs. Vigila capturar un partido en pocos
  // toques: convocados, quién jugó, goles con asistencia y estadísticas. Es
  // pintura sobre v2_match_board, v2_match_sheet y v2_save_match_sheet.
  // Sube a 33 por qa-humo-portal.mjs. Vigila el portal de la plataforma:
  // que sólo lo abra el admin, el tablero de clubes y el alta en cinco pasos
  // con mensaje de bienvenida. Es pintura sobre v2_platform_board y
  // v2_provision_club.
  // Sube a 34 por qa-humo-ligas-por-club.mjs. Vigila que registro, tienda,
  // Centro Tanner y privacidad pregunten por el club de la liga (?club=) y
  // que los QR viejos sigan en Tannery. Es pintura sobre v2_public_context.
  // Sube a 35 por qa-humo-importar.mjs. Vigila importar jugadores desde
  // Excel: columnas detectadas, revisión sin guardar e importar las mismas
  // filas. Es pintura sobre v2_import_players.
  // Sube a 36 por qa-humo-primeros-pasos.mjs. Vigila los primeros pasos
  // del dueño (en orden, el siguiente resaltado, liga de registro) y los
  // datos para cobrar con la CLABE validada. Es pintura sobre
  // v2_onboarding_readiness y v2_update_payment_info.
  // Sube a 37 por qa-humo-fichajes-origen.mjs. Vigila Fichajes con los más
  // recientes arriba, filtros que no se salen a 390px y "¿Cómo nos
  // conocieron?" (quién recomienda). Es pintura sobre v2_prospects.
  // Sube a 38 por qa-humo-formacion.mjs. Vigila Formación: la próxima semana
  // del Formador (resumen, 3 recomendadas, no hay lista sin tarea), la Semana
  // Tanner de Dirección (Baby con sus mundos) y el Banco. Es pintura sobre
  // v2_my_planning, v2_direction_week y v2_formation_catalog.
  // Sube a 42 por qa-humo-tienda-tablero.mjs: la Tienda en tres toques
  // (jugador, piezas con manga y número por confirmar en la fila).
  // Sube a 43 por qa-humo-staff.mjs: el organigrama, la ficha y quién ve qué.
  // Sube a 44 por qa-humo-pulso.mjs: el pulso de la campana (v2_chat_pulse),
  // un solo poller por sesión, respuestas tardías descartadas y reconexión.
  // Sube a 45 por qa-humo-encuesta.mjs: la encuesta pública de experiencia
  // (quién contesta, calificaciones, NPS, contacto con consentimiento).
  // Sube a 46 por qa-humo-invitaciones.mjs: invitar familias por WhatsApp,
  // entrar con el teléfono y la liga de invitación del portal.
  // Sube a 47 por qa-humo-buscador-acciones.mjs: buscador v2 (errores de dedo,
  // T10, +52, acciones, recientes) y botón flotante por pantalla.
  // Sube a 48 por qa-humo-calendario.mjs: la cara del cumpleañero a la vista
  // y tocar un día para agregar con la fecha puesta.
  // Sube a 49 por qa-humo-entrada.mjs: la entrada en iPhone, sin niebla gris
  // en la franja de la hora y con aire bajo ella.
  // Sube a 50 por qa-humo-costos.mjs: /costos público, calculadora de 1 a 3
  // hijos, copiar la cotización y WhatsApp, en celular.
  // Sube a 51 por qa-humo-costos-editor.mjs: Club › Costos públicos
  // (categorías, opciones por días, precio por clase y paquetes).
  // Sube a 52 por qa-humo-cobro-desglose.mjs: un solo cobro con varios
  // conceptos y dos métodos, desde el estado de cuenta y desde Taquilla.
  // Sube a 53 por qa-humo-acuerdos.mjs: acuerdos de pago, seguimiento y
  // mensajes de WhatsApp dentro del estado de cuenta.
  // Sube a 54 por qa-humo-pedido-cobro-unico.mjs: el pedido de Tienda se
  // cobra con la misma hoja de Taquilla.
  // Sube a 55 por qa-humo-menu-secciones.mjs: el menú por secciones y sus
  // pestañas, montando el shell real.
  // Sube a 56 por qa-humo-pedido-con-motivo.mjs: un pedido pagado se cambia
  // con motivo y se corrige con bitácora.
  // Sube a 57 por qa-humo-pedido-etapas.mjs: el pedido por etapas, el corte
  // del viernes con su PDF, Ya llegó y regresar un paso.
  // Sube a 58 por qa-humo-ideas.mjs: el banco de ideas (columnas,
  // agregar rápido, hoja, arrastrar y archivar).
  // Sube a 59 por qa-humo-activo-foto.mjs: el Activo Tanner con foto desde el
  // alta, comprimida y ligada al activo.
  // Sube a 60 por qa-humo-patrocinios-hoy.mjs: Patrocinios en dos minutos
  // (marcador, Hoy toca, tablero por marca y palomear desde la ficha).
  // Sube a 61 por qa-humo-pedido-detalle.mjs: el detalle del pedido estilo
  // Apple (qué falta arriba, WhatsApp al proveedor, No está pagado).
  // Sube a 62 por qa-humo-codigos.mjs: nombre y número con cargo, el código
  // desde la liga del embajador, su liga de ventas y la pestaña Códigos.
  // Sube a 63 por qa-humo-visoria.mjs: la visoría (portada con cupo, tres
  // pasos con foto y firma, pase, tablero del staff y lo que ve un visor).
  // Sube a 64 por qa-humo-visoria-expediente.mjs: el PDF del consentimiento
  // (texto íntegro, decisiones, hora, huellas y firma; nunca la salud).
  // Sube a 65 por qa-humo-tienda-recibo.mjs: el recibo Tanner (imagen PNG,
  // WhatsApp a uno mismo y Mis pedidos que se reabre tras recargar).
  // Sube a 66 por qa-humo-medicion.mjs: Meta y GA4 sólo con permiso, retirar
  // lo apaga, sin datos personales, staff sin Meta y el rol Tanner fuera.
  // Sube a 67 por qa-humo-pedidos-todos.mjs: Todos y Por paso a un toque,
  // una lista agrupada por paso, atrasados y cancelados aparte.
  // Sube a 68 por qa-humo-banner-www.mjs: banner de cookies de www (denied al
  // inicio, mismo peso, enlace Cookies, revocar borra _ga).
  // Sube a 69 por qa-humo-metricas.mjs: Métricas de marketing (recomendaciones,
  // embudo, sin ceros inventados, Zul sin lo cobrado, 390 px).
  // Sube a 70 por qa-humo-por-pedir.mjs: confirmado con la familia (en el grupo
  // o en persona), Por pedir pagado o no y el PDF borrador antes de mandar.
  // Sube a 71 por qa-humo-paquetes.mjs: porteros, precios desde enero y
  // asignar paquetes (los que cambian de monto sólo si se marcan).
  // Sube a 72 por qa-humo-entrada-sesion.mjs: con la sesion abierta, quien llega de
  // fuera ve las puertas y entra al vestidor en un toque.
  // Sube a 73 por qa-humo-busquedas-recientes.mjs: cada buscador recuerda lo
  // último que se buscó (por persona) y "Salir" lo borra.
  // Sube a 74 por qa-humo-mi-semana.mjs: la barra de cada rol, el tablero del
  // equipo con destacados y el aviso fijo de Mensajes.
  // Sube a 75 por qa-humo-usuarios-fab.mjs: el "+" de Usuarios ofrece primero
  // "Agregar nuevo usuario" y el usuario sugerido no se rellena al borrarlo.
  // Sube a 76 por qa-humo-vendor.mjs (11/11/2026): prueba en Chromium que las
  // librerías de /vendor/ cargan sin CDN. Es de navegador: la corre navegador-qa.
  // Sube a 77 por qa-humo-registro-hermano.mjs (19/11/2026): "Registrar a otro
  // hijo" llena el formulario real en Chromium. Es de navegador: la corre navegador-qa.
  // Sube a 78 por qa-humo-sin-senal.mjs (19/11/2026): sin señal, el inicio
  // guardado sale con sus estilos e imágenes (service worker real, en Chromium).
  // Sube a 79 por qa-humo-jugadores-lista.mjs (19/11/2026): lista estilo
  // Contactos y deslizar para Cobrar/WhatsApp, en Chromium.
  // Sube a 80 por qa-humo-cotizador-mensual.mjs (24/11/2026): cotizar por mes
  // con paquete, IVA y hoja carta, en Chromium. Es de navegador: la corre navegador-qa.
  // Sube a 81 por qa-humo-live.mjs (23/11/2026, mezclada el 25/11): Tanner LIVE
  // en Chromium (sin autoplay, señal de prueba nunca "En vivo", reglas, 390 px).
  // Sube a 82 por qa-humo-egresos-beneficiarios.mjs (25/11/2026): escoger a quién
  // se le pagó y las gráficas del dinero, en Chromium. La corre navegador-qa.
  // Sube a 83 por qa-humo-gestos.mjs (25/11/2026): jalar para actualizar con
  // toques de dedo reales y el selector deslizante, en Chromium. La corre navegador-qa.
  // Sube a 84 por qa-humo-login-telefono.mjs (30/11/2026): el staff entra con su
  // teléfono en la entrada real, en Chromium. La corre navegador-qa.
  // Sube a 85 por qa-humo-credencial-verifica.mjs (01/12/2026): la página que abre
  // el QR de la Credencial Tanner, en Chromium. La corre navegador-qa.
  // Sube a 86 por qa-humo-pagar.mjs (08/12/2026): la liga de pago sin cuenta
  // (/pagar/) y su recibo, en Chromium. La corre navegador-qa.
  // Sube a 87 por qa-humo-uniformes-admin.mjs (13/12/2026): quién tiene uniforme
  // (sí o no) en Jugadores, en Chromium. La corre navegador-qa.
  // Sube a 88 por qa-humo-marca-unica.mjs (14/12/2026): los 4 colores de marca
  // del club llegan a --ink, --tos-ink y --tc-navy; necesita Chromium.
  // Sube a 89 por qa-humo-caseta.mjs (16/12/2026): la Caseta en vivo sin cuenta
  // (/caseta/), placa → verde, amarillo o rojo, en Chromium. La corre navegador-qa.
  // Sube a 93 por Fichajes y Visorias (21/12/2026): qa-humo-fichajes-rediseno,
  // qa-humo-scouting-rediseno, qa-humo-visoria-siguiente y qa-humo-visorias-
  // rediseno abren Chromium; entraron sin anotarse y static-qa quedó en rojo
  // en main. Las corre navegador-qa.
  // Sube a 94 por qa-humo-fichaje-paquete.mjs (21/12/2026): fichar eligiendo
  // paquete del tarifario y la beca con mínimo, en Chromium. La corre navegador-qa.
  // Sube a 95 por qa-humo-cumple-staff.mjs (21/12/2026): el cumpleaños del
  // staff tecleado tecla por tecla y sus fronteras, en Chromium. La corre navegador-qa.
  // Sube a 96 por qa-humo-cuenta-tanner.mjs (22/12/2026): pestañas del Tanner y
  // Hacer corte, en Chromium. La corre navegador-qa.
  // Sube a 97 por qa-humo-preventas.mjs (22/12/2026): lanzar preventa y el
  // portal de familias, en Chromium. La corre navegador-qa.
  // Baja a 94 (23/12/2026): una sola ficha del Tanner. Se retiran las cinco de la
  // ficha vieja (ficha-tanner, ficha-foto, fechas-ingreso, posicion y terminar-
  // patrocinio); lo que vigilaban lo revisan qa-humo-perfil-tanner.mjs y
  // qa-humo-una-ficha.mjs, en Chromium. Las corre navegador-qa.
  // Sube a 95 por qa-humo-mes-condonar.mjs (23/12/2026): tocar un mes, ver
  // cuándo se pagó, Condonar y Mover pago, en Chromium. La corre navegador-qa.
  // Sube a 96 por qa-humo-familia.mjs (23/12/2026): el paquete familiar en la
  // ficha (armar, repartir, cobrar a la familia, deshacer) se prueba en navegador.
  // Sube a 97 por qa-humo-fecha-nacimiento.mjs (23/12/2026): las tres listas de
  // la fecha de nacimiento, en Chromium. La corre navegador-qa.
  // Sube a 98 por qa-humo-pagos-y-fotos.mjs (24/12/2026): qué fue cada pago y la
  // foto en grande, en Chromium. La corre navegador-qa.
  // Sube a 100 por qa-humo-nino-nuevo.mjs (24/12/2026): cualquier profe apunta
  // al niño que llega a la cancha, en Chromium. La corre navegador-qa.
  // Sube a 101 por qa-humo-home.mjs: que Home enseñe al papá solo lo de sus
  // hijos y que el conteo no lleve datos de personas se ve pintando la pagina.
  // La corre navegador-qa.
  // Sube a 102 por qa-humo-caja-taquilla.mjs (26/12/2026): la Caja de Taquilla por
  // método, buscador y conteo, en Chromium. La corre navegador-qa.
  // Sube a 103 por qa-humo-home-ligero.mjs (26/12/2026): que Home no le baje el
  // vestidor a un papá y que el staff entre aunque toque antes de tiempo, en
  // Chromium. La corre navegador-qa.
  // Sube a 104 por qa-humo-permisos-guardados.mjs (26/12/2026): que nadie herede
  // los permisos de otra cuenta, en Chromium. La corre navegador-qa.
  // Sube a 105 por qa-humo-inicio-por-partes.mjs (26/12/2026): necesita navegador;
  // corre en navegador-qa.
  // Sube a 107 por qa-humo-rendimiento.mjs y qa-humo-calidad.mjs (26/12/2026):
  // necesitan navegador; corren en navegador-qa.
  // Sube a 108 por qa-humo-familias-por-partes.mjs (26/12/2026): igual.
  // Sube a 109 por qa-humo-taquilla-no-se-traba.mjs (26/12/2026): igual.
  // Sube a 111 por qa-humo-tarjeta.mjs (28/12/2026): la Tarjeta Familia y
  // Beneficios en Chromium. La corre navegador-qa.
  // Sube a 112 por qa-humo-agenda-publica.mjs (28/12/2026): el Tanner Calendar
  // público (Mes · Semana · Lista y filtros) en Chromium. La corre navegador-qa.
  // Sube a 113 por qa-humo-voz.mjs (29/12/2026): La Voz Tanner completa, la
  // familia y el club, en Chromium. La corre navegador-qa.
  // Sube a 114 por qa-humo-planificacion.mjs (29/12/2026): Planificación
  // anual (Año, Próximos, Pendientes, carga múltiple y año siguiente) en
  // celular y compu. La corre navegador-qa.
  // Sube a 115 por qa-humo-pretemporada.mjs (30/12/2026): la Pretemporada en el
  // Inicio (tarjeta del dueño y entrada directa del club nuevo) en Chromium.
  // La corre navegador-qa.
  // Sube a 116 por qa-humo-ayuda.mjs (30/12/2026): el Centro de ayuda
  // (Empieza, por puesto, por módulo y buscador) en Chromium. La corre navegador-qa.
  // Sube a 117 por qa-humo-dinero-hoy.mjs (30/12/2026): "Hoy hay" en Dinero
  // necesita Chromium; la corre navegador-qa.
  // Sube a 118 por qa-humo-precios.mjs (31/12/2026): la página de precios
  // (planes, extras, sedes y calculadora) en Chromium. La corre navegador-qa.
  // Sube a 119 por qa-humo-contabilidad.mjs (31/12/2026): Contabilidad estilo
  // app (el mes, hojas paso a paso) en Chromium. La corre navegador-qa.
  // 120 (31/12/2026): qa-humo-crear-club, el registro de clubes en el navegador.
  // 121 (31/12/2026): qa-humo-mejorar-plan, la hoja Mejorar plan y la bandeja del panel.
  const MAX_EXCLUIDAS = 121;
  if (excluidas.length > MAX_EXCLUIDAS)
    errors.push(`Suites: hay ${excluidas.length} excluidas y el tope son ${MAX_EXCLUIDAS}. `
      + 'Excluir una suite es ocultarla: arregla lo que falla o sube el tope a proposito.');

  // Desde el 08/10/2026 las suites de navegador SI corren en CI, en el job
  // navegador-qa, que corre toda suite que importe playwright-core. Excluirlas
  // de static-qa ya no las oculta. Lo que esta barrera vigila ahora es que
  // ninguna excluida se quede sin correr en ningun lado: o abre navegador (y
  // la corre navegador-qa), o es una de las dos excepciones anotadas.
  if (!flujo.includes('navegador-qa:') || !flujo.includes(`grep -l "from 'playwright-core'" scripts/qa-*.mjs`))
    errors.push('Suites: el job navegador-qa dejo de descubrir solo las suites de navegador');
  const SIN_NAVEGADOR = {
    'qa-centro-tanner.mjs': 'corre en live-smoke, contra produccion',
    'qa-product-ui.mjs': 'deuda preexistente anotada en qa-suites-excluidas.txt',
  };
  for (const nombre of excluidas) {
    if (SIN_NAVEGADOR[nombre]) continue;
    const codigo = fs.existsSync(`scripts/${nombre}`) ? fs.readFileSync(`scripts/${nombre}`, 'utf8') : '';
    if (!codigo.includes("from 'playwright-core'"))
      errors.push(`Suites: "${nombre}" esta excluida de static-qa pero no abre navegador, asi que no la corre navegador-qa: no corre en ningun lado`);
    if (codigo.includes('/opt/pw-browsers') && !codigo.includes('process.env.CHROME_PATH'))
      errors.push(`Suites: "${nombre}" tiene escrito el Chromium de una maquina; usa process.env.CHROME_PATH para que corra en CI`);
    if (/['"]\/home\/user\//.test(codigo))
      errors.push(`Suites: "${nombre}" tiene escrita la carpeta de una maquina; calcula la raiz desde import.meta.url`);
  }
  return errors;
}
