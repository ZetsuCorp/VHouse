/* Shared VHouse market token catalog and live market data. */
(() => {
"use strict";
const assets=[
 {name:"Solana",symbol:"SOL",mint:"So11111111111111111111111111111111111111112",category:"Network",accent:"#64d5b5",glow:"#206b64",mark:"≋",native:true},
 {name:"AWT",symbol:"AWT",mint:"ETvGFek4eDeHP7iC7yceGpduTRypHpsUT6tybwMXpump",category:"Ecosystem",accent:"#bc92ea",glow:"#65429d",mark:"A"},
 {name:"Scraps",symbol:"SCRAPS",mint:"BGf97TZtX7SezpJs21B3DchsonwHvw8DiekDALXLpump",category:"Rewards",accent:"#d9b36a",glow:"#815330",mark:"⚙"},
 {name:"Amalie",symbol:"AMALIE",mint:"rdWAk8U5Zx3L5TjLtL7sb3XhEPmXhqcMLxVBDi3pump",category:"Bonus points",accent:"#e89bbf",glow:"#933f76",mark:"✦"}
];
const num=v=>v===null||v===undefined||v===""||!Number.isFinite(Number(v))?null:Number(v);
const money=v=>v===null||v===undefined?"—":"$"+(v>0&&v<.000001?v.toExponential(3):v.toFixed(v>=1?2:6));
const percent=v=>v===null||v===undefined?"—":(v>=0?"+":"")+v.toFixed(2)+"%";
function selectPair(pairs,asset){
 return pairs.filter(p=>p?.chainId==="solana"&&p.baseToken?.address===asset.mint&&num(p.priceUsd)>0&&p.pairAddress)
 .sort((a,b)=>(num(b.liquidity?.usd)??0)-(num(a.liquidity?.usd)??0))[0]||null;
}

const SESSION_CACHE="vhouse-index-market-preload-v1";
const refreshMs=3600000;
const ranges={"1H":["minute",1,60],"24H":["minute",15,96],"7D":["hour",4,42],"30D":["day",1,30]};
async function json(url,options={}){
 const response=await fetch(url,{...options,signal:AbortSignal.timeout(10000)});
 if(!response.ok)throw Error("HTTP "+response.status);
 return response.json();
}
async function rpc(method,params){
 for(const url of ["https://solana-rpc.publicnode.com","https://api.mainnet-beta.solana.com"]){
  try{const data=await json(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({jsonrpc:"2.0",id:1,method,params})});if(data.error||!data.result)throw Error("RPC unavailable");return data.result.value}catch{}
 }
 throw Error("Supply unavailable");
}
function artworkUrls(uri){
 if(typeof uri!=="string"||!uri.trim())return [];
 uri=uri.trim();
 const ipfs=uri.match(/^ipfs:\/\/(?:ipfs\/)?(.+)$/i)||uri.match(/^https?:\/\/[^/]+\/ipfs\/(.+)$/i);
 if(ipfs)return ["https://gateway.pinata.cloud/ipfs/"+ipfs[1],"https://ipfs.io/ipfs/"+ipfs[1]];
 if(uri.startsWith("ar://"))return ["https://arweave.net/"+uri.slice(5)];
 return /^https:\/\//i.test(uri)?[uri]:[];
}
function metadataUri(bytes,mintBytes){
 if(bytes.length<69||bytes[0]!==4||!mintBytes.every((v,i)=>bytes[33+i]===v))throw Error("Invalid mint metadata");
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 let offset=65;
 const decoder=new TextDecoder();
 const read=()=>{
  if(offset+4>bytes.length)throw Error("Truncated metadata");
  const length=view.getUint32(offset,true);offset+=4;
  if(length>bytes.length-offset)throw Error("Truncated metadata string");
  const value=decoder.decode(bytes.subarray(offset,offset+length)).replace(/\0/g,"").trim();offset+=length;return value;
 };
 read();read();return read();
}
async function mintMetadataUri(a){
 try{
  const value=await rpc("getAccountInfo",[a.mint,{encoding:"jsonParsed",commitment:"confirmed"}]);
  const extension=value?.data?.parsed?.info?.extensions?.find(e=>e.extension==="tokenMetadata");
  if(extension?.state?.uri&&(!extension.state.mint||extension.state.mint===a.mint))return extension.state.uri;
 }catch{}
 const {PublicKey}=await import("https://esm.sh/@solana/web3.js@1.99.0?bundle");
 const mint=new PublicKey(a.mint),program=new PublicKey("metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s");
 const [pda]=PublicKey.findProgramAddressSync([new TextEncoder().encode("metadata"),program.toBytes(),mint.toBytes()],program);
 const value=await rpc("getAccountInfo",[pda.toBase58(),{encoding:"base64",commitment:"confirmed"}]);
 if(value?.owner!==program.toBase58()||!Array.isArray(value.data))throw Error("Mint metadata unavailable");
 return metadataUri(Uint8Array.from(atob(value.data[0]),c=>c.charCodeAt(0)),mint.toBytes());
}
async function fetchTokenArtwork(a){
 try{
  const uri=await mintMetadataUri(a);
  for(const url of artworkUrls(uri)){
   try{
    const metadata=await json(url);
    const raw=metadata.image||metadata.properties?.files?.find(f=>typeof f.type==="string"&&f.type.startsWith("image/"))?.uri;
    let urls=artworkUrls(raw);
    if(!urls.length&&typeof raw==="string"&&!/^[a-z][a-z0-9+.-]*:/i.test(raw))urls=artworkUrls(new URL(raw,url).href);
    if(urls.length){return urls}
   }catch{}
  }
 }catch(error){console.warn("Token artwork unavailable:",a.symbol,error)}
 return [];
}

function create({sessionCache=false}={}){
 const markets=new Map(),pumpCoins=new Map(),charts=new Map(),supplies=new Map(),tokenImages=new Map();
 const chartInflight=new Map(),supplyInflight=new Map(),artInflight=new Map();
 let pumpUnavailable=false,lastUpdated=0,partial=false;
 function readSessionMarket(){
  if(!sessionCache)return;
  try{
   const cached=JSON.parse(sessionStorage.getItem(SESSION_CACHE)||"null");
   if(cached&&Array.isArray(cached.markets)&&Array.isArray(cached.pumpCoins)){
    const updated=Number(cached.lastUpdated)||0;
    if(updated<lastUpdated)return;
    lastUpdated=updated;
    for(const a of assets){
     const pair=cached.markets.find(entry=>Array.isArray(entry)&&entry[0]===a.mint);
     const coin=cached.pumpCoins.find(entry=>Array.isArray(entry)&&entry[0]===a.mint);
     if(pair)markets.set(a.mint,pair[1]);
     if(coin)pumpCoins.set(a.mint,coin[1]);
    }
    pumpUnavailable=Boolean(cached.pumpUnavailable);
    partial=Boolean(cached.partial);
    for(const [target,entries] of [[charts,cached.charts],[supplies,cached.supplies],[tokenImages,cached.tokenImages]]){
     if(Array.isArray(entries))for(const entry of entries)if(Array.isArray(entry)&&entry.length===2)target.set(entry[0],entry[1]);
    }
   }
  }catch{}
 }
 readSessionMarket();
 function saveSessionMarket(){
  if(!sessionCache)return;
  try{sessionStorage.setItem(SESSION_CACHE,JSON.stringify({
   markets:[...markets],pumpCoins:[...pumpCoins],pumpUnavailable,lastUpdated,partial,
   charts:[...charts],supplies:[...supplies],tokenImages:[...tokenImages]
  }));}catch{}
 }
 function pairFor(a){return markets.get(a.mint)||null}
 function displayPrice(a){return num(pumpCoins.get(a.mint)?.priceUsd)??num(pairFor(a)?.priceUsd)}
 function displayCap(a){return num(pumpCoins.get(a.mint)?.marketCap)??num(pairFor(a)?.marketCap)}
 function changeFor(a){return num(pairFor(a)?.priceChange?.h24)}
 async function loadPump(){
  await window.VHouseAuth.ready;
  const client=window.VHouseAuth.getClient();
  const {data,error}=await client.functions.invoke("vhouse-pump-market",{body:{}});
  if(error||!Array.isArray(data?.coins))throw Error("Pump market unavailable");
  for(const coin of data.coins)if(coin.ok&&assets.some(a=>!a.native&&a.mint===coin.mint))pumpCoins.set(coin.mint,coin);
  pumpUnavailable=assets.some(a=>!a.native&&!data.coins.some(c=>c.mint===a.mint&&c.ok&&num(c.priceUsd)>0));
 }
 async function refresh({maxAge=sessionCache?refreshMs:0}={}){
  if(maxAge>0){
   readSessionMarket();
   if(lastUpdated&&!partial&&Date.now()-lastUpdated<maxAge)return {pumpUnavailable,partial,lastUpdated};
  }
  const results=await Promise.allSettled([loadPump(),...assets.map(async a=>{
   const pair=await fetchPair(a);
   if(!pair)throw Error(a.symbol+" market pair unavailable");
   markets.set(a.mint,pair);
  })]);
  if(results[0].status==="rejected")pumpUnavailable=true;
  partial=results.slice(1).some(x=>x.status==="rejected")||assets.some(a=>!(displayPrice(a)>0)||changeFor(a)===null);
  if(results.every(x=>x.status==="rejected")){partial=true;saveSessionMarket();throw Error("Market unavailable");}
  lastUpdated=Date.now();saveSessionMarket();
  return {pumpUnavailable,partial,lastUpdated};
 }
 function cachedChart(a,period="24H"){
  const pair=pairFor(a);return pair?charts.get(pair.pairAddress+":"+period)||null:null;
 }
 async function loadChart(a,period="24H",{force=false}={}){
  const pair=pairFor(a);if(!pair||!ranges[period])return null;
  const key=pair.pairAddress+":"+period,cached=charts.get(key);
  if(!force&&cached&&Date.now()-cached.at<60000)return cached.rows;
  if(chartInflight.has(key))return chartInflight.get(key);
  const task=(async()=>{
   const [frame,aggregate,limit]=ranges[period];
   const data=await json("https://api.geckoterminal.com/api/v2/networks/solana/pools/"+encodeURIComponent(pair.pairAddress)+"/ohlcv/"+frame+"?aggregate="+aggregate+"&limit="+limit+"&currency=usd&token=base");
   const raw=data?.data?.attributes?.ohlcv_list;
   const rows=Array.isArray(raw)?raw.filter(r=>Array.isArray(r)&&num(r[0])!==null&&num(r[4])>0).sort((a,b)=>a[0]-b[0]):[];
   if(rows.length<2)throw Error(a.symbol+" historical prices unavailable");
   charts.set(key,{rows,at:Date.now()});saveSessionMarket();return rows;
  })().finally(()=>chartInflight.delete(key));
  chartInflight.set(key,task);return task;
 }
 async function loadSupply(a,{force=false}={}){
  const cached=supplies.get(a.mint);
  if(!force&&cached&&Date.now()-cached.at<300000)return cached;
  if(supplyInflight.has(a.mint))return supplyInflight.get(a.mint);
  const task=(async()=>{
   const value=await rpc(a.native?"getSupply":"getTokenSupply",a.native?[{commitment:"confirmed",excludeNonCirculatingAccountsList:true}]:[a.mint,{commitment:"confirmed"}]);
   const total=a.native?num(value?.total):num(value?.uiAmountString??value?.uiAmount),circ=a.native?num(value?.circulating):null;
   if(total===null)throw Error(a.symbol+" supply unavailable");
   const result={total:a.native?total/1e9:total,circulating:circ===null?null:circ/1e9,at:Date.now()};
   supplies.set(a.mint,result);saveSessionMarket();return result;
  })().finally(()=>supplyInflight.delete(a.mint));
  supplyInflight.set(a.mint,task);return task;
 }
 async function loadArtwork(a,{force=false}={}){
  if(a.native)return [];
  if(!force&&tokenImages.has(a.mint))return tokenImages.get(a.mint);
  if(artInflight.has(a.mint))return artInflight.get(a.mint);
  const task=(async()=>{
   const urls=[...new Set([...(await fetchTokenArtwork(a)),...artworkUrls(pumpCoins.get(a.mint)?.image),...artworkUrls(pairFor(a)?.info?.imageUrl)])];
   if(!urls.length)throw Error(a.symbol+" artwork unavailable");
   // Load the actual token art, not just the metadata URL.
   let loaded=false;
   for(const url of urls){
    try{await new Promise((resolve,reject)=>{const image=new Image();const timer=setTimeout(()=>reject(Error("Artwork request timed out")),10000);image.onload=()=>{clearTimeout(timer);resolve();};image.onerror=()=>{clearTimeout(timer);reject(Error("Artwork unavailable"));};image.src=url;});loaded=true;break;}catch{}
   }
   if(!loaded)throw Error(a.symbol+" artwork unavailable");
   tokenImages.set(a.mint,urls);saveSessionMarket();return urls;
  })().finally(()=>artInflight.delete(a.mint));
  artInflight.set(a.mint,task);return task;
 }
 async function refreshDex({period="24H",force=false}={}){
  let marketUnavailable=false;
  try{await refresh({maxAge:force?0:refreshMs});}catch(error){marketUnavailable=true;console.warn("VHouse market prices:",error);}
  const tasks=assets.flatMap(a=>[
   {label:a.symbol+" chart",work:()=>loadChart(a,period,{force})},
   {label:a.symbol+" supply",work:()=>loadSupply(a,{force})},
   ...(!a.native?[{label:a.symbol+" artwork",work:()=>loadArtwork(a,{force})}]:[])
  ]);
  const results=await Promise.allSettled(tasks.map(t=>t.work()));
  const unavailable=tasks.filter((t,i)=>results[i].status==="rejected"||results[i].value===null).map(t=>t.label);
  if(unavailable.length)console.warn("VHouse DEX data unavailable:",unavailable.join(", "));
  saveSessionMarket();
  return {pumpUnavailable,partial:partial||unavailable.length>0,marketUnavailable,unavailable,lastUpdated};
 }
 return {markets,pumpCoins,charts,supplies,tokenImages,pairFor,displayPrice,displayCap,changeFor,refresh,cachedChart,loadChart,loadSupply,loadArtwork,refreshDex};
}
async function fetchPair(a){
 const response=await fetch("https://api.dexscreener.com/token-pairs/v1/solana/"+a.mint,{signal:AbortSignal.timeout(10000)});
 if(!response.ok)throw Error("HTTP "+response.status);
 const pairs=await response.json();
 if(!Array.isArray(pairs))throw Error("Invalid market response");
 return selectPair(pairs,a);
}
async function solPrice(){return num((await fetchPair(assets[0]))?.priceUsd)}
async function preload(){
 const market=create({sessionCache:true});
 return market.refreshDex({period:"24H",force:true});
}
window.VHouseMarketData={assets,num,money,percent,create,preload,solPrice,refreshMs,ranges,artworkUrls};
})();


