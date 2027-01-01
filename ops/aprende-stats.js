// Aprendizaje propio de cada estadística (goles, córners, tarjetas, tiros, tiros al arco): compara lo esperado con lo que pasó y corrige solo si eso ya habría ayudado.
// Goles y «ambos marcan» aprenden aparte y cada uno usa al otro como ayuda (golesAmbos): corrigen sus líneas, nunca el resultado 1X2.
// Uso: const A=require('./aprende-stats.js'); A.aprender(data.history) · node ops/aprende-stats.js (resumen con data.json)
// nivel = la estadística sale en general más alta o más baja de lo esperado; fuerza = cuánto valen de verdad las diferencias entre partidos (1 = todo, 0 = nada)
const ST={g:['goals',2],k:['corners',9],c:['cards',3],s:['shots',24],t:['onTarget',8]};
const KN=40,KF=60,MINIMO=30,PRUEBAS=60,MEJORA=.003;
const num=x=>x!=null&&x!==''&&!isNaN(+x)?+x:null;
function real(h,s){if(s==='g'){const g=/^(\d+)-(\d+)$/.exec(h.score||'');return g?+g[1]+ +g[2]:null}const R=h.stats;if(!R||!R.home||!R.away)return null;const k=ST[s][0],v=T=>k==='cards'&&num(T.cards)==null?(num(T.yellows)==null?null:+T.yellows+(+T.reds||0)):num(T[k]),a=v(R.home),b=v(R.away);return a==null||b==null?null:a+b}
// lo esperado ANTES de corregir: si ese partido ya salió corregido, se usa el número original
function esperado(h,s){const P=h.pred||{},AP=P.sc&&P.sc.ap&&ST[s]&&P.sc.ap[ST[s][0]];if(AP>0)return +AP;if(s==='g')return num(P.lh)==null||num(P.la)==null?null:+P.lh+ +P.la;const k=ST[s][0],T=P.st;if(!T||!T.h||!T.a)return null;const a=num(T.h[k]),b=num(T.a[k]);return a==null||b==null?null:a+b}
function pares(H,s){return (H||[]).filter(h=>h.pred&&!h.pred.late).map(h=>({f:h.date+' '+(h.time||''),e:esperado(h,s),r:real(h,s),h})).filter(x=>x.e>0&&x.r!=null).sort((a,b)=>a.f<b.f?-1:a.f>b.f?1:0)}
function ajuste(X){const n=X.length;if(!n)return null;let e=0,r=0;for(const x of X){e+=x.e;r+=x.r}e/=n;r/=n;let c=0,v=0;for(const x of X){c+=(x.e-e)*(x.r-r);v+=(x.e-e)**2}
 const niv=1+(r/e-1)*n/(n+KN),f0=v>0?c/v:1,fz=Math.max(0,Math.min(1,1+(f0-1)*n/(n+KF)));return{n,media:e,nivel:Math.max(.8,Math.min(1.25,niv)),fuerza:fz}}
