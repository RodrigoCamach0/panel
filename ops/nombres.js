// Empareja los nombres de ESPN con los de nuestra tabla («Stade Rennais» = «Rennes») para que ningún partido quede sin análisis por el nombre.
// Uso: lo usa refresh.js. emparejar(listaESPN,nombresTabla) → {nombreESPN:nombreTabla}; arreglar(data) corrige los partidos que ya entraron con el nombre de ESPN.
const nrm=x=>String(x||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/\b([a-z])\.(?=[a-z]\.)/g,'$1').replace(/\./g,'').replace(/\b(fc|cf|afc|cd|sc|club|de|del|ca|ec|se|cr)\b/g,' ').replace(/[^a-z0-9]+/g,' ').trim();
// los que no se parecen en nada (traducidos o siglas)
const FIJOS={"fc cologne":"Colonia","cologne":"Colonia","stade rennais":"Rennes","d.c. united":"DC United","adt":"Asociación Deportiva Tarma","utc":"CD UT Cajamarca","cienciano del cusco":"Cienciano"};
const fijo=x=>FIJOS[String(x).toLowerCase()];
const punt=(a,b)=>{a=nrm(a);b=nrm(b);if(!a||!b)return 0;if(a===b)return 3;if(a.includes(b)||b.includes(a))return 2;const B=b.split(' ');return a.split(' ').filter(w=>w.length>2&&B.includes(w)).length};
// de a uno, del parecido más claro al menos claro; si al final sobra uno solo de cada lado, son el mismo equipo
function emparejar(E,T){const out={},libre=new Set(T),pend=E.map(e=>typeof e==='string'?{n:e,s:e}:e);
 const toma=(e,t)=>{out[e.n]=t;libre.delete(t);pend.splice(pend.indexOf(e),1)};
 for(const e of [...pend]){const f=fijo(e.n);if(f&&libre.has(f))toma(e,f)}
 for(const min of [3,2,1]){let ch=true;while(ch){ch=false;for(const e of [...pend]){const L=[...libre].map(t=>[t,Math.max(punt(e.n,t),punt(e.s,t))]).filter(x=>x[1]>=min).sort((a,b)=>b[1]-a[1]);if(L.length&&(L.length===1||L[0][1]>L[1][1])){const riv=pend.filter(x=>x!==e&&Math.max(punt(x.n,L[0][0]),punt(x.s,L[0][0]))>=L[0][1]);if(!riv.length){toma(e,L[0][0]);ch=true}}}}}
 if(pend.length===1&&libre.size===1&&E.length===T.length)toma(pend[0],[...libre][0]);
 return out}
const tabla=(D,c)=>Object.keys((D.standings||{})[c]||{}).filter(t=>D.standings[c][t]&&D.standings[c][t].gp!=null);
// equipos que figuran en partidos o resultados de una liga pero no en su tabla
function fuera(D,c){const T=new Set(tabla(D,c));if(T.size<8)return[];return[...new Set([...(D.matches||[]),...(D.leagueResults||[])].filter(r=>r.comp===c).flatMap(r=>[r.home,r.away]))].filter(t=>!T.has(t))}
// cambia el nombre de ESPN por el de la tabla en partidos y resultados (D.nombres[liga][nombre ESPN]=nombre de la tabla)
function arreglar(D){let n=0;for(const[c,N]of Object.entries(D.nombres||{})){const T=new Set(tabla(D,c));const a=t=>!T.has(t)&&N[t]&&T.has(N[t])?N[t]:t;
 for(const L of[D.matches,D.leagueResults,D.results,D.history])for(const m of L||[]){if(m.comp!==c)continue;for(const k of['home','away']){const v=a(m[k]);if(v!==m[k]){if(D.escudos&&D.escudos[m[k]]&&!D.escudos[v])D.escudos[v]=D.escudos[m[k]];for(const o of['absences'])if(m[o]&&m[o][m[k]]){m[o][v]=m[o][m[k]];delete m[o][m[k]]}m[k]=v;n++}}}
 const vis=[];D.leagueResults=(D.leagueResults||[]).filter(r=>{if(r.comp!==c)return true;if(vis.some(x=>x.home===r.home&&x.away===r.away&&Math.abs(Date.parse(x.date)-Date.parse(r.date))<=2*864e5))return false;vis.push(r);return true})}
 return n}
// parecido entre dos nombres del mismo club: 3 = igual, 2.5 = son sus iniciales (PSG), menos = palabras en común
const palabras=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\b(fc|cf|club|sc|ac)\b/g,' ').split(/[^a-z0-9]+/).filter(Boolean);
function parecido(a,b){const A=palabras(a),B=palabras(b);if(!A.length||!B.length)return 0;if(A.join(' ')===B.join(' '))return 3;const ini=(x,y)=>x.length===1&&y.length>2&&x[0]===y.map(w=>w[0]).join('');if(ini(A,B)||ini(B,A))return 2.5;return A.filter(w=>B.includes(w)).length/Math.max(A.length,B.length)}
// ¿FotMob trae los equipos al revés que nosotros?
const alReves=(t0,t1,local,visita)=>parecido(t1,local)+parecido(t0,visita)>parecido(t0,local)+parecido(t1,visita);
// equipos que tienen guardada la forma de otro club nuestro
const cruzados=F=>Object.keys(F).filter(n=>parecido(F[n].fotmobName,n)<1&&Object.keys(F).some(o=>o!==n&&(F[o].id==null||F[o].id!==F[n].id)&&parecido(F[n].fotmobName,o)>=2.5));
module.exports={parecido,alReves,cruzados,fijo,emparejar,arreglar,fuera,tabla,nrm};
