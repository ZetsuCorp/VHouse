import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.4";
import { Connection, PublicKey, TransactionInstruction, TransactionMessage } from "npm:@solana/web3.js@1.98.4";
import { TOKEN_PROGRAM_ID,TOKEN_2022_PROGRAM_ID,getAssociatedTokenAddressSync,createTransferInstruction,unpackMint } from "npm:@solana/spl-token@0.4.14";
const MINT=new PublicKey("ETvGFek4eDeHP7iC7yceGpduTRypHpsUT6tybwMXpump");
const TREASURY=new PublicKey("CT1fjjJMaNb2jgwH7rnuyiLcASmtmdRzSw7tQv8VXaRK");
const PRICES:Record<string,number>={"Lucky Stone":300,"Stage Ticket":300,"Emergency Recall Ticket":500};
const CORS={"Access-Control-Allow-Origin":"https://zetsucorp.github.io","Access-Control-Allow-Headers":"authorization, apikey, x-client-info, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{...CORS,"Content-Type":"application/json"}});
function unitsForUsdCents(usdCents: bigint, price: number, decimals: number) {
  // Exact integer unit conversion; round up by less than one token atomic unit.
  const m = String(price).match(/^(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/i);
  if (!m) throw Error("CRYPTO_MARKET_UNAVAILABLE");
  const digits = BigInt(m[1] + (m[2] || ""));
  const exponent = Number(m[3] || 0) - (m[2] || "").length;
  if (!Number.isInteger(exponent) || Math.abs(exponent) > 40) throw Error("CRYPTO_MARKET_UNAVAILABLE");
  const num = exponent > 0 ? digits * 10n ** BigInt(exponent) : digits;
  const den = exponent < 0 ? 10n ** BigInt(-exponent) : 1n;
  if (num <= 0n) throw Error("CRYPTO_MARKET_UNAVAILABLE");
  return (usdCents * den * 10n ** BigInt(decimals) +
    100n * num - 1n) / (100n * num);
}
// Load the existing VHouse market module, unchanged, in the Shop edge runtime.
let sharedMarket: Promise<any> | undefined;
async function getShopMarket() {
  if (!sharedMarket) {
    sharedMarket = (async () => {
      const host = globalThis as any;
      if (!host.window) host.window = host;
      const client = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
        auth: { persistSession: false, autoRefreshToken: false }
      });
      host.window.VHouseAuth = { ready: Promise.resolve(), getClient: () => client };
      await import("../../../assets/vhouse-market-data.js");
      const api = host.window.VHouseMarketData;
      return { market: api.create(), asset: api.assets.find((a: {mint:string}) => a.mint === MINT.toBase58()), freshMarket:()=>api.create(), solAsset:api.assets.find((a:{symbol:string})=>a.symbol==="SOL") };
    })();
  }
  return sharedMarket;
}

