# Mi Carrera Tanner: auditoría real y propuesta de arquitectura UX

Fecha: 14/12/2026. Base: prompt maestro "Mi Carrera Tanner — Portal de Familias 2027".
Alcance: código en `v2/familias/` y base de producción (Tannery City FC). Sin cambios aplicados.

## 1. Resumen

- **El 70% ya existe** y está en producción: portal mobile/PWA, login por teléfono, aislamiento tutor-menor (probado con cuenta real: niño ajeno = "Not authorized"), expediente de temporada, firmas con versión, permiso de imagen con 3 estados, pagos en línea, becas, valoraciones publicadas por Dirección, Reto/Mundo de la semana, calendario, avisos push, tienda, gafete.
- **Lo que falta es lo legal fino y la "carrera"**: permisos de imagen por finalidad, quién puede firmar, subir documentos desde el celular, línea de tiempo, convocatorias/estadísticas en el portal, posiciones declaradas vs. observadas.
- **No hay nada que reconstruir.** Son ajustes y piezas mínimas sobre lo que existe.
- Nombre oficial verificado: **Tannery City FC**. No aparece "Tanner 17 FC" en el repo.

## 2. Matriz EXISTE / REUTILIZAR / AJUSTAR / CREAR MÍNIMO / NO TOCAR

| # | Tema (prompt) | Lo que existe hoy (real) | Decisión | Impacto |
|---|---|---|---|---|
| 1 | Portal, navegación, PWA, login | `v2/familias/` (index, app.js 2.3k líneas), manifest PWA, login por teléfono con límite de intentos, 5 pestañas: Inicio, Cuenta, Mi Tanner, Tienda, Club | **AJUSTAR**: pasar a 4 secciones | Bajo (solo front) |
| 2 | Aislamiento tutor-menor | `private.portal_owns_player` en las 34 funciones `v2_portal_*`; ninguna abierta a anónimos | **NO TOCAR** | — |
| 3 | Multihijo | Fichas de todos en Inicio; en Mi Tanner se elige hijo | **AJUSTAR**: selector persistente "Mis Tanners" | Bajo |
| 4 | Varios tutores / quién firma | `player_guardians` (relationship, is_primary, can_pickup, receives_billing). **No hay campo de "representante legal / puede firmar"**: hoy cualquier tutor ligado firma y paga | **CREAR MÍNIMO**: columna `can_sign` (+ `can_pay`) y validar en `portal_accept_consent` | Medio · **requiere jurídico** |
| 5 | Expediente / documentos | `player_document_status` = solo "recibido sí/no"; la familia los manda por WhatsApp. No hay subida, estados ni vencimientos | **CREAR MÍNIMO**: subida al bucket privado existente (`tanneros-private`) con estados Pendiente/En revisión/Aprobado/Corregir; aprobación manual | Medio |
| 6 | Contratos y códigos | `consent_documents` + `consent_document_versions` + `consent_acceptances` (versión, tutor, usuario, fecha, decisión). 4 obligatorios: reglamento, privacidad, código de convivencia, código del jugador | **REUTILIZAR** | — |
| 7 | "Léanlo juntos" | Tarjeta con versión para el niño (`LEER_CON_TANNER`). **El botón "La leímos juntos" registra la aceptación legal del Código del Jugador** | **AJUSTAR**: separar "La leímos juntos" (pedagógico) de "Acepto como tutor" (legal) | Bajo |
| 8 | Permiso de imagen | Un solo permiso sí/no (`uso_de_imagen`), revocable en Cuenta › Trámites; regla única en servidor `private.estado_de_imagen` usada por Fotos y redes (`v2/permiso-de-imagen.js`) | **AJUSTAR → granular** (interno / redes del club / publicidad / patrocinadores) sobre la misma tabla de aceptaciones | Medio · **requiere jurídico** |
| 9 | Datos de salud | Alergias y tipo de sangre existen en `players`; **ninguna función del portal los expone** | **NO TOCAR** | — |
| 10 | Ficha: posición y pie | Un solo `position` y `dominant_foot`, sin fuente | **AJUSTAR**: "declarada por la familia" vs. "observada por el Formador" con fecha | Bajo-medio |
| 11 | Evaluaciones | Publicación por Dirección (h118, `published_at`); radar y sube/baja; 7 de 72 niños con valoración publicada | **REUTILIZAR**; operación: publicar | — |
| 12 | Retos / Mundos / ciclos | Reto o Mundo de la semana en Inicio (`v2_portal_week`); Formación con ciclo de **12 semanas** | **AJUSTAR**: mostrar el ciclo. **Conflicto**: prompt dice 3 ciclos de 4 meses; Formación usa 12 semanas | Decisión de Dirección |
| 13 | Asistencia, calendario | Asistencia y racha; calendario mensual con cumpleaños (solo nombre de pila) | **REUTILIZAR** | — |
| 14 | Partidos, convocatorias, estadísticas | Tablas `matches` (13), `match_callups` (20), `match_player_stats` (39). **No salen en el portal** | **CREAR MÍNIMO**: "Convocado" en calendario + estadísticas solo si hay datos | Medio |
| 15 | Logros y parches | `patch_types` / `patch_awards` (evidencia, entrega, revocación); 0 otorgados. Insignia "Expediente al día" | **REUTILIZAR**; separar en pantalla "logro deportivo" de "artículo comprado" | Bajo |
| 16 | Temporadas | Tabla `seasons` vacía | **CREAR MÍNIMO** (datos, no código) si se quiere "Temporada 2027" | Bajo |
| 17 | Pagos y becas | Cuenta › Pagos (botón único, Mercado Pago activo), Cuenta › Beca ("Pagas $X al mes"), acuerdos de pago, puntualidad | **NO TOCAR** (motor de cobro maduro) | — |
| 18 | Tienda, uniforme, gafete | Vitrina, kit, semáforo de uniforme, gafete con QR público sin nombres | **REUTILIZAR** | — |
| 19 | Centro Tanner, ADN, Guía | Club › ADN, Guía, valores, Jugador 12 | **REUTILIZAR** | — |
| 20 | Notificaciones | `send-push` + `push_subscriptions` + avisos por categoría; los avisos internos del staff NO llegan a familias (verificado) | **AJUSTAR**: revisar que ningún push muestre montos o becas en pantalla bloqueada; agregar `.ics` | Bajo |
| 21 | Ranking | No hay ranking de niños en el portal | **NO TOCAR** (no crear) | — |
| 22 | Seguridad Supabase | 0 alertas graves; "Leaked password protection" apagado | **AJUSTAR**: prenderlo (1 switch) | Nulo |

