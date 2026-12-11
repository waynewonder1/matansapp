// api/_ai.js: one connector for every AI service, so the school can choose the AI company with one setting.
// Files in api/ that start with "_" are not web addresses; they are only used by the others.
//
// Environment variables (in Vercel):
//   AI_PROVIDER     "openai" for ChatGPT, or "gemini" (the default when it is not set).
//   OPENAI_API_KEY  the API key from platform.openai.com (needed only for "openai").
//   OPENAI_MODEL    optional; the ChatGPT model to use (default below). It must be able to read photos.
//   GEMINI_API_KEY  the API key from Google AI Studio (needed only for "gemini").
//   GEMINI_MODEL    optional; the Gemini model to use.
//
// The privacy rules do not change with the company: each service removes names, notes and phone numbers
// and checks guardian consent BEFORE it calls ask(). This file only sends what it is given.

const OPENAI_URL = process.env.OPENAI_API_BASE || "https://api.openai.com/v1/chat/completions";
const GEMINI_URL = process.env.GEMINI_API_BASE || "https://generativelanguage.googleapis.com/v1beta/models";
const OPENAI_DEFAULT = "gpt-5-mini";
const GEMINI_DEFAULT = "gemini-2.5-flash";
const RETRY = [429, 500, 502, 503, 504];

function provider() {
  return String(process.env.AI_PROVIDER || "gemini").trim().toLowerCase() === "openai" ? "openai" : "gemini";
}

function model() {
  return provider() === "openai" ? (process.env.OPENAI_MODEL || OPENAI_DEFAULT) : (process.env.GEMINI_MODEL || GEMINI_DEFAULT);
}

// The name of the first missing key, or "" when the chosen AI is set up.
function missingKey() {
  const k = provider() === "openai" ? "OPENAI_API_KEY" : "GEMINI_API_KEY";
  return process.env[k] ? "" : k;
}

function openaiRequest({ instructions, input, image, temperature }) {
  const m = model();
  const user = [{ type: "text", text: JSON.stringify(input) }];
  if (image) user.unshift({ type: "image_url", image_url: { url: "data:image/jpeg;base64," + image, detail: "high" } });
  const body = {
    model: m,
    messages: [{ role: "system", content: instructions }, { role: "user", content: user }],
    response_format: { type: "json_object" },
    store: false,   // ask OpenAI not to keep the request for its own dashboard
  };
  // Older ChatGPT models accept a temperature; the newer reasoning ones only allow their own setting.
  if (/^gpt-4/.test(m) && temperature != null) body.temperature = temperature;
  return {
    url: OPENAI_URL,
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + process.env.OPENAI_API_KEY },
    body: JSON.stringify(body),
    read: (d) => d?.choices?.[0]?.message?.content,
  };
}

function geminiRequest({ instructions, input, image, temperature }) {
  const parts = [{ text: JSON.stringify(input) }];
  if (image) parts.unshift({ inlineData: { mimeType: "image/jpeg", data: image } });
  return {
    url: `${GEMINI_URL}/${model()}:generateContent`,
    headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: instructions }] },
      contents: [{ role: "user", parts }],
      generationConfig: { responseMimeType: "application/json", temperature: temperature == null ? 0.4 : temperature },
    }),
    read: (d) => d?.candidates?.[0]?.content?.parts?.[0]?.text,
  };
}

// Ask the chosen AI. Returns the parsed JSON answer. On failure throws an Error with .status (429 = busy).
async function ask({ instructions, input, image = null, temperature = null, waits = [0, 1200, 3000] }) {
  const r = (provider() === "openai" ? openaiRequest : geminiRequest)({ instructions, input, image, temperature });
  let status = 0;
  for (const wait of waits) {
    if (wait) await new Promise((ok) => setTimeout(ok, wait));
    const res = await fetch(r.url, { method: "POST", headers: r.headers, body: r.body });
    if (res.ok) return JSON.parse(r.read(await res.json()));
    status = res.status;
    if (!RETRY.includes(status)) break;
  }
  const e = new Error("AI request failed (" + provider() + "): " + status);
  e.status = status;
  throw e;
}

module.exports = { ask, provider, model, missingKey };
