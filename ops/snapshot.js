// Panel de fútbol: congela el pronóstico antes del inicio (con la variable de mayor probabilidad que muestra la página) y archiva los partidos terminados en "history".
// Uso: node snapshot.js            (normal: lo corren las tareas en cada ejecución)
//      (siempre reconstruye partidos terminados hace menos de 7 días sin pronóstico; quedan marcados "late" y no cuentan en la efectividad)
//      node snapshot.js --backfill (sin límite de días)
// Usa las mismas funciones de cálculo que la página (index.html en esta carpeta).
const fs=require('fs'),path=require('path');
const DIR=__dirname,DATA=path.join(DIR,'data.json'),HTML=path.join(DIR,'index.html');
const html=fs.readFileSync(HTML,'utf8');
const grab=n=>{const i=html.indexOf('function '+n+'(');if(i<0)throw new Error('falta '+n);let d=0,j=html.indexOf('{',i);for(let k=j;k<html.length;k++){if(html[k]=='{')d++;else if(html[k]=='}'){d--;if(!d)return html.slice(i,k+1)}}};
global.data=JSON.parse(fs.readFileSync(DATA,'utf8'));
const f5=(()=>{const a=html.indexOf('/*F5*/'),b=html.indexOf('/*/F5*/');return a>=0&&b>a?html.slice(a+6,b).replace(/const/g,'var').replace(/let/g,'var'):''})();
eval('var FORM={},GAPC=new Map();'+f5+grab('last3')+grab('buildForm')+grab('teamLgRate')+grab('isSeg')+grab('isIntl')+grab('isCupNac')+grab('rating')+grab('poisson')+';global.buildForm=buildForm;global.rating=rating;global.poisson=poisson');
buildForm();
// aprendizaje propio de cada estadística: se recalcula con los partidos terminados; si falla, queda el anterior
let APRS=false;try{const n=require('./aprende-stats.js').aprender(data.history||[]);if(Object.keys(n).length&&JSON.stringify(n)!==JSON.stringify(data.aprs)){data.aprs=n;APRS=true}}catch(e){console.log('AVISO snapshot: aprendizaje por estadística: '+e.message)}
// variable de mayor probabilidad: la misma función de la página, así lo que se califica es lo que se mostró
const tvA=html.indexOf("// ---- Variable de mayor probabilidad ampliada"),tvB=html.indexOf("// variable anterior",tvA),pjmI=html.indexOf("const PJM="),pjmE=html.indexOf("\n",pjmI);
eval((html.slice(pjmI,pjmE)+html.slice(tvA,tvB)).replace(/\bconst /g,"var ").replace(/\blet /g,"var ")+grab("baseStats")+grab("aprSt")+grab("statCal")+grab("cardsCtx")+grab("lgMatchF")+grab("tvExt")+grab("tsMix")+grab("tsTeam")+grab("tsLigas")+grab("tsGen")+";global.topVar=topVar;global.tvExt=tvExt");
const pjNum=v=>v!=null&&v!==''&&!isNaN(+v);
const kick=m=>new Date(`${m.date}T${m.time||'00:00'}:00-04:00`).getTime();
const now=Date.now(),iso=t=>new Date(t-4*3600e3).toISOString().slice(0,19)+'-04:00';
const r3=x=>Math.round(x*1000)/1000;
eval(grab('calP')+';global.calP=calP');
function tvOf(m,lh,la,R){try{const X=tvExt(m,+lh,+la,R||null),T=topVar(+lh,+la,X.cm,m.home,m.away,X).top;if(!T)return undefined;const C=data.cal;if(T.ap)return{k:T.k,l:T.l,p:r3(T.p),pr:r3(T.p),ap:1};return C&&C.active?{k:T.k,l:T.l,p:r3(calP(C,T.p)),pr:r3(T.p)}:{k:T.k,l:T.l,p:r3(T.p)}}catch(e){TVERR=TVERR||e.message;return undefined}}
var TVERR=null,BUSERR=null;
// córners, tiros, remates al arco, faltas, tarjetas y posesión esperados: se congelan con el pronóstico, así la página muestra siempre lo mismo
function statsOf(m,lh,la,R){try{const B=baseStats(m);const sc=statCal(m,+lh,+la,R||null,B.ph,B.pa);const pick=o=>{const x={};Object.keys(o).forEach(k=>{if(pjNum(o[k]))x[k]=r3(+o[k])});return x};return{st:{h:pick(B.ph),a:pick(B.pa),ts:B.fromTS||undefined,src:B.tsSrc},sc:sc?JSON.parse(JSON.stringify(sc)):undefined}}catch(e){TVERR=TVERR||e.message;return null}}
function predict(m){const R=rating(m);if(!R)return null;let lh=R.h,la=R.a;const P=m.projection||{};
if(P.home&&P.away&&pjNum(P.home.xg)&&pjNum(P.away.xg)){lh=+P.home.xg;la=+P.away.xg}
const W=m.weather;if(W&&pjNum(W.effect)){const f=1+Math.max(-.15,Math.min(.1,+W.effect));lh*=f;la*=f}
lh=Math.max(.15,lh);la=Math.max(.15,la);const GL=golW(m),q=gQ(m,poisson(lh,la),lh,la);const TS=((data.teamStats||{})[m.comp])||{},th=TS[m.home],ta=TS[m.away],cm=th&&ta&&pjNum(th.cards)&&pjNum(ta.cards)?r3(+th.cards+ +ta.cards):null;
const tv=tvOf(m,lh,la,R);const S=statsOf(m,lh,la,R);
return{tv,H:r3(q.H),D:r3(q.D),A:r3(q.A),B:r3(q.B),O:r3(q.O),O4:r3(q.O4),sh:r3(q.sh),sa:r3(q.sa),score:q.score,lh:r3(lh),la:r3(la),cm,gl:GL||undefined,
 st:S&&S.st,sc:S&&S.sc,away:{fav:q.A>q.H},absences:!!m.absences,lineups:!!(m.lineups&&(m.lineups.read||(m.lineups.xi&&m.lineups.xi.status==='confirmadas')))}}
