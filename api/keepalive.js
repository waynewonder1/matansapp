// api/keepalive.js: keeps the free Supabase database awake, and sends parents the 6 pm reminder.
// Environment variables: SUPABASE_URL, SUPABASE_ANON_KEY, CRON_SECRET (optional for the keep-awake);
//   the reminder needs CRON_SECRET, SUPABASE_SERVICE_ROLE_KEY and PARENT_PIN_SECRET (without them, only the keep-awake runs)
//
// Supabase's free plan pauses a project after 7 days without use, for example over the school holidays, and then the
// app stops working until someone restores it in the dashboard. Vercel runs this function once a day (see "crons" in
// vercel.json). It asks the database one small question with the public key, so the database counts as used.
// It reads nothing private: the security rules give the public key no rows, and this function returns no data.
// If CRON_SECRET is set in Vercel, only Vercel's daily run can call it.
// It runs at 18:00 Kenya time (15:00 UTC), so the same daily run also reminds parents who have news they have not
// opened, or something the school needs from them (see dailyReminder in api/_push.js). One run a day fits the free plan.

const push = require("./_push");

module.exports = async function handler(req, res) {
  const send = (code, obj) => { res.statusCode = code; res.setHeader("Content-Type", "application/json"); res.setHeader("Cache-Control", "no-store"); res.end(JSON.stringify(obj)); };
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.authorization !== "Bearer " + secret) return send(401, { ok: false });
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_ANON_KEY) return send(500, { ok: false, error: "SUPABASE_URL or SUPABASE_ANON_KEY is missing in Vercel." });
  try {
    const r = await fetch(process.env.SUPABASE_URL + "/rest/v1/terms?select=id&limit=1", {
      headers: { apikey: process.env.SUPABASE_ANON_KEY, Authorization: "Bearer " + process.env.SUPABASE_ANON_KEY },
    });
    // Any answer from the database (even "no rows" or "not allowed") means it is awake. 5xx means it did not answer.
    if (r.status >= 500) return send(502, { ok: false, status: r.status });
    let reminders = null;
    const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
    // Only the real daily run sends reminders: it carries CRON_SECRET, which nobody else knows. Without CRON_SECRET
    // in Vercel there are no reminders, so a stranger opening this address can never send messages to parents.
    const cron = !!secret && req.headers.authorization === "Bearer " + secret;
    if (cron && service && process.env.PARENT_PIN_SECRET) {
      const db = async (path, o = {}) => {
        const h = { apikey: service, "Content-Type": "application/json" };
        if (!String(service).startsWith("sb_")) h.Authorization = "Bearer " + service;
        if (o.prefer) h.Prefer = o.prefer;
        const x = await fetch(process.env.SUPABASE_URL + path, { method: o.method || "GET", headers: h, body: o.body ? JSON.stringify(o.body) : undefined });
        let json = null; try { json = await x.json(); } catch (e) {}
        return { ok: x.ok, status: x.status, json };
      };
      try { reminders = await push.dailyReminder(db); } catch (e) { console.error("reminder failed:", e && e.message); }
    }
    return send(200, { ok: true, at: new Date().toISOString(), ...(reminders != null ? { reminders } : {}) });
  } catch (e) {
    console.error("keepalive failed:", e && e.message);
    return send(502, { ok: false });
  }
};
