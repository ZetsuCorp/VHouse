/* VHouse accounts: shared Supabase session for Discord and email. */
(() => {
  "use strict";
  const SUPABASE_URL = "https://jqvnrdjrkdjgjbmqmbbl.supabase.co";
  const KEY = window.VHOUSE_PUBLISHABLE_KEY || "";
  const REDIRECT = new URL("./startup.html?auth_return=1",location.href).href;
  const listeners=new Set();
  const LOGIN_METHOD_KEY="vhouse-login-method-v1";
  const LOGIN_PENDING_KEY="vhouse-login-pending-v1";
  // Discard the obsolete browser copy of player records. Supabase is authoritative.
  try{sessionStorage.removeItem("vhouse-player-preload-v1");}catch{}
  const STARTUP_DATA_KEY="vhouse-startup-data-v2";
  let client=null, currentUser=null, startupData=null;
  function getStartupData(){
    return startupData?.playerId===currentUser?.id?startupData:null;
  }
  function saveStartupData(data){
    if(data?.playerId!==currentUser?.id)return;
    startupData=data;
    try{sessionStorage.setItem(STARTUP_DATA_KEY,JSON.stringify(data));}
    catch(error){console.warn("VHouse startup handoff unavailable:",error);}
  }
  function readStartupData(){
    try{
      const data=JSON.parse(sessionStorage.getItem(STARTUP_DATA_KEY)||"null");
      startupData=currentUser&&data?.playerId===currentUser.id?data:null;
    }catch(error){console.warn("VHouse startup handoff unavailable:",error);}
  }
  function updateStartupData(patch){
    const data=getStartupData();
    if(data)saveStartupData({...data,...patch});
  }
  window.addEventListener("pageshow",event=>{if(event.persisted)readStartupData();});
  function readLoginRecord(key) {
    try { return JSON.parse(localStorage.getItem(key) || "null"); }
    catch { return null; }
  }
  function startLogin(provider) {
    try { localStorage.setItem(LOGIN_PENDING_KEY,JSON.stringify({provider})); }
    catch (error) { console.warn("[VHouse Auth] Login method not stored",error); }
  }
  function finishLogin(user) {
    if (!user?.id) return;
    const pending=readLoginRecord(LOGIN_PENDING_KEY);
    if (pending && ["discord","email"].includes(pending.provider)) {
      try {
        localStorage.setItem(LOGIN_METHOD_KEY,JSON.stringify({userId:user.id,provider:pending.provider}));
        localStorage.removeItem(LOGIN_PENDING_KEY);
      } catch (error) { console.warn("[VHouse Auth] Login method not saved",error); }
    }
  }
  function clearLoginRecord() {
    try {
      localStorage.removeItem(LOGIN_METHOD_KEY);
      localStorage.removeItem(LOGIN_PENDING_KEY);
    } catch (error) { console.warn("[VHouse Auth] Login method not cleared",error); }
  }
  function getLoginIdentity() {
    const user=currentUser;
    if (!user) return "";
    if (user.app_metadata?.zetsu_infinity_id) return user.app_metadata.zetsu_display_name || "Zetsu Auth";
    const stored=readLoginRecord(LOGIN_METHOD_KEY);
    const providers=(user.identities||[]).map(identity=>identity.provider);
    const provider=stored?.userId===user.id ? stored.provider :
      providers.length===1 ? providers[0] : user.app_metadata?.provider;
    if (provider==="discord") {
      const identity=user.identities?.find(item=>item.provider==="discord");
      const data=identity?.identity_data||{};
      return String(data.global_name||data.name||data.full_name||
        data.user_name||data.username||data.preferred_username||
        user.user_metadata?.global_name||user.user_metadata?.user_name||
        user.user_metadata?.name||"Discord account");
    }
    return user.email||user.identities?.find(item=>item.provider==="email")?.identity_data?.email||"";
  }
  function notify(){for(const fn of listeners){try{fn(currentUser)}catch(e){console.error(e)}}}
  function loadSdk(){
    if(window.supabase?.createClient)return Promise.resolve();
    return new Promise((resolve,reject)=>{
      const s=document.createElement("script");
      s.src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";
      s.onload=()=>window.supabase?.createClient?resolve():reject(Error("Supabase SDK missing"));
      s.onerror=()=>reject(Error("Cannot load Supabase SDK"));
      document.head.appendChild(s);
    });
  }
  function getDiscordId(user){
    const identity=user?.identities?.find(x=>x.provider==="discord");
    return identity?.identity_data?.provider_id || identity?.id || null;
  }
  async function syncProfile(user){
    if(!user)return;
    const {data:existing,error:readError}=await client.from("vhouse_accounts")
      .select("id,username,display_name,email,discord_id").eq("id",user.id).maybeSingle();
    if(readError)throw readError;
    const name=user.user_metadata?.global_name||user.user_metadata?.preferred_username||
      user.user_metadata?.user_name||user.user_metadata?.name||null;
    const updates={
      ...(user.email&&!user.app_metadata?.zetsu_infinity_id?{email:user.email}:{}),
      ...(getDiscordId(user)?{discord_id:getDiscordId(user)}:{}),
      ...(!existing?.username?{username:name||user.email?.split("@")[0]||"VHouse Player"}:{}),
      ...(!existing?.display_name&&name?{display_name:name}:{})
    };
    const query=existing
      ? client.from("vhouse_accounts").update(updates).eq("id",user.id)
      : client.from("vhouse_accounts").insert({id:user.id,...updates});
    const {error}=await query;
    if(error)throw error;
  }
  async function refresh(){
    const {data,error}=await client.auth.getUser();
    if(error && !/session missing/i.test(error.message||""))console.warn("[VHouse Auth]",error.message);
    currentUser=data?.user||null;
    finishLogin(currentUser);
    readStartupData();
    notify();
    if(currentUser&&!getStartupData())try{await syncProfile(currentUser)}catch(e){console.error("[VHouse Profile]",e)}
    return currentUser;
  }
  const ready=(async()=>{
    if(!KEY)throw Error("Supabase publishable key is not configured");
    await loadSdk();
    client=window.supabase.createClient(SUPABASE_URL,KEY,{auth:{
      persistSession:true,autoRefreshToken:true,detectSessionInUrl:true
    }});
    client.auth.onAuthStateChange((event,session)=>{
      if(event==="SIGNED_OUT"){clearLoginRecord();startupData=null;try{sessionStorage.removeItem(STARTUP_DATA_KEY);}catch{}}
      currentUser=session?.user||null;
      if(startupData?.playerId!==currentUser?.id)readStartupData();
      finishLogin(currentUser);
      notify();
      if(currentUser&&(event==="USER_UPDATED"||(event==="SIGNED_IN"&&!getStartupData()))){
        const u=currentUser;
        setTimeout(()=>void syncProfile(u).catch(e=>console.error("[VHouse Profile]",e)),0);
      }
    });
    await refresh();
  })();
  ready.catch(e=>console.error("[VHouse Auth]",e.message));
  async function restoreSession(){
    await ready;
    const u=await refresh();
    return u?{authenticated:true,user:u}:null;
  }
  function signInZetsu(){
    const connector=window.ZInfinityAuth;
    if(!connector)return Promise.reject(Error("Zetsu Auth unavailable."));
    return new Promise((resolve,reject)=>{
      let timer=null, accepting=false, settled=false;
      const finish=(error,value)=>{
        if(settled)return;
        settled=true;clearInterval(timer);
        if(error)reject(error);else resolve(value);
      };
      try{
        connector.init({client_id:"VHouse",callback:async event=>{
          if(settled||accepting)return;
          if(event.type==="ZAUTH_ERROR"){finish(Error(event.error||"Zetsu authentication failed."));return;}
          if(event.type!=="ZAUTH_SUCCESS")return;
          accepting=true;clearInterval(timer);
          try{
            await ready;
            const response=await fetch(SUPABASE_URL+"/functions/v1/vhouse-zetsu-auth",{
              method:"POST",headers:{"Content-Type":"application/json",apikey:KEY},
              body:JSON.stringify({token:event.token})
            });
            const data=await response.json();
            if(!response.ok||!data.access_token||!data.refresh_token)throw Error(data.error||"VHouse session exchange failed.");
            const result=await client.auth.setSession({access_token:data.access_token,refresh_token:data.refresh_token});
            if(result.error||!result.data.user)throw result.error||Error("VHouse session unavailable.");
            currentUser=result.data.user;
            await syncProfile(currentUser);
            notify();
            finish(null,{authenticated:true,user:currentUser});
          }catch(error){finish(error);}
        }});
        if(!connector.open()){finish(Error("Allow popups to open Zetsu Auth."));return;}
        timer=setInterval(()=>{
          if(connector.popup?.closed&&!accepting){
            // The connector closes the popup only after verification and before invoking its callback.
            finish(Error("Zetsu sign-in was closed."));
          }
        },500);
      }catch(error){finish(error);}
    });
  }
  async function signIn(provider,options={}){
    if(provider==="zetsu")return signInZetsu();
    await ready;
    const existing=await refresh();
    if(provider==="discord"){
      if(existing?.identities?.some(x=>x.provider==="discord"))return {authenticated:true,user:existing};
      const options={redirectTo:REDIRECT,scopes:"identify email"};
      if(!existing)startLogin("discord");
      const {error}=existing?
        await client.auth.linkIdentity({provider:"discord",options}):
        await client.auth.signInWithOAuth({provider:"discord",options});
      if(error){
        if(!existing)try{localStorage.removeItem(LOGIN_PENDING_KEY)}catch{}
        throw error;
      }
      return {pending:true};
    }
    if(provider==="email"){
      const email=String(options.email||"").trim().toLowerCase();
      if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw Error("Enter a valid email.");
      if(existing){
        if(existing.email?.toLowerCase()===email)return {authenticated:true,user:existing};
        const {error}=await client.auth.updateUser({email},{emailRedirectTo:REDIRECT});
        if(error)throw error;
        return {pending:true,message:"Check your inbox to confirm this email on your current VHouse account."};
      }
      startLogin("email");
      const {error}=await client.auth.signInWithOtp({
        email,options:{emailRedirectTo:REDIRECT,shouldCreateUser:true}
      });
      if(error){
        try{localStorage.removeItem(LOGIN_PENDING_KEY)}catch{}
        throw error;
      }
      return {pending:true,message:"Check your email for the VHouse sign-in link."};
    }
    throw Error("Unsupported login provider");
  }
  async function readAllRows(query){
  const rows=[];
  for(let offset=0;;offset+=500){
    const {data,error}=await query().range(offset,offset+499);
    if(error)throw error;
    rows.push(...(data||[]));
    if((data||[]).length<500)return rows;
  }
}
async function readLifetimeEarnings(client,playerId){
  const [journeys,raids,results]=await Promise.all([
    readAllRows(()=>client.from("vhouse_journey_records").select("mission_id,reward_bags:snapshot->rewardBatches").eq("player_id",playerId).eq("status","CONFIRMED").order("mission_id")),
    readAllRows(()=>client.from("vhouse_raid_records").select("id").eq("player_id",playerId).eq("status","CONFIRMED").order("id")),
    readAllRows(()=>client.from("vhouse_raid_results").select("raid_id,total_earned").eq("player_id",playerId).order("raid_id"))
  ]);
  const raidIds=new Set(raids.map(row=>row.id));
  const journeyCents=journeys.reduce((sum,row)=>{
    const bags=row.reward_bags;
    return sum+25*Number(bags?.SCRAP||0)+10*Number(bags?.CRYPTO||0);
  },0);
  const raidCents=results.reduce((sum,row)=>raidIds.has(row.raid_id)?sum+Math.round(Number(row.total_earned||0)*100):sum,0);
  const total=(journeyCents+raidCents)/100;
  if(currentUser?.id===playerId)updateStartupData({lifetimeEarnings:total});
  return total;
}

  async function readEggSummary(){
    const user=currentUser;
    if(!user)throw Error("SIGN_IN_REQUIRED");
    const {data,error}=await client.functions.invoke("vhouse-egg-breed-mint",{body:{action:"summary"}});
    if(error){
      let detail;
      try{detail=await error.context?.json();}catch{}
      throw Error(detail?.error||error.message);
    }
    if(data?.error)throw Error(data.error);
    if(currentUser?.id!==user.id)throw Error("Player changed.");
    updateStartupData({eggSummary:data});
    return data;
  }
  // Load account-specific game data after Supabase restores the login session.
  // Read-only player data is accompanied by secondary, server-checked verification logs.
  async function loadPlayerData(options={}){
    await ready;
    const user=currentUser;
    if(!user)return null;
    const playerId=user.id;
    const includeRaid=options.includeRaid===true;
    const preload=options.preload===true;
    const requests=[
      client.from("vhouse_accounts")
        .select("id,username,display_name,avatar_url,wallet_address,igm_balance,reward_bags_total,active_vcard_id,active_vcard_snapshot,egg_warm_minutes_total")
        .eq("id",playerId).maybeSingle(),
      client.from("vhouse_player_inventory")
        .select("thing,type,quantity,state,updated_at").eq("player_id",playerId)
    ];
    if(includeRaid){
      requests.push(
        client.from("vhouse_raid_results")
          .select("raid_id,player_id,vcard_id,battles,wins,losses,bosses_defeated,reward_type,encounter_earnings,eggs_broken,total_egg_rewards,total_earned")
          .eq("player_id",playerId),
        client.from("vhouse_raid_records")
          .select("id,card_id,status,started_at")
          .eq("player_id",playerId).order("started_at",{ascending:false})
      );
    }
    if(includeRaid||preload)requests.push(
      client.from("vhouse_vcard_journey_states")
        .select("card_id,status,mission_id,stage_id,activity").eq("player_id",playerId)
    );
    const responses=await Promise.all(requests);
    for(const response of responses)if(response.error)throw response.error;
    // A sign-out or account change during the request must never expose the prior player.
    if(currentUser?.id!==playerId)return null;
    const data={
      playerId,
      account:responses[0].data||null,
      inventory:responses[1].data||[]
    };
    if(includeRaid){
      data.raidResults=responses[2].data||[];
      data.raidRecords=responses[3].data||[];
    }
    if(includeRaid||preload){
      data.vcardStates=responses[includeRaid?4:2].data||[];
      const owned=[...new Set(data.inventory
        .filter(row=>row.type==="VCard"&&Number(row.quantity)>0)
        .map(row=>row.thing))];
      let vcardRows=[];
      if(owned.length){
        const {data:rows,error}=await client.from("vcard_list")
          .select("card_id,name,image,description,designation,level,atk,def,luck,speed,mint_address")
          .in("card_id",owned);
        if(error)throw error;
        vcardRows=rows||[];
      }
      if(currentUser?.id!==playerId)return null;
      data.vcardRows=vcardRows;
      // Refresh the same server-verified Scrap strength used by VHouse cards.
      // A player without a linked wallet can still enter VHouse; Raid start
      // separately requires the verified snapshot.
      let scrapStats=null;
      if(data.account?.id&&user.id===playerId){
        if(data.account.wallet_address){
          try{
            const {data:stats,error:statsError}=await client.functions
              .invoke("vhouse-scrap-stats",{body:{}});
            if(statsError)throw statsError;
            if(stats?.snapshot?.player_id===playerId)
              scrapStats=stats.snapshot;
          }catch(error){
            console.warn("VHouse verified Scrap preload unavailable:",error);
          }
        }
      }
      if(currentUser?.id!==playerId)return null;
      data.scrapStats=scrapStats;
    }
    if(preload){
      const optional=async(key,work)=>{
        try{data[key]=await work();}
        catch(error){console.warn("VHouse "+key+" preload unavailable:",error);}
      };
      await Promise.all([
        optional("eggSummary",readEggSummary),
        optional("lifetimeEarnings",()=>readLifetimeEarnings(client,playerId)),
        optional("amalieStats",async()=>{
          if(!data.account?.wallet_address)return null;
          const {data:stats,error}=await client.functions.invoke("vhouse-amalie-stats",{body:{}});
          if(error)throw error;
          if(!stats?.snapshot||!Number.isFinite(Number(stats.snapshot.bonus_atk))||
            !Number.isFinite(Number(stats.snapshot.bonus_def)))throw Error("AMALIE_SNAPSHOT_UNAVAILABLE");
          return stats.snapshot;
        })
      ]);
      if(data.account?.wallet_address&&!data.scrapStats)delete data.scrapStats;
    }
    // Record actual Supabase EX/OWN/USE observations. The log is secondary:
    // an audit failure never changes the result of an existing gameplay check.
    if(currentUser?.id===playerId){
      try{
        const {error:auditError}=await client.rpc("vhouse_record_player_verification_checks");
        if(auditError)throw auditError;
      }catch(error){
        console.error("VHouse verification log unavailable:",error);
      }
    }
    if(currentUser?.id!==playerId)return null;
    updateStartupData(data);
    return data;
  }
  async function syncActiveVCard(card){
    await ready;
    const id=currentUser?.id;
    if(!id)throw Error("Sign in before assigning a VCard.");
    if(!card?.id)throw Error("Select a VCard.");
    // An external NFT is saved as a display snapshot, not as an internal VCard.
    const snapshot=card.external?{
      id:String(card.id),external:true,
      mint_address:String(card.mint_address||""),
      owner_wallet:String(card.owner_wallet||""),
      name:String(card.name||"Loaded NFT").slice(0,16),
      description:String(card.description||"").slice(0,100),
      image:String(card.image||""),
      team:card.team,level:card.level,atk:card.atk,def:card.def
    }:null;
    const {data,error}=await client.from("vhouse_accounts").update({
      active_vcard_id:String(card.id),
      active_vcard_snapshot:snapshot,
      avatar_url:card.image||null,
      updated_at:new Date().toISOString()
    }).eq("id",id).select("active_vcard_id").maybeSingle();
    if(error)throw error;
    if(!data||data.active_vcard_id!==String(card.id))
      throw Error("The VCard assignment was not saved.");
    if(currentUser?.id!==id)throw Error("VHouse account changed during assignment.");
    const cached=getStartupData();
    if(cached?.account)updateStartupData({account:{...cached.account,active_vcard_id:data.active_vcard_id,active_vcard_snapshot:snapshot,avatar_url:card.image||null}});
    return data;
  }
  async function signOut(){
    await ready;
    const {error}=await client.auth.signOut();
    if(error)throw error;
    currentUser=null;clearLoginRecord();notify();
  }
  window.VHouseAuth={
    ready,restoreSession,signIn,signOut,syncActiveVCard,
    getUser:()=>currentUser,getLoginIdentity,loadPlayerData,
    preloadPlayerData:()=>loadPlayerData({preload:true}),
    getStartupData,saveStartupData,updateStartupData,readEggSummary,
    readLifetimeEarnings:()=>readLifetimeEarnings(client,currentUser.id),
    getClient:()=>client,
    subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn)}
  };
})();


