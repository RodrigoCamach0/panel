# xGol+ · seguridad

Qué está hecho en el código y qué hay que hacer a mano (no se puede automatizar porque pide tu cuenta, contraseña o un código).

## Hecho en el repo

- **Historial de git revisado** (todas las ramas): no hay claves secretas. Solo aparece la clave *publishable* de Supabase, que es pública a propósito.
- **`ops/supabase-4.sql`**: RLS en todas las tablas, permisos mínimos y topes.
  - `estado_usuario`: cada uno ve y cambia solo lo suyo. `anon` no tiene acceso.
  - `visitas`: solo se suman filas, nadie puede leerlas. Tope de 3000 por hora (las de más se descartan). Se arregla el choque entre las dos versiones de la tabla.
  - `consultas`: solo se pueden mandar, no leer.
    - Topes: 60 por hora entre todos, 20 por hora sin cuenta, y 5 por hora o 20 por día por cuenta.
    - Un mensaje repetido no entra.
  - `cierres_comunes`: lectura pública (resultados de partidos, sin `autor`). Sumar requiere cuenta, con tope de 40 por hora. Nadie puede cambiar ni borrar.
  - `uso_claude`: cuenta cuántas veces usó cada persona la lectura de capturas por día. Solo la escribe la función `claude_sumar_uso()`.
- **Edge Function `supabase/functions/claude`**: lee capturas con la API de Claude del lado del servidor.
  - Exige sesión iniciada y tiene un límite por día (10 por defecto).
  - El pedido a Claude está fijo en el servidor, así que no sirve como acceso libre a Claude.
  - La clave nunca va al navegador ni al repo.
- **CSP completa** en `_headers` (la arma `ops/build-web.js`):
  - Scripts: solo los propios o con huella sha256.
  - Conexiones: solo a Supabase, ESPN y API-Football.
  - Letras de Google Fonts.
  - Probada sin violaciones en computadora y teléfono.
- **Dependabot** para las acciones del robot (`.github/dependabot.yml`).
- **`ops/supabase-14.sql`** (revisión del 2026-12-05): para probar un código de descuento hay que iniciar sesión, con un tope de 10 intentos por hora por cuenta. Así no se puede adivinar el del 90 %. Revisados también: todas las funciones `admin_*` exigen ser dueño, todo lo que escribe un usuario se muestra escapado en la página, el robot no corre con pedidos de afuera, y GitHub tiene activado el bloqueo de claves al subir.

## A mano (Rodrigo)

1. **Repo privado**: GitHub → Settings → General → Danger Zone → *Change visibility*.
   - Antes, configurá Cloudflare Pages (punto 5), porque GitHub Pages gratis no publica repos privados.
2. **2FA** (verificación en dos pasos) en GitHub, Supabase, Cloudflare y Gmail, incluida xgolplus.soporte. Guardá los códigos de recuperación fuera de la computadora.
3. **Supabase → Authentication → URL Configuration**:
   - *Site URL* = tu dominio final (por ejemplo `https://xgol.pages.dev/`).
   - *Redirect URLs*: ese dominio con `/**`, y mientras tanto `https://rodrigocamach0.github.io/panel/**`.
   - Borrá las que ya no uses.
4. **Supabase → SQL Editor**: corré `ops/supabase-4.sql`. Al final del archivo hay dos consultas de revisión; todo tiene que dar `rls = true`.
5. **GitHub → Settings → Secrets and variables → Actions**:
   - *Secrets*: `CLOUDFLARE_API_TOKEN` (token con permiso *Cloudflare Pages: Edit*) y `CLOUDFLARE_ACCOUNT_ID`.
   - *Variables* (opcionales): `CF_PROJECT` si querés otro nombre que `xgolplus`, y `SITE_URL` si usás un dominio propio. Sin ellas la web queda en `https://xgolplus.pages.dev/`; el robot crea el proyecto solo la primera vez.
   - Mientras el repo sea público también se sigue publicando en GitHub Pages; al hacerlo privado queda solo Cloudflare.
6. **Edge Function de Claude** (con la CLI de Supabase en tu computadora):
   - Ejecutá `supabase login`, después `supabase link --project-ref lcvqqmtdeygatosmscxp`.
   - Ejecutá `supabase secrets set ANTHROPIC_API_KEY=...` con la clave de console.anthropic.com. Ponele un tope de gasto mensual allá.
   - Opcional: `supabase secrets set ORIGENES=https://tu-dominio,https://rodrigocamach0.github.io` y `CLAUDE_LIMITE_DIA=10`.
   - Publicala con `supabase functions deploy claude`.
7. **GitHub → Settings → Code security**: activá *Secret scanning* y *Push protection*. En repo privado pueden pedir GitHub Advanced Security; si no aparecen, queda el escaneo de este archivo.
