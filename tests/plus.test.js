// BESORA+: purchase, restore, locked and unlocked features, server answers. Usage: node plus.test.js <path to index.html>
const fs = require("fs");
const { JSDOM, VirtualConsole } = require("jsdom");
const html = fs.readFileSync(process.argv[2], "utf8").replace(/enabled: false,/g, "enabled: true,")
  .replace(/appl_[A-Za-z0-9_]+/, "appl_test").replace(/goog_REPLACE_WITH_REVENUECAT_ANDROID_KEY/, "goog_test");
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fail = 0, n = 0;
async function t(name, fn) { n++; try { await fn(); console.log("PASS " + name); } catch (e) { fail++; console.log("FAIL " + name + " :: " + (e && e.message)); } }

function rc(o) {
  o = o || {};
  const calls = [], listeners = [];
  const ci = active => ({ entitlements: { active: active ? { plus: { isActive: true } } : {} }, managementURL: "https://apps.apple.com/account/subscriptions" });
  const pkg = (type, price, trial) => ({ identifier: type, packageType: type, product: { priceString: price, introPrice: trial ? { price: 0, periodUnit: "DAY", periodNumberOfUnits: 7 } : null } });
  const P = {
    configure: a => { calls.push(["configure", a]); return Promise.resolve(); },
    addCustomerInfoUpdateListener: f => { listeners.push(f); return Promise.resolve("id"); },
    getAppUserID: () => Promise.resolve({ appUserID: "$RCAnonymousID:test" }),
    getCustomerInfo: () => Promise.resolve({ customerInfo: ci(!!o.active) }),
    getOfferings: () => Promise.resolve({ current: { availablePackages: [pkg("ANNUAL", "₪99.90", true), pkg("MONTHLY", "₪14.90", false)] } }),
    purchasePackage: a => { calls.push(["purchase", a.aPackage.packageType]); return o.cancel ? Promise.reject({ code: "1", userCancelled: true }) : Promise.resolve({ customerInfo: ci(true) }); },
    restorePurchases: () => { calls.push(["restore"]); return Promise.resolve({ customerInfo: ci(!!o.restoreFinds) }); }
  };
  return { calls, P, native: { isNativePlatform: () => true, getPlatform: () => "ios", Plugins: { Purchases: P, LocalNotifications: { getPending: () => Promise.resolve({ notifications: [] }), cancel: () => Promise.resolve(), schedule: () => Promise.resolve(), checkPermissions: () => Promise.resolve({ display: "denied" }), requestPermissions: () => Promise.resolve({ display: "denied" }) } } } };
}
function boot(o) {
  o = o || {};
  const errors = [], vc = new VirtualConsole(); vc.on("jsdomError", e => errors.push(String(e && e.message)));
  const dom = new JSDOM(html, { runScripts: "dangerously", pretendToBeVisual: true, url: "https://localhost/" + (o.hash || ""), virtualConsole: vc,
    beforeParse(w) {
      w.__BESORA_LANG = o.lang || "he"; w.matchMedia = () => ({ matches: false });
      if (o.native) w.Capacitor = o.native;
      w.fetch = (url, init) => { (o.fetchLog || []).push({ url, body: JSON.parse(init.body) }); const r = o.server || { status: 200, body: { text: "תשובה אמיתית מהשרת" } }; return Promise.resolve({ status: r.status, json: () => Promise.resolve(r.body) }); };
      w.localStorage.setItem("besora.v2", JSON.stringify({ profile: { name: "נועה", sign: "עקרב", age: "25-34", topics: [], remind: false, remindAt: "08:00" }, mood: "none", moodDay: 0, rnd: 0, streak: 2, lastDay: 0, ask: { name: 1, topics: 1, age: 1, remind: 1 }, chat: [], horo: null }));
    } });
  dom.errors = errors; return dom;
}
async function say(dom, text, wait) { const d = dom.window.document; d.getElementById("chat-in").value = text; d.querySelector('form[data-form="chat"]').dispatchEvent(new dom.window.Event("submit", { bubbles: true, cancelable: true })); await sleep(wait || 1700); }

