// Escribe un aprendizaje corto por cada partido terminado (acierto o fallo de la variable de mayor probabilidad, goles contra lo esperado y qué deja), sin IA y sin costo.
// Uso: node lecciones.js   (lo corre run-all.js después de snapshot.js; trabaja sobre data.json e index.html de la misma carpeta)
const fs=require('fs'),path=require('path');
const DIR=fs.existsSync(path.join(__dirname,'index.html'))?__dirname:path.join(__dirname,'..'),DATA=path.join(DIR,'data.json'),HTML=path.join(DIR,'index.html');
const html=fs.readFileSync(HTML,'utf8');
const grab=n=>{const i=html.indexOf('function '+n+'(');if(i<0)throw new Error('falta '+n);let d=0,j=html.indexOf('{',i);for(let k=j;k<html.length;k++){if(html[k]=='{')d++;else if(html[k]=='}'){d--;if(!d)return html.slice(i,k+1)}}};
const a=html.indexOf('// ---- Variable de mayor probabilidad ampliada'),b=html.indexOf('// variable anterior',a);
const L=new Function(html.slice(a,b)+'\n'+grab('topVarL')+';return{tvTest,topVarL};')();
const f1=x=>String(Math.round(x*10)/10).replace('.',',');

// la variable que se calificó: la guardada al congelar o, si es anterior a ese cambio, la fórmula de entonces
function variable(e){const P=e.pred;if(P.tv)return{l:P.tv.l,p:+P.tv.p,ok:L.tvTest(P.tv.k)};const T=L.topVarL(+P.lh,+P.la,null,e.home,e.away).top;return{l:T.l,p:T.p,ok:T.ok}}

function leccion(e){const P=e.pred;if(!P||P.late||P.lh==null||!/^\d+-\d+$/.test(e.score||''))return null;
 const[x,y]=e.score.split('-').map(Number),V=variable(e),hit=V.ok?V.ok(x,y,e.stats||null):null;if(hit==null)return null;
 const H=e.home,A=e.away,lh=+P.lh,la=+P.la,E=lh+la,G=x+y,pc=Math.round(V.p*100);
 const fav=P.H>=P.A+0.05?H:P.A>=P.H+0.05?A:null,favW=fav?(fav===H?x>y:y>x):null,favD=x===y;
 const gol=G>=E+1.2?`hubo más goles de lo esperado (${G} contra ~${f1(E)})`:G<=E-1.2?`hubo menos goles de lo esperado (${G} contra ~${f1(E)})`:`los goles salieron como se esperaba (${G} contra ~${f1(E)})`;
 const res=fav?(favW?`el favorito, ${fav}, ganó`:favD?`el favorito, ${fav}, no pasó del empate`:`el favorito, ${fav}, perdió`):'era un partido parejo';
 const ctx=[];if(fav&&fav===A)ctx.push('con el favorito de visita');if(E>=2.6)ctx.push('de muchos goles esperados');if(E<=2.2)ctx.push('cerrados');if(!fav)ctx.push('parejos');const cx=ctx.length?'partidos '+ctx.join(' y '):'partidos así';
 const deja=hit?`Confirma la lectura del modelo en ${cx}.`:G>=E+1.2?`El modelo esperaba menos goles: en ${cx} se corrige hacia arriba.`:G<=E-1.2?`El modelo esperaba más goles: en ${cx} se corrige hacia abajo.`:`Queda sumado para ajustar los próximos ${cx} de ${e.comp}.`;
 return{date:e.date,tag:(hit?'Acierto: ':'Fallo: ')+V.l,text:`«${V.l}» (${pc} %) ${hit?'se cumplió':'no se cumplió'}: ${res} y ${gol}. ${deja}`,match:`${H} ${e.score} ${A}`,gen:true,k:`${e.date}|${H}|${A}`,ok:hit}}

if(require.main===module){
 const D=JSON.parse(fs.readFileSync(DATA,'utf8'));D.lessons=D.lessons||[];
 const have=new Set(D.lessons.filter(l=>l.gen).map(l=>l.k));let n=0;
 for(const e of D.history||[]){const k=`${e.date}|${e.home}|${e.away}`;if(have.has(k))continue;let l=null;try{l=leccion(e)}catch(x){}if(l){D.lessons.push(l);have.add(k);n++}}
 // las generadas: como mucho las 150 más recientes; las escritas a mano no se tocan
 const gen=D.lessons.filter(l=>l.gen).sort((p,q)=>String(q.date).localeCompare(String(p.date))),keep=new Set(gen.slice(0,150));
 D.lessons=D.lessons.filter(l=>!l.gen||keep.has(l));
 if(n)fs.writeFileSync(DATA,JSON.stringify(D,null,1));
 console.log(`lecciones: ${n} nuevas · ${D.lessons.filter(l=>l.gen).length} por partido · ${D.lessons.filter(l=>!l.gen).length} escritas`)}
module.exports={leccion};
