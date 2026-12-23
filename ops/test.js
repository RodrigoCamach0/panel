// Pruebas automáticas de los cálculos del panel. Uso: node ops/test.js (desde la carpeta del panel)
const fs=require('fs'),path=require('path');const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const grab=n=>{const i=html.indexOf('function '+n+'(');let d=0,j=html.indexOf('{',i);for(let k=j;k<html.length;k++){if(html[k]=='{')d++;else if(html[k]=='}'){d--;if(!d)return html.slice(i,k+1)}}throw new Error('no encontré '+n)};
const a=html.indexOf('// ---- Variable de mayor probabilidad ampliada'),b=html.indexOf('// variable anterior',a);if(a<0||b<0)throw new Error('no encontré el bloque de la variable');
const code=grab('poisson')+'\n'+html.slice(a,b)+'\n;return{topVar,tvTest,poisson,cntOver,statSum,TVCAP};';
const L=new Function('qFam',code)(()=> 'Goles');
let ok=0,fail=0;const t=(name,cond)=>{if(cond){ok++}else{fail++;console.log('FALLA:',name)}};const near=(x,y,e)=>Math.abs(x-y)<(e||1e-6);
// 1) Poisson: las probabilidades suman 1
for(const[lh,la]of[[1.4,1.1],[0.4,2.6],[2.2,0.3]]){const q=L.poisson(lh,la);t(`poisson ${lh}-${la} suma 1`,near(q.H+q.D+q.A,1,1e-9));t(`poisson ${lh}-${la} ambos marcan entre 0 y 1`,q.B>=0&&q.B<=1)}
// 2) Variable: complementos, doble oportunidad y techo de 85 %
for(const[lh,la,cm]of[[1.5,1.2,3.8],[2.6,0.4,4.4],[0.9,0.8,null],[3.1,2.4,5.2]]){const R=L.topVar(lh,la,cm,'Local','Visita',{co:cm?9.4:null,sh:cm?24:null,ot:cm?8.5:null,oth:cm?4.6:null,ota:cm?3.9:null}),g=k=>(R.all.find(v=>v.k===k)||{}).p;
 t(`${lh}-${la}: más y menos de 2.5 suman 1`,near(g('o25')+g('u25'),1));t(`${lh}-${la}: 1X + gana visitante = 1`,near(g('1X')+g('2'),1,1e-9));t(`${lh}-${la}: ambos marcan sí + no = 1`,near(g('bs')+g('bn'),1));
 t(`${lh}-${la}: todas entre 0 y 1`,R.all.every(v=>v.p>=0&&v.p<=1));const el=R.all.filter(v=>v.p>=0.5&&v.p<=L.TVCAP);t(`${lh}-${la}: la elegida respeta el techo de 85 %`,!el.length||R.top.p<=L.TVCAP);
 t(`${lh}-${la}: la elegida es la de mayor probabilidad entre las informativas`,!el.length||el.every(v=>v.p<=R.top.p+1e-12))}
// 3) Pruebas de cumplimiento con el marcador y con estadísticas
const S={home:{corners:6,yellows:2,reds:0,shots:14,onTarget:5},away:{corners:4,yellows:3,reds:1,shots:9,onTarget:2},ht:{score:[1,0]}};
t('más de 2.5 con 2-1 se cumple',L.tvTest('o25')(2,1)===true);t('más de 2.5 con 1-0 no se cumple',L.tvTest('o25')(1,0)===false);t('local o empate con 1-1 se cumple',L.tvTest('1X')(1,1)===true);
t('más de 5.5 tarjetas con 6 se cumple',L.tvTest('c_o_5')(0,0,S)===true);t('menos de 9.5 córners con 10 no se cumple',L.tvTest('k_u_9')(0,0,S)===false);
t('tiros al arco del local más de 4.5 con 5 se cumple',L.tvTest('th_o_4')(0,0,S)===true);t('gol en el primer tiempo con 1-0 al descanso se cumple',L.tvTest('g1h')(1,0,S)===true);
t('sin estadísticas no se califica (null)',L.tvTest('k_o_9')(1,0,null)===null);t('suma de tarjetas incluye rojas',L.statSum(S,'cards')===6);
t("hándicap: -1.5 pide ganar por 2; +1.5 se cumple perdiendo por 1",L.tvTest("hm15")(2,0)===true&&L.tvTest("hm15")(2,1)===false&&L.tvTest("ap15")(2,1)===true&&L.tvTest("ap15")(3,1)===false&&L.tvTest("hp15")(0,1)===true&&L.tvTest("am15")(0,2)===true);{const T=L.topVar(2.6,0.5,null,"Local","Visita");const v=T.all.find(x=>x.k==="hm15"),w=T.all.find(x=>x.k==="ap15");t("hándicap: las dos caras suman 100 % y el +1.5 obvio no se elige",v&&w&&Math.abs(v.p+w.p-1)<1e-9&&!(T.top.k==="ap15"&&T.top.p>L.TVCAP))}
// 4) Distribución de conteos: más línea, menos probabilidad
t('córners: P(más de 8.5) > P(más de 10.5)',L.cntOver(9.4,8,1.5)>L.cntOver(9.4,10,1.5));
// 5) Plan Plus: la web pública no lleva el análisis completo y el paquete de Supabase lo trae entero
{const P=require('./premium.js');const D={teamStats:{Liga:{'Atlético':{corners:5},'Otro':{corners:3}}},teamForm:{'Atletico':{games:[1]}},matches:[{date:'2026-12-03',comp:'Liga',home:'Atlético',away:'Otro',pred:{H:.5,D:.3,A:.2,lh:1.4,score:[1,0]},script:{preview:'x'},lineups:{xi:1},h2h:[{score:'1-0'}]}]};
 const b=P.bundle(D.matches[0],D),S=P.strip(JSON.parse(JSON.stringify(D)));
 t('plus: el paquete trae pronóstico, previa, alineaciones y cara a cara',b.pred.lh===1.4&&b.script.preview==='x'&&b.lineups.xi===1&&b.h2h.length===1);
 t('plus: el paquete trae promedios de los dos equipos y la forma (nombre sin tilde)',b.ts['Atlético'].corners===5&&b.ts.Otro.corners===3&&b.tf['Atlético'].games.length===1);
 t('plus: la versión pública deja solo 1X2 y sin guion',JSON.stringify(S.matches[0].pred)==='{"H":0.5,"D":0.3,"A":0.2}'&&!S.matches[0].script);
 t('gratis: alineaciones y cara a cara quedan públicas',S.matches[0].lineups.xi===1&&S.matches[0].h2h.length===1);
 t('plus: la versión pública no lleva los promedios del modelo; la forma reciente es pública',!S.teamStats&&S.teamForm&&S.premium===true);
 {const W=require('./push.js'),c=require('crypto'),ua=c.createECDH('prime256v1');ua.generateKeys();const au=c.randomBytes(16).toString('base64url'),now=Date.parse('2026-12-10T21:00:00-04:00');
 t('avisos: el mensaje cifrado lo abre el teléfono y solo entran los partidos de la próxima hora',W.decrypt(W.encrypt('Bolívar 62 %',ua.getPublicKey().toString('base64url'),au),ua,au)==='Bolívar 62 %'&&W.pendientes({matches:[{date:'2026-12-10',time:'22:00',home:'A',away:'B'},{date:'2026-12-10',time:'23:30',home:'C',away:'D'},{date:'2026-12-10',time:'21:02',home:'E',away:'F'},{date:'2026-12-10',time:'21:30',home:'G',away:'H',status:'en juego'}]},now).map(m=>m.home).join()==='A')}
{const now=Date.parse('2026-12-10T15:00:00-04:00'),mk=(h,time,p,st)=>({date:'2026-12-10',time,home:h,away:'B',status:st||'',pred:{H:.5,D:.3,A:.2,tv:{k:'1',l:'Gana '+h,p}}}),G=P.gratis({matches:[mk('Ya','12:00',.95),mk('Vivo','16:00',.9,'en juego'),mk('Uno','18:00',.7),mk('Dos','21:00',.8)]},now),S2=P.strip({matches:[mk('Dos','21:00',.8)]});t('plus: la jugada gratis es la más alta de hoy que no empezó, y el partido igual pierde su análisis',G&&G.tv.l==='Gana Dos'&&G.k==='2026-12-10|Dos|B'&&!S2.matches[0].pred.tv)}
{const F=P.strip({matches:[{status:'final',score:'2-1',pred:{H:.5,D:.3,A:.2,lh:1.4,B:.4}}]});t('plus: un partido terminado conserva el pronóstico completo para calificarlo',F.matches[0].pred.lh===1.4&&F.matches[0].pred.B===.4)}
 t('plus: la clave coincide con la del panel',P.key(D.matches[0])==='2026-12-03|Atlético|Otro')}
