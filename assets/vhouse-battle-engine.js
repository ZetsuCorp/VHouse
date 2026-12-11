(()=>{'use strict';
function create({onChange=()=>{},onDraw=()=>Promise.resolve()}={}){
 let state='idle',playerId=null,deck=[],remaining=[],used=[],active=null,items=[],health=3,ready=false,image='';
 function snapshot(){return {state,playerId,deck:deck.slice(),remaining:remaining.slice(),used:used.slice(),active,items:items.slice(),health,ready,image}}
 function publish(){onChange(snapshot())}
 function phase(value){state=value;publish()}
 async function gameStart({auth,store,equippedItems=[]}){
  if(state!=='idle'&&state!=='standby')throw Error('Battle already in progress');
  ready=false;deck=[];remaining=[];used=[];active=null;items=[];playerId=null;image='';health=3;phase('game-start');
  try{
   await auth.ready;await store.ready();
   const user=auth.getUser();
   if(!user||store.getLoadedPlayerId()!==user.id)throw Error('VHouse collection not loaded');
   const id=user.id,client=auth.getClient();
   const [mirror,account]=await Promise.all([client.from('vhouse_mirror').select('offensive_deck').eq('player_id',id).maybeSingle(),client.from('vhouse_accounts').select('avatar_url').eq('id',id).maybeSingle()]);
   if(mirror.error)throw mirror.error;if(account.error)throw account.error;
   if(auth.getUser()?.id!==id||store.getLoadedPlayerId()!==id)throw Error('Account changed');
   const cards=new Map(store.getCards().map(card=>[String(card.id),card]));
   deck=(mirror.data?.offensive_deck||[]).slice(0,5).map(key=>cards.get(key)).filter(Boolean);
   remaining=deck.slice();
   const discord=user.identities?.find(x=>x.provider==='discord'),meta=discord?.identity_data||{};
   image=discord?(meta.avatar_url||meta.picture||user.user_metadata?.avatar_url||user.user_metadata?.picture||''):(account.data?.avatar_url||'');
   items=equippedItems.slice(0,3);playerId=id;ready=true;standBy();
   await new Promise(resolve=>setTimeout(resolve,2000));
   if(remaining.length)await draw(cards=>cards[Math.floor(Math.random()*cards.length)]);
   return deck.slice();
  }catch(error){ready=false;phase('idle');throw error}
 }
 function standBy(){phase('standby')}
 async function draw(selectCard){
  phase('draw');
  const card=await selectCard(remaining.slice()),index=remaining.indexOf(card);
  if(index<0)throw Error('Draw must come from OFF Mirror deck');
  active=remaining.splice(index,1)[0];publish();await onDraw(active);return {card:active,result:null};
 }
 async function affect(context,applyItem){phase('affect');for(const item of items)if(item?.window==='pre-RPS')await applyItem(item,context)}
 async function calculate(context,calculateRPS){phase('calculate');context.result=await calculateRPS(context)}
 async function effect(context,applyItem){phase('effect');for(const item of items)if(item?.window==='post-RPS')await applyItem(item,context)}
 function result(context){used.push(active);phase('result');return context.result}
 async function turn({auth,draw:selectCard,calculateRPS,applyItem}){
  if(!ready||auth.getUser()?.id!==playerId||state!=='standby'||!remaining.length)throw Error('Battle Road not ready');
  if(typeof selectCard!=='function'||typeof calculateRPS!=='function'||typeof applyItem!=='function')throw Error('VHouse turn handlers required');
  try{const context=await draw(selectCard);await affect(context,applyItem);await calculate(context,calculateRPS);await effect(context,applyItem);return result(context)}
  finally{standBy()}
 }
 return {gameStart,prepare:gameStart,turn,setHealth(value){if(!Number.isInteger(value)||value<0||value>3)throw Error('Invalid health');health=value;publish()},getState:()=>state,getSnapshot:snapshot};
}
window.VHouseBattleEngine={create};
})();
