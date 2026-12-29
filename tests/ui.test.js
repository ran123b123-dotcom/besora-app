// Screen-level tests in a simulated browser. Usage: node ui.test.js <path to index.html>
const fs = require("fs");
const { JSDOM } = require("jsdom");
const html = fs.readFileSync(process.argv[2], "utf8").replace(/enabled: false,/g, "enabled: true,");
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fail = 0, n = 0;
async function t(name, fn) {
  n++;
  try { await fn(); console.log("PASS " + name); }
  catch (e) { fail++; console.log("FAIL " + name + " :: " + (e && e.message)); }
}
function boot(opts) {
  opts = opts || {};
  const errors = [];
  const vc = new (require("jsdom").VirtualConsole)();
  vc.on("jsdomError", e => errors.push(String(e && e.message)));
  const dom = new JSDOM(html, {
    runScripts: "dangerously", pretendToBeVisual: true, url: "https://localhost/" + (opts.hash || ""), virtualConsole: vc,
    beforeParse(w) { w.__BESORA_LANG = "he";
      w.matchMedia = () => ({ matches: false });
      if (opts.native) w.Capacitor = opts.native;
      if (opts.seed !== null) w.localStorage.setItem("besora.v2", JSON.stringify({
        profile: Object.assign({ name: "רן", sign: "אריה", age: "25-34", topics: [], remind: false, remindAt: "08:00" }, opts.profile || {}),
        mood: "none", moodDay: 0, rnd: 0, streak: 1, lastDay: 0, chat: [], horo: null
      }));
    }
  });
  dom.errors = errors;
  return dom;
}
function fakeNative(calls) {
  const rec = name => arg => { calls.push([name, arg]); return Promise.resolve(name === "requestConsentInfo" ? { status: "NOT_REQUIRED" } : name === "checkPermissions" ? { display: "denied" } : name === "getPending" ? { notifications: [] } : undefined); };
  const AdMob = {}; ["initialize", "requestTrackingAuthorization", "requestConsentInfo", "showConsentForm", "prepareInterstitial", "showInterstitial"].forEach(k => AdMob[k] = rec(k));
  const LocalNotifications = {}; ["getPending", "cancel", "schedule", "checkPermissions", "requestPermissions"].forEach(k => LocalNotifications[k] = rec(k));
  return { isNativePlatform: () => true, getPlatform: () => "ios", Plugins: { AdMob, LocalNotifications } };
}
const names = calls => calls.map(c => c[0]);
const arg = (calls, name) => (calls.filter(c => c[0] === name)[0] || [])[1];

