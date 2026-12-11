// api/_push.js: sends notifications to parents' phones (Web Push). Used by api/parent.js and api/keepalive.js.
// Files in api/ that start with "_" are not web addresses; they are only used by the others.
//
// Web Push is free and built into phones' browsers. Each message is encrypted for the one phone (RFC 8291), so
// Google's, Apple's or Mozilla's delivery services pass it on without being able to read it. The school's own
// signing key (VAPID, RFC 8292) is made from PARENT_PIN_SECRET, so there is no extra key to set up or lose.
// No outside package is used: only Node's built-in crypto.

const crypto = require("crypto");
const b64d = (s) => Buffer.from(String(s).replace(/-/g, "+").replace(/_/g, "/"), "base64");
const hmac = (key, data) => crypto.createHmac("sha256", key).update(data).digest();

let KEYS = null;
function vapidKeys() {
  if (KEYS) return KEYS;
  const secret = process.env.PARENT_PIN_SECRET;
  if (!secret) return null;
  for (let i = 0; i < 5; i++) {   // a valid key on the first try, except about once in 4 billion
    const d = hmac(secret, "matan-vapid-key-" + i);
    try {
      const ecdh = crypto.createECDH("prime256v1");
      ecdh.setPrivateKey(d);
      const pub = ecdh.getPublicKey();
      const priv = crypto.createPrivateKey({ format: "jwk", key: { kty: "EC", crv: "P-256", d: d.toString("base64url"),
        x: pub.subarray(1, 33).toString("base64url"), y: pub.subarray(33, 65).toString("base64url") } });
      KEYS = { pub: pub.toString("base64url"), priv };
      return KEYS;
    } catch (e) { /* try the next one */ }
  }
  return null;
}
const publicKey = () => { const k = vapidKeys(); return k ? k.pub : ""; };

function vapidHeader(endpoint) {
  const k = vapidKeys();
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL || "matansapp.vercel.app";
  const part = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const unsigned = part({ typ: "JWT", alg: "ES256" }) + "." + part({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: "https://" + host });
  const sig = crypto.sign("sha256", Buffer.from(unsigned), { key: k.priv, dsaEncoding: "ieee-p1363" });
  return `vapid t=${unsigned}.${sig.toString("base64url")}, k=${k.pub}`;
}

// RFC 8291 (aes128gcm): only the phone with these keys can read the message.
function encrypt(plain, p256dh, authSecret) {
  const ua = b64d(p256dh), auth = b64d(authSecret);
  const ecdh = crypto.createECDH("prime256v1"), as = ecdh.generateKeys();
  const shared = ecdh.computeSecret(ua);
  const ikm = hmac(hmac(auth, shared), Buffer.concat([Buffer.from("WebPush: info\0"), ua, as, Buffer.from([1])]));
  const salt = crypto.randomBytes(16), prk = hmac(salt, ikm);
  const cek = hmac(prk, Buffer.concat([Buffer.from("Content-Encoding: aes128gcm\0"), Buffer.from([1])])).subarray(0, 16);
  const nonce = hmac(prk, Buffer.concat([Buffer.from("Content-Encoding: nonce\0"), Buffer.from([1])])).subarray(0, 12);
  const c = crypto.createCipheriv("aes-128-gcm", cek, nonce);
  const body = Buffer.concat([c.update(Buffer.concat([plain, Buffer.from([2])])), c.final(), c.getAuthTag()]);
  const head = Buffer.alloc(21);
  salt.copy(head, 0); head.writeUInt32BE(4096, 16); head.writeUInt8(65, 20);
  return Buffer.concat([head, as, body]);
}

// Sends one message to one phone. Returns the delivery service's answer (201 = sent; 404 or 410 = that phone is gone).
async function sendOne(sub, msg) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 8000);
  try {
    const r = await fetch(sub.endpoint, { method: "POST", signal: ctl.signal, headers: {
      "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: "86400", Urgency: "normal",
      Authorization: vapidHeader(sub.endpoint) }, body: encrypt(Buffer.from(JSON.stringify(msg)), sub.p256dh, sub.auth) });
    return r.status;
  } catch (e) { return 0; } finally { clearTimeout(t); }
}

// db(path, opts) is api/parent.js's call() bound to the service key. msgFor(user_id) returns the message, or null.
// Returns how many phones got it. Phones that are gone (the parent cleared the browser) are removed.
async function sendToUsers(db, userIds, msgFor) {
  const ids = [...new Set(userIds)].filter((x) => /^[0-9a-fA-F-]{36}$/.test(x));
  if (!ids.length || !vapidKeys()) return 0;
  let subs = [];
  for (let i = 0; i < ids.length; i += 100) {
    const r = await db("/rest/v1/push_subscriptions?select=endpoint,user_id,p256dh,auth&user_id=in.(" + ids.slice(i, i + 100).join(",") + ")");
    if (r.ok && r.json) subs = subs.concat(r.json);
  }
  let sent = 0;
  await Promise.all(subs.map(async (s) => {
    const msg = msgFor(s.user_id);
    if (!msg) return;
    const st = await sendOne(s, msg);
    if (st >= 200 && st < 300) sent++;
    else if (st === 404 || st === 410) await db("/rest/v1/push_subscriptions?endpoint=eq." + encodeURIComponent(s.endpoint), { method: "DELETE", prefer: "return=minimal" });
  }));
  return sent;
}

