// Mobile only. The return handler owns navigation and resolves a single request
// with the validated wallet session or signed transaction for that request.
(() => {
  "use strict";
  const root = new URL("../", document.currentScript.src);
  const events = new Map();
  let session = null;
  let pending = false;
  let libraries;

  const style = document.createElement("link");
  style.rel = "stylesheet";
  style.href = new URL("assets/vhouse-mobile-phantom.css", root).href;
  document.head.append(style);

  // Keep the game in place. The open dialog alone controls the rotation prompt.
  function presentPhantom(openWallet) {
    const dialog = document.createElement("dialog");
    dialog.id = "vh-phantom-holder";
    dialog.setAttribute("aria-label", "VHouse Phantom wallet");
    dialog.innerHTML = `
      <strong>VHOUSE · PHANTOM</strong>
      <svg aria-hidden="true" viewBox="0 0 80 80" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round">
        <rect x="23" y="6" width="34" height="68" rx="7"/>
        <path d="M36 13h8M37 66h6M5 47a35 35 0 0 1 9-32m-10 1 11-2-1 11M75 33a35 35 0 0 1-9 32m10-1-11 2 1-11"/>
      </svg>
      <p data-landscape>Rotate your phone vertically to continue with Phantom.</p>
      <p data-portrait>Continue in Phantom to review your request.</p>
      <button type="button" data-portrait>Open Phantom</button>
      <button type="button" data-cancel>Cancel</button>
      <p role="status" hidden>Waiting for Phantom…</p>`;
    const cancel = dialog.querySelector("[data-cancel]");
    const status = dialog.querySelector('[role="status"]');
    const controller = new AbortController();
    document.body.append(dialog);
    return new Promise((resolve, reject) => {
      function dismiss(event) {
        event.preventDefault();
        const error = Object.assign(new Error("Phantom request cancelled."), {code:4001});
        controller.abort(error);
        reject(error);
      }
      dialog.addEventListener("cancel", dismiss);
      cancel.addEventListener("click", dismiss);
      dialog.querySelector("button[data-portrait]").addEventListener("click", () => {
        dialog.setAttribute("data-waiting", "");
        status.hidden = false;
        try { resolve(openWallet(controller.signal)); } catch (error) { reject(error); }
      }, {once:true});
      dialog.showModal();
    }).finally(() => {
      dialog.close();
      dialog.remove();
    });
  }

  function emit(event, value) {
    for (const fn of events.get(event) || []) {
      try { fn(value); } catch (error) { console.error(error); }
    }
  }

  const sessionKey = "vh.phantom.session." + root.pathname;
  const decode = bytes => JSON.parse(new TextDecoder().decode(bytes));
  function loadLibraries() {
    return libraries ??= Promise.all([
      import("https://esm.sh/tweetnacl@1.0.3?bundle"),
      import("https://esm.sh/bs58@6.0.0?bundle"),
      import("https://esm.sh/@solana/web3.js@1.98.4?bundle")
    ]).then(([{default:nacl}, {default:base58}, web3]) => ({nacl,base58,web3}))
      .catch(error => { libraries = null; throw error; });
  }

  function makeSession(data, keys, phantomEncryptionKey, {nacl,base58,web3}) {
    const publicKey = new web3.PublicKey(data.public_key);
    const signed = nacl.sign.open(base58.decode(data.session), publicKey.toBytes());
    if (!signed || phantomEncryptionKey.length !== 32) throw Error("Invalid Phantom session.");
    const claims = decode(signed);
    if (claims.cluster && claims.cluster !== "mainnet-beta") throw Error("Phantom network mismatch.");
    return {keys, phantomEncryptionKey, publicKey, token:data.session};
  }

  async function restore() {
    try {
      const raw = sessionStorage.getItem(sessionKey);
      if (!raw) return;
      const libs = await loadLibraries();
      const {base58,nacl} = libs;
      const saved = JSON.parse(raw);
      const keys = nacl.box.keyPair.fromSecretKey(base58.decode(saved.secret));
      session = makeSession(saved, keys, base58.decode(saved.peer), libs);
      emit("connect", session.publicKey);
    } catch {
      try { sessionStorage.removeItem(sessionKey); } catch {}
    }
  }

  function handoff(id, url, signal) {
    const key = "vh.phantom.request." + id;
    const expires = Date.now() + 180000;
    return new Promise((resolve,reject) => {
      let finished = false;
      function finish(error, packet) {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        window.removeEventListener("storage", changed);
        window.removeEventListener("pageshow", read);
        document.removeEventListener("visibilitychange", read);
        signal.removeEventListener("abort", cancel);
        try { localStorage.removeItem(key); } catch {}
        if (error) reject(error);
        else resolve(packet);
      }
      function cancel() { finish(signal.reason); }
      function changed(event) { if (event.key === key) read(); }
      function read() {
        try {
          const value = localStorage.getItem(key);
          if (!value || Date.now() >= expires) return finish(Error("Phantom request expired."));
          if (value !== String(expires)) finish(null, JSON.parse(value));
        } catch (error) { finish(error); }
      }
      const timer = setTimeout(read, expires - Date.now() + 50);
      try {
        localStorage.setItem(key, String(expires));
        window.addEventListener("storage", changed);
        window.addEventListener("pageshow", read);
        document.addEventListener("visibilitychange", read);
        signal.addEventListener("abort", cancel, {once:true});
        // Launch from the holder tap without replacing the game's execution context.
        const link = document.createElement("a");
        link.href = url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.click();
      } catch (error) { finish(error); }
    });
  }

  function accept(packet, method, keys, transaction, expected, libs) {
    const {nacl,base58} = libs;
    if ("errorCode" in packet) {
      const code = Number(packet.errorCode);
      if (code === 4100) {
        session = null;
        sessionStorage.removeItem(sessionKey);
        emit("disconnect");
      }
      throw Object.assign(Error(code === 4001 ? "Phantom request rejected." :
        code === 4100 ? "Reconnect Phantom." : "Phantom request failed."), {code});
    }
    const peer = method === "connect" ? base58.decode(packet.phantom_encryption_public_key)
      : session.phantomEncryptionKey;
    const decrypted = nacl.box.open(base58.decode(packet.data),base58.decode(packet.nonce),peer,keys.secretKey);
    if (!decrypted) throw Error("Invalid Phantom response.");
    const data = decode(decrypted);
    if (method === "connect") {
      const connected = makeSession(data, keys, peer, libs);
      sessionStorage.setItem(sessionKey, JSON.stringify({
        public_key:connected.publicKey.toBase58(), session:connected.token,
        secret:base58.encode(keys.secretKey), peer:base58.encode(peer)
      }));
      return connected;
    }
    // Accept only the exact original message signed by the connected wallet.
    const bytes = base58.decode(data.transaction);
    const legacy = typeof transaction.serializeMessage === "function";
    const signed = legacy ? transaction.constructor.from(bytes) : transaction.constructor.deserialize(bytes);
    const message = legacy ? signed.serializeMessage() : signed.message.serialize();
    const wallet = session.publicKey;
    const signature = legacy
      ? signed.signatures.find(item => wallet.equals(item.publicKey))?.signature
      : signed.signatures[signed.message.staticAccountKeys.findIndex(key => wallet.equals(key))];
    if (!signature || !nacl.verify(message, expected) ||
        !nacl.sign.detached.verify(message,signature,wallet.toBytes())) {
      throw Error("Phantom signature or transaction does not match the request.");
    }
    return signed;
  }

  async function request(method, transaction) {
    if (pending) throw new Error("A Phantom request is already pending.");
    pending = true;
    try {
      const libs = await loadLibraries();
      const {base58,nacl} = libs;
      let expected;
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
        expected = new Uint8Array(transaction.serializeMessage?.() ?? transaction.message.serialize());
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
      const packet = await presentPhantom(signal => handoff(id, link.href, signal));
      return accept(packet, method, keys, transaction, expected, libs);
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
      await ready;
      if (!session) {
        if (pending) throw new Error("A Phantom request is already pending.");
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
      await ready;
      sessionStorage.removeItem(sessionKey);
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

  let ready;
  // Expose the provider at the lookup used by existing VHouse pages.
  // Leave a wallet's own injected objects intact.
  if (!window.phantom?.solana && !window.solana?.isPhantom) {
    window.phantom ??= {};
    window.phantom.solana = provider;
    ready = restore();
  }
})();
