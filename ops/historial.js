// Tamaño del historial: los 300 partidos más nuevos quedan completos y los anteriores resumidos (lo que hace falta para la efectividad), hasta 1500.
// Uso: require('./historial.js').recortar(data.history) — la lista tiene que venir ordenada del más nuevo al más viejo.
const COMPLETOS=300,TOTAL=1500,PR=['tv','H','D','A','B','O','O4','score','lh','la','at','late','rebuilt','ult'];
function resumir(h){if(h.res)return h;const P=h.pred||{},pred={};for(const k of PR)if(P[k]!==undefined)pred[k]=P[k];const o={date:h.date,time:h.time,comp:h.comp,home:h.home,away:h.away,score:h.score,pred,res:1};if(h.grd)o.grd=h.grd;
 // sin nota todavía: se guardan las estadísticas para poder calificarlo
 else if(h.stats)o.stats=h.stats;return o}
// un partido sin calificar no se pierde nunca por falta de estadísticas; lo ya calificado conserva su nota
function recortar(L){return L.slice(0,TOTAL).map((h,i)=>i<COMPLETOS?h:resumir(h))}
module.exports={recortar,resumir,COMPLETOS,TOTAL};
