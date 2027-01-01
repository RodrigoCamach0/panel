// Queda despierto en GitHub y lanza al robot: 21 minutos antes de cada horario con partidos sin congelar, y cada vez que pasa más de 1 hora sin corridas (GitHub se saltea sus horarios).
// También lo lanza en el descanso de cada partido, para guardar el primer tiempo y mostrar el análisis del segundo.
// Uso: node ops/vigilante.js     (lo corre previa.yml; necesita GH_TOKEN y GITHUB_REPOSITORY). Mientras hay partidos de la NBA en juego, también renueva el marcador al momento (ops/vivo-nba.js).
const MIN=60e3,ANTES=21*MIN,TARDE=10*MIN,SINCORRER=62*MIN,COMPLETA=178*MIN,VIDA=320*MIN;
// horarios de inicio (ms) con partidos que todavía no se congelaron
function horarios(d,b,now){const s=new Set(),va=(t,p)=>{if(t-now>TARDE&&(!p||p.early))s.add(t)};
 for(const m of d.matches||[])if(m.status!=='final'&&m.status!=='en juego'){const t=Date.parse(`${m.date}T${m.time||'00:00'}:00-04:00`);if(t)va(t,m.pred)}
 for(const g of b.games||[])if(g.status==='programado'&&g.t)va(g.t,g.pred);
 return[...s].sort((x,y)=>x-y)}
// descansos: 56 minutos después de cada inicio de fútbol (el primer tiempo ya terminó y el robot llega a leerlo)
const DESC=56*MIN;
function descansos(d,now){return[...new Set((d.matches||[]).filter(m=>m.status!=='final'&&!(m.stats&&m.stats.ht&&m.stats.ht.home)).map(m=>Date.parse(`${m.date}T${m.time||'00:00'}:00-04:00`)).filter(t=>t&&t+DESC+10*MIN>now))].sort((x,y)=>x-y)}
const enDescanso=(ds,now,hechos)=>ds.filter(t=>!hechos.has('d'+t)&&now>=t+DESC&&now<t+DESC+10*MIN);
// qué hacer ahora. R: corridas del robot [{fin (ms, null si sigue), modo, bien}], de la más nueva a la más vieja; null si no se pudo consultar
function decidir(now,ks,R,hechos=new Set()){
 const k=ks.find(t=>!hechos.has(t)&&now>=t-ANTES&&now<t-TARDE);if(k)return{lanzar:'rapida',k,por:'congelar'};
 if(!R||R.some(r=>r.fin==null))return{};
 const ult=Math.max(0,...R.map(r=>r.fin));if(now-ult<SINCORRER)return{};
 const full=Math.max(0,...R.filter(r=>r.modo==='completa'&&r.bien).map(r=>r.fin));return{lanzar:now-full>=COMPLETA?'completa':'rapida',por:'más de 1 hora sin correr'}}
module.exports={horarios,decidir,descansos,enDescanso};
if(require.main===module)(async()=>{
 const fs=require('fs'),path=require('path'),{execFileSync}=require('child_process'),repo=process.env.GITHUB_REPOSITORY,leer=(f,x)=>{try{return JSON.parse(fs.readFileSync(path.join(__dirname,'..',f),'utf8'))}catch(e){return x}};
 const gh=a=>execFileSync('gh',[...a,'-R',repo],{encoding:'utf8',timeout:60e3}),hora=t=>new Date(t-4*3600e3).toISOString().slice(11,16);
 const corridas=()=>{try{return JSON.parse(gh(['run','list','-w','actualizar.yml','-L','25','--json','status,conclusion,updatedAt,displayTitle'])).map(r=>({fin:r.status==='completed'?Date.parse(r.updatedAt):null,modo:/r[aá]pida/i.test(r.displayTitle)?'rapida':'completa',bien:r.conclusion==='success'}))}catch(e){console.log('No pude ver las corridas: '+String(e.message).slice(0,120));return null}};
 const D=leer('data.json',{}),B=leer('basket.json',{}),ini=Date.now(),hechos=new Set(),ks=horarios(D,B,ini),ds=descansos(D,ini);let espera=0;
 console.log('Próximos por congelar (hora de Bolivia): '+(ks.slice(0,6).map(hora).join(', ')||'ninguno'));
 const V=require('./vivo-nba.js');let err='',sig=false;
 while(Date.now()-ini<VIDA){const now=Date.now(),toca=ks.some(k=>!hechos.has(k)&&now>=k-ANTES&&now<k-TARDE);
  if(toca||now>=espera){const x=decidir(now,ks,toca?null:corridas(),hechos);if(!toca)espera=now+5*MIN;
   if(x.lanzar){console.log(`${hora(now)} lanzo el robot (${x.lanzar}): ${x.por}`);try{gh(['workflow','run','actualizar.yml','-f','modo='+x.lanzar]);if(x.k)hechos.add(x.k);else espera=now+10*MIN}catch(e){console.log('No se pudo lanzar, reintento: '+String(e.message).slice(0,120))}}}
  const dd=enDescanso(ds,now,hechos);if(dd.length)try{console.log(`${hora(now)} descanso de los partidos de las ${dd.map(hora).join(', ')}: lanzo el robot`);gh(['workflow','run','actualizar.yml','-f','modo=rapida']);dd.forEach(t=>hechos.add('d'+t));espera=Math.max(espera,now+10*MIN)}catch(e){console.log('No se pudo lanzar, reintento: '+String(e.message).slice(0,120))}
  // marcador de la NBA; cuando termina un partido, el robot corre enseguida para calificarlo
  try{const v=await V.pasar(B.games);if(v&&!sig){sig=true;console.log(`${hora(now)} marcador de la NBA al momento: ${v.n} partidos`)}err='';if(v&&v.fin.length){console.log(`${hora(now)} terminó un partido de la NBA: lanzo el robot`);gh(['workflow','run','actualizar.yml','-f','modo=rapida']);espera=Date.now()+10*MIN}}catch(e){if(err!==e.message)console.log(`${hora(now)} marcador de la NBA: ${String(err=e.message).slice(0,120)}; sigo probando`)}
  await new Promise(r=>setTimeout(r,30e3))}
 // antes de que GitHub corte la corrida, se reemplaza por una nueva
 for(let i=0;i<5;i++)try{gh(['workflow','run','previa.yml']);console.log('Sigue otra corrida del vigilante.');break}catch(e){await new Promise(r=>setTimeout(r,60e3))}
})();
