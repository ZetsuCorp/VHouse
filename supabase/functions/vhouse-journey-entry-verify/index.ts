import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.4";
import { Connection, PublicKey } from "npm:@solana/web3.js@1.98.4";

const TREASURY = "CT1fjjJMaNb2jgwH7rnuyiLcASmtmdRzSw7tQv8VXaRK";
const JOURNEY_BANK = "B7kCUVJs6XjKKgXhnMHutvyRKteqMo7zzyYsVvCUMDLL";
const JOURNEY_STAGE_CENTS = [65,65,75,95,105,115,125,125,145,150];
async function journeyQuoteToken(payload: string, secret: string) {
  const key = await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  const digest = await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(payload));
  return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
}
function journeyQuotePayload(player: string, wallet: string, mission: string, stage: number, amount: number, expires: number, card: string, mint: string, development: number, serviceAmount: number) {
  return JSON.stringify([player,wallet,mission,stage,amount,expires,card,mint,development,serviceAmount,JOURNEY_BANK,TREASURY]);
}
async function ownsJourneyNFT(wallet: string, mint: string) {
  const ownerKey=new PublicKey(wallet),mintKey=new PublicKey(mint);
  const urls=[...new Set([Deno.env.get("SOLANA_RPC_URL"),"https://api.mainnet-beta.solana.com","https://api.mainnet.solana.com","https://solana-rpc.publicnode.com"].filter(Boolean))] as string[];
  for(const url of urls){
    try{
      const rpc=new Connection(url,"confirmed");
      const info=await rpc.getAccountInfo(mintKey,"confirmed");
      if(!info)continue;
      if(info.owner.toBase58()==="CoREENxT6tW1HoK8ypY1SxRMZTcVPm7R94rH4PZNhX7d"){
        // Core AssetV1: discriminator followed by the 32-byte owner.
        if(info.data.length>=33 && info.data[0]===1)
          return new PublicKey(info.data.subarray(1,33)).equals(ownerKey);
        return false;
      }
      if(info.owner.toBase58()!=="TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb")return false;
      const accounts=await rpc.getParsedTokenAccountsByOwner(ownerKey,{mint:mintKey},"confirmed");
      return accounts.value.some(row=>{
        const i=row.account.data.parsed?.info;
        return i?.owner===wallet&&i?.mint===mint&&i?.tokenAmount?.amount==="1"&&i?.tokenAmount?.decimals===0;
      });
    }catch(error){console.warn("[journey-payment] ownership lookup:",String(error));}
  }
  throw Error("SOLANA_RPC_UNAVAILABLE");
}
const RAID_TREASURY = TREASURY;
const RAID_USD_CENTS = [300,500,1000,1500,2000,2500];
const RAID_BANK = JOURNEY_BANK;
function raidQuote(q:any,wallet:string){return reply({quoteId:q.id,lamports:Number(q.amount_lamports),usdCents:q.usd_cents,treasury:RAID_TREASURY,bank:RAID_BANK,walletAddress:wallet,cardId:q.card_id,mintAddress:q.mint_address,vcardLamports:Number(q.vcard_lamports),bankLamports:Number(q.bank_lamports),serviceLamports:Number(q.service_lamports),verified:!!q.verified_at,signature:q.signature||"",expiresAt:q.expires_at});}
const MEMO_PROGRAM = "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr";
const CORS = {
  "Access-Control-Allow-Origin": "https://zetsucorp.github.io",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
function reply(data: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(data), {
    status, headers: { ...CORS, "Content-Type": "application/json" },
  });
}
async function readConfirmedTransaction(signature: string) {
  // Reuse VHouse's existing Solana RPC strategy; no Solscan dependency.
  const urls = [...new Set([
    Deno.env.get("SOLANA_RPC_URL"),
    "https://api.mainnet-beta.solana.com",
    "https://api.mainnet.solana.com",
    "https://solana-rpc.publicnode.com",
  ].filter(Boolean))] as string[];
  let reachable = false;
  for (const url of urls) {
    try {
      const rpc = new Connection(url, "confirmed");
      const tx = await rpc.getParsedTransaction(signature, {
        commitment: "confirmed", maxSupportedTransactionVersion: 0,
      });
      reachable = true;
      if (tx) return tx;
    } catch (error) {
      console.warn("[journey-payment] RPC receipt lookup:", String(error));
    }
  }
  if (!reachable) throw Error("SOLANA_RPC_UNAVAILABLE");
  return null;
}