// autorreparación: si a una función copiada de la página le falta otra (p. ej. se agregó una nueva en index.html), se la busca en index.html y se la carga sola
const HEALED=[];['last3','buildForm','teamLgRate','isIntl','rating','poisson','topVar','tvExt','baseStats','statCal','cardsCtx','lgMatchF','tsMix','tsTeam','tsLigas','tsGen','calP','tvOf','statsOf','pjNum','r3','kick'].forEach(n=>{try{global[n]=eval(n)}catch(e){}});try{global.PJM=eval('PJM')}catch(e){}
function heal(fn){for(let i=0;i<20;i++){try{return fn()}catch(e){const mm=/^([A-Za-z_$][A-Za-z0-9_$]*) is not defined/.exec(e&&e.message||'');if(!mm)throw e;const n=mm[1];let code=null;if(html.includes('function '+n+'('))code=grab(n);else{const k=html.search(new RegExp('(?:const|let|var) '+n.replace(/[$]/g,'[$]')+'='));if(k>=0)code=html.slice(k,html.indexOf(String.fromCharCode(10),k)).replace(/^(const|let) /,'var ')}if(!code||HEALED.includes(n))throw e;(0,eval)(code);HEALED.push(n)}}}
{const S=(data.matches||[]).filter(m=>m.pred&&m.pred.lh!=null).slice(0,12);for(const m of S){try{heal(()=>{const R=rating(m),c=Object.assign({},m,{pred:null}),X=tvExt(c,+m.pred.lh,+m.pred.la,R);topVar(+m.pred.lh,+m.pred.la,X.cm,m.home,m.away,X);const B=baseStats(c);statCal(c,+m.pred.lh,+m.pred.la,R,B.ph,B.pa)})}catch(e){}}if(HEALED.length)console.log('snapshot: se autocompletaron funciones de la página: '+HEALED.join(', '))}
const FZMIN=+(process.env.FZMIN||22);
const backfill=process.argv.includes('--backfill');let frozen=0,late=0,arch=0,upd=0;
(data.matches||[]).forEach(m=>{const t=kick(m),fin=m.status==='final';
 // 30 min antes (ya con alineaciones; un vigilante dispara el robot cada 10 min cerca del inicio): congela y reemplaza el provisorio. Hasta 24 h antes: provisorio que se rehace en cada corrida.
 if(!fin&&t>now&&t-now<=FZMIN*60e3&&(!m.pred||m.pred.early)){const p=predict(m);if(p){m.pred=Object.assign(p,{at:iso(now)});frozen++}return}
 if((!m.pred||m.pred.early)&&!fin&&t>now&&t-now<=24*3600e3){const p=predict(m);if(p){m.pred=Object.assign(p,{at:iso(now),early:true});frozen++}return}
 // si la última corrida antes del inicio no llegó a la ventana, vale el provisorio más reciente (también es previo al partido)
 if(m.pred&&m.pred.early&&t<=now){delete m.pred.early;m.pred.ult=true;upd++}
 // pronósticos congelados antes de este cambio, sin la variable guardada: se completa mientras el partido no empezó
 if(m.pred&&(!m.pred.tv||(data.cal&&data.cal.active&&m.pred.tv.pr==null))&&!m.pred.late&&!fin&&t>now&&m.pred.lh!=null){let R=null;try{R=rating(m)}catch(e){}const tv=tvOf(m,m.pred.lh,m.pred.la,R);if(tv){m.pred.tv=tv;upd++}}
 // ya empezado o terminado sin la variable guardada (falló el congelado): se reconstruye con los goles congelados (marcada re) para que tarjeta y calificación digan lo mismo
 if(m.pred&&!m.pred.tv&&!m.pred.late&&m.pred.lh!=null&&t<=now&&now-t<=10*864e5){let R=null;try{R=rating(m)}catch(e){}const tv=tvOf(m,m.pred.lh,m.pred.la,R);if(tv){m.pred.tv=Object.assign(tv,{re:true});upd++}}
 if(m.pred&&!m.pred.st&&!m.pred.late&&m.pred.lh!=null&&(t>now||now-t<=10*864e5)){let R=null;try{R=rating(m)}catch(e){}const S=statsOf(m,m.pred.lh,m.pred.la,R);if(S&&S.st){m.pred.st=Object.assign(S.st,t>now?{}:{re:true});if(S.sc)m.pred.sc=S.sc;upd++}}
 if(m.pred)return;
 if(false){}
 else if(!fin&&t<=now&&now-t<=20*60e3){const p=predict(m);if(p){m.pred=Object.assign(p,{at:iso(now),late:true});late++}}
 else if(fin&&(backfill||now-t<=7*864e5)){const p=predict(m);if(p){m.pred=Object.assign(p,{at:iso(now),late:true,rebuilt:true});late++}}});
