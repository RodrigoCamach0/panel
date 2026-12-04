// xGol+ · Edge Function "claude": lee capturas de partidos con la API de Claude, del lado del servidor.
// Uso: supabase functions deploy claude   ·   supabase secrets set ANTHROPIC_API_KEY=...   (la clave nunca va al navegador ni al repo)
// Opcionales: CLAUDE_MODEL (por defecto claude-sonnet-5-5), CLAUDE_LIMITE_DIA (tope máximo, por defecto 10), ORIGENES (lista separada por comas).
// Exige sesión iniciada (JWT de Supabase) y cuenta los usos por usuario y por día con claude_uso() de supabase-5.sql (gratis 1, Plus 10).
// No es un proxy general de Claude: el texto del pedido está fijo acá; el navegador solo manda la imagen.

const KEY = Deno.env.get("ANTHROPIC_API_KEY") ?? "";
const MODEL = Deno.env.get("CLAUDE_MODEL") ?? "claude-sonnet-5-5";
const LIMITE = Number(Deno.env.get("CLAUDE_LIMITE_DIA") ?? "10");
const SB_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SB_ANON = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const ORIGENES = (Deno.env.get("ORIGENES") ?? "https://xgolplus.pages.dev,https://rodrigocamach0.github.io,http://localhost:8765")
  .split(",").map((s) => s.trim()).filter(Boolean);
const MAX_IMG = 4_500_000; // bytes en base64 (~3,3 MB de imagen)
const TIPOS = ["image/png", "image/jpeg", "image/webp", "image/gif"];

const PROMPT = `Sos un lector de capturas de pantalla de partidos de fútbol. Extraé CADA partido y la condición estadística que aparece para él. Ignorá montos de dinero, cuotas y botones. Devolvé SOLO JSON con esta forma: {"items":[{"home":"equipo local tal como aparece","away":"equipo visitante","date":"DD/MM/AAAA o vacío","time":"HH:MM o vacío","condition":"la condición tal como aparece (texto)","type":"uno de: 1, X, 2, 1X, X2, 12, tot_over, tot_under, home_over, away_over, home_under, away_under, btts_yes, btts_no, other","line":número de la línea si la hay (ej. 0.5, 2.5) o null,"unclear":"qué no se ve claro, o vacío"}]}. Reglas: "Doble oportunidad 1X" es 1X; "Total de goles del <equipo>: Más de 0.5" es home_over o away_over según si ese equipo es local o visitante, con line 0.5; "Más de 2.5 goles" es tot_over con line 2.5; "Ambos equipos marcan: Sí" es btts_yes. Si la imagen no muestra partidos de fútbol, devolvé {"items":[]}.`;

function cors(origin: string | null): Record<string, string> {
  const ok = origin && ORIGENES.includes(origin) ? origin : ORIGENES[0];
  return {
    "Access-Control-Allow-Origin": ok,
    "Access-Control-Allow-Headers": "authorization, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}
const out = (status: number, body: unknown, h: Record<string, string>) =>
  new Response(JSON.stringify(body), { status, headers: { ...h, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  const h = cors(req.headers.get("Origin"));
  if (req.method === "OPTIONS") return new Response("ok", { headers: h });
  if (req.method !== "POST") return out(405, { error: "método" }, h);
  if (!KEY) return out(503, { error: "sin_clave", msg: "La lectura de capturas no está configurada." }, h);

  // 1) sesión: el JWT del usuario (Supabase ya lo verifica si la función se publica con verificación de JWT)
  const auth = req.headers.get("Authorization") ?? "";
  if (!/^Bearer\s+\S+/.test(auth)) return out(401, { error: "sesion", msg: "Iniciá sesión para leer capturas." }, h);

  // 2) límite diario: suma 1 con la sesión del propio usuario (no hace falta service_role)
  const r = await fetch(`${SB_URL}/rest/v1/rpc/claude_uso`, {
    method: "POST",
    headers: { apikey: SB_ANON, Authorization: auth, "Content-Type": "application/json" },
    body: "{}",
  });
  if (r.status === 401 || r.status === 403) return out(401, { error: "sesion", msg: "La sesión venció: volvé a entrar." }, h);
  if (!r.ok) return out(500, { error: "uso", msg: "No se pudo revisar tu límite. Probá en un rato." }, h);
  const u = await r.json() as { usos: number; limite: number; plus: boolean };
  const usos = Number(u.usos), limite = Math.min(Number(u.limite) || 1, LIMITE);
  if (usos > limite) {
    const msg = u.plus ? `Llegaste al límite de ${limite} lecturas por día. Mañana se renueva.` : `Con el plan Gratis tenés ${limite} lectura por día. Con Plus, ${LIMITE}.`;
    return out(429, { error: "limite", msg, usos, limite, plus: u.plus }, h);
  }

  // 3) la imagen
  let body: { imagen?: string; tipo?: string };
  try { body = await req.json(); } catch { return out(400, { error: "json" }, h); }
  const img = String(body.imagen ?? "").replace(/^data:[^,]+,/, "");
  const tipo = String(body.tipo ?? "image/png");
  if (!img || img.length > MAX_IMG || !/^[A-Za-z0-9+/=]+$/.test(img)) return out(400, { error: "imagen", msg: "La imagen no sirve o pesa demasiado." }, h);
  if (!TIPOS.includes(tipo)) return out(400, { error: "tipo", msg: "Usá una imagen PNG, JPG o WEBP." }, h);

  // 4) Claude
  const c = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 2000,
      messages: [{ role: "user", content: [
        { type: "image", source: { type: "base64", media_type: tipo, data: img } },
        { type: "text", text: PROMPT },
      ] }],
    }),
  });
  if (c.status === 429) return out(429, { error: "rate_limited", msg: "Demasiados pedidos seguidos: esperá un momento." }, h);
  if (!c.ok) return out(502, { error: "claude", msg: "No se pudo leer la imagen. Probá de nuevo." }, h);
  const j = await c.json();
  const txt: string = (j.content ?? []).filter((b: { type: string }) => b.type === "text").map((b: { text: string }) => b.text).join("");
  const m = txt.match(/\{[\s\S]*\}/);
  let items: unknown[] = [];
  try { items = m ? (JSON.parse(m[0]).items ?? []) : []; } catch { items = []; }
  return out(200, { items: Array.isArray(items) ? items.slice(0, 40) : [], usos, limite }, h);
});