// 6) Dólar paralelo: mediana de los mercados, sin ofertas raras
{const Q=require('./dolar.js');
 t('dólar: mediana de los ask válidos',Q.cotizar({a:{ask:12.08},b:{ask:12.1},c:{ask:12.2},d:[]})===12.1);
 t('dólar: descarta una oferta rara (más de 15 % lejos)',Q.cotizar({a:{ask:12},b:{ask:12.2},c:{ask:12.1},d:{ask:30}})===12.1);
 t('dólar: con menos de 2 mercados no cotiza',Q.cotizar({a:{ask:12}})===null&&Q.cotizar(null)===null)}
// 7) Lector gratis de capturas: del texto leído salen el partido y la condición
{const sp=new Function(grab("shotParse")+";return shotParse")();const f=(x,p)=>sp(x,p).map(r=>r.home+"|"+r.away+"|"+r.type+"|"+r.line).join(";");
 t("lector: doble oportunidad en dos líneas y ambos marcan, sin montos",f("Real Madrid - Barcelona\n03/12 16:00\nDoble oportunidad\n1X\n1.70\nLiverpool vs Arsenal\nAmbos equipos marcan: Sí\nPosible ganancia Bs 314,00")==="Real Madrid|Barcelona|1X|;Liverpool|Arsenal|btts_yes|");
 t("lector: condición antes del partido y goles de un equipo",f("Más de 2.5\nTotal de goles\nBolívar - The Strongest\n1.90\nTotal de goles del Millonarios: Más de 0.5\nAtlético Nacional - Millonarios")==="Bolívar|The Strongest|tot_over|2.5;Atlético Nacional|Millonarios|away_over|0.5");
 t("lector: equipos en dos líneas reconocidos con los nombres del panel",f("Bayern Múnich\nBorussia Dortmund\nResultado final\nBayern Múnich\nChelsea FC x Tottenham\nEmpate o Tottenham",[["Bayern Munich","Borussia Dortmund"],["Chelsea","Tottenham Hotspur"]])==="Bayern Munich|Borussia Dortmund|1|;Chelsea|Tottenham Hotspur|X2|");
 t("lector: la selección en la misma línea que la cuota (y 1X leído como IX)",f("Aurora - Independiente Petrolero\nDoble oportunidad\nIX          1.70")==="Aurora|Independiente Petrolero|1X|");
 t("lector: un título arriba no corre las condiciones (condición debajo del partido)",f("Mis partidos de hoy\nSábado 05/12\nAston Villa vs Crystal Palace\nMás de 1.5 goles\nNapoli vs Lecce\nGana Napoli\nVillarreal vs Real Sociedad\nAmbos marcan")==="Aston Villa|Crystal Palace|tot_over|1.5;Napoli|Lecce|1|;Villarreal|Real Sociedad|btts_yes|");
 t("lector: sin partidos no inventa filas",sp("Cuota total 3.14\nApostar",null).length===0)}
// chat: corrector de tipeo (no toca equipos ni palabras comunes)
{const i=html.indexOf('const CHVOC='),j=html.indexOf('function chTeamWords(',i);const fx=new Function('chTeamWords',html.slice(i,j)+grab("chLev")+';'+grab("chFix")+';return chFix')(()=>new Set(["bayern","roma"]));
 t("chat: corrige «quin hzce el primer dizpzro»",fx("quin hzce el primer dizpzro")==="quien hace el primer disparo");
 t("chat: no cambia nombres de equipos («roma» no pasa a «roja»)",fx("gana la roma")==="gana la roma");
 t("chat: no cambia palabras comunes («cuotas», «puedo»)",fx("puedo ver las cuotas")==="puedo ver las cuotas")}
