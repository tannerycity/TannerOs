# Matriz de eventos

Estado: **C** = en código y probado · **P** = pendiente (requiere algo externo) · **G** = se configura en GTM (www)

## Marketing (www + tcp → GA4 `G-H485DE37EF`, Meta `1477125554314319`)

| Evento GA4 | Cuándo | Parámetros | Meta | www | tcp | Conversión clave |
|---|---|---|---|---|---|---|
| `page_view` | carga de página con consentimiento | `page_location` (sólo utm/fbclid/gclid), `page_title` | `PageView` | G | C | No |
| `click_whatsapp` | clic en un enlace `wa.me` / `api.whatsapp.com` | `link_id` (clave fija del enlace) | `Contact` | G | C | Sí |
| `view_registration` | abrir formulario de registro / lista de espera | `link_id` | `ViewRegistration` (custom) | G | C | No |
| `generate_lead` | alta nueva confirmada (no repetida) en lista de espera / formulario | `form_id` | `Lead` | G | C | Sí |
| `reservation_interest` | clic en "reservar" (cancha, evento) | `link_id` | `ReservationInterest` (custom) | — | C | Sí |
| `purchase` | **sólo** pago confirmado | `transaction_id`, `value`, `currency` | `Purchase` | — | P | Sí |

Separación club / TCP: dimensión `hostname`. Nunca se envían nombre, teléfono, correo ni texto libre.

## Tienda (app/tienda → GA4 `G-KJN3NJS2YJ`, Meta `1477125554314319`)

| Evento GA4 | Cuándo | Meta | Estado |
|---|---|---|---|
| `page_view` | rutas medibles de la tienda | `PageView` | C |
| `view_item` | ver un producto | `ViewContent` | C |
| `add_to_cart` | agregar al carrito | `AddToCart` | C |
| `begin_checkout` | abrir el pedido | `InitiateCheckout` | C |
| `store_order_placed` | pedido creado (pago no confirmado) | `OrderPlaced` (custom) | C |
| `purchase` | pago confirmado (servidor) | `Purchase` (CAPI) | P |

## Uso de TannerOS (staff → GA4 `G-KJN3NJS2YJ`, sin Meta)

**Apagado en producción** (`GA4_STAFF_HABILITADO = false`) hasta que el aviso de privacidad publique la sección del personal aprobada por el abogado. El conteo propio (h55) sí corre. Catálogo `v2` (30/10/2026): `tanner_screen_load` → `tanner_page_performance`, `tanner_error` → `tanner_error_observed` con `severity`.

| Evento | Cuándo | Parámetros permitidos | Estado |
|---|---|---|---|
| `page_view` | abrir un módulo | `page_location` sintético `/m/<modulo>`, `page_title` | C |
| `tanner_module_opened` | abrir un módulo | `module_name`, `catalog_version` | C |
| `tanner_navigation` | pasar de un módulo a otro | `from_module`, `to_module`, `catalog_version` | C |
| `tanner_feature_used` | acción clave completada | `module_name`, `feature`, `catalog_version` | C |
| `tanner_page_performance` | pantalla lista | `module_name`, `load_ms` (redondeado a 100, tope 60 s), `catalog_version` | C |
| `tanner_error_observed` | error JS / promesa / red | `module_name`, `error_type`, `severity` (alta/media/baja), `catalog_version` | C |

### Funciones instrumentadas (`feature`)

| `feature` | Módulo | Momento | Estado |
|---|---|---|---|
| `cobro_registrado` | taquilla | tras `v2_post_payment` OK | C |
| `asistencia_guardada` | asistencia | tras `v2_save_attendance` OK | C |
| `pedido_enviado_proveedor` | pedidos | tras `v2_create_production_batch` OK | C |
| `llegada_visoria` | visorias | tras registrar llegada | C |
| `evaluacion_guardada`, `pedido_entregado`, `identidad_verificada`, `aviso_publicado`, `mensaje_enviado`, `busqueda`, `exportar` | varios | en catálogo, sin instrumentar todavía | P |

Agregar una función nueva = agregarla a `FUNCIONES` en `v2/analitica-uso.js` y llamar `usaFuncion('<feature>')` tras el éxito.

## Conteo propio (h55, sin Google)

| RPC | Quién | Qué guarda |
|---|---|---|
| `v2_usage_ping(org, module)` | staff autenticado (no Tanner) | +1 apertura (org, día, módulo) y actor seudónimo |
| `v2_usage_summary(org, days)` | módulo Administración | DAU por día, WAU, MAU, usuarios del periodo y anterior, uso por módulo |

## Dimensiones personalizadas a registrar en GA4 (Admin → Definiciones personalizadas)

| Propiedad | Dimensión (ámbito evento) |
|---|---|
| TannerOS | `module_name`, `from_module`, `to_module`, `feature`, `error_type`, `severity`, `catalog_version` |
| TannerOS | métrica `load_ms` (milisegundos) |
| Marketing | `link_id`, `form_id` |

## Home (h173, 26/12/2026)

Conteo propio en `app.home_daily`: un total por día, evento, aparato (`celular`/`web`) y
quién (`sin_sesion`/`familia`/`staff`). Lo manda `v2/entrada-home.js` y se ve en Métricas > Home.

| Evento | Cuándo |
|---|---|
| `visita` | Se abre Home (no el formulario de staff) |
| `familias`, `inscribir`, `calendario`, `tienda`, `reglamento`, `whatsapp`, `entreno`, `staff`, `trabaja`, `redes` | Se toca ese botón |
| `patrocinadores` | La franja de logos estuvo en pantalla |
| `marca:<id>` | Se toca el logo de ese patrocinador (h174; sólo si sale en Home) |

Son visitas, no personas. Tope de 5,000 por renglón al día contra abuso. Sólo cuenta en `app.tannerycity.com`.

## Registro, tienda y staff (h177, 26/12/2026)

`app.public_daily`: un total por día, lugar, evento, origen (`utm_source` o página anterior) y aparato.
Lo manda `v2/toques-publicos.js`; se ve en Métricas > Registro y > Tienda.

| Lugar | Evento | Cuándo |
|---|---|---|
| registro | `abrio`, `empezo`, `intento`, `termino`, `fallo` | Se abre, se toca el primer campo, se toca Enviar, queda guardado, truena |
| registro | `campo:<campo>`, `falta:<campo>` | Ese dato quedó lleno / faltaba al tocar Enviar |
| tienda | `abrio`, `agrego`, `pagar`, `pidio` | Cada paso, una vez por visita |
| tienda | `ver:`, `agrego:`, `pidio:` + `p:<id>` o `k:<id>` | Ese producto o kit |

Orígenes: instagram, facebook, tiktok, whatsapp, google, qr, patrocinador, home, sitio, directo, otro.

Staff: `app.usage_health` (tiempo y errores por módulo, sin quién) y `app.staff_visits` (entradas con
nombre, sólo para Presidencia). Home también anota `vista:<id>` a cada marca de la franja, para su reporte.
