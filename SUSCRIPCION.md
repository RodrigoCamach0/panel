# xGol+ · plan Plus

## Cómo funciona

| | Gratis | Básico | Pro / Pro anual |
|---|---|---|---|
| Partidos, probabilidades 1X2 y resultados en vivo | ✓ | ✓ | ✓ |
| Destacados de hoy y mañana (las 3 jugadas más claras; sin cuenta se ven bloqueados) | ✓ con cuenta | ✓ | ✓ |
| Mayor probabilidad de los partidos por jugarse | — | ✓ | ✓ |
| Otros mercados (córners, tarjetas, tiros), marcador probable, por qué y riesgo | — | ✓ | ✓ |
| Estadísticas: últimos 5, investigación previa, alineaciones y cara a cara | ✓ | ✓ | ✓ |
| Chat de cada partido y probabilidad con alineaciones confirmadas | — | — | ✓ |
| Leer capturas por día | 1 | 3 | 10 |
| Precio | 0 | 4,99 USD al mes (`plus_mes`) | 9,99 USD al mes (`pro_mes`) o 39,99 USD al año (`plus_anio`) |
| Prueba | | | 7 días de Pro, una vez por cuenta (es la única forma de probar gratis: ya no hay «análisis gratis por día») |

Precios en Bs al dólar paralelo (automático cada hora, CriptoYa USDT/BOB P2P). Dueño, colaboradores y afiliados son Pro. El nivel lo da `nivel_de()` en `ops/supabase-11.sql`; la página lo usa para mostrar u ocultar (Básico recibe el mismo paquete de análisis que Pro; la diferencia, el chat y la probabilidad con alineaciones, es de pantalla).

- **Lo Plus no está en la web pública.** Con la variable `PREMIUM=1`, `build-web.js` saca de `web/data.json` el pronóstico completo, el guion y los promedios que usa el modelo (ver `ops/premium.js`). Las estadísticas (alineaciones, cara a cara, forma reciente) son públicas.
  - El robot sube esa parte a la tabla `analisis` de Supabase (`ops/subir-analisis.js`).
  - El panel la pide con `ver_analisis()`, que revisa el plan antes de responder.
- **Pago con Yape, sin cobro automático:**
  1. El usuario paga con el QR y escribe el número de transacción del comprobante en el panel.
  2. Vos lo ves en *Mi cuenta → Pagos de Yape* (o en el aviso amarillo de arriba).
  3. Revisás que el pago llegó en tu app de Yape y tocás «Activar».
  4. Si renueva antes de vencer, los días se suman.
  - También podés poner el plan a mano en *Panel del equipo → Cuentas* (`ops/supabase-12.sql`) y crear códigos de descuento en *Códigos* (`ops/supabase-13.sql`).
  - **Código de creador** (`ops/supabase-15.sql`): en *Equipo* le ponés al afiliado un código a mano (ej. `CHISITO`) y en *Códigos* creás un descuento con el mismo nombre. Quien lo escribe al pagar recibe el descuento y queda como referido del afiliado; si entró por su enlace, el código ya aparece puesto y el aviso de fin de prueba lo recuerda.
  - **Comisión guardada** (`ops/supabase-16.sql`): al confirmar un pago se guarda el afiliado y su % de ese momento. Si después le cambiás el % en *Equipo*, cuenta solo para los pagos nuevos; lo que ya ganó no cambia.
- **Vencimiento:** el panel avisa 3 días antes. Al vencer vuelve solo al plan Gratis.
- **Seguridad:** la tabla `suscripciones` solo la escriben funciones del servidor que revisan quién llama. Nadie puede darse Plus desde el navegador; está probado con 43 casos.
- **Tarjeta con Polar (`ops/supabase-19.sql`), apagada hasta que aprueben la cuenta:** la función `pagar` abre el cobro con el precio que calcula la base y `polar-aviso` activa el plan cuando Polar confirma, con firma. Un pago = un plazo, sin renovación automática. Ver «Tarjeta con Polar».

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

## Tarjeta con Polar, en este orden

Primero todo en el entorno de prueba (sandbox.polar.sh, sin plata real); después se repite en polar.sh. Las claves van solo en Supabase, nunca en el chat ni en el repo.

1. **Cuenta real:** en polar.sh creá la organización xGol+ y pedí la revisión con tus datos y tu banco. Describilo tal cual es: «suscripción a una web de estadísticas y probabilidades de fútbol y básquet; no se reciben apuestas ni se prometen resultados».
2. **Cuenta de prueba:** en sandbox.polar.sh creá otra organización y tres productos de **pago único** (no suscripción) en USD: Básico 30 días (4,99), Pro 30 días (9,99) y Pro 365 días (39,99).
3. **Token:** *Settings → Access Tokens*, solo con el permiso `checkouts:write`.
4. **Supabase → SQL Editor:** corré `ops/supabase-19.sql`.
5. **Supabase → Edge Functions:** creá `PEGAR` (así quedó publicada la función `pagar`; la página la busca con ese nombre) y `polar-aviso` pegando `supabase/functions/<nombre>/index.ts`, las dos con «Verify JWT» apagado.
6. **Webhook en Polar:** *Settings → Webhooks*, formato Raw, dirección `https://lcvqqmtdeygatosmscxp.supabase.co/functions/v1/polar-aviso`, eventos `order.paid` y `order.refunded`. Copiá el secreto.
7. **Supabase → Edge Functions → Secrets:** `POLAR_TOKEN`, `POLAR_AVISO` (secreto del webhook), `POLAR_BASICO`, `POLAR_PRO`, `POLAR_ANUAL` (id de cada producto) y `POLAR_PRUEBA` = `1`.
8. **Probar, lo ve solo el dueño:** `update public.ajustes set v = '{"on": false, "prueba": true}' where k = 'tarjeta';` y pagá con la tarjeta de prueba 4242 4242 4242 4242.
9. **Abrir a todos,** con la cuenta real aprobada: repetí productos, token y webhook en polar.sh, cambiá los secretos, borrá `POLAR_PRUEBA` y corré `update public.ajustes set v = '{"on": true, "prueba": false}' where k = 'tarjeta';`

- **Apagar:** la misma línea con `"on": false`. Yape sigue igual.
- **Devolver un pago:** desde Polar, completo; el plan se ajusta solo.
- Un pago con monto raro queda «pendiente» en el panel de pagos para que lo mires.
