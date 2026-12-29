# La Voz Tanner V1.0

Encuesta semestral de las familias. **Construida y probada; no está instalada en
producción ni publicada.** Falta aplicar la base, el catálogo de colonias, el
piloto y la autorización de Presidencia.

## 1. Auditoría (29/12/2026)

| Hallazgo | Decisión |
|---|---|
| Ya hay módulo de Encuestas (eventos y comunidad) | Se conserva igual. La Voz Tanner vive en `/encuestas/voz/`, con el mismo permiso |
| Pocas familias tienen cuenta en el portal | La vía principal es una liga por familia, por WhatsApp. El portal también la enseña |
| Métricas ya tiene gráficas y estilos (`tablero.css`, `graficas.js`) | Se reutilizan. Se agregan medidor, radar, anillos, mapa de calor y mapa |
| No existe la temporada Apertura 2026 en el catálogo | La edición guarda su propio nombre y fechas |
| No hay sede con ubicación validada | El mapa no pinta Tannery City Park ni Panorama hasta tenerla |
| No hay catálogo de colonias | Tabla lista y vacía. Sin ella la pregunta ofrece «No encuentro mi colonia» |
| Puede haber jugadores activos fuera de las categorías activas | Revisar antes de publicar: esas familias no encontrarían su categoría |
| La paleta de referencia no es la del sistema de diseño | Mandan los colores de `tokens.css` |

## 2. Piezas

| Qué | Dónde |
|---|---|
| Banco (90 preguntas) | `scripts/voz/banco.mjs` |
| Base de datos | `scripts/voz/voz.sql`; se genera con `node scripts/voz/genera-sql.mjs` en `supabase/pendientes/voz_tanner_v1.sql` |
| Encuesta de la familia | `/voz/`: `app.js`, `motor.js` (condiciones), `boleta.js` (firma ciega) |
| Reporte y administración | `/encuestas/voz/`: `reporte.js`, `graficas.js`, `kpis.js` (fórmulas), `edicion.js` |
| Entradas | Encuestas, Métricas, acciones rápidas y portal de familias |

**Recorrido:** liga → bienvenida → 30 esenciales → hasta 8 inteligentes →
«¿Tienes un poco más de tiempo?» → temas voluntarios → comentario opcional → envío.
Todo se puede saltar y una mala calificación no agrega preguntas.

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

1. Aplicar `supabase/pendientes/voz_tanner_v1.sql` como migración (sólo agrega; no
   cambia tablas existentes) y mover el archivo a `supabase/migrations/`.
2. Publicar el sitio.
3. Cargar las colonias con `voz_colonias.sql` (2,925; 777 con ubicación). El archivo **no va en
   este repositorio**, que es público: Correos de México no permite distribuir su catálogo a
   terceros. Ubicaciones de OpenStreetMap (ODbL), con su crédito en el mapa. Las que no
   coinciden con claridad van sin ubicación: se pueden elegir, pero no salen en el dibujo.
4. Crear «Apertura 2026», poner fechas y recorrer la vista previa.
5. Piloto con 5 a 10 familias. Meta: la mitad en 5 minutos o menos y 9 de 10 en 7.
   Si tarda más, bajar preguntas a voluntarias.
6. Presidencia publica.

Mientras no se aplique la base, el portal no enseña nada y `/encuestas/voz/` avisa que falta.

## 7. Definition of Done

Listo: integración, banco, condiciones, anonimato, una participación por familia, KPIs,
reporte, mapa, administración, comparativas, mejoras y pruebas automáticas.

Pendiente: base en producción, colonias, sedes con ubicación, piloto, prueba con lector
de pantalla y autorización de Presidencia.
