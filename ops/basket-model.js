// Modelo de baloncesto (NBA): fuerza de ataque y defensa de cada equipo a partir de los puntos de cada partido jugado
// (los partidos recientes pesan más), ventaja de local, y de ahí puntos esperados, probabilidad de ganar y la variable de mayor probabilidad.
// Uso: const M=require('./basket-model.js'); const R=M.fit(partidos, fecha); M.predict(R, local, visitante)
const DAY=864e5;
// partidos: [{date:'2026-12-01', home:'Boston Celtics', away:'...', hs:110, as:102}] (solo terminados)
function fit(games,asOf,o={}){const hl=o.hl||40,lam=o.lam||8,t0=new Date(asOf+'T12:00:00Z').getTime();
 const G=games.filter(g=>g.date<asOf&&g.hs!=null&&g.as!=null).map(g=>({...g,w:Math.pow(.5,(t0-new Date(g.date+'T12:00:00Z').getTime())/DAY/hl)}));
 if(G.length<20)return null;const teams=[...new Set(G.flatMap(g=>[g.home,g.away]))],off={},def={};teams.forEach(t=>{off[t]=0;def[t]=0});
 let sw=0,sp=0;G.forEach(g=>{sw+=2*g.w;sp+=g.w*(g.hs+g.as)});let mu=sp/sw,hca=2;
 for(let it=0;it<60;it++){
  // ventaja de local
  let n=0,d=0;G.forEach(g=>{n+=g.w*((g.hs-mu-off[g.home]+def[g.away])-(g.as-mu-off[g.away]+def[g.home]));d+=2*g.w});hca=n/d;
  // ataque
  const nO={},dO={},nD={},dD={};teams.forEach(t=>{nO[t]=0;dO[t]=lam;nD[t]=0;dD[t]=lam});
  G.forEach(g=>{nO[g.home]+=g.w*(g.hs-mu-hca/2+def[g.away]);dO[g.home]+=g.w;nO[g.away]+=g.w*(g.as-mu+hca/2+def[g.home]);dO[g.away]+=g.w});
  teams.forEach(t=>off[t]=nO[t]/dO[t]);
  G.forEach(g=>{nD[g.away]+=g.w*(mu+hca/2+off[g.home]-g.hs);dD[g.away]+=g.w;nD[g.home]+=g.w*(mu-hca/2+off[g.away]-g.as);dD[g.home]+=g.w});
  teams.forEach(t=>def[t]=nD[t]/dD[t]);
  let s=0;G.forEach(g=>{s+=g.w*((g.hs-hca/2-off[g.home]+def[g.away])+(g.as+hca/2-off[g.away]+def[g.home]))});mu=s/sw}
 const gp={};G.forEach(g=>{gp[g.home]=(gp[g.home]||0)+1;gp[g.away]=(gp[g.away]||0)+1});
 return{mu,hca,off,def,gp,n:G.length,asOf,sdM:o.sdM||14,sdT:o.sdT||19}}
const Phi=x=>{const t=1/(1+.2316419*Math.abs(x)),d=.3989423*Math.exp(-x*x/2),p=d*t*(.3193815+t*(-.3565638+t*(1.781478+t*(-1.821256+t*1.330274))));return x>0?1-p:p};
// cx: {bh,ba} = jugó ayer (días seguidos): anota ~1 punto menos y recibe ~0.8 más (efecto conocido de la NBA; con una sola temporada no se puede medir bien)
// k: autoajuste por calibración (ops/basket.js): si la mayor probabilidad se cumple menos de lo que dice, k>1 y todo se vuelve más prudente
const B2B=[1,0.8];
function predict(R,home,away,cx={}){if(!R||!(home in R.off)||!(away in R.off))return null;const k=cx.k||1,sdM=R.sdM*k,sdT=R.sdT*k;
 let lh=R.mu+R.hca/2+R.off[home]-R.def[away],la=R.mu-R.hca/2+R.off[away]-R.def[home];const notes=[];
 if(cx.bh){lh-=B2B[0];la+=B2B[1];notes.push(home+" jugó ayer")}if(cx.ba){la-=B2B[0];lh+=B2B[1];notes.push(away+" jugó ayer")}
 const M=lh-la,T=lh+la,H=Phi(M/sdM);
 const fav=M>=0?home:away,dog=M>=0?away:home,am=Math.abs(M),pf=Math.max(H,1-H),opts=[{l:'Gana '+fav,p:pf,k:'win',t:fav}];
 // el que no es favorito, con ventaja (no pierde por más de N): línea cerca de lo esperado
 for(const h of [Math.floor(am)+3.5,Math.floor(am)+5.5])opts.push({l:dog+' +'+h+' (no pierde por más de '+Math.floor(h)+')',p:Phi((h-am)/sdM),k:'hcp',t:dog,h});
 // puntos totales: líneas a no más de 6 puntos de lo esperado
 for(const d of [4,6]){const lo=Math.floor(T-d)+.5,hi=Math.ceil(T+d)-.5;opts.push({l:'Más de '+lo+' puntos',p:1-Phi((lo-T)/sdT),k:'over',x:lo},{l:'Menos de '+hi+' puntos',p:Phi((hi-T)/sdT),k:'under',x:hi})}
 // cx.adj: lo aprendido (ops/basket-aprende.js), solo cuando demostró que mejora; no toca «Gana» para que coincida con el % del equipo
 let lx=0;if(cx.adj){const q={H,A:1-H,total:T,notes};for(const o of opts){const d=cx.adj(o,q);if(d){o.p=Math.min(.9,Math.max(.1,o.p+d));lx=1}}}
 const tv=opts.sort((a,b)=>b.p-a.p)[0];return{...(lx?{lx}:{}),H:+H.toFixed(3),A:+(1-H).toFixed(3),lh:+lh.toFixed(1),la:+la.toFixed(1),total:+T.toFixed(1),margin:+M.toFixed(1),tv:{...tv,p:+tv.p.toFixed(3)},opts:opts.map(o=>({...o,p:+o.p.toFixed(3)})),notes,k:+k.toFixed(2),sdM:+sdM.toFixed(1),sdT:+sdT.toFixed(1)}}
// ¿se cumplió la variable? con el marcador final
function grade(tv,home,hs,as){if(hs==null||as==null)return null;const m=tv.t===home?hs-as:as-hs,T=hs+as;
 if(tv.k==='win')return m>0;if(tv.k==='hcp')return m+tv.h>0;if(tv.k==='over')return T>tv.x;if(tv.k==='under')return T<tv.x;return null}
// autoajuste: con 30 o más calificados compara lo que decía la mayor probabilidad con lo que se cumplió
function calib(done){const n=done.length;if(n<30)return{n,k:1};const cl=done.reduce((a,g)=>a+g.pred.tv.p,0)/n,hit=done.filter(g=>g.res).length/n;return{n,cl:+cl.toFixed(3),hit:+hit.toFixed(3),k:+Math.min(1.25,Math.max(.9,1+(cl-hit)*2.5)).toFixed(2)}}
module.exports={fit,predict,grade,Phi,calib,B2B};
