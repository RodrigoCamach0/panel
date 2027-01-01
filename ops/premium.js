// Qué parte de data.json es del plan Plus: el análisis completo de cada partido. Lo usan subir-analisis.js (lo sube a Supabase) y build-web.js (lo saca de la web pública).
// Uso: const P=require('./premium.js'); P.bundle(partido,datos) · P.strip(datos)
// Público (gratis): lista de partidos, probabilidad 1X2, resultados (con el pronóstico completo de los partidos terminados), tablas, historial, aprendizajes y las estadísticas que muestra cualquier sitio: alineaciones, cara a cara y forma reciente.
// Plus: lo de la IA: pronóstico completo (marcador, goles, ambos marcan, ajustes), guion del partido y los promedios que usa el modelo (córners, tarjetas, remates).
const norm=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const key=m=>`${m.date}|${m.home}|${m.away}`;
function pick(obj,name){if(!obj)return undefined;if(obj[name]!==undefined)return obj[name];const n=norm(name);for(const k of Object.keys(obj))if(norm(k)===n)return obj[k];return undefined}
function tsLiga(D,t){const A=D.teamStats||{};for(const c of Object.keys(A)){const L=A[c];if(L&&typeof L==="object"&&!Array.isArray(L)){const v=pick(L,t);if(v&&typeof v==="object")return Object.assign({},v,{liga:c})}}return undefined}
function tsGen(D){const sum={},n={};Object.values(D.teamStats||{}).forEach(L=>{if(L&&typeof L==="object"&&!Array.isArray(L))Object.values(L).forEach(t=>{if(t&&typeof t==="object")["shots","onTarget","corners","fouls","cards"].forEach(k=>{if(t[k]!=null&&isFinite(+t[k])){sum[k]=(sum[k]||0)+ +t[k];n[k]=(n[k]||0)+1}})})});const o={};for(const k in sum)o[k]=Math.round(sum[k]/n[k]*100)/100;return Object.keys(o).length?o:null}
function bundle(m,D){const ts=(D.teamStats||{})[m.comp]||null,tf=D.teamForm||null,tr=D.teamRecent||null,b={};
 if(m.pred)b.pred=m.pred;if(m.script)b.script=m.script;if(m.lineups)b.lineups=m.lineups;if(m.h2h&&m.h2h.length)b.h2h=m.h2h;
 const th=pick(ts,m.home)||tsLiga(D,m.home),ta=pick(ts,m.away)||tsLiga(D,m.away);if(!th||!ta){const g=tsGen(D);if(g)b.tsg=g}
 const rh=pick(tr,m.home),ra=pick(tr,m.away);if(rh||ra)b.tr={[m.home]:rh||null,[m.away]:ra||null};
 if(th||ta)b.ts={[m.home]:th||null,[m.away]:ta||null};
 const fh=pick(tf,m.home),fa=pick(tf,m.away);if(fh||fa)b.tf={[m.home]:fh||null,[m.away]:fa||null};
 return Object.keys(b).length?b:null}
// los partidos terminados conservan el pronóstico completo: ya no se vende y hace falta para calificarlos (ACERTADA / FALLADA) igual para todos
// la jugada gratis del día: la mayor probabilidad más alta entre los partidos de hoy que no empezaron (si no hay, los de mañana). Es lo único del análisis que va a la web pública, a propósito: engancha al que llega desde las redes.
function gratis(D,now){now=now||Date.now();const dia=t=>new Date(t-4*3600e3).toISOString().slice(0,10),hoy=dia(now),man=dia(now+864e5);
 const kick=m=>Date.parse(m.date+'T'+(/^\d{1,2}:\d{2}$/.test(m.time||'')?m.time.padStart(5,'0'):'23:59')+':00-04:00');
 const ok=(D.matches||[]).filter(m=>m.status!=='final'&&m.status!=='en juego'&&m.pred&&m.pred.tv&&m.pred.tv.p&&m.pred.tv.l&&kick(m)>now);
 for(const d of [hoy,man]){const c=ok.filter(m=>m.date===d).sort((a,b)=>b.pred.tv.p-a.pred.tv.p)[0];if(c)return{k:key(c),tv:{k:c.pred.tv.k,l:c.pred.tv.l,p:c.pred.tv.p}}}return null}
// buscador por estadística: gratis solo el primer partido de cada una (y cuántos hay en total)
function gratisBus(D,now){now=now||Date.now();const o={},ok=(D.matches||[]).filter(m=>m.status!=='final'&&m.status!=='en juego'&&m.pred&&m.pred.bus&&Date.parse(m.date+'T'+(/^\d{1,2}:\d{2}$/.test(m.time||'')?m.time.padStart(5,'0'):'23:59')+':00-04:00')>now);
 for(const s of ['c','k','s','t','g','b']){const L=ok.filter(m=>m.pred.bus[s]).sort((a,b)=>b.pred.bus[s][1]-a.pred.bus[s][1]);if(L.length)o[s]={k:key(L[0]),v:L[0].pred.bus[s],n:L.length}}return o}
function strip(D){D.gratis=gratis(D);D.gratisBus=gratisBus(D);for(const m of D.matches||[]){if(m.pred&&m.status!=="final"){const p=m.pred;m.pred={H:p.H,D:p.D,A:p.A}}delete m.script}
 delete D.teamStats;delete D.teamRecent;D.premium=true;return D}
module.exports={bundle,strip,key,gratis,gratisBus};
