// Avisos al teléfono antes del partido de tus equipos (Web Push, sin dependencias): a quien activó los avisos y sigue a uno de los dos equipos le llega «juega en 1 hora» con la probabilidad 1X2 (lo gratis).
// Uso: SUPABASE_SERVICE_ROLE_KEY=... VAPID_PRIVATE_KEY="$(cat clave.pem)" node ops/push.js   (en el robot; sin las claves no hace nada y nunca rompe la corrida)
// Los teléfonos suscritos viven en la tabla push_subs de Supabase (ops/supabase-18.sql); push_enviados evita repetir un aviso.
const fs=require('fs'),path=require('path'),crypto=require('crypto');
const VAPID_PUB='BCpVZILqR2r6MArtmwqoN9f4eP0Bu0KcFkc7md9glpp6az5ZF4aSTtArW6Scsc8cwyHmqrl2q0ndtkdpd0N38uw';
const b64u=b=>Buffer.from(b).toString('base64url'),unb=s=>Buffer.from(String(s),'base64url');
const hmac=(k,d)=>crypto.createHmac('sha256',k).update(d).digest();
// cifrado del mensaje para el navegador (RFC 8291, aes128gcm)
function encrypt(payload,p256dh,auth,_as,_salt){const ua=unb(p256dh),sec=unb(auth);
 const as=_as||crypto.createECDH('prime256v1');if(!_as)as.generateKeys();const asPub=as.getPublicKey(),shared=as.computeSecret(ua);
 const ikm=hmac(hmac(sec,shared),Buffer.concat([Buffer.from('WebPush: info\0'),ua,asPub,Buffer.from([1])]));
 const salt=_salt||crypto.randomBytes(16),prk=hmac(salt,ikm);
 const cek=hmac(prk,Buffer.concat([Buffer.from('Content-Encoding: aes128gcm\0'),Buffer.from([1])])).subarray(0,16);
 const nonce=hmac(prk,Buffer.concat([Buffer.from('Content-Encoding: nonce\0'),Buffer.from([1])])).subarray(0,12);
 const ci=crypto.createCipheriv('aes-128-gcm',cek,nonce),ct=Buffer.concat([ci.update(Buffer.concat([Buffer.from(payload),Buffer.from([2])])),ci.final(),ci.getAuthTag()]);
 const rs=Buffer.alloc(4);rs.writeUInt32BE(4096);return Buffer.concat([salt,rs,Buffer.from([asPub.length]),asPub,ct])}
// para la prueba: lo que hace el navegador al recibirlo
function decrypt(body,uaECDH,auth){const salt=body.subarray(0,16),idl=body[20],asPub=body.subarray(21,21+idl),ct=body.subarray(21+idl);
 const ua=uaECDH.getPublicKey(),shared=uaECDH.computeSecret(asPub);
 const ikm=hmac(hmac(unb(auth),shared),Buffer.concat([Buffer.from('WebPush: info\0'),ua,asPub,Buffer.from([1])])),prk=hmac(salt,ikm);
 const cek=hmac(prk,Buffer.concat([Buffer.from('Content-Encoding: aes128gcm\0'),Buffer.from([1])])).subarray(0,16),nonce=hmac(prk,Buffer.concat([Buffer.from('Content-Encoding: nonce\0'),Buffer.from([1])])).subarray(0,12);
 const d=crypto.createDecipheriv('aes-128-gcm',cek,nonce);d.setAuthTag(ct.subarray(ct.length-16));const pt=Buffer.concat([d.update(ct.subarray(0,ct.length-16)),d.final()]);return pt.subarray(0,pt.lastIndexOf(2)).toString()}
function vapid(endpoint,pem){const h=b64u(JSON.stringify({typ:'JWT',alg:'ES256'})),p=b64u(JSON.stringify({aud:new URL(endpoint).origin,exp:Math.floor(Date.now()/1000)+12*3600,sub:'https://xgolplus.pages.dev/'}));
 const sig=crypto.sign('sha256',Buffer.from(h+'.'+p),{key:pem,dsaEncoding:'ieee-p1363'});return `vapid t=${h}.${p}.${b64u(sig)}, k=${VAPID_PUB}`}
