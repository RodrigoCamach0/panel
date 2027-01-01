// Marcadores de la NBA al momento: pide los partidos en juego a balldontlie (la misma fuente del robot) y deja solo el marcador en Supabase (archivo público vivo/nba.json), de donde lo lee la página.
// Uso: const V=require('./vivo-nba.js'); await V.pasar(partidos)   (lo llama ops/vigilante.js cada 30 segundos; necesita BALLDONTLIE_KEY y SUPABASE_SERVICE_ROLE_KEY). No toca basket.json.
const MIN=60e3;
// partidos que hay que seguir: desde 2 minutos antes de la hora hasta que terminen (5 horas como mucho)
const sigue=(G,now)=>(G||[]).filter(g=>!/final|postergado/.test(g.status)&&now>=g.t-2*MIN&&now<g.t+300*MIN);
const limpio=x=>{const s=x.postponed?'postergado':x.status_state==='final'?'final':x.status_state==='scheduled'?'programado':'en juego',p=s==='programado'||s==='postergado';return[s,p?null:x.home_team_score,p?null:x.visitor_team_score,x.period||0,x.time||null]};
const memo={g:{},bucket:false,txt:''};
async function pasar(G,now=Date.now(),red=fetch,env=process.env){
 const K=(env.BALLDONTLIE_KEY||'').trim(),S=(env.SUPABASE_SERVICE_ROLE_KEY||'').trim(),U=env.SUPABASE_URL||'https://lcvqqmtdeygatosmscxp.supabase.co';if(!K||!S)return null;
 const L=sigue(G,now).filter(g=>!/final|postergado/.test((memo.g[g.id]||[])[0]));if(!L.length)return null;
 const r=await red('https://api.balldontlie.io/v1/games?per_page=100&'+[...new Set(L.map(g=>g.date))].map(d=>'dates[]='+d).join('&'),{headers:{Authorization:K},signal:AbortSignal.timeout(15e3)});if(!r.ok)throw new Error('balldontlie '+r.status);
 const ids=new Set(G.map(g=>g.id)),fin=[];for(const x of (await r.json()).data||[])if(ids.has(x.id)){const n=limpio(x);if(n[0]==='final'&&L.some(g=>g.id===x.id))fin.push(x.id);memo.g[x.id]=n}
 const h={apikey:S};if(/^eyJ/.test(S))h.Authorization='Bearer '+S;
 if(!memo.bucket){const b=await red(U+'/storage/v1/bucket',{method:'POST',headers:{...h,'Content-Type':'application/json'},body:JSON.stringify({id:'vivo',name:'vivo',public:true,file_size_limit:65536,allowed_mime_types:['application/json']}),signal:AbortSignal.timeout(15e3)});const t=await b.text();if(!b.ok&&!/exist|duplicate/i.test(t))throw new Error('no pude crear la carpeta del marcador: '+b.status);memo.bucket=true}
 const u=await red(U+'/storage/v1/object/vivo/nba.json',{method:'POST',headers:{...h,'Content-Type':'application/json','x-upsert':'true','cache-control':'max-age=5'},body:JSON.stringify({at:now,g:memo.g}),signal:AbortSignal.timeout(15e3)});if(!u.ok)throw new Error('no pude guardar el marcador: '+u.status);
 return{n:L.length,fin}}
module.exports={sigue,limpio,pasar,memo};