// buscador por estadística: se guarda una vez por pronóstico y solo antes de empezar
(data.matches||[]).forEach(m=>{const P=m.pred;if(!P||P.bus||P.late||P.lh==null||m.status==='final'||kick(m)<=now)return;try{let R=null;try{R=rating(m)}catch(e){}const X=tvExt(m,+P.lh,+P.la,R),T=topVar(+P.lh,+P.la,X.cm,m.home,m.away,X),b=busDe(T,X,P.st&&P.st.src),C=data.cal;if(C&&C.active)for(const k in b)if(!tvOwn(X,k+'_')&&!(X.gol&&X.gol[k]))b[k][1]=r3(calP(C,b[k][1]));b.g&&(b.g[0]=r3(+P.lh+ +P.la));P.bus=b;upd++}catch(e){BUSERR=BUSERR||e.message}});
if(BUSERR)console.log('AVISO snapshot: falló el buscador por estadística: '+BUSERR);
data.history=data.history||[];const hk=h=>`${h.date}|${h.home}|${h.away}`,have=new Map(data.history.map(h=>[hk(h),h]));
(data.matches||[]).forEach(m=>{if(m.status!=='final'||!m.pred||!/^\d+-\d+$/.test(m.score||''))return;const k=hk(m),e=have.get(k);
 if(!e){const n={date:m.date,time:m.time,comp:m.comp,home:m.home,away:m.away,score:m.score,pred:m.pred,review:m.review||null};if(m.stats&&m.stats.home)n.stats={home:m.stats.home,away:m.stats.away};data.history.unshift(n);have.set(k,n);arch++}
 else{if(e.score!==m.score){e.score=m.score;upd++}if(m.review&&JSON.stringify(m.review)!==JSON.stringify(e.review)){e.review=m.review;upd++}}});
// correcciones: lo que la página mostró antes del partido cuando el robot no lo congeló (registro del navegador)
{let CO={};try{CO=require('./correcciones-tv.js')}catch(e){}const apl=x=>{const c=CO[`${x.date}|${x.home}|${x.away}`];if(c&&x.pred&&(!x.pred.tv||x.pred.tv.re)&&(!x.pred.tv||x.pred.tv.l!==c.l||x.pred.tv.re!=='navegador')){x.pred.tv={k:c.k,l:c.l,p:c.p,re:'navegador'};upd++}};(data.matches||[]).forEach(apl);(data.history||[]).forEach(apl)}
data.history.forEach(h=>{if(h.pred&&!h.pred.tv&&!h.pred.late&&h.pred.lh!=null&&now-kick(h)<=10*864e5){const mm=(data.matches||[]).find(x=>hk(x)===hk(h));if(mm&&mm.pred&&mm.pred.tv){h.pred.tv=mm.pred.tv;upd++;return}let R=null;try{R=rating(h)}catch(e){}const tv=tvOf(h,h.pred.lh,h.pred.la,R);if(tv){h.pred.tv=Object.assign(tv,{re:true});upd++}}});
upd+=require('./historial.js').descanso(data.history,data.matches);
try{const ha=new Set(data.history.map(hk));if(ha.size>=250)require('./historial-recuperado.js').forEach(h=>{if(!ha.has(hk(h))){data.history.push(h);upd++}})}catch(e){}
data.history.sort((a,b)=>(b.date+b.time).localeCompare(a.date+a.time));data.history=require('./historial.js').recortar(data.history);
if(frozen||late||arch||upd||APRS){fs.writeFileSync(DATA,JSON.stringify(data,null,1))}
// alarma: un pronóstico sin la variable de mayor probabilidad no se puede calificar igual que lo que se mostró
{const sin=(data.matches||[]).filter(m=>m.pred&&!m.pred.late&&!m.pred.tv&&m.pred.lh!=null);if(TVERR||sin.length){console.log(`AVISO snapshot: ${sin.length} pronósticos sin variable de mayor probabilidad${TVERR?` (falla: ${TVERR})`:''}`)}}
{const sin=(data.matches||[]).filter(m=>{const t=kick(m);return m.status!=='final'&&!m.pred&&t>now&&t-now<=24*3600e3});if(sin.length)console.log('OJO, sin pronóstico: '+sin.map(m=>`${m.comp} ${m.home}-${m.away}`).join('; '))}
console.log(`snapshot: ${frozen} pronósticos congelados, ${late} tardíos/reconstruidos, ${arch} partidos archivados, ${upd} actualizados. Historial: ${data.history.length}.`);
