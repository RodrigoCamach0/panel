// xGol+ · Edge Function "pagar": abre el pago con tarjeta en Polar y devuelve el enlace. El precio lo calcula la base (tarjeta_inicio), nunca el navegador.
// Uso: crearla en Supabase → Edge Functions con el nombre "pagar" y «Verify JWT» apagado (la sesión la revisa la base en cada pedido).
// Secretos: POLAR_TOKEN, POLAR_BASICO, POLAR_PRO, POLAR_ANUAL (id de cada producto). POLAR_PRUEBA=1 usa el entorno de prueba y solo deja pagar al dueño.

const env = (k: string) => Deno.env.get(k) ?? "";
const PRUEBA = env("POLAR_PRUEBA") === "1";
const API = PRUEBA ? "https://sandbox-api.polar.sh" : "https://api.polar.sh";
const WEB = "https://xgolplus.pages.dev";
const ORIGENES = [WEB, "https://rodrigocamach0.github.io"];
const PRODUCTO: Record<string, string> = { plus_mes: env("POLAR_BASICO"), pro_mes: env("POLAR_PRO"), plus_anio: env("POLAR_ANUAL") };

function cors(o: string | null): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": o && ORIGENES.includes(o) ? o : WEB,
    "Access-Control-Allow-Headers": "authorization, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

Deno.serve(async (req: Request) => {
  const h = cors(req.headers.get("Origin"));
  const out = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...h, "Content-Type": "application/json" } });
  if (req.method === "OPTIONS") return new Response("ok", { headers: h });
  if (req.method !== "POST") return out(405, { msg: "método" });
  const auth = req.headers.get("Authorization") ?? "";
  if (!/^Bearer\s+\S+/.test(auth)) return out(401, { msg: "Iniciá sesión para pagar." });
  let b: { plan?: string; promo?: string };
  try { b = await req.json(); } catch { return out(400, { msg: "Pedido no válido." }); }
  const plan = String(b?.plan ?? ""), producto = Object.hasOwn(PRODUCTO, plan) ? PRODUCTO[plan] : "";
  if (!producto || !env("POLAR_TOKEN")) return out(503, { msg: "El pago con tarjeta todavía no está disponible. Podés pagar con Yape." });
  try {
    // la base revisa la sesión, el interruptor y el código, y fija el precio
    const r = await fetch(`${env("SUPABASE_URL")}/rest/v1/rpc/tarjeta_inicio`, {
      method: "POST",
      headers: { apikey: env("SUPABASE_ANON_KEY"), Authorization: auth, "Content-Type": "application/json" },
      body: JSON.stringify({ p_plan: plan, p_promo: b.promo ? String(b.promo).slice(0, 20) : null }),
    });
    const c = await r.json().catch(() => null);
    if (r.status === 401) return out(401, { msg: "La sesión venció: volvé a entrar." });
    if (!r.ok || !c?.cobro) return out(400, { msg: c?.code === "P0001" ? c.message : "No se pudo iniciar el pago. Probá de nuevo." });
    if (PRUEBA && !c.admin) return out(403, { msg: "El pago con tarjeta todavía no está disponible. Podés pagar con Yape." });
    const p = await fetch(`${API}/v1/checkouts/`, {
      method: "POST",
      headers: { Authorization: `Bearer ${env("POLAR_TOKEN")}`, "Polar-Version": "2026-10", "Content-Type": "application/json" },
      body: JSON.stringify({
        products: [producto],
        prices: { [producto]: [{ amount_type: "fixed", price_amount: c.centavos, price_currency: "usd" }] },
        currency: "usd",
        external_customer_id: c.uid,
        customer_email: c.email,
        allow_discount_codes: false, // los códigos de xGol+ ya están en el precio
        metadata: { cobro: c.cobro },
        success_url: `${WEB}/?pago=tarjeta`,
        return_url: `${WEB}/`,
      }),
    });
    const j = await p.json().catch(() => null);
    if (!p.ok || !/^https:\/\//.test(j?.url ?? "")) {
      console.error("polar", p.status, JSON.stringify(j?.detail ?? j?.error ?? "").slice(0, 300));
      return out(502, { msg: "No se pudo abrir el pago con tarjeta. Probá en un rato o pagá con Yape." });
    }
    return out(200, { url: j.url });
  } catch (e) {
    console.error("pagar", (e as Error).message);
    return out(502, { msg: "No se pudo abrir el pago con tarjeta. Probá en un rato o pagá con Yape." });
  }
});