async function raidSolPrice() {
  const providers=[
    {url:"https://api.coinbase.com/v2/prices/SOL-USD/spot",read:(o:any)=>o?.data?.amount},
    {url:"https://api.kraken.com/0/public/Ticker?pair=SOLUSD",
      read:(o:any)=>(Object.values(o?.result||{})[0] as any)?.c?.[0]},
    {url:"https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd",
      read:(o:any)=>o?.solana?.usd},
  ];
  for(const provider of providers) {
    try{
      const r=await fetch(provider.url,{headers:{accept:"application/json"},
        cache:"no-store",signal:AbortSignal.timeout(6000)});
      if(!r.ok)continue;
      const p=Number(provider.read(await r.json()));
      if(Number.isFinite(p)&&p>0)return p;
    }catch(error){console.warn("[raid-entry] SOL quote provider:",String(error));}
  }
  throw Error("RAID_ENTRY_PRICE_UNAVAILABLE");
}
async function raidEntry(reqBody:any, db:ReturnType<typeof createClient>, playerId:string) {
  const action=reqBody?.action;
  const cardId=typeof reqBody?.cardId==="string"?reqBody.cardId.trim():"";
  const level=Number(reqBody?.level||1);
  const quoteId=typeof reqBody?.quoteId==="string"?reqBody.quoteId.trim():"";
  const signature=typeof reqBody?.signature==="string"?reqBody.signature.trim():"";
  const {data:account,error:accountError}=await db.from("vhouse_accounts")
    .select("wallet_address").eq("id",playerId).maybeSingle();
  if(accountError)throw Error("PLAYER_WALLET_LOOKUP_FAILED");
  const wallet=account?.wallet_address;
  if(!wallet)return reply({error:"PLAYER_WALLET_NOT_LINKED"},409);

  if(action==="quote") {
    const usdCents=Number(reqBody?.usdCents);
    if(!RAID_USD_CENTS.includes(usdCents)||!cardId || cardId.length>200 || !Number.isInteger(level) || level<1 || level>3)
      return reply({error:"INVALID_RAID_ENTRY"},400);
    // Check eligibility BEFORE asking Phantom for money.
    const [active,journey,inventory,profile,card]=await Promise.all([
      db.from("vhouse_raid_records").select("id").eq("player_id",playerId)
        .in("status",["ACTIVE","RESULTS_READY"]).limit(1),
      db.from("vhouse_vcard_journey_states").select("card_id")
        .eq("player_id",playerId).eq("card_id",cardId)
        .in("status",["ON_JOURNEY","RESULTS_READY"]).limit(1),
      db.from("vhouse_player_inventory").select("quantity")
        .eq("player_id",playerId).eq("type","VCard").eq("thing",cardId)
        .gt("quantity",0).limit(1),
      db.from("vhouse_accounts").select("active_vcard_id,active_vcard_snapshot")
        .eq("id",playerId).maybeSingle(),
      db.from("vcard_list").select("mint_address").eq("card_id",cardId).maybeSingle(),
    ]);
    if(active.error||journey.error||inventory.error||profile.error||card.error)
      throw Error("RAID_ENTRY_LOOKUP_FAILED");
    if(active.data?.length)return reply({error:"RAID_ALREADY_ACTIVE"},409);
    if(journey.data?.length)return reply({error:"VCARD_ON_JOURNEY"},409);
    const external=profile.data?.active_vcard_id===cardId &&
      profile.data?.active_vcard_snapshot?.id===cardId &&
      profile.data?.active_vcard_snapshot?.external===true;
    if(!inventory.data?.length&&!external)return reply({error:"VCARD_NOT_OWNED"},409);
    const mint=String(inventory.data?.length?card.data?.mint_address||"":profile.data?.active_vcard_snapshot?.mint_address||"");
    if(!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(mint)||[wallet,RAID_TREASURY,RAID_BANK].includes(mint)||String(reqBody?.mintAddress||"")!==mint||(external&&!inventory.data?.length&&cardId!=="nft:"+mint))return reply({error:"INVALID_VCARD_MINT"},400);
    try{new PublicKey(mint);}catch{return reply({error:"INVALID_VCARD_MINT"},400);}
    if(!await ownsJourneyNFT(wallet,mint))return reply({error:"VCARD_NOT_OWNED_ONCHAIN"},403);
    // One unused verified entry remains spendable, preventing an accidental second payment.
    const {data:paid,error:paidError}=await db.from("vhouse_raid_entry_payments")
      .select("*")
      .eq("player_id",playerId).eq("card_id",cardId).eq("raid_level",level)
      .eq("wallet_address",wallet).not("verified_at","is",null)
      .is("consumed_at",null).order("created_at",{ascending:false}).limit(1);
    if(paidError)throw Error("RAID_ENTRY_LOOKUP_FAILED");
    if(paid?.length) {
      const q=paid[0];
      if(q.mint_address&&q.mint_address!==mint)return reply({error:"RAID_ENTRY_VCARD_MISMATCH"},409);
      return raidQuote(q,wallet);
    }
    // Resume a previously submitted transaction, even when the selector has changed.
    const {data:submitted,error:submittedError}=await db.from("vhouse_raid_entry_payments")
      .select("*").eq("player_id",playerId).eq("card_id",cardId).eq("raid_level",level)
      .eq("wallet_address",wallet).eq("mint_address",mint)
      .not("signature","is",null).is("verified_at",null).is("consumed_at",null)
      .order("created_at",{ascending:false}).limit(1);
    if(submittedError)throw Error("RAID_ENTRY_LOOKUP_FAILED");
    if(submitted?.length)return raidQuote(submitted[0],wallet);
    const {data:pending,error:pendingError}=await db.from("vhouse_raid_entry_payments")
      .select("*").eq("player_id",playerId).eq("card_id",cardId).eq("raid_level",level)
      .eq("wallet_address",wallet).eq("usd_cents",usdCents).eq("mint_address",mint).is("consumed_at",null)
      .is("verified_at",null).gt("expires_at",new Date().toISOString())
      .order("created_at",{ascending:false}).limit(1);
    if(pendingError)throw Error("RAID_ENTRY_LOOKUP_FAILED");
    let q=pending?.[0];
    if(!q){
      const price=await raidSolPrice();
      const lamports=Math.ceil(usdCents*1e7/price);
      if(!Number.isSafeInteger(lamports)||lamports<10)throw Error("RAID_ENTRY_PRICE_UNAVAILABLE");
      const bankLamports=Math.floor(lamports/10),serviceLamports=Math.floor(lamports/5),vcardLamports=lamports-bankLamports-serviceLamports;
      const {data, error}=await db.from("vhouse_raid_entry_payments")
        .insert({player_id:playerId,card_id:cardId,raid_level:level,
          usd_cents:usdCents,sol_usd:price,amount_lamports:lamports,
          mint_address:mint,bank_wallet:RAID_BANK,vcard_lamports:vcardLamports,bank_lamports:bankLamports,service_lamports:serviceLamports,
          wallet_address:wallet,destination_wallet:RAID_TREASURY,
          expires_at:new Date(Date.now()+15*60_000).toISOString()})
        .select("*").single();
      if(error)throw Error("RAID_ENTRY_QUOTE_FAILED");
      q=data;
    }
    return raidQuote(q,wallet);
  }
  if(action!=="verify"&&action!=="submit")return reply({error:"INVALID_RAID_ENTRY"},400);
  if(!/^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(quoteId)||
     !/^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(signature))
    return reply({error:"INVALID_PAYMENT_RECEIPT"},400);
  const {data:q,error:qError}=await db.from("vhouse_raid_entry_payments")
    .select("*").eq("id",quoteId).eq("player_id",playerId).maybeSingle();
  if(qError)throw Error("RAID_ENTRY_LOOKUP_FAILED");
  if(!q||q.wallet_address!==wallet||(!RAID_USD_CENTS.includes(q.usd_cents)&&q.usd_cents!==75)||
      q.destination_wallet!==RAID_TREASURY)
    return reply({error:"RAID_ENTRY_QUOTE_MISMATCH"},409);
  if(q.signature&&q.signature!==signature)
    return reply({error:"PAYMENT_ALREADY_ASSIGNED"},409);
  if(q.verified_at)return reply({verified:true,signature,quoteId:q.id,consumed:!!q.consumed_at});
  const {data:existing,error:existingError}=await db.from("vhouse_raid_entry_payments")
    .select("id").eq("signature",signature).maybeSingle();
  if(existingError)throw Error("RAID_ENTRY_LOOKUP_FAILED");
  if(existing&&existing.id!==quoteId)return reply({error:"PAYMENT_ALREADY_ASSIGNED"},409);
  if(action==="submit"){
    if(!q.signature){
      const {data:submitted,error:submitError}=await db.from("vhouse_raid_entry_payments")
        .update({signature}).eq("id",q.id).is("signature",null).is("consumed_at",null)
        .select("id").maybeSingle();
      if(submitError)throw Error("PAYMENT_RECORD_FAILED");
      if(!submitted)return reply({error:"PAYMENT_ALREADY_ASSIGNED"},409);
    }
    return reply({submitted:true,signature,quoteId:q.id});
  }
  const tx=await readConfirmedTransaction(signature);
  if(!tx)return reply({verified:false,error:"PAYMENT_CONFIRMATION_PENDING"},202);
  if(!tx.meta||tx.meta.err!==null){
    if(q.signature===signature){
      const {error:clearError}=await db.from("vhouse_raid_entry_payments").update({signature:null})
        .eq("id",q.id).eq("signature",signature).is("verified_at",null).is("consumed_at",null);
      if(clearError)throw Error("PAYMENT_RECORD_FAILED");
    }
    return reply({error:"PAYMENT_FAILED_ONCHAIN"},409);
  }
  const keys=tx.transaction.message.accountKeys;
  const ownerSigned=keys.some(k=>k.signer&&k.pubkey.toBase58()===wallet);
  const transfers=q.usd_cents===75?[[RAID_TREASURY,Number(q.amount_lamports)]]:[[q.mint_address,Number(q.vcard_lamports)],[RAID_BANK,Number(q.bank_lamports)],[RAID_TREASURY,Number(q.service_lamports)]];
  const payment=transfers.every(([destination,amount])=>tx.transaction.message.instructions.some(ix=>
    "parsed" in ix && ix.program==="system" && ix.parsed?.type==="transfer" &&
    ix.parsed?.info?.source===wallet && ix.parsed?.info?.destination===destination &&
    Number(ix.parsed?.info?.lamports)===amount));
  const expectedMemo="VHOUSE:RAID:"+q.id;
  const memo=tx.transaction.message.instructions.some(ix=>
    ix.programId.toBase58()===MEMO_PROGRAM && "parsed" in ix &&
    (ix.parsed===expectedMemo||ix.parsed?.info?.memo===expectedMemo));
  const paidAt=(tx.blockTime||0)*1000;
  const timeValid=paidAt>=new Date(q.created_at).getTime()-60000 &&
    paidAt<=new Date(q.expires_at).getTime();
  if(!ownerSigned||!payment||!memo||!timeValid)
    return reply({error:"PAYMENT_RECEIPT_MISMATCH"},409);
  const {data:confirmed,error:updateError}=await db.from("vhouse_raid_entry_payments")
    .update({signature,verified_at:new Date().toISOString()})
    .eq("id",q.id).is("verified_at",null).is("consumed_at",null)
    .select("id").maybeSingle();
  if(updateError) {
    if(updateError.code==="23505")return reply({error:"PAYMENT_ALREADY_ASSIGNED"},409);
    throw Error("PAYMENT_RECORD_FAILED");
  }
  if(!confirmed) {
    const {data:again}=await db.from("vhouse_raid_entry_payments")
      .select("signature,verified_at").eq("id",q.id).maybeSingle();
    if(again?.signature===signature&&again?.verified_at)
      return reply({verified:true,signature,quoteId:q.id});
    return reply({error:"PAYMENT_ALREADY_ASSIGNED"},409);
  }
  return reply({verified:true,signature,quoteId:q.id});
}
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return reply({ error: "METHOD_NOT_ALLOWED" }, 405);
  try {
    const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    if (!token) return reply({ error: "SIGN_IN_REQUIRED" }, 401);
    const url = Deno.env.get("SUPABASE_URL");
    const anon = Deno.env.get("SUPABASE_ANON_KEY");
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !anon || !service) throw Error("SUPABASE_NOT_CONFIGURED");
    const authClient = createClient(url, anon, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: auth, error: authError } = await authClient.auth.getUser(token);
    if (authError || !auth.user?.id) return reply({ error: "SIGN_IN_REQUIRED" }, 401);
    const body = await req.json().catch(() => null);
    if(body?.kind==="RAID_ENTRY"){
      const db=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
      return await raidEntry(body,db,auth.user.id);
    }
    const missionId = typeof body?.missionId === "string" ? body.missionId.trim() : "";
    const signature = typeof body?.signature === "string" ? body.signature.trim() : "";
    if (!/^JR-[A-Z0-9-]{5,90}$/.test(missionId) ||
        (body?.action !== "quote" && !/^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(signature))) {
      return reply({ error: "INVALID_PAYMENT_RECEIPT" }, 400);
    }
    const db = createClient(url, service, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: account, error: accountError } = await db
      .from("vhouse_accounts").select("wallet_address,active_vcard_id,active_vcard_snapshot")
      .eq("id", auth.user.id).maybeSingle();
    if (accountError) throw Error("PLAYER_WALLET_LOOKUP_FAILED");
    const owner = account?.wallet_address;
    if (!owner) return reply({ error: "PLAYER_WALLET_NOT_LINKED" }, 409);

    const stage = Number(body?.stageId);
    const quoted = body?.action === "quote" || body?.action === "verify";
    if (!quoted || !Number.isInteger(stage) || stage < 1 || stage > 10)
      return reply({error:"INVALID_STAGE_OR_ACTION"},400);
    const cardId=String(body?.cardId||"");
    const mint=String(body?.mintAddress||"");
    if(!cardId||cardId.length>200||!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(mint)||[TREASURY,JOURNEY_BANK,owner].includes(mint))
      return reply({error:"INVALID_VCARD_MINT"},400);
    try{new PublicKey(mint);}catch{return reply({error:"INVALID_VCARD_MINT"},400);}
    if(body.action==="quote"){
      const [inventory,card]=await Promise.all([
        db.from("vhouse_player_inventory").select("thing").eq("player_id",auth.user.id).eq("thing",cardId).eq("type","VCard").gt("quantity",0).limit(1).maybeSingle(),
        db.from("vcard_list").select("mint_address").eq("card_id",cardId).maybeSingle()
      ]);
      if(inventory.error||card.error)throw Error("PAYMENT_LOOKUP_FAILED");
      const snapshot=account?.active_vcard_snapshot;
      const external=account?.active_vcard_id===cardId&&snapshot?.external===true&&snapshot?.id===cardId&&snapshot?.mint_address===mint&&cardId==="nft:"+mint;
      if(!(inventory.data&&card.data?.mint_address===mint)&&!external)
        return reply({error:"VCARD_NOT_OWNED"},403);
      if(!await ownsJourneyNFT(owner,mint))return reply({error:"VCARD_NOT_OWNED_ONCHAIN"},403);
      const price=await raidSolPrice();
      const usdCents=JOURNEY_STAGE_CENTS[stage-1];
      const lamports=Math.ceil(usdCents*1e7/price);
      const serviceLamports=Math.floor(lamports/3);
      const developmentLamports=lamports-2*serviceLamports;
      if(![developmentLamports,serviceLamports,lamports].every(n=>Number.isSafeInteger(n)&&n>0))
        throw Error("JOURNEY_ENTRY_PRICE_UNAVAILABLE");
      const expiresAt=Date.now()+15*60_000;
      const quoteToken=await journeyQuoteToken(journeyQuotePayload(auth.user.id,owner,missionId,stage,lamports,expiresAt,cardId,mint,developmentLamports,serviceLamports),service);
      return reply({usdCents,lamports,expiresAt,quoteToken,walletAddress:owner,treasury:TREASURY,bank:JOURNEY_BANK,cardId,mintAddress:mint,developmentLamports,serviceLamports});
    }
    const amount=Number(body?.lamports);
    const developmentLamports=Number(body?.developmentLamports);
    const serviceLamports=Number(body?.serviceLamports);
    const expiresAt=Number(body?.expiresAt);
    const quoteToken=String(body?.quoteToken||"");
    if(![amount,developmentLamports,serviceLamports,expiresAt].every(n=>Number.isSafeInteger(n)&&n>0)||
       (serviceLamports!==Math.floor(amount/3)||developmentLamports!==amount-2*serviceLamports)||
       !/^[a-f0-9]{64}$/.test(quoteToken)||
       quoteToken!==await journeyQuoteToken(journeyQuotePayload(auth.user.id,owner,missionId,stage,amount,expiresAt,cardId,mint,developmentLamports,serviceLamports),service))
      return reply({error:"JOURNEY_ENTRY_QUOTE_MISMATCH"},409);
    const {data:saved,error:savedError}=await db.from("vhouse_journey_entry_payments")
      .select("player_id,mission_id,stage_id,consumed_at,card_id,mint_address,amount_lamports,vcard_lamports,bank_lamports,service_lamports")
      .eq("signature",signature).maybeSingle();
    if(savedError)throw Error("PAYMENT_LOOKUP_FAILED");
    if(saved){
      if(saved.player_id!==auth.user.id||saved.mission_id!==missionId||saved.stage_id!==stage||saved.card_id!==cardId||saved.mint_address!==mint||
        Number(saved.amount_lamports)!==amount||Number(saved.vcard_lamports)!==developmentLamports||Number(saved.bank_lamports)!==serviceLamports||Number(saved.service_lamports)!==serviceLamports)
        return reply({error:"PAYMENT_ALREADY_ASSIGNED"},409);
      return reply({verified:true,signature,consumed:!!saved.consumed_at});
    }

    const tx = await readConfirmedTransaction(signature);
    if (!tx) return reply({ verified: false, error: "PAYMENT_CONFIRMATION_PENDING" }, 202);
    if (!tx.meta || tx.meta.err !== null) return reply({ error: "PAYMENT_FAILED_ONCHAIN" }, 409);
    const keys = tx.transaction.message.accountKeys;
    const ownerSigned = keys.some(k => k.signer && k.pubkey.toBase58() === owner);
    const instructions = tx.transaction.message.instructions;
    const payment = [[mint,developmentLamports],[JOURNEY_BANK,serviceLamports],[TREASURY,serviceLamports]].every(([destination,lamports])=>
      instructions.some(ix=>"parsed" in ix && ix.program==="system" && ix.parsed?.type==="transfer" &&
        ix.parsed?.info?.source===owner && ix.parsed?.info?.destination===destination &&
        Number(ix.parsed?.info?.lamports)===lamports));
    const expectedMemo = "VHOUSE:JOURNEY:" + missionId + ":" + stage + ":" + quoteToken;
    const memo = instructions.some(ix =>
      ix.programId.toBase58() === MEMO_PROGRAM &&
      "parsed" in ix &&
      (ix.parsed === expectedMemo || ix.parsed?.info?.memo === expectedMemo)
    );
    const now = Math.floor(Date.now() / 1000);
    const timeValid = typeof tx.blockTime === "number" &&
      tx.blockTime <= now + 60 && tx.blockTime*1000 >= expiresAt-16*60_000 && tx.blockTime*1000 <= expiresAt;
    if (!ownerSigned || !payment || !memo || !timeValid) {
      return reply({ error: "PAYMENT_RECEIPT_MISMATCH" }, 409);
    }
    const { error: insertError } = await db
      .from("vhouse_journey_entry_payments")
      .insert({
        signature, player_id: auth.user.id, mission_id: missionId,
        source_wallet: owner, destination_wallet: TREASURY,
        amount_lamports: amount, stage_id: stage, card_id: cardId, mint_address: mint,
        bank_wallet: JOURNEY_BANK, vcard_lamports: developmentLamports, bank_lamports: serviceLamports, service_lamports: serviceLamports,
      });
    if (insertError) {
      if (insertError.code === "23505") return reply({ error: "PAYMENT_ALREADY_ASSIGNED" }, 409);
      throw Error("PAYMENT_RECORD_FAILED");
    }
    return reply({ verified: true, signature, consumed: false });
  } catch (error) {
    console.error("[journey-payment]", String(error));
    const code = error instanceof Error ? error.message : "";
    const allowed = new Set([
      "SOLANA_RPC_UNAVAILABLE", "PAYMENT_LOOKUP_FAILED", "PAYMENT_RECORD_FAILED",
      "PLAYER_WALLET_LOOKUP_FAILED", "SUPABASE_NOT_CONFIGURED",
      "RAID_ENTRY_LOOKUP_FAILED", "RAID_ENTRY_QUOTE_FAILED",
      "RAID_ENTRY_PRICE_UNAVAILABLE", "JOURNEY_ENTRY_PRICE_UNAVAILABLE",
    ]);
    return reply({ error: allowed.has(code) ? code : "PAYMENT_VERIFICATION_UNAVAILABLE" }, 503);
  }
});