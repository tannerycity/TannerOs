# Mi Club FC · Lanzamiento (un sitio, dos dominios, dos bases)

Última actualización: 30/12/2026.

**La idea:** un solo código y **un solo proyecto de Vercel** (TannerOs, el de siempre) sirve los dos dominios. La app ve por qué dominio entraron y elige la marca y la base:

| Dominio | Marca | Base (Supabase) |
|---|---|---|
| app.tannerycity.com | Tannery | `pacnegivzgxpanphrnwp` (cuenta de Tannery) |
| app.miclubfc.mx | Mi Club FC | `wnagtxybxofzeaabdgfm` (cuenta fcmiclub, organización "Mi Club FC", plan gratis) |

- Cuando un cambio entra a `main`, Vercel publica **una vez** y llega a los dos dominios.
- El flujo de GitHub **"Mi Club FC"** aplica a su base las migraciones y las funciones del servidor nuevas.
- Ningún dato de Tannery (jugadores, familias, usuarios, pagos) pasa a Mi Club FC.
- Costo extra: $0. Supabase Pro (~25 USD/mes) cuando entre el primer club que pague.

Dónde vive la elección por dominio: `v2/config-supabase.js` (navegador) y `api/_instalacion.js` (servidor). Los dos dicen lo mismo; `scripts/qa-dos-dominios.mjs` lo revisa.

## Lo que ya está listo en el código

| Pieza | Dónde |
|---|---|
| Conexión a Supabase en un solo archivo, elige por dominio | `v2/config-supabase.js`, `scripts/construir.mjs` |
| Sin marca de Tannery para otros clubes; portada y SEO de Mi Club FC | `INSTALACION=plataforma` |
| Ligas que se mandan (invitaciones, visorías, credenciales, en vivo) con el dominio de cada instalación | `SITIO_URL` |
| Funciones del servidor que aceptan el dominio de cada instalación | secreto `SITIO_URL` en Supabase |
| Base inicial: copia la **estructura** de la base de Tannery y los catálogos (planes, módulos), sin datos de personas | `scripts/plataforma/base-inicial.sh` |
| Primer administrador y los clubes demo | `supabase/plataforma/primer-admin.sql` |
| Migraciones nuevas a las dos bases (las de Tannery llevan `-- solo-tannery`) | `scripts/plataforma/aplica-migraciones.mjs` y la barrera `migraciones-para-dos-bases` |
| Flujo de GitHub que hace todo lo anterior | `.github/workflows/mi-club-fc.yml` |

## El día del lanzamiento (≈ 1 hora)

### 1. Ya hecho ✅
- [x] Dominio `miclubfc.mx` (GoDaddy).
- [x] Gmail `fcmiclub@gmail.com` y su cuenta de Supabase, organización "Mi Club FC" (Free), proyecto `mi-club-fc` (`wnagtxybxofzeaabdgfm`, East US Ohio).
- [x] `tannery.city.1850@gmail.com` invitado como **Developer** (no cuenta para el límite de proyectos gratis).
- **No** se crea otro proyecto de Vercel ni otro repositorio.

### 2. Datos del Supabase nuevo (Settings del proyecto)

| Qué | Dónde | Para |
|---|---|---|
| Project ref (las 20 letras de la URL) | Settings → General | GitHub |
| URL del proyecto `https://<ref>.supabase.co` | Settings → API | Ya está en el código |
| Llave **publicable** `sb_publishable_...` (nunca la secreta) | Settings → API Keys | El código (paso 6) |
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

### 6. El dominio (Vercel TannerOs + GoDaddy)
1. La **llave publicable** de Mi Club FC (Settings → API Keys → `sb_publishable_...`) va en `v2/config-supabase.js` y `api/_instalacion.js` (campo `llave` de `MI_CLUB_FC`). Sin ella, miclubfc.mx muestra Tannery a propósito.
2. Vercel → proyecto **TannerOs** → Settings → **Domains** → Add:
   - `app.miclubfc.mx`
   - `miclubfc.mx` y `www.miclubfc.mx` → que **redirijan** a `app.miclubfc.mx`
3. GoDaddy → miclubfc.mx → **DNS** → los registros que pida Vercel (normalmente un `CNAME` `app` → `cname.vercel-dns.com` y un `A` `@` → la IP que indique Vercel).
4. **No** hace falta ninguna variable nueva en Vercel.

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
