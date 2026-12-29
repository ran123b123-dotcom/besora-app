// Ad-free tier ($1.99/month) and BESORA+ both switch ads off. Usage: node noads.test.js <path to index.html>
const fs = require("fs");
const { JSDOM } = require("jsdom");
const html = fs.readFileSync(process.argv[2], "utf8").replace(/enabled: false,/g, "enabled: true,").replace(/appl_[A-Za-z0-9_]+/, "appl_test");
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("PASS " + m); } else { fail++; console.log("FAIL " + m); } };
function boot(o) {
  const ent = {}; (o.ents || []).forEach(e => ent[e] = { isActive: true });
  const ci = () => ({ entitlements: { active: Object.assign({}, ent) }, managementURL: "https://apps.apple.com/account/subscriptions" });
  const log = { init: 0, prep: 0, show: 0, buy: [] };
  const pkg = (id, type, price) => ({ identifier: id, packageType: type, product: { priceString: price, introPrice: null } });
  const P = {
    configure: () => Promise.resolve(), addCustomerInfoUpdateListener: () => Promise.resolve("x"),
    getAppUserID: () => Promise.resolve({ appUserID: "u" }), getCustomerInfo: () => Promise.resolve({ customerInfo: ci() }),
    getOfferings: () => Promise.resolve({ current: { availablePackages: [pkg("$rc_annual", "ANNUAL", "₪99.90"), pkg("$rc_monthly", "MONTHLY", "₪14.90"), pkg("noads", "CUSTOM", "$1.99")] } }),
    purchasePackage: a => { log.buy.push(a.aPackage.identifier); if (a.aPackage.identifier === "noads") ent.noads = { isActive: true }; else { ent.plus = { isActive: true }; ent.noads = { isActive: true }; } return Promise.resolve({ customerInfo: ci() }); },
    restorePurchases: () => Promise.resolve({ customerInfo: ci() })
  };
  const AdMob = {
    initialize: () => { log.init++; return Promise.resolve(); }, requestTrackingAuthorization: () => Promise.resolve(),
    requestConsentInfo: () => Promise.resolve({}), prepareInterstitial: () => { log.prep++; return Promise.resolve(); },
    showInterstitial: () => { log.show++; return Promise.resolve(); }
  };
  const noop = () => Promise.resolve({ notifications: [] });
  const dom = new JSDOM(html, { runScripts: "dangerously", pretendToBeVisual: true, url: "https://localhost/" + (o.hash || "#home"),
    beforeParse(w) {
      w.__BESORA_LANG = o.lang || "he"; w.matchMedia = () => ({ matches: false });
      w.Capacitor = { isNativePlatform: () => true, getPlatform: () => "ios", Plugins: { Purchases: P, AdMob, LocalNotifications: { getPending: noop, cancel: noop, schedule: noop, requestPermissions: () => Promise.resolve({ display: "granted" }), checkPermissions: () => Promise.resolve({ display: "granted" }) } } };
      w.localStorage.setItem("besora.v2", JSON.stringify({ profile: { name: "", sign: "עקרב", age: o.age || "25-34", topics: [], remind: false, remindAt: "08:00" }, mood: "none", moodDay: 0, rnd: 0, streak: 2, lastDay: 0, ask: { name: 1, topics: 1, age: 1, remind: 1 }, chat: [], horo: null }));
    } });
  return { dom, w: dom.window, d: dom.window.document, log };
}
async function hop(e, n) { const tabs = ["horoscope", "home", "me", "goals"]; for (let i = 0; i < n; i++) { e.w.location.hash = "#" + tabs[i % 4]; await sleep(30); } }

(async () => {
  let e = boot({}); await sleep(150);
  ok(e.log.init === 1, "בלי מנוי: הפרסומות עולות");
  e = boot({ ents: ["noads"] }); await sleep(150); await hop(e, 8);
  ok(e.log.init === 0 && e.log.show === 0, "מנוי בלי פרסומות: אין פרסומות ואין בקשת הסכמה");
  e = boot({ ents: ["plus"] }); await sleep(150); await hop(e, 8);
  ok(e.log.init === 0 && e.log.show === 0, "BESORA+: אין פרסומות");

  e = boot({ hash: "#me" }); await sleep(150);
  const btn = e.d.querySelector('[data-act="noads"]');
  ok(btn && btn.textContent === "הסרת פרסומות", "כפתור 'הסרת פרסומות' במסך המזל שלי");
  btn.click(); await sleep(60);
  const lite = e.d.querySelector('input[name="pw-plan"][value="noads"]');
  ok(lite && lite.checked, "המסך נפתח עם האפשרות בלי פרסומות מסומנת");
  ok(e.d.getElementById("pw-pa").textContent === "$1.99 לחודש", "מחיר מהחנות: $1.99 לחודש");
  ok(/בלי האסטרולוג/.test(e.d.querySelector(".pw-lite").textContent), "כתוב בבירור מה לא כלול");
  e.d.getElementById("pw-buy").click(); await sleep(900);
  ok(e.log.buy[0] === "noads", "רכישה של חבילת noads");
  await hop(e, 8);
  ok(e.log.show === 0, "אחרי הרכישה לא מוצגות פרסומות");
  e.w.location.hash = "#me"; await sleep(60);
  ok(!e.d.querySelector('[data-act="noads"]') && /בלי פרסומות בלבד/.test(e.d.getElementById("app").textContent), "במסך המזל שלי: בלי פרסומות פעיל");
  ok(!!e.d.querySelector('[data-act="plus"]'), "עדיין אפשר לשדרג ל-BESORA+");

  e = boot({ hash: "#me", age: "13-17" }); await sleep(150);
  ok(!e.d.querySelector('[data-act="noads"]'), "גיל בלי פרסומות: לא מציעים להסיר פרסומות");

  for (const L of ["en", "ru", "ar", "es", "fr"]) {
    e = boot({ hash: "#me", lang: L }); await sleep(150);
    const b = e.d.querySelector('[data-act="noads"]'); b.click(); await sleep(60);
    const txt = e.d.getElementById("pw").textContent + b.textContent;
    ok(!/[\u0590-\u05FF]/.test(txt), L + ": מסך המנוי בלי עברית");
  }
  console.log("\n" + pass + "/" + (pass + fail) + " עברו");
  process.exit(fail ? 1 : 0);
})();
