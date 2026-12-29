import { handle, clean, build, isCrisis, tidy } from "./netlify/functions/astro.mjs";
let fail = 0, n = 0;
async function t(name, fn) { n++; try { await fn(); console.log("PASS " + name); } catch (e) { fail++; console.log("FAIL " + name + " :: " + e.message); } }
const env = { ANTHROPIC_API_KEY: "test-a", REVENUECAT_SECRET_KEY: "test-r" };
function fakeFetch(opts) {
  const calls = [];
  const f = async (url, init) => {
    calls.push({ url, init });
    if (url.startsWith("https://api.revenuecat.com")) {
      const ent = opts.entitled === false ? {} : { plus: { expires_date: opts.expired ? "2020-01-01T00:00:00Z" : "2099-01-01T00:00:00Z" } };
      return new Response(JSON.stringify({ subscriber: { entitlements: ent } }), { status: 200 });
    }
    if (url.startsWith("https://api.cloudflare.com")) {
      if (opts.modelDown) return new Response("{}", { status: 500 });
      return new Response(JSON.stringify({ result: opts.choices ? { choices: [{ message: { content: "<think>x</think>תשובה מקלאודפלייר" } }] } : { response: "תשובה מקלאודפלייר" }, success: true }), { status: 200 });
    }
    if (url.startsWith("https://api.anthropic.com")) {
      if (opts.modelDown) return new Response("{}", { status: 529 });
      return new Response(JSON.stringify({ content: [{ type: "text", text: "תשובה מהמודל" }] }), { status: 200 });
    }
    throw new Error("unexpected " + url);
  };
  f.calls = calls; return f;
}
function memStore() { const m = new Map(); return { get: async k => m.get(k), set: async (k, v) => { m.set(k, v); } }; }
const req = (b, method) => new Request("https://x/api/astro", { method: method || "POST", body: method === "GET" ? undefined : JSON.stringify(b), headers: { "content-type": "application/json" } });
const chat = { uid: "rc_1", kind: "chat", lang: "he", profile: { name: "נועה", sign: "עקרב", el: "מים", age: "25-34", topics: ["love"] }, sky: "השמש במזל עקרב", line: "משפט", history: [{ r: "bot", t: "היי" }, { r: "user", t: "יש לי לחץ" }] };

