// api/parent.js: a Vercel function for the parent app (parent.html). Needs migration 18.
// Environment variables: SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY,
//   PARENT_PIN_SECRET (any long random text; keep it the same for ever, or every parent must set a new PIN)
//
// Actions:
//  - "invite" (a signed-in staff member): makes a one-time link for a child's guardian. The staff member sends it
//    by WhatsApp from their own phone. Only the hash of the link is stored. It works once, for 14 days.
//    The staff member must be allowed to see the child (the database rules decide, with their own sign-in).
//  - "redeem" (the parent, not signed in): the link, the last 4 digits of the guardian's phone number, and the
//    4-digit PIN the parent chooses. After 5 wrong tries the link stops working. When right, the parent gets a login
//    (one per phone number), linked to every child whose guardian has that phone number, and is signed in.
//    A new link is also how a parent who forgot the PIN sets a new one.
//  - "login" (the parent, not signed in): phone number + PIN. 5 wrong PINs in a row lock that number for 15 minutes.
//  - "vapid": the public key phones need to turn on notifications (public, like the address of a letterbox).
//  - "notify_post" (staff, after posting news): a notification to the phones of the parents who can see the post.
//  - "notify_learning" (the staff app, when a child's learning levels changed): "New learning results for Amani",
//    at most once a day per child. See api/_push.js; the 6 pm reminder runs from api/keepalive.js.
// The PIN is never stored. The login's real password is made from the phone number, the PIN and PARENT_PIN_SECRET,
// which only this server knows, so nobody can guess PINs against the database directly: every try comes here.
// Parents can read only their own child's summary and the school news; every other table is staff-only.

const crypto = require("crypto");
const push = require("./_push");
const DAYS = 14, MAX_TRIES = 5;

