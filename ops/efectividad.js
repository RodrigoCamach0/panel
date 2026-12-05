// Resume la efectividad de los pronósticos congelados (data.json → history): ganador 1X2, ambos marcan y más de 2,5 goles, por liga.
// Uso: node ops/efectividad.js [--min N]   (N = partidos mínimos para mostrar una liga; por defecto 5)
const fs=require('fs'),path=require('path');const d=JSON.parse(fs.readFileSync(path.join(__dirname,'..','data.json'),'utf8'));
const min=+(process.argv[process.argv.indexOf('--min')+1]||0)||5;const by={};const add=(k,a,b,p)=>{const t=by[k]??={n:0,x12:0,btts:0,o25:0};t.n++;
 const r=a>b?'H':a<b?'A':'D';if(['H','D','A'].reduce((m,x)=>p[x]>p[m]?x:m,'H')===r)t.x12++;if((p.B>=.5)===(a>0&&b>0))t.btts++;if((p.O>=.5)===(a+b>2))t.o25++};
for(const m of d.history||[]){const s=/^(\d+)-(\d+)/.exec(m.score||'');if(!s||!m.pred||m.pred.H==null||m.pred.late)continue;add('TODAS',+s[1],+s[2],m.pred);add(m.comp,+s[1],+s[2],m.pred)}
const pct=(a,n)=>(100*a/n).toFixed(0).padStart(3)+' %';console.log('liga'.padEnd(22),'n'.padStart(4),'  1X2   ambos  +2,5');
for(const[k,t]of Object.entries(by).sort((a,b)=>b[1].n-a[1].n))if(t.n>=min||k==='TODAS')console.log(k.slice(0,22).padEnd(22),String(t.n).padStart(4),pct(t.x12,t.n),pct(t.btts,t.n),pct(t.o25,t.n));
console.log('\nOjo: con menos de ~300 partidos el porcentaje todavía se mueve mucho; no prometer cifras en la venta.');
