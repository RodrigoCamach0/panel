// Cifra dentro de data.json el análisis Pro (pronóstico completo de los partidos sin terminar y promedios del modelo): el repo es público y así no se lee gratis.
// Uso: node ops/cifrado.js clave   (una sola vez, en la compu: crea la clave, la guarda fuera del repo y la manda a los secretos de GitHub; nunca la muestra)
//      node ops/cifrado.js abrir | cerrar   (en el robot: antes de actualizar y antes de guardar)   ·   node ops/cifrado.js ver salida.json   (copia abierta, fuera del repo)
// Sin clave y con los datos abiertos no hace nada. Con los datos cerrados y sin la clave correcta termina con error y no toca data.json: así nada congelado se recalcula.
const fs=require('fs'),path=require('path'),os=require('os'),C=require('crypto'),Z=require('zlib');
const ROOT=path.join(__dirname,'..'),DATA=path.join(ROOT,'data.json'),REPO='RodrigoCamach0/panel';
const ARCH=process.env.DATOS_KEY_FILE||path.join(ROOT,'..','clave-datos.txt');
// quedan a la vista: 1X2 (es gratis en la página) y las marcas que usa el vigilante para saber si falta congelar
const VISTA=['H','D','A','at','early','late','rebuilt','ult'];
const id=m=>`${m.date}|${m.time||''}|${m.home}|${m.away}`;
function clave(){let k=(process.env.DATOS_KEY||'').trim();if(!k&&!process.env.GITHUB_ACTIONS)try{k=fs.readFileSync(ARCH,'utf8').trim()}catch(e){}if(!k)return null;if(k.length<32)throw new Error('la clave DATOS_KEY es muy corta');return C.createHash('sha256').update('xgol-datos|'+k).digest()}
// el vector sale del contenido: si nada cambió, el texto cifrado es el mismo y el repo no crece de más
function sellar(o,k){const t=Buffer.from(JSON.stringify(o)),iv=C.createHmac('sha256',k).update(t).digest().subarray(0,12),c=C.createCipheriv('aes-256-gcm',k,iv),b=Buffer.concat([c.update(Z.gzipSync(t)),c.final()]);return Buffer.concat([iv,c.getAuthTag(),b]).toString('base64')}
function leerSello(s,k){const b=Buffer.from(s,'base64'),d=C.createDecipheriv('aes-256-gcm',k,b.subarray(0,12),{authTagLength:16});d.setAuthTag(b.subarray(12,28));return JSON.parse(Z.gunzipSync(Buffer.concat([d.update(b.subarray(28)),d.final()])).toString())}
function cerrar(D,k){if(D.pro||!k)return D;const P={};for(const m of D.matches||[]){if(m.status==='final')continue;const o={};if(m.pred){o.pred=m.pred;const v={};for(const x of VISTA)if(m.pred[x]!==undefined)v[x]=m.pred[x];m.pred=v}if(m.script){o.script=m.script;delete m.script}if(Object.keys(o).length)P[id(m)]=o}
 const M={teamStats:D.teamStats,teamRecent:D.teamRecent};delete D.teamStats;delete D.teamRecent;D.pro={v:1,p:sellar(P,k),m:sellar(M,k)};return D}
function abrir(D,k){if(!D.pro)return D;if(!k)throw new Error('los datos están cifrados y falta la clave DATOS_KEY');let P,M;try{P=leerSello(D.pro.p,k);M=leerSello(D.pro.m,k)}catch(e){throw new Error('la clave DATOS_KEY no abre los datos')}
 for(const m of D.matches||[]){const o=P[id(m)];if(o)Object.assign(m,o)}for(const x in M)if(M[x]!==undefined)D[x]=M[x];delete D.pro;return D}
// para los programas de la compu (videos): lee data.json y lo abre en memoria si hay clave
function leer(f){const D=JSON.parse(fs.readFileSync(f||DATA,'utf8'));return D.pro?abrir(D,clave()):D}
function crear(){const cp=require('child_process');let k='';try{k=fs.readFileSync(ARCH,'utf8').trim()}catch(e){}
 if(k)console.log('Ya había una clave en la compu: uso la misma.');else{k=C.randomBytes(32).toString('hex');fs.writeFileSync(ARCH,k,{flag:'wx'})}
 const r=cp.spawnSync('gh',['secret','set','DATOS_KEY','-R',REPO],{input:k,encoding:'utf8'});if(r.status!==0){console.log('No se pudo guardar en GitHub: '+String(r.stderr||r.error||'').trim()+'\nVolvé a correr el mismo comando: la clave ya quedó en la compu.');process.exitCode=1;return}
 console.log('LISTO: la clave quedó en GitHub y en '+path.resolve(ARCH)+'\nNo borres ese archivo ni se lo pases a nadie. Guardá una copia en un pendrive.')}
if(require.main===module){const a=process.argv[2];try{
 if(a==='clave')crear();
 else if(a==='ver'){const o=path.resolve(process.argv[3]||path.join(os.tmpdir(),'data-abierto.json'));if(!path.relative(ROOT,o).startsWith('..')&&!path.isAbsolute(path.relative(ROOT,o)))throw new Error('la copia abierta va fuera del repo');fs.writeFileSync(o,JSON.stringify(leer()));console.log('copia abierta en '+o)}
 else if(a==='abrir'||a==='cerrar'){const D=JSON.parse(fs.readFileSync(DATA,'utf8')),k=clave(),antes=!!D.pro;
  if(a==='abrir'&&!process.env.GITHUB_ACTIONS)throw new Error('abrir solo corre en el robot; en la compu usá: ver');
  (a==='abrir'?abrir:cerrar)(D,k);if(!!D.pro!==antes)fs.writeFileSync(DATA,JSON.stringify(D));console.log('cifrado: '+(!!D.pro!==antes?(D.pro?'datos cerrados':'datos abiertos'):D.pro?'ya estaban cerrados':k?'ya estaban abiertos':'sin clave, no se hace nada'))}
 else console.log('Uso: node ops/cifrado.js clave | abrir | cerrar | ver salida.json')}catch(e){console.log('cifrado: '+e.message);process.exitCode=1}}
module.exports={cerrar,abrir,leer,clave,sellar,leerSello};
