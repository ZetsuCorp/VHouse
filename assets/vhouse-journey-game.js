/* Shared Journey framework: standalone page and embedded VHouse container.
   The HTML/CSS remain in JourneyMissions.html. No iframe or localStorage. */
(function(){
"use strict";
function init(root=document,options={}){
  if(root.__vhouseJourneyInstance)return root.__vhouseJourneyInstance;
"use strict";

const $=id=>root.getElementById(id);
// USE ITEMS sits below the embedded Journey frame, outside its shadow root.
const itemControl=id=>$(id)||document.getElementById(id);

/*
  STANDALONE JOURNEY DESIGN FRAMEWORK

  Optional VHouse integration:
    VHouseJourneyData
    VHouseCardStore
    VHouseJourneyInventory
    VHouseJourneyStore
    VHouseJourneyRewardForEncounter

  No localStorage.
*/

/* Default encounter letters are placeholders; each Journey rolls fresh letters. */
const DEFAULT_STAGE_DATA=[
  {
    description:"Scout the nearby paths and gather your first supplies.",
    encounters:[["HUNT","R"],["HUNT","P"]]
  },
  {
    description:"Search farther out, then defend the supplies you collect.",
    encounters:[["HUNT","R"],["HUNT","P"],["FIGHT","S"]]
  },
  {
    description:"Explore new ground and face the first extended patrol.",
    encounters:[["HUNT","R"],["HUNT","P"],["HUNT","S"],["FIGHT","R"]]
  },
  {
    description:"Collect supplies while pushing through two hostile encounters.",
    encounters:[["HUNT","R"],["HUNT","P"],["HUNT","S"],["FIGHT","R"],["FIGHT","P"]]
  },
  {
    description:"Cross the contested route and survive three fights.",
    encounters:[["HUNT","R"],["HUNT","P"],["HUNT","S"],["FIGHT","R"],["FIGHT","P"],["FIGHT","S"]]
  },
  {
    description:"Take the longer route to recover supplies through guarded territory.",
    encounters:[["HUNT","R"],["HUNT","P"],["HUNT","S"],["HUNT","R"],["FIGHT","P"],["FIGHT","S"],["FIGHT","R"]]
  },
  {
    description:"Press deeper into the region and hold your ground.",
    encounters:[["HUNT","R"],["HUNT","P"],["HUNT","S"],["HUNT","R"],["FIGHT","P"],["FIGHT","S"],["FIGHT","R"],["FIGHT","P"]]
  },
  {
    description:"Prepare for the final approach through repeated hunts and fights.",
    encounters:[["HUNT","R"],["HUNT","P"],["HUNT","S"],["HUNT","R"],["HUNT","P"],["FIGHT","S"],["FIGHT","R"],["FIGHT","P"],["FIGHT","S"]]
  },
  {
    description:"Complete the final approach and clear the route ahead.",
    encounters:[["HUNT","R"],["HUNT","P"],["HUNT","S"],["HUNT","R"],["HUNT","P"],["FIGHT","S"],["FIGHT","R"],["FIGHT","P"],["FIGHT","S"],["FIGHT","R"]]
  },
  {
    description:"Complete ten encounters, then face the TOTEM BOSS in encounter eleven.",
    encounters:[["HUNT","R"],["HUNT","P"],["HUNT","S"],["HUNT","R"],["HUNT","P"],["FIGHT","S"],["FIGHT","R"],["FIGHT","P"],["FIGHT","S"],["FIGHT","R"],["TOTEM BOSS","S"]]
  }
];

const DEFAULT_CONFIG={
  stageCount:10,
  sceneImage:"assets/VCrad Town.png",
  demoInventory:{LUCK:1},
  stages:DEFAULT_STAGE_DATA.map((definition,index)=>{
    const stageId=index+1;
    // One bag opportunity per encounter. Sets add eligible rewards,
    // not extra automatic rewards to every successful encounter.
    const rewardSet=stageId<=2?["IGM","SCRAP"]
      :stageId<=6?["IGM","SCRAP","AWT"]
      :["IGM","SCRAP","AWT","SOL"];
    const encounters=definition.encounters.map(([type,letter],encounterIndex)=>{
      const asset=rewardSet[encounterIndex%rewardSet.length];
      const reward=asset==="IGM"
        ?{item:"IGM",quantity:100,batches:1}
        :asset==="SCRAP"
          ?{item:"SCRAP",quantity:1,batches:1}
          :{item:"CRYPTO",quantity:1,batches:1,token:asset};
      return {type,letter,reward};
    });
    return {
      id:index+1,
      description:definition.description,
      durationSeconds:(index+1)*30,
      hunts:encounters.filter(entry=>entry.type==="HUNT").length,
      fights:encounters.filter(entry=>entry.type==="FIGHT").length,
      bosses:encounters.filter(entry=>entry.type==="TOTEM BOSS").length,
      rewardTypes:[...new Set(encounters.map(entry=>entry.reward.item))],
      rewardTokens:[...new Set(encounters.map(entry=>entry.reward.token).filter(Boolean))],
      encounters
    };
  })
};
const config=window.VHouseJourneyData||DEFAULT_CONFIG;
// Display names are value categories; bag denominations belong in the Shop.
const REWARD_LABELS={
  IGM:"VCARD CASH",SCRAP:"LP TOKENS",CRYPTO:"CRYPTO",
  AWT:"CRYPTO",SOL:"CRYPTO"
};
const REWARD_BAG_LABELS={
  IGM:"IGM BAG",SCRAP:"SCRAP",CRYPTO:"CRYPTO BAG",
  AWT:"CRYPTO BAG",SOL:"CRYPTO BAG"
};
const rewardLabel=item=>REWARD_LABELS[item]||String(item||"");
const rewardPlural=(item,count)=>{
  const singular=REWARD_BAG_LABELS[item]||String(item||"");
  return count===1?singular:singular+"S";
};
const rewardBatches=reward=>Math.max(0,Math.floor(Number(reward?.batches)||0));

const stages=[...(config.stages||[])]
  .filter(stage=>stage.enabled!==false)
  .sort((a,b)=>a.id-b.id);

const stageById=id=>
  stages.find(stage=>stage.id===Number(id));

const LETTERS=["R","P","S"];

/* DEMO VCARD */

const DEMO_CARD={
  id:"demo-vcard",
  name:"DEMO VCARD",
  team:"R",
  level:1,
  atk:100,
  def:100,
  speed:1,
  image:"",
  description:"Journey Adventurer"
};

function activeCard(){
  const stored=findCard(state.selectedCardId);
  if(!stored)return DEMO_CARD;
  const team=String(stored.team||"").toUpperCase();
  return {
    ...stored,
    team:({STONE:"R",WIND:"P",BLADE:"S"}[team]||team)
  };
}

/* QUANTITY CALCULATION */

function wholeQuantity(value){
  const number=Number(value);

  return Number.isFinite(number)
    ?Math.max(0,Math.floor(number))
    :0;
}

/* STATE */

function initialState(){
  return {
    mission:null,
    missions:{},
    selectedCardId:null,
    receipts:[],
    events:[],
    demoInventory:{
      ...(config.demoInventory||{LUCK:0})
    }
  };
}

const restored=window.VHouseJourneyStore?.load?.();

const state=restored&&typeof restored==="object"
  ?{...initialState(),...restored}
  :initialState();

state.receipts||=[];
state.events||=[];
state.demoInventory||={
  ...(config.demoInventory||{LUCK:0})
};

state.missions||={};
if(state.mission?.card?.id&&!state.missions[String(state.mission.card.id)])
  state.missions[String(state.mission.card.id)]=state.mission;
const availableCards=()=>window.VHouseCardStore?.getCards?.()||[DEMO_CARD];
const findCard=id=>availableCards().find(card=>String(card.id)===String(id));
function chooseCard(id){
  const key=String(id||"");
  if(!key||(!findCard(key)&&!state.missions[key]))return false;
  state.selectedCardId=key;
  state.mission=state.missions[key]||null;
  return true;
}
const requestedCardId=options.cardId||new URLSearchParams(location.search).get("cardId");
if(!chooseCard(requestedCardId||window.VHouseCardStore?.getActiveId?.()))
  chooseCard(availableCards()[0]?.id);
function selectCard(id){
  if(!chooseCard(id))return false;
  if(state.mission){
    settleJourney();
    if(state.mission.status==="running")renderTravel();
    else if(state.mission.status==="ready")renderComplete();
    else renderSetup();
  }else renderSetup();
  return true;
}
function cardPicker(){
  let picker=$("journeyVCardSelect");
  if(!picker){
    picker=document.createElement("select");
    picker.id="journeyVCardSelect";
    picker.setAttribute("aria-label","Choose VCard");
    picker.style.cssText="display:block;width:100%;margin:5px 0;padding:6px;background:#21162c;color:#ffe1a5;border:1px solid #bc9357;border-radius:5px";
    $("playerInfo").after(picker);
    picker.addEventListener("change",()=>{
      if(!chooseCard(picker.value))return;
      if(state.mission?.status==="running")settleJourney();
      renderSetup();
    });
  }
  picker.replaceChildren();
  for(const card of availableCards()){
    const option=document.createElement("option");
    option.value=String(card.id);
    const mission=state.missions[String(card.id)];
    const onJourney=mission?.status==="running";
    option.textContent=(onJourney?"● ":"")+(card.name||"VCARD")+
      (onJourney?" · ON JOURNEY":
       mission?.status==="ready"?" · RESULTS READY":"");
    if(onJourney)option.style.color="#f0c465";
    picker.append(option);
  }
  if(!findCard(state.selectedCardId))chooseCard(availableCards()[0]?.id);
  picker.value=state.selectedCardId;
}
let selectedStage=stages[0]?.id??null;
let currentScreen="setup";

function save(){
  // Persist Journey progress through the signed-in player's VHouse store.
  // Standalone framework mode has no persistent remote store.
  if(state.mission?.card?.id)state.missions[String(state.mission.card.id)]=state.mission;
  return window.VHouseJourneyStore?.save?.(structuredClone(state));
}

function emit(name,detail){
  window.dispatchEvent(
    new CustomEvent("vhouse:"+name,{detail})
  );
}

/*
  INVENTORY -> LUCK STAT

  LUCK is one item type.

  Quantity held produces the LUCK stat.
  Each point supplies one additional coin flip
  after a lost first round or failed retry.
*/

function itemQuantity(name){
  return wholeQuantity(window.VHouseJourneyInventory?.getQuantity?.(name)||0);
}
function luckStat(){
  return Math.min(5,itemQuantity("Lucky Charm"));
}
function renderUseItems(){
  const boots=itemControl("useSwiftBoots"),ticket=itemControl("useStageTicket");
  if(!boots||!ticket)return;
  const mission=state.mission;
  const locked=mission&&["running","ready"].includes(mission.status);
  const bootsOwned=itemQuantity("Swift Boots"),ticketsOwned=itemQuantity("Stage Ticket");
  itemControl("bootsOwned").textContent=String(bootsOwned);
  itemControl("ticketOwned").textContent=String(ticketsOwned);
  boots.disabled=!!locked||bootsOwned<1||startingJourney;
  ticket.disabled=!!locked||ticketsOwned<1||startingJourney;
  ticket.title=ticket.disabled&&ticketsOwned<1?"No Stage Tickets available":"Use 1 Stage Ticket for this entry";
  if(boots.disabled)boots.checked=false;
  if(ticket.disabled)ticket.checked=false;
}
let startingJourney=false;
let pendingEntryPayment=null;
function journeyPaymentStatus(message){
  const host=$("setupStatus");
  if(!host)return;
  host.replaceChildren();
  host.append(document.createTextNode(message));
  const signature=pendingEntryPayment?.signature;
  if(signature&&/^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(signature)){
    const link=document.createElement("a");
    link.href="https://solscan.io/tx/"+encodeURIComponent(signature);
    link.target="_blank";
    link.rel="noopener noreferrer";
    link.textContent="VIEW TRANSACTION ON SOLSCAN";
    link.style.cssText="display:inline-block;margin-left:8px;color:#f5d59a;text-decoration:underline;font-weight:700";
    host.append(document.createTextNode(" · "),link);
  }
}
const JOURNEY_STAGE_CENTS=[15,15,25,45,55,65,75,75,95,100];
const JOURNEY_DEVELOPMENT_CENTS=25;
const journeyTotalCents=id=>JOURNEY_STAGE_CENTS[Number(id)-1]+2*JOURNEY_DEVELOPMENT_CENTS;
const journeyStagePrice=id=>"$"+(journeyTotalCents(id)/100).toFixed(2);
const journeyEstimateLamports=(id,price)=>2*Math.ceil(JOURNEY_DEVELOPMENT_CENTS*1e7/price)+Math.ceil(JOURNEY_STAGE_CENTS[Number(id)-1]*1e7/price);
const journeyBreakdown=id=>"VCard $0.25 · VHouse Bank $0.25 · Stage service $"+(JOURNEY_STAGE_CENTS[Number(id)-1]/100).toFixed(2);
let journeyDisplaySolPrice=null,journeyDisplayPricePending=null;
const journeySolText=lamports=>Number.isSafeInteger(lamports)&&lamports>0?(lamports/1e9).toFixed(9).replace(/0+$/,"").replace(/\.$/,"")+" SOL":"— SOL";
function paintJourneyEntryPrice(stageId,lamports){
  const button=$("startButton");
  button.textContent="DEVELOP VCARD & START JOURNEY · "+journeySolText(lamports);
  const usd=document.createElement("small");
  usd.style.cssText="display:block;font-size:.72em;font-weight:normal";
  usd.textContent="≈ "+journeyStagePrice(stageId)+" USD";
  usd.title=journeyBreakdown(stageId);
  button.append(usd);
}
function refreshJourneyPriceLabel(){
  const mission=state.mission,stage=stageById(selectedStage);
  if(currentScreen!=="setup"||startingJourney||mission&&["running","ready"].includes(mission.status)||itemControl("useStageTicket")?.checked||!validStage(stage))return;
  paintJourneyEntryPrice(stage.id,journeyDisplaySolPrice?journeyEstimateLamports(stage.id,journeyDisplaySolPrice):null);
}
function loadJourneyDisplayPrice(){
  if(journeyDisplaySolPrice||journeyDisplayPricePending)return;
  const api=window.VHouseMarketData;
  if(!api)return;
  const cached=api.create({sessionCache:true}).displayPrice(api.assets.find(a=>a.native));
  if(Number.isFinite(cached)&&cached>0){journeyDisplaySolPrice=cached;refreshJourneyPriceLabel();return;}
  journeyDisplayPricePending=api.solPrice().then(price=>{
    if(Number.isFinite(price)&&price>0){journeyDisplaySolPrice=price;refreshJourneyPriceLabel();}
  }).catch(error=>console.warn("Journey price display:",error)).finally(()=>{journeyDisplayPricePending=null;});
}
const JOURNEY_BANK="B7kCUVJs6XjKKgXhnMHutvyRKteqMo7zzyYsVvCUMDLL";
const JOURNEY_TREASURY="CT1fjjJMaNb2jgwH7rnuyiLcASmtmdRzSw7tQv8VXaRK";
const JOURNEY_MEMO_PROGRAM="MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr";
const managedPending=new Set();
window.addEventListener("vhouse:journey-inventory-refreshed",()=>{
  if(currentScreen==="setup")renderStageInfo();
});

/*
  STAGE ENCOUNTER DATA

  Each encounter uses an R, P, or S letter.
  Fresh letters are independently generated
  when a new Journey starts.
*/

function encounterPlan(stage){
  return Array.isArray(stage?.encounters)
    ?stage.encounters
    :[];
}

function validStage(stage){

  if(!stage||
     !(Number(stage.durationSeconds)>0)){
    return false;
  }

  const encounters=encounterPlan(stage);

  if(!encounters.length)return false;

  if(encounters.some(entry=>
    !["HUNT","FIGHT","TOTEM BOSS"].includes(entry.type)||
    !LETTERS.includes(entry.letter)
  )){
    return false;
  }

  const hunts=encounters
    .filter(entry=>entry.type==="HUNT")
    .length;

  const fights=encounters
    .filter(entry=>entry.type==="FIGHT")
    .length;

  const bosses=encounters
    .filter(entry=>entry.type==="TOTEM BOSS")
    .length;

  return (
    hunts===Number(stage.hunts||0)&&
    fights===Number(stage.fights||0)&&
    bosses===Number(stage.bosses||0)
  );
}

/* SCREEN CONTROL */

function setScreen(screen){

  currentScreen=screen;
  const itemsMenu=document.getElementById("journeyUseItems");
  if(itemsMenu){
    itemsMenu.hidden=screen!=="setup";
    if(screen!=="setup")itemsMenu.open=false;
  }

  for(const name of [
    "setup","travel","complete","away"
  ]){
    $(name+"Screen").hidden=name!==screen;
  }

  $("gameContent").scrollTop=0;
}

/* BACKGROUND */

function background(stageId){

  // The start screen stays at home; the running Journey uses its stage scene.
  const home=config.sceneImage||"assets/VCrad Town.png";
  const id=Number(stageId);
  const journey=id>=1&&id<=3
    ?"assets/Vhouse Journeypath.png"
    :id>=4&&id<=6
      ?"assets/Vhouse Journeypath2.png"
      :id>=7&&id<=10
        ?"assets/Vhouse Journeypath3.png"
        :home;

  for(const [world,url] of [
    ["setupWorld",home],
    ["travelWorld",journey]
  ]){
    if(typeof url!=="string"||
       !/^(assets\/|https?:\/\/)/i.test(url))continue;
    const safe=url.replace(/["\\]/g,"");
    $(world).style.setProperty(
      "--scene-image",
      'url("'+safe+'")'
    );
  }
}

/* VCARD DISPLAY */

function renderCard(host,card){

  card=window.VHouseScrapStats?.apply?.(card)||card;
  if(window.VHouseVCard?.render){
    window.VHouseVCard.render(host,card);
    return;
  }

  host.classList.add("vhouse-vcard-host");

  if(!host.querySelector(".vcard")){

    host.innerHTML=`
      <div class="vcard">
        <div class="vcard-inner">

          <header class="card-header">
            <h2 class="card-name"></h2>
          </header>

          <div class="card-art">
            <img alt="VCard artwork">
          </div>

          <div class="card-info"></div>
          <div class="card-description"></div>

          <div class="card-stats">

            <div class="stat">
              <span class="stat-label">ATK</span>
              <span class="stat-value"
                    data-stat="atk"></span>
            </div>

            <div class="stat">
              <span class="stat-label">DEF</span>
              <span class="stat-value"
                    data-stat="def"></span>
            </div>

          </div>

          <div class="meta-bottom">
            <div class="meta-footer-text"></div>
            <div class="rarity"></div>
          </div>

        </div>
      </div>`;
  }

  const root=host.querySelector(".vcard");

  const colors={
    R:"#2d7bdc",
    P:"#1abf96",
    S:"#b16df4"
  };

  root.style.setProperty(
    "--accent",
    colors[card.team]||colors.R
  );

  root.querySelector(".card-name").textContent=
    card.name||"VCARD";

  root.querySelector(".card-info").textContent=
    "LEVEL "+(card.level??1);

  root.querySelector(".card-description").textContent=
    card.description||"";

  root.querySelector('[data-stat="atk"]').textContent=
    card.atk??100;

  root.querySelector('[data-stat="def"]').textContent=
    card.def??100;

  root.querySelector(".meta-footer-text").textContent=
    "VHOUSE";

  root.querySelector(".rarity").textContent=
    card.team||"R";

  const img=root.querySelector(".card-art img");

  if(
    typeof card.image==="string"&&
    /^(https?:\/\/|data:image\/|blob:)/i.test(card.image)
  ){

    img.src=card.image;

  }else{

    img.removeAttribute("src");

  }
}

/* STAGE SELECTION */

function renderJourneyAwayDots(){
  // Every pending Journey has its own dot; switching views never restarts it.
  const missions=Object.values(state.missions)
    .filter(mission=>mission?.card?.id&&
      ["running","ready"].includes(mission.status));
  const host=$("journeyAwayDots");
  host.replaceChildren();
  for(let i=0;i<Math.max(10,missions.length);i++){
    const mission=missions[i];
    const dot=document.createElement(mission?"button":"span");
    dot.className="journey-away-dot";
    if(mission){
      const cardId=String(mission.card.id);
      const name=mission.card.name||"VCARD";
      const selected=String(state.selectedCardId)===cardId;
      const ready=mission.status==="ready";
      dot.type="button";
      dot.classList.add("is-active");
      if(ready)dot.classList.add("is-ready");
      if(selected)dot.classList.add("is-selected");
      dot.setAttribute("aria-pressed",String(selected));
      dot.setAttribute("aria-label",name+(ready?" — results ready":" — on Journey")+
        (selected?" — selected":""));
      dot.title=name+(ready?" · RESULTS READY":" · ON JOURNEY");
      dot.addEventListener("click",()=>selectCard(cardId));
    }else{
      dot.setAttribute("aria-hidden","true");
    }
    host.append(dot);
  }
  $("journeyAwayCount").textContent=missions.length+" / 10+";
  $("journeyAwayIndicator").setAttribute(
    "aria-label",missions.length+" VCards on Journeys or awaiting results"
  );
}

function renderSetup(){

  setScreen("setup");

  cardPicker();
  renderJourneyAwayDots();
  const card=activeCard();

  renderCard($("setupVCard"),card);

  $("playerInfo").textContent=
    (card.name||"VCARD")+
    " · LEVEL "+(card.level??1)+
    " · "+(
      {
        R:"STONE",
        P:"WIND",
        S:"BLADE"
      }[card.team]||card.team
    );

  const select=$("stageSelect");

  select.replaceChildren();

  for(
    let id=1;
    id<=(config.stageCount||10);
    id++
  ){

    const stage=stageById(id);

    const option=document.createElement("option");

    option.value=id;

    option.textContent=
      "STAGE "+id+
      (validStage(stage)
        ?""
        :" — NOT CONFIGURED");

    option.disabled=!validStage(stage);

    select.append(option);
  }

  if(!validStage(stageById(selectedStage))){

    selectedStage=
      stages.find(validStage)?.id??null;

  }

  const pending=state.mission&&["running","ready"].includes(state.mission.status);
  select.disabled=!!pending;
  if(pending){
    select.value=state.mission.stageId;
  }else if(selectedStage!==null){
    select.value=selectedStage;
  }

  renderStageInfo();
}

function renderStageInfo(){

  const mission=state.mission;
  const pending=mission&&["running","ready"].includes(mission.status);
  const stage=stageById(pending?mission.stageId:selectedStage);

  $("setupHunts").textContent=
    stage?.hunts??"—";

  $("setupFights").textContent=
    stage?.fights??"—";

  $("setupTime").textContent=
    stage?.durationSeconds??"—";

  const host=$("possibleRewards");
  host.replaceChildren();

  // POSSIBLE REWARDS = the full stage reward pool, never filtered
  // by the selected VCard, letter matches, LUCK, or current win odds.
  const possible=new Map();
  for(const encounter of encounterPlan(stage)){
    const configured=encounter.reward??stage?.rewardsByType?.[encounter.type];
    const bags=Array.isArray(configured)?configured:[configured];
    for(const bag of bags){
      const item=typeof bag==="string"
        ?bag:(bag?.item||bag?.asset||bag?.type);
      const batches=typeof bag==="string"?1:Number(bag?.batches??1);
      if(!item||!Number.isInteger(batches)||batches<=0)continue;
      possible.set(item,(possible.get(item)||0)+batches);
    }
  }

  for(const [item,max] of possible){
    const chip=document.createElement("span");
    chip.className="reward-chip";

    const category=document.createElement("small");
    category.className="reward-category";
    category.textContent=rewardLabel(item);

    const amount=document.createElement("strong");
    amount.textContent="UP TO +"+max+" "+rewardPlural(item,max);

    chip.append(category,amount);
    host.append(chip);
  }

  if(!possible.size)host.textContent="NO REWARDS CONFIGURED";

  // Read-only reward odds, derived from the selected VCard and stage.
  // No controls or encounter letters are shown.
  let gauge=$("journeyRewardGauge");
  if(!gauge){
    gauge=document.createElement("div");
    gauge.id="journeyRewardGauge";
  }
  // Put the gauge in the unused space above the VCard, not the setup panel.
  if(gauge.parentElement!==$("setupWorld"))$("setupWorld").append(gauge);
  const chanceCard=pending?mission.card:activeCard();
  const chanceLuck=luckStat();
  let maxPossibleBags=0;
  let baseFlips=0;
  let matchedEncounters=0;
  for(const encounter of encounterPlan(stage)){
    const raw=encounter.reward??stage?.rewardsByType?.[encounter.type];
    const bags=Array.isArray(raw)?raw:[raw];
    const bagCount=bags.reduce((sum,bag)=>{
      if(!bag)return sum;
      const item=typeof bag==="string"?bag:(bag.item||bag.asset||bag.type);
      const count=typeof bag==="string"?1:Number(bag.batches??1);
      return item&&Number.isInteger(count)&&count>0?sum+count:sum;
    },0);
    if(!bagCount)continue;
    maxPossibleBags+=bagCount;
    // Lucky Charms are shared consumables, not reusable retries on every
    // encounter. Count their total available retries only once.
    if(chanceCard?.team===encounter.letter)matchedEncounters++;
    else baseFlips++;
  }

  gauge.hidden=!maxPossibleBags;
  if(maxPossibleBags){
    const lanternFlips=Math.min(itemQuantity("Hunt Lantern"),matchedEncounters);
    const totalFlips=baseFlips+lanternFlips+chanceLuck;
    const chance=Math.max(0,Math.min(100,100*(1-Math.pow(0.5,totalFlips))));
    gauge.style.cssText="position:absolute;top:8px;left:50%;transform:translateX(-50%);width:280px;max-width:calc(100% - 16px);z-index:3;padding:3px 7px;border:1px solid #d7ad61;border-radius:7px;background:linear-gradient(135deg,#311547e8,#1b102ae8);color:#f8d891;box-shadow:inset 0 0 12px #c28af31c;pointer-events:none;";
    gauge.replaceChildren();

    const header=document.createElement("div");
    header.style.cssText="display:flex;justify-content:space-between;align-items:center;gap:6px;font-size:9px;font-weight:800;line-height:1.1;";
    const maximum=document.createElement("span");
    maximum.style.cssText="color:#39f68e;text-shadow:0 0 5px #39f68e44;";
    maximum.textContent="UP TO +"+maxPossibleBags+" "+(maxPossibleBags===1?"BAG":"BAGS");
    const luckNote=document.createElement("span");
    luckNote.style.cssText="color:#cfb2ee;font-size:9px;";
    luckNote.textContent="LUCK "+chanceLuck+"/5";
    header.append(maximum,luckNote);

    const odds=document.createElement("div");
    odds.style.cssText="display:flex;justify-content:space-between;align-items:center;gap:6px;margin:1px 0;font-size:9px;line-height:1.1;";
    const chanceLabel=document.createElement("span");
    chanceLabel.style.cssText="color:#91f5b6;";
    chanceLabel.textContent="CHANCE OF AT LEAST 1 BAG";
    const percent=document.createElement("strong");
    percent.style.cssText="color:#39f68e;font-size:12px;font-variant-numeric:tabular-nums;text-shadow:0 0 5px #39f68e44;";
    percent.textContent=chance.toFixed(1)+"%";
    odds.append(chanceLabel,percent);

    const track=document.createElement("div");
    track.style.cssText="height:4px;border:1px solid #249354;border-radius:99px;overflow:hidden;background:#092419;";
    track.setAttribute("role","progressbar");
    track.setAttribute("aria-label","Chance of earning at least one reward bag");
    track.setAttribute("aria-valuenow",chance.toFixed(1));
    track.setAttribute("aria-valuemin","0");
    track.setAttribute("aria-valuemax","100");
    const fill=document.createElement("div");
    fill.style.cssText="height:100%;border-radius:99px;background:linear-gradient(90deg,#14532d 0%,#16a34a 50%,#4ade80 100%);";
    fill.style.width=chance.toFixed(2)+"%";
    track.append(fill);
    gauge.append(header,odds,track);
  }

  renderUseItems();
  $("setupDescription").textContent=
    validStage(stage)?String(stage.description||""):"";

  const store=window.VHouseCardStore;
  const assigned=findCard(state.selectedCardId);
  const locked=assigned&&store?.isLocked?.(assigned.id);
  $("setupStatus").textContent=pending
    ?(mission.status==="ready"
      ?"Results ready. View and confirm this VCard's receipt, or select another VCard."
      :"This VCard is on a Journey. View its progress, or select another VCard.")
    :locked
      ?"This VCard is unavailable for a new Journey."
      :(!assigned&&store)
        ?"Assign a VCard before starting."
        :"";
  if(pending)$("startButton").textContent=mission.status==="ready"?"VIEW RESULTS":"VIEW JOURNEY";
  else if(itemControl("useStageTicket")?.checked)$("startButton").textContent="START JOURNEY · STAGE TICKET";
  else if(validStage(stage)){
    paintJourneyEntryPrice(stage.id,journeyDisplaySolPrice?journeyEstimateLamports(stage.id,journeyDisplaySolPrice):null);
    loadJourneyDisplayPrice();
  }else $("startButton").textContent="DEVELOP VCARD & START JOURNEY";
  $("startButton").disabled=!pending&&(!validStage(stage)||!!locked||
    (!!store&&!assigned));
}

$("stageSelect").addEventListener("change",()=>{

  selectedStage=Number(
    $("stageSelect").value
  );

  renderStageInfo();
});

/*
  COIN FLIP

  This is the only random win/loss mechanic.
*/

function coinFlip(){
  return Math.random()<0.5;
}

/*
  ENCOUNTER RESOLUTION

  1. Compare VCard and encounter letters.
  2. MATCH: Stage wins first round.
     Initial coin flip is canceled.
  3. NO MATCH: initial coin flip.
  4. If VCard loses, use available LUCK retries.
  5. Stop on VCard win or exhausted retries.
  6. Record the final result.

  The Stage's automatic win does not cancel LUCK.
*/

function resolveEncounter(
  card,
  encounter,
  index,
  luck
){

  const matched=
    card.team===encounter.letter;

  let won=false;
  let firstRound;
  let flips=0;
  let retriesUsed=0;

  if(matched){

    // Stage wins first round automatically.
    // No initial coin flip.
    firstRound="STAGE WIN";

  }else{

    // Letters do not match.
    // First round uses a coin flip.
    flips++;

    won=coinFlip();

    firstRound=won
      ?"COIN WIN"
      :"COIN LOSS";
  }

  /*
    The number of LUCK held produces
    the number of retries available.
  */

  while(
    !won&&
    retriesUsed<wholeQuantity(luck)
  ){

    retriesUsed++;
    flips++;

    won=coinFlip();
  }

  const method=
    firstRound+
    (retriesUsed
      ?" · LUCK "+retriesUsed
      :"")+
    " → "+
    (won?"WIN":"LOSS");

  return {
    number:index+1,
    type:encounter.type,
    letter:encounter.letter,
    matched,
    firstRound,
    flips,
    retriesUsed,
    won,
    method,
    reward:null
  };
}

/*
  REWARD CALCULATION

  Rewards are provided by encounter/Stage data,
  not assigned by alternating reward types.

  The optional VHouse reward function can replace
  the framework's configured reward amounts.
*/

function rewardForEncounter(stage,encounter,result,index){
  const hook=window.VHouseJourneyRewardForEncounter;
  const raw=typeof hook==="function"
    ?hook(stage,encounter,result,index)
    :(encounter.reward??stage.rewardsByType?.[encounter.type]??null);

  const entries=Array.isArray(raw)?raw:[raw];
  return entries.map(entry=>{
    if(!entry)return null;
    if(typeof entry==="string")return {item:entry,quantity:1,batches:1};
    const item=entry.item||entry.asset||entry.type;
    const quantity=Number(entry.quantity??entry.amount??1);
    const batches=Number(entry.batches??1);
    if(typeof item!=="string"||!item||
       !Number.isFinite(quantity)||quantity<=0||
       !Number.isInteger(batches)||batches<=0)return null;
    return {item,quantity,batches,unit:entry.unit||null,token:entry.token||null};
  }).filter(Boolean);
}

function earnedBags(result){
  if(Array.isArray(result?.rewards))return result.rewards;
  return result?.reward?[result.reward]:[];
}

/* The same Phantom-signature payment approach as VCard mint.
   Its server verifier binds the three confirmed transfers to one VCard and Journey. */
async function payJourneyEntry(mission){
  const auth=window.VHouseAuth;
  const client=auth?.getClient?.();
  if(!client||!auth?.getUser?.())throw Error("SIGN_IN_REQUIRED");

  if(pendingEntryPayment){
    if(pendingEntryPayment.mission.id!==mission.id){
      throw Error("Complete the previous paid Journey entry before another payment.");
    }
  }else{
    if(!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(mission.card?.mint_address||""))throw Error("Selected VCard mint address unavailable.");
    const phantom=window.phantom?.solana||window.solana;
    if(!phantom?.isPhantom||!phantom?.signAndSendTransaction)
      throw Error("Connect Phantom to pay the Journey entry.");
    const connection=await phantom.connect();
    const address=connection?.publicKey?.toBase58?.()||phantom.publicKey?.toBase58?.();
    if(!address)throw Error("PHANTOM_WALLET_NOT_CONNECTED");
    const {data:account,error:linkedError}=await client.from("vhouse_accounts")
      .select("wallet_address").eq("id",auth.getUser().id).maybeSingle();
    if(linkedError||account?.wallet_address!==address)
      throw Error("Connect the Phantom wallet linked to your VHouse account.");

    const {Connection,PublicKey,Transaction,SystemProgram,TransactionInstruction}=
      await import("https://esm.sh/@solana/web3.js@1.99.0?bundle");
    const rpcEndpoints=[
      "https://solana-rpc.publicnode.com",
      "https://api.mainnet-beta.solana.com"
    ];
    let latest=null;
    for(const endpoint of rpcEndpoints){
      try{
        const rpc=new Connection(endpoint,"confirmed");
        latest=await rpc.getLatestBlockhash("confirmed");
        if(latest)break;
      }catch(error){console.warn("Journey blockhash lookup:",endpoint,error);}
    }
    if(!latest)throw Error("Solana RPC unavailable for Journey payment.");
    const {data:quote,error:quoteError}=await client.functions.invoke("vhouse-journey-entry-verify",{
      body:{action:"quote",missionId:mission.id,stageId:mission.stageId,cardId:String(mission.card.id),mintAddress:mission.card.mint_address}
    });
    if(quoteError||!quote||quote.error)throw Error(quote?.error||quoteError?.message||"JOURNEY_ENTRY_QUOTE_FAILED");
    if(quote.walletAddress!==address||quote.treasury!==JOURNEY_TREASURY||
       quote.usdCents!==journeyTotalCents(mission.stageId)||quote.bank!==JOURNEY_BANK||
       quote.cardId!==String(mission.card.id)||quote.mintAddress!==mission.card.mint_address||
       !Number.isSafeInteger(quote.developmentLamports)||quote.developmentLamports<=0||
       !Number.isSafeInteger(quote.serviceLamports)||quote.serviceLamports<=0||
       quote.lamports!==2*quote.developmentLamports+quote.serviceLamports||
       !Number.isSafeInteger(quote.lamports)||quote.lamports<=0||
       !Number.isSafeInteger(quote.expiresAt)||quote.expiresAt<=Date.now()||
       !/^[a-f0-9]{64}$/.test(quote.quoteToken||""))
      throw Error("JOURNEY_ENTRY_QUOTE_INVALID");
    const owner=new PublicKey(address);
    const tx=new Transaction();
    tx.add(
      SystemProgram.transfer({fromPubkey:owner,toPubkey:new PublicKey(quote.mintAddress),lamports:quote.developmentLamports}),
      SystemProgram.transfer({fromPubkey:owner,toPubkey:new PublicKey(JOURNEY_BANK),lamports:quote.developmentLamports}),
      SystemProgram.transfer({fromPubkey:owner,toPubkey:new PublicKey(JOURNEY_TREASURY),lamports:quote.serviceLamports})
    );
    tx.add(new TransactionInstruction({
      programId:new PublicKey(JOURNEY_MEMO_PROGRAM),
      keys:[],
      data:new TextEncoder().encode("VHOUSE:JOURNEY:"+mission.id+":"+mission.stageId+":"+quote.quoteToken)
    }));
    tx.feePayer=owner;
    tx.recentBlockhash=latest.blockhash;
    paintJourneyEntryPrice(mission.stageId,quote.lamports);
    $("setupStatus").textContent="Approve "+journeySolText(quote.lamports)+" (≈ "+journeyStagePrice(mission.stageId)+" USD) in Phantom. "+journeyBreakdown(mission.stageId)+". Solana network fees separate.";
    const receipt=await phantom.signAndSendTransaction(tx,{
      skipPreflight:false,preflightCommitment:"confirmed"
    });
    const signature=typeof receipt==="string"?receipt:receipt?.signature;
    if(!signature)throw Error("Phantom did not return the payment transaction.");
    pendingEntryPayment={mission:structuredClone(mission),signature,quote};
  }
  const signature=pendingEntryPayment.signature;
  journeyPaymentStatus("Verifying your Journey payment on Solana.");
  // A submitted payment is verified automatically. Never request another
  // Phantom approval and never make the player press START to check it.
  let unavailable=0;
  while(pendingEntryPayment?.signature===signature){
    try{
      const {data,error}=await client.functions.invoke("vhouse-journey-entry-verify",{
        body:{action:"verify",missionId:mission.id,stageId:mission.stageId,signature,
          cardId:pendingEntryPayment.quote.cardId,mintAddress:pendingEntryPayment.quote.mintAddress,
          developmentLamports:pendingEntryPayment.quote.developmentLamports,serviceLamports:pendingEntryPayment.quote.serviceLamports,
          lamports:pendingEntryPayment.quote.lamports,expiresAt:pendingEntryPayment.quote.expiresAt,
          quoteToken:pendingEntryPayment.quote.quoteToken}
      });
      if(error){
        let reason=error.message||"PAYMENT_VERIFICATION_FAILED";
        try{const detail=await error.context?.json?.();reason=detail?.error||reason;}catch{}
        throw Error(reason);
      }
      if(data?.verified===true){
        journeyPaymentStatus("Journey payment verified.");
        return signature;
      }
      if(data?.error!=="PAYMENT_CONFIRMATION_PENDING")
        throw Error(data?.error||"PAYMENT_VERIFICATION_FAILED");
      unavailable=0;
      journeyPaymentStatus("Payment submitted. Checking blockchain confirmation.");
    }catch(error){
      const message=error?.message||"PAYMENT_VERIFICATION_UNAVAILABLE";
      if(!["PAYMENT_VERIFICATION_UNAVAILABLE","SOLANA_RPC_UNAVAILABLE",
            "PAYMENT_LOOKUP_FAILED","PAYMENT_RECORD_FAILED","Failed to send a request to the Edge Function",
            "Failed to fetch","PAYMENT_CONFIRMATION_PENDING"].includes(message)){
        journeyPaymentStatus("Payment verification needs attention: "+message+".");
        throw error;
      }
      unavailable++;
      journeyPaymentStatus("Payment submitted. Blockchain verification is temporarily unavailable; checking automatically.");
    }
    await new Promise(resolve=>setTimeout(resolve,unavailable?Math.min(10000,1800+unavailable*1000):1800));
  }
  throw Error("Payment verification was interrupted.");
}

/* START JOURNEY */

async function startJourney(){

  const stage=stageById(selectedStage);
  const store=window.VHouseCardStore;
  const assigned=findCard(state.selectedCardId);
  if(store&&!assigned){
    $("setupStatus").textContent="Assign a VCard before starting a Journey.";
    return;
  }
  if(assigned&&store?.isLocked?.(assigned.id)){
    $("setupStatus").textContent="VCard locked on Journey. Choose another VCard in the Closet.";
    return;
  }

  if(!validStage(stage))return;

  if(
    state.mission&&
    state.mission.status!=="confirmed"
  ){
    return;
  }

  if(startingJourney)return;
  // Preserve the player's choice before inventory refresh re-renders USE ITEMS.
  const useBoots=!!itemControl("useSwiftBoots")?.checked;
  const useTicket=!!itemControl("useStageTicket")?.checked;
  startingJourney=true;
  $("startButton").disabled=true;
  const now=Date.now();

  const card={
    ...activeCard()
  };

  /*
    Generate the VCard's LUCK stat
    from the inventory item.
  */

  const auth=window.VHouseAuth;
  if(window.VHouseJourneyStore && auth){
    try{
      await window.VHouseJourneyInventory?.refresh?.();
    }catch(error){
      startingJourney=false;
      $("setupStatus").textContent="Inventory unavailable. Try again.";
      renderStageInfo();
      return;
    }
  }
  const luck=luckStat();
  card.luck=luck;

  if(pendingEntryPayment&&!useTicket&&
     (pendingEntryPayment.mission.stageId!==stage.id ||
      String(pendingEntryPayment.mission.card.id)!==String(card.id))){
    startingJourney=false;
    $("setupStatus").textContent="Complete the previous paid Journey entry using its original Stage and VCard.";
    $("startButton").disabled=false;
    return;
  }
  state.mission={
    id:"JR-"+now.toString(36).toUpperCase()+"-"+Math.random().toString(36).slice(2,8).toUpperCase(),
    stageId:stage.id,
    stage:{
      ...structuredClone(stage),
      encounters:encounterPlan(stage).map(encounter=>({
        ...encounter,
        letter:LETTERS[Math.floor(Math.random()*LETTERS.length)]
      }))
    },
    card,

    luck:{
      item:"LUCK",
      quantity:luck
    },

    startedAt:now,
    endsAt:now+stage.durationSeconds*1000,

    status:"running",
    results:[],
    rewards:null,
    totals:null
  };

  try{
    if(window.VHouseJourneyStore && auth?.getUser?.()){
      if(!useTicket){
        if(pendingEntryPayment)state.mission=structuredClone(pendingEntryPayment.mission);
        const signature=await payJourneyEntry(state.mission);
        state.mission.entryPaymentSignature=signature;
      }
      const {data,error}=await auth.getClient().rpc("vhouse_start_item_journey",{
        p_mission:state.mission,p_use_boots:useBoots,p_use_ticket:useTicket
      });
      if(error)throw error;
      state.mission=data;
      state.missions[String(card.id)]=data;
      pendingEntryPayment=null;
      window.dispatchEvent(new Event("vhouse:inventory-updated"));
    }else{
      await save();
    }
  }catch(error){
    delete state.missions[String(card.id)];
    state.mission=null;
    startingJourney=false;
    journeyPaymentStatus("Journey could not start: "+(error.message||"save failed"));
    $("startButton").disabled=!!pendingEntryPayment;
    return;
  }
  startingJourney=false;
  if(itemControl("useSwiftBoots"))itemControl("useSwiftBoots").checked=false;
  if(itemControl("useStageTicket"))itemControl("useStageTicket").checked=false;

  emit("journey-started",{
    missionId:state.mission.id,
    cardId:card.id,
    stageId:stage.id,
    luck
  });

  renderTravel();
}

/* JOURNEY RUNNING */

function renderTravel(){

  const mission=state.mission;
  background(mission?.stageId);

  if(!mission)return;

  setScreen("travel");

  renderCard(
    $("travelVCard"),
    mission.card
  );

  $("travelTitle").textContent=
    "STAGE "+mission.stageId+
    " · IN PROGRESS";

  $("travelDescription").textContent=
    (mission.stage.hunts||0)+" HUNTS · "+
    (mission.stage.fights||0)+" FIGHTS"+
    (mission.stage.bosses?" · "+mission.stage.bosses+" TOTEM BOSS":"");
  if(/^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(mission.entryPaymentSignature||"")){
    const link=document.createElement("a");
    link.href="https://solscan.io/tx/"+encodeURIComponent(mission.entryPaymentSignature);
    link.target="_blank";
    link.rel="noopener noreferrer";
    link.textContent=" · VIEW PAYMENT ON SOLSCAN";
    link.style.color="#ffe0a5";
    $("travelDescription").append(link);
  }

  const travelCard=$("travelVCard").parentElement;
  const missionSeconds=(mission.endsAt-mission.startedAt)/1000;
  const elapsedRatio=Math.min(1,Math.max(0,(Date.now()-mission.startedAt)/(mission.endsAt-mission.startedAt)));
  travelCard.style.animationDuration=missionSeconds+"s";
  travelCard.style.animationIterationCount="1";
  travelCard.style.animationDirection="normal";
  travelCard.style.animationFillMode="forwards";
  travelCard.style.animationDelay="-"+elapsedRatio*missionSeconds+"s";

  $("loadingEncounters").replaceChildren();

  for(
    const [index,encounter] of
    encounterPlan(mission.stage).entries()
  ){

    const item=document.createElement("div");

    item.className="loading-item";

    const title=document.createElement("span");

    title.textContent=encounter.type;

    const pending=document.createElement("strong");

    pending.textContent="•••";
    item.dataset.encounterIndex=String(index);
    item.append(title,pending);

    $("loadingEncounters").append(item);
  }

  updateTimer();
  renderEncounterProgress();
}

function renderEncounterProgress(){
  const results=state.mission?.results||[];
  for(const item of $("loadingEncounters").children){
    const result=results[Number(item.dataset.encounterIndex)];
    const value=item.querySelector("strong");
    if(!result){
      value.textContent="•••";
      item.classList.remove("encounter-win","encounter-loss");
      continue;
    }
    value.textContent=(result.won?"WIN":"LOSS")+
      ((result.itemsUsed||[]).length?" ✦":"");
    item.classList.toggle("encounter-win",!!result.won);
    item.classList.toggle("encounter-loss",!result.won);
  }
}

/* One server transaction resolves all due encounters and settles a completed
   Journey. The server keeps all coin flips, LUCK, item usage and rewards. */
const managedRetryAt=new Map();
async function advanceManagedEncounters(mission){
  if(managedPending.has(mission.id)||mission.status!=="running")return;
  const plan=encounterPlan(mission.stage);
  const total=Math.max(1,mission.endsAt-mission.startedAt);
  const due=Math.min(plan.length,Math.floor(
    Math.max(0,Math.min(total,Date.now()-mission.startedAt))/total*plan.length));
  const already=mission.results?.length||0;
  if(due<=already && Date.now()<mission.endsAt)return;
  if(Date.now()<(managedRetryAt.get(mission.id)||0))return;
  managedPending.add(mission.id);
  try{
    const auth=window.VHouseAuth;
    if(!auth?.getUser?.())return;
    const {data,error}=await auth.getClient().rpc("vhouse_advance_item_journey",{
      p_mission_id:mission.id
    });
    if(error)throw error;
    if(!data||typeof data!=="object")throw Error("Journey sync unavailable.");
    const previousCount=already;
    Object.assign(mission,data);
    managedRetryAt.delete(mission.id);
    if((mission.results?.length||0)>previousCount){
      window.dispatchEvent(new Event("vhouse:inventory-updated"));
      if(mission===state.mission&&currentScreen==="travel")renderEncounterProgress();
    }
    if(mission.status==="ready"){
      if(mission===state.mission&&currentScreen==="travel")renderComplete();
      emit("journey-completed",{missionId:mission.id,cardId:mission.card.id,
        stageId:mission.stageId,results:mission.results,rewards:mission.rewards,
        totals:mission.totals,at:mission.completedAt});
    }
  }catch(error){
    managedRetryAt.set(mission.id,Date.now()+1000);
    if(!/ENCOUNTER_NOT_DUE|JOURNEY_STILL_RUNNING/.test(String(error?.message||"")))
      console.error("Journey encounter sync:",error);
  }finally{
    managedPending.delete(mission.id);
  }
}
function advanceEncounters(mission=state.mission){
  if(!mission||mission.status!=="running")return;
  if(mission.itemEffects?.serverManaged){
    void advanceManagedEncounters(mission);
    return;
  }
  const plan=encounterPlan(mission.stage);
  const total=mission.endsAt-mission.startedAt;
  const elapsed=Math.max(0,Math.min(total,Date.now()-mission.startedAt));
  const due=Math.min(plan.length,Math.floor(elapsed/total*plan.length));
  mission.results||=[];
  let changed=false;
  while(mission.results.length<due){
    const index=mission.results.length;
    const encounter=plan[index];
    const result=resolveEncounter(mission.card,encounter,index,mission.luck.quantity);
    if(result.won)result.rewards=rewardForEncounter(mission.stage,encounter,result,index);
    mission.results.push(result);
    changed=true;
  }
  if(changed){
    save();
    if(mission===state.mission&&currentScreen==="travel")renderEncounterProgress();
  }
}

function updateTimer(){

  const mission=state.mission;

  if(
    !mission||
    mission.status!=="running"
  ){
    return;
  }

  const remaining=Math.max(
    0,
    mission.endsAt-Date.now()
  );

  const seconds=Math.ceil(
    remaining/1000
  );

  $("timer").textContent=
    String(
      Math.floor(seconds/60)
    ).padStart(2,"0")+
    ":"+
    String(seconds%60).padStart(2,"0");

  const total=
    mission.endsAt-mission.startedAt;

  const elapsed=
    Date.now()-mission.startedAt;

  $("progress").style.width=
    Math.min(
      100,
      Math.max(
        0,
        elapsed/total*100
      )
    )+"%";
}

/*
  JOURNEY RESULTS

  Encounters resolve throughout the countdown. Finalization uses only
  already-recorded outcomes and catches up any due encounters.
*/
function settleJourney(mission=state.mission){
  if(mission?.itemEffects?.serverManaged){
    void advanceManagedEncounters(mission);
    return false;
  }

  if(
    !mission||
    mission.status!=="running"||
    Date.now()<mission.endsAt
  ){
    return false;
  }

  advanceEncounters(mission);
  const stage=mission.stage;
  const plan=encounterPlan(stage);
  const results=mission.results||[];

  /*
    Apply configured rewards.
  */

  const rewards={},batches={},rewardTokens={};
  results.forEach(result=>{
    if(!result.won)return;
    for(const bag of earnedBags(result)){
      const item=bag.item;
      rewards[item]=Number(((rewards[item]||0)+Number(bag.quantity)).toFixed(8));
      batches[item]=(batches[item]||0)+rewardBatches(bag);
      if(item==="CRYPTO"&&bag.token){
        const token=bag.token;
        const record=rewardTokens[token]||{batches:0};
        record.batches+=rewardBatches(bag);
        rewardTokens[token]=record;
      }
    }
  });
  mission.rewardBatches=batches;
  mission.rewardTokens=rewardTokens;

  /*
    Record Stage totals.
  */

  const wins=results.filter(
    result=>result.won
  ).length;

  const losses=results.length-wins;

  const luckUsed=results.reduce(
    (sum,result)=>
      sum+result.retriesUsed,
    0
  );

  mission.results=results;

  mission.rewards=rewards;

  mission.totals={
    encounters:results.length,
    wins,
    losses,
    luckAvailable:mission.luck.quantity,
    luckUsed
  };

  mission.completedAt=Date.now();

  // IGM is credited only when the receipt is confirmed.
  // Do not create a second balance in Journey game state.

  mission.status="ready";

  /* Earned results and rewards are recorded before the receipt is confirmed. */

  const event={
    type:"journey.completed",
    missionId:mission.id,
    cardId:mission.card.id,
    stageId:mission.stageId,
    results,
    totals:mission.totals,
    rewards,
    rewardTokens,
    at:mission.completedAt
  };

  state.events.push(event);

  save();

  emit("journey-completed",event);

  return true;
}

function rewardTotal(mission){

  return Object.values(
    mission.rewards||{}
  ).reduce(
    (sum,amount)=>sum+amount,
    0
  );
}

/* COMPLETED JOURNEY */

function renderComplete(){

  const mission=state.mission;

  if(
    !mission||
    !["ready","confirmed"].includes(
      mission.status
    )
  ){
    return;
  }

  setScreen("complete");

  const confirmed=
    mission.status==="confirmed";

  renderCard(
    $("completeVCard"),
    mission.card
  );

  $("receiptStage").textContent=
    "STAGE "+mission.stageId;

  $("receiptEncounters").textContent=
    (mission.stage.hunts||0)+" HUNTS · "+
    (mission.stage.fights||0)+" FIGHTS";

  $("receiptWins").textContent=
    mission.totals.wins;

  $("receiptId").textContent=
    mission.id;

  /* REWARDS ON CARD BACK */

  const rewardHost=$("receiptRewards");

  rewardHost.replaceChildren();

  for(const asset of Object.keys(mission.rewardBatches||{})){

    const tile=document.createElement("div");

    tile.className="loot-value";

    const label=document.createElement("span");

    label.textContent=
      rewardLabel(asset);

    const amount=document.createElement("strong");

    const count=mission.rewardBatches?.[asset]||0;
    amount.textContent=count+" "+rewardPlural(asset,count);

    tile.append(label,amount);

    rewardHost.append(tile);
  }

  // The USD total includes only earned SCRAP and CRYPTO bags.
  // IGM stays separate because it has no assigned USD conversion.
  const scrapBags=Number(mission.rewardBatches?.SCRAP||0);
  const cryptoBags=Number(mission.rewardBatches?.CRYPTO||0);
  const totalCents=25*scrapBags+10*cryptoBags;
  $("receiptTotalEarned").textContent="$"+(totalCents/100).toFixed(2)+" USD";

  /*
    RESULTS CHART

    Existing layout is preserved.

    Each row shows:
    - Encounter
    - VCard/Stage letter comparison
    - First-round result
    - LUCK retries
    - Final result
    - Acquired reward
  */

  const rows=$("resultRows");

  rows.replaceChildren();

  for(const result of mission.results){

    const row=document.createElement("tr");

    const number=document.createElement("td");

    number.textContent=result.number;

    const type=document.createElement("td");

    type.textContent=result.type;

    const letters=document.createElement("td");

    letters.textContent=
      mission.card.team+
      " / "+
      result.letter;

    const outcome=document.createElement("td");

    const used=(result.itemsUsed||[]).map(item=>item.item+" ×"+item.quantity);
    outcome.textContent=result.method+(used.length?" · USED "+used.join(", "):"");

    outcome.className=
      result.won?"win":"loss";

    const acquired=document.createElement("td");

    const earned=earnedBags(result);
    acquired.textContent=earned.length
      ?earned.map(bag=>rewardBatches(bag)+" "+rewardLabel(bag.item)).join(" · ")
      :"—";

    if(earned.length){
      acquired.className="earned";
    }

    row.append(
      number,
      type,
      letters,
      outcome,
      acquired
    );

    rows.append(row);
  }

  $("resultSummary").textContent=
    (mission.itemEffects?.swiftBootsUsed?"SWIFT BOOTS ×1 · ":"")+
    (mission.itemEffects?.stageTicketUsed?"STAGE TICKET ×1 · ":"")+
    mission.totals.wins+
    " OF "+
    mission.totals.encounters+
    " ENCOUNTERS WON · "+
    Object.values(mission.rewardBatches||{}).reduce((a,b)=>a+b,0)+
    " REWARD BATCHES";

  $("resultState").textContent=
    confirmed
      ?"RECEIPT CONFIRMED · VCARD AVAILABLE"
      :"REWARDS ACQUIRED · CONFIRMATION REQUIRED";
  showScrapTransferNotice(mission.scrapTransferNotice||"",mission.scrapTransferSignature||"");

  // Always enable CONFIRM for a new unconfirmed receipt.
  $("confirmButton").disabled=confirmed;
  $("confirmButton").hidden=confirmed;

  $("confirmedStamp").hidden=!confirmed;

  $("newJourneyButton").hidden=!confirmed;

  /* ORIGINAL AUTOMATIC VCARD FLIP */

  $("cardFlip").classList.remove("flipped");

  requestAnimationFrame(()=>{

    requestAnimationFrame(()=>{

      $("cardFlip").classList.add("flipped");

    });

  });
}

/* All payouts share the existing Scrap receipt notice; no new overlay. */
function showScrapTransferNotice(message,signature){
  const notice=$("scrapTransferNotice");
  if(!notice)return;
  notice.replaceChildren();
  const mission=state.mission;
  const entries=[];
  if(message)entries.push({message,signature});
  for(const symbol of ["SOL","AWT"]){
    const payout=mission?.cryptoTransfers?.[symbol];
    if(payout?.message)entries.push(payout);
  }
  for(const entry of entries){
    const line=document.createElement("span");
    line.textContent=entry.message;
    if(entry.signature&&/^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(entry.signature)){
      const link=document.createElement("a");
      link.href="https://solscan.io/tx/"+encodeURIComponent(entry.signature);
      link.target="_blank";
      link.rel="noopener noreferrer";
      link.textContent="VIEW TRANSACTION ON SOLSCAN";
      line.append(document.createTextNode(" · "),link);
    }
    notice.append(line);
  }
  notice.hidden=!entries.length;
}

/* RECEIPT CONFIRMATION */

async function confirmReceipt(){
  const mission=state.mission;
  if(!mission||mission.status!=="ready")return;

  // CONFIRM is the payout event. Supabase credits IGM once when
  // this receipt changes from RESULTS_READY to CONFIRMED.
  $("confirmButton").disabled=true;
  // The transfer result appears in the existing receipt results panel.
  // A pending/failed transfer leaves the receipt ready for retry.
  if(Number(mission.rewardBatches?.SCRAP||0)>0){
    try{
      const client=window.VHouseAuth?.getClient?.();
      if(!client||!window.VHouseAuth?.getUser?.())throw Error("SIGN_IN_REQUIRED");
      const {data,error}=await client.functions.invoke("vhouse-scrap-transfer",{
        body:{missionId:String(mission.id)}
      });
      if(error){
        let reason=error.message||"SCRAP_TRANSFER_FAILED";
        try{const details=await error.context?.json?.();reason=details?.error||reason;}catch{}
        throw Error(reason);
      }
      if(data?.status!=="TRANSFERRED"){
        const transferNotice="SCRAP TRANSFER: "+(data?.status||"FAILED")+
          (data?.reason?" · "+data.reason:"");
        mission.scrapTransferNotice=transferNotice;
        mission.scrapTransferSignature=data?.signature||"";
        showScrapTransferNotice(transferNotice,mission.scrapTransferSignature);
        $("resultState").textContent=data?.status==="NOT ENOUGH"
          ?"NOT ENOUGH · SCRAP TRANSFER NOT SENT"
          :"SCRAP TRANSFER PENDING · TRY CONFIRM AGAIN";
        $("confirmButton").disabled=false;
        return;
      }
      mission.scrapTransferNotice="SCRAP TRANSFER: "+data.scrapTokens+" SCRAPS SENT";
      mission.scrapTransferSignature=data.signature||"";
      showScrapTransferNotice(mission.scrapTransferNotice,mission.scrapTransferSignature);
    }catch(error){
      $("resultState").textContent="SCRAP TRANSFER FAILED · TRY AGAIN";
      $("confirmButton").disabled=false;
      mission.scrapTransferNotice="SCRAP TRANSFER FAILED: "+(error?.message||"UNKNOWN ERROR");
      mission.scrapTransferSignature="";
      showScrapTransferNotice(mission.scrapTransferNotice,"");
      return;
    }
  }

  // Same CONFIRM payout lifecycle as Scraps. The server verifies each
  // earned bag and its SOL/AWT assignment from the Journey record.
  const owedCrypto=["SOL","AWT"].filter(symbol=>
    (mission.results||[]).some(result=>result.won&&
      (result.rewards||[]).some(bag=>
        bag?.item==="CRYPTO"&&bag?.token===symbol&&Number(bag.batches??1)>0
      )
    )
  );
  mission.cryptoTransfers||={};
  for(const symbol of owedCrypto){
    try{
      const client=window.VHouseAuth?.getClient?.();
      if(!client||!window.VHouseAuth?.getUser?.())throw Error("SIGN_IN_REQUIRED");
      const {data,error}=await client.functions.invoke("vhouse-crypto-transfer",{
        body:{missionId:String(mission.id),token:symbol}
      });
      if(error){
        let reason=error.message||"CRYPTO_TRANSFER_FAILED";
        try{const details=await error.context?.json?.();reason=details?.error||reason;}catch{}
        throw Error(reason);
      }
      const signature=data?.signature||"";
      const payout={
        signature,
        message:symbol+" TRANSFER: "+(data?.status==="TRANSFERRED"
          ?data.tokenAmount+" "+symbol+" SENT"
          :(data?.status||"FAILED")+(data?.reason?" · "+data.reason:""))
      };
      mission.cryptoTransfers[symbol]=payout;
      showScrapTransferNotice(mission.scrapTransferNotice||"",mission.scrapTransferSignature||"");
      if(data?.status!=="TRANSFERRED"){
        $("resultState").textContent=symbol+" TRANSFER "+
          (data?.status==="NOT ENOUGH"?"NOT SENT":"PENDING · TRY CONFIRM AGAIN");
        $("confirmButton").disabled=false;
        return;
      }
    }catch(error){
      mission.cryptoTransfers[symbol]={
        message:symbol+" TRANSFER FAILED: "+(error?.message||"UNKNOWN ERROR"),signature:""
      };
      showScrapTransferNotice(mission.scrapTransferNotice||"",mission.scrapTransferSignature||"");
      $("resultState").textContent=symbol+" TRANSFER FAILED · TRY AGAIN";
      $("confirmButton").disabled=false;
      return;
    }
  }

  const previousReceipts=state.receipts.slice();
  const previousEvents=state.events.slice();
  mission.status="confirmed";
  mission.confirmedAt=Date.now();
  const event={
    type:"journey.receipt.confirmed",
    missionId:mission.id,
    cardId:mission.card.id,
    stageId:mission.stageId,
    at:mission.confirmedAt
  };
  if(!state.receipts.some(receipt=>receipt.id===mission.id))
    state.receipts.push(structuredClone(mission));
  state.events.push(event);

  try{
    if(mission.itemEffects?.serverManaged){
      const confirmed=await window.VHouseJourneyStore.confirmManaged(mission.id);
      Object.assign(mission,confirmed);
    }else{
      await save();
    }
  }
  catch(error){
    mission.status="ready";
    mission.confirmedAt=null;
    state.receipts=previousReceipts;
    state.events=previousEvents;
    $("resultState").textContent="CONFIRMATION FAILED · TRY AGAIN";
    $("confirmButton").disabled=false;
    return;
  }

  window.dispatchEvent(new Event("vhouse:cash-updated"));
  if(mission.scrapTransferSignature){
    window.dispatchEvent(new Event("vhouse:scrap-transfer-confirmed"));
  }
  emit("journey-confirmed",event);
  // Keep the actual transaction receipt visible for its Solscan view.
  if(mission.scrapTransferSignature||
     Object.values(mission.cryptoTransfers||{}).some(payout=>payout.signature)){
    renderComplete();
  }else{
    newJourney();
  }
}

/* NEW JOURNEY */

function newJourney(){

  if(
    state.mission?.status!=="confirmed"
  ){
    return;
  }

  state.mission=null;
  renderSetup();
}

/* LEAVE / RETURN */

function leaveJourney(){
  if(state.mission?.status!=="running")return;
  // Navigation does not interrupt the VCard's independent mission.
  renderSetup();
}

function returnJourney(){

  const mission=state.mission;

  if(!mission){

    renderSetup();

    return;
  }

  settleJourney();

  if(mission.status==="running"){

    renderTravel();

  }else{

    renderComplete();

  }
}

/* BUTTON EVENTS */

itemControl("useStageTicket")?.addEventListener("change",renderStageInfo);

/* Decorative Start Journey button animation; no Journey or payment state changes. */
{
  const button=$("startButton"),visual=button.closest(".journey-start-fx");
  if(visual){
    let animationTimer;
    button.addEventListener("click",()=>{
      clearTimeout(animationTimer);
      visual.classList.remove("is-energized");
      void visual.offsetWidth;
      visual.classList.add("is-energized");
      animationTimer=setTimeout(()=>visual.classList.remove("is-energized"),850);
    },{capture:true});
  }
}

$("startButton").onclick=()=>{
  const mission=state.mission;
  if(mission&&["running","ready"].includes(mission.status)){
    settleJourney();
    if(mission.status==="running")renderTravel();
    else renderComplete();
    return;
  }
  void startJourney();
};

$("leaveButton").onclick=leaveJourney;

$("returnButton").onclick=returnJourney;

$("confirmButton").onclick=confirmReceipt;

$("newJourneyButton").onclick=newJourney;
$("journeySelectionButton").onclick=renderSetup;

/* Keep every VCard's mission advancing independently of the displayed screen. */
setInterval(()=>{
  let completedAny=false;
  for(const mission of Object.values(state.missions)){
    if(mission?.status!=="running")continue;
    advanceEncounters(mission);
    if(Date.now()>=mission.endsAt){
      settleJourney(mission);
      completedAny=true;
    }
  }
  if(currentScreen==="travel"&&state.mission){
    if(state.mission.status==="ready")renderComplete();
    else if(state.mission.status==="running")updateTimer();
  }else if(currentScreen==="setup"&&completedAny){
    renderSetup();
  }
},200);

/* Repaint displayed VCards when verified player Scrap stats change. */
window.addEventListener("vhouse:scrap-stats-updated",()=>{
  if(currentScreen==="setup")renderCard($("setupVCard"),activeCard());
  else if(currentScreen==="travel"&&state.mission)
    renderCard($("travelVCard"),state.mission.card);
  else if(currentScreen==="complete"&&state.mission)
    renderCard($("completeVCard"),state.mission.card);
});

/* INITIALIZATION */

background();

if(state.mission){

  settleJourney();

  if(state.mission.status==="running"){

    renderTravel();

  }else if(state.mission.status==="ready"){

    renderComplete();

  }else{

    renderSetup();

  }

}else{

  renderSetup();

}

/*
  FRAMEWORK ACCESS

  Allows the existing VHouse game to retrieve
  results, totals, and LUCK calculations.

  setDemoLuck is for framework testing only.
*/

const controller={
  selectCard,

  getState:()=>
    structuredClone(state),

  getMission:()=>
    state.mission
      ?structuredClone(state.mission)
      :null,

  getLuckStat:luckStat,

  setDemoLuck:quantity=>{

    if(window.VHouseJourneyInventory){
      return false;
    }

    state.demoInventory.LUCK=
      wholeQuantity(quantity);

    save();

    return true;
  }

};
root.__vhouseJourneyInstance=controller;
window.VHouseReceiptGame=controller;
return controller;
}
window.VHouseJourneyGame={init};
if(document.getElementById("game"))init(document);
})();