// Follow the established VHouse RPC fallback order; exclude PublicNode from
// indexed receipt/recovery requests, even if it is the configured endpoint.
const rpcUrls=[...new Set([Deno.env.get("SOLANA_RPC_URL"),"https://api.mainnet-beta.solana.com","https://api.mainnet.solana.com","https://solana-rpc.publicnode.com"].filter(Boolean))] as string[];
async function rpcRead<T>(read:(chain:Connection)=>Promise<T>):Promise<T>{
 let failure:unknown;
 for(const url of rpcUrls){
  try{return await read(new Connection(url,"confirmed"));}
  catch(error){failure=error;console.warn("[shop-awt] RPC read failed:",error instanceof Error?error.name:"RPC error");}
 }
 throw Error("SOLANA_RPC_UNAVAILABLE");
}
async function readReceipt(signature:string){
 let reachable=false;
 for(const url of rpcUrls){
  if(url.toLowerCase().includes("publicnode"))continue;
  try{
   const tx=await new Connection(url,"confirmed").getTransaction(signature,{commitment:"finalized",maxSupportedTransactionVersion:0});
   reachable=true;
   if(tx)return tx;
  }catch(error){console.warn("[shop-awt] receipt lookup unavailable");}
 }
 if(!reachable)throw Error("SHOP_RECEIPT_RPC_UNAVAILABLE");
 return null;
}
const PUMP="6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P";
const AMM="pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA";
const MEMO="MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr";
const WSOL=new PublicKey("So11111111111111111111111111111111111111112");
function raidMemo(id:string){return "VHOUSE:RAID-STONE:"+id;}
function base58Bytes(value:string){
 const alphabet="123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
 let n=0n;
 for(const c of value){const digit=alphabet.indexOf(c);if(digit<0)throw Error("SHOP_PAYMENT_RECEIPT_MISMATCH");n=n*58n+BigInt(digit);}
 const bytes:number[]=[];
 while(n>0n){bytes.unshift(Number(n&255n));n>>=8n;}
 for(const c of value){if(c!=="1")break;bytes.unshift(0);}
 return Uint8Array.from(bytes);
}
async function isBuy(data:Uint8Array){
 for(const name of ["buy","buy_exact_sol_in","buy_exact_quote_in"]){
  const discriminator=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode("global:"+name))).slice(0,8);
  if(data.length>=24&&discriminator.every((v,i)=>data[i]===v))return true;
 }
 return false;
}
// The quote binds a specific player, linked wallet and $3 SOL input to one swap.
// Check the actual successful Pump buy and its inner transfers, not a client-reported balance.
async function verifyRaidStoneSwap(db:any,q:any,tx:any){
 const mismatch=()=>{throw Error("SHOP_PAYMENT_RECEIPT_MISMATCH");};
 const owner=new PublicKey(q.wallet_address);
 const {data:account,error}=await db.from("vhouse_accounts").select("wallet_address").eq("id",q.player_id).single();
 if(error||account?.wallet_address!==q.wallet_address)throw Error("SHOP_WALLET_MISMATCH");
 const message=TransactionMessage.decompile(tx.transaction.message,{accountKeysFromLookups:tx.meta.loadedAddresses});
 const created=Math.floor(Date.parse(q.created_at)/1000);
 if(!message.payerKey.equals(owner)||tx.transaction.message.header.numRequiredSignatures!==1||
   typeof tx.blockTime!=="number"||tx.blockTime<created-5||tx.blockTime>created+300)mismatch();
 const memos=message.instructions.filter(ix=>ix.programId.toBase58()===MEMO&&new TextDecoder().decode(ix.data)===raidMemo(q.id));
 if(memos.length!==1)mismatch();
 const mintInfo=await rpcRead(c=>c.getAccountInfo(MINT,"confirmed"));
 const tokenProgram=mintInfo?.owner;
 if(!tokenProgram||(!tokenProgram.equals(TOKEN_PROGRAM_ID)&&!tokenProgram.equals(TOKEN_2022_PROGRAM_ID)))throw Error("AWT_MINT_UNAVAILABLE");
 const ata=getAssociatedTokenAddressSync(MINT,owner,false,tokenProgram);
 const wsolAta=getAssociatedTokenAddressSync(WSOL,owner,false,TOKEN_PROGRAM_ID);
 const trades=message.instructions.map((ix,index)=>({ix,index})).filter(({ix})=>[PUMP,AMM].includes(ix.programId.toBase58()));
 if(trades.length!==1)mismatch();
 const {ix,index}=trades[0],route=ix.programId.toBase58();
 if(!await isBuy(ix.data)||![MINT,owner,ata].every(key=>ix.keys.some(k=>k.pubkey.equals(key))))mismatch();
 if(route===AMM&&!ix.keys.some(k=>k.pubkey.equals(wsolAta)))mismatch();
 const keys=tx.transaction.message.getAccountKeys({accountKeysFromLookups:tx.meta.loadedAddresses});
 const keyAt=(i:number)=>keys.get(i)?.toBase58();
 const ataIndex=Array.from({length:keys.length},(_,i)=>i).find(i=>keyAt(i)===ata.toBase58());
 const before=tx.meta.preTokenBalances?.find((b:any)=>b.accountIndex===ataIndex&&b.mint===MINT.toBase58());
 const after=tx.meta.postTokenBalances?.find((b:any)=>b.accountIndex===ataIndex&&b.mint===MINT.toBase58());
 if(!after||after.owner!==owner.toBase58())mismatch();
 const received=BigInt(after.uiTokenAmount.amount)-BigInt(before?.uiTokenAmount.amount||"0");
 const inner=tx.meta.innerInstructions?.find((group:any)=>group.index===index)?.instructions;
 if(!Array.isArray(inner))mismatch();
 let spent=0n,credited=0n;
 for(const op of inner){
  const program=keyAt(op.programIdIndex);
  const data=base58Bytes(op.data),view=new DataView(data.buffer,data.byteOffset,data.byteLength);
  const source=keyAt(op.accounts[0]);
  if(route===PUMP&&program==="11111111111111111111111111111111"&&data.length===12&&view.getUint32(0,true)===2&&source===owner.toBase58()&&keyAt(op.accounts[1])!==source){
   spent+=view.getBigUint64(4,true);
  }
  if(program!==TOKEN_PROGRAM_ID.toBase58()&&program!==TOKEN_2022_PROGRAM_ID.toBase58())continue;
  if(data.length<9||![3,12].includes(data[0]))continue;
  const checked=data[0]===12,dest=keyAt(op.accounts[checked?2:1]),amount=view.getBigUint64(1,true);
  if(route===AMM&&program===TOKEN_PROGRAM_ID.toBase58()&&source===wsolAta.toBase58()&&dest!==source&&(!checked||keyAt(op.accounts[1])===WSOL.toBase58()))spent+=amount;
  if(program===tokenProgram.toBase58()&&dest===ata.toBase58()&&source!==dest&&(!checked||keyAt(op.accounts[1])===MINT.toBase58()))credited+=amount;
 }
 const quoted=BigInt(q.amount_atomic);
 // Allow the existing DEX's 1% slippage and rounding, not an unrelated SOL transfer.
 if(received<=0n||received!==credited||spent*100n<quoted*98n||spent*100n>quoted*102n)mismatch();
}
async function settle(db:any,q:any,signature:string){
 if(q.status==="PAID"){
  if(q.signature!==signature)throw Error("SHOP_PAYMENT_ALREADY_ASSIGNED");
 }else{
  const tx=await readReceipt(signature);
  if(!tx)return null;
  if(!tx.meta||tx.meta.err!==null)throw Error("SHOP_PAYMENT_FAILED_ONCHAIN");
  if(q.thing==="Lucky Stone"&&q.token_decimals===9){
   await verifyRaidStoneSwap(db,q,tx);
  }else{
  const message=TransactionMessage.decompile(tx.transaction.message,{
   accountKeysFromLookups:tx.meta.loadedAddresses
  });
  const owner=new PublicKey(q.wallet_address);
  const mintInfo=await rpcRead(c=>c.getAccountInfo(MINT,"confirmed"));
  const program=mintInfo?.owner;
  if(!program||(!program.equals(TOKEN_PROGRAM_ID)&&!program.equals(TOKEN_2022_PROGRAM_ID)))throw Error("AWT_MINT_UNAVAILABLE");
  const source=getAssociatedTokenAddressSync(MINT,owner,false,program);
  const destination=getAssociatedTokenAddressSync(MINT,TREASURY,false,program);
  const expected=createTransferInstruction(source,destination,owner,BigInt(q.amount_atomic),[],program);
  const matches=(ix:TransactionInstruction)=>ix.programId.equals(expected.programId)&&
   ix.keys.length===expected.keys.length&&ix.keys.every((key,i)=>key.pubkey.equals(expected.keys[i].pubkey))&&
   ix.data.length===expected.data.length&&expected.data.every((byte,i)=>byte===ix.data[i]);
  const payments=message.instructions.filter(matches);
  const keys=tx.transaction.message.getAccountKeys({accountKeysFromLookups:tx.meta.loadedAddresses});
  const destinationIndex=Array.from({length:keys.length},(_,i)=>i).find(i=>keys.get(i)?.equals(destination));
  const before=tx.meta.preTokenBalances?.find(b=>b.accountIndex===destinationIndex&&b.mint===MINT.toBase58());
  const after=tx.meta.postTokenBalances?.find(b=>b.accountIndex===destinationIndex&&b.mint===MINT.toBase58());
  if(!message.payerKey.equals(owner)||tx.transaction.message.header.numRequiredSignatures!==1||
    payments.length!==1||!after||after.owner!==TREASURY.toBase58()||
    typeof tx.blockTime!=="number"||tx.blockTime<Math.floor(Date.parse(q.created_at)/1000)||
    BigInt(after.uiTokenAmount.amount)-BigInt(before?.uiTokenAmount.amount||"0")<BigInt(q.amount_atomic))
   throw Error("SHOP_PAYMENT_RECEIPT_MISMATCH");
  }
 }
 const {data,error}=await db.rpc("vhouse_shop_awt_grant",{p_id:q.id,p_player:q.player_id,p_signature:signature});
 if(error)throw Error(error.message);
 return {...data,verified:true};
}
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:CORS});
 if(req.method!=="POST")return reply({error:"METHOD_NOT_ALLOWED"},405);
 try{
  const token=(req.headers.get("authorization")||"").replace(/^Bearer\s+/i,"");
  const url=Deno.env.get("SUPABASE_URL")!,anon=Deno.env.get("SUPABASE_ANON_KEY")!,service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const auth=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:user,error:authError}=await auth.auth.getUser(token);
  if(authError||!user.user)return reply({error:"SIGN_IN_REQUIRED"},401);
  const player=user.user.id,db=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const body=await req.json();
  const thing=String(body?.thing||"");
  if(!Object.hasOwn(PRICES,thing))return reply({error:"ITEM_NOT_FOR_SALE"},400);
  if(body.action==="verify"){
   const sig=String(body.signature||"");
   if(!/^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(sig))return reply({error:"SHOP_INVALID_SIGNATURE"},400);
   const {data:q,error}=await db.from("vhouse_shop_awt_payments").select("*").eq("id",body.quoteId).eq("player_id",player).eq("thing",thing).maybeSingle();
   if(error||!q)return reply({error:"SHOP_QUOTE_NOT_FOUND"},404);
   const result=await settle(db,q,sig);
   return reply(result||{verified:false,status:"PENDING"});
  }
  if(body.action!=="quote")return reply({error:"INVALID_ACTION"},400);
  const {data:account,error:ae}=await db.from("vhouse_accounts").select("wallet_address").eq("id",player).single();
  if(ae||!account?.wallet_address)throw Error("PLAYER_WALLET_NOT_LINKED");
  if(body.walletAddress!==account.wallet_address)throw Error("SHOP_WALLET_MISMATCH");
  const owner=new PublicKey(account.wallet_address);
  if(thing==="Lucky Stone"){
   if(body.paymentFlow!=="raid-stone-buy")throw Error("RAID_STONE_BUY_REQUIRED");
   const {freshMarket,solAsset}=await getShopMarket();
   const market=freshMarket();
   await market.refresh();
   const lamports=unitsForUsdCents(300n,market.displayPrice(solAsset),9);
   if(lamports<=0n||lamports>18446744073709551615n)throw Error("SHOP_AMOUNT_INVALID");
   const id=crypto.randomUUID();
   // Existing payment rows store the input amount in its native precision:
   // SOL (9 decimals) distinguishes this from old AWT transfer quotes (6 decimals).
   const {error}=await db.rpc("vhouse_shop_awt_reserve",{p_id:id,p_player:player,p_thing:thing,p_wallet:owner.toBase58(),p_cents:300,p_amount:lamports.toString(),p_decimals:9,p_tx:null,p_height:null});
   if(error)throw Error(error.message);
   return reply({quoteId:id,thing,usdCents:300,lamports:lamports.toString(),mint:MINT.toBase58(),walletAddress:owner.toBase58(),memo:raidMemo(id)});
  }
  const mintInfo=await rpcRead(c=>c.getAccountInfo(MINT,"confirmed"));
  const program=mintInfo?.owner;
  if(!program||(!program.equals(TOKEN_PROGRAM_ID)&&!program.equals(TOKEN_2022_PROGRAM_ID)))throw Error("AWT_MINT_UNAVAILABLE");
  const decimals=unpackMint(MINT,mintInfo,program).decimals;
  if(!Number.isInteger(decimals)||decimals<0||decimals>18)throw Error("AWT_DECIMALS_UNAVAILABLE");
  const {market,asset}=await getShopMarket();
  await market.refresh();
  const price=market.displayPrice(asset);
  const amount=unitsForUsdCents(BigInt(PRICES[thing]),price,decimals);
  if(amount<=0n||amount>18446744073709551615n)throw Error("SHOP_AMOUNT_INVALID");
  const id=crypto.randomUUID();
  const {data:q,error}=await db.rpc("vhouse_shop_awt_reserve",{p_id:id,p_player:player,p_thing:thing,p_wallet:owner.toBase58(),p_cents:PRICES[thing],p_amount:amount.toString(),p_decimals:decimals,p_tx:null,p_height:null});
  if(error)throw Error(error.message);
  return reply({quoteId:q.id,thing:q.thing,usdCents:q.usd_cents,amountAtomic:q.amount_atomic,
   decimals:q.token_decimals,mint:MINT.toBase58(),treasury:TREASURY.toBase58(),
   tokenProgram:program.toBase58(),walletAddress:q.wallet_address});
 }catch(error){console.error("[shop-awt]",String(error));return reply({error:error instanceof Error?error.message:"SHOP_PAYMENT_UNAVAILABLE"},409);}
});
