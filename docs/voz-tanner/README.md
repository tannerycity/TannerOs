# La Voz Tanner V1.0

Encuesta semestral de las familias. **La base está instalada en producción desde el
29/12/2026, sin ninguna edición creada.** Falta publicar el sitio, el piloto y la
autorización de Presidencia.

## 1. Auditoría (29/12/2026)

| Hallazgo | Decisión |
|---|---|
| Ya hay módulo de Encuestas (eventos y comunidad) | Se conserva igual. La Voz Tanner vive en `/encuestas/voz/`, con el mismo permiso |
| Pocas familias tienen cuenta en el portal | La vía principal es una liga por familia, por WhatsApp. El portal también la enseña |
| Métricas ya tiene gráficas y estilos (`tablero.css`, `graficas.js`) | Se reutilizan. Se agregan medidor, radar, anillos, mapa de calor y mapa |
| No existe la temporada Apertura 2026 en el catálogo | La edición guarda su propio nombre y fechas |
| No hay sede con ubicación validada | El mapa no pinta Tannery City Park ni Panorama hasta tenerla |
| No había catálogo de colonias | Cargado: 2,925 colonias de seis municipios, 777 con ubicación |
| La paleta de referencia no es la del sistema de diseño | Mandan los colores de `tokens.css` |

## 2. Piezas

| Qué | Dónde |
|---|---|
| Banco (90 preguntas) | `scripts/voz/banco.mjs` |
| Base de datos | Migraciones `h202_voz_tanner_base`, `h203_voz_tanner_funciones`, `h204_voz_tanner_banco`, `h205_voz_tanner_permisos` y `h206_voz_tanner_quince_voluntarias` (15 voluntarias en uso; 35 guardadas) |
| Encuesta de la familia | `/voz/`: `app.js`, `motor.js` (condiciones), `boleta.js` (firma ciega) |
| Reporte y administración | `/encuestas/voz/`: `reporte.js`, `graficas.js`, `kpis.js` (fórmulas), `edicion.js` |
| Entradas | Encuestas, Métricas, acciones rápidas y portal de familias |

**Recorrido:** liga → bienvenida → 30 esenciales → hasta 8 inteligentes →
«¿Te gustaría platicarnos algo más?» → si dice que sí, todas las voluntarias de corrido, con «Terminar aquí» en cada una → comentario opcional → envío.
Todo se puede saltar y una mala calificación no agrega preguntas.

**En pantalla** es más corto: «Abrir encuesta» pone cierre a dos semanas y pasa por revisión sola; después sale un link único para mandar por WhatsApp. El link por familia sigue en Opciones. El piloto y programar la apertura existen en la base, sin botón.

**Estados:** borrador → revisión → piloto → programada o abierta → en pausa → cerrada →
archivada. Al salir, el cuestionario queda congelado. Sólo Presidencia inicia el
piloto, programa y publica. Una edición cerrada no se reabre.

## 3. Anonimato

1. El teléfono inventa una boleta al azar y la tapa matemáticamente.
2. Manda la boleta tapada con el pase de la familia. La base la firma sin poder ver
   cuál es y marca «ya participó».
3. El teléfono quita la tapa y envía la boleta firmada con las respuestas, **sin el pase**.

Es una firma ciega RSA (Chaum) de 1536 bits. La lista de quién participó y las
respuestas no comparten ningún dato.

| Riesgo | Control |
|---|---|
| Ligar por hora u orden | No se guarda hora. La urna se revuelve con cada voto y los resultados se abren en grupos |
| Grupos chicos | Mínimo 5. Si un grupo oculto se podría sacar restando, tampoco sale |
| Categoría, mapa y comentarios | Sólo al cerrar. La colonia se guarda aparte, como conteo |
| Zonas de 5 a 9 familias | Se dice cuántas son, sin desglose |
| Pase en registros web | Va después del `#`: el navegador no lo manda al servidor de la página |
| Entrenadores | El rol Formador no entra ni con permiso personal |

**Lo que no se puede prometer:**

- Quien administra Supabase con acceso total podría intentar cruzar respaldos o los
  registros técnicos (IP y hora), que se conservan un tiempo corto.
- El staff que puede ver las ligas pendientes podría contestar en nombre de una familia.
- Un comentario puede identificar a su autor por lo que cuenta.
- La opción de **una sola liga para todos** no evita respuestas repetidas.

## 4. Indicadores

Las fórmulas viven en `v2/encuestas/voz/kpis.js` y se leen en pantalla con «Ver».
«No sé», «No aplica» y lo no contestado no entran al denominador. Con menos de 5
respuestas no hay número; con menos de 20 se avisa. Las metas (CSAT 90%, NPS +60,
continuidad 90%, conexión 90%) son internas, no benchmarks.

La duración se mide en tramos de 30 segundos y se reporta el límite de arriba.

La tabla «Lo que dicen contra lo que pasa» dice dónde está cada dato real. Referidos,
puntualidad y tiempo de respuesta todavía no se miden en TannerOS.

## 5. Pruebas

| Prueba | Cómo |
|---|---|
| Banco, condiciones, KPIs y boleta | `node scripts/qa-voz.mjs` |
| Familia y club en navegador | `node scripts/qa-humo-voz.mjs` |
| Permisos, anonimato, duplicados y resultados en Postgres | `./supabase/tests/voz/correr-local.sh` |

Las respuestas que usan son inventadas y nunca salen de las pruebas.

## 6. Instalación

1. Hecho: base y banco de preguntas (sólo agregan; no cambian tablas existentes).
2. Publicar el sitio.
3. Hecho: colonias cargadas en `app.voz_colonias` (2,925; 777 con ubicación). El archivo `voz_colonias.sql` **no va en
   este repositorio**, que es público: Correos de México no permite distribuir su catálogo a
   terceros. Ubicaciones de OpenStreetMap (ODbL), con su crédito en el mapa. Las que no
   coinciden con claridad van sin ubicación: se pueden elegir, pero no salen en el dibujo.
4. Crear «Apertura 2026», poner fechas y recorrer la vista previa.
5. Piloto con 5 a 10 familias. Meta: la mitad en 5 minutos o menos y 9 de 10 en 7.
   Si tarda más, bajar preguntas a voluntarias.
6. Presidencia publica.

Mientras no haya una edición publicada, el portal no enseña nada.

## 7. Definition of Done

Listo: integración, banco, condiciones, anonimato, una participación por familia, KPIs,
reporte, mapa, administración, comparativas, mejoras y pruebas automáticas.

Listo en producción: base, banco y colonias.

Pendiente: publicar el sitio, sedes con ubicación, piloto, prueba con lector
de pantalla y autorización de Presidencia.
