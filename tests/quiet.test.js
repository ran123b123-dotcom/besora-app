// "A quiet moment": pure logic and the overlay in a simulated browser. Usage: node quiet.test.js <path to index.html>
const fs = require("fs");
const { JSDOM } = require("jsdom");
const html = fs.readFileSync(process.argv[2], "utf8").replace(/enabled: false,/g, "enabled: true,");
const code = html.slice(html.indexOf("<script>") + 8, html.lastIndexOf("</script>"));
const mod = { exports: {} };
new Function("module", code)(mod);
const A = mod.exports;
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fail = 0, n = 0;
async function t(name, fn) {
  n++;
  try { const r = await fn(); if (r === false) throw new Error("assertion false"); console.log("PASS " + name); }
  catch (e) { fail++; console.log("FAIL " + name + " :: " + (e && e.message)); }
}
function eq(a, b) { if (a !== b) throw new Error("got " + JSON.stringify(a) + ", want " + JSON.stringify(b)); }
function boot(hash, reduce) {
  const errors = [];
  const vc = new (require("jsdom").VirtualConsole)();
  vc.on("jsdomError", e => errors.push(String(e && e.message)));
  const dom = new JSDOM(html, {
    runScripts: "dangerously", pretendToBeVisual: true, url: "https://localhost/" + (hash || ""), virtualConsole: vc,
    beforeParse(w) { w.__BESORA_LANG = "he";
      w.matchMedia = () => ({ matches: !!reduce });
      w.localStorage.setItem("besora.v2", JSON.stringify({
        profile: { name: "רן", sign: "אריה", age: "25-34", topics: [], remind: false, remindAt: "08:00" },
        mood: "none", moodDay: 0, rnd: 0, streak: 1, lastDay: 0, chat: [], horo: null
      }));
    }
  });
  dom.errors = errors;
  return dom;
}
const click = (d, sel) => { const e = d.querySelector(sel); if (!e) throw new Error("missing " + sel); e.click(); };