// Aprendizajes: cuentan desde el 1.er cierre, con efecto que crece con los cierres
{const sh=new Function(grab("lwShrink")+";return lwShrink")();t("aprendizaje: con 1 cierre el efecto es chico",Math.abs(sh(1.5,1)-1)<0.06);t("aprendizaje: con más cierres el efecto crece",sh(1.5,20)-1>sh(1.5,5)-1&&sh(1.5,5)-1>sh(1.5,1)-1);t("aprendizaje: sin desvío no cambia",sh(1,3)===1)}
// La página entera compila (las pruebas de arriba toman funciones sueltas y no ven un error de sintaxis en otra parte)
{const R=new Function(grab("poisson")+grab("pzOk")+grab("xgDe")+"const XGC=new Map();"+grab("pzXg")+";return{poisson,pzXg}")();const r3=x=>Math.round(x*1000)/1000;
 t("el 1X2 público es el del robot (se recupera de H/D/A)",[[1.135,1.15],[3.1,.4],[.5,2.6],[1.9,1.7]].every(([h,a])=>{const q=R.poisson(h,a),z=R.pzXg({status:"próximo",pred:{H:r3(q.H),D:r3(q.D),A:r3(q.A)}}),w=R.poisson(z[0],z[1]);return Math.abs(w.H-q.H)<.002&&Math.abs(w.A-q.A)<.002}));
 t("el pronóstico provisorio del robot manda sobre el recálculo",R.pzXg({status:"próximo",pred:{lh:1.2,la:.9,early:true,tv:{k:"u35"}}})[0]===1.2&&R.pzXg({status:"próximo"})===null)}
{const NB=require("./nombres.js"),T=["PSG","Rennes","Paris FC","Le Havre","Monaco","Lens","Lille","Zeta"],P=NB.emparejar([{n:"Paris FC",s:"Paris FC"},{n:"Paris Saint-Germain",s:"PSG"},{n:"Stade Rennais",s:"Rennes"},{n:"Le Havre AC",s:"Le Havre"},{n:"AS Monaco",s:"Monaco"},{n:"Lens",s:"Lens"},{n:"Lille",s:"Lille"},{n:"Nombre Rarísimo",s:"Raro"}],T);
 t("nombres de ESPN: cada equipo con el suyo, y el que sobra por descarte",P["Stade Rennais"]==="Rennes"&&P["Paris Saint-Germain"]==="PSG"&&P["Paris FC"]==="Paris FC"&&P["Nombre Rarísimo"]==="Zeta");
 const D={standings:{"Ligue 1":Object.fromEntries(T.map(t=>[t,{gp:1}]))},nombres:{"Ligue 1":{"Stade Rennais":"Rennes"}},matches:[{comp:"Ligue 1",date:"2026-12-13",home:"Stade Rennais",away:"Monaco"}],leagueResults:[{comp:"Ligue 1",date:"2026-12-05",home:"Lens",away:"Rennes",score:"1-0"},{comp:"Ligue 1",date:"2026-12-05",home:"Lens",away:"Stade Rennais",score:"1-0"}]};
 t("nombres: antes de arreglar se detecta el equipo fuera de la tabla",NB.fuera(D,"Ligue 1").join()==="Stade Rennais");NB.arreglar(D);t("nombres: corrige partidos y no duplica resultados",D.matches[0].home==="Rennes"&&D.leagueResults.length===1&&!NB.fuera(D,"Ligue 1").length)}
{const lr=new Function(grab("teamLgRate")+";return teamLgRate")();t("copa: un equipo de Primera Federación vale menos que uno de LaLiga",lr([{comp:"Primera Federacion - Group 2"},{comp:"Primera Federacion - Group 2"},{comp:"Copa del Rey"}])===.66&&lr([{comp:"LaLiga"}])===.96)}
{const f5=html.slice(html.indexOf('/*F5*/')+6,html.indexOf('/*/F5*/')).replace(/const/g,'var').replace(/let/g,'var'),g=n=>{const i=html.indexOf('function '+n+'(');let d=0;for(let k=html.indexOf('{',i);;k++){if(html[k]==='{')d++;else if(html[k]==='}'&&!--d)return html.slice(i,k+1)}};
 const D={standings:{"Premier League":{Liverpool:{gp:1}},"Liga Uruguay":{"Liverpool FC":{gp:1},Racing:{gp:1}},LaLiga:{Racing:{gp:1}},"Champions League":{Liverpool:{gp:1},Porto:{gp:1}}},leagueResults:[{comp:"Premier League",date:"2026-12-05",home:"Chelsea",away:"Liverpool",score:"3-0"},{comp:"Liga Uruguay",date:"2026-12-06",home:"Peñarol",away:"Liverpool FC",score:"1-0"},{comp:"LaLiga",date:"2026-12-04",home:"Racing",away:"Betis",score:"2-0"},{comp:"Liga Uruguay",date:"2026-12-03",home:"Racing",away:"Nacional",score:"0-1"}],teamForm:{"Liverpool FC":{games:[{date:"2026-11-20",comp:"Liga AUF Uruguaya",opp:"Danubio",gf:0,ga:2,ha:"L"}]}}};
 const l3=new Function('data','var FORM={},GAPC=new Map();'+f5+g('last3')+g('buildForm')+g('isIntl')+';buildForm();return (c,x)=>last3({comp:c,date:"2026-12-12"},x).map(z=>z.opp).join()')(D);
 {const D2=JSON.parse(JSON.stringify(D));D2.teamForm={Liverpool:{games:[{date:"2026-12-10",comp:"EFL Cup",opp:"Bradford",gf:8,ga:0,ha:"L"},{date:"2026-12-09",comp:"Copa del Rey",opp:"X",gf:5,ga:0,ha:"L"},{date:"2026-12-08",comp:"Champions League",opp:"Porto",gf:1,ga:2,ha:"L"}]}};const L2=new Function('data','var FORM={},GAPC=new Map();'+f5+g('last3')+g('buildForm')+g('isIntl')+';buildForm();return (c,x)=>last3({comp:c,date:"2026-12-12"},x).map(z=>z.opp).join()')(D2);t("las copas de un país cuentan en la forma, marcadas como copa",L2("Premier League","Liverpool")==="Bradford,X,Porto,Chelsea")}
 t("equipos con el mismo nombre no se mezclan (Liverpool, Racing)",l3("Premier League","Liverpool")==="Chelsea"&&l3("Champions League","Liverpool")==="Chelsea"&&l3("Liga Uruguay","Liverpool FC")==="Peñarol,Danubio"&&l3("LaLiga","Racing")==="Betis"&&l3("Liga Uruguay","Racing")==="Nacional")}
{const S=[...html.matchAll(/<script(?![^>]*src)[^>]*>([\s\S]*?)<\/script>/g)].map(x=>x[1]).join("\n").replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/g,'""');t("sin código que rompa teléfonos viejos (?? ni ?.)",!/[^?]\?\?[^?=]/.test(S.replace(/\/[^/\n]*\?\?[^/\n]*\//g,""))&&!/\?\.[A-Za-z_$\[(]/.test(S))}
{const a=html.indexOf("var _DN=Date.now"),b=html.indexOf(eol2="\n",html.indexOf("function clockFix(",a));const sb={Date:{now:()=>1e12,parse:Date.parse},document:{getElementById:()=>({}),createElement:()=>({})},sessionStorage:{getItem:()=>"1"}};sb.Date.now=()=>1e12;const src=html.slice(a,b);const f=new Function("Date","document","sessionStorage",src+";return {clockFix,get:()=>CLKOFF,now:()=>Date.now()}");const D={now:()=>1e12,parse:Date.parse};const o=f(D,sb.document,sb.sessionStorage);const hd=t=>({headers:{get:()=>new Date(t).toUTCString()}});o.clockFix(hd(1e12-3600e3));const r1=Math.round(o.get()/6e4);o.clockFix(hd(1e12+30e3));t("reloj: si el aparato está 1 h adelantado se usa la hora del servidor; un desfase chico no se toca",r1===-60&&o.get()===0)}
{const BM=require("./basket-model.js"),gs=[];for(let d=1;d<=28;d++){const dd="2026-11-"+String(d).padStart(2,"0");gs.push({date:dd,home:"Fuerte",away:"Debil",hs:120,as:100},{date:dd,home:"Debil",away:"Medio",hs:105,as:110},{date:dd,home:"Medio",away:"Fuerte",hs:108,as:115})}const R=BM.fit(gs,"2026-12-01"),p=BM.predict(R,"Debil","Fuerte");t("básquet: el equipo que gana todo sale favorito y la mayor probabilidad se califica bien (gana, ventaja y total)",p&&p.A>.8&&p.tv.p>=.6&&BM.grade({k:"win",t:"Fuerte"},"Debil",100,110)===true&&BM.grade({k:"hcp",t:"Debil",h:8.5},"Debil",100,108)===true&&BM.grade({k:"hcp",t:"Debil",h:8.5},"Debil",100,109)===false&&BM.grade({k:"over",x:210.5},"A",105,106)===true&&BM.grade({k:"under",x:210.5},"A",105,106)===false)}
{const A=require("./basket-aprende.js"),BM=require("./basket-model.js"),g={id:7,date:"2026-12-20",t:1,home:"Boston Celtics",away:"Utah Jazz",status:"final",hs:120,as:100,res:true,pred:{H:.8,A:.2,lh:118,la:106,total:224,margin:12,notes:[],tv:{l:"Gana Boston Celtics",p:.8,k:"win",t:"Boston Celtics"}}},l=A.leccion(g),c=A.cuenta([g]);t("básquet: cada partido calificado deja su aprendizaje y suma a la situación y a los equipos",l.ok===true&&/Boston Celtics/.test(l.t)&&/Favorito claro/.test(l.t)&&c.sit.find(x=>x.t==="Favorito claro (70 % o más)").ok===1&&c.teams["Boston Celtics"].f===2&&c.teams["Utah Jazz"].f===-6);t("básquet: con pocos partidos lo aprendido se guarda pero no mueve los porcentajes",A.aprende([g]).on===false&&A.aprende([g]).adj===null);
const R={mu:112,hca:2,off:{X:3,Y:0},def:{X:1,Y:0},sdM:14,sdT:19},p0=BM.predict(R,"X","Y"),p1=BM.predict(R,"X","Y",{adj:o=>o.k==="win"?0:.05});t("básquet: la corrección aprendida mueve hándicap y puntos, no el % de cada equipo",p1.H===p0.H&&p1.lx===1&&!p0.lx&&Math.abs(p1.opts.find(o=>o.k==="over").p-p0.opts.find(o=>o.k==="over").p-.05)<.002)}
{const a=html.indexOf("/* baloncesto (NBA): lee basket.json"),b=html.indexOf("bkLoad();setInterval(bkLoad",a);let c=html.slice(a,b);c=c.slice(c.indexOf("{")+1);const es=s=>String(s==null?"":s);const K=new Function("esc","$","plNivel",c+";return{bkAns,set:x=>{BK=x}}")(es,()=>null,()=>"pro");const g={id:1,home:"Boston Celtics",away:"Utah Jazz",status:"programado",pred:{H:.8,A:.2,lh:118,la:106,total:224,margin:12,sdM:14,sdT:19,tv:{l:"Gana Boston Celtics",p:.8},notes:[]}};K.set({teams:{},games:[g]});const P=x=>+(String(x).match(/(\d+) %/)||[])[1];t("básquet chat: total, hándicap y mayor probabilidad con los datos del pronóstico",P(K.bkAns(g,"¿más de 224.5 puntos?"))===49&&P(K.bkAns(g,"¿Jazz +12,5?"))===51&&/Gana Boston Celtics/.test(K.bkAns(g,"¿cuál es la mayor probabilidad?"))&&/no es para apostar/.test(K.bkAns(g,"¿es segura?")))}
{const vm=require("vm"),re=/<script(?![^>]*src)[^>]*>([\s\S]*?)<\/script>/g;let m,i=0;while((m=re.exec(html))){i++;let e=null;try{new vm.Script(m[1])}catch(x){e=x}t("script "+i+" de index.html sin errores de sintaxis"+(e?": "+e.message:""),!e)}}
// Aprendizaje por partido terminado (ops/lecciones.js)
{const{leccion}=require('./lecciones.js');const e={date:'2026-12-01',home:'Local',away:'Visita',comp:'Liga',score:'3-2',pred:{H:.5,D:.25,A:.25,lh:1.4,la:1.1,tv:{k:'o15',l:'Más de 1.5 goles',p:.8}}};const l=leccion(e);
 t('lección: acierto con la variable guardada',l&&l.ok===true&&/^Acierto: Más de 1.5 goles/.test(l.tag)&&l.match==='Local 3-2 Visita');
 const f=leccion(Object.assign({},e,{score:'0-0'}));t('lección: fallo y menos goles de lo esperado',f&&f.ok===false&&/goles/.test(f.text)&&/menos goles|bajan|baja los goles/.test(f.text)&&!/se corrige hacia/.test(f.text));
 {const{califica}=require('./lecciones.js');const g=califica(e),g0=califica(Object.assign({},e,{score:'0-0'}));t('califica: guarda la variable mostrada y si se cumplió',g&&g.l==='Más de 1.5 goles'&&g.hit===true&&g0&&g0.hit===false)}
 t('lección: el reconstruido después no genera lección',leccion(Object.assign({},e,{pred:Object.assign({},e.pred,{late:true})}))===null)}
{const{calFit}=require('./lecciones.js');const calP=new Function(html.slice(html.indexOf('function calP('),html.indexOf('}',html.indexOf('function calP('))+1)+';return calP;')();
 // modelo que exagera: dice 80 % y se cumple 60 %
 const pts=[];for(let i=0;i<200;i++)pts.push({p:.8,h:i%10<6?1:0});const C=calFit(pts),q=calP(C,.8);
 t('calibración: baja el % exagerado a lo que se cumple',C.active&&Math.abs(q-.6)<.05);
 t('calibración: con pocos datos no toca el %',calP(calFit(pts.slice(0,10)),.8)===.8);
 t('calibración: respeta el orden (más % crudo, más % calibrado)',calP(C,.9)>calP(C,.7))}
{const g=n=>{const i=html.indexOf('function '+n+'(');let d=0;for(let k=html.indexOf('{',i);k<html.length;k++){if(html[k]=='{')d++;else if(html[k]=='}'){d--;if(!d)return html.slice(i,k+1)}}};
 const ci=html.indexOf('const CHHALF='),X=new Function('chTeam','esc',html.slice(ci,html.indexOf('\n',ci))+g('chHalfFr')+g('chHalfM')+g('chBar')+g('chParse')+';return{chHalfFr,chHalfM,chBar,chParse}')(()=>false,s=>s);
 const m={home:'Local',away:'Visita'},f1=X.chParse(' 2.5 corners en el primer tiempo ',m),f2=X.chParse(' y en el segundo tiempo ',m);
 t('chat: entiende córners del primer tiempo con su línea',f1.stat==='corners'&&f1.half===1&&f1.k===2&&f1.dir==='over');
 t('chat: entiende el segundo tiempo',f2.half===2);
 const f3=X.chParse(' 1 gol de psv ',m),f4=X.chParse(' 2 goles ',m),TM=new Function('chN',g('chTeam')+';return chTeam')(s=>s.normalize('NFD').replace(/[0300-036f]/g,'').toLowerCase());
 t('chat: «1 gol» es al menos uno y «2 goles» al menos dos',f3.stat==='goals'&&f3.k===0&&f3.dir==='over'&&f4.k===1&&f4.dir==='over');
 const TS=(q,t)=>new RegExp('(^| )'+t+'( |$)').test(q),Y=new Function('chTeam','esc',g('chParse')+';return chParse')(TS,s=>s),c1=Y(' visita se mete hace corners ',m),c2=Y(' cuantos corners recibe local ',m);
 t('chat: «se deja hacer córners» es lo que concede (córners del rival)',c1.stat==='corners'&&c1.side==='H'&&c1.conc&&c2.side==='A');
 {const os=require('os'),cp=require('child_process'),D=fs.mkdtempSync(path.join(os.tmpdir(),'snap-'));for(const f of ['index.html','data.json'])fs.copyFileSync(path.join(__dirname,'..',f),path.join(D,f));fs.copyFileSync(path.join(__dirname,'snapshot.js'),path.join(D,'snapshot.js'));{const J=JSON.parse(fs.readFileSync(path.join(D,'data.json'),'utf8')),now=Date.now();(J.matches||[]).filter(m=>m.pred&&m.pred.tv&&!m.pred.late&&Math.abs(now-new Date(m.date+'T12:00:00Z'))<8*864e5).slice(0,4).forEach(m=>delete m.pred.tv);fs.writeFileSync(path.join(D,'data.json'),JSON.stringify(J))}const r=cp.spawnSync(process.execPath,['snapshot.js'],{cwd:D,encoding:'utf8'});
 t('snapshot: congela la variable de mayor probabilidad (misma que la página) sin errores',r.status===0&&!/ERROR/.test(r.stderr||''));fs.rmSync(D,{recursive:true,force:true})}
 {const Q=new Function('tsMix','pjNum',g('baseStats')+g('statCal')+';return{baseStats,statCal}')(()=>({v:{corners:9}}),v=>v!=null&&!isNaN(+v)),mf={home:'A',away:'B',pred:{st:{h:{corners:4.2},a:{corners:5.1}},sc:{fH:1}}},B=Q.baseStats(mf);
 t('estadísticas congeladas: la página muestra las guardadas antes del partido',B.ph.corners===4.2&&B.pa.corners===5.1&&B.frozen&&Q.statCal(mf,1,1,null,B.ph,B.pa).fH===1&&B.ph.corners===4.2&&Object.keys(B.ph).length===1)}
 {const RC=require('./recientes.js');t('recientes: un partido con todo en 0 (ESPN sin datos) no cuenta',RC.sinDatos({corners:0,shots:0,fouls:0},{corners:0,shots:0,fouls:0})&&!RC.sinDatos({corners:0,shots:5,fouls:14},{corners:4,shots:9,fouls:10}))}
 {const V=new Function('tvFrozen','topVarRaw',g('pzOk')+g('topVarM')+';return topVarM')(()=>'congelada',()=>'en vivo'),mz={pred:{lh:1.2,la:0.9,tv:{k:'o15'}}};
 t('antes del partido, con la variable del robot (congelada o provisoria) la página muestra esa (no recalcula)',V(mz,1.2,0.9)==='congelada'&&V({pred:{lh:1.2,la:0.9,tv:{},early:true}},1.2,0.9)==='congelada'&&V({},1.2,0.9)==='en vivo')}
 {const os=require('os'),cp=require('child_process'),D=fs.mkdtempSync(path.join(os.tmpdir(),'snapw-'));for(const f of ['index.html'])fs.copyFileSync(path.join(__dirname,'..',f),path.join(D,f));fs.copyFileSync(path.join(__dirname,'snapshot.js'),path.join(D,'snapshot.js'));
 const J=JSON.parse(fs.readFileSync(path.join(__dirname,'..','data.json'),'utf8')),base=(J.matches||[]).find(m=>m.pred&&m.pred.lh!=null&&!m.pred.late);
 const at=min=>{const d=new Date(Date.now()+min*60e3-4*3600e3).toISOString();return{date:d.slice(0,10),time:d.slice(11,16)}};
 const mk=(min,home)=>Object.assign(JSON.parse(JSON.stringify(base)),at(min),{tag:home,status:'programado',score:undefined,pred:Object.assign(JSON.parse(JSON.stringify(base.pred)),{early:true})});
 J.matches=[mk(15,'Prueba A'),mk(55,'Prueba B'),mk(-5,'Prueba C')].map((m,j)=>j===2?Object.assign(m,{status:'en juego'}):m);fs.writeFileSync(path.join(D,'data.json'),JSON.stringify(J));
 cp.spawnSync(process.execPath,['snapshot.js'],{cwd:D,encoding:'utf8'});const O=JSON.parse(fs.readFileSync(path.join(D,'data.json'),'utf8')).matches,P=n=>O.find(m=>m.tag===n).pred;
 t('congelado: a 15 min del inicio queda definitivo; a 55 min sigue provisorio; si empezó sin congelar vale el último provisorio',!P('Prueba A').early&&P('Prueba B').early&&!P('Prueba C').early&&P('Prueba C').ult);fs.rmSync(D,{recursive:true,force:true})}
 {const os=require('os'),cp=require('child_process'),D=fs.mkdtempSync(path.join(os.tmpdir(),'snapc-'));fs.copyFileSync(path.join(__dirname,'..','index.html'),path.join(D,'index.html'));fs.copyFileSync(path.join(__dirname,'snapshot.js'),path.join(D,'snapshot.js'));
 const J=JSON.parse(fs.readFileSync(path.join(__dirname,'..','data.json'),'utf8'));const d0=new Date(Date.now()+15*60e3-4*3600e3).toISOString(),gs=(c,gf,ga)=>[1,2,3,4,5,6].map(i=>({date:"2026-0"+(9-Math.min(i,8))+"-1"+i,comp:c,opp:"Rival "+i,gf,ga,ha:i%2?"L":"V"}));
 J.teamForm=Object.assign({},J.teamForm,{"Líder Segunda":{games:gs("LaLiga2",2,0)},"Medio Primera":{games:gs("LaLiga",2,1)}});J.matches=[{date:d0.slice(0,10),time:d0.slice(11,16),comp:"Copa del Rey",round:"Octavos",home:"Líder Segunda",away:"Medio Primera",status:"programado",tag:"copa"}];fs.writeFileSync(path.join(D,'data.json'),JSON.stringify(J));
 const r0=cp.spawnSync(process.execPath,["snapshot.js"],{cwd:D,encoding:"utf8"});const p=(JSON.parse(fs.readFileSync(path.join(D,'data.json'),'utf8')).matches.find(m=>m.tag==="copa")||{}).pred;
 t("copa: el líder de Segunda que gana todo no queda favorito contra uno de arriba de Primera",!!p&&p.A>p.H);fs.rmSync(D,{recursive:true,force:true})}
 {const Z=new Function(g('teamLgRate')+g('isIntl')+';return{teamLgRate,INTLC:{test:isIntl}}')();
 t('nivel de liga: Bodø (Noruega) pesa menos que Lens (Francia) y la Champions se reconoce como cruce',Z.teamLgRate([{comp:'Eliteserien'},{comp:'Eliteserien'},{comp:'Champions League'}])<Z.teamLgRate([{comp:'Ligue 1'}])&&Z.teamLgRate([{comp:'Premier League'}])===1&&Z.INTLC.test('Champions League')&&!Z.INTLC.test('LaLiga'))}
 t('chat: reconoce equipos por su sigla (PSV)',TM(' 1 gol de psv ','PSV Eindhoven')&&!TM(' 1 gol de psv ','Atlético de Madrid'));
 t('chat: los dos tiempos suman el total',Math.abs(X.chHalfFr('corners',1)+X.chHalfFr('corners',2)-1)<1e-9);
 const H=X.chHalfM({lh:1.5,la:1},1),pAll=H.P(()=>true);t('chat: goles del primer tiempo, probabilidades que suman 1',Math.abs(pAll-1)<1e-6&&Math.abs(H.lh-.66)<1e-9);
 const b=X.chBar('El primero es de <b>A</b>: <b>70 %</b>. Se estima así.'),b2=X.chBar('Más: <b>42 %</b>, poco.<small>x</small>');t('chat: la barra va al final de la oración',/70 %<\/b>\.<span class="chbar">/.test(b)&&/<\/span> Se estima/.test(b)&&/poco\.<span class="chbar">/.test(b2))}
{const i=html.indexOf('function rachaCalc('),R=new Function(html.slice(i,html.indexOf('\n',i))+';return rachaCalc')();
 const a=R([true,true,true,false,true,true,true,true,false]),b=R([false,true]),c=R([]);
 t('racha: actual desde el más reciente y mejor racha',a.cur===3&&a.best===4);t('racha: si el último falló, la actual es 0',b.cur===0&&b.best===1&&c.cur===0&&c.best===0)}
{const N=require('./noticias.js'),S=(hs,ha,ph,r)=>({home:{shots:hs,possession:ph,reds:r||0},away:{shots:ha,possession:100-ph,reds:0}});
 t('noticias: gana el que tiró menos',N.cuerpo({home:'A',away:'B',score:'2-0',stats:S(5,14,33)})==='A le ganó 2-0 a B, pese a que B tiró 14 veces y tuvo el 67 % de la pelota.');
 t('noticias: goleada de visitante y expulsión',N.cuerpo({home:'A',away:'B',score:'0-3',stats:S(9,10,50,1)})==='B goleó 3-0 a A de visitante. A terminó con diez.');
 t('noticias: empate sin estadísticas',N.cuerpo({home:'A',away:'B',score:'1-1'})==='A y B empataron 1-1.');
 const ah=new Date('2026-12-05T20:00:00-04:00'),d={news:[{time:'2026-12-05T10:00:00-04:00',kind:'noticia',title:'Manual',comp:''},{time:'2026-11-20T10:00:00-04:00',kind:'noticia',title:'Vieja',comp:''}],
  history:[{date:'2026-12-04',time:'15:00',home:'A',away:'B',score:'1-0',comp:'X'}],matches:[{date:'2026-12-05',time:'10:00',home:'C',away:'D',score:'2-2',status:'final',comp:'Y'},{date:'2026-12-05',time:'19:00',home:'E',away:'F',score:'0-0',status:'en juego'}]},n=N.armar(d,ah);
 t('noticias: una por partido terminado, conserva las manuales recientes y saca las viejas',n.length===3&&n.some(x=>x.title==='Final: A 1-0 B')&&n.some(x=>x.title==='Final: C 2-2 D')&&n.some(x=>x.title==='Manual')&&!n.some(x=>/E|Vieja/.test(x.title)))}
// Chips del partido terminado: cada variable una sola vez (la primera, con su % calibrado)
{const PS=new Function(grab("picksShown")+";return picksShown")();const r=PS([{label:"La Serena marca",p:.746},{label:"Gana La Serena",p:.63},{label:"La Serena marca",p:.85}]);
 t("chips: «La Serena marca» aparece una vez y con 75 %",r.length===2&&r.filter(x=>x.label==="La Serena marca").length===1&&r[0].p===.746)}
// Aprendizajes automáticos: el control solo da ganancia si ajustar habría acercado el análisis a lo que pasó
{const src=html.slice(html.indexOf("const AL_PRUEBAS="),html.indexOf("function autoLessons("));
 const mkE=(sc,c)=>sc.map((x,i)=>({date:"2026-11-"+String(10+i).padStart(2,"0"),home:"L"+i,away:"V"+i,comp:c,score:x,pred:{lh:1,la:1}})).reverse();
 const V1=new Function("histList","lgMatchF",src+";return alValid()")(()=>mkE(Array(12).fill("2-2"),"Liga A"),()=>new Set());
 t("aprendizajes: con goles siempre por encima, el ajuste pasa el control",V1["comp:Liga A"].u===11&&V1["comp:Liga A"].gain>0);
 const V2=new Function("histList","lgMatchF",src+";return alValid()")(()=>mkE(["3-0","0-0","0-3","1-1","2-0","0-1","0-0","1-2","1-0","0-0","2-1","0-1"],"Liga B"),()=>new Set());
 t("aprendizajes: sin desvío real, el ajuste no pasa el control",!(V2["comp:Liga B"].gain>0));}
{const data={teamStats:{src:"x","Serie A":{Napoli:{corners:6},Roma:{corners:4}},"Ligue 1":{PSG:{corners:8}}}};const B=new Function("data",grab("tsLigas")+grab("tsGen")+grab("tsMix")+grab("tsTeam")+grab("baseStats")+";return baseStats")(data);
 const r1=B({comp:"Champions League",home:"Napoli",away:"PSG"});t("promedios: en copa usa la liga local de cada equipo",r1.ph.corners===6*1.05&&r1.pa.corners===8*.95&&r1.tsSrc.join()==="dom,dom");
 const r2=B({comp:"Champions League",home:"Viking",away:"Roma"});t("promedios: equipo sin liga usa el promedio general",Math.abs(r2.ph.corners-6*1.05)<1e-9&&r2.tsSrc[0]==="gen");}
{const data={teamStats:{"Serie A":{Napoli:{corners:6}}},teamRecent:{Napoli:{n:5,corners:8},Viking:{n:5,corners:7}}};const B=new Function("data",grab("tsLigas")+grab("tsGen")+grab("tsMix")+grab("tsTeam")+grab("baseStats")+";return baseStats")(data);
 const r=B({comp:"Champions League",home:"Napoli",away:"Viking"});t("últimos 5: mitad temporada y mitad últimos 5",Math.abs(r.ph.corners-7*1.05)<1e-9&&r.tsSrc[0]==="dom+rec");t("últimos 5: sin temporada usa solo los últimos 5",Math.abs(r.pa.corners-7*.95)<1e-9&&r.tsSrc[1]==="rec");
 const{promedio}=require("./recientes.js"),p=promedio([{corners:4,shots:10},{corners:6},{corners:8},{}]);t("últimos 5: el promedio salta los partidos sin dato",p.n===4&&p.corners===6&&p.shots===undefined);
 const P=require("./premium.js"),D={teamStats:{"Serie A":{Napoli:{corners:6}}},teamRecent:{Napoli:{n:5,corners:8}}},b=P.bundle({comp:"Champions League",home:"Napoli",away:"Viking"},D);t("plus: en copa manda la liga local, los últimos 5 y el promedio general",b.ts.Napoli.liga==="Serie A"&&b.tr.Napoli.corners===8&&b.tsg.corners===6&&!P.strip(D).teamRecent);}
// chat: «para», «contra», etc. no son equipos (antes «4,5 corners para arsenal» encontraba a Athletico Paranaense)
{const i=html.indexOf("const CHCOMUN="),j=html.indexOf("function chTeamsIn(",i);const TT=["Arsenal","Real Madrid","Athletico Paranaense","Parma","Paris FC","Borussia Dortmund"];const ti=new Function("chTeamsAll","chN","CHVS","CHSTOP","chStand","chLev",html.slice(i,j)+grab("chTeamsIn")+";return chTeamsIn")(()=>TT,x=>x.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,""),new Set(),new Set(),()=>null,new Function(grab("chLev")+";return chLev")());const nm=q=>ti(q).map(x=>x.t||x).join(",");t("chat: «para arsenal» solo encuentra Arsenal",nm(" 4 5 corners para arsenal ")==="Arsenal");t("chat: «contra el madrid» encuentra Real Madrid",nm(" gana contra el madrid ").includes("Real Madrid"));t("chat: «paranaense» sigue encontrándose",nm(" como llega paranaense ").includes("Athletico Paranaense"));t("chat: «dortmund» encuentra Borussia Dortmund",nm(" goles de dortmund ").includes("Borussia Dortmund"))}
// marcadores compatibles con la jugada de mayor probabilidad
{const g=n=>{const i=html.indexOf('function '+n+'(');let d=0,j=html.indexOf('{',i);for(let k=j;k<html.length;k++){if(html[k]==='{')d++;else if(html[k]==='}'&&!--d)return html.slice(i,k+1)}};
 const F=new Function(g('tvTest')+';'+g('scCompat')+';return {tvTest,scCompat}')(),alt=[{s:[1,1]},{s:[2,1]},{s:[1,0]}],tv={ok:F.tvTest("12")};
 const [a,b]=F.scCompat(alt,[1,1],tv,false);t("«No hay empate»: el marcador principal no es empate",a[0]!==a[1]);t("«No hay empate»: el segundo marcador tampoco",b&&b.s[0]!==b.s[1]);
 const [c]=F.scCompat(alt,[1,1],tv,true);t("terminado: queda el marcador congelado",c.join("-")==="1-1")}
// básquet: mitades y cuartos en el chat
{const g=n=>{const i=html.indexOf('function '+n+'(');let d=0,j=html.indexOf('{',i);for(let k=j;k<html.length;k++){if(html[k]==='{')d++;else if(html[k]==='}'&&!--d)return html.slice(i,k+1)}};
 const F=new Function('const bkNorm=t=>String(t||"").toLowerCase().normalize("NFD").replace(/[\\u0300-\\u036f]/g,""),bkPct=x=>Math.round(x*100)+" %",bkF=x=>String(Math.round(x*10)/10).replace(".",",");'+g('bkPhi')+';'+g('bkPeriodo')+';'+g('bkParte')+';return {bkParte,bkNorm}')();
 const G={home:"Boston Celtics",away:"Washington Wizards",pred:{total:218.1,sdT:17,margin:11.9,sdM:13,lh:115,la:103,H:.8,A:.2}},A=q=>{const Q=F.bkNorm(q),m=Q.match(/(\d+(?:[.,]\d+)?)/);return F.bkParte(G,q,Q,m?parseFloat(m[1].replace(",",".")):null,null)};
 const r1=A("101.5 primera mitad");t("básquet: más de 101,5 en la 1.ª mitad tiene respuesta",/1\.ª mitad/.test(r1||"")&&/Más de 101,5/.test(r1));
 t("básquet: quién gana el primer cuarto",/1\.º cuarto/.test(A("quien gana el primer cuarto")||""));
 t("básquet: 105.5 solo se toma como 1.ª mitad",/Lo tomo como/.test(A("105.5")||""));
 t("básquet: más de 210.5 sigue siendo del partido",A("mas de 210.5")===null)}
{const H=require("fs").readFileSync(require("path").join(__dirname,"..","index.html"),"utf8");
 t("aviso de no apostar visible antes de los partidos",/class="noap"[^\n]*No uses xGol\+ para apostar dinero[^\n]*\r?\n<div class="main"/.test(H)&&H.indexOf('class="noap"')<H.indexOf('<div id="fx"'));
 t("bienvenida con botón de prueba gratis para quien no tiene cuenta",/id="herotry" data-plnew hidden/.test(H)&&/v=plCuentas\(\)&&!plSes\(\)/.test(H))}
{const V=require("./vigilante.js"),M=60e3,N=Date.parse("2026-12-23T06:00:00Z"),run=(min,modo,bien=true)=>({fin:min==null?null:N-min*M,modo,bien});
 const ks=V.horarios({matches:[{date:"2026-12-23",time:"02:20",status:"programado",pred:{early:true}},{date:"2026-12-23",time:"02:20",status:"programado",pred:{}},{date:"2026-12-23",time:"09:00",status:"final"}]},{games:[{t:N+300*M,status:"programado",pred:{early:true}}]},N);
 t("vigilante: junta fútbol y NBA sin congelar",ks.length===2&&ks[0]===N+20*M&&ks[1]===N+300*M);
 t("vigilante: a 20 minutos congela aunque el robot haya corrido recién",V.decidir(N,ks,[run(1,"rapida")]).lanzar==="rapida");
 t("vigilante: no repite un horario ya lanzado",!V.decidir(N,ks,[run(1,"rapida")],new Set([ks[0]])).lanzar);
 t("vigilante: sin partidos y 3 horas sin correr, lanza la completa",V.decidir(N,[],[run(185,"completa")]).lanzar==="completa");
 t("vigilante: 70 minutos sin correr, lanza la rápida",V.decidir(N,[],[run(70,"rapida"),run(100,"completa")]).lanzar==="rapida");
 t("vigilante: con una corrida en marcha o hace poco, espera",!V.decidir(N,[],[run(null,"rapida"),run(90,"completa")]).lanzar&&!V.decidir(N,[],[run(30,"rapida")]).lanzar);
 t("vigilante: si no puede consultar GitHub, no lanza a ciegas",!V.decidir(N,[],null).lanzar)}
{const fs=require("fs"),p=require("path"),H=fs.readFileSync(p.join(__dirname,"..","index.html"),"utf8"),R=fs.readFileSync(p.join(__dirname,"refresh.js"),"utf8");
 const f=H.match(/function lgExtra\(cs\)\{.*\}/)[0],x=new Function("data",f+";return lgExtra")({standings:{LaLiga:[],"Liga MX":[],src:"x",srcUrl:"x",srcUrls:{}},history:[{comp:"EFL Cup"}]})(["Todas","LaLiga"]);
 t("ligas sin partidos: aparecen aparte, no desaparecen",x.join()==="EFL Cup,Liga MX");
 t("el robot suma partidos hasta 6 días antes",/lim=NOW\+6\.2\*864e5/.test(R)&&/--rapida.\)\?2:7\)\*864e5/.test(R))}
console.log(`${ok} pruebas bien, ${fail} con falla`);process.exit(fail?1:0);
