// Arma la versión web del panel en la carpeta web/: archivos separados (página, estilos, código y datos), instalable en el teléfono (PWA) y con caché para conexiones lentas o cortadas.
// Uso: node ops/build-web.js  (desde la carpeta del panel). Después se sube la carpeta web/ entera a Netlify, Cloudflare Pages o GitHub Pages.
const fs=require('fs'),path=require('path');const root=path.join(__dirname,'..'),out=path.join(root,'web');fs.mkdirSync(out,{recursive:true});
let html=fs.readFileSync(path.join(root,'index.html'),'utf8');
// 1) estilos a styles.css
const a=html.indexOf('<style>'),b=html.indexOf('</style>');if(a<0||b<0)throw new Error('sin <style>');fs.writeFileSync(path.join(out,'styles.css'),html.slice(a+7,b).trim()+'\n');html=html.slice(0,a)+'<link rel="stylesheet" href="styles.css">'+html.slice(b+8);
// 2) código principal a app.js (el script que no es JSON)
const re=/<script(?![^>]*application\/json)(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g;let m,best=null;while(m=re.exec(html)){if(!best||m[1].length>best[1].length)best=m}if(!best)throw new Error('sin script');
const reg=`\n// registro del service worker: caché para conexiones lentas y para instalar la app\nif("serviceWorker" in navigator&&(location.protocol==="https:"||location.hostname==="localhost")&&!/claude\\.ai|claudeusercontent/.test(location.hostname)){const hadSW=!!navigator.serviceWorker.controller;let swRl=false;navigator.serviceWorker.addEventListener("controllerchange",()=>{if(hadSW&&!swRl){swRl=true;location.reload()}});addEventListener("load",()=>{navigator.serviceWorker.register("sw.js",{updateViaCache:"none"}).then(r=>{try{r.update()}catch(e){}}).catch(()=>{})})}\n`;
fs.writeFileSync(path.join(out,'app.js'),best[1].trim()+'\n'+reg);html=html.slice(0,best.index)+'<script src="app.js" defer></script>'+html.slice(best.index+best[0].length);
// 3) cabecera: manifiesto, color e ícono
const head=`<link rel="manifest" href="manifest.webmanifest">\n<meta name="theme-color" content="#3B1A8C">\n<link rel="icon" href="icon.svg" type="image/svg+xml">\n<link rel="apple-touch-icon" href="icon-192.png">`;
html=html.replace('</head>',head+'\n</head>');fs.writeFileSync(path.join(out,'index.html'),html);
// 3b) archivos fijos (presentación e imágenes) desde ops/static
const cp=(a,b)=>{for(const x of fs.readdirSync(a)){const s=path.join(a,x),d=path.join(b,x);if(fs.statSync(s).isDirectory()){fs.mkdirSync(d,{recursive:true});cp(s,d)}else fs.copyFileSync(s,d)}};if(fs.existsSync(path.join(__dirname,"static")))cp(path.join(__dirname,"static"),out);
// 4) datos
// los resultados de liga (solo sirven para listas de equipos) van aparte y se cargan después: la primera carga pesa menos
// con PREMIUM=1 (variable del repo, y solo si el robot pudo subir el análisis a Supabase) la web pública lleva solo la parte gratis: lo Plus sale de Supabase
{let D;try{D=require('./cifrado.js').leer(path.join(root,'data.json'))}catch(e){console.log('datos: '+e.message+' (se arma sin el análisis)');D=JSON.parse(fs.readFileSync(path.join(root,'data.json'),'utf8'));delete D.pro}const X={updated:D.updated,data:{}};if(process.env.PREMIUM==='1'){require('./premium.js').strip(D);console.log('datos: versión gratis (lo Plus queda en Supabase)')}for(const k of ['leagueResults'])if(D[k]!==undefined){X.data[k]=D[k];delete D[k]}D.extra='data-extra.json';fs.writeFileSync(path.join(out,'data.json'),JSON.stringify(D));fs.writeFileSync(path.join(out,'data-extra.json'),JSON.stringify(X))}
// 4b) baloncesto: solo los partidos de la última semana y los próximos 3 días (la historia completa queda en el repo para el modelo)
{try{const B=JSON.parse(fs.readFileSync(path.join(root,"basket.json"),"utf8")),now=Date.now();B.games=(B.games||[]).filter(g=>g.t>now-7*864e5&&g.t<now+3*864e5);fs.writeFileSync(path.join(out,"basket.json"),JSON.stringify(B))}catch(e){}}
// 5) manifiesto e ícono
fs.writeFileSync(path.join(out,'manifest.webmanifest'),JSON.stringify({name:"xGol+ · Proyecciones de fútbol",short_name:"xGol+",description:"Proyecciones estadísticas de fútbol, en vivo y con aprendizajes.",start_url:".",scope:".",display:"standalone",background_color:"#1F0D52",theme_color:"#3B1A8C",lang:"es",icons:[{src:"icon.svg",sizes:"any",type:"image/svg+xml",purpose:"any"},{src:"icon-192.png",sizes:"192x192",type:"image/png"},{src:"icon-512.png",sizes:"512x512",type:"image/png"},{src:"icon.svg",sizes:"any",type:"image/svg+xml",purpose:"maskable"}]},null,1));
// el ícono (icon.svg y PNG) lo genera make-icons.js con la marca xGol+ (ops/brand.js)
// 6) service worker: la página, su código y los datos primero de la red (así cada versión nueva se ve al instante); la caché solo sin conexión. Imágenes e íconos, desde la caché
const ver=new Date().toISOString().replace(/\D/g,'').slice(0,12);
fs.writeFileSync(path.join(out,'sw.js'),`const C="panel-${ver}",SHELL=["./","index.html","styles.css","app.js","manifest.webmanifest","icon.svg","presentacion.html"];
self.addEventListener("install",e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(SHELL.filter(Boolean))).catch(()=>{}));self.skipWaiting()});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C).map(k=>caches.delete(k)))));self.clients.claim()});
// avisos con la página cerrada (ops/push.js): muestra el aviso y al tocarlo abre el partido
self.addEventListener("push",e=>{let d={};try{d=e.data?e.data.json():{}}catch(x){d={title:"xGol+",body:e.data?e.data.text():""}}e.waitUntil(self.registration.showNotification(d.title||"xGol+",{body:d.body||"",tag:d.tag||"xgol",icon:"icon-192.png",badge:"icon-192.png",data:{url:d.url||"./"}}))});
self.addEventListener("notificationclick",e=>{e.notification.close();const u=(e.notification.data&&e.notification.data.url)||"./";e.waitUntil(clients.matchAll({type:"window",includeUncontrolled:true}).then(ws=>{for(const w of ws)if("focus" in w&&w.url.startsWith(self.registration.scope)){w.navigate(u);return w.focus()}return clients.openWindow(u)}))});
self.addEventListener("fetch",e=>{const r=e.request;if(r.method!=="GET")return;const u=new URL(r.url);if(u.origin!==location.origin)return;
 const dn=(u.pathname.match(/(data(?:-extra)?[.]json)$/)||[])[1];if(dn){e.respondWith(fetch(r).then(res=>{const cp=res.clone();caches.open(C).then(c=>c.put(dn,cp));return res}).catch(()=>caches.match(dn)));return}
 // Cloudflare redirige /x.html a /x: una respuesta redirigida no se puede devolver a una navegación (ERR_FAILED), así que se copia limpia
 const limpia=res=>res&&res.redirected?res.blob().then(bd=>new Response(bd,{status:res.status,statusText:res.statusText,headers:res.headers})):res;
 const p=u.pathname,fresco=r.mode==="navigate"||p.endsWith("/")||/[.](html|js|css|webmanifest)$/.test(p)||!p.split("/").pop().includes(".");
 if(fresco){e.respondWith(fetch(r,{cache:"no-cache"}).then(res=>{if(res.ok&&!res.redirected){const cp=res.clone();caches.open(C).then(c=>c.put(r,cp))}return res}).catch(()=>caches.match(r).then(hit=>hit||caches.match("index.html"))).then(limpia));return}
 e.respondWith(caches.match(r).then(hit=>hit||fetch(r).then(res=>{if(res.ok){const cp=res.clone();caches.open(C).then(c=>c.put(r,cp))}return res})).then(limpia))});
`);
// 6b) página para insertar el panel en otros sitios: la misma que index.html, con su propia excepción de cabeceras (abajo)
try{fs.copyFileSync(path.join(out,'index.html'),path.join(out,'embed.html'))}catch(e){console.log('embed.html: '+e.message)}
// 7) cabeceras para el hosting (Netlify y Cloudflare Pages): datos y service worker siempre frescos; estilos y código, revalidados
fs.writeFileSync(path.join(out,'_headers'),`/*
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()
  Content-Security-Policy: __CSP__; frame-ancestors 'none'
  Strict-Transport-Security: max-age=31536000
/embed.html
  ! X-Frame-Options
  ! Content-Security-Policy
  Content-Security-Policy: __CSP__
/data.json
  Cache-Control: no-cache
/data-extra.json
  Cache-Control: no-cache
/basket.json
  Cache-Control: no-cache
/sw.js
  Cache-Control: no-cache
/
  Cache-Control: no-cache
/index.html
  Cache-Control: no-cache
/*.js
  Cache-Control: no-cache
/*.css
  Cache-Control: no-cache
/manifest.webmanifest
  Content-Type: application/manifest+json
`);
// ref.js: en las páginas por partido, el código de afiliado (?ref=) pasa al botón que abre el panel
fs.writeFileSync(path.join(out,'ref.js'),`(function(){var r=new URLSearchParams(location.search).get("ref");if(!r)return;document.querySelectorAll("a[data-ref]").forEach(function(a){var u=a.getAttribute("href"),i=u.indexOf("#");a.setAttribute("href",(i<0?u:u.slice(0,i))+"?ref="+encodeURIComponent(r)+(i<0?"":u.slice(i)))})})();\n`);
// /hoy: enlace corto para la bio de las redes, abre el panel directo en los partidos de hoy
fs.mkdirSync(path.join(out,'hoy'),{recursive:true});fs.writeFileSync(path.join(out,'hoy','index.html'),`<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Partidos de hoy · xGol+</title><meta http-equiv="refresh" content="0;url=../#hoy"><link rel="canonical" href="https://xgolplus.pages.dev/"></head><body><a href="../#hoy">Ver los partidos de hoy en xGol+</a></body></html>\n`);
try{const r=require('./seo-pages.js')(root,out);console.log('páginas para Google: '+r.partidos+' partidos, '+r.ligas+' ligas')}catch(e){console.log('páginas para Google: '+e.message)}
try{require('./make-icons.js')}catch(e){console.log('íconos: '+e.message)}
// 7b) dirección propia: con SITE_URL (p. ej. https://xgol.pages.dev/) se cambian los enlaces a rodrigocamach0.github.io/panel en toda la web
const SITE=(process.env.SITE_URL||'').trim();if(SITE){const nu=SITE.replace(/\/?$/,'/'),host=nu.replace(/^https?:\/\//,'').replace(/\/$/,'');
 const walk=d=>{for(const x of fs.readdirSync(d)){const f=path.join(d,x);if(fs.statSync(f).isDirectory())walk(f);else if(/\.(html|js|css|txt|xml|webmanifest|json)$/.test(x)&&x!=='data.json'){const t=fs.readFileSync(f,'utf8'),r=t.split('https://rodrigocamach0.github.io/panel/').join(nu).split('rodrigocamach0.github.io/panel').join(host);if(r!==t)fs.writeFileSync(f,r)}}};walk(out);console.log('dirección del sitio:',nu)}
// 7c) política de contenido (CSP): solo scripts propios o con su huella (hash), y conexiones solo a Supabase, ESPN y API-Football.
//     Se calcula al final porque las huellas dependen del texto final de cada página.
{const crypto=require('crypto'),hs=new Set(),ev=new Set();
 const walk=d=>{for(const x of fs.readdirSync(d)){const f=path.join(d,x);if(fs.statSync(f).isDirectory())walk(f);else if(x.endsWith('.html')){const t=fs.readFileSync(f,'utf8');
  for(const m of t.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g)){if(/type=["']?application\/(ld\+)?json/.test(m[1]))continue;hs.add("'sha256-"+crypto.createHash('sha256').update(m[2].replace(/\r\n?/g,'\n'),'utf8').digest('base64')+"'")}
  for(const m of t.matchAll(/\son[a-z]+="([^"]*)"/g))ev.add("'sha256-"+crypto.createHash('sha256').update(m[1].replace(/&#39;/g,"'").replace(/&quot;/g,'"').replace(/&amp;/g,'&'),'utf8').digest('base64')+"'")}}};walk(out);
 const sb='lcvqqmtdeygatosmscxp.supabase.co',script=hs.size+ev.size>80?"'self' 'unsafe-inline'":["'self'",...hs,...(ev.size?["'unsafe-hashes'",...ev]:[])].join(' ');
 const csp=["default-src 'self'","script-src "+script+" 'wasm-unsafe-eval'","style-src 'self' 'unsafe-inline' https://fonts.googleapis.com","font-src 'self' https://fonts.gstatic.com data:","img-src 'self' data: blob: https://a.espncdn.com https://images.fotmob.com",
  "connect-src 'self' https://"+sb+" wss://"+sb+" https://site.api.espn.com https://v3.football.api-sports.io","worker-src 'self'","manifest-src 'self'","base-uri 'self'","object-src 'none'","form-action 'self'","upgrade-insecure-requests"].join('; ');
 const hf=path.join(out,'_headers');fs.writeFileSync(hf,fs.readFileSync(hf,'utf8').split('__CSP__').join(csp));console.log('CSP: '+hs.size+' scripts y '+ev.size+' atributos con huella')}
// 8) zip para subir a Netlify: con tar (separadores /), no con Compress-Archive de Windows, que usa \ y Netlify lo rechaza
try{const zp=path.join(root,'panel-web.zip');if(fs.existsSync(zp))fs.unlinkSync(zp);require('child_process').execFileSync(process.platform==='win32'?'C:/Windows/System32/tar.exe':'tar',['-a','-c','-f',zp,...fs.readdirSync(out)],{cwd:out});console.log('panel-web.zip listo')}catch(e){console.log('No se pudo armar el zip: subí la carpeta web entera.')}
console.log('web/ lista:',fs.readdirSync(out).join(', '));
