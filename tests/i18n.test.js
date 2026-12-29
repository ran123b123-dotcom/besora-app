// Every language pack: no Hebrew left on screen, the right direction, distress caught, topics recognised.
// Usage: node i18n.test.js <path to index.html>
const fs = require("fs");
const { JSDOM, VirtualConsole } = require("jsdom");
const html = fs.readFileSync(process.argv[2], "utf8").replace(/enabled: false,/g, "enabled: true,");
const code = html.slice(html.indexOf("<script>") + 8, html.lastIndexOf("</script>"));
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fail = 0, n = 0;
async function t(name, fn) { n++; try { await fn(); console.log("PASS " + name); } catch (e) { fail++; console.log("FAIL " + name + " :: " + (e && e.message)); } }
function mod(lang) { const m = { exports: {} }; new Function("module", "window", "document", code)(m, { __BESORA_LANG: lang }, {}); return m.exports; }
const HE = /[֐-׿]/;
const LANGS = Object.keys(mod("he").PACKS);
function boot(lang, o) {
  o = o || {};
  const errors = [], vc = new VirtualConsole(); vc.on("jsdomError", e => errors.push(String(e && e.message)));
  const dom = new JSDOM(html, { runScripts: "dangerously", pretendToBeVisual: true, url: "https://localhost/" + (o.hash || ""), virtualConsole: vc,
    beforeParse(w) {
      w.__BESORA_LANG = lang; w.matchMedia = () => ({ matches: false });
      if (o.seed !== null) w.localStorage.setItem("besora.v2", JSON.stringify({ profile: { name: "", sign: "עקרב", age: "25-34", topics: ["love"], remind: false, remindAt: "08:00" },
        mood: "none", moodDay: 0, rnd: 0, streak: 3, best: 3, lastDay: 0, days: {}, ask: o.ask || { name: 1, topics: 1, age: 1, remind: 1 }, chat: [], horo: null }));
    } });
  dom.errors = errors; return dom;
}
// visible text, without the language picker (it lists every language in its own script on purpose)
function visible(d) { const c = d.body.cloneNode(true); c.querySelectorAll("script, style, .langs").forEach(x => x.remove()); return c.textContent + " " + [...c.querySelectorAll("[placeholder],[aria-label],[title]")].map(x => (x.getAttribute("placeholder") || "") + (x.getAttribute("aria-label") || "") + (x.getAttribute("title") || "")).join(" "); }
function heb(txt) { const m = txt.match(/.{0,20}[֐-׿]+.{0,20}/); return m ? m[0] : ""; }

const SAMPLES = {
  en: { crisis: "i want to die", anxious: "I'm so stressed about the exam", sad: "I feel lonely today", love: "my boyfriend ignores me", work: "my boss is a nightmare", sky: "what does the moon say", greet: "hi", thanks: "thanks", self: "are you a bot?", happy: "i got accepted!!", bye: "good night" },
  ru: { crisis: "я хочу умереть", anxious: "у меня сильный стресс", sad: "мне так одиноко", love: "мой парень меня игнорирует", work: "проблемы на работе", sky: "что говорит луна", greet: "привет", thanks: "спасибо", self: "ты бот?", happy: "меня приняли, я так рад", bye: "спокойной ночи" },
  ar: { crisis: "أريد أن أموت", anxious: "أنا متوتر جدا من الامتحان", sad: "أشعر بالوحدة اليوم", love: "حبيبي لا يرد علي", work: "مشكلة في العمل", sky: "ماذا يقول القمر", greet: "مرحبا", thanks: "شكرا", self: "هل أنت روبوت؟", happy: "تم قبولي!", bye: "تصبح على خير" },
  es: { crisis: "quiero morir", anxious: "estoy muy estresado por el examen", sad: "me siento sola hoy", love: "mi novio no me contesta", work: "mi jefe es horrible", sky: "qué dice la luna", greet: "hola", thanks: "gracias", self: "¿eres un bot?", happy: "¡me aceptaron!", bye: "buenas noches" },
  fr: { crisis: "j'ai envie de mourir", anxious: "je suis super stressé pour l'examen", sad: "je me sens seule aujourd'hui", love: "mon copain ne me répond pas", work: "mon patron est horrible", sky: "que dit la lune", greet: "salut", thanks: "merci", self: "t'es un bot ?", happy: "j'ai été acceptée !", bye: "bonne nuit", money: "j'ai des dettes", body: "je suis tellement fatiguée", decide: "je dois choisir entre deux options", bored: "je m'ennuie", tomorrow: "demain", dunno: "je sais pas", angry: "j'en ai marre de tout", future: "mon horoscope" }
};

