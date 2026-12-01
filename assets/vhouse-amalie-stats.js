/* VHouse internal VCard strength from confirmed Amalie token balance snapshots.
   NFT metadata and vcard_list base stats stay unchanged. */
(function(){
"use strict";
let snapshot=null,loadedPlayer=null,inflight=null;
const listeners=new Set();
const auth=()=>window.VHouseAuth;
const userId=()=>auth()?.getUser?.()?.id||null;
function notify(){
  for(const listener of listeners){try{listener(snapshot)}catch(e){console.error(e)}}
  window.dispatchEvent(new Event("vhouse:amalie-stats-updated"));
}
function getSnapshot(){
  return userId()&&userId()===loadedPlayer&&snapshot?{...snapshot}:null;
}
function apply(card){
  if(!card)return card;
  const stats=getSnapshot();
  if(!stats)return {...card};
  const atk=Number(stats.bonus_atk),def=Number(stats.bonus_def);
  if(!Number.isFinite(atk)||!Number.isFinite(def)||atk<0||def<0)return {...card};
  return {...card,amalieBonusAtk:atk,amalieBonusDef:def};
}
async function refresh({startup=false}={}){
  const service=auth();
  if(!service)return null;
  await service.ready;
  const id=userId();
  if(!id){
    if(snapshot||loadedPlayer){snapshot=null;loadedPlayer=null;notify()}
    return null;
  }
  if(startup){
    const data=service.getStartupData();
    if(data&&Object.prototype.hasOwnProperty.call(data,"amalieStats")){
      snapshot=data.amalieStats;loadedPlayer=id;notify();
      return getSnapshot();
    }
  }
  if(inflight?.id===id)return inflight.promise;
  const promise=(async()=>{
    const {data,error}=await service.getClient().functions.invoke("vhouse-amalie-stats",{
      body:{}
    });
    if(error){
      let message=error.message||"AMALIE_STATS_UNAVAILABLE";
      try{const body=await error.context?.json?.();message=body?.error||message}catch{}
      throw Error(message);
    }
    if(!data?.snapshot||!Number.isFinite(Number(data.snapshot.bonus_atk))||
      !Number.isFinite(Number(data.snapshot.bonus_def)))
      throw Error(data?.error||"AMALIE_SNAPSHOT_UNAVAILABLE");
    if(userId()!==id)return null;
    snapshot=data.snapshot;
    loadedPlayer=id;
    notify();
    return getSnapshot();
  })();
  inflight={id,promise};
  try{return await promise}finally{if(inflight?.promise===promise)inflight=null}
}
window.VHouseAmalieStats={
  refresh,getSnapshot,apply,
  subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn)}
};
let loginPlayer;
function onLogin(user){
  const id=user?.id||null;
  if(id===loginPlayer)return;
  loginPlayer=id;
  if(id!==loadedPlayer){
    snapshot=null;
    loadedPlayer=null;
    notify();
  }
  if(!id)return;
  void refresh({startup:true}).catch(error=>console.warn("VHouse Amalie strength:",error));
}
if(auth()){
  auth().subscribe(onLogin);
  void auth().ready.then(()=>onLogin(auth().getUser?.()))
    .catch(error=>console.warn("VHouse Amalie strength unavailable:",error));
}
window.addEventListener("pageshow",event=>{if(event.persisted)void refresh().catch(error=>console.warn("Amalie recheck:",error));});
let hasBlurred=false;
window.addEventListener("blur",()=>{hasBlurred=true;});
window.addEventListener("focus",()=>{if(hasBlurred)void refresh().catch(error=>console.warn("Amalie recheck:",error));});
})();