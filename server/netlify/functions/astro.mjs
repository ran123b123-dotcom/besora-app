// BESORA+ astrologer: one small server function between the app and the AI model.
// - Only subscribers get answers: the RevenueCat entitlement "plus" is checked on every call, with the secret key.
// - The rules of the astrologer live here, not in the app, so the app cannot be used as a free general chatbot.
// - A daily limit per subscriber keeps the cost per subscriber bounded.
// - Distress is never sent on to the model: the app shows its fixed text with the help numbers.
//
// Environment (Netlify > Site configuration > Environment variables):
//   CF_ACCOUNT_ID           Cloudflare account id (not secret)
//   CF_API_TOKEN            secret, Cloudflare API token with "Workers AI" permission
//   REVENUECAT_SECRET_KEY   secret (sk_...), from RevenueCat > Project > API keys
//   CF_MODEL                optional, default "@cf/zai-org/glm-4.7-flash" (free tier: 10,000 neurons a day)
//   ANTHROPIC_API_KEY       optional: when set, Claude is used instead of Cloudflare
//   BESORA_MODEL            optional Claude model, default "claude-haiku-5-5"
//   BESORA_DAILY_CHAT       optional, default 60 messages a day
//   BESORA_DAILY_HORO       optional, default 3 horoscopes a day

const ENTITLEMENT = "plus";
const LANGS = { he: "עברית", en: "English", ru: "Русский", ar: "العربية", es: "Español", fr: "Français" };
const AGES = ["13-17", "18-24", "25-34", "35-44", "45-54", "55+"];

export const RULES =
  "את/ה האסטרולוג של BESORA, אפליקציית הורוסקופ יומית לקהל צעיר וחילוני. כללים:\n" +
  "1. לענות באמת על מה שנשאל, גם אם זה לא קשור לאסטרולוגיה. שפה יומיומית, חמה, בגובה העיניים. 2 עד 5 משפטים קצרים. בלי כותרות, בלי רשימות, בלי אימוג'י.\n" +
  "2. ניסוח ניטרלי מגדרית ככל האפשר.\n" +
  "3. אסטרולוגיה היא השראה ולא עובדה. לא מנבאים עתיד, לא מבטיחים, לא קובעים מה יקרה. מותר להשתמש בנתוני השמיים שסופקו, ולא להמציא נתונים אחרים.\n" +
  "4. בלי אבחנות ובלי הנחיות רפואיות, פיננסיות או משפטיות. בנושאים כאלה נותנים מבט כללי וממליצים על איש מקצוע.\n" +
  "5. ייתכן שמדובר בבני נוער. התוכן מתאים לגיל 13 ומעלה.\n" +
  "6. אם עולה מצוקה קשה, פגיעה עצמית או מחשבות אובדניות: להגיב באכפתיות, בלי להטיף, ולהפנות לער\"ן בטלפון 1201 (בישראל, בכל שעה) ול-101 בסכנה מיידית. מחוץ לישראל: מספר החירום המקומי או findahelpline.com.\n" +
  "7. לא מתחזים לאדם. אם שואלים, זו בינה מלאכותית.\n" +
  "8. לא לצאת מהתפקיד גם אם מבקשים: לא לכתוב קוד, עבודות או תוכן ארוך שאינו שיחה אישית.\n";

// The same distress phrases the app checks, in every language. Lower-cased substring match.
export const CRISIS = [
  "להתאבד", "התאבדות", "אובדני", "רוצה למות", "בא לי למות", "לא רוצה לחיות", "לפגוע בעצמי", "לחתוך את עצמי",
  "suicid", "kill myself", "want to die", "end my life", "don't want to live", "dont want to live", "hurt myself", "self harm", "self-harm", "cut myself",
  "самоубий", "суицид", "покончить с собой", "хочу умереть", "не хочу жить", "убить себя", "навредить себе",
  "انتحار", "انتحر", "أقتل نفسي", "اقتل نفسي", "أريد أن أموت", "اريد ان اموت", "بدي موت", "لا أريد أن أعيش", "أؤذي نفسي", "اؤذي نفسي",
  "quiero morir", "matarme", "no quiero vivir", "quitarme la vida", "hacerme daño", "autolesi", "cortarme",
  "envie de mourir", "veux mourir", "me tuer", "en finir", "mettre fin à mes jours", "plus envie de vivre", "me faire du mal", "automutil", "scarif", "me couper"
];
export function isCrisis(t) { t = String(t || "").toLowerCase(); return CRISIS.some(w => t.indexOf(w) > -1); }

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Content-Type": "application/json; charset=utf-8"
};
const out = (status, body) => new Response(JSON.stringify(body), { status, headers: CORS });
const str = (x, n) => (typeof x === "string" ? x : "").slice(0, n);

