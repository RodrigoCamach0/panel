// shim nube: si fetch nativo falla (proxy de salida), usa curl, que respeta HTTPS_PROXY
{const _f=globalThis.fetch,{execFileSync}=require('child_process');globalThis.fetch=async(u,o={})=>{try{const r=await _f(u,o);if(r.status!==403&&r.status!==407)return r;throw new Error('st'+r.status)}catch(e){const h=Object.entries(o.headers||{}).flatMap(([k,v])=>['-H',k+': '+v]);let body='',st=0;try{const out=execFileSync('curl',['-sL','--compressed','-m','25','-w','\n%{http_code}',...h,String(u)],{maxBuffer:64*1024*1024}).toString();const i=out.lastIndexOf('\n');body=out.slice(0,i);st=+out.slice(i+1)}catch(_){}return{ok:st>=200&&st<300,status:st,text:async()=>body,json:async()=>JSON.parse(body)}}}}
// Panel de fútbol: últimos partidos oficiales de cada equipo en TODAS las competiciones (liga, copas, torneos internacionales)
// desde la página de equipo de FotMob. Guarda data.teamForm[<nombre del equipo en matches>] = {id, updated, games:[...]}
// Uso: node teamform.js   (partidos de las próximas 48 h; cada equipo se refresca como mucho cada 12 h)
const fs=require('fs'),path=require('path');
const NB=require('./nombres.js'),DATA=path.join(__dirname,'data.json');
const kick=m=>new Date(`${m.date}T${m.time||'00:00'}:00-04:00`).getTime();
const now=Date.now(),iso=t=>new Date(t-4*3600e3).toISOString().slice(0,19)+'-04:00',bo=u=>new Date(new Date(u).getTime()-4*3600e3).toISOString().slice(0,10);
const isFm=u=>/fotmob\.com\/([a-z]{2}\/)?matches\//.test(u||''),fmUrl=u=>'https://www.fotmob.com/es/matches/'+new URL(u).pathname.split('/matches/')[1];
const nd=s=>{const m=String(s).match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);return m?JSON.parse(m[1]).props.pageProps:null};
const get=async u=>(await fetch(u,{headers:{'User-Agent':'Mozilla/5.0'}})).text();
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{const data=JSON.parse(fs.readFileSync(DATA,'utf8'));data.teamForm=data.teamForm||{};let fetched=0,changed=0;
// si dos equipos quedaron cruzados (PSG y Paris FC), se descartan y se vuelven a leer
for(const n of NB.cruzados(data.teamForm)){console.log('forma cruzada, se descarta:',n);delete data.teamForm[n];changed++}

const fresh=n=>{const e=data.teamForm[n];return e&&e.updated&&now-new Date(e.updated).getTime()<12*3600e3};
for(const m of data.matches||[]){const t=kick(m);if(m.status==='final'||!isFm(m.url)||t-now>48*3600e3||now-t>3*3600e3)continue;
 if(fresh(m.home)&&fresh(m.away))continue;
 try{const P=nd(await get(fmUrl(m.url)));fetched++;const teams=P&&P.header&&P.header.teams;if(!teams||teams.length!==2)continue;
  const swap=NB.alReves(teams[0].name,teams[1].name,m.home,m.away);const ids=swap?[teams[1],teams[0]]:[teams[0],teams[1]];
  for(const [name,tm] of [[m.home,ids[0]],[m.away,ids[1]]]){if(fresh(name)||!tm||!tm.id)continue;await sleep(400);
   const Q=nd(await get(`https://www.fotmob.com/es/teams/${tm.id}/fixtures/x`));fetched++;const fb=Q&&Q.fallback&&Q.fallback['team-'+tm.id];
   const F=fb&&fb.fixtures&&fb.fixtures.allFixtures&&fb.fixtures.allFixtures.fixtures||[];
   const games=F.filter(x=>x.status&&x.status.finished&&!x.status.cancelled&&x.home&&x.away&&x.home.score!=null&&!/friendl|amistos/i.test(x.tournament&&x.tournament.name||"")).map(x=>{const home=String(x.home.id)===String(tm.id);
    // el marcador del partido (sin penales) está en status.scoreStr; home.score/away.score incluyen la tanda
    const ss=String(x.status.scoreStr||'').match(/^(\d+)\s*-\s*(\d+)$/),hs=ss?+ss[1]:x.home.score,as=ss?+ss[2]:x.away.score,pen=/pen/i.test(x.status.reason&&x.status.reason.short||'');
    return{date:bo(x.status.utcTime),comp:x.tournament&&x.tournament.name||'',opp:home?x.away.name:x.home.name,gf:home?hs:as,ga:home?as:hs,ha:home?'L':'V',pen:pen||undefined}}).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,10);
   if(games.length){data.teamForm[name]={id:tm.id,fotmobName:tm.name,updated:iso(now),games};changed++}}
 }catch(e){console.log('error',m.home,m.away,e.message)}await sleep(300)}
if(changed)fs.writeFileSync(DATA,JSON.stringify(data,null,1));console.log(`teamform: ${fetched} páginas leídas, ${changed} equipos actualizados.`)})();