function corrige(A,e){return A?Math.max(.3,A.media*A.nivel+(e-A.media)*A.fuerza):e}
// probabilidad de pasar la línea con esa media (binomial negativa, igual que la página)
function pasa(mu,l,phi){let q,c=0;if(phi<1.02){q=Math.exp(-mu);for(let i=0;i<=l;i++){c+=q;q*=mu/(i+1)}}else{const r=mu/(phi-1),p=1/phi;q=Math.exp(r*Math.log(p));for(let i=0;i<=l;i++){c+=q;q*=(r+i)/(i+1)*(1-p)}}return 1-c}
const PHI={g:1.0,k:1.5,c:1.25,s:1.3,t:1.3};
// error medio (en unidades de la estadística) sin corregir y corrigiendo con lo aprendido hasta ese día
function ejemplo(X){let n=0,a=0,d=0;for(let i=MINIMO;i<X.length;i++){const x=X[i];n++;a+=Math.abs(x.r-x.e);d+=Math.abs(x.r-corrige(ajuste(X.slice(0,i)),x.e))}return n?[+(a/n).toFixed(2),+(d/n).toFixed(2)]:null}
// recorre los partidos en orden y prueba cada corrección con lo aprendido hasta ese momento
function examen(X,s){let n=0,a=0,d=0,gan=0;const l=ST[s][1],P=PHI[s];for(let i=MINIMO;i<X.length;i++){const A=ajuste(X.slice(0,i)),x=X[i],o=x.r>l?1:0,pa=pasa(x.e,l,P),pd=pasa(corrige(A,x.e),l,P),ua=(pa-o)**2,ud=(pd-o)**2;n++;a+=ua;d+=ud;if(ud<ua)gan++}return{n,antes:n?a/n:null,ahora:n?d/n:null,gan}}
// lo que se mostró de verdad (ya corregido, si correspondía)
function mostrado(h,s){if(s==='g')return esperado(h,s);const T=h.pred.st,k=ST[s][0];return T.h[k]+T.a[k]}
// ligas con 8 partidos o más: solo informa, porque corregir por liga todavía empeora
function ligas(X){const o={};X.forEach(x=>{const c=o[x.h.comp]=o[x.h.comp]||[0,0,0];c[0]++;c[1]+=x.e;c[2]+=x.r});return Object.entries(o).filter(([,v])=>v[0]>=8).map(([c,v])=>[c,v[0],+(v[2]/v[0]).toFixed(1)]).sort((a,b)=>b[2]-a[2])}
// goles y ambos marcan: cada línea aprende de sí misma y mira a la otra. z = a·propio + c·otro + b, con freno hacia «sin cambio»
const lgt=p=>{p=Math.max(.01,Math.min(.99,p));return Math.log(p/(1-p))},sig=z=>1/(1+Math.exp(-z));
function ajusta2(P,K=20){let w=[1,0,0];for(let it=0;it<20;it++){const M=[[K,0,0,K*(w[0]-1)],[0,K,0,K*w[1]],[0,0,K/4,K/4*w[2]]];for(const[z1,z2,y]of P){const u=[z1,z2,1],q=sig(w[0]*z1+w[1]*z2+w[2]),v=q*(1-q);for(let i=0;i<3;i++){M[i][3]+=(q-y)*u[i];for(let j=0;j<3;j++)M[i][j]+=v*u[i]*u[j]}}
 for(let i=0;i<3;i++){const p=M[i][i];for(let j=i;j<4;j++)M[i][j]/=p;for(let k=0;k<3;k++)if(k!==i){const f=M[k][i];for(let j=i;j<4;j++)M[k][j]-=f*M[i][j]}}let d=0;for(let i=0;i<3;i++){w[i]-=M[i][3];d+=Math.abs(M[i][3])}if(d<1e-7)break}return w.map(x=>+x.toFixed(4))}
