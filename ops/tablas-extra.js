// Escudo y últimos 5 partidos de cada equipo, por liga, con lo que ya trae la página de la tabla. No entra en el cálculo: es solo para mostrar.
// Uso: const X=require('./tablas-extra.js'); X.armar(pageProps,nombre,anterior) → {ids:{equipo:número},m:[[fecha,local,visita,"2-1"]]}. Lo llama standings.js.
const filas=pp=>(pp.table||[]).flatMap(x=>{const D=x.data||{};return D.table?[D.table]:(D.tables||[]).map(y=>y.table).filter(Boolean)}).flatMap(t=>t.all||[]);
const dia=u=>new Date(Date.parse(u)-4*3600e3).toISOString().slice(0,10);
function armar(pp,nombre,antes,soloDe){antes=antes||{};const ids={},de={};
 for(const r of filas(pp)){const n=nombre(r.name,r.id);if(r.id&&/^\d+$/.test(String(r.id))){ids[n]=+r.id;de[r.id]=n}}
 // un equipo que ya no está en la tabla nueva conserva su escudo si sigue en la nuestra
 for(const n of soloDe||[])if(!ids[n]&&antes.ids&&antes.ids[n]){ids[n]=antes.ids[n];de[ids[n]]=n}
 const todos=[],visto=new Set();const suma=x=>{const k=x[0]+'|'+x[1]+'|'+x[2];if(!visto.has(k)){visto.add(k);todos.push(x)}};
 for(const m of((pp.fixtures||{}).allMatches)||[]){const s=m.status||{},g=String(s.scoreStr||'').match(/^(\d+)\s*-\s*(\d+)$/);if(!s.finished||s.cancelled||!g||!s.utcTime)continue;
  suma([dia(s.utcTime),de[m.home.id]||nombre(m.home.name,m.home.id),de[m.away.id]||nombre(m.away.name,m.away.id),g[1]+'-'+g[2]])}
 for(const x of antes.m||[])suma(x);
 todos.sort((a,b)=>a[0]<b[0]?1:a[0]>b[0]?-1:0);
 // solo los que hacen falta para los últimos 5 de alguno
 const c={},m=todos.filter(x=>{const q=[x[1],x[2]].filter(n=>ids[n]&&(c[n]||0)<5);for(const n of[x[1],x[2]])c[n]=(c[n]||0)+1;return q.length});
 return{ids,m}}
// ¿a la mayoría le faltan partidos? (torneo recién empezado: hay que mirar la temporada anterior)
function faltan(T){const n=Object.keys(T.ids);if(!n.length)return false;const c={};for(const x of T.m){c[x[1]]=(c[x[1]]||0)+1;c[x[2]]=(c[x[2]]||0)+1}return n.filter(k=>(c[k]||0)<5).length>n.length/3}
const enTabla=(pp,nombre)=>new Set(filas(pp).map(r=>nombre(r.name,r.id)));
// días con partidos (de 21 días atrás a 10 adelante), para que el robot le pregunte a ESPN solo por esos
function dias(pp){const h=Date.now(),s=new Set();for(const m of((pp.fixtures||{}).allMatches)||[]){const t=Date.parse((m.status||{}).utcTime);if(t>h-21*864e5&&t<h+10*864e5)for(const z of[0,5])s.add(new Date(t-z*3600e3).toISOString().slice(0,10).replace(/-/g,''))}return[...s].sort()}
module.exports={armar,faltan,enTabla,dias};
