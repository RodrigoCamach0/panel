// shim nube: si fetch nativo falla (proxy de salida), usa curl, que respeta HTTPS_PROXY
{const _f=globalThis.fetch,{execFileSync}=require('child_process');globalThis.fetch=async(u,o={})=>{try{const r=await _f(u,o);if(r.status!==403&&r.status!==407)return r;throw new Error('st'+r.status)}catch(e){const h=Object.entries(o.headers||{}).flatMap(([k,v])=>['-H',k+': '+v]);let body='',st=0;try{const out=execFileSync('curl',['-sL','--compressed','-m','25','-w','\n%{http_code}',...h,String(u)],{maxBuffer:64*1024*1024}).toString();const i=out.lastIndexOf('\n');body=out.slice(0,i);st=+out.slice(i+1)}catch(_){}return{ok:st>=200&&st<300,status:st,text:async()=>body,json:async()=>JSON.parse(body)}}}}
// Panel de fútbol: estadísticas en vivo y del primer tiempo desde FotMob (m.stats, m.stats.ht, marcador y estado)
// Uso: node livestats.js   (lo corre la tarea en vivo; toca partidos que empezaron hace menos de 2 h 45 min y no están "final", y los que terminaron sin stats completas)
const fs=require('fs'),path=require('path');
const DATA=path.join(__dirname,'data.json');
const kick=m=>new Date(`${m.date}T${m.time||'00:00'}:00-04:00`).getTime();
const now=Date.now(),iso=t=>new Date(t-4*3600e3).toISOString().slice(0,19)+'-04:00';
const MAP={BallPossesion:'possession',expected_goals:'xg',total_shots:'shots',ShotsOnTarget:'onTarget',ShotsOffTarget:'shotsOff',big_chance:'bigChances',corners:'corners',fouls:'fouls',yellow_cards:'yellows',red_cards:'reds',touches_opp_box:'boxTouches',keeper_saves:'saves',Offsides:'offsides'};
function period(per){if(!per||!per.stats)return null;const h={},a={};per.stats.forEach(g=>(g.stats||[]).forEach(s=>{const k=MAP[s.key];if(!k||!Array.isArray(s.stats)||s.stats.length!==2||s.stats[0]==null||h[k]!=null)return;const v=s.stats.map(x=>parseFloat(String(x)));if(isNaN(v[0])||isNaN(v[1]))return;h[k]=v[0];a[k]=v[1]}));
if(h.yellows!=null||h.reds!=null){h.cards=(h.yellows||0)+(h.reds||0);a.cards=(a.yellows||0)+(a.reds||0)}return Object.keys(h).length?{home:h,away:a}:null}
(async()=>{const data=JSON.parse(fs.readFileSync(DATA,'utf8'));let changed=0,tried=0;
const isFm=u=>/fotmob\.com\/([a-z]{2}\/)?matches\//.test(u||''),fmUrl=u=>'https://www.fotmob.com/es/matches/'+new URL(u).pathname.split('/matches/')[1];
for(const m of data.matches||[]){const t=kick(m);if(!isFm(m.url))continue;
 const live=m.status!=='final'&&now>=t-5*60e3&&now-t<=165*60e3,fixFinal=m.status==='final'&&now-t<=6*3600e3&&!(m.stats&&m.stats.ht&&m.stats.full);
 if(!live&&!fixFinal)continue;tried++;
 try{const r=await fetch(fmUrl(m.url),{headers:{'User-Agent':'Mozilla/5.0'}});const h=await r.text();
 const mm=h.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);if(!mm)continue;const P=JSON.parse(mm[1]).props.pageProps,st=P.header&&P.header.status||{};
 const teams=(P.header&&P.header.teams)||[];if(teams.length!==2)continue;
 const swap=m.home.toLowerCase().split(' ')[0]!==String(teams[0].name).toLowerCase().split(' ')[0]&&m.away.toLowerCase().split(' ')[0]===String(teams[0].name).toLowerCase().split(' ')[0];
 const sw=o=>o&&swap?{home:o.away,away:o.home}:o;
 if(!st.started)continue;
 const per=P.content&&P.content.stats&&P.content.stats.Periods||{};const all=sw(period(per.All)),fh=sw(period(per.FirstHalf)),sh=sw(period(per.SecondHalf));
 const sc=swap?[teams[1].score,teams[0].score]:[teams[0].score,teams[1].score];
 const reason=st.reason||{},short=String(reason.short||''),lt=st.liveTime&&st.liveTime.short||'';
 const ht=short==='HT'||/^HT|MT|Descanso/i.test(lt),fin=!!st.finished,fin1=!!(st.halfs&&st.halfs.firstHalfEnded);/* el primer tiempo ya terminó, aunque el segundo todavía no tenga números */
 const ev=(P.content&&P.content.matchFacts&&P.content.matchFacts.events&&P.content.matchFacts.events.events)||[];const hev=ev.find(e=>e.type==='Half'&&+e.time===45);
 const htScore=hev?(swap?[hev.awayScore,hev.homeScore]:[hev.homeScore,hev.awayScore]):(ht?sc:null);
 const minute=fin?90:ht?45:(parseInt(lt)||null);
 const S=Object.assign({},m.stats||{});if(all){S.home=all.home;S.away=all.away}S.minute=minute;S.paused=ht;S.pauseText=ht?'Medio tiempo':'';S.updated=iso(now);S.src='FotMob';S.srcUrl=m.url;
 if(fh&&(ht||sh||fin||fin1)){S.ht={home:fh.home,away:fh.away,score:htScore}}if(sh)S.h2={home:sh.home,away:sh.away};if(fin)S.full=true;
 const before=JSON.stringify([m.stats,m.score,m.status]);m.stats=S;if(m.score90)m.score=m.score90;else if(sc[0]!=null&&sc[1]!=null)m.score=`${sc[0]}-${sc[1]}`;m.status=fin?'final':'en juego';
 if(before!==JSON.stringify([m.stats,m.score,m.status]))changed++}catch(e){console.log('error',m.home,m.away,e.message)}}
if(changed)fs.writeFileSync(DATA,JSON.stringify(data,null,1));console.log(`livestats: ${tried} revisados, ${changed} actualizados.`)})();