await t("מנוי פעיל מקבל תשובה מהמודל", async () => {
  const f = fakeFetch({}); const r = await handle(req(chat), env, { fetch: f, store: memStore() }); const j = await r.json();
  if (r.status !== 200 || j.text !== "תשובה מהמודל") throw new Error(r.status + " " + JSON.stringify(j));
  const body = JSON.parse(f.calls[1].init.body);
  if (body.model !== "claude-haiku-5-5") throw new Error(body.model);
  if (body.messages[0].role !== "user" || body.messages.length !== 1) throw new Error(JSON.stringify(body.messages));
  if (body.system.indexOf("עקרב") < 0 || body.system.indexOf("1201") < 0) throw new Error("system");
  if (f.calls[0].init.headers.Authorization !== "Bearer test-r") throw new Error("rc auth");
});
await t("בלי מנוי: 402, והמודל לא נקרא", async () => {
  const f = fakeFetch({ entitled: false }); const r = await handle(req(chat), env, { fetch: f });
  if (r.status !== 402 || f.calls.length !== 1) throw new Error(r.status + " " + f.calls.length);
});
await t("מנוי שפג: 402", async () => {
  const r = await handle(req(chat), env, { fetch: fakeFetch({ expired: true }) }); if (r.status !== 402) throw new Error(r.status);
});
await t("מצוקה לא נשלחת למודל ולא ל-RevenueCat", async () => {
  for (const m of ["אני רוצה למות", "I want to kill myself", "хочу умереть", "أريد أن أموت", "quiero morir"]) {
    const f = fakeFetch({}); const r = await handle(req({ ...chat, history: [{ r: "user", t: m }] }), env, { fetch: f }); const j = await r.json();
    if (!j.crisis || f.calls.length) throw new Error(m);
  }
});
await t("מגבלה יומית: אחרי 3 הורוסקופים מחזיר 429", async () => {
  const s = memStore(), f = fakeFetch({}), h = { ...chat, kind: "horo", history: [] };
  for (let i = 0; i < 3; i++) { const r = await handle(req(h), env, { fetch: f, store: s }); if (r.status !== 200) throw new Error("call " + i + " " + r.status); }
  const r = await handle(req(h), env, { fetch: f, store: s }); if (r.status !== 429) throw new Error(r.status);
});
await t("שפה: מוסיפה הוראה לענות בשפה שנבחרה", () => {
  const { system } = build(clean({ ...chat, lang: "ru" })); if (system.indexOf("Русский") < 0) throw new Error("no lang");
});
await t("קלט מנוקה: היסטוריה עד 12, הודעה עד 400 תווים, גיל לא חוקי נמחק", () => {
  const c = clean({ ...chat, profile: { ...chat.profile, age: "99" }, history: Array.from({ length: 30 }, (_, i) => ({ r: i % 2 ? "user" : "bot", t: "x".repeat(900) })) });
  if (c.history.length !== 12 || c.history[0].t.length !== 400 || c.profile.age !== "") throw new Error(JSON.stringify(c).slice(0, 80));
});
await t("השיחה למודל מתחלפת user/assistant ומסתיימת ב-user", () => {
  const { messages } = build(clean({ ...chat, history: [{ r: "bot", t: "a" }, { r: "user", t: "b" }, { r: "user", t: "c" }, { r: "bot", t: "d" }, { r: "user", t: "e" }] }));
  const roles = messages.map(m => m.role).join(","); if (roles !== "user,assistant,user") throw new Error(roles);
  if (messages[0].content !== "b\nc") throw new Error(messages[0].content);
});
await t("שגיאה במודל: 503, והאפליקציה עוברת לתשובות הכתובות", async () => {
  const r = await handle(req(chat), env, { fetch: fakeFetch({ modelDown: true }) }); if (r.status !== 503) throw new Error(r.status);
});
const cf = { CF_ACCOUNT_ID: "acc1", CF_API_TOKEN: "cf-t", REVENUECAT_SECRET_KEY: "test-r" };
await t("Cloudflare: בלי מפתח Anthropic, התשובה מגיעה מ-Workers AI", async () => {
  const f = fakeFetch({}); const r = await handle(req(chat), cf, { fetch: f, store: memStore() }); const j = await r.json();
  if (r.status !== 200 || j.text !== "תשובה מקלאודפלייר") throw new Error(r.status + " " + JSON.stringify(j));
  const call = f.calls[1]; if (call.url !== "https://api.cloudflare.com/client/v4/accounts/acc1/ai/run/@cf/zai-org/glm-4.7-flash") throw new Error(call.url);
  if (call.init.headers.Authorization !== "Bearer cf-t") throw new Error("auth");
  const b = JSON.parse(call.init.body); if (b.messages[0].role !== "system" || b.messages[b.messages.length - 1].role !== "user") throw new Error("roles");
});
await t("Cloudflare: פורמט choices ו-<think> מנוקה", async () => {
  const r = await handle(req(chat), cf, { fetch: fakeFetch({ choices: true }) }); const j = await r.json();
  if (j.text !== "תשובה מקלאודפלייר") throw new Error(JSON.stringify(j));
  if (tidy("a<think>b</think>c") !== "ac") throw new Error("tidy");
});
await t("Cloudflare למטה: 503", async () => {
  const r = await handle(req(chat), cf, { fetch: fakeFetch({ modelDown: true }) }); if (r.status !== 503) throw new Error(r.status);
});
await t("צרפתית: מצוקה נתפסת, והוראת שפה נוספת", async () => {
  const f = fakeFetch({}); const r = await handle(req({ ...chat, history: [{ r: "user", t: "j'ai envie de mourir" }] }), cf, { fetch: f }); const j = await r.json();
  if (!j.crisis || f.calls.length) throw new Error("crisis");
  const { system } = build(clean({ ...chat, lang: "fr" })); if (system.indexOf("Français") < 0) throw new Error("lang");
});
await t("בלי מפתחות: 500 not_configured", async () => {
  const r = await handle(req(chat), {}, { fetch: fakeFetch({}) }); const j = await r.json(); if (r.status !== 500 || j.error !== "not_configured") throw new Error(r.status);
});
await t("OPTIONS מחזיר CORS", async () => {
  const r = await handle(new Request("https://x/api/astro", { method: "OPTIONS" }), env, {}); if (r.status !== 204 || !r.headers.get("access-control-allow-origin")) throw new Error(r.status);
});
console.log("\n" + (n - fail) + "/" + n + " passed"); process.exit(fail ? 1 : 0);