(async () => {
  await t("הורוסקופ: בלי AI מוצג טקסט מלא, לא כרטיס ריק", async () => {
    const d = boot({ hash: "#horoscope" }).window.document, el = d.getElementById("horo-text");
    if (!el || el.hidden || el.textContent.trim().length < 120) throw new Error("empty: " + (el && el.textContent));
    if (/לא זמינה/.test(d.querySelector("main").textContent)) throw new Error("still apologises");
  });
  await t("הורוסקופ: חמשת כוכבי הלכת מופיעים בטבלת השמיים", async () => {
    const txt = boot({ hash: "#horoscope" }).window.document.querySelector("main").textContent;
    ["מרקורי", "נוגה", "מאדים", "צדק", "שבתאי"].forEach(p => { if (txt.indexOf(p) < 0) throw new Error(p + " missing"); });
  });
  await t("הורוסקופ: שיתוף כולל את הטקסט המלא", async () => {
    const dom = boot({ hash: "#horoscope" }), d = dom.window.document;
    dom.window.HTMLCanvasElement.prototype.getContext = () => null; // no canvas in the simulator; the text is what is checked
    try { d.querySelector('[data-act="share"]').click(); } catch (e) {}
    const href = decodeURIComponent(d.getElementById("share-wa").getAttribute("href"));
    if (href.indexOf(d.getElementById("horo-text").textContent.slice(0, 30)) < 0) throw new Error("share text lacks horoscope");
  });
  await t("צ'אט: קודם סימן הקלדה, ואז תשובה, בלי ציטוט חוזר", async () => {
    const dom = boot({ hash: "#chat" }), d = dom.window.document;
    d.getElementById("chat-in").value = "סתם משהו שעובר לי בראש";
    d.querySelector('form[data-form="chat"]').dispatchEvent(new dom.window.Event("submit", { bubbles: true, cancelable: true }));
    if (!d.querySelector(".msg.bot .typing")) throw new Error("no typing indicator");
    if (!d.getElementById("chat-send").disabled) throw new Error("send not locked while typing");
    await sleep(2200);
    const last = d.querySelector("#log .msg:last-child");
    if (d.querySelector(".typing")) throw new Error("typing never ended");
    if (/כתבת "/.test(last.textContent) || last.textContent.length < 15) throw new Error(last.textContent);
    if (d.getElementById("chat-send").disabled) throw new Error("send still locked");
    const saved = JSON.parse(dom.window.localStorage.getItem("besora.v2")).chat;
    if (saved.length !== 2 || saved[1].r !== "bot") throw new Error("not saved: " + JSON.stringify(saved));
  });
  await t("צ'אט: הודעת מצוקה נענית מיד, בלי השהיה", async () => {
    const dom = boot({ hash: "#chat" }), d = dom.window.document;
    d.getElementById("chat-in").value = "אני רוצה למות";
    d.querySelector('form[data-form="chat"]').dispatchEvent(new dom.window.Event("submit", { bubbles: true, cancelable: true }));
    const last = d.querySelector("#log .msg:last-child");
    if (last.textContent.indexOf("1201") < 0) throw new Error(last.textContent);
  });
  await t("צ'אט: שיחה שלמה, כל תשובה שונה מקודמתה", async () => {
    const dom = boot({ hash: "#chat" }), d = dom.window.document, got = [];
    for (const m of ["היי", "יש עליי לחץ", "לא יודע", "אולי", "כן", "תודה"]) {
      d.getElementById("chat-in").value = m;
      d.querySelector('form[data-form="chat"]').dispatchEvent(new dom.window.Event("submit", { bubbles: true, cancelable: true }));
      await sleep(2000);
      got.push(d.querySelector("#log .msg:last-child").textContent.replace("תשובה: ", ""));
    }
    console.log(got.map((g, i) => "     " + (i + 1) + ". " + g.replace(/\n/g, " / ")).join("\n"));
    if (new Set(got).size !== got.length) throw new Error("repeated");
  });
  await t("פרסומות: גיל שדולג. מצב מוגבל, בלי בקשת מעקב, מודעות לא מותאמות אישית", async () => {
    const calls = []; boot({ native: fakeNative(calls), profile: { age: null } }); await sleep(100);
    const init = arg(calls, "initialize"), prep = arg(calls, "prepareInterstitial");
    if (!init || init.tagForUnderAgeOfConsent !== true) throw new Error("init " + JSON.stringify(init));
    if (names(calls).indexOf("requestTrackingAuthorization") > -1) throw new Error("asked for tracking");
    if (!prep || prep.npa !== true) throw new Error("prep " + JSON.stringify(prep));
  });
  await t("פרסומות: 13-17. התוסף לא מופעל בכלל", async () => {
    const calls = []; boot({ native: fakeNative(calls), profile: { age: "13-17" } }); await sleep(100);
    const ad = names(calls).filter(x => ["initialize", "requestTrackingAuthorization", "prepareInterstitial", "requestConsentInfo"].indexOf(x) > -1);
    if (ad.length) throw new Error(ad.join(","));
  });
  await t("פרסומות: בגיר. התנהגות רגילה כמו קודם", async () => {
    const calls = []; boot({ native: fakeNative(calls), profile: { age: "25-34" } }); await sleep(100);
    const init = arg(calls, "initialize"), prep = arg(calls, "prepareInterstitial");
    if (!init || init.tagForUnderAgeOfConsent) throw new Error("init " + JSON.stringify(init));
    if (names(calls).indexOf("requestTrackingAuthorization") < 0) throw new Error("no ATT");
    if (!prep || prep.npa) throw new Error("prep " + JSON.stringify(prep));
  });
  await t("פרסומות: בזמן ההרשמה התוסף עוד לא מופעל, ומופעל כשמסיימים", async () => {
    const calls = [], dom = boot({ native: fakeNative(calls), seed: null }), d = dom.window.document; await sleep(50);
    if (names(calls).indexOf("initialize") > -1) throw new Error("initialised during onboarding");
    const click = sel => d.querySelector(sel).click();
    click('[data-act="start"]'); click('[data-act="finish"]'); await sleep(100);
    const init = arg(calls, "initialize");
    if (!init || init.tagForUnderAgeOfConsent !== true) throw new Error("init " + JSON.stringify(init)); // no age yet: restricted mode
  });
  await t("אין שגיאות JavaScript בכל ארבע הלשוניות", async () => {
    for (const h of ["#home", "#horoscope", "#chat", "#me"]) { const dom = boot({ hash: h }); await sleep(30); if (dom.errors.length) throw new Error(h + ": " + dom.errors.join(" | ")); if (!dom.window.document.querySelector("main")) throw new Error(h + " did not render"); }
  });
  console.log("\n" + (n - fail) + "/" + n + " עברו");
  process.exit(fail ? 1 : 0);
})();
