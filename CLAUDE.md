# xGol+ · notas para Claude

Panel de proyecciones de fútbol. Una sola página (`index.html`), datos en `data.json`, scripts de Node sin dependencias en `ops/`, robot en GitHub Actions. Producto que se va a **vender**.

## Ahorrar tokens (obligatorio)

- **Nunca leer `index.html` entero** (≈400 KB). Primero `MAPA.md` → ir a la línea con `Read` + `offset`/`limit`, o `grep -n "function nombre(" index.html`. Las líneas son largas: limitar con `cut -c1-400`.
- **Nunca leer `data.json`** (≈700 KB, bloqueado en `.claude/settings.json`). Consultarlo con node, p. ej. `node -e 'const d=require("./data.json");console.log(d.matches.length)'`.
- No abrir `web/` (es generado) ni `ops/static/img/`.
- Historial sin el bot: `git log --oneline --invert-grep --grep="Datos actualizados" -15`.
- Si se agregan o mueven funciones: `node ops/mapa.js` para regenerar `MAPA.md`.
- Respuestas cortas; no repetir código que no cambió.

## Reglas

- `data.json` lo escribe el robot: no editarlo a mano. Antes de hacer push: `git pull --rebase` (el bot sube cada hora).
- Después de cada cambio: `node ops/test.js` y `node ops/build-web.js`. Una función de cálculo nueva lleva su prueba en `ops/test.js`.
- Scripts de `ops/`: sin dependencias, primera línea `// qué hace` + `// Uso: ...`; si fallan, que no rompan `data.json` (ver `run-all.js`).
- Marca: colores y logo en `ops/brand.js`. Debe verse bien en teléfono. Textos en español con voseo, como el resto.
- Nunca presentarlo como servicio de apuestas ni prometer aciertos. Cifras de efectividad solo desde `node ops/efectividad.js`.

## Datos cifrados

Con el secreto `DATOS_KEY` puesto, `data.json` guarda en `pro` (cifrado, `ops/cifrado.js`) el análisis de los partidos sin terminar, `teamStats` y `teamRecent`. Para verlo en la compu: `node ops/cifrado.js ver <archivo fuera del repo>`. Nunca subir una copia abierta ni leer `clave-datos.txt` (está fuera del repo). Si se borra o cambia el secreto, el robot se frena a propósito.

## Alta de una liga

Va en: `ops/standings.js` (número y nombre de FotMob), `ops/refresh.js` (SL y LEAGUE), `ops/fotmobmap.js`, `ops/teamstats.js`, `ops/weather.js` y en `index.html` ESPN_SLUG, LGPAIS, LGFM, LGRATE (nivel, Premier = 1), COMPMAP y chCompOf. Si es segunda división, sumarla a `isSeg` para que no pese como primera en las copas. Historial: `ops/historial.js` (300 completos, hasta 1500 resumidos).

## Para la venta (pendiente, decide Rodrigo)

- Fuentes: FotMob y ESPN se leen de páginas públicas, sin licencia comercial → pasar a una API con licencia (API-Football, Sportmonks…). No sumar más scraping.
- Claude: el chat y la lectura de capturas usan `window.claude`, que solo existe dentro de claude.ai. Fuera de ahí → Edge Function de Supabase con la clave de la API de Claude **del lado del servidor**, nunca en el navegador.
- Hosting: GitHub Pages no admite uso comercial → Cloudflare Pages / Netlify (`web/` ya trae `_headers`).
- Repo público con `LICENSE` de todos los derechos reservados (decidido: público para que el robot siga cada hora gratis). Hosting en Cloudflare Pages: https://xgolplus.pages.dev/
- Supabase: `ops/supabase.sql` (cuentas y visitas) → `supabase-2.sql` → `supabase-3.sql` → `supabase-4.sql` (seguridad) → `supabase-5.sql` (plan Plus, ver `SUSCRIPCION.md`) → `supabase-6.sql` → `supabase-7.sql` (panel del dueño) → `supabase-8.sql` (el dueño siempre es Plus) → `supabase-9.sql` (colaboradores y afiliados) → `supabase-10.sql` (código de afiliado a mano) → `supabase-11.sql` (planes Básico, Pro y Pro anual) → `supabase-12.sql` (el dueño pone el plan a mano en Cuentas) → `supabase-13.sql` (códigos de descuento) → `supabase-14.sql` (los códigos no se pueden adivinar) → `supabase-15.sql` (código de creador = descuento + referido) → `supabase-16.sql` (cada pago guarda la comisión del afiliado al confirmarse) → … → `supabase-19.sql` (tarjeta con Polar, apagada; ver `SUSCRIPCION.md`) → `supabase-17.sql` (prueba gratis una vez por persona: correo, navegador y red) → `supabase-18.sql` (avisos al teléfono: `ops/push.js`, secreto `VAPID_PRIVATE_KEY`). Lo Plus se define en `ops/premium.js`: no sumar campos del análisis a `data.json` sin pasarlos por ahí. La clave en `index.html` es la pública (publishable); la `service_role` jamás va al repo.

## Skills del repo

`/actualizar-panel` · `/nueva-fuente` · `/revisar-panel` · `/efectividad`
