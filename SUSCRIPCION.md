# xGol+ · plan Plus

## Cómo funciona

| | Gratis | Plus |
|---|---|---|
| Partidos, probabilidades 1X2 y resultados en vivo | ✓ | ✓ |
| Análisis completo (marcador probable, goles, córners y tarjetas esperados, alineaciones, previa, forma, cara a cara) | 3 partidos por día, con cuenta | todos |
| Leer capturas | 1 por día | 10 por día |
| Precio | 0 | 4,99 USD al mes o 39,99 USD al año, en Bs al dólar paralelo (automático cada hora, CriptoYa USDT/BOB P2P) |
| Prueba | | 7 días, una vez por cuenta |

- **Lo Plus no está en la web pública.** Con la variable `PREMIUM=1`, `build-web.js` saca de `web/data.json` el pronóstico completo, la previa, las alineaciones, el cara a cara, los promedios de los equipos y la forma (ver `ops/premium.js`).
  - El robot sube esa parte a la tabla `analisis` de Supabase (`ops/subir-analisis.js`).
  - El panel la pide con `ver_analisis()`, que revisa el plan antes de responder.
- **Pago con Yape, sin cobro automático:**
  1. El usuario paga con el QR y escribe el número de transacción del comprobante en el panel.
  2. Vos lo ves en *Mi cuenta → Pagos de Yape* (o en el aviso amarillo de arriba).
  3. Revisás que el pago llegó en tu app de Yape y tocás «Activar».
  4. Si renueva antes de vencer, los días se suman.
- **Vencimiento:** el panel avisa 3 días antes. Al vencer vuelve solo al plan Gratis.
- **Seguridad:** la tabla `suscripciones` solo la escriben funciones del servidor que revisan quién llama. Nadie puede darse Plus desde el navegador; está probado con 43 casos.
- **Polar, más adelante:** su webhook (una Edge Function con `service_role`) va a escribir en la misma tabla, con `proveedor = 'polar'` y `cliente_id`.

## A mano (Rodrigo), en este orden

1. **QR:** guardá la imagen de tu QR de Yape como `ops/static/img/yape-qr.png`. El QR suele mostrar tu nombre, y la página es pública.
2. **Supabase → SQL Editor:** corré `ops/supabase-5.sql` (después de `supabase-4.sql`) y luego `ops/supabase-6.sql` (precios 4,99 / 39,99 y monto en Bs en cada aviso).
3. **Hacete administrador** con esta línea en el SQL Editor, cambiando el correo por el tuyo:
   `insert into public.admins (user_id) select id from auth.users where email = 'TU_CORREO' on conflict do nothing;`
4. **Cambio del día:** se toma solo cada hora (`ops/dolar.js`). Si querés otro valor, cargalo en *Mi cuenta → Pagos de Yape*: manda el más reciente.
5. **GitHub → Settings → Secrets and variables → Actions:**
   - Secreto `SUPABASE_SERVICE_ROLE_KEY`: la clave secreta de Supabase (*Project Settings → API Keys → secret*). Solo vive ahí; nunca la pegues en el chat ni en el repo.
6. **Probar:** esperá una corrida del robot. En el registro tiene que decir «subir-analisis: N partidos subidos».
7. **Encender Plus:** en GitHub, *Variables*, creá `PREMIUM` = `1`. Desde la próxima corrida la web pública queda en la versión gratis.
   - Si algún día falla la subida a Supabase, el robot publica la versión completa para que el panel no quede vacío.
8. **Repo privado** (ver `SEGURIDAD.md`): mientras sea público, `data.json` del repo tiene todo.
