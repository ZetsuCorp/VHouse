/* Raid development selector; legacy Egg receipt settlement remains available. */
(function(){
"use strict";
const el=id=>document.getElementById(id);
const DEVELOPMENT_CENTS=[300,500,1000,1500,2000,2500];
let index=0,resolveOffer=null,currentLamports=null,balanceState="loading",offerGeneration=0;
function amountText(lamports){
 const sol=lamports/1e9;
 return sol.toLocaleString("en-US",{maximumFractionDigits:9})+" SOL"+(Number.isFinite(raidDisplaySolPrice)&&raidDisplaySolPrice>0?" (≈ $"+(sol*raidDisplaySolPrice).toFixed(2)+")":"");
}
async function readMintBalance(mint){
 if(!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(mint||""))throw Error("VCARD_MINT_UNAVAILABLE");
 for(const endpoint of ["https://solana-rpc.publicnode.com","https://api.mainnet-beta.solana.com"]){
  try{
   const r=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({jsonrpc:"2.0",id:1,method:"getBalance",params:[mint,{commitment:"confirmed"}]}),signal:AbortSignal.timeout(6000)});
   if(!r.ok)continue;
   const data=await r.json(),value=data?.result?.value;
   if(Number.isSafeInteger(value)&&value>=0)return value;
  }catch(error){console.warn("Raid VCard balance:",error);}
 }
 throw Error("VCARD_BALANCE_UNAVAILABLE");
}
function format(){
 const cents=DEVELOPMENT_CENTS[index],usd=cents/100;
 const total=raidPreviewLamports(usd);
 paintRaidPrice("eggStakeAmount","",usd,total);
 paintRaidPrice("eggStakeConfirm","DEVELOP & START",usd,total);
 el("raidDevelopmentSplit").textContent="VCARD $"+(usd*.7).toFixed(2)+" · SERVICE $"+(usd*.2).toFixed(2)+" · BANK $"+(usd*.1).toFixed(2);
 const deposit=Number.isSafeInteger(total)&&total>0?total-Math.floor(total/10)-Math.floor(total/5):null;
 el("raidDevelopmentCurrent").textContent=currentLamports!==null?amountText(currentLamports):balanceState==="loading"?"CHECKING SOLANA…":"BALANCE UNAVAILABLE";
 el("raidDevelopmentAdded").textContent=deposit!==null?amountText(deposit):"≈ $"+(usd*.7).toFixed(2);
 el("raidDevelopmentAfter").textContent=currentLamports!==null&&deposit!==null?amountText(currentLamports+deposit):"—";
 el("raidDevelopmentTen").textContent=currentLamports!==null&&deposit!==null?amountText(currentLamports+10*deposit):"—";
 el("eggStakeMinus").disabled=index===0;
 el("eggStakePlus").disabled=index===DEVELOPMENT_CENTS.length-1;
}
function close(){
 const overlay=el("raidEggOverlay");
 offerGeneration++;
 overlay.classList.remove("is-stake-choice");
 const cardHost=el("raidDevelopmentCard");
 window.VHouseVCard.render(cardHost,null);cardHost.hidden=true;
 overlay.querySelector(".raid-egg-title").textContent="EGG";
 el("raidEggArt").src="assets/Egg.png";
 el("raidEggArt").alt="Raid egg";
 el("eggStakeOffer").hidden=true;
 el("eggStakeProgress").hidden=true;
 overlay.hidden=true;
}
function complete(value){
 if(!resolveOffer)return;
 const resolve=resolveOffer;resolveOffer=null;close();resolve(value);
}
function cancel(){complete(null);}
function offer(card){
 if(resolveOffer)cancel();
 index=0;currentLamports=null;balanceState="loading";
 const generation=++offerGeneration;
 const overlay=el("raidEggOverlay"),cardHost=el("raidDevelopmentCard");
 overlay.querySelector(".raid-egg-title").textContent="VCARD DEVELOPMENT";
 cardHost.hidden=false;
 window.VHouseVCard.render(cardHost,card);
 el("raidEggDamage").textContent="";
 el("eggStakeStatus").textContent="";
 overlay.classList.add("is-stake-choice");
 el("eggStakeOffer").hidden=false;el("eggStakeProgress").hidden=true;
 overlay.hidden=false;
 format();
 void loadRaidDisplayPrice().then(()=>{if(resolveOffer&&generation===offerGeneration)format();});
 void readMintBalance(card.mint_address).then(balance=>{if(resolveOffer&&generation===offerGeneration){currentLamports=balance;balanceState="ready";format();}}).catch(()=>{if(resolveOffer&&generation===offerGeneration){balanceState="unavailable";format();}});
 return new Promise(resolve=>{resolveOffer=resolve;});
}
el("eggStakeMinus").addEventListener("click",()=>{if(resolveOffer&&index>0){index--;format();}});
el("eggStakePlus").addEventListener("click",()=>{if(resolveOffer&&index<DEVELOPMENT_CENTS.length-1){index++;format();}});
el("eggStakeSkip").addEventListener("click",cancel);
el("eggStakeConfirm").addEventListener("click",()=>complete(DEVELOPMENT_CENTS[index]));
async function api(body){
 const {data,error}=await window.VHouseAuth.getClient().functions.invoke("vhouse-egg-stake",{body});
 if(error){
  let msg=error.message||"EGG_PAYMENT_UNAVAILABLE";
  try{msg=(await error.context?.json?.())?.error||msg;}catch{}
  throw Error(msg);
 }
 return data;
}
async function updateProgress(run){
 if(!run?.id||run.legacyEgg===false)return;
 try{
  const data=await api({action:"status",raidId:run.id});
  if(run!==raid||!data?.stake)return;
  const label=el("eggStakeProgress");
  label.textContent="EGG BONUS · "+Number(data.wins)+" WINS · +"+Number(data.multiplier).toFixed(2)+"×";
  label.hidden=false;
 }catch(error){console.warn("Egg growth:",error);}
}
let lastEggReceipt=null;
let deliveryBusy=false;
const money=(usd)=>"$"+Number(usd).toFixed(4);
const solAmount=(lamports)=>(Number(lamports)/1e9).toFixed(9)+" SOL";
function clearReceipt(){
 lastEggReceipt=null;
 el("eggRewardDetails").hidden=true;
 el("eggRewardConfirm").hidden=true;
 el("eggPayoutStatus").hidden=true;
}
function hasUnfinishedReward(run){
 if(!run||run.legacyEgg===false||Number(run.eggHp)>0)return false;
 if(lastEggReceipt?.raidId!==run.id)return true; // Do not hide an unchecked broken Egg.
 return !!lastEggReceipt.stake&&lastEggReceipt.status!=="CONFIRMED";
}
function showPayoutStatus(data){
 const host=el("eggPayoutStatus");
 if(!data?.stake){host.hidden=true;return;}
 host.hidden=false;
 const broken=!!data.eggBroken;
 let message;
 if(!broken)message="EGG SURVIVED · NO EGG REWARD";
 else if(!data.confirmed)message="EGG BROKEN · AWAITING PLAYER CONFIRMATION";
 else if(data.status==="CONFIRMED")message="EGG SOL TRANSFER: CONFIRMED · "+solAmount(data.payoutLamports);
 else if(data.status==="NOT ENOUGH")message="EGG SOL TRANSFER: NOT ENOUGH · EGG_WALLET_NOT_ENOUGH";
 else if(data.status==="PENDING")message="EGG SOL TRANSFER: PENDING · "+solAmount(data.payoutLamports);
 else if(data.status==="EXPIRED_REVIEW")message="EGG SOL TRANSFER: EXPIRED_REVIEW · "+(data.reason||"CHECK TRANSACTION");
 else message="EGG SOL TRANSFER: "+(data.status==="READY"?"READY":(data.status||"CHECKING"))+
  (data.reason?" · "+data.reason:"");
 host.replaceChildren(document.createTextNode(message));
 if(data.payoutSignature){
  const link=document.createElement("a");
  link.href="https://solscan.io/tx/"+encodeURIComponent(data.payoutSignature);
  link.target="_blank";link.rel="noopener noreferrer";
  link.textContent="VIEW EGG TRANSFER ON SOLSCAN";
  host.append(document.createTextNode(" · "),link);
 }
}
function paintReceipt(run,data){
 if(raid!==run)return;
 const hasStake=!!data?.stake;
 const container=el("eggRewardDetails"),button=el("eggRewardConfirm");
 container.hidden=!hasStake;
 if(!hasStake){
  lastEggReceipt={raidId:run.id,stake:false,status:"NONE"};
  button.hidden=true;el("eggPayoutStatus").hidden=true;
  return;
 }
 lastEggReceipt={raidId:run.id,...data};
 const usdStake=Number(data.stakeCents)/100;
 const multiplier=Number(data.multiplier)||0;
 const earnedBonus=usdStake*multiplier;
 const totalPayout=usdStake+earnedBonus;
 el("eggStakeOriginal").textContent="$"+usdStake.toFixed(2);
 el("eggStakeReceiptText").textContent=String(data.wins)+" WINS · +"+multiplier.toFixed(2)+"×";
 el("eggRewardLabel").textContent=data.eggBroken?"BONUS WON":"POTENTIAL BONUS";
 el("eggRewardAmount").textContent=money(earnedBonus);
 el("eggTotalLabel").textContent=data.eggBroken?"TOTAL EGG PAYOUT":"POTENTIAL TOTAL PAYOUT";
 el("eggTotalPayout").textContent=money(totalPayout);
 el("eggRewardOutcome").textContent=data.eggBroken?"EGG BROKEN":"EGG SURVIVED";
 button.hidden=!data.eggBroken||data.status==="CONFIRMED";
 if(!button.hidden){
  button.textContent=!data.confirmed?"CONFIRM EGG REWARD":"CHECK EGG DELIVERY";
  button.disabled=deliveryBusy;
 }
 showPayoutStatus(data);
}
async function updateReceipt(run){
 if(!run?.id)return;
 if(run.legacyEgg===false){clearReceipt();return;}
 try{
  const data=await api({action:"status",raidId:run.id});
  paintReceipt(run,data);
 }catch(error){
  console.error("Egg receipt unavailable:",error);
  if(raid===run){
   el("eggRewardDetails").hidden=false;
   el("eggRewardConfirm").hidden=true;
   const host=el("eggPayoutStatus");host.hidden=false;
   host.textContent="EGG STATUS UNAVAILABLE · "+(error?.message||"RETRY");
  }
 }
}
async function settle(run){
 if(!run?.id||raid!==run)return false;
 let state=await api({action:"status",raidId:run.id});
 paintReceipt(run,state);
 if(!state?.stake||!state.eggBroken)return true;
 if(!state.confirmed)return false;
 while(window.VHouseAuth.getUser()?.id===run.ownerId&&raid===run){
  let payout;
  try{payout=await api({action:"payout",raidId:run.id});}
  catch(error){
   const reason=error?.message||"EGG_TRANSFER_FAILED";
   paintReceipt(run,{...state,status:"FAILED",reason});
   return false;
  }
  const nextStatus=payout?.status||"FAILED";
  state={...state,status:nextStatus,
    payoutSignature:payout.signature||state.payoutSignature,
    payoutLamports:payout.payoutLamports||state.payoutLamports,
    reason:payout.reason||payout.error||""};
  paintReceipt(run,state);
  if(nextStatus==="CONFIRMED"){await updateReceipt(run);return true;}
  if(nextStatus!=="PENDING")return false;
  await new Promise(r=>setTimeout(r,1800));
 }
 return false;
}
el("eggRewardConfirm").addEventListener("click",async()=>{
 const run=raid;
 if(!run||!run.completed||Number(run.eggHp)!==0||deliveryBusy)return;
 deliveryBusy=true;
 el("eggRewardConfirm").disabled=true;
 try{
  const state=await api({action:"status",raidId:run.id});
  if(!state?.stake||!state.eggBroken)throw Error("EGG_REWARD_NOT_READY");
  if(!state.confirmed){
   const {data,error}=await window.VHouseAuth.getClient().rpc(
     "vhouse_confirm_egg_reward",{p_raid_id:run.id});
   if(error)throw Error(error.message||"EGG_CONFIRMATION_FAILED");
   if(data?.confirmed!==true)throw Error("EGG_CONFIRMATION_FAILED");
  }
  await updateReceipt(run);
  const success=await settle(run);
  if(!success&&raid===run){
   el("eggRewardConfirm").textContent="CHECK EGG DELIVERY";
  }
 }catch(error){
  console.error("Egg confirm and delivery:",error);
  if(raid===run){
   const host=el("eggPayoutStatus");
   host.hidden=false;
   host.textContent="EGG TRANSFER FAILED: "+(error?.message||"UNKNOWN ERROR");
  }
 }finally{
  deliveryBusy=false;
  if(raid===run){
   await updateReceipt(run);
   el("eggRewardConfirm").disabled=false;
  }
 }
});
window.VHouseEggBet={offer,cancel,updateProgress,updateReceipt,settle,hasUnfinishedReward,clearReceipt};
})();