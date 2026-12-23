// Baloncesto (NBA): baja los partidos de balldontlie.io, calcula el pronóstico de cada partido que empieza dentro de 36 horas,
// lo congela unos 20 minutos antes (FZMIN) y lo califica al terminar. Todo queda en basket.json (no toca data.json).
// Uso: BALLDONTLIE_KEY=... node ops/basket.js   (sin clave no hace nada y no falla)
const fs=require('fs'),path=require('path'),M=require('./basket-model.js'),L=require('./basket-aprende.js');
const root=path.join(__dirname,'..'),F=path.join(root,'basket.json'),K=(process.env.BALLDONTLIE_KEY||"").trim(),FZMIN=+(process.env.FZMIN||22),SEASON=+(process.env.NBA_SEASON||2026);
if(!K){console.log('basket: sin BALLDONTLIE_KEY, no se hace nada');process.exit(0)}
const sl=ms=>new Promise(r=>setTimeout(r,ms)),iso=t=>new Date(t-4*3600e3).toISOString().slice(0,19)+'-04:00',bo=t=>new Date(t-4*3600e3).toISOString();
let calls=0;async function get(q){for(let i=0;i<4;i++){if(calls++)await sl(12500);const r=await fetch('https://api.balldontlie.io/v1/'+q,{headers:{Authorization:K}});if(r.status===429){await sl(20000);continue}if(!r.ok)throw new Error('balldontlie '+r.status);return r.json()}throw new Error('balldontlie: demasiados pedidos')}
async function games(q){let cur=null,out=[];do{const j=await get('games?'+q+'&per_page=100'+(cur?'&cursor='+cur:''));out.push(...j.data);cur=j.meta&&j.meta.next_cursor}while(cur&&out.length<2000);return out}
(async()=>{
 let B={};try{B=JSON.parse(fs.readFileSync(F,'utf8'))}catch(e){}
 B.games=B.games||[];const byId=new Map(B.games.map(g=>[g.id,g]));const now=Date.now();
 // primera vez: toda la temporada (para la fuerza de cada equipo); después, solo desde el partido abierto más viejo hasta dentro de 2 días
 const open=B.games.filter(g=>g.status!=='final').map(g=>g.date).sort()[0],today=bo(now).slice(0,10),d2=bo(now+2*864e5).slice(0,10),d3=bo(now-2*864e5).slice(0,10);
 const raw=B.games.length<100?await games('seasons[]='+SEASON):await games('start_date='+(open&&open<d3?open:d3)+'&end_date='+d2);
 for(const x of raw){if(x.postseason)continue;const t=new Date(x.datetime||x.date).getTime(),b=bo(t);
  const g=byId.get(x.id)||{id:x.id};Object.assign(g,{date:b.slice(0,10),time:b.slice(11,16),t,home:x.home_team.full_name,away:x.visitor_team.full_name,ha:x.home_team.abbreviation,aa:x.visitor_team.abbreviation,
   status:x.status_state==='final'?'final':x.status_state==='scheduled'?'programado':'en juego',hs:x.status_state==='scheduled'?null:x.home_team_score,as:x.status_state==='scheduled'?null:x.visitor_team_score,period:x.period||0,clock:x.time||null});
  if(x.postponed)g.status='postergado';if(!byId.has(x.id)){byId.set(x.id,g);B.games.push(g)}}
 const fin=B.games.filter(g=>g.status==='final'),R=M.fit(fin.map(g=>({date:g.date,home:g.home,away:g.away,hs:g.hs,as:g.as})),today);
 // días seguidos: el equipo jugó el día anterior (fecha de Bolivia; los partidos de la NBA son de noche en EE. UU.)
 const played=new Set(B.games.filter(g=>g.status!=="postergado").flatMap(g=>[g.home+"|"+g.date,g.away+"|"+g.date])),prev=d=>new Date(new Date(d+"T12:00:00Z").getTime()-864e5).toISOString().slice(0,10);
 const CAL=M.calib(B.games.filter(g=>g.res!=null&&g.pred&&g.pred.tv));
 const AP=L.aprende(B.games);if(AP.on)CAL.k=1; // si lo aprendido por situación ya mejora, reemplaza al ajuste general
 let fz=0,pv=0,gr=0;
 for(const g of B.games){const left=g.t-now;
  if(g.status==='programado'&&left>0&&left<=36*3600e3&&(!g.pred||g.pred.early)){const p=M.predict(R,g.home,g.away,{bh:played.has(g.home+"|"+prev(g.date)),ba:played.has(g.away+"|"+prev(g.date)),k:CAL.k,adj:AP.adj});if(p){g.pred=Object.assign(p,{at:iso(now)},left<=FZMIN*60e3?{}:{early:true});left<=FZMIN*60e3?fz++:pv++}}
  // empezó sin congelar: vale el último provisorio (también es de antes del partido)
  if(g.status!=='programado'&&g.pred&&g.pred.early){delete g.pred.early;g.pred.ult=true}
  if(g.status==='final'&&g.pred&&g.res==null){g.res=M.grade(g.pred.tv,g.home,g.hs,g.as);gr++}
  if(g.res!=null&&(!g.les||g.les.v!==L.VER)){const l=L.leccion(g);if(l)g.les=l}}
 if(gr)Object.assign(AP,L.cuenta(B.games.filter(g=>g.res!=null&&g.pred&&g.pred.tv)),{n:B.games.filter(g=>g.res!=null).length});
 B.learn={on:AP.on,n:AP.n,ctl:AP.ctl,k:CAL.k,sit:AP.sit,teams:AP.teams};
 B.games.sort((a,b)=>a.t-b.t);
 // estadísticas de cada equipo con los partidos terminados: récord, local/visita, puntos, últimos 5, racha y rankings de ataque y defensa del modelo
 const T={},FN=B.games.filter(g=>g.status==="final"&&g.hs!=null);for(const g of FN)for(const [t,ab,s,o,ha] of [[g.home,g.ha,g.hs,g.as,"L"],[g.away,g.aa,g.as,g.hs,"V"]]){const x=T[t]=T[t]||{ab,w:0,l:0,hw:0,hl:0,aw:0,al:0,pf:0,pa:0,n:0,g:[]};const w=s>o;x.n++;x.pf+=s;x.pa+=o;w?x.w++:x.l++;if(ha==="L")w?x.hw++:x.hl++;else w?x.aw++:x.al++;x.g.push({d:g.date,o:ha==="L"?g.away:g.home,ha,s,a:o})}
 const rk=(f,desc)=>{const l=Object.keys(T).filter(t=>R&&t in R.off).sort((a,b)=>desc?f(b)-f(a):f(a)-f(b));l.forEach((t,i)=>{T[t][desc===1?"rkO":desc===2?"rkD":"rkN"]=i+1})};
 if(R){rk(t=>R.off[t],1);rk(t=>R.def[t],2);rk(t=>R.off[t]+R.def[t],3)}
 for(const t in T){const x=T[t];x.ppg=+(x.pf/x.n).toFixed(1);x.opp=+(x.pa/x.n).toFixed(1);x.last=x.g.slice(-5).reverse();let st=0;for(const g of x.g.slice().reverse()){const w=g.s>g.a;if(!st)st=w?1:-1;else if((st>0)===w)st+=w?1:-1;else break}x.streak=st;delete x.g;delete x.pf;delete x.pa}
 B.teams=T;
 // cara a cara de esta temporada para los partidos que vienen
 for(const g of B.games)if(g.status!=="final"&&g.t<now+3*864e5)g.h2h=FN.filter(x=>(x.home===g.home&&x.away===g.away)||(x.home===g.away&&x.away===g.home)).map(x=>({d:x.date,h:x.home,a:x.away,hs:x.hs,as:x.as}));
 const done=B.games.filter(g=>g.res!=null);B.stats={n:done.length,ok:done.filter(g=>g.res).length,win:{n:done.filter(g=>g.pred.tv.k==='win').length,ok:done.filter(g=>g.pred.tv.k==='win'&&g.res).length}};
 B.model=R?{mu:+R.mu.toFixed(1),hca:+R.hca.toFixed(1),n:R.n,cal:CAL}:null;B.updated=iso(now);B.season=SEASON;
 const txt=JSON.stringify(B);JSON.parse(txt);fs.writeFileSync(F,txt);
 console.log(`basket: ${raw.length} partidos leídos (${calls} pedidos), ${pv} provisorios, ${fz} congelados, ${gr} calificados; efectividad ${B.stats.ok}/${B.stats.n}; aprendizajes ${B.learn.n} guardados, control ${B.learn.ctl.antes} → ${B.learn.ctl.con} (${B.learn.on?'activos':'solo guardados'})`)
})().catch(e=>{console.log('basket: FALLÓ '+e.message+' (basket.json sin cambios)');process.exitCode=0});