// The 6 pm message. Monday to Thursday: only parents with news not opened (last 7 days) or something to do.
// Friday: every parent gets their child's week (days in school, activities, photos) plus anything still to do;
// on the last Friday of a month it also mentions the month's photo album.
async function dailyReminder(db, now = Date.now()) {   // now: only tests pass a different time
  if (!vapidKeys()) return 0;
  const subs = await db("/rest/v1/push_subscriptions?select=user_id");
  const users = [...new Set((subs.json || []).map((s) => s.user_id))];
  if (!users.length) return 0;
  const kNow = new Date(now + 3 * 3600e3);                                   // Kenya time, read with getUTC...
  const today = kNow.toISOString().slice(0, 10), friday = kNow.getUTCDay() === 5;
  const kMon = new Date(Date.UTC(kNow.getUTCFullYear(), kNow.getUTCMonth(), kNow.getUTCDate() - ((kNow.getUTCDay() + 6) % 7)));
  const monStr = kMon.toISOString().slice(0, 10), weekStart = kMon.getTime() - 3 * 3600e3;   // Monday 00:00 in Kenya
  const kMonth1 = Date.UTC(kNow.getUTCFullYear(), kNow.getUTCMonth(), 1) - 3 * 3600e3;
  const lastFriday = friday && new Date(kNow.getTime() + 7 * 864e5).getUTCMonth() !== kNow.getUTCMonth();
  const monthName = kNow.toLocaleDateString("en-GB", { month: "long", timeZone: "UTC" });
  const since = new Date(Math.min(now - 14 * 864e5, kMonth1)).toISOString(), week = now - 7 * 864e5;
  const [links, kids, posts] = await Promise.all([
    db("/rest/v1/parent_links?select=user_id,learner_id&user_id=in.(" + users.join(",") + ")"),
    db("/rest/v1/learners?select=id,class_id&active=eq.true"),
    db("/rest/v1/school_posts?select=id,class_id,needs_action,due_on,created_at,photos&removed_at=is.null&created_at=gte." + encodeURIComponent(since))]);
  const cls = Object.fromEntries((kids.json || []).map((k) => [k.id, k.class_id]));
  const ps = posts.json || [];
  if (!ps.length && !friday) return 0;
  const reads = ps.length ? await db("/rest/v1/post_reads?select=post_id,user_id,done_at&post_id=in.(" + ps.map((p) => p.id).join(",") + ")") : { json: [] };
  // on Fridays: each child's first name and school days, from their parent summary
  const snap = {};
  if (friday) {
    const kidIds = [...new Set((links.json || []).map((l) => l.learner_id))];
    for (let i = 0; i < kidIds.length; i += 100) {
      const r = await db("/rest/v1/parent_snapshots?select=learner_id,data&learner_id=in.(" + kidIds.slice(i, i + 100).join(",") + ")");
      (r.json || []).forEach((x) => { snap[x.learner_id] = x.data || {}; });
    }
  }
  const rd = {};
  (reads.json || []).forEach((r) => { rd[r.post_id + "|" + r.user_id] = r; });
  const mine = {}, kidsOf = {};
  (links.json || []).forEach((l) => { if (cls[l.learner_id] != null) { (mine[l.user_id] = mine[l.user_id] || new Set()).add(cls[l.learner_id]); (kidsOf[l.user_id] = kidsOf[l.user_id] || []).push(l.learner_id); } });
  const msg = {};
  users.forEach((u) => {
    const c = mine[u]; if (!c) return;
    let todo = 0, unseen = 0, wPosts = 0, wPics = 0, mPics = 0;
    ps.filter((p) => p.class_id == null || c.has(p.class_id)).forEach((p) => {
      const r = rd[p.id + "|" + u], t = new Date(p.created_at).getTime(), n = (p.photos || []).length;
      if (p.needs_action && !(r && r.done_at) && (!p.due_on || p.due_on >= today)) todo++;
      else if (!r && t > week) unseen++;
      if (t >= weekStart) { wPosts++; wPics += n; }
      if (t >= kMonth1) mPics += n;
    });
    const parts = [];
    if (todo) parts.push(`${todo} thing${todo === 1 ? "" : "s"} the school needs from you`);
    if (unseen) parts.push(`${unseen} new message${unseen === 1 ? "" : "s"}`);
    if (friday) {
      const ks = [...new Set(kidsOf[u])].map((id) => snap[id]).filter(Boolean);
      const days = ks.map((k) => { const d = (k.days || []).filter((x) => x.d >= monStr && x.d <= today); return { k, inn: d.filter((x) => x.p).length, n: d.length }; });
      const who = ks.length === 1 ? ks[0].first + "'s" : "Your children's";
      const bits = [];
      days.forEach((d) => { if (d.n) bits.push((ks.length > 1 ? d.k.first + ": " : "") + `in school ${d.inn} of ${d.n} days`); });
      if (wPosts) bits.push(`${wPosts} activit${wPosts === 1 ? "y" : "ies"}`);
      if (wPics) bits.push(`${wPics} photo${wPics === 1 ? "" : "s"}`);
      if (!bits.length && !parts.length) return;
      let body = bits.length ? bits.join(" · ") + "." : "";
      if (parts.length) body += (body ? " " : "") + "You also have " + parts.join(" and ") + ".";
      if (lastFriday && mPics) body += ` The ${monthName} album has ${mPics} photo${mPics === 1 ? "" : "s"}.`;
      msg[u] = { title: who + " week at Matan", body: body + " Tap to see.", url: "/parent.html", tag: "matan-week" };
      return;
    }
    if (!todo && !unseen) return;
    msg[u] = { title: "Matan Parents", body: "You have " + parts.join(" and ") + ". Tap to open.", url: "/parent.html", tag: "matan-reminder" };
  });
  return sendToUsers(db, Object.keys(msg), (u) => msg[u]);
}

module.exports = { publicKey, sendToUsers, dailyReminder, encrypt, vapidKeys };
