-- La Voz Tanner: banco institucional (90 preguntas). Mismo contenido que
-- scripts/voz/banco.mjs, en corto: codigo~nivel~bloque~tipo~texto~opciones~lo demas.
-- Las opciones van valor=texto; @nombre es una escala que se repite.
with escala(k, o) as (values
  ('@cal', '1=Muy mala|2=Mala|3=Regular|4=Buena|5=Excelente'),
  ('@sat', '1=Muy insatisfecho|2=Insatisfecho|3=Neutral|4=Satisfecho|5=Muy satisfecho'),
  ('@frec', 'siempre=Siempre|casi_siempre=Casi siempre|a_veces=A veces|casi_nunca=Casi nunca|nunca=Nunca'),
  ('@def', 'def_si=Definitivamente sí|prob_si=Probablemente sí|no_seguro=No estoy seguro|prob_no=Probablemente no|def_no=Definitivamente no'),
  ('@pre', 'muy_barato=Muy barato|barato=Barato|justo=Justo|caro=Caro|muy_caro=Muy caro'),
  ('@con', 'si=Lo conozco|parcial=Lo conozco parcialmente|no=No lo conozco'),
  ('@hora', '16:00=4:00 p. m.|16:30=4:30 p. m.|17:00=5:00 p. m.|17:30=5:30 p. m.|18:00=6:00 p. m.')
), linea as (select string_to_array(l, '~') f, n from regexp_split_to_table($banco$CORE-01~core~A~categoria~¿En qué categoría participa tu Tanner?~~{"nota":"Si tienes más de un hijo en el club, elige a uno y contesta pensando en él o ella. No te pedimos su nombre."}
CORE-02~core~A~colonia~¿En qué colonia vives?~no_encontrada=No encuentro mi colonia|pnr=Prefiero no responder~{"na":["no_encontrada","pnr"],"nota":"Sólo la colonia. No pedimos calle ni número."}
CORE-03~core~A~una~¿Cómo conociste Tannery City?~instagram=Instagram|facebook=Facebook|tiktok=TikTok|google=Google|recomendacion=Recomendación de familiares o amigos|escuela=Recomendación escolar|instalaciones=Conocí las instalaciones|evento=Evento deportivo|otro=Otro~{"nota":"Elige el principal."}
CORE-04~core~B~una~¿Tu Tanner se emociona cuando sabe que tiene entrenamiento?~@frec~{}
CORE-05~core~B~una~¿Cómo suele regresar tu Tanner después de entrenar?~5=Muy feliz|4=Contento|3=Neutral|2=Desanimado|1=Muy desanimado|no_se=No sé~{"na":["no_se"]}
CORE-06~core~B~una~¿Qué cambios has observado en tu Tanner durante esta temporada?~5=Ha mejorado mucho|4=Ha mejorado un poco|3=Sigue igual|2=Ha empeorado un poco|1=Ha empeorado mucho|no_se=No tengo información suficiente~{"na":["no_se"]}
CORE-07~core~B~una~¿Tu Tanner ha hecho amigos dentro del club?~buenas=Ha formado buenas amistades|algunos=Tiene algunos amigos|integrando=Todavía está integrándose|le_cuesta=Le cuesta integrarse|no_se=No sé~{"na":["no_se"]}
CORE-08~core~C~una~¿Cómo calificas la calidad de nuestros entrenamientos?~@cal~{}
CORE-09~core~C~una~¿Cómo calificas el desempeño del entrenador principal de tu Tanner?~@cal|no_se=No tengo información suficiente~{"na":["no_se"]}
CORE-10~core~C~una~¿Qué tanta confianza tienes en el personal que trabaja con tu Tanner?~1=Ninguna|2=Poca|3=Moderada|4=Mucha|5=Total~{}
CORE-11~core~C~una~¿Consideras que tu Tanner recibe un trato respetuoso dentro del club?~@frec|no_se=No sé~{"na":["no_se"],"alerta":["casi_nunca","nunca"]}
CORE-12~core~C~una~¿Consideras que tu Tanner se siente seguro durante sus entrenamientos?~@frec|no_se=No sé~{"na":["no_se"],"alerta":["a_veces","casi_nunca","nunca"]}
CORE-13~core~C~una~¿Qué experiencia deportiva buscas para tu Tanner?~entrenar=Únicamente entrenar|ocasional=Entrenar y competir ocasionalmente|regular=Entrenar y competir regularmente|alto=Buscar una formación orientada al alto rendimiento|no_seguro=Todavía no estoy seguro~{"nota":"Es lo que tú prefieres, no una evaluación de tu Tanner."}
CORE-14~core~D~una~¿Cómo calificas las condiciones de la cancha donde entrena tu Tanner?~@cal~{}
CORE-15~core~D~una~¿Cómo calificas la limpieza de nuestras instalaciones?~@cal~{}
CORE-16~core~D~una~¿Cómo consideras el precio de nuestra mensualidad?~@pre|pnr=Prefiero no responder~{"na":["pnr"]}
CORE-17~core~D~una~¿Cómo calificas la relación entre lo que pagas y lo que recibes?~@cal~{}
CORE-18~core~E~una~¿Qué tan satisfecho estás con el horario actual de entrenamiento de tu categoría?~@sat~{}
CORE-19~core~E~una~¿Con qué frecuencia comienzan los entrenamientos a la hora establecida?~@frec~{}
CORE-20~core~E~varias~¿En qué horarios podrías asistir regularmente?~@hora|ninguno=Ninguno de estos horarios~{"solas":["ninguno"]}
CORE-21~core~E~una~Si Tannery City trasladara sus entrenamientos a la zona de Panorama, ¿continuarías con nosotros?~@def~{"nota":"Es una alternativa en evaluación. No hay ningún cambio de sede confirmado."}
CORE-22~core~F~una~¿Qué tan clara te parece la información que compartimos?~1=Muy confusa|2=Confusa|3=Regular|4=Clara|5=Muy clara~{}
CORE-23~core~F~una~¿Cómo calificas la atención que recibes de Tannery City?~@cal~{}
CORE-24~core~F~una~¿Sientes que Tannery City escucha tus opiniones y necesidades?~nunca=Nunca|casi_nunca=Casi nunca|a_veces=A veces|casi_siempre=Casi siempre|siempre=Siempre~{}
CORE-25~core~F~una~¿Qué tan cercano sientes a Tannery City contigo y tu familia?~1=Muy distante|2=Distante|3=Neutral|4=Cercano|5=Muy cercano~{}
CORE-26~core~F~una~¿En qué medida sientes que tú y tu familia forman parte de Tannery City?~1=Nada|2=Poco|3=Moderadamente|4=Mucho|5=Totalmente~{}
CORE-27~core~G~una~¿Tu Tanner cuenta actualmente con seguro de gastos médicos o algún servicio de cobertura médica?~privado=Seguro privado|publico=IMSS o ISSSTE|ambos=Ambos|otra=Otra cobertura médica|ninguna=Ninguna cobertura|no_se=No sé|pnr=Prefiero no responder~{"na":["no_se","pnr"]}
CORE-28~core~H~una~¿Qué tan satisfecho estás con tu experiencia general en Tannery City?~@sat~{}
CORE-29~core~H~una~¿Planeas continuar con nosotros la siguiente temporada?~@def~{}
CORE-30~core~H~nps~¿Qué tan probable es que recomiendes Tannery City a un amigo o familiar?~0=0|1=1|2=2|3=3|4=4|5=5|6=6|7=7|8=8|9=9|10=10~{"extremos":["Nada probable","Totalmente probable"]}
L-03~extra~X-CRE~varias~¿Qué factores podrían dificultar tu continuidad?~mensualidad=Mensualidad|economia=Situación económica|ubicacion=Ubicación|horarios=Horarios|entrenadores=Entrenadores|motivacion=Motivación del Tanner|oportunidades=Oportunidades deportivas|otras_act=Otras actividades|residencia=Cambio de residencia|academia=Otra academia|otro=Otro~{"prioridad":10,"si":{"todas":[{"q":"CORE-29","en":["no_seguro","prob_no","def_no"]}]}}
F-04~extra~X-UBI~una~¿Cuál sería el principal factor para aceptar o rechazar un cambio de sede?~cercania=Cercanía|distancia=Distancia|trafico=Tráfico|escuela=Escuela|trabajo=Trabajo|instalaciones=Instalaciones|otro=Otro~{"prioridad":20,"si":{"todas":[{"q":"CORE-21","en":["no_seguro","prob_no","def_no"]}]}}
G-03~extra~X-ATE~una~¿Has comunicado alguna duda, problema o inconformidad durante esta temporada?~si=Sí|no=No~{"prioridad":30}
G-04~extra~X-ATE~una~¿Tu solicitud fue resuelta?~completa=Completamente|parcial=Parcialmente|no=No fue resuelta|proceso=Continúa en proceso~{"prioridad":31,"si":{"todas":[{"q":"G-03","en":["si"]}]}}
G-05~extra~X-ATE~una~¿Qué tan fácil fue gestionar tu solicitud?~5=Muy fácil|4=Fácil|3=Neutral|2=Difícil|1=Muy difícil~{"prioridad":32,"si":{"todas":[{"q":"G-03","en":["si"]}]}}
C-01~extra~X-COM~una~¿Participarías en dos copas adicionales por semestre, con un costo de $500 a $1,000 por jugador en cada copa?~ambas=En ambas|una=Sólo en una|depende=Depende de las fechas y condiciones|ninguna=En ninguna~{"prioridad":40,"si":{"todas":[{"q":"CORE-13","en":["ocasional","regular","alto"]}]},"nota":"No incluye transporte, hospedaje ni alimentos. Tu respuesta no es un compromiso de pago."}
C-02~extra~X-COM~una~¿Cuánto estarías dispuesto a invertir por jugador en una copa especial en junio de 2027?~m500=Menos de $500|500=$500 a $999|1000=$1,000 a $1,499|1500=$1,500 a $1,999|2000=$2,000 o más|no=No participaría~{"prioridad":41,"si":{"todas":[{"q":"CORE-13","en":["ocasional","regular","alto"]}]},"nota":"No incluye transporte, hospedaje ni alimentos. Tu respuesta no es un compromiso de pago."}
C-03~extra~X-COM~una~¿Estarías dispuesto a viajar fuera de León para participar en competencias?~si=Sí|depende=Depende del costo y destino|no=No~{"prioridad":42,"si":{"todas":[{"q":"CORE-13","en":["ocasional","regular","alto"]}]}}
C-04~extra~X-COM~varias~¿Qué destinos considerarías?~guanajuato=Guanajuato|bajio=Bajío|nacional=Nacional|internacional=Internacional~{"prioridad":43,"si":{"todas":[{"q":"CORE-13","en":["ocasional","regular","alto"]},{"q":"C-03","en":["si","depende"]}]}}
C-05~extra~X-COM~una~¿Con cuánta anticipación necesitas conocer los costos de una competencia?~1=Un mes|2=Dos meses|3=Tres meses|6=Seis meses~{"prioridad":44,"si":{"todas":[{"q":"CORE-13","en":["ocasional","regular","alto"]},{"q":"C-03","en":["si","depende"]}]}}
A-01~insight~X-ADQ~una~¿Cuánto tiempo llevas en Tannery City?~m3=Menos de 3 meses|3a6=3 a 6 meses|6a12=6 a 12 meses|m12=Más de un año~{}
A-02~insight~X-ADQ~una~¿Cuál fue el principal motivo por el que nos elegiste?~precio=Precio|ubicacion=Ubicación|metodologia=Metodología|entrenadores=Entrenadores|instalaciones=Instalaciones|recomendacion=Recomendación|identidad=Identidad|otro=Otro~{}
A-03~insight~X-ADQ~varias~¿Qué consideras que nos diferencia de otras academias?~metodologia=Metodología|entrenadores=Entrenadores|instalaciones=Instalaciones|comunidad=Comunidad|imagen=Imagen|precio=Precio|tecnologia=Tecnología|valores=Valores|oportunidades=Oportunidades deportivas|ninguna=Ninguna diferencia|na=No conozco otras academias~{"solas":["ninguna","na"],"na":["na"]}
B-01~insight~X-TAN~varias~¿En qué aspectos has observado mejoras?~habilidades=Habilidades futbolísticas|fisico=Condición física|confianza=Confianza|concentracion=Concentración|disciplina=Disciplina|respeto=Respeto|equipo=Trabajo en equipo|frustracion=Manejo de frustración|amor=Amor por el fútbol|ninguno=Ninguno~{"solas":["ninguno"]}
B-02~insight~X-TAN~una~¿Tu Tanner habla de Tannery City fuera de los entrenamientos?~frecuente=Frecuentemente|a_veces=A veces|rara_vez=Rara vez|nunca=Nunca~{}
B-03~insight~X-TAN~una~¿Consideras que tu Tanner recibe suficiente atención individual durante los entrenamientos?~1=1 · Nada suficiente|2=2|3=3|4=4|5=5 · Totalmente suficiente~{}
B-04~insight~X-TAN~varias~¿En qué aspectos podrían mejorar nuestros entrenadores?~puntualidad=Puntualidad|preparacion=Preparación|ensenanza=Enseñanza|comunicacion=Comunicación|individual=Atención individual|trato=Trato|profesionalismo=Profesionalismo|ninguno=Ninguno~{"solas":["ninguno"]}
D-01~insight~X-INS~una~¿Cómo calificas los baños?~@cal|na=No aplica~{"na":["na"]}
D-02~insight~X-INS~una~¿Cómo calificas la seguridad de las instalaciones?~@cal|na=No aplica~{"na":["na"]}
D-03~insight~X-INS~una~¿Cómo calificas la comodidad de las familias?~@cal|na=No aplica~{"na":["na"]}
D-04~insight~X-INS~una~¿Cómo calificas la calidad del estacionamiento?~@cal|na=No lo uso~{"na":["na"]}
E-01~insight~X-PRE~una~¿Cómo consideras el precio de los uniformes?~@pre|na=No he comprado~{"na":["na"]}
E-04~insight~X-PRE~una~¿Cómo calificas la calidad de nuestros uniformes?~@cal~{"si":{"todas":[{"q":"E-01","no_en":["na"]}]}}
E-05~insight~X-PRE~una~¿Cómo calificas los tiempos de entrega de nuestros uniformes?~@cal~{"si":{"todas":[{"q":"E-01","no_en":["na"]}]}}
E-02~insight~X-PRE~una~¿Cómo consideras el precio del estacionamiento?~@pre|na=No lo uso~{"na":["na"],"si":{"todas":[{"q":"D-04","no_en":["na"]}]}}
E-03~insight~X-PRE~una~¿Cómo consideras el precio de los arbitrajes?~@pre|na=No aplica~{"na":["na"],"si":{"todas":[{"q":"CORE-13","no_en":["entrenar"]}]}}
E-06~insight~X-PRE~una~¿Cómo preferirías pagar los arbitrajes?~partido=Por partido|mensual=Mensualmente|torneo=Anticipado por torneo|igual=Sin preferencia~{"si":{"todas":[{"q":"CORE-13","no_en":["entrenar"]},{"q":"E-03","no_en":["na"]}]}}
F-01~insight~X-UBI~una~¿Con qué frecuencia terminan los entrenamientos a la hora establecida?~@frec~{}
F-02~insight~X-UBI~una~¿Cuál sería tu horario ideal de inicio?~@hora|igual=Sin preferencia~{}
F-03~insight~X-UBI~una~¿Qué tan importante es nuestra ubicación actual para ti?~1=1 · Nada importante|2=2|3=3|4=4|5=5 · Muy importante~{}
F-05~insight~X-UBI~una~¿Cuánto tiempo tardas normalmente en llegar a los entrenamientos?~m10=Menos de 10 minutos|10a20=10 a 20 minutos|21a30=21 a 30 minutos|31a45=31 a 45 minutos|m45=Más de 45 minutos~{}
F-06~insight~X-UBI~varias~¿Qué días tienes disponibles para entrenar?~lun=Lunes|mar=Martes|mie=Miércoles|jue=Jueves|vie=Viernes|sab=Sábado~{}
G-01~insight~X-ATE~una~¿Cómo consideras la extensión de nuestros mensajes de WhatsApp?~muy_largos=Muy largos|largos=Algo largos|adecuados=Adecuados|cortos=Algo cortos|muy_cortos=Muy cortos~{}
G-02~insight~X-ATE~una~¿Recibes información con suficiente anticipación?~@frec~{}
G-06~insight~X-ATE~una~¿Cómo calificas la atención de Presidencia y Dirección?~@cal|na=No he tenido contacto~{"na":["na"]}
G-07~insight~X-ATE~una~¿Cómo calificas la atención de Administración y atención a familias?~@cal|na=No he tenido contacto~{"na":["na"]}
G-08~insight~X-ATE~una~¿Cómo calificas la atención de los entrenadores?~@cal|na=No he tenido contacto~{"na":["na"]}
G-09~insight~X-ATE~una~¿Cómo calificas la atención del personal de instalaciones?~@cal|na=No he tenido contacto~{"na":["na"]}
H-01~insight~X-MKT~una~¿Cómo calificas nuestra imagen, diseño y marketing?~@cal|na=No lo conozco~{"na":["na"]}
H-02~insight~X-MKT~varias~¿En qué redes sociales sigues a Tannery City?~instagram=Instagram|facebook=Facebook|tiktok=TikTok|youtube=YouTube|ninguna=Ninguna~{"solas":["ninguna"]}
H-03~insight~X-MKT~varias~¿Qué contenido te gustaría ver más?~entrenamientos=Entrenamientos|partidos=Partidos|cumpleanos=Cumpleaños|jugadores=Historias de jugadores|tano=Tano|historia=Historia del club|uniformes=Uniformes|eventos=Eventos|educativo=Contenido educativo~{}
I-01~insight~X-CUL~una~¿Cómo calificas el ambiente entre padres?~@cal~{}
I-02~insight~X-CUL~una~¿Cómo calificas los eventos mensuales?~@cal|na=No aplica~{"na":["na"]}
I-03~insight~X-CUL~una~¿Cómo calificas las felicitaciones de cumpleaños?~@cal|na=No aplica~{"na":["na"]}
I-04~insight~X-CUL~una~¿Conoces la historia del club?~@con~{}
I-05~insight~X-CUL~una~¿Conoces el significado del nombre Tannery City?~@con~{}
I-06~insight~X-CUL~una~¿Conoces nuestra misión?~@con~{}
I-07~insight~X-CUL~una~¿Conoces la Trifuerza Deportiva?~@con~{}
I-08~insight~X-CUL~una~¿Conoces a Tano el Tanner?~@con~{}
I-09~insight~X-CUL~una~¿Has formado amistades con otras familias?~fuera=Convivimos fuera del club|buena=Tenemos buena relación|algunas=Conozco algunas familias|todavia=Todavía no|deportiva=Prefiero una relación deportiva~{}
I-10~insight~X-CUL~varias~¿Qué eventos te gustaría que organizáramos?~papas=Partidos de papás|convivencias=Convivencias familiares|visitas=Visitas a clubes profesionales|estadio=Asistencia a partidos|clinicas=Clínicas deportivas|campamentos=Campamentos|culturales=Actividades culturales|tano=Eventos de Tano~{}
J-01~insight~X-APP~una~¿Utilizas TannerOS?~frecuente=Frecuentemente|ocasional=Ocasionalmente|conozco=Lo conozco, pero no lo utilizo|no=No lo conozco~{"nota":"Es la plataforma del club: el Portal de Familias, tus pagos y tu credencial."}
J-02~insight~X-APP~una~¿Qué tan fácil te resulta utilizar TannerOS?~1=1 · Muy difícil|2=2|3=3|4=4|5=5 · Muy fácil~{"si":{"todas":[{"q":"J-01","en":["frecuente","ocasional"]}]}}
J-03~insight~X-APP~varias~¿Qué información o funcionalidades te gustaría encontrar?~pagos=Pagos|evaluaciones=Evaluaciones|estadisticas=Estadísticas|asistencia=Asistencia|agenda=Agenda|fotos=Fotos y videos|live=Tanner Live|becas=Becas|beneficios=Beneficios|tienda=Tienda|juegos=Videojuegos|comunicacion=Comunicación~{}
K-01~insight~X-BEC~una~¿Has utilizado algún beneficio de nuestros patrocinadores?~si=Sí|no=No|no_conocia=No conocía los beneficios~{}
K-02~insight~X-BEC~varias~¿Qué beneficios te gustaría recibir?~salud=Salud|fisio=Fisioterapia|nutricion=Nutrición|educacion=Educación|restaurantes=Restaurantes|entretenimiento=Entretenimiento|deportivos=Artículos deportivos~{}
K-03~insight~X-BEC~una~¿Cuál es tu situación respecto a las becas?~renovar=Tengo beca y quiero renovarla|no_renovar=Tengo beca y no quiero renovarla|solicitar=No tengo y quiero solicitarla|no_interesa=No tengo y no me interesa|pnr=Prefiero no responder~{"na":["pnr"],"nota":"No es una solicitud de beca y no afecta la que ya tengas."}
K-04~insight~X-BEC~una~¿Qué tipo de beca te interesaría solicitar?~academica=Académica|deportiva=Deportiva|lealtad=Lealtad Tanner|familiar=Apoyo familiar|otra=Otra~{"si":{"todas":[{"q":"K-03","en":["renovar","solicitar"]}]},"nota":"No es una solicitud de beca y no afecta la que ya tengas."}
L-01~insight~X-CRE~una~¿Tannery City ha cumplido tus expectativas?~1=Muy por debajo|2=Por debajo|3=Conforme|4=Por encima|5=Muy por encima~{}
L-02~insight~X-CRE~una~¿Cómo calificas el crecimiento y evolución del club durante esta temporada?~@cal~{}$banco$, E'\n') with ordinality z(l, n)
), abierta as (
  select f, n, coalesce((select replace(f[6], k, o) from escala where f[6] = k or f[6] like k || '|%'), f[6]) ops from linea
), fila(codigo, orden, pregunta) as (
  select f[1], n::int, jsonb_build_object('codigo', f[1], 'nivel', f[2], 'bloque', f[3], 'tipo', f[4], 'texto', f[5], 'opciones',
    coalesce((select jsonb_agg(jsonb_build_object('v', split_part(x, '=', 1), 't', substr(x, strpos(x, '=') + 1)) order by i) from unnest(string_to_array(nullif(ops, ''), '|')) with ordinality u(x, i)), '[]')) || f[7]::jsonb
    from abierta
  union all select 'META-00', 0, '{"bloques":[{"k":"A","t":"Nuestra familia"},{"k":"B","t":"Mi Tanner"},{"k":"C","t":"Calidad deportiva"},{"k":"D","t":"Nuestra casa y tu inversión"},{"k":"E","t":"Ubicación y horarios"},{"k":"F","t":"Comunicación, atención y cercanía"},{"k":"G","t":"Protección"},{"k":"H","t":"Tu experiencia general"},{"k":"S","t":"Para ti"},{"k":"X-ADQ","t":"Cómo nos elegiste"},{"k":"X-TAN","t":"La evolución de tu Tanner"},{"k":"X-COM","t":"Competencias"},{"k":"X-INS","t":"Instalaciones"},{"k":"X-PRE","t":"Precios y uniformes"},{"k":"X-UBI","t":"Ubicación y horarios"},{"k":"X-ATE","t":"Comunicación y atención"},{"k":"X-MKT","t":"Imagen y redes"},{"k":"X-CUL","t":"Cultura y comunidad"},{"k":"X-APP","t":"TannerOS"},{"k":"X-BEC","t":"Beneficios y becas"},{"k":"X-CRE","t":"Expectativas y crecimiento"}]}'::jsonb
)
insert into app.voz_banco(organization_id, codigo, orden, pregunta)
select o.id, x.codigo, x.orden, x.pregunta from public.organizations o, fila x where o.slug = 'tannery-city-fc';
