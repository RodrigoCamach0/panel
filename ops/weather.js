// Clima en el estadio para los partidos de las próximas 48 h: ciudad desde ESPN y pronóstico horario de Open-Meteo (gratis, sin clave).
// Uso: node weather.js  (en la carpeta de trabajo, junto a data.json). Escribe m.weather = {text, effect}, que el panel ya usa con efecto chico en los goles esperados.
const fs=require('fs'),path=require('path');const P=path.join(__dirname,'data.json');const d=JSON.parse(fs.readFileSync(P,'utf8'));
const SL={"Serie A":"ita.1","Premier League":"eng.1","LaLiga":"esp.1","Liga MX":"mex.1","Bundesliga":"ger.1","División Profesional":"bol.1","Copa Bolivia":"bol.copa","Copa del Rey":"esp.copa_del_rey","EFL Cup":"eng.league_cup","Coppa Italia":"ita.coppa_italia","Brasileirão":"bra.1","MLS":"usa.1","Copa Libertadores":"conmebol.libertadores","Ligue 1":"fra.1","Liga Portugal":"por.1","Liga Argentina":"arg.1","Champions League":"uefa.champions","Europa League":"uefa.europa","Conference League":"uefa.europa.conf","Copa Sudamericana":"conmebol.sudamericana","Liga Colombia":"col.1","Liga Chile":"chi.1","Liga Perú":"per.1","Liga Ecuador":"ecu.1","Liga Uruguay":"uru.1","Liga Paraguay":"par.1"};
const kick=m=>new Date(`${m.date}T${m.time||'00:00'}:00-04:00`).getTime(),now=Date.now();
const J=async u=>{for(let i=0;i<3;i++){try{const r=await fetch(u);if(r.ok)return r.json()}catch(e){}await new Promise(r=>setTimeout(r,500))}return null};
const WC=c=>c===0?"Despejado":c<=2?"Algo nublado":c===3?"Nublado":c<=48?"Niebla":c<=57?"Llovizna":c<=67?"Lluvia":c<=77?"Nieve":c<=82?"Chaparrones":c<=86?"Nevadas":"Tormenta";
const geo={};
(async()=>{let n=0,skip=0;const ms=d.matches.filter(m=>m.status!=='final'&&kick(m)>now&&kick(m)-now<48*3600e3&&m.espnId&&SL[m.comp]);
for(const m of ms){try{const s=await J(`https://site.api.espn.com/apis/site/v2/sports/soccer/${SL[m.comp]}/summary?event=${m.espnId}`);const v=s&&s.gameInfo&&s.gameInfo.venue,ad=v&&v.address;if(!ad||!ad.city){skip++;continue}
 const key=ad.city+'|'+(ad.country||'');if(!(key in geo)){const g=await J(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(ad.city)}&count=5&language=es`);const r=g&&g.results||[];const best=r.find(x=>!ad.country||(x.country||'').toLowerCase().includes(String(ad.country).toLowerCase().slice(0,5)))||r[0];geo[key]=best?{lat:best.latitude,lon:best.longitude,elev:best.elevation}:null}
 const G=geo[key];if(!G){skip++;continue}
 const day=new Date(kick(m)).toISOString().slice(0,10),f=await J(`https://api.open-meteo.com/v1/forecast?latitude=${G.lat}&longitude=${G.lon}&hourly=temperature_2m,precipitation,weather_code,wind_speed_10m&timezone=UTC&start_date=${day}&end_date=${day}`);
 const H=f&&f.hourly;if(!H||!H.time){skip++;continue}const hr=new Date(kick(m)).toISOString().slice(0,13),i=H.time.findIndex(t=>t.slice(0,13)===hr);if(i<0){skip++;continue}
 const T=H.temperature_2m[i],pr=H.precipitation[i],wc=H.weather_code[i],wd=H.wind_speed_10m[i];let ef=0;
 if(wc>=71&&wc<=77||wc===85||wc===86)ef=-0.08;else if(pr>=4)ef=-0.06;else if(pr>=1)ef=-0.03;else if(pr>=0.2)ef=-0.02;if(wd>=40)ef=Math.min(ef,-0.04);if(T>=30)ef=Math.min(ef,-0.03);
 m.weather={text:`${WC(wc)}, ${Math.round(T)} °C${pr>=0.2?`, ${String(Math.round(pr*10)/10).replace('.',',')} mm`:''}${wd>=25?`, viento ${Math.round(wd)} km/h`:''} en ${v.fullName||ad.city} (Open-Meteo)`,effect:ef};n++}catch(e){skip++}}
fs.writeFileSync(P,JSON.stringify(d));console.log(`clima: ${n} partidos con pronóstico, ${skip} sin datos de estadio o de pronóstico`)})();
