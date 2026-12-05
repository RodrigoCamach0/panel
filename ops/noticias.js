// Escribe una noticia corta («Final: A 2-1 B») por cada partido terminado de los últimos 7 días, con lo que dejaron las estadísticas (tiros, posesión, expulsiones). Sin IA y sin costo.
// Uso: node noticias.js   (lo corre run-all.js después de livestats.js; trabaja sobre data.json de la misma carpeta)
const fs = require('fs'), path = require('path');
const DIAS = 7, MAX = 40;

const num = n => ['cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once'][n] || String(n);
// hora del partido en Bolivia (-04:00), como el resto del panel
const inicio = m => new Date(`${m.date}T${(m.time || '12:00').slice(0, 5)}:00-04:00`);

// texto de un partido terminado: quién ganó y el dato que más llama la atención
function cuerpo(m) {
  const [a, b] = String(m.score).split('-').map(Number), H = m.home, A = m.away;
  let s;
  if (a === b) s = `${H} y ${A} empataron ${a}-${b}`;
  else {
    const w = a > b ? H : A, l = a > b ? A : H, gw = Math.max(a, b), gl = Math.min(a, b);
    s = `${w} ${gw - gl >= 3 ? 'goleó' : 'le ganó'} ${gw}-${gl} a ${l}${a > b ? '' : ' de visitante'}`;
  }
  const S = m.stats && m.stats.home && m.stats.away ? m.stats : null, extra = [];
  if (S) {
    const sh = S.home.shots, sa = S.away.shots, ph = S.home.possession, pa = S.away.possession;
    if (a !== b && sh != null && sa != null && ph != null && pa != null) {
      const [ws, ls, lp, l] = a > b ? [sh, sa, pa, A] : [sa, sh, ph, H];
      if (ls > ws && lp > 50) extra.push(`pese a que ${l} tiró ${ls} veces y tuvo el ${Math.round(lp)} % de la pelota`);
      else if (ws >= 8 && ws >= ls * 1.5) extra.push(`con ${ws} tiros contra ${ls}`);
    } else if (a === b && sh != null && sa != null && Math.abs(sh - sa) >= 6) {
      const [mas, ms, mn] = sh > sa ? [H, sh, sa] : [A, sa, sh];
      extra.push(`aunque ${mas} tiró ${ms} veces contra ${mn}`);
    }
  }
  let t = s + (extra.length ? ', ' + extra[0] : '') + '.';
  if (S) for (const [eq, x] of [[H, S.home], [A, S.away]]) if (x.reds > 0 && x.reds < 4) t += ` ${eq} terminó con ${num(11 - x.reds)}.`;
  return t;
}

// lista de noticias: las automáticas de los partidos terminados + las que ya había (las escritas a mano se conservan)
function armar(d, ahora = new Date()) {
  const desde = ahora - DIAS * 864e5, vistos = new Map();
  for (const m of [...(d.history || []), ...(d.matches || []).filter(m => /final/i.test(m.status || ''))]) {
    if (!m || !m.score || !/^\d+-\d+$/.test(String(m.score)) || !m.home || !m.away || !m.date) continue;
    const t0 = inicio(m); if (isNaN(t0) || t0 < desde || t0 > ahora) continue;
    const k = `${m.date}|${m.home}|${m.away}`, prev = vistos.get(k);
    if (!prev || (!prev.stats && m.stats) || (!prev.url && m.url)) vistos.set(k, { ...prev, ...m, stats: m.stats || (prev && prev.stats), url: m.url || (prev && prev.url) });
  }
  const auto = [...vistos.values()].map(m => {
    const fin = m.stats && m.stats.updated && new Date(m.stats.updated) > inicio(m) ? new Date(m.stats.updated) : new Date(+inicio(m) + 2 * 36e5);
    const url = m.url || (m.stats && m.stats.srcUrl) || '';
    return { time: new Date(Math.min(+fin, +ahora)).toISOString(), kind: 'resultado', comp: m.comp || '', team: m.home, title: `Final: ${m.home} ${m.score} ${m.away}`, body: cuerpo(m), src: m.stats ? (m.url ? 'ESPN y FotMob' : 'ESPN') : 'FotMob', url, auto: true };
  });
  const titulos = new Set(auto.map(n => n.title));
  const viejas = (d.news || []).filter(n => n && !n.auto && !titulos.has(n.title) && new Date(n.time) >= desde);
  return [...auto, ...viejas].sort((x, y) => new Date(y.time) - new Date(x.time)).slice(0, MAX);
}

if (require.main === module) {
  const f = path.join(__dirname, 'data.json'), d = JSON.parse(fs.readFileSync(f, 'utf8'));
  const antes = (d.news || []).length; d.news = armar(d);
  fs.writeFileSync(f, JSON.stringify(d, null, 1));
  console.log(`noticias: ${d.news.filter(n => n.auto).length} automáticas, ${d.news.length} en total (antes ${antes})`);
}
module.exports = { armar, cuerpo };