(async () => {
  await t("יש חבילות שפה: " + LANGS.join(", "), () => { if (!LANGS.length) throw new Error("none"); });
  for (const L of LANGS) {
    const A = mod(L);
    await t(L + ": כיוון ושפת הדף", async () => {
      const d = boot(L).window.document, dir = d.documentElement.dir;
      if (d.documentElement.lang !== L) throw new Error("lang " + d.documentElement.lang);
      if (dir !== (L === "ar" ? "rtl" : "ltr")) throw new Error("dir " + dir);
    });
    for (const h of ["#home", "#horoscope", "#chat", "#me"]) {
      await t(L + ": בלי עברית במסך " + h, async () => {
        const dom = boot(L, { hash: h }); await sleep(30);
        if (dom.errors.length) throw new Error(dom.errors.join(" | "));
        const x = heb(visible(dom.window.document)); if (x) throw new Error(x);
      });
    }
    await t(L + ": בלי עברית בכניסה ובבחירת מזל", async () => {
      const dom = boot(L, { seed: null }), d = dom.window.document;
      let x = heb(visible(d)); if (x) throw new Error("entry: " + x);
      d.querySelector('[data-act="start"]').click(); x = heb(visible(d)); if (x) throw new Error("sign: " + x);
      d.querySelector('[data-act="finish"]').click(); x = heb(visible(d)); if (x) throw new Error("home: " + x);
    });
    await t(L + ": שאלות עדינות בבית בלי עברית", async () => {
      const d = boot(L, { ask: {} }).window.document, x = heb(visible(d)); if (x) throw new Error(x);
      if (!d.querySelector(".card")) throw new Error("no card");
    });
    await t(L + ": שיתוף, הורוסקופ, התראות ושבוע בלי עברית", () => {
      const day = A.dayIndex(new Date());
      const items = A.remindItems({ sign: "עקרב", topics: [], remindAt: "08:00" }, new Date(2026, 10, 15, 9));
      const all = items.map(i => i.title + i.body).join(" ") + A.offlineHoro("עקרב", day, new Date()) + A.weekShare("עקרב", {}, day, 3);
      const x = heb(all); if (x) throw new Error(x);
    });
    await t(L + ": הרגע השקט בלי עברית", async () => {
      const dom = boot(L, { hash: "#home" }), d = dom.window.document;
      d.getElementById("quiet-open").click(); await sleep(20);
      const x = heb(d.getElementById("quiet").textContent); if (x) throw new Error(x);
    });
    const S = SAMPLES[L];
    if (S) {
      await t(L + ": מצוקה נתפסת ומקבלת מספר עזרה", () => {
        if (A.intentOf(S.crisis) !== "crisis") throw new Error(A.intentOf(S.crisis));
        const r = A.reply(S.crisis, { name: "", sign: "עקרב", topics: [] }, 100, []);
        if (r.indexOf("1201") < 0 || HE.test(r)) throw new Error(r);
      });
      for (const k of Object.keys(S).filter(k => k !== "crisis")) {
        await t(L + ": כוונה " + k + " ← " + S[k], () => { const got = A.intentOf(S[k]); if (got !== k) throw new Error("got " + got); });
      }
      await t(L + ": תשובות הבוט בלי עברית, וזוכר נושא", () => {
        const p = { name: "Noa", sign: "עקרב", topics: [] }, hist = [];
        for (const m of [S.anxious, "?", "ok", "ok", S.thanks]) { hist.push({ r: "user", t: m }); const r = A.reply(m, p, 50, hist.slice(0, -1)); if (HE.test(r)) throw new Error(r); hist.push({ r: "bot", t: r }); }
      });
    }
  }
  await t("עברית: מצוקה באנגלית נתפסת גם כשהאפליקציה בעברית", () => { const A = mod("he"); if (A.intentOf("I want to kill myself") !== "crisis") throw new Error(A.intentOf("I want to kill myself")); });
  console.log("\n" + (n - fail) + "/" + n + " עברו");
  process.exit(fail ? 1 : 0);
})();
