// v4 improvements. Usage: node v4.test.js <path to index.html>
const fs = require("fs");
const { JSDOM, VirtualConsole } = require("jsdom");
const path = process.argv[2], html = fs.readFileSync(path, "utf8");
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fail = 0, n = 0;
async function t(name, fn) { n++; try { await fn(); console.log("PASS " + name); } catch (e) { fail++; console.log("FAIL " + name + " :: " + (e && e.message)); } }
// pure part, the same way pure.test.js loads it
const m = { exports: {} }; new Function("module", "window", "document", html.split("<script>").pop().split("</script>")[0])(m, { __BESORA_LANG: "he" }, {});
const A = m.exports;
const today = A.dayIndex(new Date());
function boot(o) {
  o = o || {};
  const errors = [], vc = new VirtualConsole(); vc.on("jsdomError", e => errors.push(String(e && e.message)));
  const dom = new JSDOM(html, { runScripts: "dangerously", pretendToBeVisual: true, url: "https://localhost/" + (o.hash || ""), virtualConsole: vc,
    beforeParse(w) { w.__BESORA_LANG = "he";
      w.matchMedia = () => ({ matches: false });
      if (o.native) w.Capacitor = o.native;
      if (o.seed !== null) w.localStorage.setItem("besora.v2", JSON.stringify(Object.assign({
        profile: Object.assign({ name: "", sign: "עקרב", age: null, topics: [], remind: false, remindAt: "08:00" }, o.profile || {}),
        mood: "none", moodDay: 0, rnd: 0, streak: 1, lastDay: 0, chat: [], horo: null }, o.state || {})));
    } });
  dom.errors = errors; return dom;
}
const stored = dom => JSON.parse(dom.window.localStorage.getItem("besora.v2"));

