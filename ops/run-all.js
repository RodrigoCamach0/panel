// Corre la actualización completa en orden, en una carpeta de trabajo temporal (los scripts esperan data.json e index.html a su lado),
// y devuelve data.json actualizado a la carpeta del panel. Sirve igual en la computadora y en un servidor (GitHub Actions).
// Uso: node ops/run-all.js            (completa: tablas, ESPN, enlaces, congelado, árbitros, alineaciones, forma, en vivo, clima, estadísticas)
//      node ops/run-all.js --rapida   (cada hora: ESPN, congelado, aprendizaje por partido, alineaciones y en vivo)
const fs=require('fs'),path=require('path'),os=require('os'),{execFileSync}=require('child_process');
const root=path.join(__dirname,'..'),rapida=process.argv.includes('--rapida');
if(/"pro":\{"v":1,/.test(fs.readFileSync(path.join(root,'data.json'),'utf8'))){console.log('Los datos están cifrados: primero hay que abrirlos (ops/cifrado.js). No se tocó nada.');process.exit(1)}
const work=fs.mkdtempSync(path.join(os.tmpdir(),'panel-'));
for(const f of fs.readdirSync(__dirname))if(f.endsWith('.js'))fs.copyFileSync(path.join(__dirname,f),path.join(work,f));
fs.copyFileSync(path.join(root,'data.json'),path.join(work,'data.json'));fs.copyFileSync(path.join(root,'index.html'),path.join(work,'index.html'));
const steps=rapida?[['refresh.js','--rapida'],['lineups.js'],['snapshot.js'],['lecciones.js'],['livestats.js'],['noticias.js'],['dolar.js']]
 :[['standings.js'],['refresh.js'],['fotmobmap.js'],['referee.js','data.json'],['lineups.js'],['teamform.js'],['recientes.js'],['livestats.js'],['noticias.js'],['weather.js'],['teamstats.js'],['snapshot.js'],['lecciones.js'],['dolar.js']];
const log=[];let okAll=true;
for(const[s,...args]of steps){const t0=Date.now();try{const out=execFileSync(process.execPath,[s,...args],{cwd:work,timeout:6*60e3,encoding:'utf8',maxBuffer:64*1024*1024});const last=out.trim().split('\n').slice(-2).join(' / ');log.push(`${s}: ${last} (${Math.round((Date.now()-t0)/1000)} s)`);
 JSON.parse(fs.readFileSync(path.join(work,'data.json'),'utf8'))}catch(e){okAll=false;log.push(`${s}: FALLÓ (${String(e.message).split('\n')[0]})`)}}
// solo se devuelve data.json si sigue siendo JSON válido
try{const txt=fs.readFileSync(path.join(work,'data.json'),'utf8');JSON.parse(txt);fs.writeFileSync(path.join(root,'data.json'),txt);log.push('data.json actualizado')}catch(e){okAll=false;log.push('data.json quedó inválido: no se reemplazó')}
fs.rmSync(work,{recursive:true,force:true});console.log(log.join('\n'));process.exitCode=okAll?0:1;
