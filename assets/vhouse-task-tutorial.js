/* Task tutorial: reuse the game's message component, without changing service controls. */
(()=>{
"use strict";
const tasks={
 1:{title:"Create VCard",route:"VCardCreator.html?task=1",intro:"Create your own NFT in the VCard Creation Unit. You will choose its artwork, name and team, then mint it with Phantom."},
 2:{title:"Check Closet",route:"VCloset.html?task=2",intro:"Visit your VCard Closet to see the cards you own and choose your Active VCard."},
 3:{title:"Develop VCard",route:"index.html?journey=1&task=3",intro:"A paid Journey deposits part of the development payment directly into your VCard as SOL. Gameplay rewards are separate."},
 4:{title:"Go on Journey or Raid",route:"index.html?journey=1&task=4",intro:"Let's learn how to send your VCard on a Journey, complete encounters and confirm its receipt."},
 5:{title:"Upgrade VCard",route:"VCardCreator.html?task=5",intro:"Upgrade a minted Active VCard in the Creation Unit. Select your card in the Closet first, then review the upgrade."},
 6:{title:"Check Billboard",route:"Vhouse.html?billboard=1&task=6",intro:"Visit the Billboard to inspect your Active VCard's NFT information and activity."},
 7:{title:"Reclaim SOL",route:"VCardCreator.html?task=7",intro:"Burn & Reclaim permanently destroys a VCard and recovers its remaining SOL, less applicable fees. Only proceed with a card you intend to destroy."},
 8:{title:"Create Dragon Egg",route:"EggBreeder.html?task=8",intro:"Mint a Dragon Egg in the Egg Breeder using your linked Phantom wallet."},
 9:{title:"Grow Dragon Egg",route:"EggBreeder.html?task=9",intro:"Load an Egg you own and develop it through WARM, MAX WARM, FEED or a Breeder upgrade."}
};
let host,frame,back,next,action=null,taskId=null,player=null,timer=null,lastKey="",completed=false,visitReady=false,checking=false,noticeVersion=0,highlight=null;
function ensure(){
 if(host)return;
 const map=document.querySelector(".map-container");if(!map||!window.VHouseMessage)throw Error("VHouse message container unavailable");
 host=document.createElement("section");host.id="vhouseTaskTutorial";host.hidden=true;host.setAttribute("aria-label","Task tutorial");
 host.style.cssText="position:absolute;inset:0;z-index:1000;pointer-events:none;display:grid;place-items:center";
 frame=document.createElement("div");frame.style.cssText="position:relative;width:76%;height:52%;min-height:0;pointer-events:auto;";
 const message=document.createElement("div");message.style.cssText="position:absolute;inset:0;";message.id="vhouseTaskMessage";
 const controls=document.createElement("div");controls.style.cssText="position:absolute;top:100%;left:0;right:0;display:flex;justify-content:center;gap:.8cqw;";
 back=document.createElement("button");next=document.createElement("button");
 for(const b of [back,next]){b.type="button";b.style.cssText="pointer-events:auto;padding:.65cqw 1.5cqw;border:1px solid #e5c078;border-radius:.4cqw;background:#302046;color:#ffe3a5;font:700 clamp(10px,1.15cqw,16px) Arial;cursor:pointer";}
 back.textContent="BACK";next.textContent="CONTINUE";controls.append(back,next);frame.append(message,controls);host.append(frame);map.append(host);
 host.style.display="none";
 back.onclick=()=>hide();next.onclick=async()=>{if(action){const f=action;await f();}};
}
function hide(){if(host){host.hidden=true;host.style.display="none";}clearHighlight();}
function clearHighlight(){if(highlight){highlight.el.style.outline=highlight.outline;highlight.el.style.outlineOffset=highlight.offset;highlight.el.style.boxShadow=highlight.shadow;highlight=null;}}
function show(id,info,callback,label="CONTINUE",target=null){
 ensure();clearHighlight();action=callback;
 host.hidden=false;host.style.display="grid";next.disabled=false;next.textContent=label;back.hidden=false;
 window.VHouseMessage.set("vhouseTaskMessage",{header:"TASK "+id,title:tasks[id].title,info});
 if(target){highlight={el:target,outline:target.style.outline,offset:target.style.outlineOffset,shadow:target.style.boxShadow};target.style.outline="2px solid #ffdf8b";target.style.outlineOffset="3px";target.style.boxShadow="0 0 12px #f9d775,0 0 20px #bc6fff";}
}
async function request(action,taskId,extra={}){
 const auth=window.VHouseAuth;await auth.ready;
 const id=auth.getUser()?.id;if(!id)throw Error("Sign in required");
 const {data,error}=await auth.getClient().functions.invoke("vhouse-tasks",{body:{action,taskId,...extra}});
 if(error||data?.error)throw Error(data?.error||error.message);
 if(auth.getUser()?.id!==id)throw Error("Account changed");
 return data.tasks||[];
}
function intro(id){
 if(!tasks[id])return;
 show(id,tasks[id].intro,()=>{hide();location.href="./"+tasks[id].route;});
}
function visible(el){return !!(el&&el.isConnected&&el.getClientRects().length&&getComputedStyle(el).visibility!=="hidden"&&!el.closest("[hidden]"));}
function find(id){
 const el=document.getElementById(id);if(visible(el))return el;
 const roots=[...document.querySelectorAll("*")].filter(e=>e.shadowRoot).map(e=>e.shadowRoot);
 for(const root of roots){const e=root.getElementById(id);if(visible(e))return e;}
 return null;
}
function step(key,info,target=null){
 if(completed||key===lastKey)return;
 lastKey=key;show(taskId,info,()=>hide(),"CONTINUE",target);
}
function returnTown(){location.href="./index.html";}
function finish(){
 if(completed)return;
 completed=true;clearInterval(timer);timer=null;
 show(taskId,"Task complete. Your progress has been saved. Return to Town to see your completed badge.",returnTown);
}
async function sync(){
 if(checking||completed||!taskId)return;
 checking=true;
 try{
 const rows=await request("sync",taskId);
 if(rows.find(r=>r.task_id===taskId)?.status==="completed")finish();
 }catch(error){console.warn("Task tutorial sync:",error);}
 finally{checking=false;}
}
function visit(){
 if(!visitReady||completed)return;
 next.disabled=true;
 request("visit",taskId).then(rows=>{
 if(rows.find(r=>r.task_id===taskId)?.status==="completed")finish();
 else throw Error("Start the task in Town first.");
 }).catch(error=>{console.warn("Task visit:",error);show(taskId,"Unable to save this visit. Continue to retry.",visit);});
}
function update(){
 if(completed||window.VHouseAuth?.getUser()?.id!==player)return;
 const t=taskId,el=find;
 if(t===1||t===5||t===7){
  const wallet=window.phantom?.solana||window.solana;
  if(!wallet?.isConnected&&el("connectWalletButton"))return step("wallet","Connect your linked Phantom wallet using CONNECT WALLET.",el("connectWalletButton"));
  if(t===1){
   if(el("mintIntroContinueButton"))return step("mintIntro","Read the creation information and select CREATE VCARD.",el("mintIntroContinueButton"));
   if(el("mintButton"))return step("mint","Choose your artwork and team, enter a name and description, then press MINT. Review the transaction in Phantom. The task completes after the mint is registered.",el("mintButton"));
   if(el("chooseMintButton"))return step("mintMenu","Select MINT VCARD to begin creating your NFT.",el("chooseMintButton"));
  }
  if(t===5){
   if(el("upgradeIntroContinueButton"))return step("upgradeIntro","Continue to load your minted Active VCard. If you have no active card, assign one in the Closet first.",el("upgradeIntroContinueButton"));
   if(el("applyButton"))return step("upgradeConfirm","Review the upgrade and select CONFIRM UPGRADE. Approve only the transaction you intend to make.",el("applyButton"));
   if(el("updateModeButton"))return step("upgradeAction","Select UPGRADE and review the new level.",el("updateModeButton"));
   if(el("chooseUpgradeButton"))return step("upgradeMenu","Select UPGRADE VCARD to open the upgrade service.",el("chooseUpgradeButton"));
  }
  if(t===7){
   if(el("burnSubmitButton")&&el("burnReview"))return step("burnConfirm","Review the recovered SOL and fee. Burning is permanent. Only press BURN VCARD and approve Phantom if you wish to destroy this card.",el("burnSubmitButton"));
   if(el("burnCheckButton"))return step("burnCheck","Enter the mint address of your VCard and select CHECK VCARD to review its ownership and recoverable SOL.",el("burnCheckButton"));
   if(el("chooseBurnButton"))return step("burnMenu","Select BURN VCARD to inspect the reclaim service. No NFT is destroyed by opening the menu.",el("chooseBurnButton"));
  }
 }
 if(t===3||t===4){
  if(el("confirmButton")&&!el("confirmedStamp"))return step("receipt","Review the Journey receipt, then CONFIRM to finish the Journey.",el("confirmButton"));
  if(el("travelScreen"))return step("travel","Your VCard is travelling. Wait for the encounters to finish, then open the results and confirm the receipt.");
  if(el("startButton"))return step("journeyStart",t===3?"Select your VCard and a paid Stage. Review the development payment before starting. A free Stage Ticket does not make a paid development deposit.":"Select your VCard and a Stage. Start the Journey, then follow the encounters and confirm the receipt.",el("startButton"));
  if(el("journeyIntroContinue"))return step("journeyIntro","Read the Journey information and select CONTINUE to open the Journey interface.",el("journeyIntroContinue"));
  if(el("journeyButton"))return step("journeyMenu","Open Journey on the Town map to choose your VCard and Stage.",el("journeyButton"));
 }
 if(t===8||t===9){
  if(el("pageIntroContinue"))return step("eggIntro","Read the Egg Breeder introduction and select CONTINUE.",el("pageIntroContinue"));
  if(t===8){
   if(el("mintEgg"))return step("eggMint","Connect your linked Phantom wallet, then select MINT EGG. Review the transaction before approving it.",el("mintEgg"));
   if(el("switchEggMint"))return step("eggSwitch","Select MINT to open the Egg minting interface.",el("switchEggMint"));
  }else{
   if(el("warmEgg"))return step("eggGrow","Choose WARM, MAX WARM, FEED or UPGRADE BREEDER. Review the cost and confirm the development transaction in Phantom.",el("warmEgg"));
   if(el("eggLoadConfirm"))return step("eggLoadConfirm","Enter your Egg mint address and select LOAD EGG.",el("eggLoadConfirm"));
   if(el("loadEggButton"))return step("eggLoad","Select LOAD EGG to open an Egg you own.",el("loadEggButton"));
  }
 }
}
async function boot(){
 const id=Number(new URLSearchParams(location.search).get("task"));
 if(!tasks[id])return;
 const auth=window.VHouseAuth;if(!auth)return;
 await auth.ready;const user=auth.getUser();if(!user)return;
 const rows=await request("sync",id);
 const row=rows.find(r=>r.task_id===id);
 if(!row||row.status!=="active")return;
 taskId=id;player=user.id;
 auth.subscribe(()=>{if(auth.getUser()?.id!==player){clearInterval(timer);hide();taskId=null;}});
 if(id===2){
  const store=window.VHouseCardStore;await store?.ready();
  if(store?.getLoadedPlayerId()!==player)return;
  visitReady=true;show(id,"This is your Closet. Browse your VCards and choose the one you want to use as your Active VCard. Select CONTINUE when you have reviewed the Closet.",visit);
 }else if(id===6){
  const wait=setInterval(()=>{
   if(!taskId||completed){clearInterval(wait);return;}
   const overlay=document.getElementById("billboardOverlay");
   if(visible(overlay)&&overlay.querySelector("#billboardMenuContent")?.shadowRoot?.querySelector("#billboard")){
    clearInterval(wait);visitReady=true;show(id,"This is the Billboard. Review your VCard information and activity. Select CONTINUE when you have reviewed it.",visit);
   }
  },400);
 }else update();
 let n=0;timer=setInterval(()=>{update();if(++n%10===0)void sync();},1000);
 window.addEventListener("vhouse:vcard-updated",()=>void sync());
}
async function burn(signature,mint){
 try{
  const rows=await request("burn",7,{signature,mint});
  if(taskId===7&&rows.find(r=>r.task_id===7)?.status==="completed")finish();
 }catch(error){console.warn("Task burn verification:",error);if(taskId===7&&!completed)show(7,"Solana confirmation is still being checked. Select CONTINUE to retry verification.",()=>burn(signature,mint));}
}
window.VHouseTaskTutorial={intro,burn};
window.addEventListener("load",()=>void boot().catch(error=>console.warn("Task tutorial:",error)),{once:true});
})();
