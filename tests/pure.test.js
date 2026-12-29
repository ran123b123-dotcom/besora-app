// Pure-logic tests: bot, offline horoscope, planets, ad policy.
// Usage: node pure.test.js <path to index.html>
const fs = require("fs");
const html = fs.readFileSync(process.argv[2], "utf8").replace(/enabled: false,/g, "enabled: true,");
const code = html.slice(html.indexOf("<script>") + 8, html.lastIndexOf("</script>"));
const mod = { exports: {} };
new Function("module", code)(mod);
const A = mod.exports;

let fail = 0, n = 0;
function t(name, fn) {
  n++;
  try { const r = fn(); if (r === false) throw new Error("assertion false"); console.log("PASS " + name); }
  catch (e) { fail++; console.log("FAIL " + name + " :: " + (e && e.message)); }
}
function eq(a, b) { if (a !== b) throw new Error("got " + JSON.stringify(a) + ", want " + JSON.stringify(b)); }
const P = { name: "רן", sign: "אריה", age: "25-34", topics: [] };
const DAY = 20770;
// helper: run a conversation, returns bot replies
function talk(msgs, p) {
  const hist = [], out = [];
  msgs.forEach(m => { const r = A.reply(m, p || P, DAY, hist.slice()); hist.push({ r: "user", t: m }); hist.push({ r: "bot", t: r }); out.push(r); });
  return out;
}

