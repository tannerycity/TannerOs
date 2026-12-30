# Mi Club FC · Lanzamiento (dos instalaciones, un solo código)

Última actualización: 30/12/2026.

**La idea:** Tannery y Mi Club FC usan **el mismo código**. Cada una tiene su propio Supabase (base de datos) y su propio proyecto en Vercel (sitio).

- Cuando un cambio entra a `main`, Vercel publica **los dos sitios al mismo tiempo**.
- El flujo de GitHub **"Mi Club FC"** aplica a la base de Mi Club FC las migraciones y las funciones del servidor nuevas.
- Ningún dato de Tannery (jugadores, familias, usuarios, pagos) pasa a Mi Club FC.

```
                 main (GitHub)
                /             \
   Vercel "TannerOs"       Vercel "Mi Club FC"
   app.tannerycity.com     <tu dominio>
         |                        |
   Supabase de Tannery     Supabase de Mi Club FC
   (migraciones: como hoy) (migraciones: flujo "Mi Club FC")
```

## Lo que ya está listo en el código

| Pieza | Dónde |
|---|---|
| Conexión a Supabase en un solo archivo, cambia con variables de Vercel | `v2/config-supabase.js`, `scripts/construir.mjs` |
| Sin marca de Tannery para otros clubes; portada y SEO de Mi Club FC | `INSTALACION=plataforma` |
| Ligas que se mandan (invitaciones, visorías, credenciales, en vivo) con el dominio de cada instalación | `SITIO_URL` |
| Funciones del servidor que aceptan el dominio de cada instalación | secreto `SITIO_URL` en Supabase |
| Base inicial: copia la **estructura** de la base de Tannery y los catálogos (planes, módulos), sin datos de personas | `scripts/plataforma/base-inicial.sh` |
| Primer administrador y los clubes demo | `supabase/plataforma/primer-admin.sql` |
| Migraciones nuevas a las dos bases (las de Tannery llevan `-- solo-tannery`) | `scripts/plataforma/aplica-migraciones.mjs` y la barrera `migraciones-para-dos-bases` |
| Flujo de GitHub que hace todo lo anterior | `.github/workflows/mi-club-fc.yml` |

## El día del lanzamiento (≈ 1 hora)

### 1. Comprar
- [ ] **Dominio.** Por ejemplo `miclubfc.mx`, y la app en `app.miclubfc.mx`.
- [ ] **Supabase:** un proyecto nuevo, plan **Pro**.
  - Región: la misma que Tannery.
  - Postgres 17.
  - Nombre: `mi-club-fc`.
- [ ] **Vercel:** un proyecto nuevo **en el mismo equipo** que TannerOs, importando el mismo repositorio `tannerycity/TannerOs`.

### 2. Datos del Supabase nuevo (Settings del proyecto)

| Qué | Dónde | Para |
|---|---|---|
| Project ref (las 20 letras de la URL) | Settings → General | GitHub |
| URL del proyecto `https://<ref>.supabase.co` | Settings → API | Vercel |
| Llave **publicable** `sb_publishable_...` (nunca la secreta) | Settings → API Keys | Vercel |
| Conexión **Session pooler** con la contraseña de la base | Connect → Session pooler | GitHub |
| Token de acceso personal | Account → Access Tokens | GitHub |

También la **conexión Session pooler de la base de Tannery**, que se usa **una sola vez** para copiar la estructura y luego se borra.

### 3. Secretos en GitHub (repo → Settings → Secrets and variables → Actions)

| Secreto | Valor |
|---|---|
| `MCFC_DB_URL` | Session pooler de Mi Club FC |
| `MCFC_PROJECT_REF` | ref de Mi Club FC |
| `MCFC_SUPABASE_TOKEN` | token de acceso |
| `TANNERY_DB_URL_LECTURA` | Session pooler de Tannery. **Bórralo después del paso 4** |

