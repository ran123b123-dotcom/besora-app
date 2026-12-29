// 1.3 as shipped: no BESORA+ and no ads anywhere. Usage: node off.test.js <path to index.html>
const fs = require("fs");
const { JSDOM } = require("jsdom");
const html = fs.readFileSync(process.argv[2], "utf8");
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("PASS " + m); } else { fail++; console.log("FAIL " + m); } };
(async () => {
  for (const L of ["he", "en", "fr"]) {
    const log = { ad: 0, rc: 0 };
    const noop = () => Promise.resolve({ notifications: [] });
    const make = h => new JSDOM(html, { runScripts: "dangerously", pretendToBeVisual: true, url: "https://localhost/" + h,
      beforeParse(w) {
        w.__BESORA_LANG = L; w.matchMedia = () => ({ matches: false });
        w.Capacitor = { isNativePlatform: () => true, getPlatform: () => "ios", Plugins: {
          AdMob: { initialize: () => { log.ad++; return Promise.resolve(); }, prepareInterstitial: () => { log.ad++; return Promise.resolve(); }, showInterstitial: () => { log.ad++; return Promise.resolve(); } },
          Purchases: { configure: () => { log.rc++; return Promise.resolve(); } },
          LocalNotifications: { getPending: noop, cancel: noop, schedule: noop } } };
        w.localStorage.setItem("besora.v2", JSON.stringify({ profile: { name: "", sign: "עקרב", age: "25-34", topics: [], remind: false, remindAt: "08:00" }, mood: "none", moodDay: 0, rnd: 0, streak: 2, lastDay: 0, ask: { name: 1, topics: 1, age: 1, remind: 1 }, chat: [], horo: null }));
      } });
    for (const h of ["#home", "#horoscope", "#chat", "#me", "#goals"]) {
      const d = make(h); await sleep(120);
      const doc = d.window.document;
      ok(!doc.querySelector('[data-act="plus"],[data-act="noads"],.plus-pill,#horo-btn'), L + " " + h + ": no BESORA+ or remove-ads buttons");
      ok(!/BESORA\+/.test(doc.getElementById("app").textContent), L + " " + h + ": no BESORA+ text");
      if (h === "#chat") {
        const say = async t => { doc.getElementById("chat-in").value = t; doc.querySelector('form[data-form="chat"]').dispatchEvent(new d.window.Event("submit", { bubbles: true, cancelable: true })); await sleep(1800); };
        await say("hi"); await say("work is hard");
        ok(!doc.querySelector(".msg.offer"), L + ": no paid offer in the chat");
      }
    }
    ok(log.ad === 0 && log.rc === 0, L + ": AdMob and RevenueCat never start");
  }
  console.log("\n" + pass + "/" + (pass + fail) + " עברו"); process.exit(fail ? 1 : 0);
})();