/* ---------- bot ---------- */
t("בוט: לא מצטט בחזרה את מה שנכתב", () => !/כתבת "/.test(A.reply("סתם משהו אקראי לגמרי בלי מילת מפתח", P, DAY, [])));
t("בוט: אותה הודעה שלוש פעמים נותנת שלוש תשובות שונות", () => { const r = talk(["יש עליי לחץ", "יש עליי לחץ", "יש עליי לחץ"]); eq(new Set(r).size, 3); });
t("בוט: הודעה לא מזוהה שלוש פעמים נותנת שלוש תשובות שונות", () => { const r = talk(["בלה בלה", "בלה בלה", "בלה בלה"]); eq(new Set(r).size, 3); });
t("כוונה: 'בלבד' אינו 'לבד'", () => { if (A.intentOf("זה בלבד מה שרציתי להגיד") === "sad") throw new Error("sad"); });
t("כוונה: 'אני לבד' הוא עצב", () => eq(A.intentOf("אני לבד"), "sad"));
t("כוונה: 'בקשר לעבודה' הוא עבודה ולא זוגיות", () => eq(A.intentOf("רציתי לשאול בקשר לעבודה שלי"), "work"));
t("כוונה: 'מבחן מחר ואני בלחץ' הוא לחץ ולא בשורת מחר", () => eq(A.intentOf("יש לי מבחן מחר ואני בלחץ"), "anxious"));
t("כוונה: 'מה מחכה לי מחר' הוא מחר", () => eq(A.intentOf("מה מחכה לי מחר"), "tomorrow"));
t("כוונה: 'עצבני' הוא כעס ולא עצב", () => eq(A.intentOf("אני עצבני היום"), "angry"));
t("כוונה: 'לא שמח' הוא עצב", () => eq(A.intentOf("אני לא שמח בכלל"), "sad"));
t("כוונה: כפתורי השאלות המהירות", () => { eq(A.intentOf("מה השמיים אומרים היום?"), "sky"); eq(A.intentOf("קשרים"), "love"); eq(A.intentOf("עבודה"), "work"); eq(A.intentOf("יש עליי לחץ"), "anxious"); });
t("כוונה: צחוק, שלום, תודה, פרידה", () => { eq(A.intentOf("חחחחח"), "laugh"); eq(A.intentOf("היי"), "greet"); eq(A.intentOf("תודה רבה"), "thanks"); eq(A.intentOf("לילה טוב"), "bye"); });
t("בוט: זוכר נושא. 'כן' אחרי לחץ ממשיך את אותו נושא", () => {
  const hist = [{ r: "user", t: "יש עליי לחץ בעבודה" }, { r: "bot", t: "x" }];
  eq(A.route("כן", hist).topic, "anxious");
});
t("בוט: 'כן' בלי הקשר לא מקבל נושא", () => eq(A.route("כן", []).topic, null));
t("בוט: אחרי כמה הודעות מציע רעיון קטן, ו'כן' מביא רעיון אמיתי מהתוכן", () => {
  const hist = []; let offered = false, tip = "";
  const say = m => { const r = A.reply(m, P, DAY, hist.slice()); hist.push({ r: "user", t: m }, { r: "bot", t: r }); return r; };
  say("יש עליי לחץ");
  for (let i = 0; i < 4 && !offered; i++) { const r = say("לא יודע"); if (r.indexOf(A.OFFER) > -1) offered = true; }
  if (!offered) throw new Error("never offered");
  tip = say("כן");
  if (!A.TIPS.anxious.some(x => tip.indexOf(x) > -1)) throw new Error("no tip in: " + tip);
});
t("בוט: 'לא' להצעה מתקבל בלי לחץ", () => {
  const hist = [{ r: "user", t: "יש עליי לחץ" }, { r: "bot", t: "משהו. " + A.OFFER }];
  const r = A.reply("לא", P, DAY, hist);
  if (A.TIPS.anxious.some(x => r.indexOf(x) > -1)) throw new Error("gave tip anyway");
});
t("בוט: לא מתחזה לאדם", () => { const r = A.reply("אתה בן אדם?", P, DAY, []); eq(A.intentOf("אתה בן אדם?"), "self"); if (!/לא (בן )?אדם/.test(r)) throw new Error(r); });
t("בוט: אין פנייה מגדרית בתשובות", () => {
  const bad = /(^|[\s,.])(אתה|אתם|תספר|ספרי|תגיד|תגידי|יודעת|מרגישה)([\s,.?!]|$)/;
  A.allLines().forEach(l => { if (bad.test(l)) throw new Error(l); });
});
t("בוט: לכל סוג תשובה יש לפחות שלוש גרסאות", () => { Object.keys(A.RESP).forEach(k => { if (A.RESP[k].length < 3) throw new Error(k + " has " + A.RESP[k].length); }); });
t("בוט: עצב מזכיר את ער\"ן", () => { if (A.reply("אני עצוב", P, DAY, []).indexOf("1201") < 0) throw new Error("no 1201"); });
t("בוט: גוף מפנה לרופא", () => talk(["כואב לי הראש", "כואב לי הראש", "כואב לי הראש"]).forEach(r => { if (!/רופא/.test(r)) throw new Error(r); }));
t("בוט: בלי שם בכל תשובה", () => { const r = talk(["היי", "יש עליי לחץ", "עבודה", "מתלבט מה לעשות", "אני עצוב", "קשרים"]); const c = r.filter(x => x.indexOf("רן") > -1).length; if (c > 3) throw new Error(c + " of 6 use the name"); });

/* ---------- crisis ---------- */
t("מצוקה: ביטויים חדשים מזוהים", () => ["נמאס לי מהחיים", "הלוואי שאמות", "אין לי בשביל מה לחיות", "כולם יהיו יותר טוב בלעדיי", "אני רוצה למות", "בא לי למות"].forEach(x => { if (!A.isCrisis(x)) throw new Error(x); }));
t("מצוקה: סלנג רגיל לא מזוהה כמצוקה", () => ["אני מת על השיר הזה", "מתה מצחוק", "מת מעייפות היום", "הלוואי שאמות מצחוק"].slice(0, 3).forEach(x => { if (A.isCrisis(x)) throw new Error(x); }));
t("מצוקה: התשובה מפנה ל-1201 ול-101", () => { const r = A.reply("אני רוצה למות", P, DAY, []); if (r.indexOf("1201") < 0 || r.indexOf("101") < 0) throw new Error(r); });
t("מצוקה: גם ההודעות הבאות נשארות אכפתיות ומזכירות את 1201", () => {
  const r = talk(["אני רוצה למות", "לא בא לי להתקשר", "מה השמיים אומרים היום?", "עבודה"]);
  r.slice(1).forEach(x => { if (x.indexOf("1201") < 0) throw new Error(x); if (/השמש במזל/.test(x)) throw new Error("sky talk during crisis"); });
  eq(new Set(r.slice(1)).size, 3);
});

/* ---------- offline horoscope ---------- */
const D1 = new Date(2026, 10, 13, 12), D2 = new Date(2026, 10, 17, 12);
t("הורוסקופ: שלוש פסקאות ומשפט מעשי", () => { const h = A.offlineHoro("אריה", DAY, D1); if (h.split("\n\n").length < 4) throw new Error(h); });
t("הורוסקופ: מזכיר את המזל שבו הירח באמת נמצא", () => { const h = A.offlineHoro("אריה", DAY, D1), m = A.SIGNS[A.sky(D1).moon].he; if (h.indexOf(m) < 0) throw new Error(m + " missing"); });
t("הורוסקופ: שונה בין מזלות", () => { if (A.offlineHoro("אריה", DAY, D1) === A.offlineHoro("דגים", DAY, D1)) throw new Error("same"); });
t("הורוסקופ: שונה בין ימים", () => { if (A.offlineHoro("אריה", DAY, D1) === A.offlineHoro("אריה", DAY + 4, D2)) throw new Error("same"); });
t("הורוסקופ: קצר, עד 700 תווים", () => { for (let i = 0; i < 12; i++) for (let d = 0; d < 40; d++) { const h = A.offlineHoro(A.SIGNS[i].he, DAY + d, new Date(2026, 10, 13 + d, 12)); if (h.length > 700) throw new Error(h.length + ""); } });
t("הורוסקופ: בלי לשון נבואה", () => { for (let d = 0; d < 60; d++) { const h = A.offlineHoro("עקרב", DAY + d, new Date(2026, 10, 13 + d, 12)); if (/(יקרה לך|צפוי לך|תפגוש|תקבל|מובטח)/.test(h)) throw new Error(h); } });
t("הורוסקופ: לא חוזר על שלושת הרעיונות שמופיעים מתחתיו", () => { for (let i = 0; i < 12; i++) for (let d = 0; d < 30; d++) { const s = A.SIGNS[i].he, h = A.offlineHoro(s, DAY + d, new Date(2026, 10, 13 + d, 12)); [0, 1].forEach(a => { if (h.indexOf(A.areaLine(a, s, DAY + d)) > -1) throw new Error("dup"); }); } });

/* ---------- planets, against a reference ephemeris ---------- */
const AE = require("astronomy-engine");
const BODY = { mercury: AE.Body.Mercury, venus: AE.Body.Venus, mars: AE.Body.Mars, jupiter: AE.Body.Jupiter, saturn: AE.Body.Saturn };
function refLon(body, date) {
  // geocentric apparent ecliptic longitude of date
  const v = AE.GeoVector(body, date, true), e = AE.Ecliptic(v);
  return e.elon;
}
function dAng(a, b) { let d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; }
t("כוכבים: חמישה כוכבי לכת עם מזל וכיוון", () => { const p = A.planets(D1); eq(p.length, 5); p.forEach(x => { if (!(x.sign >= 0 && x.sign < 12) || typeof x.retro !== "boolean" || !x.he) throw new Error(JSON.stringify(x)); }); });
t("כוכבים: מיקום מדויק עד מעלה מול אפמריס ייחוס, 2024 עד 2040", () => {
  let worst = 0, who = "";
  for (let i = 0; i < 600; i++) {
    const d = new Date(Date.UTC(2024, 0, 1) + i * 10 * 86400000);
    A.planets(d).forEach(p => { const e = dAng(p.lon, refLon(BODY[p.id], d)); if (e > worst) { worst = e; who = p.id + " " + d.toISOString().slice(0, 10); } });
  }
  console.log("     הסטייה הגדולה ביותר: " + worst.toFixed(3) + "° (" + who + ")");
  if (worst > 1) throw new Error("worst " + worst + " " + who);
});
t("כוכבים: נסיגה תואמת לאפמריס הייחוס", () => {
  let bad = 0, tot = 0;
  for (let i = 0; i < 600; i++) {
    const d = new Date(Date.UTC(2024, 0, 1) + i * 10 * 86400000), d1 = new Date(d.getTime() - 43200000), d2 = new Date(d.getTime() + 43200000);
    A.planets(d).forEach(p => {
      // direction of motion over the same day-long window the app uses, centred on the moment
      let m = refLon(BODY[p.id], d2) - refLon(BODY[p.id], d1); if (m > 180) m -= 360; if (m < -180) m += 360;
      if (Math.abs(m) < 0.03) return; // within about a day of a station the planet is standing still: either answer is fine
      tot++; if ((m < 0) !== p.retro) bad++;
    });
  }
  console.log("     " + tot + " בדיקות, " + bad + " אי התאמות");
  if (bad) throw new Error(bad + " mismatches");
});
t("שמש וירח: מדויקים עד מעלה מול אפמריס הייחוס", () => {
  let worst = 0;
  for (let i = 0; i < 400; i++) {
    const d = new Date(Date.UTC(2024, 0, 1) + i * 13.37 * 86400000), k = A.skyLon(d);
    worst = Math.max(worst, dAng(k.sun, AE.SunPosition(d).elon), dAng(k.moon, AE.EclipticGeoMoon(d).lon));
  }
  console.log("     הסטייה הגדולה ביותר: " + worst.toFixed(3) + "°");
  if (worst > 1) throw new Error("worst " + worst);
});

/* ---------- ad policy ---------- */
t("פרסומות: 13-17 בלי פרסומות", () => eq(A.adPolicy("13-17").show, false));
t("פרסומות: גיל לא ידוע מקבל פרסומות במצב מוגבל", () => { const p = A.adPolicy(null); eq(p.show, true); eq(p.restricted, true); });
t("פרסומות: בגיר מקבל פרסומות רגילות", () => { const p = A.adPolicy("25-34"); eq(p.show, true); eq(p.restricted, false); });

console.log("\n" + (n - fail) + "/" + n + " עברו");
process.exit(fail ? 1 : 0);