// % sin corregir de cada línea, a partir de los goles esperados guardados
function crudo(lh,la){const m=lh+la,o=[];let s=0,t=Math.exp(-m);for(let i=0;i<4;i++){s+=t;t*=m/(i+1);o.push(1-s)}return{b:(1-Math.exp(-lh))*(1-Math.exp(-la)),1:o[1],2:o[2],3:o[3]}}
function golesAmbos(H){const Z=(H||[]).filter(h=>h.pred&&!h.pred.late&&num(h.pred.lh)!=null&&num(h.pred.la)!=null&&/^\d+-\d+$/.test(h.score||'')).map(h=>{const[x,y]=h.score.split('-').map(Number),c=crudo(+h.pred.lh,+h.pred.la);return{d:h.date,c,z:{b:lgt(c.b),1:lgt(c[1]),2:lgt(c[2]),3:lgt(c[3])},o:{b:x&&y?1:0,1:x+y>1?1:0,2:x+y>2?1:0,3:x+y>3?1:0}}}),KS=['b',1,2,3],aj=T=>{const W={};for(const k of KS)W[k]=ajusta2(T.map(z=>[z.z[k],z.z[k==='b'?2:'b'],z.o[k]]));return W};if(!Z.length)return null;
 const E={b:[0,0,0],g:[0,0,0]};for(const D of[...new Set(Z.map(z=>z.d))]){const T=Z.filter(z=>z.d<D);if(T.length<90)continue;const W=aj(T);for(const z of Z)if(z.d===D)for(const k of KS){const e=E[k==='b'?'b':'g'],w=W[k],p=sig(w[0]*z.z[k]+w[1]*z.z[k==='b'?2:'b']+w[2]);e[0]++;e[1]+=(z.c[k]-z.o[k])**2;e[2]+=(p-z.o[k])**2}}
 const r=e=>({pruebas:e===E.g?e[0]/3:e[0],antes:e[0]?+(e[1]/e[0]).toFixed(4):null,ahora:e[0]?+(e[2]/e[0]).toFixed(4):null}),ok=x=>x.pruebas>=PRUEBAS&&x.ahora<x.antes-MEJORA,b=r(E.b),g=r(E.g),W=aj(Z),m=k=>[Z.reduce((s,z)=>s+z.c[k],0)/Z.length,Z.reduce((s,z)=>s+z.o[k],0)/Z.length].map(x=>+x.toFixed(3));
 return{b:Object.assign(b,{activo:ok(b),w:W.b}),g:Object.assign(g,{activo:ok(g),w:[W[1],W[2],W[3]],l25:m(2)})}}
// ambos marcan: es sí o no, así que compara el % prometido con las veces que pasó
function ambos(H){const X=(H||[]).filter(h=>h.pred&&!h.pred.late&&num(h.pred.B)!=null&&/^\d+-\d+$/.test(h.score||'')).map(h=>({h,f:h.date+' '+(h.time||''),p:+h.pred.B,q:num(h.pred.lh)==null?+h.pred.B:crudo(+h.pred.lh,+h.pred.la).b,r:h.score.split('-').every(x=>+x>0)?1:0})).sort((a,b)=>a.f<b.f?-1:a.f>b.f?1:0),n=X.length;if(!n)return null;const m=k=>+(X.reduce((s,x)=>s+x[k],0)/n).toFixed(4);return{n,esp:m('q'),real:m('r'),activo:false,ult:X.slice(-5).reverse().map(x=>[x.h.date,x.h.home,x.h.away,+x.p.toFixed(3),x.r])}}
function aprender(H){const o={};for(const s in ST){const X=pares(H,s),A=ajuste(X);if(!A)continue;const E=examen(X,s);o[s]={n:A.n,media:+A.media.toFixed(3),nivel:+A.nivel.toFixed(4),fuerza:+A.fuerza.toFixed(4),pruebas:E.n,antes:E.n?+E.antes.toFixed(4):null,ahora:E.n?+E.ahora.toFixed(4):null,activo:s!=='g'&&E.n>=PRUEBAS&&E.ahora<E.antes-MEJORA,lg:ligas(X),ult:X.slice(-5).reverse().map(x=>[x.h.date,x.h.home,x.h.away,+mostrado(x.h,s).toFixed(1),x.r])};const er=ejemplo(X);if(er)o[s].err=er}const b=ambos(H),G=golesAmbos(H);if(b)o.b=Object.assign(b,G&&G.b);if(o.g&&G)Object.assign(o.g,G.g);return o}
module.exports={aprender,ambos,golesAmbos,crudo,ajuste,corrige,examen,pares,real,esperado,pasa,ST};
if(require.main===module){const d=JSON.parse(require('fs').readFileSync(require('path').join(__dirname,'..','data.json'),'utf8'));console.log(aprender(d.history));}
