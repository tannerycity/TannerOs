# Edge functions

Aquí vive el código de las funciones que corren en Supabase, no en Vercel.

## Esto NO se despliega solo

**No hay pipeline.** Cambiar un archivo de esta carpeta y mergear el PR *no*
publica nada: la función que atiende a los usuarios sigue siendo la última que
alguien desplegó a mano. Son dos pasos separados y hay que hacer los dos:

1. Cambiar el archivo aquí, con su PR y su revisión.
2. Desplegarlo a Supabase.

Si sólo haces el 1, el club sigue corriendo el código viejo. Si sólo haces el 2,
el repositorio miente sobre lo que está corriendo.

## Cómo verificar qué está corriendo

En el panel de Supabase, en Edge Functions, cada función muestra su versión y su
código. Si no coincide con lo que dice este repositorio, alguien hizo el 2 sin
el 1 (o al revés).

## staff-access

Crea y administra los accesos del club: llaves del staff, del portal de familias
y el reseteo de contraseñas.

Dos reglas que no hay que romper:

- **A un tutor no se le crea `organization_membership`.** Su cuenta existe sólo
  para el portal de familias; si tuviera membresía podría invocar los RPC
  internos del club aunque adivinara su nombre.
- **Los tutores se leen y escriben por RPC, nunca con `admin.from("guardians")`.**
  `app.guardians` vive en el esquema `app`, que no está expuesto a PostgREST: el
  cliente apunta a `public` por omisión y no la encuentra. Ese fue el motivo de
  que el portal de familias no se pudiera abrir para nadie, y el error salía
  como un "Unexpected error" que no decía nada.

Las tablas que sí viven en `public` (`profiles`, `organization_memberships`) sí
se pueden tocar con `admin.from(...)`.

## family-access

Portal de familias, fase 1 (18/10/2026): la familia abre la liga que el club le
mandó por WhatsApp (`/familias/#i=<token>`), elige su contraseña y entra. Su
usuario es su teléfono a 10 dígitos (`<tel>@familias.tanneros.invalid`). Con la
misma liga, quien ya tenía cuenta elige una contraseña nueva.

- Se despliega **sin verificación de JWT**: la usa quien todavía no tiene cuenta.
  Lo que autoriza es el token: `v2_family_invite_resolve` y `_consume` sólo los
  puede llamar la llave de servicio; el token se guarda como hash, vence en 14
  días y sirve una vez.
- Las ligas las crea el staff en `/invitaciones/` (`v2_family_invite_link`).

## demo-login

La demo pública (`/demo/`): entra con un toque como Presidencia, Dirección
deportiva, Formador, Taquilla, Contabilidad o Familia a uno de los dos clubes
demo (con datos / recién dado de alta). Sin contraseña.

- Se despliega **sin verificación de JWT**: la usa quien todavía no tiene
  cuenta. Sólo abre sesión en las cuentas fijas `demo.<perfil>.<variante>@example.com`.
- Los clubes demo son de solo lectura (migración o4): el candado de la base
  frena cualquier escritura del staff, y `v2_my_modules` no da `can_write`,
  así que `staff-access` tampoco crea ni invita cuentas desde una demo.

## pago-en-linea

Pago en línea con Mercado Pago (h50 tienda, h112 todo). Tres puertas:

- `crear` · la tienda pública, con pedido + folio.
- `portal` · el portal de familias, **con la sesión de la familia**: sin folio
  paga cargos del Tanner (mensualidad, inscripción, arbitrajes, recargos,
  estacionamiento, otros): todos (el botón grande **Pagar** del saldo) o sólo
  los que la familia elige (`chargeIds`, h113). Como en Taquilla, queda **un
  pago por concepto**, con la categoría del cargo, aplicado a ese cargo, y en
  notas la order de Mercado Pago con el desglose de lo que se pagó junto. En
  Mercado Pago se ve un renglón por concepto. Con folio, lo que falta de ese
  pedido (las notas llevan los productos). El candado de que el
  Tanner sea suyo vive en la base (`portal_owns_player`).
- `revisar` · Caja → **En línea**, con la sesión del staff (h114): consulta en
  Mercado Pago las orders abiertas (o una) y registra las que sí se pagaron
  aunque el aviso no haya llegado. La vista lo hace sola al abrirse.
- `liga` · la liga de pago **sin cuenta** (h115) que Cobranza manda por
  WhatsApp (`/pagar/?t=…`). El token (144 bits, en la base sólo su sha256,
  vence en 30 días) sólo paga la cuenta de ESE Tanner y sólo enseña su nombre
  de pila y lo que debe.