/* Global game Presence for the market ticker; independent of room NPCs. */
(()=>{
 "use strict";
 if(!document.querySelector('script[src$="vhouse-entry.js"]')&& !/\/Vshop\.html$/i.test(location.pathname))return;
 const auth=window.VHouseAuth;
 let room=null,client=null,id=null,players=null;
 const publish=next=>{players=next;window.dispatchEvent(new Event("vhouse:presence-updated"));};
 window.VHousePresence={getPlayers:()=>players===null?null:players.map(p=>({...p}))};
 function disconnect(){
  const old=room,oldClient=client;room=null;client=null;id=null;publish(null);
  if(old&&oldClient)void oldClient.removeChannel(old).catch(console.warn);
 }
 async function connect(user){
  await auth.ready;
  if(auth.getUser()?.id!==user?.id)return;
  if(!user){disconnect();return;}
  if(id===user.id)return;
  disconnect();id=user.id;
  client=auth.getClient();
  const current=client.channel("vhouse_game_population",{config:{presence:{key:user.id}}});
  room=current;
  let tracked=false;
  current.on("presence",{event:"sync"},()=>{
   if(room!==current||!tracked)return;
   const unique=new Map();
   for(const [key,entries] of Object.entries(current.presenceState())){
    if(!Array.isArray(entries)||!entries.length)continue;
    const p=entries[0];if(typeof p.username==="string"&&p.username.trim())unique.set(key,{username:p.username});
   }
   publish([...unique.values()]);
  }).subscribe(async status=>{
   if(room!==current)return;
   if(status!=="SUBSCRIBED"){tracked=false;publish(null);return;}
   try{
    const pre=auth.getStartupData()?.account;
    const result=pre?.id===user.id?{data:pre,error:null}:await client.from("vhouse_accounts").select("username,display_name").eq("id",user.id).maybeSingle();
    if(room!==current)return;
    if(result.error||!result.data)throw result.error||Error("Player profile unavailable");
    const username=result.data.username||result.data.display_name||"VHouse Player";
    tracked=true;
    const outcome=await current.track({username});
    if(room!==current)return;
    if(outcome!=="ok"){tracked=false;publish(null);}
   }catch(e){tracked=false;publish(null);console.warn("[VHouse Presence]",e);}
  });
 }
 auth.subscribe(user=>void connect(user).catch(console.warn));
 void auth.ready.then(()=>connect(auth.getUser())).catch(console.warn);
 window.addEventListener("pagehide",disconnect);
 window.addEventListener("pageshow",e=>{if(e.persisted)void connect(auth.getUser()).catch(console.warn);});
})();
