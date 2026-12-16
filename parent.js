// parent.js: the Matan Parents app (parent.html). Needs migration 18 and api/parent.js.
// First time: the parent opens the one-time link the school sent by WhatsApp, types the last 4 digits of their phone
// number and chooses a 4-number PIN. After that: phone number + PIN, and the phone stays signed in.
// The home page shows each child (today, attendance), what the school needs from the parent ("Needs you", with a
// Done button), the school's news, and each child's learning. The database rules allow parents nothing else.
// Add ?demo to the address to see it with a made-up child and made-up news (nothing is read or saved).
(function () {
  const CFG = window.MATAN_CONFIG || {};
  const DEMO = /[?&]demo(=|&|$)/.test(location.search);
  const $ = (id) => document.getElementById(id);
  const esc = (t) => String(t == null ? "" : t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const main = $("main");
  const sb = DEMO ? null : supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_KEY);
  const LV = { EE: "lv-ee", ME: "lv-me", AE: "lv-ae", BE: "lv-be" };
  const dstr = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const todayStr = () => dstr(new Date());
  const day = (d) => new Date(d + "T12:00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
  const fmt = (t) => new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  const when = (t) => { const d = new Date(t), days = Math.floor((Date.now() - d.getTime()) / 864e5);
    return dstr(d) === todayStr() ? "Today " + d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : days < 6 ? d.toLocaleDateString("en-GB", { weekday: "long" }) : fmt(t); };
  const cap = (t) => String(t || "").charAt(0).toUpperCase() + String(t || "").slice(1);
  const COLORS = ["#e4572e", "#2e86ab", "#3f9d5a", "#e0a100", "#8a5cc2"];
  const api = async (body) => {
    const r = await fetch((CFG.API_URL || "") + "/api/parent", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    let j = {}; try { j = await r.json(); } catch (e) {}
    if (!r.ok) { const e = new Error(j.error || "Something went wrong. Please try again."); e.field = j.field; throw e; }
    return j;
  };

  if ("serviceWorker" in navigator && (location.protocol === "https:" || /^(localhost|127\.0\.0\.1)$/.test(location.hostname)))
    navigator.serviceWorker.register("sw.js").catch(() => {});

  // ---------- install button ----------
  const INST = { ev: null, help: false, done: false };
  let SIGNED = false;
  const alone = () => { try { return matchMedia("(display-mode: standalone)").matches || navigator.standalone === true; } catch (e) { return false; } };
  const ios = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const phone = () => /android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent) || ios();
  function instShow() {
    const box = $("inst"); if (!box) return;
    if (INST.done || alone() || !SIGNED || (!INST.ev && !phone() && !INST.help)) { box.hidden = true; box.innerHTML = ""; return; }
    const steps = ios() ? "In <b>Safari</b>, tap the <b>Share</b> button (the square with an arrow up), then <b>Add to Home Screen</b>, then <b>Add</b>."
      : "Open the browser menu (<b>⋮</b> at the top right), then <b>Install app</b> or <b>Add to Home screen</b>.";
    box.hidden = false;
    box.innerHTML = `<button class="ghost" id="inst_go" style="margin:0">📲 Put Matan Parents on my phone</button>${INST.help ? `<p class="inst-help" role="status">${steps}</p>` : ""}`;
    $("inst_go").onclick = async () => {
      if (INST.ev) { const e = INST.ev; INST.ev = null; try { await e.prompt(); const c = await e.userChoice; if (c && c.outcome === "accepted") INST.done = true; } catch (x) { INST.help = true; } instShow(); return; }
      INST.help = !INST.help; instShow();
    };
  }
  addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); INST.ev = e; instShow(); });
  addEventListener("appinstalled", () => { INST.done = true; instShow(); });

  // ---------- first time: the invite link + choose a PIN ----------
  const tokenFromLink = () => { const m = /[#&]i=([A-Za-z0-9_-]{20,40})/.exec(location.hash); return m ? m[1] : ""; };
  const forgetLink = () => { try { history.replaceState(null, "", location.pathname + location.search); } catch (e) { location.hash = ""; } };
  const digitsOnly = (el) => { el.oninput = () => { el.value = el.value.replace(/\D/g, "").slice(0, 4); }; };
  const PRIV = `<p class="muted" style="margin-top:14px">The school keeps your child's records safe under Kenya's Data Protection Act 2019. You see only your own child. If something looks wrong, talk to the class teacher.</p>`;

  function redeemView(err, field, busy) {
    main.innerHTML = `<div class="panel pv-card">
      <h2>Welcome to Matan Parents</h2>
      <p>School news, things to bring, and your child's attendance and learning.</p>
      <label for="pv_d"><b>1. The last 4 digits of your phone number</b></label>
      <p class="muted" style="margin:2px 0 6px">The number the school has for you. For 0712 345 678, type 5678.</p>
      <input id="pv_d" class="pv-digits" inputmode="numeric" autocomplete="off" maxlength="4">
      <p style="margin:14px 0 2px"><label for="pv_p1"><b>2. Choose a 4-number PIN</b></label></p>
      <p class="muted" style="margin:2px 0 6px">You will use it to sign in. Please do not use your M-Pesa PIN.</p>
      <input id="pv_p1" class="pv-digits" type="password" inputmode="numeric" autocomplete="new-password" maxlength="4">
      <p style="margin:10px 0 2px"><label for="pv_p2"><b>3. Type the PIN again</b></label></p>
      <input id="pv_p2" class="pv-digits" type="password" inputmode="numeric" autocomplete="new-password" maxlength="4">
      <p id="pv_err" class="pv-err" role="alert">${err ? esc(err) : ""}</p>
      <button class="primary" id="pv_go" ${busy ? "disabled" : ""}>${busy ? "Opening…" : "Continue"}</button>
      ${PRIV}</div>`;
    ["pv_d", "pv_p1", "pv_p2"].forEach((id) => digitsOnly($(id)));
    $("pv_go").onclick = redeem;
    $("pv_p2").onkeydown = (e) => { if (e.key === "Enter") redeem(); };
    if (!busy) ($(field === "pin" ? "pv_p1" : "pv_d")).focus();
  }

  async function redeem() {
    const last4 = $("pv_d").value, p1 = $("pv_p1").value, p2 = $("pv_p2").value;
    if (last4.length !== 4) return redeemView("Type all 4 digits of your phone number.", "digits");
    if (p1.length !== 4) return redeemView("Choose a PIN of exactly 4 numbers.", "pin");
    if (p1 !== p2) return redeemView("The two PINs are not the same. Please type them again.", "pin");
    redeemView("", "", true);
    if (DEMO) { forgetLink(); S.first = true; return home(); }
    try {
      const j = await api({ action: "redeem", token: tokenFromLink(), last4, pin: p1 });
      const v = await sb.auth.setSession(j.session);
      if (v.error) throw new Error("Could not open the app. Please sign in with your phone number and PIN.");
      forgetLink(); S.first = true; home();
    } catch (e) {
      redeemView(navigator.onLine ? e.message : "You are offline. Connect to the internet and try again.", e.field);
    }
  }

  // ---------- every other time: phone number + PIN ----------
  function loginView(msg, err, field, busy) {
    const ph = ($("pv_ph") || {}).value || localStorage.getItem("matan_parent_phone") || "";
    main.innerHTML = `<div class="panel pv-card">
      <h2>${esc(msg || "Sign in")}</h2>
      <label for="pv_ph"><b>Phone number</b></label>
      <input id="pv_ph" class="pv-input" type="tel" inputmode="tel" autocomplete="tel" placeholder="0712 345 678" value="${esc(ph)}">
      <p style="margin:12px 0 2px"><label for="pv_pin"><b>PIN</b></label></p>
      <input id="pv_pin" class="pv-digits" type="password" inputmode="numeric" autocomplete="current-password" maxlength="4">
      <p id="pv_err" class="pv-err" role="alert">${err ? esc(err) : ""}</p>
      <button class="primary" id="pv_go" ${busy ? "disabled" : ""}>${busy ? "Signing in…" : "Sign in"}</button>
      <p style="margin-top:16px"><b>First time?</b> Open the invite link the school sent you by WhatsApp.<br><b>Forgot your PIN?</b> Ask the class teacher or the office for a new link.</p>
      <p class="muted" style="margin-bottom:0">School staff: <a href="./">open the staff app</a>.</p></div>`;
    digitsOnly($("pv_pin"));
    $("pv_go").onclick = login;
    $("pv_pin").onkeydown = (e) => { if (e.key === "Enter") login(); };
    if (!busy) ($(field === "pin" || ph ? "pv_pin" : "pv_ph")).focus();
  }

  async function login() {
    const ph = $("pv_ph").value.trim(), pin = $("pv_pin").value;
    if (ph.replace(/\D/g, "").length < 9) return loginView("", "Type the phone number the school has for you.", "phone");
    if (pin.length !== 4) return loginView("", "Type your 4-number PIN.", "pin");
    loginView("", "", "", true);
    if (DEMO) return home();
    try {
      const j = await api({ action: "login", phone: ph, pin });
      const v = await sb.auth.setSession(j.session);
      if (v.error) throw new Error("Could not sign in. Please try again.");
      try { localStorage.setItem("matan_parent_phone", ph); } catch (e) {}
      home();
    } catch (e) {
      loginView("", navigator.onLine ? e.message : "You are offline. Connect to the internet and try again.", e.field);
    }
  }

  // ---------- the home page ----------
  const S = { fees: {}, feeInfo: null, uid: "", kids: [], posts: [], reads: {}, fresh: new Set(), greet: "", first: false, pushOn: false, pushBusy: false, pushErr: "", url: {}, pics: [], box: -1 };
  // Photos are in a private store: each one is opened with a link that works for one hour.
  const picPath = (p) => String(p || "").split("?")[0];
  async function signPhotos(paths) {
    const want = [...new Set(paths.map(picPath).filter((p) => p && !S.url[p]))];
    if (!want.length || DEMO) return;
    for (let i = 0; i < want.length; i += 100) {
      const { data, error } = await sb.storage.from("parent-photos").createSignedUrls(want.slice(i, i + 100), 3600);
      if (error) throw error;
      (data || []).forEach((x) => { if (x.signedUrl) S.url[x.path] = x.signedUrl; else S.picErr = x.error || "a photo could not be opened"; });
    }
  }
  const picUrl = (p) => S.url[picPath(p)] || "";
  // Monday of the week that has the date d (the school week)
  const monday = (d) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };

  async function load() {
    if (DEMO) return demoLoad();
    const { data: s } = await sb.auth.getSession();
    const user = s && s.session && s.session.user;
    if (!user) return null;
    S.uid = user.id;
    const lk = await sb.from("parent_links").select("learner_id,greeting").eq("user_id", user.id);
    if (lk.error) throw lk.error;
    const ids = (lk.data || []).map((x) => x.learner_id);
    S.greet = ((lk.data || []).find((x) => x.greeting) || {}).greeting || "";
    if (!ids.length) {
      const st = await sb.from("staff").select("id").eq("id", user.id).maybeSingle();
      return { kids: [], staff: !!(st && st.data), uid: user.id };
    }
    const [sn, ps, rd] = await Promise.all([
      sb.from("parent_snapshots").select("learner_id,data,updated_at").in("learner_id", ids),
      sb.from("school_posts").select("id,class_id,audience,title,body,needs_action,due_on,author,created_at,photos").is("removed_at", null).order("created_at", { ascending: false }).limit(60),
      sb.from("post_reads").select("post_id,seen_at,done_at").eq("user_id", user.id)]);
    if (sn.error) throw sn.error;
    S.kids = (sn.data || []).map((r) => ({ ...r.data, lid: r.learner_id, at: r.data.at || r.updated_at }));
    let posts = ps;
    if (ps.error && /photos/.test(ps.error.message || ""))   // the photos part of migration 18 is missing: news without photos
      posts = await sb.from("school_posts").select("id,class_id,audience,title,body,needs_action,due_on,author,created_at").is("removed_at", null).order("created_at", { ascending: false }).limit(60);
    S.posts = posts.error ? [] : posts.data || [];
    S.reads = {}; (rd.data || []).forEach((r) => { S.reads[r.post_id] = r; });
    await loadFees(ids);
    S.picErr = "";
    try { await signPhotos(S.kids.map((k) => k.photo).concat(S.posts.flatMap((p) => p.photos || []))); } catch (e) { S.picErr = (e && e.message) || String(e); console.warn("Photos:", S.picErr); }
    return { kids: S.kids, waiting: ids.length - S.kids.length };
  }

  // ---------- school fees (migration 19): the latest term's fee, what is paid, and how to pay ----------
  // If migration 19 has not been run yet, the fees card is simply not shown.
  async function loadFees(ids) {
    S.fees = {}; S.feeInfo = null;
    try {
      const [fb, fi] = await Promise.all([
        sb.from("fee_balances").select("learner_id,term_id,term_label,amount_due,amount_paid,pay_ref,pay_link,updated_at").in("learner_id", ids).order("term_id", { ascending: false }),
        sb.from("fee_payment_info").select("paybill,account_hint,pay_link,note").eq("id", 1).maybeSingle()]);
      if (fb.error) return;
      (fb.data || []).forEach((r) => { if (!S.fees[r.learner_id]) S.fees[r.learner_id] = r; });   // newest term first
      S.feeInfo = (fi && fi.data) || {};
    } catch (e) { console.warn("Fees:", e && e.message); }
  }
  const ksh = (n) => "KSh " + Number(n || 0).toLocaleString("en-GB", { maximumFractionDigits: 2 });
  const safeLink = (u) => /^https:\/\/[^\s"<>]+$/.test(u || "") ? u : "";
  function feesCard() {
    const I = S.feeInfo, kids = S.kids.filter((k) => S.fees && S.fees[k.lid]);
    if (!I || !kids.length) return "";
    const rows = kids.map((k) => {
      const f = S.fees[k.lid], bal = Number(f.amount_due) - Number(f.amount_paid), link = safeLink(f.pay_link) || safeLink(I.pay_link);
      const acc = f.pay_ref || I.account_hint || "";
      return `<div class="pv-fee">
        <p style="margin:0"><b>${esc(k.first)}</b>${f.term_label ? ` <span class="muted">· ${esc(f.term_label)}</span>` : ""}</p>
        <div class="pv-stats pv-fee-stats">
          <div class="stat"><b>${ksh(f.amount_due)}</b><span>Fees this term</span></div>
          <div class="stat"><b>${ksh(f.amount_paid)}</b><span>Paid</span></div>
          <div class="stat${bal > 0 ? " pv-todo" : " pv-in"}"><b>${bal > 0 ? ksh(bal) : "&#10003; Paid"}</b><span>${bal > 0 ? "Balance" : bal < 0 ? ksh(-bal) + " paid ahead" : "Nothing to pay"}</span></div>
        </div>
        ${bal > 0 && (I.paybill || acc || link) ? `<div class="pv-pay"><p style="margin:0 0 4px"><b>How to pay</b></p>
          ${I.paybill ? `<p style="margin:2px 0">M-Pesa → Lipa na M-Pesa → Pay Bill<br>Business number: <b class="pv-big">${esc(I.paybill)}</b></p>` : ""}
          ${acc ? `<p style="margin:2px 0">Account number: <b class="pv-big">${esc(acc)}</b></p>` : ""}
          ${link ? `<p style="margin:8px 0 0"><a class="primary pv-link" href="${esc(link)}" target="_blank" rel="noopener">💳 Pay now</a></p>` : ""}</div>` : ""}
      </div>`;
    }).join("");
    return `<section class="panel pv-card"><h2 class="pv-sec">💳 School fees</h2>${rows}
      ${I.note ? `<p style="margin:8px 0 0">${esc(I.note)}</p>` : ""}
      <p class="muted" style="margin-bottom:0">The office updates this when your payment arrives, so a new payment can take a day or two to show. Questions about fees? Please ask the school office.</p></section>`;
  }

  // A post is "pending" while it needs action, is not done, and its day has not passed.
  const pending = (p) => p.needs_action && !(S.reads[p.id] && S.reads[p.id].done_at) && (!p.due_on || p.due_on >= todayStr());

  async function markSeen() {
    const unseen = S.posts.filter((p) => !S.reads[p.id]);
    if (!unseen.length) return;
    const at = new Date().toISOString();
    unseen.forEach((p) => { S.reads[p.id] = { post_id: p.id, seen_at: at, done_at: null }; });
    if (DEMO) return;
    await sb.from("post_reads").upsert(unseen.map((p) => ({ post_id: p.id, user_id: S.uid })), { onConflict: "post_id,user_id", ignoreDuplicates: true });
  }

  async function markDone(id) {
    const at = new Date().toISOString();
    if (!DEMO) {
      const r = await sb.from("post_reads").upsert({ post_id: id, user_id: S.uid, done_at: at }, { onConflict: "post_id,user_id" });
      if (r.error) { alert(navigator.onLine ? "Could not save. Please try again." : "You are offline. Please try again with internet."); return; }
    }
    S.reads[id] = { ...(S.reads[id] || { post_id: id, seen_at: at }), done_at: at };
    render();
  }

  // A small dashboard for each child: today, attendance, how learning is going, and what the school needs.
  function kidHead(k, i) {
    const today = (k.days || []).find((d) => d.d === todayStr());
    const tday = today ? (today.p ? { b: today.lt ? "Late" : "&#10003; In", c: today.lt ? "late" : "in", t: "In school today" } : { b: "Absent", c: "out", t: "Not in school today" })
      : { b: "–", c: "", t: "Register not taken yet" };
    const areas = k.areas || [], good = areas.filter((a) => a.level === "EE" || a.level === "ME").length;
    const todo = S.posts.filter((p) => pending(p) && (p.audience === k.cls || p.audience === "Whole school" || !p.audience)).length;
    const mood = !areas.length ? "" : good === areas.length ? `${esc(k.first)} is doing well at school. 🌟`
      : good * 2 >= areas.length ? `${esc(k.first)} is doing well in most areas, and growing in the others. 🌱`
      : `${esc(k.first)} is still growing in several areas. The teacher's ideas below can help at home. 🌱`;
    const pic = picUrl(k.photo) ? `<img class="pv-face" src="${esc(picUrl(k.photo))}" alt="${esc(k.first)}">` : `<span class="pv-face" style="background:${COLORS[i % COLORS.length]}" aria-hidden="true">${esc((k.first || "?").charAt(0))}</span>`;
    return `<div class="panel pv-dash"><div class="pv-kid">${pic}<div><h2>${esc(k.first)} <span class="tag">${esc(k.cls)}</span></h2>
      ${k.teacher ? `<p class="muted" style="margin:2px 0">Class teacher: ${esc(k.teacher)}</p>` : ""}</div></div>
      <div class="pv-stats">
        <div class="stat pv-${tday.c}"><b>${tday.b}</b><span>${tday.t}</span></div>
        <div class="stat"><b>${k.att != null ? esc(k.att) + "%" : "–"}</b><span>Attendance</span></div>
        <div class="stat"><b>${areas.length ? good + " of " + areas.length : "–"}</b><span>Learning areas going well</span></div>
        <div class="stat${todo ? " pv-todo" : ""}"><b>${todo}</b><span>Thing${todo === 1 ? "" : "s"} to do</span></div>
      </div>${mood ? `<p class="pv-mood">${mood}</p>` : ""}</div>`;
  }

  // ---------- notifications ----------
  const pushOK = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  const b64key = (s) => { const p = "=".repeat((4 - (s.length % 4)) % 4), b = atob((s + p).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from(b, (c) => c.charCodeAt(0)); };
  const swReady = () => Promise.race([navigator.serviceWorker.ready, new Promise((_, no) => setTimeout(() => no(new Error("The app's offline helper is not running.")), 6000))]);
  async function saveSub(sub) {
    const j = sub.toJSON();
    const r = await sb.from("push_subscriptions").upsert({ endpoint: j.endpoint, user_id: S.uid, p256dh: j.keys.p256dh, auth: j.keys.auth, ua: navigator.userAgent.slice(0, 200) }, { onConflict: "endpoint" });
    if (r.error) throw r.error;
  }
  async function subscribe() {
    const reg = await swReady();
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      let key = localStorage.getItem("matan_vapid") || "";
      if (!key) { key = (await api({ action: "vapid" })).key; try { localStorage.setItem("matan_vapid", key); } catch (e) {} }
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64key(key) });
    }
    await saveSub(sub);
    S.pushOn = true;
  }
  async function enablePush() {
    S.pushBusy = true; S.pushErr = ""; render();
    try {
      if (DEMO) { alert("Demo: in the real app your phone now asks to allow notifications from Matan Parents."); S.pushOn = true; }
      else {
        const perm = await Notification.requestPermission();
        if (perm === "granted") await subscribe();
        else if (perm === "denied") S.pushErr = "Notifications were blocked. To get them, allow notifications for this app in your phone's settings.";
      }
    } catch (e) { S.pushErr = "Could not turn on notifications: " + (e.message || e) + " Please try again."; }
    S.pushBusy = false; render();
  }
  // Every time the app opens: if notifications are allowed, make sure the school still has this phone.
  async function keepPush() {
    if (DEMO || !pushOK() || Notification.permission !== "granted" || !S.uid) return;
    try { await subscribe(); } catch (e) { S.pushOn = false; }
  }
  async function stopPush() {
    if (DEMO) { S.pushOn = false; return; }
    try {
      const reg = await swReady(), sub = await reg.pushManager.getSubscription();
      if (sub) { await sb.from("push_subscriptions").delete().eq("endpoint", sub.endpoint); await sub.unsubscribe(); }
    } catch (e) {}
    S.pushOn = false;
  }
  function pushCard() {
    if (S.pushOn) return "";
    const card = (inner) => `<section class="panel pv-card pv-push">${inner}</section>`;
    const why = `<p style="margin:4px 0 8px">Get a message on your phone when the school posts news or new learning results, and a reminder at 6 pm if you missed something.</p>`;
    if (!DEMO && !pushOK()) {
      if (ios() && !alone()) return card(`<h2 class="pv-sec">🔔 Notifications</h2>${why}<p style="margin:0">On an iPhone: first tap <b>Share</b> (the square with an arrow up), then <b>Add to Home Screen</b>. Open Matan Parents from the new icon, and turn notifications on there.</p>`);
      return "";
    }
    if (!DEMO && Notification.permission === "denied") return card(`<h2 class="pv-sec">🔔 Notifications are blocked</h2><p class="muted" style="margin:4px 0 0">To get school news on your phone, allow notifications for this app in your phone's settings, then open the app again.</p>`);
    return card(`<h2 class="pv-sec">🔔 Turn on notifications</h2>${why}
      ${S.pushErr ? `<p class="pv-err" role="alert">${esc(S.pushErr)}</p>` : ""}
      <button class="primary" id="pv_push" ${S.pushBusy ? "disabled" : ""}>${S.pushBusy ? "Turning on…" : "🔔 Turn on notifications"}</button>`);
  }

  function postHtml(p, inNeeds) {
    const r = S.reads[p.id], done = r && r.done_at, isNew = S.fresh.has(p.id);
    return `<article class="pv-post${isNew ? " new" : ""}">
      <p style="margin:0"><b>${esc(p.title)}</b>${isNew ? ` <span class="tag warn">New</span>` : ""}</p>
      <p class="muted" style="margin:2px 0">${esc(p.audience || "")}${p.author ? " · " + esc(p.author) : ""} · ${esc(when(p.created_at))}</p>
      ${p.body ? `<p class="post-body">${esc(p.body)}</p>` : ""}
      ${(p.photos || []).filter(picUrl).length ? `<div class="pv-pics">${p.photos.filter(picUrl).map((x) => thumb(x)).join("")}</div>` : ""}
      ${p.needs_action ? (done ? `<p class="tag ok" style="display:inline-block">&#10003; Done</p>`
        : `${p.due_on ? `<p class="muted" style="margin:4px 0">Needed by <b>${esc(day(p.due_on))}</b></p>` : ""}<button class="${inNeeds ? "primary" : "ghost"} pv-done" data-done="${p.id}">&#10003; Done</button>`) : ""}
    </article>`;
  }

  // ---------- photos: thumbnails, the weekly recap, monthly albums, and a big viewer ----------
  const thumb = (path) => { const i = S.pics.findIndex((x) => x.path === picPath(path)); return `<button class="pv-thumb" data-pic="${i}" aria-label="Open the photo"><img src="${esc(picUrl(path))}" alt="" loading="lazy"></button>`; };
  function collectPics() {   // every photo the parent can see, newest first, with its post
    S.pics = [];
    S.posts.forEach((p) => (p.photos || []).forEach((x) => { if (picUrl(x)) S.pics.push({ path: picPath(x), title: p.title, at: p.created_at, who: p.audience }); }));
  }
  function weekCard() {
    const now = new Date(), mon = monday(now);
    let start = mon, end = new Date(mon.getTime() + 7 * 864e5), label = "This week";
    const inRange = (t) => { const d = new Date(t); return d >= start && d < end; };
    if (now.getDay() >= 1 && now.getDay() <= 2 && !S.posts.some((p) => inRange(p.created_at))) {   // early in the week: show last week
      end = mon; start = new Date(mon.getTime() - 7 * 864e5); label = "Last week";
    }
    const posts = S.posts.filter((p) => inRange(p.created_at)), pics = S.pics.filter((x) => inRange(x.at));
    const ds = dstr(start), de = dstr(end);
    const kidLines = S.kids.map((k) => { const days = (k.days || []).filter((d) => d.d >= ds && d.d < de), inn = days.filter((d) => d.p).length;
      return days.length ? `<li><b>${esc(k.first)}</b> was in school <b>${inn} of ${days.length}</b> day${days.length === 1 ? "" : "s"}${inn === days.length ? " 🌟" : ""}</li>` : ""; }).join("");
    if (!posts.length && !kidLines) return "";
    const range = start.toLocaleDateString("en-GB", { day: "numeric", month: "short" }) + " – " + new Date(end.getTime() - 864e5).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
    return `<section class="panel pv-card pv-week"><h2 class="pv-sec">🗓️ ${label} at Matan</h2><p class="pv-range">${esc(range)}</p>
      ${kidLines ? `<ul class="pv-weeklist">${kidLines}</ul>` : ""}
      ${posts.length ? `<p style="margin:6px 0"><b>${posts.length}</b> activit${posts.length === 1 ? "y" : "ies"} and news: ${posts.slice(0, 4).map((p) => esc(p.title)).join(" · ")}${posts.length > 4 ? " …" : ""}</p>` : ""}
      ${pics.length ? `<div class="pv-strip">${pics.slice(0, 6).map((x) => thumb(x.path)).join("")}</div>
        <p style="margin:6px 0 0"><a class="pv-more" href="#pv_gallery">See all ${pics.length} photo${pics.length === 1 ? "" : "s"} of the week ↓</a></p>` : ""}
    </section>`;
  }
  function gallery() {
    if (!S.pics.length) return "";
    const months = {};
    S.pics.forEach((x) => { const k = new Date(x.at).toLocaleDateString("en-GB", { month: "long", year: "numeric" }); (months[k] = months[k] || []).push(x); });
    return `<section class="panel pv-card" id="pv_gallery"><h2 class="pv-sec">📸 Photos</h2>
      ${Object.entries(months).map(([m, xs]) => `<h3 class="pv-h">${esc(m)} <span class="muted">· ${xs.length} photo${xs.length === 1 ? "" : "s"}</span></h3>
        <div class="pv-grid">${xs.map((x) => thumb(x.path)).join("")}</div>`).join("")}
      <p class="muted" style="margin-bottom:0">Only children whose parents agreed to photos appear in them. Please do not share school photos on social media.</p></section>`;
  }
  function viewer() {
    const x = S.pics[S.box];
    if (!x) return "";
    return `<div class="pv-box" role="dialog" aria-modal="true" aria-label="Photo">
      <img src="${esc(picUrl(x.path))}" alt="">
      <p>${esc(x.title)} <span>· ${esc(when(x.at))}</span></p>
      <div class="pv-box-btns"><button class="ghost" data-box="-1" ${S.box > 0 ? "" : "disabled"}>‹ Newer</button><button class="primary" data-box="x">Close</button><button class="ghost" data-box="1" ${S.box < S.pics.length - 1 ? "" : "disabled"}>Older ›</button></div></div>`;
  }
  function bindPics() {
    main.querySelectorAll("[data-pic]").forEach((b) => (b.onclick = () => { S.box = +b.dataset.pic; openBox(); }));
  }
  function openBox() {
    let el = $("pv_box_wrap");
    if (!el) { el = document.createElement("div"); el.id = "pv_box_wrap"; document.body.appendChild(el); }
    el.innerHTML = viewer();
    el.querySelectorAll("[data-box]").forEach((b) => (b.onclick = () => { const v = b.dataset.box; if (v === "x") { S.box = -1; el.innerHTML = ""; return; } S.box += +v; openBox(); }));
    const c = el.querySelector("[data-box='x']"); if (c) c.focus();
  }
  addEventListener("keydown", (e) => { if (e.key === "Escape" && S.box >= 0) { S.box = -1; const el = $("pv_box_wrap"); if (el) el.innerHTML = ""; } });

  function learning(k) {
    const days = (k.days || []).slice().reverse().map((d) => `<li class="pv-day ${d.p ? (d.lt ? "late" : "in") : "out"}"><span>${esc(day(d.d))}</span><b>${d.p ? (d.lt ? "Late" : "In") : "Absent"}</b></li>`).join("");
    const areas = (k.areas || []).map((a) => `<li class="pv-area"><span>${esc(a.area)}</span><b class="pv-lv ${LV[a.level] || ""}">${esc(cap(a.text))}</b></li>`).join("");
    const n = k.note;
    return `<article class="panel pv-card">
      <h2 class="pv-sec">${esc(k.first)}'s learning${k.term ? ` <span class="muted">· ${esc(k.term)}${k.sofar ? " (so far)" : ""}</span>` : ""}</h2>
      ${areas ? `<ul class="pv-areas">${areas}</ul>` : `<p class="muted">No learning levels yet this term. They appear after the class's first assessments.</p>`}
      ${k.best ? `<p>${esc(k.first)} is doing best in <b>${esc(k.best)}</b>.</p>` : ""}
      ${k.tip ? `<div class="pv-tip"><b>Something to try at home:</b> ${esc(cap(k.tip))}</div>` : ""}
      ${n ? `<h3 class="pv-h">From the teacher</h3><p>${esc(n.summary)}</p>
        ${n.strengths && n.strengths.length ? `<p style="margin-bottom:2px"><b>Doing well</b></p><ul>${n.strengths.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
        ${n.ideas && n.ideas.length ? `<p style="margin-bottom:2px"><b>Ideas for home</b></p><ul>${n.ideas.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}` : ""}
      ${days ? `<h3 class="pv-h">The last school days</h3><ul class="pv-days">${days}</ul>` : ""}
      <p class="muted" style="margin-bottom:0">Last changed ${esc(fmt(k.at))}.</p>
    </article>`;
  }

  function render() {
    const needs = S.posts.filter(pending), hr = new Date().getHours();
    const hi = S.first ? "Welcome" : "Welcome back";
    let h = `<div class="pv-hello"><h2>${hi}${S.greet ? ", " + esc(S.greet) : ""} 👋</h2>
      <p class="muted" style="margin:2px 0 0">${new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })} · Good ${hr < 12 ? "morning" : hr < 17 ? "afternoon" : "evening"}</p></div>`;
    collectPics();
    h += S.kids.map(kidHead).join("");
    h += pushCard();
    if (S.picErr) h += `<p class="note watch">Some photos could not be opened (${esc(S.picErr)}). Press Refresh in a moment; if it stays, tell the school.</p>`;
    h += weekCard();
    h += feesCard();
    h += `<section class="panel pv-card"><h2 class="pv-sec">🔔 ${needs.length ? `${needs.length} thing${needs.length === 1 ? "" : "s"} the school needs from you` : "Nothing needed from you right now"}</h2>
      ${needs.length ? needs.map((p) => postHtml(p, true)).join("") : `<p class="muted" style="margin:4px 0 0">When the class needs something (things to bring, a form, a meeting), it shows here.</p>`}</section>`;
    const news = S.posts.filter((p) => !pending(p));
    h += `<section class="panel pv-card"><h2 class="pv-sec">📢 News from school</h2>
      ${news.length ? news.map((p) => postHtml(p, false)).join("") : `<p class="muted" style="margin:4px 0 0">No news yet.</p>`}</section>`;
    h += gallery();
    h += S.kids.map(learning).join("");
    h += `<div class="panel pv-card pv-foot">${footer()}</div>`;
    main.innerHTML = h;
    main.querySelectorAll("[data-done]").forEach((b) => (b.onclick = () => markDone(b.dataset.done)));
    bindPics();
    const pb = $("pv_push"); if (pb) pb.onclick = enablePush;
    const po = $("pv_pushoff"); if (po) po.onclick = async () => { await stopPush(); render(); };
    bindFooter();
  }

  async function home() {
    main.innerHTML = `<p class="muted">Loading…</p>`;
    let r;
    try { r = await load(); } catch (e) {
      main.innerHTML = `<div class="panel pv-card"><p>${navigator.onLine ? "Could not load the app right now." : "You are offline, and the app has not been saved on this phone yet."}</p><button class="primary" id="pv_again">Try again</button></div>`;
      $("pv_again").onclick = home; return;
    }
    if (!r) { SIGNED = false; instShow(); return loginView(); }
    SIGNED = true; instShow();
    if (r.staff) {
      // staff who are also parents at the school: sign out of the staff app here, then sign in as a parent
      const waiting = (() => { try { return JSON.parse(localStorage.getItem("matan_outbox") || "[]").filter((x) => x.owner === r.uid).length; } catch (e) { return 0; } })();
      const draw = (ask) => {
        main.innerHTML = `<div class="panel pv-card"><h2>This app is for parents</h2><p>You are signed in on this phone as school staff.</p>
          ${ask ? `<p class="note watch">Sign out of the staff app on this phone? You can sign in to it again with your email and password.${waiting ? ` <b>${waiting} save${waiting === 1 ? " has" : "s have"} not uploaded yet:</b> open the staff app with internet first, or ${waiting === 1 ? "it waits" : "they wait"} on this phone until you sign in there again.` : ""}</p>
            <p><button class="primary" id="pv_asp">Yes, sign out and sign in as a parent</button> <button class="ghost" id="pv_no">Cancel</button></p>`
          : `<p><a class="primary pv-link" href="./">Open the staff app</a> <button class="ghost" id="pv_asp">Sign in as a parent</button></p>
            <p class="muted" style="font-size:.9rem">For staff who also have a child at the school. One phone can be signed in to only one of the two apps at a time.</p>`}</div>`;
        $("pv_asp").onclick = ask ? async () => {
          $("pv_asp").disabled = true;
          if (DEMO) S.demoParent = true; else await sb.auth.signOut({ scope: "local" }).catch(() => {});
          try { ["matan_cache_owner", "matan_synced_at", "matan_marks_draft"].forEach((k) => localStorage.removeItem(k)); } catch (e) {}
          if (window.caches) caches.delete("matan-data").catch(() => {});
          SIGNED = false; instShow(); loginView();
        } : () => draw(true);
        const no = $("pv_no"); if (no) no.onclick = () => draw(false);
      };
      draw(false);
      return;
    }
    if (!r.kids.length) {
      main.innerHTML = `<div class="panel pv-card"><h2>Nothing to show yet</h2><p>${r.waiting ? "Your child's page is being prepared by the school. Please look again later today." : "This login no longer has access to a child. If you think this is a mistake, ask the school."}</p>${footer()}</div>`;
      bindFooter(); return;
    }
    S.fresh = new Set(S.posts.filter((p) => !S.reads[p.id]).map((p) => p.id));
    render();
    markSeen().catch(() => {});
    keepPush().then(() => { if (S.pushOn) render(); });
  }

  const footer = () => `${S.pushOn ? `<p style="margin-top:0">🔔 Notifications are on for this phone. <button class="ghost" id="pv_pushoff" style="margin:0 0 0 6px;padding:2px 10px">Turn off</button></p>` : ""}
    <p style="margin-top:0">Questions? Please talk to the class teacher or the school office.</p>
    <p class="muted">The school keeps your child's records safe under Kenya's Data Protection Act 2019. You see only your own child.</p>
    <button class="ghost" id="pv_ref">Refresh</button> <button class="ghost" id="pv_out">Sign out</button>`;
  function bindFooter() {
    const rf = $("pv_ref"); if (rf) rf.onclick = home;
    const so = $("pv_out"); if (so) so.onclick = async () => {
      if (!confirm("Sign out of Matan Parents on this phone? You can sign in again with your phone number and PIN.")) return;
      await stopPush();   // this phone stops getting this parent's notifications
      if (!DEMO) await sb.auth.signOut({ scope: "local" }).catch(() => {});
      if (window.caches) caches.delete("matan-data").catch(() => {});
      SIGNED = false; instShow(); loginView("You are signed out");
    };
  }

  // ---------- made-up data for ?demo ----------
  function demoLoad() {
    if (/[?&]demo=staff/.test(location.search) && !S.demoParent) return { kids: [], staff: true, uid: "demo-staff" };   // a staff member's phone
    if (S.kids.length) return { kids: S.kids };
    const days = [], d = new Date();
    for (let i = 0; days.length < 10 && i < 20; i++) {
      const x = new Date(d.getTime() - i * 864e5); if (x.getDay() === 0 || x.getDay() === 6) continue;
      days.push({ d: dstr(x), p: days.length !== 4, lt: days.length === 2 });
    }
    S.kids = [{ first: "Amani", cls: "PP1", teacher: "Ms. Chebet (demo)", term: "Term 3 2026", sofar: true, att: 92, days,
      areas: [{ area: "Language Activities", level: "ME", text: "doing well" }, { area: "Mathematical Activities", level: "EE", text: "doing very well" },
        { area: "Environmental Activities", level: "AE", text: "getting there" }, { area: "Psychomotor and Creative Activities", level: "ME", text: "doing well" },
        { area: "Religious Education Activities", level: "ME", text: "doing well" }],
      best: "Mathematical Activities", tip: "talk about plants, animals and the weather when you walk outside.",
      note: { summary: "Amani joins in happily and counts with confidence. Naming things in nature is still growing.", strengths: ["Counts objects to 20", "Shares and takes turns"], ideas: ["Name three things you see on the way home"] },
      at: new Date().toISOString() }];
    const ago = (h) => new Date(Date.now() - h * 36e5).toISOString(), plus = (n) => dstr(new Date(Date.now() + n * 864e5));
    S.posts = [
      { id: "p1", audience: "PP1", author: "Ms. Chebet (demo)", title: "Swimming tomorrow", body: "Please pack a towel, a swimming costume and a snack.", needs_action: true, due_on: plus(1), created_at: ago(2) },
      { id: "p2", audience: "PP1", author: "Ms. Chebet (demo)", title: "Painting project this week", body: "Please send your child with an old shirt or apron and a box of crayons by Wednesday.", needs_action: true, due_on: plus(3), created_at: ago(26) },
      { id: "p3", audience: "PP1", author: "Ms. Chebet (demo)", title: "We did a small check today", body: "We did a short check in class today. You can see your child's learning levels in the app, under Learning.", needs_action: false, created_at: ago(30) },
      { id: "p4", audience: "Whole school", author: "Mrs. Wairimu (demo director)", title: "School closes early on Friday", body: "School closes on Friday at 12 noon. Please pick up your child on time.", needs_action: false, created_at: ago(80) }];
    S.reads = { p3: { post_id: "p3", seen_at: ago(20), done_at: null } };
    S.greet = "Mama Amani";
    // made-up pictures (drawn here; no real child)
    const pic = (bg, emoji, n) => { const k = "demo/" + n + ".svg";
      S.url[k] = "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect width="400" height="300" fill="${bg}"/><circle cx="330" cy="60" r="34" fill="#fff6" /><text x="200" y="190" font-size="130" text-anchor="middle">${emoji}</text></svg>`); return k; };
    S.posts.push({ id: "p5", audience: "PP1", author: "Ms. Chebet (demo)", title: "Painting day", body: "The children painted their favourite animals.", needs_action: false, created_at: ago(5),
      photos: [pic("#f4a261", "🎨", 1), pic("#2a9d8f", "🖌️", 2), pic("#e9c46a", "🦁", 3)] });
    S.posts.push({ id: "p6", audience: "Whole school", author: "Mrs. Wairimu (demo director)", title: "Sports morning", body: "Races and games on the field.", needs_action: false, created_at: ago(40 * 24),
      photos: [pic("#457b9d", "⚽", 4), pic("#e76f51", "🏃", 5)] });
    S.posts.sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
    S.kids[0].photo = pic("#8ecae6", "🧒", 0);
    S.kids[0].lid = "demo-kid";
    S.fees = { "demo-kid": { term_label: "Term 3 2026", amount_due: 18500, amount_paid: 12000, pay_ref: "MPK-0142", pay_link: "" } };
    S.feeInfo = { paybill: "123456 (demo)", account_hint: "", pay_link: "https://example.com/demo-payment", note: "Fees are due by the first week of term." };
    return { kids: S.kids };
  }

  if ("serviceWorker" in navigator) navigator.serviceWorker.addEventListener("message", (e) => { if (e.data && e.data.type === "refresh" && SIGNED) home(); });

  // ---------- start ----------
  (async () => {
    if (tokenFromLink()) return redeemView("");
    if (DEMO) return loginView("Demo: Matan Parents");
    try {
      const { data } = await sb.auth.getSession();
      if (data && data.session) return home();
    } catch (e) {}
    loginView();
  })();
})();
