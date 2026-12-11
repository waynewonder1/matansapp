// api/ai-marks.js: a Vercel function that reads a photo of a filled-in PHOTO MARK SHEET and returns the marks.
// Environment variables: SUPABASE_URL, SUPABASE_ANON_KEY, and the AI settings in api/_ai.js (AI_PROVIDER, OPENAI_API_KEY or GEMINI_API_KEY)
//
// The photo mark sheet is printed by the app: one page per learning area, with ROW NUMBERS instead of names, a short
// sheet code, and only children whose guardian gave AI consent. So the photo holds numbers and marks, never a name.
// The browser also sends the ids of the children on the sheet. They are used here only to check consent and are
// never sent to the AI. The marks are a draft: the teacher checks them on screen (unsure ones are highlighted)
// before anything is saved.

const ai = require("./_ai");
const clip = (v, n) => String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, n);
const MARK = /^(?:[0-5]|NA|DA)$/;
const MAX_IMAGE = 3500000;   // base64 characters (about 2.6 MB); the app sends about 0.5 MB

const READ = `You read a photo of a printed kindergarten mark sheet from Kenya. The teacher wrote marks by hand.
The sheet has a printed "Sheet code" (4 letters or digits) near the top, a first column "No." with printed row numbers,
then one column per question, headed Q1, Q2 and so on. Each box holds one handwritten mark: 0, 1, 2, 3, 4, 5, NA (not asked) or DA, or is empty.
You get the list of possible sheets: each has its code and its question columns in order, left to right.
1. Read the sheet code. Use the matching sheet's columns. If no code matches, return the code you read and no rows.
2. For every row number you can see, return the marks in column order, exactly one entry per column. "" for an empty box.
3. Write only what is in the box. Common confusions: 1 and 7, 4 and 9, 5 and 6, 0 and empty. A crossed-out mark: use the mark written next to it.
4. List in "unsure" the column positions (0 = first question column) of every mark you are not certain of, including smudged, faint, overwritten or partly hidden boxes. When in doubt, mark it unsure.
5. Ignore anything written outside the table. Do not invent rows.
Return only JSON: {"sheet_code": string, "rows": [{"row": number, "marks": [string], "unsure": [number]}], "note": string}
"note" is one short sentence for the teacher if the photo is hard to read (blurred, cut off, dark), else "".`;

function askAI(image, input) {
  return ai.ask({ instructions: READ, input, image, temperature: 0, waits: [0, 1500, 3500] });
}

async function sb(path, token) {
  const r = await fetch(process.env.SUPABASE_URL + path, { headers: { apikey: process.env.SUPABASE_ANON_KEY, Authorization: "Bearer " + token } });
  return { ok: r.ok, status: r.status, json: r.ok ? await r.json() : null };
}

// Keeps only marks that fit the sheet: right row numbers, one valid mark (or "") per column.
function cleanOutput(out, sheets, nRows) {
  const code = clip(out && out.sheet_code, 8).toUpperCase().replace(/[^A-Z0-9]/g, "");
  const sheet = sheets.find((s) => s.code === code);
  if (!sheet) return { sheet_code: code, rows: [], note: clip(out && out.note, 200) };
  const n = sheet.columns.length, seen = new Set(), rows = [];
  for (const r of Array.isArray(out && out.rows) ? out.rows : []) {
    const row = Number(r && r.row);
    if (!Number.isInteger(row) || row < 1 || row > nRows || seen.has(row)) continue;
    seen.add(row);
    const raw = Array.isArray(r.marks) ? r.marks : [];
    const marks = [], unsure = new Set((Array.isArray(r.unsure) ? r.unsure : []).filter((c) => Number.isInteger(c) && c >= 0 && c < n));
    for (let c = 0; c < n; c++) {
      const v = clip(raw[c], 3).toUpperCase().replace(/^N\/?A$/, "NA").replace(/^D\/?A$/, "DA");
      if (v === "" || MARK.test(v)) marks.push(v);
      else { marks.push(""); unsure.add(c); }   // something unreadable: leave it for the teacher
    }
    rows.push({ row, marks, unsure: [...unsure].sort((a, b) => a - b) });
  }
  return { sheet_code: code, rows: rows.sort((a, b) => a.row - b.row), note: clip(out && out.note, 200) };
}

module.exports = async function handler(req, res) {
  const send = (code, obj) => { res.statusCode = code; res.setHeader("Content-Type", "application/json"); res.setHeader("Cache-Control", "no-store"); res.end(JSON.stringify(obj)); };
  if (req.method !== "POST") return send(405, { error: "Use POST." });
  for (const k of ["SUPABASE_URL", "SUPABASE_ANON_KEY", ai.missingKey()].filter(Boolean)) if (!process.env[k]) return send(500, { error: "The AI service is not set up yet: " + k + " is missing in Vercel." });
  const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!token) return send(401, { error: "Please sign in again." });
  try {
    let body = req.body;
    if (typeof body === "string") body = JSON.parse(body);
    body = body || {};
    const image = String(body.image || "");
    if (!image || image.length > MAX_IMAGE || !/^[A-Za-z0-9+/=]+$/.test(image)) return send(400, { error: "The photo is missing or too large. Take it again." });
    const ids = (Array.isArray(body.learner_ids) ? body.learner_ids : []).map(String).filter((x) => /^[0-9a-fA-F-]{36}$/.test(x)).slice(0, 80);
    if (!ids.length) return send(400, { error: "No children are on this sheet." });
    const sheets = (Array.isArray(body.sheets) ? body.sheets : []).slice(0, 6).map((s) => ({
      code: clip(s && s.code, 8).toUpperCase().replace(/[^A-Z0-9]/g, ""),
      area: clip(s && s.area, 60),
      columns: (Array.isArray(s && s.columns) ? s.columns : []).slice(0, 40).map((q) => clip(q, 6)),
    })).filter((s) => s.code && s.columns.length);
    if (!sheets.length) return send(400, { error: "This exam has no questions to read." });

    const user = await sb("/auth/v1/user", token);
    if (!user.ok || !user.json || !user.json.id) return send(401, { error: "Please sign in again." });
    const me = await sb("/rest/v1/staff?select=role&id=eq." + encodeURIComponent(user.json.id), token);
    if (!me.ok || !me.json.length) return send(403, { error: "This login is not set up as Matan staff." });
    // every child on the sheet needs the guardian's AI consent (read with the teacher's own rights, so only their class)
    const cs = await sb("/rest/v1/learner_consents?select=learner_id&kind=eq.gemini&withdrawn_on=is.null&learner_id=in.(" + ids.join(",") + ")", token);
    const ok = new Set(cs.ok && cs.json ? cs.json.map((c) => c.learner_id) : []);
    const missing = ids.filter((x) => !ok.has(x)).length;
    if (missing) return send(403, { error: `${missing} child${missing === 1 ? " on this sheet has" : "ren on this sheet have"} no AI consent recorded. Print the photo mark sheet again.` });

    const out = cleanOutput(await askAI(image, { rows_printed: ids.length, sheets: sheets.map((s) => ({ code: s.code, columns: s.columns })) }), sheets, ids.length);
    return send(200, out);
  } catch (e) {
    console.error("ai-marks failed:", e && e.message);
    return send(e && e.status === 429 ? 429 : 502, { error: "The AI could not read the photo right now. Please try again in a minute, or type the marks." });
  }
};
module.exports.cleanOutput = cleanOutput;
