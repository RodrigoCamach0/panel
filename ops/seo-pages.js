// Páginas que Google puede encontrar: una por liga y una por partido, armadas con los datos del robot.
// Las llama build-web.js; escriben en web/liga/, web/partido/ y regeneran web/sitemap.xml.
const fs=require('fs'),path=require('path');
module.exports=function(root,out){
 const D=JSON.parse(fs.readFileSync(path.join(root,'data.json'),'utf8')),SITE='https://xgolplus.pages.dev/';
 const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
 const slug=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ñ/g,'n').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
 const DS=['domingo','lunes','martes','miércoles','jueves','viernes','sábado'],MS=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
 const fecha=d=>{const x=new Date(d+'T12:00:00Z');return isNaN(x)?d:`${DS[x.getUTCDay()]} ${x.getUTCDate()} de ${MS[x.getUTCMonth()]}`};
 const key=m=>`${m.date}|${m.home}|${m.away}`,mslug=m=>`${m.date}-${slug(m.home)}-vs-${slug(m.away)}`,pc=x=>Math.round(x*100);
 const S=D.standings||{},TF=D.teamForm||{};
 const form=t=>{const e=TF[t];if(!e||!e.games)return'';return e.games.filter(g=>!/friendl|amistos/i.test(g.comp||'')).slice(0,5).map(g=>g.gf>g.ga?'G':g.gf<g.ga?'P':'E').join(' ')};
 const pos=(c,t)=>((S[c]||{})[t]||{}).pos;
 const venue=m=>{const w=m.weather&&m.weather.text;const r=w&&String(w).replace(/\s*\(Open-Meteo\)\s*$/,'').match(/\s+en\s+(.+)$/);return r?r[1]:''};
 const css=`:root{color-scheme:light dark;--bg:light-dark(#fff,#0f0b1a);--ink:light-dark(#1a1530,#ece8f6);--mute:light-dark(#5b5573,#aca4c4);--line:light-dark(#ddd7ec,#2e2547);--acc:light-dark(#3B1A8C,#C6FF3D)}*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}.top{background:#3B1A8C;color:#fff;padding:20px 0 24px}.wrap{max-width:820px;margin:0 auto;padding:0 20px}.top a{color:#C6FF3D}.top nav{display:flex;gap:14px;flex-wrap:wrap;font-size:14px}h1{font-size:clamp(24px,4.6vw,34px);line-height:1.15;margin:10px 0 4px}main{padding:16px 0 40px}h2{font-size:19px;margin:26px 0 8px}.m{display:block;padding:12px 14px;border:1px solid var(--line);border-radius:14px;margin:0 0 10px;color:inherit;text-decoration:none}.m:hover{border-color:var(--acc)}.m b{display:block;font-size:17px}.m span{color:var(--mute);font-size:14px}.p3{display:flex;gap:8px;margin:12px 0}.p3 div{flex:1;border:1px solid var(--line);border-radius:12px;padding:10px;text-align:center}.p3 b{display:block;font-size:26px;color:var(--acc)}.btn{display:inline-block;background:#C6FF3D;color:#1F0D52;font-weight:800;text-decoration:none;border-radius:999px;padding:12px 20px;margin:8px 0}.muted{color:var(--mute);font-size:14px}table{border-collapse:collapse;width:100%;font-size:15px}td,th{border-bottom:1px solid var(--line);padding:6px 4px;text-align:left}`;
 const page=(title,desc,canon,body,ld)=>`<!DOCTYPE html>\n<html lang="es">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1">\n<title>${esc(title)}</title>\n<meta name="description" content="${esc(desc)}">\n<link rel="canonical" href="${canon}">\n<meta property="og:title" content="${esc(title)}">\n<meta property="og:description" content="${esc(desc)}">\n<meta property="og:image" content="${SITE}og.png">\n<meta name="theme-color" content="#3B1A8C">\n<link rel="icon" href="../icon.svg" type="image/svg+xml">\n${ld?`<script type="application/ld+json">${JSON.stringify(ld).replace(/</g,'\\u003c')}</script>\n`:''}<style>${css}</style>\n</head>\n<body>\n<header class="top"><div class="wrap"><nav><a href="../index.html">xGol+ · Abrir el panel</a><a href="../efectividad.html">Efectividad</a><a href="../presentacion.html">Cómo funciona</a></nav>${body.head}</div></header>\n<main><div class="wrap">${body.main}\n<p class="muted">Análisis estadístico, sin garantía de resultados. No es un servicio de apuestas.</p></div></main>\n</body>\n</html>\n`;
 const M=(D.matches||[]).filter(m=>m.date&&m.home&&m.away&&m.comp);
 for(const d of ['liga','partido']){const p=path.join(out,d);fs.rmSync(p,{recursive:true,force:true});fs.mkdirSync(p,{recursive:true})}
 const urls=[];
 // páginas por partido
 for(const m of M){const done=m.status==='final',P=m.pred,ph=pos(m.comp,m.home),pa=pos(m.comp,m.away),v=venue(m);
  const title=`${m.home} vs ${m.away}: probabilidades y pronóstico · ${m.comp}`;
  const desc=P?`${m.home} ${pc(P.H)} %, empate ${pc(P.D)} %, ${m.away} ${pc(P.A)} %. ${m.comp}, ${fecha(m.date)} a las ${m.time||'--:--'} (hora de Bolivia).`:`Probabilidades, marcadores probables y estadísticas esperadas de ${m.home} vs ${m.away} (${m.comp}, ${fecha(m.date)}).`;
  const main=`${P?`<h2>Probabilidades${done?' (calculadas antes del partido)':''}</h2><div class="p3"><div><b>${pc(P.H)} %</b>gana ${esc(m.home)}</div><div><b>${pc(P.D)} %</b>empate</div><div><b>${pc(P.A)} %</b>gana ${esc(m.away)}</div></div>${P.score?`<p>Marcador de referencia: <b>${esc(P.score.join('-'))}</b>.</p>`:''}`:`<p>Las probabilidades de este partido se calculan en el panel con los últimos datos (forma, tabla, localía, bajas y clima).</p>`}
${done&&m.score?`<p><b>Resultado final:</b> ${esc(m.home)} ${esc(m.score)} ${esc(m.away)}.</p>`:''}
<a class="btn" href="../index.html#p=${encodeURIComponent(key(m))}">Ver el análisis completo en xGol+</a>
<h2>Datos del partido</h2><table><tr><th></th><th>${esc(m.home)}</th><th>${esc(m.away)}</th></tr>${ph||pa?`<tr><td>Puesto en la tabla</td><td>${ph?ph+'.º':'—'}</td><td>${pa?pa+'.º':'—'}</td></tr>`:''}<tr><td>Últimos 5 (G-E-P, del más reciente)</td><td>${esc(form(m.home)||'—')}</td><td>${esc(form(m.away)||'—')}</td></tr></table>
${m.weather&&m.weather.text?`<p class="muted">Clima: ${esc(String(m.weather.text).replace(/\s*\(Open-Meteo\)\s*$/,''))} (Open-Meteo).</p>`:''}
<p><a href="../liga/${slug(m.comp)}.html">Más partidos de ${esc(m.comp)}</a></p>`;
  const ld={"@context":"https://schema.org","@type":"SportsEvent","name":`${m.home} vs ${m.away}`,"sport":"Fútbol","startDate":`${m.date}T${(m.time&&/^\d{1,2}:\d{2}$/.test(m.time)?m.time.padStart(5,'0'):'00:00')}:00-04:00`,"homeTeam":{"@type":"SportsTeam","name":m.home},"awayTeam":{"@type":"SportsTeam","name":m.away},"superEvent":{"@type":"SportsEvent","name":m.comp},...(v?{"location":{"@type":"Place","name":v}}:{}),"eventStatus":"https://schema.org/EventScheduled"};
  const f=mslug(m)+'.html';fs.writeFileSync(path.join(out,'partido',f),page(title,desc,SITE+'partido/'+f,{head:`<h1>${esc(m.home)} vs ${esc(m.away)}</h1><p>${esc(m.comp)} · ${esc(fecha(m.date))} · ${esc(m.time||'--:--')} (hora de Bolivia)</p>`,main},ld));urls.push('partido/'+f)}
 // páginas por liga
 const comps=[...new Set(M.map(m=>m.comp))];
 for(const c of comps){const L=M.filter(m=>m.comp===c).sort((a,b)=>(a.date+(a.time||'')).localeCompare(b.date+(b.time||''))),up=L.filter(m=>m.status!=='final'),dn=L.filter(m=>m.status==='final').reverse();
  const card=m=>`<a class="m" href="../partido/${mslug(m)}.html"><b>${esc(m.home)} vs ${esc(m.away)}${m.status==='final'&&m.score?' · '+esc(m.score):''}</b><span>${esc(fecha(m.date))} · ${esc(m.time||'--:--')}${m.pred?` · ${esc(m.home)} ${pc(m.pred.H)} %, empate ${pc(m.pred.D)} %, ${esc(m.away)} ${pc(m.pred.A)} %`:''}</span></a>`;
  const tb=S[c]?Object.entries(S[c]).filter(([,r])=>r&&r.pos).sort((a,b)=>a[1].pos-b[1].pos).slice(0,20):[];
  const main=`${up.length?`<h2>Próximos partidos</h2>${up.map(card).join('')}`:''}${dn.length?`<h2>Resultados recientes</h2>${dn.map(card).join('')}`:''}${tb.length?`<h2>Tabla</h2><table><tr><th>#</th><th>Equipo</th><th>PJ</th><th>Pts</th></tr>${tb.map(([t,r])=>`<tr><td>${r.pos}</td><td>${esc(t)}</td><td>${r.gp??'—'}</td><td>${r.pts??'—'}</td></tr>`).join('')}</table>`:''}
<a class="btn" href="../index.html">Ver todas las probabilidades en xGol+</a>`;
  const f=slug(c)+'.html';fs.writeFileSync(path.join(out,'liga',f),page(`${c}: partidos, probabilidades y tabla · xGol+`,`Próximos partidos de ${c} con probabilidades de resultado, marcadores probables y la tabla, actualizados varias veces por día.`,SITE+'liga/'+f,{head:`<h1>${esc(c)}</h1><p>Partidos, probabilidades y tabla</p>`,main}));urls.push('liga/'+f)}
 // mapa del sitio con todo
 const lm=String(D.updated||'').slice(0,10),fixed=['','presentacion.html','efectividad.html','novedades.html','quienes-somos.html','privacidad.html','terminos.html'];
 fs.writeFileSync(path.join(out,'sitemap.xml'),`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[...fixed,...urls].map(u=>`<url><loc>${SITE}${u}</loc>${lm?`<lastmod>${lm}</lastmod>`:''}</url>`).join('\n')}\n</urlset>\n`);
 return{partidos:M.length,ligas:comps.length};
};
