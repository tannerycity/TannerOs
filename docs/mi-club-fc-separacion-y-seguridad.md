# Mi Club FC · Separación de datos y seguridad

Informe de pruebas · 30/12/2026 · Alcance: app.miclubfc.mx (Mi Club FC) frente a app.tannerycity.com (Tannery City).

## Veredicto

**Listo para vender.** Mi Club FC y Tannery comparten código, pero **no comparten datos**. Cada dominio habla con su propia base y ninguna puede leer la otra.

## Arquitectura

| | Tannery City | Mi Club FC |
|---|---|---|
| Dominio | app.tannerycity.com | app.miclubfc.mx |
| Base de datos (Supabase) | `pacnegivzgxpanphrnwp` | `wnagtxybxofzeaabdgfm` (otra cuenta, otra contraseña) |
| Código | el mismo (repo TannerOs, un solo Vercel) | el mismo |
| Quién elige la base | el dominio desde el que se entra | el dominio desde el que se entra |

Una mejora que se publica llega a los dos sitios. Un dato que se guarda se queda en la base de su sitio.

## Casos de prueba (ejecutados)

| ID | Técnica ISTQB | Caso | Esperado | Resultado |
|---|---|---|---|---|
| SEP-01 | Prueba de sistema, en vivo | Abrir app.miclubfc.mx (`/`, `/demo/`, `/precios/`) y registrar a qué base llama | Solo `wnagtxybxofzeaabdgfm` | ✅ |
| SEP-02 | Prueba de sistema, en vivo | Lo mismo en app.tannerycity.com | Solo `pacnegivzgxpanphrnwp` | ✅ |
| SEP-03 | Prueba negativa (seguridad) | Leer sin sesión organizaciones, jugadores, pagos, perfiles y miembros en la base de Mi Club FC | Lista vacía (RLS) | ✅ `[]` en las 5 |
| SEP-04 | Revisión estática | Script de copia de la base (`scripts/plataforma/base-inicial.sh`) | Solo estructura + 6 catálogos; se detiene si aparecen jugadores, familias, perfiles o cuentas | ✅ |
| SEP-05 | Revisión estática | Funciones de servidor de Mi Club FC | Ninguna apunta a la base de Tannery | ✅ |
| SEP-06 | Prueba de regresión automática | `qa-dos-dominios` (27), `qa-marca-publica` (20), `qa-vocabulario` (18) en cada cambio | Cada dominio elige su base, su marca y su vocabulario | ✅ en CI |
| SEP-07 | Prueba negativa | Barrera "migración que nombra a Tannery" | Una migración que se aplica a ambas bases no puede tocar datos de Tannery | ✅ en CI |
| SEG-01 | Análisis estático (Supabase Advisor) | Errores de seguridad | 0 errores | ✅ 0 |
| SEG-02 | Revisión | Funciones que se pueden llamar sin sesión (74) | Todas son públicas a propósito (`v2_public_*`: registro, tienda, encuestas, visorías, LIVE) | ✅ |
| SEG-03 | Prueba negativa | Barrera: toda función nueva cerrada a anónimos salvo `v2_public_*` | Bloquea el merge si falta | ✅ en CI |
| SEG-04 | Prueba de roles | Cambiar el plan de un club | Solo admin de plataforma; solo planes en venta | ✅ (portal, 63 revisiones) |
| SEG-05 | Prueba funcional | Demo de ventas | Solo lectura: nada de lo que se hace se guarda | ✅ |

## Dentro de Mi Club FC: un club no ve a otro

Todos los clubes que vendas viven en la base de Mi Club FC. Se separan por **RLS** (Row Level Security): cada consulta filtra por el club de la persona que entra. Es el mismo candado que ya separa a Tannery de sus clubes demo.

## Riesgos residuales y qué hacer

| Riesgo | Nivel | Acción |
|---|---|---|
| Secreto `TANNERY_DB_URL_LECTURA` sigue en GitHub (su usuario ya se borró, no abre nada) | Bajo | Borrarlo en GitHub → Settings → Secrets → Actions |
| Protección contra contraseñas filtradas apagada | Bajo | Supabase → Authentication → Password security (si tu plan lo permite) |
| 3 extensiones en el esquema `public` | Bajo | Recomendación del advisor; no expone datos |
| Cobro en línea de Mi Club FC sin llaves propias de Mercado Pago | Operativo | Cobrar por transferencia hasta darlas de alta |

## Reglas para trabajar sin mezclar

1. Todo cambio entra por PR; CI corre las barreras de separación antes de juntar.
2. Una migración que solo es de Tannery lleva `-- solo-tannery` y no se aplica a Mi Club FC.
3. Nunca copiar datos entre bases. Mi Club FC empieza cada club desde cero (alta en el Portal).
4. Las contraseñas de las bases van solo en los secretos de GitHub, nunca en el chat ni en el código.

## Auditoría de salida a venta (30/12/2026)

Pruebas en la base de Tannery (misma estructura que Mi Club FC), dentro de transacciones que se deshacen al final, haciéndose pasar por un usuario real de un club.

| ID | Prueba | Resultado |
|---|---|---|
| AV-01 | Leer las 75 tablas con `organization_id` siendo usuario de un solo club | ✅ 0 filas de otros clubes en 75/75 |
| AV-02 | Igual, con un usuario de dos sucursales (Halcones y Halcones Sur) | ✅ solo ve sus dos sucursales |
| AV-03 | Funciones de lectura `v2_*` llamadas con el id de otro club | ✅ responden "no"/vacío. Solo contesta la marca pública (nombre y escudo), que es pública a propósito |
| AV-04 | Borrar filas del otro club en las 75 tablas | ✅ 0 borradas |
| AV-05 | Importar jugadores en otro club | ✅ negado (Not authorized) |
| AV-06 | Abrir el panel de plataforma siendo usuario de club | ✅ negado |
| AV-07 | Hacerse administrador de plataforma | ✅ negado (sin permiso sobre la tabla) |
| AV-08 | Meterse como dueño a otro club | ✅ negado por RLS |
| AV-09 | Demo: cuentas fijas, clubes de solo lectura, 20 entradas por IP cada 10 min, sin cambio de contraseña | ✅ |
| AV-10 | Asesor de seguridad de Supabase | ✅ 0 errores. 2 funciones sin `search_path` corregidas (h212) |

**Capacidad.** Referencia real, Tannery con 242 jugadores: base de 75 MB y archivos de 193 MB.
- 5 clubes similares ≈ 375 MB de base y ≈ 1 GB de archivos.
- Eso cabe justo en el plan gratis de Supabase (500 MB de base y 1 GB de archivos).
- Recomendación: pasar a Supabase Pro cuando cobren los primeros clubes. Trae respaldos diarios y 8 GB.

**Pendientes del dueño de la plataforma** (configuración, no código):
1. SMTP propio en Mi Club FC (Auth → SMTP). Sin él, el correo de "Olvidé mi contraseña" casi no llega: Supabase solo manda unos pocos por hora con su servidor de prueba. Los accesos de staff y familias sí funcionan por enlace o WhatsApp.
2. Auth → contraseña mínima de 8 caracteres en el servidor (hoy solo la pide la app).
3. Vercel: el plan Hobby es para uso no comercial. Con clientes que pagan corresponde Pro.