(async () => {
  await t("בלי מפתחות RevenueCat (דפדפן): הכול חינם, המסך נפתח עם הודעה שהמנוי באפליקציה", async () => {
    const dom = boot({ hash: "#chat" });
    await sleep(50); const d = dom.window.document;
    d.querySelector('[data-act="plus"]').click(); await sleep(50);
    if (d.getElementById("pw").hidden) throw new Error("paywall closed");
    if (!/באפליקציה המותקנת/.test(d.getElementById("pw-terms").textContent)) throw new Error(d.getElementById("pw-terms").textContent);
  });
  await t("מסך המנוי מציג מחירים מהחנות וניסיון של 7 ימים", async () => {
    const R = rc(), dom = boot({ hash: "#chat", native: R.native }); await sleep(80); const d = dom.window.document;
    if (R.calls[0][1].apiKey !== "appl_test") throw new Error("key " + JSON.stringify(R.calls[0]));
    d.querySelector('[data-act="plus"]').click(); await sleep(50);
    if (d.getElementById("pw-py").textContent !== "₪99.90 לשנה") throw new Error(d.getElementById("pw-py").textContent);
    if (d.getElementById("pw-buy").textContent !== "להתחיל 7 ימים בחינם") throw new Error(d.getElementById("pw-buy").textContent);
    if (!/מתחדש אוטומטית/.test(d.getElementById("pw-terms").textContent)) throw new Error("no renewal terms");
    const links = [...d.querySelectorAll("#pw a")].map(a => a.getAttribute("href")).join(" ");
    if (!/terms\.html/.test(links) || !/privacy\.html/.test(links)) throw new Error(links);
    const m = d.querySelector('input[name="pw-plan"][value="month"]'); m.checked = true; m.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
    if (d.getElementById("pw-buy").textContent !== "להירשם") throw new Error("monthly button " + d.getElementById("pw-buy").textContent);
  });
  await t("רכישה: אחרי קנייה המנוי פעיל, והאסטרולוג נפתח", async () => {
    const R = rc(), dom = boot({ hash: "#chat", native: R.native }); await sleep(80); const d = dom.window.document;
    d.querySelector('[data-act="plus"]').click(); await sleep(30); d.getElementById("pw-buy").click(); await sleep(1100);
    if (!R.calls.some(c => c[0] === "purchase" && c[1] === "ANNUAL")) throw new Error("no purchase");
    if (!d.querySelector(".plus-pill.on")) throw new Error("not active in chat header");
  });
  await t("ביטול רכישה: בלי הודעת שגיאה ובלי מנוי", async () => {
    const R = rc({ cancel: true }), dom = boot({ hash: "#chat", native: R.native }); await sleep(80); const d = dom.window.document;
    d.querySelector('[data-act="plus"]').click(); await sleep(30); d.getElementById("pw-buy").click(); await sleep(100);
    if (/לא הושלמה/.test(d.getElementById("pw-terms").textContent)) throw new Error("error shown on cancel");
    if (d.querySelector(".plus-pill.on")) throw new Error("active after cancel");
  });
  await t("שחזור רכישות: מוצא ומפעיל, או אומר שאין", async () => {
    let R = rc({ restoreFinds: true }), dom = boot({ hash: "#chat", native: R.native }); await sleep(80); let d = dom.window.document;
    d.querySelector('[data-act="plus"]').click(); await sleep(30); d.querySelector('[data-pw="restore"]').click(); await sleep(60);
    if (!/שוחזרה/.test(d.getElementById("pw-terms").textContent)) throw new Error("restore found");
    R = rc(); dom = boot({ hash: "#chat", native: R.native }); await sleep(80); d = dom.window.document;
    d.querySelector('[data-act="plus"]').click(); await sleep(30); d.querySelector('[data-pw="restore"]').click(); await sleep(60);
    if (!/לא נמצאו/.test(d.getElementById("pw-terms").textContent)) throw new Error("restore none");
  });
  await t("מנוי: הצ'אט עונה מהשרת, ושולח שפה, מזל והיסטוריה", async () => {
    const log = [], R = rc({ active: true }), dom = boot({ hash: "#chat", native: R.native, fetchLog: log }); await sleep(80);
    await say(dom, "יש לי לחץ בעבודה", 200);
    const last = dom.window.document.querySelector("#log .msg:last-child").textContent;
    if (!/תשובה אמיתית מהשרת/.test(last)) throw new Error(last);
    const b = log[0].body; if (b.kind !== "chat" || b.lang !== "he" || b.uid !== "$RCAnonymousID:test" || b.history.slice(-1)[0].t !== "יש לי לחץ בעבודה") throw new Error(JSON.stringify(b).slice(0, 120));
  });
  await t("מצוקה אצל מנוי: לא נשלחת לשרת, מקבלת מיד את מספרי העזרה", async () => {
    const log = [], R = rc({ active: true }), dom = boot({ hash: "#chat", native: R.native, fetchLog: log }); await sleep(80);
    await say(dom, "אני רוצה למות", 50);
    if (log.length) throw new Error("sent to server");
    if (dom.window.document.querySelector("#log .msg:last-child").textContent.indexOf("1201") < 0) throw new Error("no 1201");
  });
  await t("מכסה יומית: הודעה חמה, וההודעה לא נשמרת כתשובה", async () => {
    const R = rc({ active: true }), dom = boot({ hash: "#chat", native: R.native, server: { status: 429, body: { error: "daily_limit" } } }); await sleep(80);
    await say(dom, "עוד שאלה", 200);
    if (!/מכסה/.test(dom.window.document.querySelector("#log .msg:last-child").textContent)) throw new Error("no limit text");
  });
  await t("השרת אומר שאין מנוי (402): חוזרים לתשובה המוכנה, בלי לשבור את השיחה", async () => {
    const R = rc({ active: true }), dom = boot({ hash: "#chat", native: R.native, server: { status: 402, body: { error: "not_subscribed" } } }); await sleep(80);
    await say(dom, "סתם משהו", 200);
    const last = dom.window.document.querySelector("#log .msg:last-child").textContent;
    if (last.length < 10 || /undefined/.test(last)) throw new Error(last);
  });
  await t("חינם: אחרי שתי הודעות מופיע כרטיס BESORA+ פעם אחת", async () => {
    const R = rc(), dom = boot({ hash: "#chat", native: R.native }); await sleep(80);
    await say(dom, "היי"); await say(dom, "יש לי לחץ"); await say(dom, "עוד משהו");
    const offers = dom.window.document.querySelectorAll(".msg.offer").length; if (offers !== 1) throw new Error(offers);
  });
  await t("הורוסקופ: נעול בחינם (פותח את המנוי), אצל מנוי נכתב מהשרת", async () => {
    let R = rc(), dom = boot({ hash: "#horoscope", native: R.native }); await sleep(80); let d = dom.window.document;
    d.getElementById("horo-btn").click(); await sleep(40); if (d.getElementById("pw").hidden) throw new Error("free: no paywall");
    const log = []; R = rc({ active: true }); dom = boot({ hash: "#horoscope", native: R.native, fetchLog: log, server: { status: 200, body: { text: "הורוסקופ אישי מהשרת" } } }); await sleep(80); d = dom.window.document;
    d.getElementById("horo-btn").click(); await sleep(100);
    if (d.getElementById("horo-text").textContent !== "הורוסקופ אישי מהשרת" || log[0].body.kind !== "horo") throw new Error(d.getElementById("horo-text").textContent);
  });
  await t("המזל שלי: שורת מנוי, עם ניהול מנוי למנויים", async () => {
    const R = rc({ active: true }), dom = boot({ hash: "#me", native: R.native }); await sleep(80);
    const a = [...dom.window.document.querySelectorAll("a.cell")].find(x => /ניהול מנוי/.test(x.textContent));
    if (!a || !/apple\.com/.test(a.href)) throw new Error("no manage link");
  });
  await t("המנוי בכל השפות: בלי עברית במסך התשלום", async () => {
    for (const L of ["en", "ru", "ar", "es"]) {
      const R = rc(), dom = boot({ hash: "#chat", native: R.native, lang: L }); await sleep(80); const d = dom.window.document;
      d.querySelector('[data-act="plus"]').click(); await sleep(40);
      const txt = d.getElementById("pw").textContent + d.querySelector(".plus-pill").textContent;
      const m = txt.match(/.{0,15}[֐-׿]+.{0,15}/); if (m) throw new Error(L + ": " + m[0]);
    }
  });
  await t("בלי שגיאות JavaScript", async () => {
    const R = rc({ active: true }); for (const h of ["#home", "#horoscope", "#chat", "#me"]) { const dom = boot({ hash: h, native: R.native }); await sleep(60); if (dom.errors.length) throw new Error(h + ": " + dom.errors.join(" | ")); }
  });
  console.log("\n" + (n - fail) + "/" + n + " עברו");
  process.exit(fail ? 1 : 0);
})();