(async () => {
  await t("נשימה: מחזור של 10 שניות, והנשיפה ארוכה משתי השאיפות יחד", () => {
    const B = A.BREATH; eq(B[B.length - 1].to, 10);
    if (!(B[2].to - B[1].to > B[1].to)) throw new Error("exhale not longer");
  });
  await t("נשימה: העיגול גדל בשאיפה וקטן בנשיפה", () => {
    if (!(A.breathAt(2).scale > A.breathAt(0.5).scale)) throw new Error("inhale");
    if (!(A.breathAt(4).scale > A.breathAt(2.9).scale)) throw new Error("second inhale");
    if (!(A.breathAt(9).scale < A.breathAt(5).scale)) throw new Error("exhale");
    eq(A.breathAt(12).label, A.breathAt(2).label);
  });
  await t("נשימה: אין שלב של עצירת נשימה", () => { if (A.BREATH.some(p => p.a === p.b)) throw new Error("hold"); });
  await t("קרקוע: 5-4-3-2-1, 15 הקשות עד הסוף", () => {
    eq(A.GROUND.map(g => g.n).join(""), "54321");
    let p = { step: 0, count: 0 }, taps = 0;
    while (p) { p = A.groundNext(p.step, p.count); taps++; if (taps > 50) throw new Error("loop"); }
    eq(taps, 15);
  });
  await t("שם לרגש: לכל רגש יש משפט מהמאגר, והניסוח ניטרלי מגדרית", () => {
    A.FEELS.forEach(f => { const l = A.feelLine(f.id, 20770); if (A.EXTRA.calm.indexOf(l.line) < 0 || !l.by) throw new Error(f.id); });
    if (A.FEELS.some(f => /יודע/.test(f.t))) throw new Error("gendered");
  });
  await t("סיום: 'קשה יותר' מפנה לער\"ן 1201 ול-101", () => { if (!/1201/.test(A.QUIET_AFTER.harder) || !/101/.test(A.QUIET_AFTER.harder)) throw new Error("no hotline"); });

  await t("בית: הכפתור פותח את התרגיל, והאפליקציה מאחוריו לא פעילה", async () => {
    const dom = boot("#home"), d = dom.window.document;
    click(d, '[data-act="quiet"]');
    const qd = d.getElementById("quiet");
    if (qd.hidden) throw new Error("hidden");
    if (!d.getElementById("app").hasAttribute("inert")) throw new Error("app not inert");
    eq(d.activeElement.id, "quiet-t");
    await sleep(200);
    if (!/שאיפה/.test(d.getElementById("q-label").textContent)) throw new Error("no breath label");
    if (dom.errors.length) throw new Error(dom.errors.join("; "));
    dom.window.close();
  });
  await t("זרימה מלאה: נשימה, קרקוע, שם לרגש, סיום, והפוקוס חוזר לכפתור", async () => {
    const dom = boot("#home"), d = dom.window.document;
    click(d, '[data-act="quiet"]');
    click(d, '[data-q="to-ground"]');
    for (let i = 0; i < 15; i++) click(d, '[data-q="found"]');
    if (!d.querySelector('[data-q="feel"]')) throw new Error("not on naming step");
    click(d, '[data-q="feel"][data-id="fear"]');
    if (!/פחד/.test(d.getElementById("q-card").textContent)) throw new Error("no card");
    click(d, '[data-q="after"][data-id="harder"]');
    if (!d.querySelector('#q-after a[href="tel:1201"]')) throw new Error("no call button");
    click(d, '.foot [data-q="close"]');
    if (!d.getElementById("quiet").hidden) throw new Error("still open");
    if (d.getElementById("app").hasAttribute("inert")) throw new Error("app still inert");
    eq(d.activeElement.id, "quiet-open");
    if (dom.errors.length) throw new Error(dom.errors.join("; "));
    dom.window.close();
  });
  await t("Escape סוגר את התרגיל", async () => {
    const dom = boot("#home"), d = dom.window.document;
    click(d, '[data-act="quiet"]');
    d.dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: "Escape" }));
    if (!d.getElementById("quiet").hidden) throw new Error("still open");
    dom.window.close();
  });
  await t("בית: בחירה ב'דואג' מדגישה את הכפתור", async () => {
    const dom = boot("#home"), d = dom.window.document;
    const r = d.querySelector('input[name="mood"][value="worried"]'); r.checked = true;
    r.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
    if (!d.getElementById("quiet-open").classList.contains("hint")) throw new Error("no hint");
    dom.window.close();
  });
  await t("צ'אט: הודעת לחץ מדגישה את 'רגע של שקט', והודעה רגילה לא", async () => {
    const dom = boot("#chat"), d = dom.window.document, chip = d.getElementById("quiet-chip");
    const say = async m => { d.getElementById("chat-in").value = m; d.querySelector('form[data-form="chat"]').dispatchEvent(new dom.window.Event("submit", { bubbles: true, cancelable: true })); await sleep(1700); };
    await say("היי");
    if (chip.classList.contains("hint")) throw new Error("hint too early");
    await say("יש עליי לחץ");
    if (!chip.classList.contains("hint")) throw new Error("no hint");
    chip.click();
    if (d.getElementById("quiet").hidden) throw new Error("did not open");
    dom.window.close();
  });
  await t("תנועה מופחתת: העיגול לא זז, והטקסט ממשיך להתחלף", async () => {
    const dom = boot("#home", true), d = dom.window.document;
    click(d, '[data-act="quiet"]');
    await sleep(200);
    if (d.getElementById("q-orb").style.transform) throw new Error("orb animated");
    if (!d.getElementById("q-label").textContent) throw new Error("no label");
    dom.window.close();
  });
  console.log("\n" + (n - fail) + "/" + n + " passed");
  process.exit(fail ? 1 : 0);
})();
