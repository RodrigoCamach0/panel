// Cotización del dólar paralelo en Bolivia (Bs por 1 USD) para mostrar el precio de Plus en bolivianos: mediana del precio de venta de USDT/BOB en los mercados P2P que publica CriptoYa (API pública, sin clave).
// Uso: node dolar.js  (en la carpeta de trabajo, junto a data.json). Escribe d.dolar = {bs, fuente, fecha}; si falla, deja la cotización anterior.
const fs=require('fs'),path=require('path');const P=path.join(__dirname,'data.json');
function mediana(xs){const s=[...xs].sort((a,b)=>a-b),n=s.length;return n?(n%2?s[(n-1)/2]:(s[n/2-1]+s[n/2])/2):null}
// precio de referencia: mediana de los "ask" válidos, sin los que se alejan más de 15 % (ofertas raras)
function cotizar(j){const xs=Object.values(j||{}).map(x=>x&&+x.ask).filter(v=>v>3&&v<100);const m=mediana(xs);if(!m)return null;const ok=xs.filter(v=>Math.abs(v-m)/m<=.15);return ok.length>=2?Math.round(mediana(ok)*100)/100:null}
module.exports={cotizar,mediana};
if(require.main===module)(async()=>{const d=JSON.parse(fs.readFileSync(P,'utf8'));let j=null;
 for(let i=0;i<3&&!j;i++){try{const r=await fetch('https://criptoya.com/api/usdt/bob/1',{headers:{'User-Agent':'Mozilla/5.0'}});if(r.ok)j=await r.json()}catch(e){}if(!j)await new Promise(r=>setTimeout(r,800))}
 const bs=cotizar(j);if(!bs){console.log('dólar paralelo: sin datos nuevos'+(d.dolar?' (queda '+d.dolar.bs+' Bs)':''));return}
 d.dolar={bs,fuente:'CriptoYa · USDT/BOB P2P',fecha:new Date().toISOString()};fs.writeFileSync(P,JSON.stringify(d));console.log('dólar paralelo: 1 USD = '+bs+' Bs')})();