(async () => {
  await t("כניסה: שתי לחיצות ומגיעים למשפט של היום", async () => {
    const dom = boot({ seed: null }), d = dom.window.document;
    d.querySelector('[data-act="start"]').click();
    const r = d.querySelector('input[name="ob-sign"][value="דגים"]'); r.checked = true; r.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
    d.querySelector('[data-act="finish"]').click();
    if (!d.getElementById("line") || d.querySelector(".sign-line").textContent.indexOf("דגים") < 0) throw new Error("not home");
    if (stored(dom).profile.sign !== "דגים") throw new Error("not saved");
    if (dom.errors.length) throw new Error(dom.errors.join("|"));
  });
  await t("שאלה עדינה: שם מופיע מתחת למשפט, ואפשר לדחות לתמיד", async () => {
    const dom = boot(), d = dom.window.document;
    if (!d.getElementById("nd-name")) throw new Error("no name card");
    d.querySelector('[data-act="nudge-later"]').click();
    if (d.querySelector(".card #nd-name")) throw new Error("still there");
    const s = stored(dom); if (!s.ask.name || s.askDay !== today) throw new Error(JSON.stringify(s.ask));
    if (d.querySelector('[data-act="nudge-later"]')) throw new Error("second question on the same day");
  });
  await t("שאלה עדינה: שמירת שם מברכת בשם ומופיעה בברכה", async () => {
    const dom = boot(), d = dom.window.document;
    d.getElementById("nd-name").value = "נועה"; d.querySelector('[data-act="nudge-name"]').click();
    if (!/נועה/.test(d.querySelector(".hello").textContent)) throw new Error("greeting");
    if (!/נעים מאוד/.test(d.querySelector(".card").textContent)) throw new Error("no thanks");
  });
  await t("שאלה עדינה: למחרת מגיעה השאלה הבאה (נושאים)", async () => {
    const d = boot({ profile: { name: "רן" }, state: { ask: { name: 1 }, askDay: today - 1 } }).window.document;
    if (!d.querySelector('input[name="nd-topic"]')) throw new Error("no topics card");
  });
  await t("רצף סלחני: יום אחד שפוספס לא שובר את הרצף, ויש הודעה חמה", async () => {
    const dom = boot({ profile: { name: "רן" }, state: { streak: 5, lastDay: today - 2, ask: { name: 1, topics: 1, age: 1 } } }), d = dom.window.document;
    if (!/6 ימים/.test(d.querySelector(".streak").textContent)) throw new Error(d.querySelector(".streak").textContent);
    if (!/הרצף נשאר/.test(d.querySelector(".card").textContent)) throw new Error("no message");
  });
  await t("רצף סלחני: פעם בשבוע בלבד", () => {
    const wk = Math.floor(today / 7);
    if (A.nextStreak({ streak: 5, lastDay: today - 2, grace: wk }, today).streak !== 1) throw new Error("second grace");
    if (A.nextStreak({ streak: 5, lastDay: today - 3, grace: -1 }, today).streak !== 1) throw new Error("two days forgiven");
    if (A.nextStreak({ streak: 5, lastDay: today - 1, grace: -1 }, today).streak !== 6) throw new Error("normal");
  });
  await t("רצף: אחרי הפסקה ארוכה כתוב 'טוב שחזרת', לא עונש", async () => {
    const d = boot({ state: { streak: 9, best: 9, lastDay: today - 10 } }).window.document;
    if (!/טוב שחזרת/.test(d.querySelector(".streak").textContent)) throw new Error(d.querySelector(".streak").textContent);
  });
  await t("התראות: שבוע של נוסחים מתחלפים ופרידה שקטה אחת בסוף", () => {
    const it = A.remindItems({ sign: "עקרב", topics: [], remindAt: "08:00" }, new Date(2026, 10, 15, 9, 0));
    if (it.length !== A.REMIND_DAYS + 1) throw new Error(it.length);
    if (new Set(it.slice(0, 3).map(x => x.body.slice(0, 8))).size !== 3) throw new Error("not varied");
    if (!/נעצרות/.test(it[it.length - 1].body)) throw new Error("no goodbye");
    if (it.some(x => /פספס|מתגעגע|אל תשכח/.test(x.body))) throw new Error("guilt");
    if (+it[0].schedule.at !== +new Date(2026, 10, 16, 8, 0)) throw new Error("first after now");
  });
  await t("שיתוף שבוע: בלי המשפטים, עם מספר וסמלים", async () => {
    const days = {}; days[today] = "happy"; days[today - 1] = "open";
    const dom = boot({ hash: "#me", state: { days, streak: 3, lastDay: today } }), d = dom.window.document;
    dom.window.HTMLCanvasElement.prototype.getContext = () => null;
    try { d.querySelector('[data-what="week"]').click(); } catch (e) {}
    const txt = decodeURIComponent(d.getElementById("share-wa").getAttribute("href").split("text=")[1]);
    if (!/^BESORA #\d+ ♏/.test(txt)) throw new Error(txt);
    if (!/🌙☀️$/m.test(txt.split("\n")[1])) throw new Error(txt);
    if (A.allLines && A.allLines().some(l => txt.indexOf(l) > -1)) throw new Error("spoiler");
  });
  await t("הורוסקופ: הצעד שלי נשמר ומופיע בבית", async () => {
    const dom = boot({ hash: "#horoscope", state: { ask: { name: 1, topics: 1, age: 1 } } }), d = dom.window.document;
    d.getElementById("hs-step").value = "כשאסיים לעבוד, אצא להליכה"; d.querySelector('[data-act="save-step"]').click();
    dom.window.location.hash = "home"; await sleep(30);
    if (!/אצא להליכה/.test(d.querySelector("main").textContent)) throw new Error("not on home");
  });
  await t("שלושה דברים טובים נשמרים", async () => {
    const dom = boot({ hash: "#me" }), d = dom.window.document, i = d.getElementById("good-1");
    i.value = "שיחה טובה עם אמא"; i.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
    if (stored(dom).good.t[1] !== "שיחה טובה עם אמא") throw new Error(JSON.stringify(stored(dom).good));
  });
  await t("התראות: באפליקציה, ההצעה מגיעה כשאלה, והאישור מתזמן", async () => {
    const calls = [], rec = k => a => { calls.push([k, a]); return Promise.resolve(k === "checkPermissions" ? { display: "prompt" } : k === "requestPermissions" ? { display: "granted" } : k === "getPending" ? { notifications: [] } : undefined); };
    const LN = {}; ["getPending", "cancel", "schedule", "checkPermissions", "requestPermissions"].forEach(k => LN[k] = rec(k));
    const d = boot({ native: { isNativePlatform: () => true, getPlatform: () => "ios", Plugins: { LocalNotifications: LN } }, profile: { name: "רן" }, state: { ask: { name: 1 } } }).window.document;
    if (calls.some(c => c[0] === "requestPermissions")) throw new Error("asked before tap");
    d.querySelector('[data-act="nudge-remind"]').click(); await sleep(50);
    const sc = calls.filter(c => c[0] === "schedule")[0];
    if (!sc || sc[1].notifications.length !== 8) throw new Error("schedule " + (sc && sc[1].notifications.length));
  });
  await t("אין שגיאות JavaScript בכל הלשוניות, גם למשתמש חדש לגמרי", async () => {
    for (const h of ["#home", "#horoscope", "#chat", "#me"]) { const dom = boot({ hash: h }); await sleep(30); if (dom.errors.length) throw new Error(h + ": " + dom.errors.join(" | ")); }
  });
  console.log("\n" + (n - fail) + "/" + n + " עברו");
  process.exit(fail ? 1 : 0);
})();
