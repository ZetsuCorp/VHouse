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
function create({sessionCache=false}={}){
 const markets=new Map(),pumpCoins=new Map();
 let pumpUnavailable=false,lastUpdated=0;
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
   }
  }catch{}
 }
 readSessionMarket();
 function saveSessionMarket(){
  if(!sessionCache)return;
  try{sessionStorage.setItem(SESSION_CACHE,JSON.stringify({
   markets:[...markets],pumpCoins:[...pumpCoins],pumpUnavailable,lastUpdated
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
   if(lastUpdated&&Date.now()-lastUpdated<maxAge)return {pumpUnavailable};
  }
  const results=await Promise.allSettled([loadPump(),...assets.map(async a=>{
   markets.set(a.mint,await fetchPair(a));
  })]);
  if(results[0].status==="rejected")pumpUnavailable=true;
  if(results.every(x=>x.status==="rejected"))throw Error("Market unavailable");
  lastUpdated=Date.now();
  saveSessionMarket();
  return {pumpUnavailable};
 }
 return {markets,pumpCoins,pairFor,displayPrice,displayCap,changeFor,refresh};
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
 let timeout;
 try{
  await Promise.race([
   market.refresh(),
   new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error("Market preload timed out")),12000);})
  ]);
 }finally{clearTimeout(timeout);}
}
window.VHouseMarketData={assets,num,money,percent,create,preload,solPrice,refreshMs};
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
   #townMarketTicker .ticker-active-players{display:inline-flex;align-items:center;flex:none;gap:.35em;padding:.15em .55em;border:1px solid #f0ca72;border-radius:3px;background:linear-gradient(135deg,#3f225a,#241336);color:#ffe2a1;line-height:1;white-space:nowrap;box-shadow:0 0 5px #c891ff, inset 0 0 4px #d7ad6155;text-shadow:0 0 4px #e8bd75;animation:vhouse-player-ticker-glow 2.8s ease-in-out infinite}
   @keyframes vhouse-player-ticker-glow{0%,100%{box-shadow:0 0 3px #c891ff88,inset 0 0 3px #d7ad6155}50%{box-shadow:0 0 8px #e1b2ffcc,inset 0 0 5px #f0ca7299}}
   @media(prefers-reduced-motion:reduce){#townMarketTicker .ticker-active-players{animation:none}}
  `;
  document.head.append(style);
  function appendPlayers(){
   const players=window.VHousePresence?.getPlayers()??null;
   const label="ACTIVE PLAYERS: "+(players===null?"—":players.length);
   const names=players?.map(p=>p.username).join(" · ")||"";
   for(const group of groups){
    let box=group.querySelector(":scope > .ticker-active-players");
    if(!box){box=document.createElement("span");box.className="ticker-active-players";group.append(box);}
    if(box!==group.lastElementChild)group.append(box);
    const value=label+(names?" · "+names:"");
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