/* Append the live player box to both copies of the existing scrolling ticker. */
(()=>{
 "use strict";
 function init(){
  const ticker=document.getElementById("townMarketTicker");
  if(!ticker)return;
  const groups=[...ticker.querySelectorAll(".ticker-group")];
  if(!groups.length)return;
  const style=document.createElement("style");
  style.textContent=`
   #townMarketTicker .ticker-active-players{display:inline-flex;align-items:center;flex:none;gap:.35em;padding:.15em .55em;border:1px solid #f0ca72;border-radius:3px;background:linear-gradient(135deg,#3f225a,#241336);color:#ffe2a1;line-height:1;white-space:nowrap;box-shadow:0 0 5px #e8bd75, inset 0 0 4px #d7ad6155;text-shadow:0 0 4px #e8bd75;animation:vhouse-player-ticker-glow 2.8s ease-in-out infinite}
   @keyframes vhouse-player-ticker-glow{0%,100%{box-shadow:0 0 3px #d7ad6188,inset 0 0 3px #d7ad6155}50%{box-shadow:0 0 8px #f0ca72cc,inset 0 0 5px #f0ca7299}}
   @media(prefers-reduced-motion:reduce){#townMarketTicker .ticker-active-players{animation:none}}
  `;
  document.head.append(style);
  function appendPlayers(){
   const players=window.VHousePresence?.getPlayers()??null;
   const label="ACTIVE PLAYERS: "+(players===null?"—":players.length);
   
   for(const group of groups){
    let box=group.querySelector(":scope > .ticker-active-players");
    if(!box){box=document.createElement("span");box.className="ticker-active-players";group.append(box);}
    if(box!==group.lastElementChild)group.append(box);
    const value=label;
    if(box.textContent!==value)box.textContent=value;
   }
  }
  const observer=new MutationObserver(appendPlayers);
  for(const group of groups)observer.observe(group,{childList:true});
  window.addEventListener("vhouse:presence-updated",appendPlayers);
  appendPlayers();
 }
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();
