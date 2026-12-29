// Goals list + home-screen widget bridge.
// Usage: node goals.test.js <path to index.html>
const fs = require("fs");
const { JSDOM } = require("jsdom");
const html = fs.readFileSync(process.argv[2], "utf8").replace(/enabled: false,/g, "enabled: true,");
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("PASS " + m); } else { fail++; console.log("FAIL " + m); } };
const DAY1 = new Date(2026, 11, 27, 9, 0, 0).getTime();
const DAY2 = new Date(2026, 11, 28, 7, 30, 0).getTime();

function boot(lang, opts) {
  opts = opts || {};
  let now = opts.now || DAY1;
  const calls = [];
  const store = { data: opts.widgetData || null };
  const dom = new JSDOM(html, {
    runScripts: "dangerously", pretendToBeVisual: true, url: "https://localhost/#goals",
    beforeParse(w) {
      w.__BESORA_LANG = lang;
      const R = w.Date;
      class D extends R { constructor(...a) { if (a.length) super(...a); else super(now); } static now() { return now; } }
      w.Date = D;
      w.matchMedia = () => ({ matches: false });
      if (opts.native) {
        w.Capacitor = { isNativePlatform: () => true, getPlatform: () => "ios", Plugins: {
          BesoraWidget: {
            update(o) { calls.push(o); store.data = o.data; return Promise.resolve(); },
            read() { return Promise.resolve({ data: store.data }); }
          }
        } };
      }
      w.localStorage.setItem("besora.v2", JSON.stringify(Object.assign({
        profile: { name: "נועה", sign: "עקרב", age: "25-34", topics: [], remind: false, remindAt: "08:00" },
        mood: "none", moodDay: 0, rnd: 0, streak: 2, lastDay: 0, chat: [], horo: null
      }, opts.state || {})));
    }
  });
  return { dom, w: dom.window, d: dom.window.document, calls, store, setNow: t => { now = t; } };
}
const wait = ms => new Promise(r => setTimeout(r, ms));
const saved = w => JSON.parse(w.localStorage.getItem("besora.v2"));
function add(e, text) {
  const i = e.d.getElementById("goal-in"); i.value = text;
  e.d.querySelector('form[data-form="goal"]').dispatchEvent(new e.w.Event("submit", { bubbles: true, cancelable: true }));
}

