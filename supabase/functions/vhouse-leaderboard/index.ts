import { createClient } from "npm:@supabase/supabase-js@2.49.8";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const send=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
async function all(make:(from:number,to:number)=>any){const rows:any[]=[];for(let i=0;;i+=500){const {data,error}=await make(i,i+499);if(error)throw error;rows.push(...data);if(data.length<500)return rows;}}
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response(null,{headers:cors});
 if(req.method!=="POST")return send({error:"Method not allowed"},405);
 try{
 const url=Deno.env.get("SUPABASE_URL")!,key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const token=req.headers.get("Authorization")?.match(/^Bearer (.+)$/i)?.[1];
 if(!token)return send({error:"Unauthorized"},401);
 const {data:{user},error}=await db.auth.getUser(token);
 if(error||!user)return send({error:"Unauthorized"},401);
 const {data:account,error:accountError}=await db.from("vhouse_accounts").select("id").eq("id",user.id).maybeSingle();
 if(accountError||!account)return send({error:"VHouse account required"},403);
 const [cards,players,inventory,scrap,amalie]=await Promise.all([
 all((f,t)=>db.from("vcard_list").select("card_id,name,image,description,designation,level,atk,def,luck,speed,mint_address,created_at").order("created_at",{ascending:false}).order("card_id").range(f,t)),
 all((f,t)=>db.from("vhouse_accounts").select("id,username,display_name,avatar_url,wallet_address,active_vcard_id,active_vcard_snapshot").order("created_at").order("id").range(f,t)),
 all((f,t)=>db.from("vhouse_player_inventory").select("player_id,thing").eq("type","VCard").gt("quantity",0).order("player_id").order("thing").range(f,t)),
 all((f,t)=>db.from("vhouse_scrap_stat_snapshots").select("player_id,wallet_address,atk,def").order("player_id").range(f,t)),
 all((f,t)=>db.from("vhouse_amalie_stat_snapshots").select("player_id,wallet_address,bonus_atk,bonus_def").order("player_id").range(f,t))
 ]);
 const name=(p:any)=>p?.username||p?.display_name||"Player";
 const byPlayer=new Map(players.map(p=>[p.id,p]));
 const byCard=new Map(cards.map(c=>[c.card_id,c]));
 const owners=new Map<string,any[]>();
 for(const i of inventory){const p=byPlayer.get(i.player_id);if(p){const names=owners.get(i.thing)||[];names.push(p);owners.set(i.thing,names);}}
 const card=(c:any)=>({id:c.card_id,name:c.name,image:c.image,description:c.description,team:c.designation,level:c.level,atk:c.atk,def:c.def,luck:c.luck,speed:c.speed,mint_address:c.mint_address});
 const snapshot=(s:any)=>s&&typeof s==="object"?{id:s.id,name:s.name,image:s.image,description:s.description,team:s.team,level:s.level,atk:s.atk,def:s.def,mint_address:s.mint_address,external:true}:null;
 const scrapByPlayer=new Map(scrap.map(s=>[s.player_id,s]));
 const amalieByPlayer=new Map(amalie.map(s=>[s.player_id,s]));
 // Same display projection as VHouseScrapStats.apply and VHouseAmalieStats.apply.
 // Read saved per-owner snapshots; never use the viewer's stats or refresh token balances here.
 function gameStats(c:any,p:any){
  if(!c||!p)return c;
  const s=scrapByPlayer.get(p.id),a=amalieByPlayer.get(p.id);
  const result={...c};
  if(s&&s.wallet_address===p.wallet_address&&Number.isFinite(Number(s.atk))&&Number.isFinite(Number(s.def))){
   result.atk=Number(s.atk).toFixed(1);result.def=Number(s.def).toFixed(1);
  }
  if(a&&a.wallet_address===p.wallet_address&&Number.isFinite(Number(a.bonus_atk))&&Number.isFinite(Number(a.bonus_def))&&Number(a.bonus_atk)>=0&&Number(a.bonus_def)>=0){
   result.amalieBonusAtk=Number(a.bonus_atk);result.amalieBonusDef=Number(a.bonus_def);
  }
  return result;
 }
 return send({cards:cards.map(c=>({...gameStats(card(c),owners.get(c.card_id)?.[0]),created_at:c.created_at,owner:(owners.get(c.card_id)||[]).map(name).join(", ")})),players:players.map(p=>({name:name(p),avatar_url:p.avatar_url,active_vcard:gameStats(byCard.has(p.active_vcard_id)?card(byCard.get(p.active_vcard_id)):p.active_vcard_snapshot?.id===p.active_vcard_id&&p.active_vcard_snapshot?.external?snapshot(p.active_vcard_snapshot):null,p),score:0}))});
 }catch(e){console.error("Leaderboard read failed",e);return send({error:"Leaderboard unavailable"},500);}
});