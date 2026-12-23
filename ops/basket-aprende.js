// Aprendizajes del baloncesto: escribe uno por cada partido calificado, guarda cuánto se cumple cada situación y cada equipo,
// y repasa la temporada (cada partido con lo que se sabía antes) para ver si corregir con eso mejora: solo entonces mueve los porcentajes.
// Uso: const L=require('./basket-aprende.js'); L.leccion(partido); L.aprende(partidos, fecha)   (lo llama ops/basket.js)
const M=require('./basket-model.js');
const f1=x=>String(Math.round(x*10)/10).replace('.',','),cap=s=>s[0].toUpperCase()+s.slice(1),hsh=s=>{let h=2166136261;for(const c of s)h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0};
const TIPO={win:'Gana el favorito',hcp:'Hándicap del que no es favorito',over:'Más de puntos',under:'Menos de puntos'};
// situaciones de un pronóstico: con estas se agrupa lo aprendido
function situ(p){const f=Math.max(p.H,p.A);return[f>=.7?'Favorito claro (70 % o más)':f<.58?'Partido parejo':'Favorito moderado',p.H>=.5?'Favorito de local':'Favorito de visita',p.notes&&p.notes.length?'Con un equipo que jugó ayer':'Los dos descansados',p.total>=230?'Muchos puntos esperados':p.total<222?'Pocos puntos esperados':'Puntos esperados normales']}
const VER=1;
function leccion(g){const p=g.pred;if(!p||!p.tv||g.res==null||g.hs==null)return null;const k=hsh(g.id+'|'+g.date),pick=(a,s)=>a[(k>>>(s*3))%a.length],pc=Math.round(p.tv.p*100),v='«'+p.tv.l+'»';
 const T=g.hs+g.as,d=T-p.total,fh=p.H>=.5,fav=fh?g.home:g.away,win=g.hs>g.as?g.home:g.away,mg=Math.abs(g.hs-g.as),em=Math.abs(p.margin),fw=fav===win,pj=Math.max(p.H,p.A)<.58;
 const open=g.res?pick([v+' ('+pc+' %) se cumplió','se dio '+v+', que tenía '+pc+' %','buena lectura: '+v+' ('+pc+' %) se cumplió'],0):pick([v+' ('+pc+' %) no se cumplió','no salió '+v+', pese a su '+pc+' %','falló '+v+' ('+pc+' %)'],0);
 const r=pj?'en un partido parejo ganó '+win+' por '+mg:fw?(mg>=em+10?fav+' ganó por '+mg+', más de lo previsto (~'+f1(em)+')':fav+' cumplió como favorito y ganó por '+mg):'sorpresa: perdió '+fav+', que era favorito, por '+mg;
 const t=d>=14?'hubo '+T+' puntos, bastante más que los ~'+Math.round(p.total)+' esperados':d<=-14?'hubo '+T+' puntos, bastante menos que los ~'+Math.round(p.total)+' esperados':'los puntos salieron cerca de lo esperado ('+T+' contra ~'+Math.round(p.total)+')';
 return{ok:!!g.res,v:VER,t:cap(open)+'. '+cap(r)+'; '+t+'. Queda guardado en «'+TIPO[p.tv.k]+'» y «'+situ(p)[0]+'».'}}
// lo que se aprendió de los pronósticos que se mostraron de verdad (congelados antes del partido)
function cuenta(done){const S={},E={};for(const g of done){const p=g.pred;for(const c of[TIPO[p.tv.k],...situ(p)]){const a=S[c]=S[c]||{n:0,ok:0,p:0};a.n++;a.ok+=g.res?1:0;a.p+=p.tv.p}
  for(const[t,f,a]of[[g.home,g.hs-p.lh,g.as-p.la],[g.away,g.as-p.la,g.hs-p.lh]]){const x=E[t]=E[t]||{n:0,ok:0,f:0,a:0};x.n++;x.ok+=g.res?1:0;x.f+=f;x.a+=a}}
 return{sit:Object.entries(S).map(([t,a])=>({t,n:a.n,ok:a.ok,p:+(a.p/a.n).toFixed(3)})).sort((a,b)=>b.n-a.n),teams:Object.fromEntries(Object.entries(E).map(([t,x])=>[t,{n:x.n,ok:x.ok,f:+(x.f/x.n).toFixed(1),a:+(x.a/x.n).toFixed(1)}]))}}
// corrección de una opción: promedio de lo que se desvió su tipo y sus situaciones, frenado cuando hay pocos casos
const SH=100,keys=(o,s)=>[o.k,...s.map(c=>o.k+'|'+c)];
const corr=(T,o,s)=>{if(o.k==='win')return 0;const K=keys(o,s);return K.reduce((q,k)=>q+(T[k]?T[k].d/(T[k].n+SH):0),0)/K.length};
function repaso(games){const F=games.filter(g=>g.status==='final'&&g.hs!=null).sort((a,b)=>a.t-b.t),G=F.map(g=>({date:g.date,home:g.home,away:g.away,hs:g.hs,as:g.as})),pl=new Set(F.flatMap(g=>[g.home+'|'+g.date,g.away+'|'+g.date])),prev=d=>new Date(new Date(d+'T12:00:00Z').getTime()-864e5).toISOString().slice(0,10),T={};
 let n=0,b0=0,b1=0,day=null,R=null,pend=[];
 for(const g of F){if(g.date!==day){for(const[o,s,h]of pend)for(const k of keys(o,s)){const a=T[k]=T[k]||{n:0,d:0};a.n++;a.d+=h-o.p}pend=[];day=g.date;R=M.fit(G,day)}
  if(!R||R.n<100)continue;const p=M.predict(R,g.home,g.away,{bh:pl.has(g.home+'|'+prev(day)),ba:pl.has(g.away+'|'+prev(day))});if(!p)continue;const s=situ(p),w=T.hcp&&T.hcp.n>=120;
  if(w)n++;for(const o of p.opts){const h=M.grade(o,g.home,g.hs,g.as)?1:0;if(w){const q=Math.min(.9,Math.max(.1,o.p+corr(T,o,s)));b0+=(o.p-h)**2/p.opts.length;b1+=(q-h)**2/p.opts.length}pend.push([o,s,h])}}
 for(const[o,s,h]of pend)for(const k of keys(o,s)){const a=T[k]=T[k]||{n:0,d:0};a.n++;a.d+=h-o.p}
 return{T,n,b0:n?b0/n:0,b1:n?b1/n:0}}
// activo solo con 100 o más partidos de control y una mejora de al menos 0,5 % en el error
function aprende(games){const done=games.filter(g=>g.res!=null&&g.pred&&g.pred.tv),C=cuenta(done),r=repaso(games),on=r.n>=100&&r.b1<r.b0*.995;
 return{on,n:done.length,ctl:{n:r.n,antes:+r.b0.toFixed(4),con:+r.b1.toFixed(4)},sit:C.sit,teams:C.teams,adj:on?(o,p)=>corr(r.T,o,situ(p)):null}}
module.exports={leccion,aprende,situ,cuenta,repaso,VER};
