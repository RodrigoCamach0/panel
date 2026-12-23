// Sube el análisis completo de cada partido (la parte Plus de data.json, ver premium.js) a la tabla "analisis" de Supabase y borra los de hace más de 4 días.
// Uso: SUPABASE_SERVICE_ROLE_KEY=... node ops/subir-analisis.js   (en el robot de GitHub, con el secreto del repo; sin la clave no hace nada)
// La clave secreta solo existe como secreto de GitHub: nunca en el repo ni en el navegador.
const fs=require('fs'),path=require('path'),P=require('./premium.js');
const URL_SB=process.env.SUPABASE_URL||'https://lcvqqmtdeygatosmscxp.supabase.co',KEY=(process.env.SUPABASE_SERVICE_ROLE_KEY||'').trim();
(async()=>{if(!KEY){console.log('subir-analisis: sin SUPABASE_SERVICE_ROLE_KEY, no se sube nada');return}
 // solo el tipo y el largo de la clave (nunca la clave), para saber si se cargó la correcta
 const tipo=/^sb_secret_/.test(KEY)?'secreta nueva (sb_secret_)':/^sb_publishable_/.test(KEY)?'PÚBLICA (sb_publishable_): no sirve, hace falta la secreta':/^eyJ/.test(KEY)?'service_role vieja (JWT)':'desconocida';
 console.log('subir-analisis: clave '+tipo+', '+KEY.length+' caracteres'+(/[•*\s]/.test(KEY)?' · tiene puntitos o espacios: se copió tapada':''));
 const D=JSON.parse(fs.readFileSync(path.join(__dirname,'..','data.json'),'utf8'));
 if(D.pro){console.log('subir-analisis: los datos están cifrados, no se sube nada');return}
 const rows=[];for(const m of D.matches||[]){const d=P.bundle(m,D);if(d)rows.push({k:P.key(m),dia:m.date,d,actualizado:new Date().toISOString()})}
 const hd={apikey:KEY,'Content-Type':'application/json'};if(/^eyJ/.test(KEY))hd.Authorization='Bearer '+KEY;
 let n=0;for(let i=0;i<rows.length;i+=50){const r=await fetch(URL_SB+'/rest/v1/analisis?on_conflict=k',{method:'POST',headers:{...hd,Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify(rows.slice(i,i+50))});
  if(!r.ok)throw new Error('subir '+r.status+' '+(await r.text()).slice(0,200));n+=Math.min(50,rows.length-i)}
 const lim=new Date(Date.now()-4*864e5).toISOString().slice(0,10);
 const r=await fetch(URL_SB+'/rest/v1/analisis?dia=lt.'+lim,{method:'DELETE',headers:hd});if(!r.ok)console.log('subir-analisis: no se pudieron borrar los viejos ('+r.status+')');
 console.log('subir-analisis: '+n+' partidos subidos');if(process.env.GITHUB_OUTPUT&&n)fs.appendFileSync(process.env.GITHUB_OUTPUT,'subido=1\n')})().catch(e=>{console.log('subir-analisis FALLÓ: '+e.message);process.exitCode=1});