const norm=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const kick=m=>Date.parse(m.date+'T'+(/^\d{1,2}:\d{2}$/.test(m.time||'')?m.time.padStart(5,'0'):'99:99')+':00-04:00');
// qué avisar ahora: partidos que empiezan entre 5 y 70 minutos (el robot corre cada hora, así cada partido entra una vez)
function pendientes(D,now){now=now||Date.now();return(D.matches||[]).filter(m=>{if(m.status==='final'||m.status==='en juego')return false;const t=kick(m);return t-now>=5*60e3&&t-now<=70*60e3})}
const msg=m=>{const P=m.pred||{},pc=x=>Math.round(x*100)+' %',min=Math.max(5,Math.round((kick(m)-Date.now())/60e3));
  return{title:`${m.home} vs ${m.away} empieza en ${min>=55?'1 hora':min+' min'}`,body:(P.H!=null?`${m.home} ${pc(P.H)} · empate ${pc(P.D)} · ${m.away} ${pc(P.A)}. `:'')+`Mirá el análisis en xGol+ (${m.comp}).`,url:`https://xgolplus.pages.dev/#p=${encodeURIComponent(m.date+'|'+m.home+'|'+m.away)}`,tag:'pre|'+m.date+'|'+m.home+'|'+m.away}};
module.exports={encrypt,decrypt,vapid,pendientes,msg,norm,VAPID_PUB};
if(require.main===module)(async()=>{const KEY=process.env.SUPABASE_SERVICE_ROLE_KEY,PEM=process.env.VAPID_PRIVATE_KEY,URL0=process.env.SUPABASE_URL||'https://lcvqqmtdeygatosmscxp.supabase.co';
 if(!KEY||!PEM){console.log('avisos: sin claves, no se manda nada');return}
 try{const D=JSON.parse(fs.readFileSync(path.join(__dirname,'..','data.json'),'utf8')),ms=pendientes(D);if(!ms.length){console.log('avisos: ningún partido en la próxima hora');return}
  const H={apikey:KEY,Authorization:'Bearer '+KEY,'Content-Type':'application/json'};
  const subs=await(await fetch(URL0+'/rest/v1/push_subs?select=endpoint,p256dh,auth,equipos',{headers:H})).json();if(!Array.isArray(subs)){console.log('avisos: no se pudo leer push_subs (¿corriste supabase-18.sql?)');return}
  const env=new Set((await(await fetch(URL0+'/rest/v1/push_enviados?select=k&en=gt.'+new Date(Date.now()-2*864e5).toISOString(),{headers:H})).json()).map(x=>x.k));
  let n=0,mal=0;const nuevos=[];
  for(const m of ms){const M=msg(m),eq=[norm(m.home),norm(m.away)];
   for(const s of subs){if(!(s.equipos||[]).some(e=>eq.includes(norm(e))))continue;const k=M.tag+'|'+s.endpoint.slice(-40);if(env.has(k))continue;
    try{const r=await fetch(s.endpoint,{method:'POST',headers:{'Content-Encoding':'aes128gcm','Content-Type':'application/octet-stream',TTL:'3600',Urgency:'high',Authorization:vapid(s.endpoint,PEM)},body:encrypt(JSON.stringify(M),s.p256dh,s.auth)});
     if(r.status===404||r.status===410)await fetch(URL0+'/rest/v1/push_subs?endpoint=eq.'+encodeURIComponent(s.endpoint),{method:'DELETE',headers:H});
     else if(r.ok){n++;nuevos.push({k})}else mal++}catch(e){mal++}}}
  if(nuevos.length)await fetch(URL0+'/rest/v1/push_enviados',{method:'POST',headers:{...H,Prefer:'resolution=ignore-duplicates'},body:JSON.stringify(nuevos)});
  await fetch(URL0+'/rest/v1/push_enviados?en=lt.'+new Date(Date.now()-3*864e5).toISOString(),{method:'DELETE',headers:H});
  console.log(`avisos: ${n} enviados${mal?`, ${mal} fallaron`:''} (${ms.length} partido${ms.length===1?'':'s'} en la próxima hora)`)}catch(e){console.log('avisos: '+e.message)}})();
