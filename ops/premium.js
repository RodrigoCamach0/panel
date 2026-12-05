// Qué parte de data.json es del plan Plus: el análisis completo de cada partido. Lo usan subir-analisis.js (lo sube a Supabase) y build-web.js (lo saca de la web pública).
// Uso: const P=require('./premium.js'); P.bundle(partido,datos) · P.strip(datos)
// Público (gratis): lista de partidos, probabilidad 1X2, resultados (con el pronóstico completo de los partidos terminados), tablas, historial, aprendizajes y las estadísticas que muestra cualquier sitio: alineaciones, cara a cara y forma reciente.
// Plus: lo de la IA: pronóstico completo (marcador, goles, ambos marcan, ajustes), guion del partido y los promedios que usa el modelo (córners, tarjetas, remates).
const norm=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const key=m=>`${m.date}|${m.home}|${m.away}`;
function pick(obj,name){if(!obj)return undefined;if(obj[name]!==undefined)return obj[name];const n=norm(name);for(const k of Object.keys(obj))if(norm(k)===n)return obj[k];return undefined}
function bundle(m,D){const ts=(D.teamStats||{})[m.comp]||null,tf=D.teamForm||null,b={};
 if(m.pred)b.pred=m.pred;if(m.script)b.script=m.script;if(m.lineups)b.lineups=m.lineups;if(m.h2h&&m.h2h.length)b.h2h=m.h2h;
 const th=pick(ts,m.home),ta=pick(ts,m.away);if(th||ta)b.ts={[m.home]:th||null,[m.away]:ta||null};
 const fh=pick(tf,m.home),fa=pick(tf,m.away);if(fh||fa)b.tf={[m.home]:fh||null,[m.away]:fa||null};
 return Object.keys(b).length?b:null}
// los partidos terminados conservan el pronóstico completo: ya no se vende y hace falta para calificarlos (ACERTADA / FALLADA) igual para todos
function strip(D){for(const m of D.matches||[]){if(m.pred&&m.status!=="final"){const p=m.pred;m.pred={H:p.H,D:p.D,A:p.A}}delete m.script}
 delete D.teamStats;D.premium=true;return D}
module.exports={bundle,strip,key};
