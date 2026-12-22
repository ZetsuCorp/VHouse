// Mobile only. The return handler owns navigation and resolves a single request
// with the validated wallet session or signed transaction for that request.
(() => {
  "use strict";
  const root = new URL("../", document.currentScript.src);
  const events = new Map();
  let session = null;
  let pending = false;
  let libraries;

  function emit(event, value) {
    for (const fn of events.get(event) || []) {
      try { fn(value); } catch (error) { console.error(error); }
    }
  }

  async function request(method, transaction) {
    if (pending) throw new Error("A Phantom request is already pending.");
    const transport = window.VHousePhantomReturn;
    if (!transport?.open) throw new Error("Mobile Phantom return handling is not ready.");
    pending = true;
    try {
      libraries ??= Promise.all([
        import("https://esm.sh/tweetnacl@1.0.3?bundle"),
        import("https://esm.sh/bs58@6.0.0?bundle")
      ]).catch(error => { libraries = null; throw error; });
      const [{default: nacl}, {default: base58}] = await libraries;
      const id = base58.encode(nacl.randomBytes(24));
      const callback = new URL("PhantomReturn.html", root);
      callback.searchParams.set("request", id);
      const link = new URL("https://phantom.com/ul/v1/" + method);
      const keys = session?.keys ?? nacl.box.keyPair();
      link.searchParams.set("dapp_encryption_public_key", base58.encode(keys.publicKey));
      link.searchParams.set("redirect_link", callback.href);
      if (method === "connect") {
        link.searchParams.set("app_url", root.href);
        link.searchParams.set("cluster", "mainnet-beta");
      } else {
        const bytes = transaction.serialize({requireAllSignatures:false, verifySignatures:false});
        const payload = JSON.stringify({
          session: session.token,
          transaction: base58.encode(bytes)
        });
        const nonce = nacl.randomBytes(nacl.box.nonceLength);
        const encrypted = nacl.box(new TextEncoder().encode(payload), nonce,
          session.phantomEncryptionKey, keys.secretKey);
        link.searchParams.set("nonce", base58.encode(nonce));
        link.searchParams.set("payload", base58.encode(encrypted));
      }
      return await transport.open({id, method, url:link.href, keys, session, transaction});
    } finally {
      pending = false;
    }
  }

  const provider = {
    isPhantom: true,
    get publicKey() { return session?.publicKey ?? null; },
    get isConnected() { return Boolean(session); },
    on(event, fn) {
      if (!events.has(event)) events.set(event, new Set());
      events.get(event).add(fn);
      return provider;
    },
    off(event, fn) { events.get(event)?.delete(fn); return provider; },
    removeListener(event, fn) { return provider.off(event, fn); },
    async connect(options = {}) {
      if (!session) {
        if (pending) throw new Error("A Phantom request is already pending.");
        session = window.VHousePhantomReturn?.currentSession?.() ?? null;
        if (!session && options.onlyIfTrusted) {
          throw Object.assign(new Error("Phantom approval required."), {code:4001});
        }
        session ??= await request("connect");
        emit("connect", session.publicKey);
      }
      return {publicKey:session.publicKey};
    },
    async disconnect() {
      if (pending) throw new Error("A Phantom request is already pending.");
      window.VHousePhantomReturn?.clearSession?.();
      session = null;
      emit("disconnect");
    },
    async signTransaction(transaction) {
      if (!session) throw new Error("Connect Phantom first.");
      return request("signTransaction", transaction);
    },
    async signAndSendTransaction(transaction, options = {}) {
      // Keep the provider API while using Phantom's sign-only universal link.
      const signed = await provider.signTransaction(transaction);
      const {Connection} = await import("https://esm.sh/@solana/web3.js@1.98.4?bundle");
      const chain = new Connection("https://solana-rpc.publicnode.com", "confirmed");
      const signature = await chain.sendRawTransaction(signed.serialize(), options);
      return {signature, publicKey:provider.publicKey};
    }
  };

  // Expose the provider at the lookup used by existing VHouse pages.
  // Leave a wallet's own injected objects intact.
  if (!window.phantom?.solana && !window.solana?.isPhantom) {
    window.phantom ??= {};
    window.phantom.solana = provider;
  }
})();
