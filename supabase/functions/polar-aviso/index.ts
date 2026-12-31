// xGol+ · Edge Function "polar-aviso": Polar avisa acá cuando cobró o devolvió un pago. Revisa la firma y activa (o saca) el plan.
// Uso: crearla en Supabase → Edge Functions con el nombre "polar-aviso" y «Verify JWT» apagado (Polar no tiene sesión: lo que vale es la firma).
// Secretos: POLAR_AVISO (el secreto whsec_… del webhook) y POLAR_PRUEBA=1 mientras se use el entorno de prueba. En Polar, eventos: order.paid y order.refunded.

const env = (k: string) => Deno.env.get(k) ?? "";
const enc = new TextEncoder();
const b64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

// firma de Standard Webhooks: HMAC-SHA256 de «id.hora.cuerpo», con no más de 5 minutos de diferencia
async function firmaOk(h: Headers, cuerpo: string, secreto: string): Promise<boolean> {
  const id = h.get("webhook-id") ?? "", t = h.get("webhook-timestamp") ?? "", s = h.get("webhook-signature") ?? "";
  if (!secreto || !id || !/^\d{9,11}$/.test(t) || Math.abs(Date.now() / 1000 - Number(t)) > 300) return false;
  let clave: Uint8Array;
  try { clave = b64(secreto.trim().replace(/^whsec_/, "").replace(/-/g, "+").replace(/_/g, "/")); } catch { return false; }
  if (clave.length < 16) return false;
  const k = await crypto.subtle.importKey("raw", clave as BufferSource, { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  for (const x of s.split(" ")) {
    if (!x.startsWith("v1,")) continue;
    try { if (await crypto.subtle.verify("HMAC", k, b64(x.slice(3)) as BufferSource, enc.encode(`${id}.${t}.${cuerpo}`))) return true; } catch { /* firma mal escrita */ }
  }
  return false;
}

async function base(fn: string, args: unknown): Promise<string> {
  const clave = env("SUPABASE_SERVICE_ROLE_KEY");
  const r = await fetch(`${env("SUPABASE_URL")}/rest/v1/rpc/${fn}`, { method: "POST", headers: { apikey: clave, Authorization: `Bearer ${clave}`, "Content-Type": "application/json" }, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(`${fn} ${r.status}`);
  return String(await r.json());
}

// dólar paralelo para la comisión de los afiliados (misma fuente que ops/dolar.js); si no responde, el pago se activa igual
async function dolar(): Promise<number | null> {
  try {
    const r = await fetch("https://criptoya.com/api/usdt/bob/1", { signal: AbortSignal.timeout(2500) });
    const xs = Object.values(await r.json() as Record<string, { ask?: number }>).map((x) => Number(x?.ask)).filter((v) => v > 3 && v < 100).sort((a, b) => a - b);
    return xs.length >= 3 ? xs[Math.floor(xs.length / 2)] : null;
  } catch { return null; }
}

Deno.serve(async (req: Request) => {
  const out = (status: number, t = "") => new Response(t, { status });
  if (req.method !== "POST") return out(405);
  const cuerpo = await req.text();
  if (!await firmaOk(req.headers, cuerpo, env("POLAR_AVISO"))) return out(403);
  try {
    const e = JSON.parse(cuerpo), o = e?.data ?? {}, cobro = String(o.metadata?.cobro ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(cobro) || !o.id) return out(202, "no es de xGol+");
    let r = "sin cambios";
    if (e.type === "order.paid" && o.paid === true) {
      r = await base("polar_pagado", { p_orden: String(o.id), p_cobro: cobro, p_total: o.total_amount, p_moneda: o.currency, p_cliente: o.customer_id ?? o.customer?.id ?? null, p_tasa: env("POLAR_PRUEBA") === "1" ? null : await dolar() });
    } else if (e.type === "order.refunded" && o.status === "refunded") { // las devoluciones parciales no sacan el plan
      r = await base("polar_devuelto", { p_orden: String(o.id), p_cobro: cobro });
      if (r === "falta") return out(503, r); // todavía no llegó el aviso del cobro: Polar reintenta
    }
    console.log(e.type, r);
    return out(202, r);
  } catch (x) {
    console.error("polar-aviso", (x as Error).message);
    return out(500); // Polar reintenta hasta 10 veces
  }
});
