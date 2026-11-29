// api/ai-exam.js: a Vercel function that helps a teacher write a class exam (the Exams tab).
// Environment variables: SUPABASE_URL, SUPABASE_ANON_KEY, GEMINI_API_KEY, GEMINI_MODEL
// Any signed-in staff member can use it. It sends curriculum text and the teacher's own instructions only:
// no child's name or any information about a child. Everything it writes is a draft that a person checks,
// and the director or senior teacher approves the exam before any child sits it.
//
// mode "draft":  writes the questions that are still empty (and, if asked, an adapted version of each question
//                for children in support Tier C).
// mode "revise": changes the exam the way the teacher asks ("make question 3 easier") and returns only the
//                questions it changed.

const GEMINI = process.env.GEMINI_API_BASE || "https://generativelanguage.googleapis.com/v1beta/models";
const clip = (v, n) => String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, n);

const BASE = `You help kindergarten teachers in Kenya write a class exam under the Competency Based Curriculum (CBC).
Classes: PG is age 3 to 4, PP1 about 4 to 5, PP2 about 5 to 6. Each child is assessed one-to-one by the teacher, who reads the question aloud and scores 0 to 5.
Every question: at most 2 short sentences in plain English, play-based and concrete, using things in a Kenyan classroom or home (bottle tops, beans, sticks, cups, fruit, blocks, crayons). No worksheets. No reading or writing demands for PG.
"shown" is one emoji the child sees. "look_for" is one short sentence saying what a good answer looks like.
"adapted" is the same skill for a child in support Tier C (specialised curriculum, for example a child who is blind, deaf, has a physical or intellectual disability): simpler words, one step, real objects the child can touch or hold, or a yes/no or pointing choice; never relying on sight or on long speech. "adapted_look_for" says what success looks like for that child.
Follow the teacher's instructions where they fit these rules.`;

const DRAFT = BASE + `
You get exam questions, each with an id, its learning area and curriculum sub-strand, and sometimes text already written.
For EACH question with an empty "prompt", write shown, prompt and look_for that test that sub-strand. If "need_adapted" is true and "adapted" is empty, also write adapted and adapted_look_for (otherwise return them as "").
Make questions on the same sub-strand different from each other. Do not change questions that already have a prompt.
Return only JSON: {"items": [{"id": number, "shown": string, "prompt": string, "look_for": string, "adapted": string, "adapted_look_for": string}]}.`;

const REVISE = BASE + `
You get a whole exam (each question has an id, which is its question number, learning area, sub-strand, and its current text) and an instruction from the teacher.
Change only what the instruction asks for. Return ONLY the questions you changed, each in full (shown, prompt, look_for, adapted, adapted_look_for), with the same ids. If nothing should change, return an empty list.
Return only JSON: {"items": [{"id": number, "shown": string, "prompt": string, "look_for": string, "adapted": string, "adapted_look_for": string}], "note": string}
"note" is one short sentence telling the teacher what you changed.`;

async function gemini(input, instructions) {
  const url = `${GEMINI}/${process.env.GEMINI_MODEL || "gemini-2.5-flash"}:generateContent`;
  const body = JSON.stringify({
    systemInstruction: { parts: [{ text: instructions }] },
    contents: [{ role: "user", parts: [{ text: JSON.stringify(input) }] }],
    generationConfig: { responseMimeType: "application/json", temperature: 0.6 },
  });
  let status = 0;
  for (const wait of [0, 1200, 3000]) {
    if (wait) await new Promise((r) => setTimeout(r, wait));
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY }, body });
    if (res.ok) { const d = await res.json(); return JSON.parse(d?.candidates?.[0]?.content?.parts?.[0]?.text); }
    status = res.status;
    if (![429, 500, 502, 503, 504].includes(status)) break;
  }
  const e = new Error("Gemini request failed: " + status);
  e.status = status;
  throw e;
}

async function sb(path, token) {
  const r = await fetch(process.env.SUPABASE_URL + path, { headers: { apikey: process.env.SUPABASE_ANON_KEY, Authorization: "Bearer " + token } });
  return { ok: r.ok, status: r.status, json: r.ok ? await r.json() : null };
}

const tidy = (q) => ({
  id: q.id, shown: clip(q.shown, 8), prompt: clip(q.prompt, 300), look_for: clip(q.look_for, 220),
  adapted: clip(q.adapted, 300), adapted_look_for: clip(q.adapted_look_for, 220),
});

module.exports = async function handler(req, res) {
  const send = (code, obj) => { res.statusCode = code; res.setHeader("Content-Type", "application/json"); res.setHeader("Cache-Control", "no-store"); res.end(JSON.stringify(obj)); };
  if (req.method !== "POST") return send(405, { error: "Use POST." });
  for (const k of ["SUPABASE_URL", "SUPABASE_ANON_KEY", "GEMINI_API_KEY"]) if (!process.env[k]) return send(500, { error: "The AI service is not set up yet: " + k + " is missing in Vercel." });
  const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!token) return send(401, { error: "Please sign in again." });
  try {
    let body = req.body;
    if (typeof body === "string") body = JSON.parse(body);
    body = body || {};
    const user = await sb("/auth/v1/user", token);
    if (!user.ok || !user.json || !user.json.id) return send(401, { error: "Please sign in again." });
    const me = await sb("/rest/v1/staff?select=role&id=eq." + encodeURIComponent(user.json.id), token);
    if (!me.ok || !me.json.length) return send(403, { error: "Only Matan staff can use the exam helper." });

    const cls = ["PG", "PP1", "PP2"].includes(body.class) ? body.class : "PP1";
    const kind = ["opener", "mid", "end"].includes(body.kind) ? body.kind : "mid";
    const instructions = clip(body.instructions, 600);
    const revise = body.mode === "revise";
    const items = (Array.isArray(body.items) ? body.items : []).slice(0, revise ? 60 : 12).map((x) => ({
      id: Number.isInteger(x && x.id) ? x.id : null,
      area: clip(x && x.area, 60), sub_strand: clip(x && x.sub_strand, 100), strand: clip(x && x.strand, 60),
      shown: clip(x && x.shown, 8), prompt: clip(x && x.prompt, 300), look_for: clip(x && x.look_for, 220),
      adapted: clip(x && x.adapted, 300), adapted_look_for: clip(x && x.adapted_look_for, 220),
      need_adapted: !!(x && x.need_adapted),
    })).filter((x) => x.id !== null);
    if (!items.length) return send(400, { error: "There are no questions to work on." });
    if (revise && !instructions) return send(400, { error: "Tell the AI what to change." });

    const exam = { class: cls, exam_type: { opener: "Opener (start of term)", mid: "Mid-term", end: "End-of-term" }[kind], teacher_instructions: instructions, questions: items };
    const out = await gemini(exam, revise ? REVISE : DRAFT);
    const ids = new Set(items.map((x) => x.id));
    const got = (Array.isArray(out && out.items) ? out.items : []).filter((q) => q && ids.has(q.id)).map(tidy);
    if (!revise) {
      const ok = got.filter((q) => q.prompt);
      if (!ok.length) return send(502, { error: "The AI did not give usable questions. Please try again." });
      return send(200, { items: ok });
    }
    return send(200, { items: got.filter((q) => q.prompt), note: clip(out && out.note, 200) });
  } catch (e) {
    console.error("ai-exam failed:", e && e.message);
    return send(e && e.status === 429 ? 429 : 502, { error: "The AI service could not help right now. Please try again in a minute." });
  }
};
