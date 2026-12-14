/* VHouse Placeholder Mini-Game.
   Same portrait footprint and artwork; click to inspect active and locked VCards. */
(function(){
"use strict";
const holderArt=new URL("PlayerHolder-removebg-preview.png",document.currentScript.src).href;
const numberText=value=>value.toLocaleString(undefined,{maximumFractionDigits:2});

function showGain(box,value,unit,format=numberText){
  if(value<=0)return;
  const pop=document.createElement("span");
  pop.className="vhouse-player-gain";
  pop.textContent="+"+format(value)+(unit?" "+unit:"");
  box.querySelectorAll(".vhouse-player-gain").forEach(node=>node.remove());
  box.append(pop);
  pop.addEventListener("animationend",()=>pop.remove(),{once:true});
  box.classList.remove("vhouse-gaining");
  void box.offsetWidth;
  box.classList.add("vhouse-gaining");
}
async function readEggSummary(){
  const auth=window.VHouseAuth;
  const user=auth?.getUser?.();
  if(!user)throw Error("SIGN_IN_REQUIRED");
  const data=await auth.readEggSummary();
  if(auth.getUser()?.id===user.id)window.dispatchEvent(new CustomEvent("vhouse:egg-summary",{detail:{playerId:user.id,summary:data}}));
  return data;
}
function mount(host){
  if(!host||host.dataset.placeholderReady==="yes")return;
  host.dataset.placeholderReady="yes";
  host.classList.add("vhouse-player");

  const holder=document.createElement("img");
  holder.className="vhouse-player-holder";
  holder.src=holderArt;holder.alt="";holder.draggable=false;
  const art=document.createElement("img");
  art.className="vhouse-player-portrait";art.alt="";art.draggable=false;
  const loginLabel=document.createElement("span");
  loginLabel.className="vhouse-player-login";loginLabel.hidden=true;
  // Show the same player account HUD on the Town and Shop placeholders.
  const showCash=!!host.closest(".town-player-hud, .shop-player-hud");
  const fullHeader=host.hasAttribute("data-full-header");
  const cashBox=document.createElement("div");
  cashBox.className="vhouse-player-cash";
  const cashTitle=document.createElement("strong");
  cashTitle.textContent="VCARD CASH";
  const cashAmount=document.createElement("span");
  cashAmount.textContent="— IGM";
  cashBox.append(cashTitle,cashAmount);
  const accountHud=document.createElement("div");
  accountHud.className="vhouse-player-account";accountHud.hidden=true;
  const accountBox=document.createElement("div");
  accountBox.className="vhouse-player-account-box";
  accountBox.append(loginLabel,cashBox);
  const rewardsBox=document.createElement("div");
  rewardsBox.className="vhouse-player-rewards-box";
  const rewardsTitle=document.createElement("strong");
  rewardsTitle.textContent="TOTAL REWARDS";
  const rewardsAmount=document.createElement("span");
  rewardsAmount.textContent="—";
  rewardsBox.append(rewardsTitle,rewardsAmount);
  accountHud.append(accountBox,rewardsBox);
  let eggCountAmount,lifetimeBox,lifetimeAmount;
  if(fullHeader){
    const eggBox=document.createElement("div");
    eggBox.id="eggCountBox";eggBox.className="vhouse-player-rewards-box";
    const eggTitle=document.createElement("strong");eggTitle.textContent="EGG COUNT";
    eggCountAmount=document.createElement("span");eggCountAmount.textContent="—";
    eggBox.append(eggTitle,eggCountAmount);
    lifetimeBox=document.createElement("div");lifetimeBox.className="vhouse-player-rewards-box";
    const lifetimeTitle=document.createElement("strong");lifetimeTitle.textContent="LIFETIME EARNINGS";
    lifetimeAmount=document.createElement("span");lifetimeAmount.textContent="— USD";
    lifetimeBox.append(lifetimeTitle,lifetimeAmount);
    accountHud.append(eggBox,lifetimeBox);
  }
  const status=document.createElement("span");
  status.className="vhouse-placeholder-status";status.hidden=true;
  const trigger=document.createElement("button");
  trigger.type="button";
  trigger.className="vhouse-placeholder-trigger";
  trigger.setAttribute("aria-label","Open VCard Placeholder");
  trigger.setAttribute("aria-expanded","false");
  const panel=document.createElement("section");
  panel.className="vhouse-placeholder-panel";panel.hidden=true;
  panel.setAttribute("role","dialog");
  panel.setAttribute("aria-label","VCard Placeholder");
  const header=document.createElement("div");
  header.className="vhouse-placeholder-title";header.textContent="VCARD PLACEHOLDER";
  const selected=document.createElement("div");
  selected.className="vhouse-placeholder-selection";
  const details=document.createElement("div");
  details.className="vhouse-placeholder-details";
  const amalie=document.createElement("div");
  amalie.className="vhouse-placeholder-amalie";
  amalie.hidden=true;
  const journey=document.createElement("div");
  journey.className="vhouse-placeholder-journeys";
  const actions=document.createElement("div");
  actions.className="vhouse-placeholder-actions";
  const closet=document.createElement("button");
  closet.type="button";closet.textContent="CLOSET";
  closet.onclick=()=>{location.href="./VCloset.html";};
  const creator=document.createElement("button");
  creator.type="button";creator.textContent="MINT / LOAD";
  creator.onclick=()=>{location.href="./VCardCreator.html";};
  const goJourney=document.createElement("button");
  goJourney.type="button";goJourney.textContent="JOURNEY";
  goJourney.onclick=()=>{location.href="./index.html?journey=1";};
  const close=document.createElement("button");
  close.type="button";close.textContent="✕";close.setAttribute("aria-label","Close Placeholder");
  close.onclick=()=>{panel.hidden=true;trigger.setAttribute("aria-expanded","false");};
  header.append(close);
  actions.append(closet,creator,goJourney);
  panel.append(header,selected,details,amalie,journey,actions);
  host.replaceChildren(holder,art,...(showCash?[accountHud]:[loginLabel]),status,trigger,panel);
  const store=window.VHouseCardStore;
  let cashRequest=0;
  let balancePlayerId=null;
  let lastCash=null;
  let lastRewards=null;
  let lastLifetime=null;
  const lifetimeFormat=value=>value.toLocaleString("en-US",{style:"currency",currency:"USD"});
  function resetFullHeader(){
    if(!fullHeader)return;
    eggCountAmount.textContent="—";
    lifetimeAmount.textContent="— USD";
    lastLifetime=null;
    lifetimeBox.querySelectorAll(".vhouse-player-gain").forEach(node=>node.remove());
    lifetimeBox.classList.remove("vhouse-gaining");
  }
  if(fullHeader)window.addEventListener("vhouse:egg-summary",event=>{
    if(event.detail?.playerId!==window.VHouseAuth?.getUser?.()?.id)return;
    const count=event.detail.summary?.eggCount;
    eggCountAmount.textContent=count==null?"—":Number(count).toLocaleString();
  });
  async function refreshLifetime(user,ticket,preloaded){
    try{
      const total=preloaded??await window.VHouseAuth.readLifetimeEarnings();
      if(ticket!==cashRequest||window.VHouseAuth.getUser()?.id!==user.id)return;
      if(!Number.isFinite(total))throw Error("Invalid lifetime earnings.");
      lifetimeAmount.textContent=lifetimeFormat(total)+" USD";
      if(lastLifetime!==null&&total>lastLifetime)showGain(lifetimeBox,total-lastLifetime,"USD",lifetimeFormat);
      lastLifetime=total;
    }catch(error){
      if(ticket===cashRequest)console.error("VHouse lifetime earnings:",error);
    }
  }
  async function refreshCash({startup=false}={}){
    if(!showCash)return;
    const auth=window.VHouseAuth;
    const user=auth?.getUser?.();
    const ticket=++cashRequest;
    accountHud.hidden=!user;
    if(!user){
      balancePlayerId=null;lastCash=null;lastRewards=null;
      resetFullHeader();
      cashAmount.textContent="— IGM";rewardsAmount.textContent="—";
      return;
    }
    if(balancePlayerId!==user.id){
      balancePlayerId=user.id;lastCash=null;lastRewards=null;
      resetFullHeader();
      cashAmount.textContent="— IGM";rewardsAmount.textContent="—";
    }
    await auth.ready;
    if(ticket!==cashRequest||auth.getUser()?.id!==user.id)return;
    const preloaded=startup?auth.getStartupData():null;
    if(fullHeader){
      if(preloaded?.eggSummary)window.dispatchEvent(new CustomEvent("vhouse:egg-summary",{detail:{playerId:user.id,summary:preloaded.eggSummary}}));
      else void readEggSummary().catch(error=>console.error("Egg count:",error));
      void refreshLifetime(user,ticket,preloaded?.lifetimeEarnings);
    }
    try{
      const client=auth.getClient();
      const account=preloaded?.account?{data:preloaded.account,error:null}:await client.from("vhouse_accounts")
        .select("igm_balance,reward_bags_total")
        .eq("id",user.id).maybeSingle();
      if(account.error)throw account.error;
      if(ticket!==cashRequest||auth.getUser()?.id!==user.id)return;
      if(!preloaded?.account&&account.data){
        const cached=auth.getStartupData();
        if(cached?.account)auth.updateStartupData({account:{...cached.account,...account.data}});
      }
      const cash=Number(account.data?.igm_balance??0);
      if(!Number.isFinite(cash))throw Error("Invalid VCard Cash balance.");
      cashAmount.textContent=numberText(cash)+" IGM";
      const earned=Number(account.data?.reward_bags_total??0);
      rewardsAmount.textContent=numberText(earned);
      if(lastCash!==null&&cash>lastCash)showGain(accountBox,cash-lastCash,"IGM");
      if(lastRewards!==null&&earned>lastRewards)showGain(rewardsBox,earned-lastRewards,"");
      lastCash=cash;lastRewards=earned;
    }catch(error){
      if(ticket!==cashRequest||auth?.getUser?.()?.id!==user.id)return;
      console.error("VHouse player rewards:",error);
    }
  }
  let lastLoginPlayerId;
  function updateLogin(){
    const identity=window.VHouseAuth?.getLoginIdentity?.()||"";
    loginLabel.textContent=identity?'Logged in as "'+identity+'"':"";
    loginLabel.hidden=!identity;
    const id=window.VHouseAuth?.getUser?.()?.id||null;
    if(id!==lastLoginPlayerId){lastLoginPlayerId=id;void refreshCash({startup:true});}
  }
  function update(){
    const card=store?.getActive?.()||null;
    const state=store?.getActiveStatus?.()||{status:"AVAILABLE"};
    const locked=state.status!=="AVAILABLE";
    const ready=state.status==="RESULTS_READY";
    const raid=state.activity==="RAID";
    host.classList.toggle("is-locked",locked);
    host.classList.toggle("results-ready",ready);
    status.hidden=!locked;
    status.textContent=ready?"RESULTS":raid?"ON RAID":"LOCKED";
    const paint=card=>{
    if(card&&typeof card.image==="string"&&
      /^(https?:\/\/|blob:|data:image\/(?:svg\+xml|jpeg|png|webp|gif))/i.test(card.image)){
      art.src=card.image;
      host.classList.add("has-vcard");
    }else{
      art.removeAttribute("src");host.classList.remove("has-vcard");
    }
    host.setAttribute("aria-label",card?
      "Active VCard: "+card.name+(locked?", "+(ready?"results ready":raid?"on Raid":"on Journey"):""):
      "Player VCard placeholder");
    selected.textContent=card?String(card.name||"VCard"):"NO VCARD ASSIGNED";
    };
    if(window.VHouseNFTVisuals)window.VHouseNFTVisuals.bind(host,card,paint);else paint(card);
    details.textContent=!card?"Assign a VCard from Mint, Load, or Closet."
      :state.status==="ON_JOURNEY"?"ON JOURNEY · STAGE "+(state.stageId??"—")
      :state.status==="ON_RAID"?"ON RAID"
      :ready?"RESULTS READY · "+(raid?"RAID":"JOURNEY")+" RECEIPT"
      :"AVAILABLE";
    if(card?.external)details.textContent+=" · LOADED NFT";
    const bonusAtk=Number(card?.amalieBonusAtk)||0;
    const bonusDef=Number(card?.amalieBonusDef)||0;
    amalie.hidden=!(bonusAtk>0||bonusDef>0);
    amalie.textContent=amalie.hidden?"":"AMALIE BONUS · +"+
      numberText(bonusAtk)+" ATK / +"+numberText(bonusDef)+" DEF";
    const lockedCards=store?.getLockedCards?.()||[];
    journey.replaceChildren();
    if(lockedCards.length){
      const heading=document.createElement("strong");
      heading.textContent="BUSY VCARDS";journey.append(heading);
      for(const entry of lockedCards){
        const row=document.createElement("div");
        const known=store?.getCards?.().find(c=>c.id===entry.cardId);
        const suffix=" · "+
          (entry.status==="RESULTS_READY"?"RESULTS READY · "+(entry.activity==="RAID"?"RAID":"JOURNEY"):
            entry.status==="ON_RAID"?"ON RAID":"ON JOURNEY");
        const paint=visual=>{row.textContent=(visual?.name||entry.cardId)+suffix;};
        if(window.VHouseNFTVisuals)window.VHouseNFTVisuals.bind(row,known,paint);else paint(known);
        journey.append(row);
      }
    }
    goJourney.textContent=ready?"VIEW RECEIPT":"JOURNEY";
    goJourney.onclick=()=>{location.href=ready&&raid?"./RaidBoss.html":"./index.html?journey=1";};
  }
  trigger.addEventListener("click",()=>{
    panel.hidden=!panel.hidden;
    trigger.setAttribute("aria-expanded",String(!panel.hidden));
    if(!panel.hidden)update();
  });
  document.addEventListener("pointerdown",event=>{
    if(!host.contains(event.target)){panel.hidden=true;trigger.setAttribute("aria-expanded","false");}
  });
  document.addEventListener("keydown",event=>{
    if(event.key==="Escape"){panel.hidden=true;trigger.setAttribute("aria-expanded","false");}
  });
  store?.subscribe(update);
  window.VHouseAuth?.subscribe(updateLogin);
  if(showCash){
    window.addEventListener("vhouse:cash-updated",event=>{void refreshCash({startup:event.detail?.useGameData===true});});
    window.addEventListener("pageshow",event=>{if(event.persisted)void refreshCash({startup:true});});
  }
  window.VHouseAuth?.ready.then(updateLogin).catch(e=>console.warn("Placeholder login unavailable:",e));
  updateLogin();update();
}
function init(){
  document.querySelectorAll("[data-vhouse-player]").forEach(mount);
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});
else init();
window.VHousePlayer={mount,showGain,readEggSummary};
})();