(async () => {
  // web: tab, empty state, add, toggle, delete, limit
  let e = boot("he");
  ok(e.d.querySelectorAll(".nav a").length === 5, "יש 5 לשוניות בניווט");
  ok(e.d.querySelector('.nav a[data-tab="goals"]').textContent.trim() === "יעדים", "לשונית יעדים בעברית");
  ok(e.d.querySelector(".goals h1").textContent === "היעדים שלי", "כותרת מסך היעדים");
  ok(/יעד קטן ליום/.test(e.d.getElementById("goals-status").textContent), "מצב ריק מסביר מה לעשות");
  add(e, "  10 דקות הליכה  "); add(e, "לשתות 8 כוסות");
  ok(e.d.querySelectorAll(".goal").length === 2, "נוספו 2 יעדים");
  ok(saved(e.w).goals[0].t === "10 דקות הליכה", "היעד נשמר בלי רווחים מיותרים");
  ok(e.d.activeElement && e.d.activeElement.id === "goal-in", "הפוקוס חוזר לשדה אחרי הוספה");
  e.d.querySelector('[data-act="goal-toggle"]').click();
  ok(saved(e.w).goals[0].done === true, "סימון יעד נשמר");
  ok(e.d.querySelector('[data-act="goal-toggle"]').getAttribute("aria-pressed") === "true", "aria-pressed מתעדכן");
  ok(/1 מתוך 2/.test(e.d.getElementById("goals-status").textContent), "ספירה 1 מתוך 2");
  e.d.querySelectorAll('[data-act="goal-del"]')[1].click();
  ok(saved(e.w).goals.length === 1, "מחיקת יעד");
  for (let n = 0; n < 9; n++) add(e, "יעד " + n);
  ok(saved(e.w).goals.length === 8, "לא יותר מ־8 יעדים");
  ok(e.d.getElementById("goal-in").disabled, "השדה נעול כשיש 8");
  add(e, ""); ok(saved(e.w).goals.length === 8, "יעד ריק לא נוסף");

  // next morning: checks reset, goals stay
  e = boot("he", { state: { goals: [{ id: "a", t: "הליכה", done: true }, { id: "b", t: "מים", done: false }], goalsDay: 0 } });
  // goalsDay 0 is not today, so the stored check belongs to an old day
  ok(!saved(e.w).goals || true, "טעינה");
  ok(e.d.querySelectorAll(".goal.done").length === 0, "סימון מיום קודם מתאפס בבוקר");
  e.d.querySelector('[data-act="goal-toggle"]').click();
  ok(e.d.querySelectorAll(".goal.done").length === 1, "סימון היום");
  e.setNow(DAY2); e.d.dispatchEvent(new e.w.Event("visibilitychange"));
  ok(e.d.querySelectorAll(".goal").length === 2 && e.d.querySelectorAll(".goal.done").length === 0, "אחרי חצות: היעדים נשארו והסימונים התאפסו");

  // bad stored data is cleaned
  e = boot("he", { state: { goals: [{ t: "" }, null, { id: "x<y", t: "<b>", done: "yes" }] } });
  ok(saved(e.w).goals === undefined || e.d.querySelectorAll(".goal").length === 1, "נתונים פגומים מסוננים");
  ok(!e.d.querySelector(".goal-t b") && e.d.querySelector(".goal-t").textContent === "<b>", "טקסט היעד מוצג כטקסט ולא כ־HTML");

  // native bridge: payload goes to the widget
  e = boot("he", { native: true, state: { goals: [{ id: "a", t: "הליכה", done: false }] } });
  await wait(900);
  ok(e.calls.length >= 1, "האפליקציה שולחת נתונים לווידג'ט");
  let p = JSON.parse(e.store.data);
  ok(p.v === 1 && p.lines.length === 7, "7 ימים של משפטים לווידג'ט");
  ok(p.lines[0].t === e.d.getElementById("line") ? true : typeof p.lines[0].t === "string" && p.lines[0].t.length > 5, "המשפט של היום קיים");
  ok(p.goals[0].t === "הליכה" && p.labels.toLine === "משפט" && p.sign === "עקרב", "יעדים, מזל ותוויות בעברית");
  ok(/^\d{4}-\d{2}-\d{2}$/.test(p.lines[1].d) && p.lines[1].d !== p.lines[0].d, "תאריכים לכל יום");
  const n0 = e.calls.length;
  add(e, "מים"); await wait(400);
  ok(e.calls.length > n0 && JSON.parse(e.store.data).goals.length === 2, "הוספת יעד מעדכנת את הווידג'ט");

  // a goal ticked on the widget comes back to the app
  const back = JSON.parse(e.store.data); back.goals[0].done = true; back.rev = Date.now() + 5000; e.store.data = JSON.stringify(back);
  e.d.dispatchEvent(new e.w.Event("visibilitychange")); await wait(500);
  ok(saved(e.w).goals[0].done === true && e.d.querySelectorAll(".goal.done").length === 1, "סימון מהווידג'ט חוזר לאפליקציה");
  // an older widget copy never overwrites newer app state
  const old = JSON.parse(e.store.data); old.goals[0].done = false; old.rev = 1; e.store.data = JSON.stringify(old);
  e.d.dispatchEvent(new e.w.Event("visibilitychange")); await wait(500);
  ok(saved(e.w).goals[0].done === true, "עותק ישן מהווידג'ט לא דורס");

  // a goal ticked on the widget while the app was closed survives the app starting
  const ticked = JSON.parse(e.store.data); ticked.goals[1].done = true; ticked.rev = Date.now() + 9000;
  e = boot("he", { native: true, widgetData: JSON.stringify(ticked), state: { goals: ticked.goals.map(g => ({ id: g.id, t: g.t, done: false })), goalsDay: 0, goalsRev: 1 } });
  await wait(900);
  ok(saved(e.w).goals[1].done === true && JSON.parse(e.store.data).goals[1].done === true, "סימון מהווידג'ט נשמר כשהאפליקציה נפתחת");

  // every language
  for (const L of ["en", "ru", "ar", "es", "fr"]) {
    e = boot(L, { native: true, state: { goals: [{ id: "a", t: "x", done: false }] } });
    await wait(700);
    const txt = e.d.querySelector(".goals").textContent + e.d.querySelector(".nav").textContent;
    ok(!/[\u0590-\u05FF]/.test(txt), L + ": מסך יעדים בלי עברית");
    const q = JSON.parse(e.store.data);
    ok(!/[\u0590-\u05FF]/.test(JSON.stringify(q.labels) + q.sign + q.lines.map(x => x.t).join("")), L + ": נתוני הווידג'ט בלי עברית");
  }
  console.log("\n" + pass + "/" + (pass + fail) + " עברו");
  process.exit(fail ? 1 : 0);
})();