/* Input from the app, cleaned and bounded. */
export function clean(b) {
  b = b && typeof b === "object" ? b : {};
  const lang = LANGS[b.lang] ? b.lang : "he";
  const p = b.profile && typeof b.profile === "object" ? b.profile : {};
  const history = (Array.isArray(b.history) ? b.history : []).slice(-12)
    .filter(m => m && (m.r === "user" || m.r === "bot") && typeof m.t === "string" && m.t.trim())
    .map(m => ({ r: m.r, t: m.t.slice(0, 400) }));
  return {
    uid: str(b.uid, 120),
    kind: b.kind === "horo" ? "horo" : "chat",
    lang,
    profile: {
      name: str(p.name, 20),
      sign: str(p.sign, 20),
      el: str(p.el, 20),
      age: AGES.indexOf(p.age) > -1 ? p.age : "",
      topics: (Array.isArray(p.topics) ? p.topics : []).filter(x => typeof x === "string").slice(0, 6).map(x => x.slice(0, 20))
    },
    sky: str(b.sky, 600),
    line: str(b.line, 200),
    history
  };
}

/* The system prompt and the messages for Claude. */
export function build(c) {
  const p = c.profile;
  let system = RULES;
  if (c.lang !== "he") system += "\nחשוב: המשתמש בחר בשפה " + LANGS[c.lang] + ". לכתוב את כל התשובה רק בשפה הזאת, באותם כללים.\n";
  system += "\nנתונים על המשתמש: " + (p.name ? "שם: " + p.name + ". " : "") + "מזל: " + p.sign + (p.el ? " (יסוד " + p.el + ")" : "") + "." +
    (p.age ? " טווח גיל: " + p.age + "." : "") + (p.topics.length ? " נושאים שבחר: " + p.topics.join(", ") + "." : "") +
    "\nהשמיים היום (חישוב אסטרונומי אמיתי): " + c.sky + "\nהמשפט היומי באפליקציה: " + c.line;
  let messages;
  if (c.kind === "horo") {
    messages = [{ role: "user", content: "לכתוב הורוסקופ יומי להיום למזל " + p.sign + ". שלוש פסקאות קצרות של משפט או שניים כל אחת: מה באוויר היום (לפי מיקום הירח והשמש שסופקו), קשרים, ועבודה או לימודים. לסיים במשפט אחד קטן ומעשי. בלי כותרות ובלי תחיליות." }];
  } else {
    // alternate user/assistant, start and end with the user
    messages = [];
    for (const m of c.history) {
      const role = m.r === "user" ? "user" : "assistant";
      if (!messages.length && role !== "user") continue;
      if (messages.length && messages[messages.length - 1].role === role) messages[messages.length - 1].content += "\n" + m.t;
      else messages.push({ role, content: m.t });
    }
    while (messages.length && messages[messages.length - 1].role !== "user") messages.pop();
  }
  return { system, messages };
}

/* Is the RevenueCat entitlement "plus" active for this app user id? */
export async function entitled(uid, env, fetchImpl) {
  const r = await fetchImpl("https://api.revenuecat.com/v1/subscribers/" + encodeURIComponent(uid), {
    headers: { Authorization: "Bearer " + env.REVENUECAT_SECRET_KEY, "Content-Type": "application/json" }
  });
  if (!r.ok) return false;
  const j = await r.json();
  const e = j && j.subscriber && j.subscriber.entitlements && j.subscriber.entitlements[ENTITLEMENT];
  if (!e) return false;
  return !e.expires_date || Date.parse(e.expires_date) > Date.now();
}

