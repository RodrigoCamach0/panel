// Escribe un aprendizaje corto por cada partido terminado (acierto o fallo de la variable de mayor probabilidad, goles contra lo esperado y qué deja), sin IA y sin costo.
// Uso: node lecciones.js   (lo corre run-all.js después de snapshot.js; trabaja sobre data.json e index.html de la misma carpeta)
const fs=require('fs'),path=require('path');
const DIR=fs.existsSync(path.join(__dirname,'index.html'))?__dirname:path.join(__dirname,'..'),DATA=path.join(DIR,'data.json'),HTML=path.join(DIR,'index.html');
const html=fs.readFileSync(HTML,'utf8');
const grab=n=>{const i=html.indexOf('function '+n+'(');if(i<0)throw new Error('falta '+n);let d=0,j=html.indexOf('{',i);for(let k=j;k<html.length;k++){if(html[k]=='{')d++;else if(html[k]=='}'){d--;if(!d)return html.slice(i,k+1)}}};
const a=html.indexOf('// ---- Variable de mayor probabilidad ampliada'),b=html.indexOf('// variable anterior',a);
const L=new Function(html.slice(a,b)+'\n'+grab('topVarL')+';return{tvTest,topVarL};')();
const CF=new Function(grab('calFit')+';return calFit;')();
const f1=x=>String(Math.round(x*10)/10).replace('.',',');

// la variable que se calificó: la guardada al congelar o, si es anterior a ese cambio, la fórmula de entonces
function variable(e){const P=e.pred;if(P.tv)return{l:P.tv.l,p:+P.tv.p,pr:P.tv.pr!=null?+P.tv.pr:+P.tv.p,ok:L.tvTest(P.tv.k)};const T=L.topVarL(+P.lh,+P.la,null,e.home,e.away).top;return{l:T.l,p:T.p,pr:T.p,ok:T.ok}}