const base = () => process.env.SUPABASE_URL;
async function call(path, { method = "GET", key, token, body, prefer } = {}) {
  // The new Supabase keys (sb_publishable_..., sb_secret_...) are not JWTs and go in the apikey header only.
  const headers = { apikey: key, "Content-Type": "application/json" };
  if (token) headers.Authorization = "Bearer " + token;
  else if (!String(key).startsWith("sb_")) headers.Authorization = "Bearer " + key;
  if (prefer) headers.Prefer = prefer;
  const r = await fetch(base() + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  let json = null;
  try { json = await r.json(); } catch (e) { /* empty body */ }
  return { ok: r.ok, status: r.status, json };
}

// "0712 345 678", "+254 712 345678" and "254712345678" are the same number: 254712345678.
function phone254(p) {
  let d = String(p || "").replace(/[^\d+]/g, "").replace(/^\+/, "");
  if (/^0\d{9}$/.test(d)) d = "254" + d.slice(1);
  if (/^[17]\d{8}$/.test(d)) d = "254" + d;
  return /^\d{9,15}$/.test(d) ? d : "";
}
const sha = (t) => crypto.createHash("sha256").update(String(t)).digest("hex");
const enc = encodeURIComponent;
const parentEmail = (phone) => "parent." + phone + "@parents.matansapp.vercel.app";   // never emailed; only a login name
const pinPassword = (phone, pin) => crypto.createHmac("sha256", process.env.PARENT_PIN_SECRET).update(phone + ":" + pin).digest("base64url");
// PINs that are too easy to guess
function pinProblem(pin) {
  if (!/^\d{4}$/.test(pin)) return "Choose a PIN of exactly 4 numbers.";
  if (/^(\d)\1{3}$/.test(pin) || ["1234", "4321", "0123", "9876", "1212", "2580"].includes(pin)) return "That PIN is too easy to guess. Choose another one.";
  return "";
}
const LOCK_MIN = 15;
// "Jane Wanjiru" is greeted as Jane; "Mama Amani" and "Mrs. Kamau" keep both words (the same as the staff app).
const greetName = (g) => { const w = String(g || "").trim().split(/\s+/).filter(Boolean);
  return !w.length ? "" : /^(mr|mrs|ms|miss|dr|mama|baba|mzee|pastor|rev)\.?$/i.test(w[0]) && w[1] ? w[0] + " " + w[1] : w[0]; };
const isId = (x) => /^[0-9a-fA-F-]{36}$/.test(String(x));
const nairobiTime = (t) => new Date(t).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Nairobi" });
async function signIn(email, password) {
  const r = await call("/auth/v1/token?grant_type=password", { method: "POST", key: process.env.SUPABASE_ANON_KEY, body: { email, password } });
  return r.ok && r.json && r.json.access_token ? { access_token: r.json.access_token, refresh_token: r.json.refresh_token } : null;
}

module.exports = async function handler(req, res) {
  const send = (code, obj) => { res.statusCode = code; res.setHeader("Content-Type", "application/json"); res.setHeader("Cache-Control", "no-store"); res.end(JSON.stringify(obj)); };
  if (req.method !== "POST") return send(405, { error: "Use POST." });
  for (const k of ["SUPABASE_URL", "SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY"]) {
    if (!process.env[k]) return send(500, { error: "The parent page is not set up yet: " + k + " is missing in Vercel." });
  }
  const anon = process.env.SUPABASE_ANON_KEY, service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  let body = req.body;
  try { if (typeof body === "string") body = JSON.parse(body); } catch (e) { body = {}; }
  body = body || {};

  const db = (path, o = {}) => call(path, { ...o, key: service });
  const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  // the signed-in staff member's id, or "" (checked with their own sign-in, so the database rules apply)
  const staffId = async () => {
    if (!token) return "";
    const user = await call("/auth/v1/user", { key: anon, token });
    if (!user.ok || !user.json || !user.json.id) return "";
    const me = await call("/rest/v1/staff?select=id&id=eq." + enc(user.json.id), { key: anon, token });
    return me.ok && me.json && me.json.length ? user.json.id : "";
  };
  try {
    if (body.action === "vapid") {
      const key = push.publicKey();
      return key ? send(200, { key }) : send(500, { error: "Notifications are not set up yet: PARENT_PIN_SECRET is missing in Vercel." });
    }

    if (body.action === "notify_post") {
      const me = await staffId();
      if (!me) return send(403, { error: "Only school staff can send notifications." });
      if (!isId(body.post_id)) return send(400, { error: "Missing post." });
      const pr = await call("/rest/v1/school_posts?select=id,class_id,audience,title,body,needs_action,removed_at&id=eq." + enc(body.post_id), { key: anon, token });
      const p = pr.ok && pr.json && pr.json[0];
      if (!p || p.removed_at) return send(404, { error: "That post was not found." });
      let users;
      if (p.class_id == null) users = ((await db("/rest/v1/parent_links?select=user_id")).json || []).map((x) => x.user_id);
      else {
        const kids = ((await db("/rest/v1/learners?select=id&active=eq.true&class_id=eq." + enc(p.class_id))).json || []).map((k) => k.id);
        users = [];
        for (let i = 0; i < kids.length; i += 100) {
          const r = await db("/rest/v1/parent_links?select=user_id&learner_id=in.(" + kids.slice(i, i + 100).join(",") + ")");
          users = users.concat((r.json || []).map((x) => x.user_id));
        }
      }
      users = [...new Set(users)];
      const text = String(p.body || "").replace(/\s+/g, " ").trim();
      const msg = { title: (p.audience ? p.audience + ": " : "") + p.title, body: (p.needs_action ? "Needs you. " : "") + (text.length > 140 ? text.slice(0, 137) + "…" : text),
        url: "/parent.html", tag: "post-" + p.id };
      const phones = await push.sendToUsers(db, users, () => msg);
      return send(200, { families: users.length, phones });
    }

    if (body.action === "notify_learning") {
      const me = await staffId();
      if (!me) return send(403, { error: "Only school staff can send notifications." });
      const want = (Array.isArray(body.learner_ids) ? body.learner_ids : []).filter(isId).slice(0, 200);
      if (!want.length) return send(200, { phones: 0 });
      // only children this staff member may see (their own sign-in decides)
      const vis = await call("/rest/v1/learners?select=id&id=in.(" + want.join(",") + ")", { key: anon, token });
      const ids = (vis.json || []).map((x) => x.id);
      if (!ids.length) return send(200, { phones: 0 });
      const dayAgo = new Date(Date.now() - 20 * 3600e3).toISOString();
      const sn = await db("/rest/v1/parent_snapshots?select=learner_id,data,notified_at&learner_id=in.(" + ids.join(",") + ")");
      const due = (sn.json || []).filter((r) => !r.notified_at || r.notified_at < dayAgo);
      if (!due.length) return send(200, { phones: 0 });
      const first = Object.fromEntries(due.map((r) => [r.learner_id, (r.data && r.data.first) || "your child"]));
      const lk = await db("/rest/v1/parent_links?select=user_id,learner_id&learner_id=in.(" + due.map((r) => r.learner_id).join(",") + ")");
      const kidsOf = {};
      (lk.json || []).forEach((l) => { (kidsOf[l.user_id] = kidsOf[l.user_id] || []).push(first[l.learner_id]); });
      const phones = await push.sendToUsers(db, Object.keys(kidsOf), (u) => ({ title: "Matan Parents",
        body: "New learning results for " + [...new Set(kidsOf[u])].join(" and ") + ". Tap to see them.", url: "/parent.html", tag: "learning" }));
      await db("/rest/v1/parent_snapshots?learner_id=in.(" + due.map((r) => r.learner_id).join(",") + ")", { method: "PATCH", prefer: "return=minimal", body: { notified_at: new Date().toISOString() } });
      return send(200, { phones });
    }

    if (body.action === "invite") {
      if (!token) return send(401, { error: "Please sign in again." });
      const user = { json: { id: await staffId() } };
      if (!user.json.id) return send(403, { error: "Only school staff can invite parents." });
      const lid = String(body.learner_id || "");
      if (!/^[0-9a-fA-F-]{36}$/.test(lid)) return send(400, { error: "Missing child." });
      // read with the staff member's own sign-in: the rules decide whether they may see this child
      const gs = await call("/rest/v1/guardians?select=id,name,phone&learner_id=eq." + enc(lid), { key: anon, token });
      if (!gs.ok || !gs.json || !gs.json.length) return send(404, { error: "No guardian is recorded for this child. Add one on the learner's page." });
      const g = gs.json.find((x) => phone254(x.phone));
      if (!g) return send(400, { error: "The guardian has no usable phone number. Add it on the learner's page first." });
      const secret = crypto.randomBytes(18).toString("base64url");
      // only the newest link for this guardian works
      await call("/rest/v1/parent_invites?guardian_id=eq." + enc(g.id) + "&used_at=is.null", { method: "DELETE", key: service, prefer: "return=minimal" });
      const expires = new Date(Date.now() + DAYS * 864e5).toISOString();
      const ins = await call("/rest/v1/parent_invites", { method: "POST", key: service, prefer: "return=minimal",
        body: { token_hash: sha(secret), guardian_id: g.id, learner_id: lid, created_by: user.json.id, expires_at: expires } });
      if (!ins.ok) return send(502, { error: ins.status === 404 ? "The parent page needs migration 18. Ask the director to run it in Supabase." : "The invite could not be made. Please try again." });
      const host = req.headers["x-forwarded-host"] || req.headers.host;
      return send(200, { link: "https://" + host + "/parent.html#i=" + secret, phone: phone254(g.phone), guardian: g.name, expires_at: expires });
    }

    if (body.action === "redeem") {
      const secret = String(body.token || ""), last4 = String(body.last4 || "").replace(/\D/g, "");
      if (!/^[A-Za-z0-9_-]{20,40}$/.test(secret)) return send(400, { error: "This link is not complete. Open the link from the school's WhatsApp message again." });
      if (!/^\d{4}$/.test(last4)) return send(400, { error: "Type the last 4 digits of your phone number." });
      const pin = String(body.pin || ""), bad = pinProblem(pin);
      if (bad) return send(400, { error: bad, field: "pin" });
      if (!process.env.PARENT_PIN_SECRET) return send(500, { error: "The parent app is not set up yet: PARENT_PIN_SECRET is missing in Vercel." });
      const inv = await call("/rest/v1/parent_invites?select=id,guardian_id,learner_id,created_by,expires_at,used_at,tries&token_hash=eq." + sha(secret), { key: service });
      const it = inv.ok && inv.json && inv.json[0];
      if (!it) return send(404, { error: "This link does not work. Ask the school for a new one." });
      // a used link still works for 15 minutes, in case the phone lost internet just after the digits were checked
      if (it.used_at && Date.now() - new Date(it.used_at).getTime() > 15 * 60000) return send(410, { error: "This link was already used. If this is a new phone, ask the school for a new link." });
      if (new Date(it.expires_at) < new Date()) return send(410, { error: "This link is too old. Ask the school for a new one." });
      if (it.tries >= MAX_TRIES) return send(429, { error: "Too many wrong tries. Ask the school for a new link." });
      const gr = await call("/rest/v1/guardians?select=id,phone,name&id=eq." + enc(it.guardian_id), { key: service });
      const phone = gr.ok && gr.json && gr.json[0] ? phone254(gr.json[0].phone) : "";
      if (!phone) return send(410, { error: "This link does not work any more. Ask the school for a new one." });
      if (phone.slice(-4) !== last4) {
        const tries = it.tries + 1;
        await call("/rest/v1/parent_invites?id=eq." + enc(it.id), { method: "PATCH", key: service, prefer: "return=minimal", body: { tries } });
        const left = MAX_TRIES - tries;
        return send(403, { error: left > 0 ? `Those digits do not match the phone number the school has. ${left} ${left === 1 ? "try" : "tries"} left.` : "Too many wrong tries. Ask the school for a new link." });
      }
      // one login per phone number; the chosen PIN becomes (part of) its password
      const email = parentEmail(phone), password = pinPassword(phone, pin), sorry = "Could not open the parent app right now. Please try again in a minute.";
      const acc = await call("/rest/v1/parent_accounts?select=user_id&phone=eq." + phone, { key: service });
      let uid = acc.ok && acc.json && acc.json[0] ? acc.json[0].user_id : "";
      if (!uid) {
        const made = await call("/auth/v1/admin/users", { method: "POST", key: service, body: { email, email_confirm: true, password, app_metadata: { matan: "parent" } } });
        if (made.ok && made.json && made.json.id) uid = made.json.id;
        else if (made.status === 422) {   // the login exists but its account row was lost: find it by its login name
          const l = await call("/auth/v1/admin/generate_link", { method: "POST", key: service, body: { type: "magiclink", email } });
          uid = l.json && ((l.json.user && l.json.user.id) || l.json.id);
        }
        if (!uid) return send(502, { error: sorry });
      }
      const pw = await call("/auth/v1/admin/users/" + enc(uid), { method: "PUT", key: service, body: { password } });
      if (!pw.ok) return send(502, { error: sorry });
      await call("/rest/v1/parent_accounts?on_conflict=phone", { method: "POST", key: service, prefer: "resolution=merge-duplicates,return=minimal",
        body: { phone, user_id: uid, pin_set: true, failed: 0, locked_until: null } });
      // every child whose guardian has this phone number (brothers and sisters at the school)
      const all = await call("/rest/v1/guardians?select=id,learner_id,phone,name", { key: service });
      const rows = (all.ok && all.json ? all.json : []).filter((g) => phone254(g.phone) === phone)
        .map((g) => ({ user_id: uid, learner_id: g.learner_id, guardian_id: g.id, created_by: it.created_by, greeting: greetName(g.name) }));
      if (!rows.some((r) => r.learner_id === it.learner_id)) rows.push({ user_id: uid, learner_id: it.learner_id, guardian_id: it.guardian_id, created_by: it.created_by, greeting: greetName(gr.json[0].name) });
      const seen = new Set(), uniq = rows.filter((r) => !seen.has(r.learner_id) && seen.add(r.learner_id));
      const ln = await call("/rest/v1/parent_links?on_conflict=user_id,learner_id", { method: "POST", key: service, prefer: "resolution=merge-duplicates,return=minimal", body: uniq });
      if (!ln.ok) return send(502, { error: sorry });
      if (!it.used_at) await call("/rest/v1/parent_invites?id=eq." + enc(it.id), { method: "PATCH", key: service, prefer: "return=minimal", body: { used_at: new Date().toISOString() } });
      const session = await signIn(email, password);
      if (!session) return send(502, { error: sorry });
      return send(200, { session, children: uniq.length });
    }

    if (body.action === "login") {
      const phone = phone254(body.phone), pin = String(body.pin || "");
      if (!phone) return send(400, { error: "Type the phone number the school has for you.", field: "phone" });
      if (!/^\d{4}$/.test(pin)) return send(400, { error: "Type your 4-number PIN.", field: "pin" });
      if (!process.env.PARENT_PIN_SECRET) return send(500, { error: "The parent app is not set up yet: PARENT_PIN_SECRET is missing in Vercel." });
      const acc = await call("/rest/v1/parent_accounts?select=user_id,pin_set,failed,locked_until&phone=eq." + phone, { key: service });
      const a = acc.ok && acc.json && acc.json[0];
      if (!a || !a.pin_set) return send(404, { error: "This phone number has no parent app yet. Ask the school to send you an invite link.", field: "phone" });
      if (a.locked_until && new Date(a.locked_until) > new Date())
        return send(429, { error: `Too many wrong PINs. Try again after ${nairobiTime(a.locked_until)}, or ask the school for a new link to set a new PIN.` });
      const session = await signIn(parentEmail(phone), pinPassword(phone, pin));
      if (session) {
        if (a.failed) await call("/rest/v1/parent_accounts?phone=eq." + phone, { method: "PATCH", key: service, prefer: "return=minimal", body: { failed: 0, locked_until: null } });
        return send(200, { session });
      }
      const failed = (a.failed || 0) + 1, lock = failed >= MAX_TRIES;
      const until = new Date(Date.now() + LOCK_MIN * 60000).toISOString();
      await call("/rest/v1/parent_accounts?phone=eq." + phone, { method: "PATCH", key: service, prefer: "return=minimal",
        body: lock ? { failed: 0, locked_until: until } : { failed } });
      return send(lock ? 429 : 401, { error: lock ? `Too many wrong PINs. Try again after ${nairobiTime(until)}, or ask the school for a new link to set a new PIN.`
        : `Wrong PIN. ${MAX_TRIES - failed} ${MAX_TRIES - failed === 1 ? "try" : "tries"} left.`, field: "pin" });
    }

    return send(400, { error: "Unknown action." });
  } catch (e) {
    return send(500, { error: "Something went wrong. Please try again." });
  }
};

module.exports.phone254 = phone254;
