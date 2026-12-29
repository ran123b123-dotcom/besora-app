// Reproduces: app left open (or suspended in background) across midnight.
// Usage: node midnight.test.js <path to index.html>
const fs = require("fs");
const { JSDOM } = require("jsdom");
const html = fs.readFileSync(process.argv[2], "utf8").replace(/enabled: false,/g, "enabled: true,");

const DAY1 = new Date(2026, 10, 13, 23, 50, 0).getTime(); // Fri 13 Nov, 23:50
const DAY2 = new Date(2026, 10, 14, 8, 0, 0).getTime();   // Sat 14 Nov, 08:00
let now = DAY1;

const dom = new JSDOM(html, {
  runScripts: "dangerously",
  pretendToBeVisual: true,
  url: "https://localhost/",
  beforeParse(w) { w.__BESORA_LANG = "he";
    const R = w.Date;
    class D extends R {
      constructor(...a) { if (a.length) super(...a); else super(now); }
      static now() { return now; }
    }
    w.Date = D;
    w.matchMedia = () => ({ matches: false });
    w.localStorage.setItem("besora.v2", JSON.stringify({
      profile: { name: "רן", sign: "אריה", age: "25-34", topics: [], remind: false, remindAt: "08:00" },
      mood: "none", moodDay: 0, rnd: 0, streak: 3, lastDay: 0, chat: [], horo: null
    }));
  }
});
const w = dom.window, d = w.document;
const line = () => d.getElementById("line").textContent;
const streak = () => d.querySelector(".streak").textContent;
const dateNote = () => d.querySelector(".home .note").textContent;

const before = { line: line(), streak: streak(), date: dateNote() };

// the phone is locked overnight, then the app comes back to the foreground
now = DAY2;
d.dispatchEvent(new w.Event("visibilitychange"));
w.dispatchEvent(new w.Event("pageshow"));
w.dispatchEvent(new w.Event("focus"));

const after = { line: line(), streak: streak(), date: dateNote() };
console.log("לפני חצות:", before);
console.log("למחרת בבוקר:", after);

let fail = 0;
function check(name, ok) { console.log((ok ? "PASS " : "FAIL ") + name); if (!ok) fail++; }
check("המשפט היומי התחלף", before.line !== after.line);
check("התאריך התעדכן", before.date !== after.date);
check("הרצף עלה ביום", before.streak !== after.streak && /2 ימים/.test(after.streak));
process.exit(fail ? 1 : 0);
