import { createClient } from "npm:@supabase/supabase-js@2.49.8";
import { CID as ContentID } from "npm:multiformats@13.3.2/cid";
import { sha256 } from "npm:multiformats@13.3.2/hashes/sha2";
import { CarWriter } from "npm:@ipld/car@5.4.0/writer";
const CID="bafybeia6xprftjbeymzqx7grog6muaxrgswrmmumrot6ilnjd73ggwyhie";
const TOKEN="TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
// Mint fees keep the existing destination. Development payments use the Raid wallets.
const DEVELOPMENT_WALLET="CT1fjjJMaNb2jgwH7rnuyiLcASmtmdRzSw7tQv8VXaRK";
const BANK_WALLET="B7kCUVJs6XjKKgXhnMHutvyRKteqMo7zzyYsVvCUMDLL";
// Grace period for transactions submitted by the previous client during deployment.
const LEGACY_DEVELOPMENT_CUTOFF=1797227458; // 2026-12-14 05:50:58 UTC
function developmentSplit(total){
 const bank=Math.floor(total/10),service=Math.floor(total/5);
 return {bank,service,deposit:total-bank-service};
}
function validDevelopmentSplit(total,bank,service,deposit){
 if(![total,bank,service,deposit].every(Number.isSafeInteger)||bank<=0||service<=0||deposit<=0)return false;
 const expected=developmentSplit(total);
 return bank===expected.bank&&service===expected.service&&deposit===expected.deposit;
}
function legacyDevelopment(tx){
 return Number.isInteger(tx.blockTime)&&tx.blockTime<=LEGACY_DEVELOPMENT_CUTOFF;
}
async function verifyDevelopmentPrice(total,expected){
 const response=await fetch("https://api.dexscreener.com/token-pairs/v1/solana/So11111111111111111111111111111111111111112",{signal:AbortSignal.timeout(10000)});
 const pairs=await response.json();
 const pair=Array.isArray(pairs)?pairs.filter(p=>p.chainId==="solana"&&p.baseToken?.address==="So11111111111111111111111111111111111111112"&&Number(p.priceUsd)>0&&p.pairAddress).sort((a,b)=>Number(b.liquidity?.usd||0)-Number(a.liquidity?.usd||0))[0]:null;
 const price=Number(pair?.priceUsd);
 if(!response.ok||!Number.isFinite(price)||price<=0)throw Error("SOL price unavailable");
 if(total*price/1e9<expected*.95)throw Error("Egg development payment amount mismatch");
}
const RPCS=["https://solana-rpc.publicnode.com","https://rpc.solanatracker.io/public","https://api.mainnet-beta.solana.com"];
const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization,apikey,content-type,x-client-info","Access-Control-Allow-Methods":"POST,OPTIONS","Content-Type":"application/json","Cache-Control":"no-store"};
const out=(data,status=200)=>new Response(JSON.stringify(data),{status,headers});
const sig=x=>typeof x==="string"&&/^[1-9A-HJ-NP-Za-km-z]{60,90}$/.test(x);
const check=(r)=>{if(r.error)throw Error(r.error.message);return r.data;};
async function rpc(method,params=[]){
 let last;
 for(const url of RPCS)try{
  const response=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({jsonrpc:"2.0",id:1,method,params}),signal:AbortSignal.timeout(6500)});
  const j=await response.json();if(!response.ok||j.error)throw Error(j.error?.message||"RPC unavailable");
  return j.result;
 }catch(e){last=e;}
 throw last||Error("Solana RPC unavailable");
}
function artwork(row){return row.name||row.image_uri?.match(/(VEgg\d+)\.png$/)?.[1]||"VEgg"+((Number(row.mint_sequence)-1)%30+1);}
function image(row){return "ipfs://"+CID+"/"+artwork(row)+".png";}
function view(row){return {id:row.id,mintAddress:row.mint_address,ownerWallet:row.owner_wallet,sequence:row.mint_sequence,name:artwork(row),imageUri:row.image_uri||image(row),metadataUri:row.metadata_uri,signature:row.mint_signature,status:row.mint_status,quote:{serviceWallet:"B7kCUVJs6XjKKgXhnMHutvyRKteqMo7zzyYsVvCUMDLL",feeLamports:row.mint_quote?.feeLamports,solUSD:row.mint_quote?.solUSD}};}
async function metadataBlock(row){
 const meta={name:artwork(row),symbol:"VEGG",description:"VHouse Egg",image:image(row),attributes:[{trait_type:"Collection",value:"VHouse Eggs"}]};
 const bytes=new TextEncoder().encode(JSON.stringify(meta));
 const cid=ContentID.createV1(0x55,await sha256.digest(bytes));
 return {cid,bytes,uri:"https://gateway.pinata.cloud/ipfs/"+cid.toString()};
}
async function publish(row){
 const jwt=Deno.env.get("PINATA_JWT");if(!jwt)throw Error("IPFS upload unavailable");
 const {cid,bytes,uri}=await metadataBlock(row);
 const {writer,out:stream}=CarWriter.create([cid]);
 const collect=(async()=>{const chunks=[];for await(const chunk of stream)chunks.push(chunk);return chunks;})();
 await writer.put({cid,bytes});await writer.close();
 const form=new FormData();form.append("network","public");form.append("file",new Blob(await collect,{type:"application/vnd.ipld.car"}),"metadata.car");form.append("name",artwork(row)+"-"+row.mint_address+".json");form.append("car","true");
 const r=await fetch("https://uploads.pinata.cloud/v3/files",{method:"POST",headers:{Authorization:"Bearer "+jwt},body:form,signal:AbortSignal.timeout(20000)});
 const j=await r.json();if(!r.ok||j.data?.cid!==cid.toString())throw Error("Egg IPFS metadata upload failed");
 return uri;
}
async function verify(row,signature){
 const tx=await rpc("getTransaction",[signature,{encoding:"jsonParsed",commitment:"finalized",maxSupportedTransactionVersion:0}]);
 if(!tx)return null;
 if(tx.meta?.err!==null)throw Error("Mint transaction failed on Solana");
 const msg=tx.transaction.message, keys=msg.accountKeys, ins=msg.instructions;
 if(!keys.some(k=>k.pubkey===row.owner_wallet&&k.signer)||!keys.some(k=>k.pubkey===row.mint_address&&k.signer))throw Error("Mint transaction mismatch");
 const fee=ins.some(i=>i.program==="system"&&i.parsed?.type==="transfer"&&i.parsed.info.source===row.owner_wallet&&i.parsed.info.destination===row.mint_quote.serviceWallet&&Number(i.parsed.info.lamports)===Number(row.mint_quote.feeLamports));
 if(!fee)throw Error("Mint service fee not verified");
 if(!tx.meta.postTokenBalances?.some(b=>b.mint===row.mint_address&&b.owner===row.owner_wallet&&b.uiTokenAmount?.amount==="1"&&b.uiTokenAmount?.decimals===0))throw Error("Egg was not minted to the player");
 const account=(await rpc("getAccountInfo",[row.mint_address,{encoding:"jsonParsed",commitment:"finalized"}]))?.value;
 const info=account?.data?.parsed?.info;
 if(account?.owner!==TOKEN||String(info?.supply)!=="1"||info?.decimals!==0||info?.mintAuthority!==null)throw Error("Egg mint account not verified");
 const ext=info.extensions||[];
 if(ext.some(x=>x.extension==="nonTransferable"))throw Error("Egg must be transferable");
 const metadata=ext.find(x=>x.extension==="tokenMetadata")?.state;
 if(metadata?.uri!==row.metadata_uri||metadata?.name!==artwork(row)||metadata?.symbol!=="VEGG")throw Error("Egg metadata mismatch");
 return {lamports:account.lamports};
}
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return out({});
 if(req.method!=="POST")return out({error:"POST required"},405);
 try{
  const token=req.headers.get("authorization")?.replace(/^Bearer\s+/i,"");
  const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!token)return out({error:"Sign in required"},401);
  const client=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data,error}=await client.auth.getUser(token);
  if(error||!data.user)return out({error:"Sign in required"},401);
  const user=data.user.id,body=await req.json(),admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const owner=body.ownerWallet;
  const account=check(await admin.from("vhouse_accounts").select("wallet_address,active_egg").eq("id",user).maybeSingle());
  if(body.action==="summary"){
   let eggCount=account?.wallet_address?null:0;
   if(account?.wallet_address)try{
    const held=(await rpc("getTokenAccountsByOwner",[account.wallet_address,{programId:TOKEN},{encoding:"jsonParsed",commitment:"confirmed"}]))?.value||[];
    const mints=[...new Set(held.map(item=>item.account?.data?.parsed?.info).filter(info=>info?.tokenAmount?.amount==="1"&&info.tokenAmount.decimals===0).map(info=>info.mint))];
    eggCount=0;
    for(let i=0;i<mints.length;i+=100){
     const count=await admin.from("vhouse_egg_breed").select("id",{count:"exact",head:true}).eq("mint_status","confirmed").in("mint_address",mints.slice(i,i+100));
     if(count.error)throw count.error;
     eggCount+=count.count||0;
    }
   }catch(error){console.error("Egg count:",error);eggCount=null;}
   return out({activeEgg:account?.active_egg||null,ownerWallet:account?.wallet_address||null,eggCount});
  }
  const setActiveEgg=async mintAddress=>check(await admin.from("vhouse_accounts").update({active_egg:mintAddress}).eq("id",user));
  if(account?.wallet_address!==owner)throw Error("Connect the Phantom wallet linked to VHouse");
  const serviceWallet="B7kCUVJs6XjKKgXhnMHutvyRKteqMo7zzyYsVvCUMDLL";
  const mint=body.mintAddress;
  if(typeof mint!=="string"||!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(mint))throw Error("Invalid mint address");
  if(body.action==="chart_history"){
   const egg=check(await admin.from("vhouse_egg_breed").select("mint_signature").eq("mint_address",mint).eq("mint_status","confirmed").maybeSingle());
   if(!egg||!owner||account?.active_egg!==mint)throw Error("Active Egg not found");
   const actionsRead=admin.from("vhouse_egg_breed_transactions").select("action,created_at").eq("mint_address",mint).in("action",["WARM","MAX WARM","FEED","NEST"]).order("created_at",{ascending:true});
   const chainRead=(async()=>{
    const snapshots=[];
    let healthy="UNAVAILABLE";
    const txRead=async signature=>{
     const tx=await rpc("getTransaction",[signature,{encoding:"jsonParsed",maxSupportedTransactionVersion:0,commitment:"confirmed"}]);
     if(!tx?.meta||tx.meta.err||typeof tx.blockTime!=="number")return;
     const keys=tx.transaction?.message?.accountKeys||[];
     const index=keys.findIndex(k=>(typeof k==="string"?k:k.pubkey)===mint);
     const lamports=tx.meta.postBalances?.[index];
     if(Number.isSafeInteger(lamports)&&lamports>=0)snapshots.push({time:new Date(tx.blockTime*1000).toISOString(),lamports});
    };
    const historyRead=(async()=>{
     let signatures=[];
     try{const rows=await rpc("getSignaturesForAddress",[mint,{limit:20,commitment:"confirmed"}]);signatures=Array.isArray(rows)?rows.filter(x=>x.err===null&&sig(x.signature)).map(x=>x.signature):[];}catch{}
     if(sig(egg.mint_signature)&&!signatures.includes(egg.mint_signature))signatures.push(egg.mint_signature);
     for(let i=0;i<signatures.length;i+=5)await Promise.allSettled(signatures.slice(i,i+5).map(txRead));
    })();
    const balanceRead=(async()=>{
     try{const balance=await rpc("getBalance",[mint,{commitment:"confirmed"}]);if(Number.isSafeInteger(balance?.value)&&balance.value>=0){snapshots.push({time:new Date().toISOString(),lamports:balance.value});healthy="VERIFIED";}}catch{}
    })();
    await Promise.all([historyRead,balanceRead]);
    snapshots.sort((a,b)=>Date.parse(a.time)-Date.parse(b.time));
    return {snapshots,healthy};
   })();
   const [actions,chain]=await Promise.all([actionsRead,chainRead]);
   return out({actions:actions.data||[],activityAvailable:!actions.error,...chain});
  }
  const warmLevel=async mintAddress=>{
   const result=await admin.from("vhouse_egg_breed_transactions").select("id",{count:"exact",head:true}).eq("mint_address",mintAddress).in("action",["WARM","MAX WARM"]);
   if(result.error)throw result.error;
   return result.count||0;
  };
  const feedLevel=async mintAddress=>{
   const result=await admin.from("vhouse_egg_breed_transactions").select("id",{count:"exact",head:true}).eq("mint_address",mintAddress).eq("action","FEED");
   if(result.error)throw result.error;
   return result.count||0;
  };
  if(body.action==="nest_history"||body.action==="confirm_nest"){
   const egg=check(await admin.from("vhouse_egg_breed").select("id").eq("mint_address",mint).eq("mint_status","confirmed").maybeSingle());
   if(!egg||!owner||account?.active_egg!==mint)throw Error("Active Egg not found");
   const history=async()=>{
    const skills=check(await admin.from("vhouse_egg_breed_skills").select("skill_id,purchase_count").eq("egg_id",egg.id))||[];
    return {skills,nestLevel:skills.reduce((sum,row)=>sum+Number(row.purchase_count||0),0)};
   };
   if(body.action==="nest_history")return out(await history());
   const skill=body.skillId;
   if(typeof skill!=="string"||!/^(stone|wind|blade):[0-9]$/.test(skill)||!sig(body.signature))throw Error("Invalid Nest payment");
   const prior=check(await admin.from("vhouse_egg_breed_transactions").select("*").eq("transaction_signature",body.signature).maybeSingle());
   if(prior){
    if(prior.egg_id!==egg.id||prior.player_id!==user||prior.action!=="NEST"||prior.skill_id!==skill)throw Error("Payment already recorded");
    return out({status:"confirmed",entry:prior,...await history()});
   }
   let tx=null;
   for(const endpoint of RPCS)try{
    const response=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({jsonrpc:"2.0",id:1,method:"getTransaction",params:[body.signature,{encoding:"jsonParsed",commitment:"confirmed",maxSupportedTransactionVersion:0}]}),signal:AbortSignal.timeout(6500)});
    const json=await response.json();if(json.result){tx=json.result;break;}
   }catch{}
   if(!tx)return out({status:"pending"});
   if(!tx.meta||tx.meta.err)throw Error("Nest payment failed");
   const keys=tx.transaction.message.accountKeys;
   if(!keys.some(k=>k.pubkey===owner&&k.signer))throw Error("Payment wallet mismatch");
   const instructions=tx.transaction.message.instructions;
   const newMemo=instructions.some(i=>i.program==="spl-memo"&&i.parsed==="VHouse DEVELOPMENT NEST "+mint+" "+skill);
   const oldMemo=instructions.some(i=>i.program==="spl-memo"&&i.parsed==="VHouse NEST "+mint+" "+skill);
   if(!newMemo&&!(oldMemo&&legacyDevelopment(tx)))throw Error("Nest upgrade mismatch");
   const transfers=instructions.filter(i=>i.program==="system"&&i.parsed?.type==="transfer"&&i.parsed.info.source===owner);
   const amount=destination=>transfers.filter(i=>i.parsed.info.destination===destination).reduce((sum,i)=>sum+Number(i.parsed.info.lamports),0);
   const bankAmount=amount(BANK_WALLET),serviceAmount=amount(DEVELOPMENT_WALLET),deposit=amount(mint),total=bankAmount+serviceAmount+deposit;
   const nodeIndex=Number(skill.split(":")[1]);
   const part=nodeIndex<5?Math.floor(total/3):Math.floor(total*[30,25,20,15,10][nodeIndex-5]/100);
   const validLegacy=!newMemo&&oldMemo&&legacyDevelopment(tx)&&part>0&&bankAmount===part&&serviceAmount===part&&deposit===total-2*part;
   if(transfers.length!==3||!(newMemo?validDevelopmentSplit(total,bankAmount,serviceAmount,deposit):validLegacy))throw Error("Nest payment split mismatch");
   const index=keys.findIndex(k=>k.pubkey===mint),before=tx.meta.preBalances[index],after=tx.meta.postBalances[index];
   if(index<0||after-before!==deposit)throw Error("Egg deposit mismatch");
   await verifyDevelopmentPrice(total,.75*2**nodeIndex);
   const entry=check(await admin.rpc("vhouse_egg_breed_confirm_nest",{p_player:user,p_mint:mint,p_signature:body.signature,p_skill:skill,p_deposit:deposit,p_before:before,p_after:after,p_total:total,p_time:tx.blockTime?new Date(tx.blockTime*1000).toISOString():null}));
   return out({status:"confirmed",entry,...await history()});
  }
  if(body.action==="confirm_warm"){
   const eggAction=body.eggAction;
   if(!["WARM","MAX WARM","FEED"].includes(eggAction))throw Error("Invalid Egg action");
   if(!owner||!sig(body.signature))throw Error("Invalid WARM payment");
   const egg=check(await admin.from("vhouse_egg_breed").select("id").eq("mint_address",mint).eq("mint_status","confirmed").maybeSingle());
   if(!egg)throw Error("Egg not found");
   const prior=check(await admin.from("vhouse_egg_breed_transactions").select("*").eq("transaction_signature",body.signature).maybeSingle());
   if(prior){
    if(prior.egg_id!==egg.id||prior.player_id!==user||prior.action!==eggAction)throw Error("Payment already recorded");
    return out({status:"confirmed",entry:prior,warmLevel:await warmLevel(mint),feedLevel:await feedLevel(mint)});
   }
   let tx=null;
   for(const endpoint of RPCS)try{
    const response=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({jsonrpc:"2.0",id:1,method:"getTransaction",params:[body.signature,{encoding:"jsonParsed",commitment:"confirmed",maxSupportedTransactionVersion:0}]}),signal:AbortSignal.timeout(6500)});
    const json=await response.json();if(json.result){tx=json.result;break;}
   }catch{}
   if(!tx)return out({status:"pending"});
   if(!tx.meta||tx.meta.err)throw Error("WARM payment failed");
   const keys=tx.transaction.message.accountKeys;
   if(!keys.some(k=>k.pubkey===owner&&k.signer))throw Error("Payment wallet mismatch");
   const instructions=tx.transaction.message.instructions;
   const newMemo=instructions.some(i=>i.program==="spl-memo"&&i.parsed==="VHouse DEVELOPMENT "+eggAction+" "+mint);
   const hasDevelopmentMemo=instructions.some(i=>i.program==="spl-memo"&&typeof i.parsed==="string"&&i.parsed.startsWith("VHouse DEVELOPMENT "));
   const transfers=instructions.filter(i=>i.program==="system"&&i.parsed?.type==="transfer"&&i.parsed.info.source===owner);
   const amount=destination=>transfers.filter(i=>i.parsed.info.destination===destination).reduce((sum,i)=>sum+Number(i.parsed.info.lamports),0);
   const bankAmount=amount(BANK_WALLET),serviceAmount=amount(DEVELOPMENT_WALLET),deposit=amount(mint),total=bankAmount+serviceAmount+deposit;
   const part=Math.floor(total/3);
   const validLegacy=!hasDevelopmentMemo&&legacyDevelopment(tx)&&part>0&&bankAmount===part&&serviceAmount===part&&deposit===total-2*part;
   if(transfers.length!==3||!(newMemo?validDevelopmentSplit(total,bankAmount,serviceAmount,deposit):validLegacy))throw Error("WARM payment split mismatch");
   if(newMemo)await verifyDevelopmentPrice(total,eggAction==="MAX WARM"?1.50:.75);
   const index=keys.findIndex(k=>k.pubkey===mint);
   const before=tx.meta.preBalances[index],after=tx.meta.postBalances[index];
   if(index<0||after-before!==deposit)throw Error("Egg deposit mismatch");
   const entry=check(await admin.rpc("vhouse_egg_breed_confirm_warm",{p_player:user,p_mint:mint,p_signature:body.signature,p_deposit:deposit,p_before:before,p_after:after,p_total:total,p_time:tx.blockTime?new Date(tx.blockTime*1000).toISOString():null,p_action:eggAction}));
   return out({status:"confirmed",entry,warmLevel:await warmLevel(mint),feedLevel:await feedLevel(mint)});
  }
  if(body.action==="log_action"){
   if(body.eggAction==="WARM"||body.eggAction==="MAX WARM"||body.eggAction==="FEED")throw Error("WARM payment confirmation required");
   if(!owner||account?.active_egg!==mint)throw Error("Active Egg not found");
   const entry=check(await admin.rpc("vhouse_egg_breed_log_action",{p_player:user,p_mint:mint,p_action:body.eggAction}));
   return out({entry});
  }
  if(body.action==="load"){
   const egg=check(await admin.from("vhouse_egg_breed").select("*").eq("mint_address",mint).eq("mint_status","confirmed").maybeSingle());
   if(!egg)throw Error("VHouse Egg not found.");
   const mintAccount=(await rpc("getAccountInfo",[mint,{encoding:"jsonParsed",commitment:"confirmed"}]))?.value;
   const mintInfo=mintAccount?.data?.parsed?.info;
   if(mintAccount?.owner!==TOKEN||mintInfo?.decimals!==0||String(mintInfo?.supply)!=="1")throw Error("Egg NFT not found on Solana.");
   const holdsEgg=a=>a?.owner===TOKEN&&a?.data?.parsed?.info?.owner===owner&&a?.data?.parsed?.info?.mint===mint&&a?.data?.parsed?.info?.tokenAmount?.amount==="1";
   const direct=(await rpc("getAccountInfo",[body.tokenAccount,{encoding:"jsonParsed",commitment:"confirmed"}]))?.value;
   if(!holdsEgg(direct)){
    const held=(await rpc("getTokenAccountsByOwner",[owner,{mint},{encoding:"jsonParsed",commitment:"confirmed"}]))?.value||[];
    if(!held.some(item=>holdsEgg(item.account)))throw Error("Connected Phantom wallet does not own this Egg.");
   }
   await setActiveEgg(mint);
   return out({...view(egg),ownerWallet:owner,lamports:mintAccount.lamports,warmLevel:await warmLevel(mint),feedLevel:await feedLevel(mint)});
  }
  if(body.action==="quote"){
   const priceResponse=await fetch(url+"/functions/v1/sol-price",{headers:{apikey:anon,Authorization:"Bearer "+anon},signal:AbortSignal.timeout(15000)});
   const price=Number((await priceResponse.json()).usd);
   if(!priceResponse.ok||!Number.isFinite(price)||price<=0)throw Error("SOL/USD quote unavailable");
   const quote={serviceWallet,feeLamports:Math.ceil(.75/price*1e9),solUSD:price};
   const previous=check(await admin.from("vhouse_egg_breed").select("mint_sequence").eq("mint_status","confirmed").order("mint_sequence",{ascending:false}).limit(1));
   const row={mint_address:mint,mint_sequence:Number(previous?.[0]?.mint_sequence||0)+1};
   const name=artwork(row),metadataUri=(await metadataBlock(row)).uri;
   return out({mintAddress:mint,ownerWallet:owner,name,metadataUri,imageUri:image(row),quote});
  }
  if(body.action!=="verify")throw Error("Unknown mint action");
  if(!sig(body.signature))throw Error("Invalid mint signature");
  const existing=check(await admin.from("vhouse_egg_breed").select("*").eq("mint_address",mint).eq("owner_account_id",user).eq("owner_wallet",owner).eq("mint_status","confirmed").maybeSingle());
  if(existing){
   if(existing.mint_signature!==body.signature)throw Error("Mint signature mismatch");
   const info=(await rpc("getAccountInfo",[mint,{encoding:"jsonParsed",commitment:"finalized"}]))?.value;
   await setActiveEgg(mint);
   return out({...view(existing),lamports:info?.lamports??null,warmLevel:await warmLevel(mint),feedLevel:await feedLevel(mint)});
  }
  const quote=body.quote;
  const row={mint_address:mint,owner_wallet:owner,name:body.name,metadata_uri:body.metadataUri,mint_quote:{serviceWallet,feeLamports:quote.feeLamports}};
  const verified=await verify(row,body.signature);
  if(!verified)return out({status:"pending"});
  const metadata=await metadataBlock(row);
  if(row.metadata_uri===metadata.uri)await publish(row);
  row.mint_quote.solUSD=quote.solUSD;
  const saved=check(await admin.rpc("vhouse_egg_breed_confirm_mint",{p_player:user,p_mint:mint,p_wallet:owner,p_signature:body.signature,p_metadata_uri:row.metadata_uri,p_image_uri:image(row),p_quote:row.mint_quote}));
  if(saved.owner_account_id!==user||saved.owner_wallet!==owner||saved.mint_signature!==body.signature)throw Error("Mint record mismatch");
  await setActiveEgg(mint);
  return out({...view(saved),lamports:verified.lamports,warmLevel:await warmLevel(mint),feedLevel:await feedLevel(mint)});
 }catch(e){return out({error:String(e?.message||e).slice(0,250)},400);}
});