// variantes de redacción: se elige una por partido (siempre la misma para ese partido) para que no se repitan las mismas palabras
const VER=3;
function hsh(t){let h=2166136261;for(const c of String(t)){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return h>>>0}
const cap=t=>t.charAt(0).toUpperCase()+t.slice(1);
// calificación de la variable de mayor probabilidad de un partido cerrado: {l,p,hit} o null
function califica(e){const P=e.pred;if(!P||P.lh==null||!/^\d+-\d+$/.test(e.score||''))return null;const[x,y]=e.score.split('-').map(Number),V=variable(e),hit=V.ok?V.ok(x,y,e.stats||null):null;return hit==null?null:{l:V.l,p:Math.round(V.p*1000)/1000,pr:Math.round(V.pr*1000)/1000,hit:!!hit}}
function leccion(e){const P=e.pred;if(!P||P.late||P.lh==null||!/^\d+-\d+$/.test(e.score||''))return null;
 const[x,y]=e.score.split('-').map(Number),V=variable(e),hit=V.ok?V.ok(x,y,e.stats||null):null;if(hit==null)return null;
 const H=e.home,A=e.away,lh=+P.lh,la=+P.la,E=lh+la,G=x+y,pc=Math.round(V.p*100),k=e.date+'|'+H+'|'+A,hk=hsh(k);
 const pick=(arr,salt)=>arr[(hk>>>(salt*3))%arr.length];
 const fav=P.H>=P.A+0.05?H:P.A>=P.H+0.05?A:null,favW=fav?(fav===H?x>y:y>x):null,favD=x===y,win=x>y?H:y>x?A:null;
 const v='«'+V.l+'»',Ef='~'+f1(E),gl=n=>n===1?'1 gol':n+' goles';
 const open=hit?pick([v+' ('+pc+' %) se cumplió','salió '+v+', que tenía '+pc+' %','se dio '+v+' ('+pc+' %)','buena lectura: '+v+', con '+pc+' %, se cumplió','acertó '+v+' ('+pc+' %)'],0)
  :pick([v+' ('+pc+' %) no se cumplió','no salió '+v+', pese a su '+pc+' %',v+' tenía '+pc+' % y esta vez no se dio','falló '+v+' ('+pc+' %)','se escapó '+v+' ('+pc+' %)'],0);
 const res=fav?(favW?pick([fav+' cumplió como favorito','ganó el favorito, '+fav,'el favorito, '+fav+', se llevó el partido',fav+' hizo valer su favoritismo'],1)
  :favD?pick([fav+' no pasó del empate','el favorito, '+fav+', se quedó en el empate',fav+', que era favorito, solo empató'],1)
  :pick(['el favorito, '+fav+', perdió','sorpresa: cayó '+fav+', que era favorito',fav+' perdió siendo favorito'],1))
  :win?pick(['en un partido parejo ganó '+win,win+' desniveló un duelo parejo'],1):pick(['empate en un partido parejo','terminó igualado un duelo parejo'],1);
 const gol=G>=E+1.2?pick(['hubo '+gl(G)+' cuando se esperaban '+Ef,'llovieron goles: '+G+' contra '+Ef+' esperados','el marcador se abrió más de lo previsto ('+gl(G)+', se esperaban '+Ef+')'],2)
  :G<=E-1.2?pick(['apenas '+gl(G)+' contra '+Ef+' esperados','faltó gol: '+G+' contra '+Ef,'fue más cerrado de lo previsto ('+gl(G)+', se esperaban '+Ef+')'],2)
  :pick(['los goles salieron como se esperaba ('+G+' contra '+Ef+')','se vieron '+gl(G)+', cerca de los '+Ef+' previstos','el total de goles ('+G+') fue el esperado ('+Ef+')'],2);
 const ctx=[];if(fav&&fav===A)ctx.push('con el favorito de visita');if(E>=2.6)ctx.push('de muchos goles esperados');if(E<=2.2)ctx.push('cerrados');if(!fav)ctx.push('parejos');
 const pz=pick(['partidos','duelos','juegos'],3),cx=ctx.length?pz+' '+ctx.join(' y '):pick(['partidos así','casos parecidos'],3);
 const deja=hit?pick(['Confirma la lectura del modelo en '+cx+'.','Suma confianza para '+cx+'.','Refuerza el patrón en '+cx+'.','Otro punto a favor del modelo en '+cx+'.','Buena señal para '+cx+'.'],4)
  :G>=E+1.2?pick(['El modelo esperaba menos goles: si en '+cx+' se repite, el aprendizaje automático sube los goles esperados (solo si el ajuste demuestra que mejora).','Queda anotado: en '+cx+' se vieron más goles de los previstos; si se repite y el ajuste lo confirma, se suben.','Para la próxima: si en '+cx+' siguen saliendo más goles, el panel lo corrige cuando el control lo confirme.'],4)
  :G<=E-1.2?pick(['El modelo esperaba más goles: si en '+cx+' se repite, el aprendizaje automático baja los goles esperados (solo si el ajuste demuestra que mejora).','Queda anotado: en '+cx+' hubo menos goles de los previstos; si se repite y el ajuste lo confirma, se bajan.','Para la próxima: si en '+cx+' siguen saliendo menos goles, el panel lo corrige cuando el control lo confirme.'],4)
  :pick(['Queda sumado para afinar '+cx+' de '+e.comp+'.','Se anota para ajustar '+cx+' en '+e.comp+'.','Un caso más para corregir la confianza en '+cx+' de '+e.comp+'.'],4);
 const text=pick([0,1],5)?cap(open)+': '+res+' y '+gol+'. '+deja:cap(open)+'. '+cap(res)+'; '+gol+'. '+deja;
 return{date:e.date,tag:(hit?'Acierto: ':'Fallo: ')+V.l,text,match:H+' '+e.score+' '+A,gen:true,k,ok:hit,v:VER}}

if(require.main===module){
 const D=JSON.parse(fs.readFileSync(DATA,'utf8'));D.lessons=D.lessons||[];
 const hist=new Map((D.history||[]).map(e=>[`${e.date}|${e.home}|${e.away}`,e]));let n=0;
 for(const l of D.lessons){if(!l.gen||l.v===VER)continue;const e=hist.get(l.k);let r=null;try{r=e&&leccion(e)}catch(x){}if(r){Object.assign(l,{text:r.text,tag:r.tag,v:VER});n++}}
 let gr=0;for(const e of D.history||[]){if(e.res&&e.grd)continue;let g=null;try{g=califica(e)}catch(x){}if(g&&JSON.stringify(g)!==JSON.stringify(e.grd)){e.grd=g;gr++}}
 // calibración: con los cierres (sin los tardíos), del % crudo del modelo a lo que se cumple; el panel y el robot la usan para mostrar y congelar el % realista
 /* desde el 2/12 (modelo actual) y como mucho los 600 más nuevos: los del modelo viejo cuentan en la efectividad, no acá */const cp=(D.history||[]).filter(e=>e.date>="2026-12-02").slice(0,600).filter(e=>e.grd&&!(e.pred&&(e.pred.late||e.pred.tv&&e.pred.tv.ap))).map(e=>({p:e.grd.pr!=null?e.grd.pr:e.grd.p,h:e.grd.hit?1:0}));let cc=false;if(cp.length){const C=CF(cp);if(JSON.stringify(C)!==JSON.stringify(D.cal)){D.cal=C;cc=true}}
 const have=new Set(D.lessons.filter(l=>l.gen).map(l=>l.k));
 for(const e of D.history||[]){const k=`${e.date}|${e.home}|${e.away}`;if(e.res||have.has(k))continue;let l=null;try{l=leccion(e)}catch(x){}if(l){D.lessons.push(l);have.add(k);n++}}
 // las generadas: como mucho las 150 más recientes; las escritas a mano no se tocan
 const gen=D.lessons.filter(l=>l.gen).sort((p,q)=>String(q.date).localeCompare(String(p.date))),keep=new Set(gen.slice(0,150));
 D.lessons=D.lessons.filter(l=>!l.gen||keep.has(l));
 if(n||gr||cc)fs.writeFileSync(DATA,JSON.stringify(D,null,1));
 console.log(`lecciones: ${gr} calificados · ${n} nuevas · ${D.lessons.filter(l=>l.gen).length} por partido · ${D.lessons.filter(l=>!l.gen).length} escritas`)}
module.exports={leccion,califica,calFit:CF};