## 3. Arquitectura UX propuesta (4 secciones)

| Sección | Contenido | Viene de |
|---|---|---|
| **Inicio** | Saludo · selector "Mis Tanners" · tarjeta del Tanner · "Esta semana aprendemos" (Reto/Mundo) · próximo entreno/partido · pendientes (pagar, expediente) | Inicio actual |
| **Mi carrera** | Mi ficha · Mi camino (línea de tiempo) · Mis Retos / Mis Mundos · Mi evolución (valoraciones publicadas) · Mis logros | Mi Tanner actual + logros |
| **Calendario** | Mes, entrenos, partidos, convocatorias, cumpleaños (filtro) · `.ics` | Club › Calendario |
| **Mi club** | Pagos · Beca · Expediente y acuerdos · **Mis permisos** · Gafete · Tienda · ADN/Guía · Ayuda | Cuenta + Club + Tienda |

La tienda deja de ser pestaña: entra en "Mi club" y como acceso rápido en Inicio.

### "Tu fichaje Tanner" (5 pasos, retomable)
Reutiliza el "Completar ahora" actual (una pantalla por paso):
1. **Bienvenidos al club**: elegir Tanner; confirmar que eres su tutor.
2. **Mi expediente**: documentos requeridos con subida desde el celular.
3. **Acuerdos y firmas**: reglamento, privacidad, convivencia; Código del Jugador con "Léanlo juntos" + aceptación del tutor por separado.
4. **Decisiones de privacidad**: permisos de imagen por finalidad, Sí / No con el mismo peso, sin premio ni castigo.
5. **¡Bienvenido, Tanner!**: resumen; si algo está "En revisión", lo dice.

## 4. Fases (PRs chicos, sin romper lo que hay)

| Fase | Qué | Requiere |
|---|---|---|
| **P0-a** (ya) | Separar "La leímos juntos" de la firma · prender leaked password · revisar textos de push | Nada |
| **P0-b** | Permisos de imagen granulares + "Mis permisos" · `can_sign` en tutores | **Texto jurídico aprobado** |
| **P1** | 4 secciones + selector "Mis Tanners" + "Esta semana aprendemos" con ciclo | Decisión de ciclos |
| **P2** | Subida de documentos con revisión · convocatorias y estadísticas · posición declarada/observada | — |
| **P3** | Mi camino (línea de tiempo) · logros/parches · temporada 2027 · `.ics` | Parches otorgados por Dirección |

## 5. Decisiones pendientes (de Mich / Dirección / jurídico)

1. **Texto legal de los permisos de imagen por finalidad** y si la aceptación en el portal es firma válida (jurídico).
2. **Quién puede firmar y pagar** cuando hay varios tutores (custodia).
3. **Ciclos 2027**: ¿3 cuatrimestres (prompt) o ciclos de 12 semanas (Formación hoy)?
4. **Documentos obligatorios** por política vigente (acta, CURP, foto, certificado médico: ¿cuáles y cuándo vencen?).
5. **Estadísticas de partido**: ¿se capturan con calidad suficiente para mostrarlas a familias?

## 6. Decisiones tomadas (Mich, 14/12/2026)

1. **Ciclos 2027: 3 cuatrimestres** (enero–abril, mayo–agosto, septiembre–diciembre). Formación hoy usa ciclos de 12 semanas: hay que alinearlo con Dirección antes de P1.
2. **Documentos obligatorios: acta de nacimiento, CURP y foto.** El **certificado médico es opcional**: solo si la familia quiere comentarnos algo de salud del niño (dato sensible: vista de tutor y staff autorizado, nunca en notificaciones).
3. **Varios tutores: basta que firme uno.** El texto legal de imagen por finalidad se redacta en P0-b sobre los documentos ya existentes (`privacidad`, `uso_de_imagen`) y se valida con jurídico.

## 7. P0-a aplicado (14/12/2026)
- "Léanlo juntos" es pedagógico; la aceptación es del tutor: botón **"Acepto como tutor"** y texto "el niño no firma". Ya no existe "La leímos juntos" como firma.
- Recordatorio de pago push **sin monto** en pantalla bloqueada (h123).
- Pendiente de Mich: prender "Leaked password protection" en Supabase (Authentication › Policies).
