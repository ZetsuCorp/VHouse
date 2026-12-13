/* VHouse Draft 2 startup scaffold. No provider or ownership claims without adapters. */
(function () {
  "use strict";
  const BUILD_VERSION = "0.2.0-draft2";
  const SESSION_KEY = "vhouse_startup_ready_v1";
  const TUTORIAL_KEY = "vhouse_tutorial_seen";
  const CONFIG_URL = "./assets/startup-config.json";
  const FALLBACK_ASSETS = ["assets/VStart.png","assets/VCrad Town.png","assets/Vhome1.png"];
  const $ = id => document.getElementById(id);
  let config = null, configError = null, assetErrors = [];
  let resourcesReady = false;
  let preloadedPlayerId = null, preloadedPlayerData = null;
  let marketPreloadPartial = false;
  try{sessionStorage.removeItem("vhouse-startup-data-v2");}catch{}
  let authAdapter = null, authMode = null;
  let legalPart = 1;
  let privacyScrollReached = false;
  let policyScrollReached = false;
  let policyScrollCleanup = null;
  const root = $("startupRoot");
  if (!root) return;
  // A new startup must finish before another game page can open.
  try{sessionStorage.removeItem(SESSION_KEY);}catch{}

  function setStage(name) {
    root.querySelectorAll("[data-stage]").forEach(s => { s.hidden = s.dataset.stage !== name; });
    root.dataset.stage = name;
    $("startupAnnouncer").textContent = name + " screen";
  }
  function sleep(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }
  function compareVersions(a, b) {
    const split = value => String(value || "").match(/^\d+(?:\.\d+){0,2}/)?.[0].split(".").map(Number) || [];
    const av = split(a), bv = split(b);
    for (let i = 0; i < 3; i++) { if ((av[i] || 0) !== (bv[i] || 0)) return (av[i] || 0) > (bv[i] || 0) ? 1 : -1; }
    return 0;
  }
  async function readConfig() {
    const response = await fetch(CONFIG_URL, {cache:"no-store"});
    if (!response.ok) throw Error("Published startup configuration returned " + response.status);
    const loaded = await response.json();
    if (!loaded || loaded.appId !== "vhouse" || !loaded.buildVersion || !/^[0-9a-f]{40}$/i.test(String(loaded.publishedRevision||"")))
      throw Error("Invalid published startup version metadata");
    return loaded;
  }
  function preloadImage(path) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(path);
      img.onerror = () => reject(Error("Could not load " + path));
      img.src = new URL(path, document.baseURI).href;
    });
  }
  async function preloadResource(path) {
    if (/\.(?:png|jpe?g|webp|gif|svg|avif)$/i.test(path)) return preloadImage(path);
    const url = new URL(path, document.baseURI).href;
    if (/\.(?:css|js)$/i.test(path)) {
      // Preload game code and styles without executing them on the startup screen.
      return new Promise((resolve, reject) => {
        const link = document.createElement("link");
        link.rel = "preload";
        link.as = /\.css$/i.test(path) ? "style" : "script";
        link.href = url;
        link.onload = () => resolve(path);
        link.onerror = () => reject(Error("Could not load " + path));
        document.head.appendChild(link);
      });
    }
    // Fetch the existing game interfaces without opening or running them.
    const response = await fetch(url);
    if (!response.ok) throw Error("Could not load " + path);
    await response.arrayBuffer();
    return path;
  }
  async function beginLoading() {
    setStage("loading");
    resourcesReady = false;
    configError = null;
    assetErrors = [];
    try { config = await readConfig(); } catch (e) { config = null; configError = e; }
    const assets = [...new Set((config?.preload?.length ? config.preload : FALLBACK_ASSETS))];
    const bar = $("assetProgress"), status = $("assetStatus");
    bar.max = assets.length; bar.value = 0;
    status.textContent = "Loading game resources: 0 / " + assets.length;
    await Promise.all(assets.map(async path => {
      try { await preloadResource(path); } catch (error) { assetErrors.push(error.message); }
      bar.value += 1;
      status.textContent = "Resources checked: " + bar.value + " / " + assets.length;
    }));
    resourcesReady = !configError && assetErrors.length === 0;
    await showVersion();
  }
  async function showVersion() {
    setStage("version");
    const retry = $("versionRetry"), status = $("versionStatus");
    retry.hidden = true;
    if (assetErrors.length) {
      status.textContent = assetErrors.length + " game resource(s) failed to load. Retry when your connection is ready.";
      retry.hidden = false;
      return;
    }
    if (configError) {
      status.textContent = "Published version could not be verified. Reload to retry.";
      retry.hidden = false;
      return;
    }
    if (config.maintenance) {
      status.textContent = "VHouse is marked as unavailable for maintenance in the published configuration.";
      retry.hidden = false;
      return;
    }
    if (compareVersions(BUILD_VERSION, config.minimumSupportedVersion) < 0) {
      status.textContent = "This build is below the published minimum version. Reload to update.";
      retry.hidden = false;
      return;
    }
    status.textContent = compareVersions(BUILD_VERSION, config.latestVersion) < 0
      ? "A newer compatible build is published: " + config.buildVersion + " (" + config.publishedRevision.slice(0,7) + ")."
      : "Published build " + config.buildVersion + " (" + config.publishedRevision.slice(0,7) + ") verified.";
    // Version verification is automatic; players do not need to approve a successful check.
    await sleep(350);
    if (root.dataset.stage === "version") await showAuth();
  }
  function discordAvatarUrl(user) {
    const identity = user?.identities?.find(item => item.provider === "discord");
    if (!identity) return null;
    const details = identity.identity_data || {};
    const direct = details.avatar_url || details.picture ||
      (user.app_metadata?.provider === "discord" ? user.user_metadata?.avatar_url : null);
    if (typeof direct === "string" && /^https:\/\//i.test(direct)) return direct;
    const discordId = details.provider_id || details.sub;
    const avatarHash = details.avatar;
    if (discordId && avatarHash && /^[a-zA-Z0-9_]+$/.test(String(avatarHash))) {
      return "https://cdn.discordapp.com/avatars/" +
        encodeURIComponent(discordId) + "/" + encodeURIComponent(avatarHash) + ".png?size=128";
    }
    return null;
  }
  function renderAccount(user) {
    const avatar = $("discordAvatar");
    const avatarUrl = discordAvatarUrl(user);
    avatar.hidden = !avatarUrl;
    if (avatarUrl) avatar.src = avatarUrl;
    else avatar.removeAttribute("src");
    const discordLinked = user?.identities?.some(item => item.provider === "discord");
    const emailLinked = Boolean(user?.email);
    $("authConnected").hidden = false;
    $("authConnected").textContent = [discordLinked ? "Discord connected" : "",
      emailLinked ? "Email connected" : ""].filter(Boolean).join(" • ") || "Account connected";
    $("zetsuLogin").hidden = true;
    $("discordLogin").hidden = Boolean(discordLinked);
    $("emailLogin").hidden = Boolean(emailLinked);
    if (user?.app_metadata?.zetsu_infinity_id) {
      $("authConnected").textContent = "Zetsu Auth connected";
      $("discordLogin").hidden = true;
      $("emailLogin").hidden = true;
    }
    if (!discordLinked) $("discordLogin").textContent = "LINK DISCORD";
    if (!emailLinked) $("emailLogin").textContent = "LINK EMAIL";
  }
  async function renderEmailProfile(user,preloaded=null) {
    const panel = $("emailMiniProfile");
    panel.hidden = !user?.email || user.identities?.some(item => item.provider === "discord");
    if (panel.hidden) return;
    $("emailProfileName").textContent = "VHouse Player";
    $("emailProfileStatus").textContent = "Loading profile…";
    try {
      const {data,error} = preloaded?{data:preloaded,error:null}:await authAdapter.getClient().from("vhouse_accounts")
        .select("username,display_name,avatar_url").eq("id",user.id).single();
      if (error) throw error;
      if (authAdapter.getUser()?.id !== user.id || panel.hidden) return;
      $("emailProfileName").textContent = data.display_name || data.username || "VHouse Player";
      const avatar = $("discordAvatar");
      avatar.alt = "Player profile image";
      avatar.hidden = !data.avatar_url;
      if (data.avatar_url) avatar.src = data.avatar_url;
      $("emailProfileUpload").textContent = data.avatar_url ? "CHANGE PROFILE IMAGE" : "ADD PROFILE IMAGE";
      $("emailProfileStatus").textContent = "Your image appears on your V Town character.";
    } catch(error) {
      $("emailProfileStatus").textContent = error.message || "Profile unavailable.";
    }
  }

  async function saveEmailImage(file) {
    const user = authAdapter.getUser();
    if (!file || !user?.email || user.identities?.some(item => item.provider === "discord")) return;
    const button = $("emailProfileUpload"), status = $("emailProfileStatus");
    button.disabled = true;
    $("sessionContinue").disabled = true;
    try {
      if (!["image/png","image/jpeg","image/webp"].includes(file.type)) throw Error("Choose a PNG, JPG or WebP image.");
      status.textContent = "Saving profile image…";
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 256;
      const size = Math.min(bitmap.width,bitmap.height);
      canvas.getContext("2d").drawImage(bitmap,(bitmap.width-size)/2,(bitmap.height-size)/2,size,size,0,0,256,256);
      bitmap.close();
      const blob = await new Promise(resolve => canvas.toBlob(resolve,"image/webp",.9));
      if (!blob || blob.type !== "image/webp") throw Error("Could not prepare image.");
      const client = authAdapter.getClient();
      const path = user.id + "/avatar.webp";
      const bucket = client.storage.from("vhouse-profiles");
      const {error:uploadError} = await bucket.upload(path,blob,{upsert:true,contentType:"image/webp",cacheControl:"60"});
      if (uploadError) throw uploadError;
      const url = bucket.getPublicUrl(path).data.publicUrl + "?v=" + Date.now();
      const {error} = await client.from("vhouse_accounts").update({avatar_url:url}).eq("id",user.id).select("id").single();
      if (error) throw error;
      if(preloadedPlayerData?.playerId===user.id&&preloadedPlayerData.account)preloadedPlayerData.account.avatar_url=url;
      await renderEmailProfile(user);
    } catch(error) {
      status.textContent = error.message || "Could not save profile image.";
    } finally {
      button.disabled = false;
      $("sessionContinue").disabled = false;
      $("emailProfileFile").value = "";
    }
  }
  async function preloadSignedInPlayer(user){
    if(!user?.id||typeof authAdapter?.preloadPlayerData!=="function")
      throw Error("Player preload unavailable.");
    $("authStatus").textContent="Loading player information…";
    preloadedPlayerId=null;preloadedPlayerData=null;
    $("authStatus").textContent="Loading player and market information…";
    if(typeof window.VHouseMarketData?.preload!=="function")throw Error("Market preload unavailable.");
    const [data,market]=await Promise.all([
      authAdapter.preloadPlayerData(),
      window.VHouseMarketData.preload()
    ]);
    marketPreloadPartial=Boolean(market?.partial||market?.marketUnavailable);
    if(data?.playerId!==user.id)throw Error("Player preload failed.");
    preloadedPlayerId=user.id;preloadedPlayerData=data;
  }
  async function showAuth() {
    setStage("auth");
    const status = $("authStatus");
    $("sessionContinue").hidden = true;
    $("discordAvatar").hidden = true;
    $("emailMiniProfile").hidden = true;
    $("authConnected").hidden = true;
    $("discordLogin").hidden = false;
    $("emailLogin").hidden = false;
    $("zetsuLogin").hidden = false;
    $("zetsuLogin").disabled = !authAdapter?.signIn || !window.ZInfinityAuth;
    $("startupEmailForm").hidden = true;
    for (const [provider,id] of [["discord","discordLogin"],["email","emailLogin"]]) {
      const button = $(id);
      button.disabled = !authAdapter?.signIn;
      button.textContent = provider.toUpperCase() + (button.disabled ? " LOGIN — NOT CONNECTED" : " LOGIN");
    }
    status.textContent = "Checking for an existing player session…";
    if (authAdapter?.restoreSession) {
      try {
        const session = await authAdapter.restoreSession();
        if (session?.authenticated === true) {
          await preloadSignedInPlayer(session.user);
          authMode = "authenticated";
          status.textContent = marketPreloadPartial?"Signed in. Player loaded. Some market data unavailable.":"Signed in. Player and market information loaded.";
          renderAccount(session.user);
          await renderEmailProfile(session.user,preloadedPlayerData?.account);
          $("sessionContinue").hidden = false;
          return;
        }
      } catch (error) {
        console.warn("VHouse player preload failed:",error);
        if(authAdapter?.getUser?.()){
          status.textContent="PLAYER DATA UNAVAILABLE — RELOAD TO RETRY";
          return;
        }
      }
    }
    status.textContent = "Sign in with Discord, Email or Zetsu Auth to continue.";
  }
  async function signIn(provider, options={}) {
    if (!authAdapter?.signIn) return;
    $("authStatus").textContent = "Connecting " + provider + "…";
    try {
      const session = await authAdapter.signIn(provider, options);
      if (session?.authenticated === true) {
        await preloadSignedInPlayer(session.user);
        authMode = "authenticated";
        if (!session.user.identities?.some(item => item.provider === "discord") && session.user.email) {
          renderAccount(session.user);
          await renderEmailProfile(session.user,preloadedPlayerData?.account);
          $("sessionContinue").hidden = false;
          $("authStatus").textContent = marketPreloadPartial?"Signed in. Player loaded. Some market data unavailable.":"Signed in. Player and market information loaded.";
        } else showLegal();
      } else if (session?.pending) {
        $("authStatus").textContent = session.message ||
          "Complete the authentication step to return to VHouse.";
      } else {
        $("authStatus").textContent = "Sign-in was not completed. You can retry.";
      }
    } catch (error) {
      console.error("VHouse sign-in failed:",error);
      $("authStatus").textContent = error.message || "Sign-in failed. You can retry.";
    }
  }
  function updateLegalContinue() {
    const consent = $("legalConsent");
    consent.disabled = legalPart !== 2 || !policyScrollReached;
    $("legalContinue").disabled = !policyScrollReached ||
      (legalPart === 2 && !consent.checked);
  }
  function clearPolicyScroll() {
    if (policyScrollCleanup) policyScrollCleanup();
    policyScrollCleanup = null;
  }
  function bindPolicyScroll() {
    clearPolicyScroll();
    if (root.dataset.stage !== "legal") return;
    const doc = $("policyFrame").contentDocument;
    const scrolling = doc?.scrollingElement;
    if (!scrolling) return;
    const checkBottom = () => {
      const distance = scrolling.scrollHeight - scrolling.clientHeight;
      if (distance > 0 && scrolling.scrollTop >= distance - 8) {
        policyScrollReached = true;
        $("legalStatus").textContent = legalPart === 1
          ? "Continue to Terms of Service."
          : "Check the box to continue.";
        updateLegalContinue();
      }
    };
    doc.addEventListener("scroll", checkBottom, {passive:true,capture:true});
    policyScrollCleanup = () => doc.removeEventListener("scroll", checkBottom, true);
    checkBottom();
  }
  function showLegalPart(part) {
    clearPolicyScroll();
    legalPart = part;
    policyScrollReached = false;
    $("legalConsent").checked = false;
    $("consentRow").hidden = part !== 2;
    $("startupTerms").hidden = true;
    $("startupPrivacy").hidden = true;
    root.querySelector('[data-stage="legal"] h2').textContent = part === 1
      ? "1 / 2 — Privacy Policy" : "2 / 2 — Terms of Service";
    $("legalStatus").textContent = part === 1
      ? "Scroll to the bottom of the Privacy Policy."
      : "Scroll to the bottom of the Terms of Service.";
    const frame = $("policyFrame");
    frame.hidden = false;
    frame.title = part === 1 ? "Privacy Policy" : "Terms of Service";
    updateLegalContinue();
    frame.src = part === 1 ? "./privacy.html" : "./terms.html";
  }
  function showLegal() {
    setStage("legal");
    privacyScrollReached = false;
    showLegalPart(1);
  }
  function showTitle() { setStage("title"); }
  function play() {
    if (!resourcesReady || root.dataset.stage !== "title") {
      $("startupAnnouncer").textContent = "Game resources must finish loading before entering VHouse.";
      return;
    }
    if(authMode!=="authenticated"||!preloadedPlayerId||
      preloadedPlayerId!==authAdapter?.getUser?.()?.id){
      $("startupAnnouncer").textContent="Player data must finish loading before entering VHouse.";
      return;
    }
    try{sessionStorage.setItem(SESSION_KEY,"yes");}
    catch(error){
      console.error("VHouse startup session:",error);
      $("startupAnnouncer").textContent="Browser session storage is required for VHouse.";
      return;
    }
    let seen=false;
    try{seen=localStorage.getItem(TUTORIAL_KEY)==="yes";}catch{}
    authAdapter.saveStartupData(preloadedPlayerData);
    window.location.assign(seen?"./index.html":"./tutorial.html");
  }

  $("versionRetry").addEventListener("click", () => window.location.reload());
  $("discordLogin").addEventListener("click", () => signIn("discord"));
  $("zetsuLogin").addEventListener("click", () => {
    $("startupEmailForm").hidden = true;
    void signIn("zetsu");
  });
  $("emailLogin").addEventListener("click", () => {
    $("startupEmailForm").hidden = !$("startupEmailForm").hidden;
    if (!$("startupEmailForm").hidden) $("startupEmail").focus();
  });
  $("startupEmailForm").addEventListener("submit", event => {
    event.preventDefault();
    void signIn("email", {email:$("startupEmail").value});
  });
  $("emailProfileUpload").addEventListener("click", () => $("emailProfileFile").click());
  $("emailProfileFile").addEventListener("change", event => void saveEmailImage(event.target.files[0]));
  $("sessionContinue").addEventListener("click", showLegal);
  $("policyFrame").addEventListener("load", bindPolicyScroll);
  $("legalConsent").addEventListener("change", updateLegalContinue);
  $("legalContinue").addEventListener("click", () => {
    if (root.dataset.stage !== "legal" || !policyScrollReached || !authMode) return;
    if (legalPart === 1) {
      privacyScrollReached = true;
      showLegalPart(2);
      return;
    }
    if (!privacyScrollReached || !$("legalConsent").checked || $("legalConsent").disabled) return;
    clearPolicyScroll();
    showTitle();
  });
  $("playButton").addEventListener("click", play);

  // Integration contract for Draft 2: adapter must return {authenticated:true}
  // only after a real provider has verified the session.
  window.VHouseStartup = {
    registerAuthAdapter(adapter) {
      if (!adapter || typeof adapter.restoreSession !== "function" || typeof adapter.signIn !== "function") {
        throw Error("Auth adapter needs restoreSession() and signIn(provider).");
      }
      authAdapter = adapter;
    },
    buildVersion: BUILD_VERSION
  };
  if (window.VHouseAuth) window.VHouseStartup.registerAuthAdapter(window.VHouseAuth);
  setStage("splash");
  sleep(900).then(beginLoading).catch(error => {
    console.error("VHouse startup failed:",error);
    setStage("version");
    $("versionStatus").textContent = "Startup failed. Reload to retry.";
    $("versionRetry").hidden = false;
  });
})();
