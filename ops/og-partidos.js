// Imagen para compartir de cada partido (1200x630): escudos, equipos, liga, hora y la probabilidad 1X2 (lo gratis). La usa la vista previa de WhatsApp y redes.
// Uso: const og=require('./og-partidos.js')(outDir,site); og(partido) → 'og/archivo.png' o null. Lo llama seo-pages.js.
// La saca con Chrome o Edge sin ventana (viene instalado en GitHub Actions). Si no hay navegador o falla, devuelve null y la página usa og.png: nunca rompe el armado.
// El nombre del archivo lleva una huella de los datos: si ya está publicada igual, la baja del sitio en vez de volver a dibujarla.
const fs=require('fs'),path=require('path'),os=require('os'),cp=require('child_process'),crypto=require('crypto');
const B=require('./brand.js');
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
const slug=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ñ/g,'n').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
function chrome(){const c=[process.env.CHROME_PATH,'/usr/bin/google-chrome','/usr/bin/google-chrome-stable','/usr/bin/chromium','/usr/bin/chromium-browser',
 'C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','C:/Program Files/Microsoft/Edge/Application/msedge.exe'];
 return c.find(p=>p&&fs.existsSync(p))||null}
const DIAS=['domingo','lunes','martes','miércoles','jueves','viernes','sábado'],MESES=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
const fecha=d=>{const t=new Date(d+'T12:00:00Z');return `${DIAS[t.getUTCDay()]} ${t.getUTCDate()} de ${MESES[t.getUTCMonth()]}`};
const pc=x=>Math.round(x*100);
function html(m,esc1,esc2){const P=m.pred,crest=id=>id?`<img src="${String(id).startsWith('fm')?'https://images.fotmob.com/image_resources/logo/teamlogo/'+String(id).slice(2):'https://a.espncdn.com/i/teamlogos/soccer/500/'+id}.png">`:'<div class="sin"></div>';
 const fin=m.status==='final'&&m.score;
 return `<!DOCTYPE html><html><head><meta charset="utf-8"><link href="https://fonts.googleapis.com/css2?family=Barlow:wght@400;700;800&display=block" rel="stylesheet"><style>
*{margin:0;box-sizing:border-box}body{width:1200px;height:630px;background:${B.C.violeta};color:${B.C.tiza};font-family:'Barlow','Segoe UI','DejaVu Sans',Arial,sans-serif;overflow:hidden;position:relative}
body:before{content:"";position:absolute;inset:0;background:radial-gradient(circle at 50% 38%,rgba(198,255,61,.16),transparent 60%)}
.top{position:absolute;top:34px;left:48px;right:48px;display:flex;justify-content:space-between;align-items:center}.top svg{height:50px}
.lg{font-size:28px;font-weight:700;color:${B.C.lima};text-transform:uppercase;letter-spacing:1px}
.eq{position:absolute;top:120px;left:0;right:0;display:flex;justify-content:center;align-items:center;gap:30px}
.t{width:400px;text-align:center}.t img,.sin{width:150px;height:150px;object-fit:contain;filter:drop-shadow(0 6px 14px rgba(0,0,0,.4))}.sin{display:inline-block;border-radius:50%;background:rgba(255,255,255,.12)}
.n{font-size:40px;font-weight:800;line-height:1.05;margin-top:12px}.vs{font-size:44px;font-weight:800;color:${B.C.lima};width:120px;text-align:center}
.cu{position:absolute;top:388px;left:0;right:0;text-align:center;font-size:26px;opacity:.85}
.p3{position:absolute;bottom:62px;left:60px;right:60px;display:flex;gap:16px}.p3 div{flex:1;background:rgba(255,255,255,.1);border-radius:18px;padding:14px 0;text-align:center;font-size:22px}
.p3 b{display:block;font-size:52px;font-weight:800;color:${B.C.lima};line-height:1}.p3 .x b{color:${B.C.tiza}}
.pie{position:absolute;bottom:20px;left:0;right:0;text-align:center;font-size:18px;opacity:.6}
</style></head><body>
<div class="top">${B.logoSVG(50)}<span class="lg">${esc(m.comp)}</span></div>
<div class="eq"><div class="t">${crest(esc1)}<div class="n">${esc(m.home)}</div></div><div class="vs">${fin?esc(m.score):'VS'}</div><div class="t">${crest(esc2)}<div class="n">${esc(m.away)}</div></div></div>
<div class="cu">${esc(fecha(m.date))} · ${esc(m.time||'--:--')} (hora de Bolivia)</div>
${P&&P.H!=null?`<div class="p3"><div><b>${pc(P.H)} %</b>gana ${esc(m.home)}</div><div class="x"><b>${pc(P.D)} %</b>empate</div><div><b>${pc(P.A)} %</b>gana ${esc(m.away)}</div></div>`:`<div class="p3"><div class="x" style="font-size:30px;padding:26px 0">Probabilidades, marcadores y estadísticas esperadas en <b style="display:inline;font-size:30px;color:${B.C.lima}">xGol+</b></div></div>`}
<div class="pie">xgolplus.pages.dev · Probabilidades, no certezas</div>
</body></html>`}
module.exports=function(out,site){const bin=chrome(),dir=path.join(out,'og');let hechas=0,bajadas=0,fallas=0;
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'xg-og-'));fs.mkdirSync(dir,{recursive:true});
 const f=function(m,escudos,tabla){const fm=n=>{const i=(((tabla||{})[m.comp]||{}).ids||{})[n];return i?'fm'+i:undefined},P=m.pred||{},e1=(escudos||{})[m.home]||fm(m.home),e2=(escudos||{})[m.away]||fm(m.away);
  const firma=crypto.createHash('sha1').update(JSON.stringify([m.home,m.away,m.comp,m.date,m.time,P.H,P.D,P.A,m.status==='final'?m.score:'',e1,e2,5])).digest('hex').slice(0,8);
  const name=`${m.date}-${slug(m.home)}-vs-${slug(m.away)}-${firma}.png`,file=path.join(dir,name);
  if(fs.existsSync(file))return 'og/'+name;
  // ya publicada con la misma huella: se baja del sitio (mucho más rápido que dibujarla)
  if(site&&f.bajar!==false){try{cp.execFileSync('curl',['-sfL','--max-time','8','-o',file,site+'og/'+name],{stdio:'ignore'});if(fs.statSync(file).size>2000){bajadas++;return 'og/'+name}}catch(e){}try{fs.unlinkSync(file)}catch(e){}}
  if(!bin||fallas>=3)return null;
  const h=path.join(tmp,'p.html');fs.writeFileSync(h,html(m,e1,e2));
  try{cp.execFileSync(bin,['--headless=new','--disable-gpu','--no-sandbox','--hide-scrollbars','--force-device-scale-factor=1','--virtual-time-budget=4000','--window-size=1200,630','--screenshot='+file,'file://'+h.replace(/\\/g,'/')],{stdio:'ignore',timeout:30000});
   if(fs.existsSync(file)&&fs.statSync(file).size>2000){hechas++;return 'og/'+name}}catch(e){}
  fallas++;try{fs.unlinkSync(file)}catch(e){}return null};
 f.resumen=()=>`imágenes por partido: ${hechas} nuevas, ${bajadas} ya publicadas${bin?'':' (sin navegador: se usa og.png)'}${fallas?`, ${fallas} fallaron`:''}`;
 return f};