- `estado` · la pantalla de regreso pregunta aquí (h115): **nunca** se cree en
  `?estado=ok` de la URL. Con la sesión de la familia o con la clave que ya
  tiene quien pagó (folio del pedido o token de la liga); si sigue abierto,
  consulta a Mercado Pago (máximo cada 15 s por intento).
- `?aviso=mp` · Mercado Pago avisa cuando una order cambia (Webhook del panel,
  evento "Order (Mercado Pago)"). Devolución completa o contracargo: los pagos
  se **deshacen solos** (como "Reembolsar" en Caja) y el cargo vuelve a
  deberse; el pedido vuelve a "por pagar". Devolución parcial: queda marcada en
  rojo en Caja → En línea para corregirla a mano.

Desde el 07/12/2026 usa **Checkout Pro vía Orders API** (`POST /v1/orders`,
`GET /v1/orders/{id}`): Mercado Pago descontinúa Preferences. Orders pide el
correo de quien paga; como las familias entran con teléfono, el portal se lo
pregunta la primera vez y lo recuerda en ese teléfono. La tienda hace lo mismo
junto al botón de pagar (h113).

La comisión la absorbe el club: la familia paga exactamente lo que debe. La
base es `supabase/migrations/20261207045031_h112_pago_en_linea_todo.sql`
(aplicada el 07/12/2026; reemplaza al borrador h50) y
`20261208030000_h113_pago_en_linea_por_concepto.sql` y
`20261208060000_h114_pagos_en_linea_reversa_y_caja.sql` y
`20261208090000_h115_pagos_en_linea_blindaje_y_liga.sql` (aplicadas el 08/12/2026).

**Blindaje (h115, auditoría del 08/12/2026):** sólo orígenes del club (no hay
redirección abierta), avisos sin `MP_WEBHOOK_SECRET` se rechazan, un intento
igual abierto se reutiliza (sin doble cobro), monto que no cuadra / otra order /
segundo cobro / disputa quedan en "Por atender" en vez de registrarse a ciegas,
freno de intentos por pedido (8/h) y por Tanner (12/h), y los logs no llevan el
correo de quien paga.
Primera prueba real en modo prueba el 07/12/2026 (tarjeta APRO): el pago entró
solo y se aplicó. Desplegada el 08/12/2026.

- **Se despliega sin verificar JWT** (`--no-verify-jwt`): el aviso de Mercado
  Pago no trae sesión. La seguridad no depende de eso: el aviso se valida con
  la firma (`MP_WEBHOOK_SECRET`) y el pago **se consulta en la API de Mercado
  Pago** antes de registrarlo; el cuerpo del aviso nunca se cree.
- Secretos: `MP_ACCESS_TOKEN` (Access Token de producción) y
  `MP_WEBHOOK_SECRET` (clave secreta de Webhooks). Sin el token contesta "no
  configurado" y la tienda sigue con transferencia.
- Para que la tienda y el portal enseñen el botón, el club necesita
  `settings.paymentInstructions.online.enabled = true`.
- Las funciones de la base que usa (`v2_online_payment_*`) sólo las puede
  llamar `service_role`.

## bi-recolector

Lee una vez al día (pg_cron, h56b) GA4, Search Console y Meta con permisos de
sólo lectura y guarda agregados en `app.bi_metricas_dia` (h56). Sin JWT: la
autoriza el encabezado `x-bi-secreto`, que se compara contra el Vault. Secretos
que carga el dueño: `GOOGLE_SERVICE_ACCOUNT_JSON` y `META_SYSTEM_USER_TOKEN`
(docs/medicion/PASOS-CREDENCIALES.md). Desplegada el 01/11/2026.
Facebook (h57, 02/11/2026): cada métrica de página va en su propia llamada;
si Meta retira una, se anota en el detalle de la sincronización y las demás
siguen. Los nombres vigentes viven en `METRICAS_PAGINA` (normaliza.js).

## staff-usuario

Cambia el @usuario de una llave del staff. Sólo cambia con qué nombre entra: la
contraseña, el rol y los permisos se quedan. Vive aparte de `staff-access` para
no tocar la función que entrega todas las llaves.

- Pide lo mismo que `staff-access`: ser del club y escribir en Usuarios.
- No renombra la cuenta del dueño, ni una llave de otro club, ni una que entra
  con correo, ni una del portal de familias.