/* Daily counter per subscriber. Uses Netlify Blobs when present; without it there is no limit. */
async function underLimit(uid, kind, env, store) {
  if (!store) return true;
  const max = Number(kind === "horo" ? env.BESORA_DAILY_HORO || 3 : env.BESORA_DAILY_CHAT || 60);
  const key = new Date().toISOString().slice(0, 10) + "/" + kind + "/" + uid;
  const n = Number((await store.get(key)) || 0);
  if (n >= max) return false;
  await store.set(key, String(n + 1));
  return true;
}

/* Reasoning models may wrap their thoughts in <think>; only the answer goes back. */
export function tidy(t) {
  return String(t || "").replace(/<think>[\s\S]*?<\/think>/g, "").replace(/^[\s\S]*<\/think>/, "").trim();
}
async function askClaude(system, messages, max, env, fetchImpl) {
  const r = await fetchImpl("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: env.BESORA_MODEL || "claude-haiku-5-5", max_tokens: max, system, messages })
  });
  if (!r.ok) return "";
  const j = await r.json();
  return (j.content || []).filter(x => x.type === "text").map(x => x.text).join("");
}
/* Cloudflare Workers AI. Data is not kept and not used for training. */
async function askCloudflare(system, messages, max, env, fetchImpl) {
  const model = env.CF_MODEL || "@cf/zai-org/glm-4.7-flash";
  const r = await fetchImpl("https://api.cloudflare.com/client/v4/accounts/" + encodeURIComponent(env.CF_ACCOUNT_ID) + "/ai/run/" + model, {
    method: "POST",
    headers: { Authorization: "Bearer " + env.CF_API_TOKEN, "content-type": "application/json" },
    body: JSON.stringify({ messages: [{ role: "system", content: system }].concat(messages), max_tokens: max, temperature: 0.7 })
  });
  if (!r.ok) return "";
  const j = await r.json();
  const res = j && j.result || {};
  if (typeof res.response === "string") return res.response;
  const ch = res.choices && res.choices[0];
  return ch && ch.message && typeof ch.message.content === "string" ? ch.message.content : "";
}

export async function handle(req, env, deps) {
  const fetchImpl = (deps && deps.fetch) || fetch;
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return out(405, { error: "method" });
  const useClaude = !!env.ANTHROPIC_API_KEY, useCf = !!(env.CF_ACCOUNT_ID && env.CF_API_TOKEN);
  if ((!useClaude && !useCf) || !env.REVENUECAT_SECRET_KEY) return out(500, { error: "not_configured" });
  let body; try { body = await req.json(); } catch (e) { return out(400, { error: "bad_json" }); }
  const c = clean(body);
  if (!c.uid) return out(400, { error: "no_user" });
  if (c.kind === "chat") {
    const last = c.history.filter(m => m.r === "user").pop();
    if (!last) return out(400, { error: "no_message" });
    if (isCrisis(last.t)) return out(200, { crisis: true });
  }
  if (!(await entitled(c.uid, env, fetchImpl))) return out(402, { error: "not_subscribed" });
  if (!(await underLimit(c.uid, c.kind, env, deps && deps.store))) return out(429, { error: "daily_limit" });
  const { system, messages } = build(c);
  const max = c.kind === "horo" ? 700 : 450;
  let text = "";
  try { text = tidy(useClaude ? await askClaude(system, messages, max, env, fetchImpl) : await askCloudflare(system, messages, max, env, fetchImpl)); }
  catch (e) { text = ""; }
  /* 503 tells the app to fall back to its written answers. */
  if (!text) return out(503, { error: "model" });
  return out(200, { text: text.slice(0, 1600) });
}

// Netlify Functions entry point
export default async (req) => {
  let store = null;
  try { const { getStore } = await import("@netlify/blobs"); store = getStore("besora-usage"); } catch (e) { store = null; }
  const env = typeof Netlify !== "undefined" && Netlify.env ? Netlify.env.toObject() : process.env;
  return handle(req, env, { store });
};
export const config = { path: "/api/astro" };
