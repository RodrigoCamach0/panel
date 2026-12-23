// Últimos 5 partidos oficiales de cada equipo con sus estadísticas (córners, tiros, al arco, faltas, tarjetas) desde la API pública de ESPN,
// para los equipos que juegan en las próximas 48 h. Guarda data.teamRecent[<equipo>] = {updated, n, corners, cornersAg, shots, onTarget, fouls, cards, games:[...]}.
// Uso: node recientes.js   (en la carpeta de trabajo, junto a data.json; cada equipo se refresca como mucho cada 12 h)
const fs=require('fs'),path=require('path');const P=path.join(__dirname,'data.json');
const SL={"Serie A":"ita.1","Premier League":"eng.1","LaLiga":"esp.1","Liga MX":"mex.1","Bundesliga":"ger.1","Brasileirão":"bra.1","MLS":"usa.1","Ligue 1":"fra.1","Liga Portugal":"por.1","Champions League":"uefa.champions","Europa League":"uefa.europa","Conference League":"uefa.europa.conf","Copa Libertadores":"conmebol.libertadores"};
const API='https://site.api.espn.com/apis/site/v2/sports/soccer/';
const J=async u=>{for(let i=0;i<2;i++){try{const r=await fetch(u);if(r.ok)return r.json()}catch(e){}await new Promise(r=>setTimeout(r,600))}return null};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const NOW=Date.now(),iso=t=>new Date(t-4*3600e3).toISOString().slice(0,19)+'-04:00';
const kick=m=>new Date(`${m.date}T${m.time||'00:00'}:00-04:00`).getTime();
const K={wonCorners:'corners',totalShots:'shots',shotsOnTarget:'onTarget',foulsCommitted:'fouls',yellowCards:'yellows',redCards:'reds'};
// promedio de los partidos (sin los que no traen el dato)
function promedio(games){const o={n:games.length};for(const k of['corners','cornersAg','shots','onTarget','fouls','cards']){const v=games.map(g=>g[k]).filter(x=>x!=null&&isFinite(x));if(v.length>=3)o[k]=Math.round(v.reduce((a,b)=>a+b,0)/v.length*10)/10}return o}
// ESPN devuelve todo en 0 cuando no tiene estadísticas del partido (p. ej. liga austríaca): ese partido no cuenta
function sinDatos(a,b){const v=[a.corners,a.shots,a.fouls,b.corners,b.shots,b.fouls].filter(x=>x!=null);return !v.length||v.every(x=>x===0)}
async function equipo(id,slugs){const T=await J(API+'all/teams/'+id);const href=(((T&&T.team&&T.team.defaultLeague&&T.team.defaultLeague.links)||[])[0]||{}).href||'';const dl=(href.match(/name\/([a-z0-9.]+)/)||[])[1];
 const S=[...new Set([dl,...slugs].filter(Boolean))],ev=[];
 for(const s of S){const j=await J(API+s+'/teams/'+id+'/schedule');(j&&j.events||[]).forEach(e=>{const c=e.competitions&&e.competitions[0];if(c&&c.status&&c.status.type&&c.status.type.completed&&!ev.some(x=>x.id===e.id))ev.push({id:e.id,date:e.date,slug:s})});await sleep(150)}
 ev.sort((a,b)=>b.date.localeCompare(a.date));const games=[];
 for(const e of ev.slice(0,7)){if(games.length>=5)break;const j=await J(API+e.slug+'/summary?event='+e.id);await sleep(150);const TT=j&&j.boxscore&&j.boxscore.teams||[];const me=TT.find(t=>String(t.team&&t.team.id)===String(id)),op=TT.find(t=>String(t.team&&t.team.id)!==String(id));if(!me||!op)continue;
  const st=t=>{const o={};(t.statistics||[]).forEach(x=>{if(K[x.name]&&x.displayValue!==''&&isFinite(+x.displayValue))o[K[x.name]]=+x.displayValue});return o},a=st(me),b=st(op);if(sinDatos(a,b))continue;
  games.push({date:e.date.slice(0,10),opp:op.team.displayName,corners:a.corners,cornersAg:b.corners,shots:a.shots,onTarget:a.onTarget,fouls:a.fouls,cards:a.yellows!=null?a.yellows+(a.reds||0):undefined})}
 return games}
if(require.main===module)(async()=>{const d=JSON.parse(fs.readFileSync(P,'utf8'));d.teamRecent=d.teamRecent||{};let n=0,ch=0;const fresh=t=>{const e=d.teamRecent[t];return e&&e.updated&&NOW-new Date(e.updated).getTime()<12*3600e3};
 for(const m of d.matches||[]){const t=kick(m);if(m.status==='final'||t-NOW>48*3600e3||NOW-t>3*3600e3)continue;
  if(Date.now()-NOW>270e3)break;for(const tm of[m.home,m.away]){const id=(d.escudos||{})[tm];if(!id||fresh(tm))continue;
   try{const g=await equipo(id,[SL[m.comp]]);n++;if(g.length>=3){d.teamRecent[tm]=Object.assign({updated:iso(NOW)},promedio(g),{games:g});ch++}}catch(e){console.log('error',tm,e.message)}}}
 // limpiar equipos que no se actualizan hace más de 10 días
 for(const[t,e]of Object.entries(d.teamRecent))if(!e.updated||NOW-new Date(e.updated).getTime()>10*864e5)delete d.teamRecent[t];
 if(ch)fs.writeFileSync(P,JSON.stringify(d,null,1));console.log(`recientes: ${n} equipos consultados, ${ch} actualizados.`)})();
module.exports={promedio,sinDatos};