### 4. Preparar la base (GitHub → Actions → "Mi Club FC" → Run workflow → `preparar`)

El flujo hace esto:
- Copia la estructura y los catálogos de Tannery, sin datos de personas.
- Revisa que no se cuele ningún dato de personas.
- Sube las funciones del servidor.

Si la base ya tiene estructura, se detiene sin tocar nada.

→ Cuando termine en verde, **borra** `TANNERY_DB_URL_LECTURA`.

### 5. Ajustes del Supabase nuevo
- [ ] **Edge Functions → Secrets:**
  - `SITIO_URL=https://app.miclubfc.mx`
  - `RESEND_API_KEY`
  - `CORREO_REMITENTE="Mi Club FC <hola@miclubfc.mx>"`
  - `CORREO_RESPUESTA`
  - Si habrá cobro en línea del SaaS: `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET` y `MC_SITE_URL`.
- [ ] **Authentication → URL Configuration:**
  - Site URL: `https://app.miclubfc.mx`
  - Redirect URLs: `https://app.miclubfc.mx/**`
- [ ] **Authentication → Emails:** las plantillas de `supabase/templates/`, con SMTP de Resend del dominio nuevo.
- [ ] **Authentication → Password security:** activar *leaked password protection*.
- [ ] **Notificaciones push:** generar llaves VAPID nuevas y guardarlas en Vault como `vapid_public_key` y `vapid_private_key`, además de un `push_internal_token` nuevo. **No reutilices las de Tannery.**

### 6. Vercel (proyecto "Mi Club FC" → Settings → Environment Variables, en Production)

| Variable | Valor |
|---|---|
| `SUPABASE_URL` | `https://<ref>.supabase.co` |
| `SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_...` |
| `INSTALACION` | `plataforma` |
| `SITIO_URL` | `https://app.miclubfc.mx` |

Después:
- **Domains:** agrega `app.miclubfc.mx` y configura el DNS que pide Vercel.
- **Git:** Production Branch = `main`, la misma que TannerOs. Así los dos se publican juntos.
- Haz **Redeploy** una vez para que tome las variables.

### 7. Primer administrador y demo
1. Abre `https://app.miclubfc.mx` y crea tu cuenta con tu correo.
2. GitHub → Actions → "Mi Club FC" → Run workflow → `primer-admin`, con tu correo.
3. Quedas como administrador de la plataforma y se crean Halcones FC (con datos), Halcones FC · Sur y Club Nuevo (vacío).

### 8. Revisión final (10 minutos)
- [ ] `https://app.miclubfc.mx/` muestra la portada de Mi Club FC, no la de Tannery.
- [ ] `/demo/`: Presidencia entra a Halcones FC y puede cambiar a Sur; Familia entra al portal.
- [ ] Desde el admin de la plataforma, da de alta un club de prueba e invita a un staff. La liga del correo debe llevar a `app.miclubfc.mx`.
- [ ] `app.tannerycity.com` sigue igual.

## Ya en marcha: cómo se trabaja
- Cada cambio de pantallas entra a `main` y **los dos sitios se publican solos**.
- Cada migración se aplica a Tannery como hoy. Al entrar a `main`, el flujo "Mi Club FC" la aplica a la base de Mi Club FC.
  - Si sólo es para Tannery (sus datos, su club), lleva `-- solo-tannery` en sus primeras líneas.
  - La barrera `migraciones-para-dos-bases` no deja pasar una que nombre a Tannery sin esa marca.
- Si el flujo falla, la migración queda sin aplicar en Mi Club FC y GitHub avisa. Se corrige y se vuelve a correr "Mi Club FC" → `al-dia`.

## Lo que todavía no hace solo
- **Cobro automático de la suscripción** (Mercado Pago del SaaS). Mientras tanto, cobro por transferencia.
- **Analítica:** las métricas de uso y de la tienda sólo miden `app.tannerycity.com`. Mi Club FC no se mide hasta configurarle su propia cuenta.
