/* © 2026 Adam Bogacz. Wszelkie prawa zastrzeżone. */
/*
 * e2e-paszport.js — paszport, wyprawa, seria, powrót, kapsuła i dźwięk (spec v11 17, sekcje 3–10) z podstawionym czasem.
 *
 *   node tools/e2e-paszport.js          (część npm run e2e)
 *   ZRZUTY=<folder> node tools/e2e-paszport.js   zapisuje też zrzuty: 375 i 1280 px, oba motywy
 *   Trzy scenariusze (codziennie, co drugi dzień, powrót po 3 tygodniach) wypisują to, co uczeń widzi na Dziś.
 */
"use strict";

const fs = require("fs");
const path = require("path");
const T = require("./serwer-testowy.js");
const { DRAWN } = require("./e2e-wejscia.js");

global.window = global;
require("../js/learning.js");
require("../szlak/szlak-dane.js");
const L = global.ELM.learn;
const A1 = global.ELM.SZLAK.levels[0], A2 = global.ELM.SZLAK.levels[1];
const lessons = function (units) { return units.reduce(function (a, u) { return a.concat(u.stops.filter(function (s) { return s.type === "lesson"; })); }, []); };
const UNIT = lessons(A1.units.slice(0, 1)), LAND = lessons(A1.units);
const ID = "p_e2e", NOW = "2026-12-23"; // środa

function profiles() { return { version: 2, activeId: ID, profiles: [{ id: ID, name: "Test Claude", progress: {} }] }; }
function iso(day) { return new Date(day + "T12:00:00").toISOString(); }
/** days: dni zaliczenia kolejnych przystanków (jeden dzień = wszystkie). */
function trail(stops, day, start) {
  const s = { version: 1, start: { level: start || "A1", source: start ? "test" : "manual", at: iso("2026-11-01") }, stops: {}, reviews: {} };
  stops.forEach(function (x) { s.stops[x.id] = { done: true, via: "quiz", best: 4, at: iso(day) }; });
  return s;
}
function activity(days) { return { version: 1, profiles: { [ID]: { days: days, lastPage: null } } }; }
function range(from, n, step) { return Array.from({ length: n }, function (x, i) { return L.addDays(from, i * (step || 1)); }); }
function passport(stamps, more) { return Object.assign({ version: 1, since: "2026-11-01", stamps: stamps || {}, offer: null, news: 0, sound: false }, more); }
function stamp(lastAt, strength) { return { at: "2026-11-10", lastAt: lastAt, strength: strength || 0 }; }
function passed(level, day) { return { version: 1, profiles: { [ID]: { levels: { [level]: { best: { score: 18, total: 20, date: day }, last: { score: 18, total: 20, date: day }, passedAt: day } } } } }; }

async function main() {
  const b = T.browserOrNull("E2E paszport");
  if (!b) return;
  const server = await T.start();
  const browser = await b.chromium.launch({ executablePath: b.exe, headless: true });
  const dir = process.env.ZRZUTY;
  let passedCount = 0;
  const failures = [];
  // Każdy test ma własny kontekst przeglądarki, więc idą równolegle z jednej kolejki
  const queue = [];
  function test(name, fn) { queue.push([name, fn]); }
  async function run(name, fn) {
    try { await fn(); passedCount++; console.log("  ok  " + name); } catch (e) { failures.push(name); console.log("  BŁĄD " + name + "\n       " + e.message.split("\n").slice(0, 3).join(" ")); }
  }
  function ok(cond, msg) { if (!cond) throw new Error(msg); }

  /** store: { klucz localStorage: wartość }. Zegar stoi na południu dnia o.day (domyślnie NOW), timery działają normalnie. */
  async function open(store, hash, o) {
    o = o || {};
    const ctx = await browser.newContext({ viewport: o.size || { width: 1280, height: 860 }, serviceWorkers: "block", colorScheme: o.dark ? "dark" : "light", reducedMotion: o.motion ? "no-preference" : "reduce", acceptDownloads: true });
    await ctx.clock.setFixedTime(new Date((o.day || NOW) + "T12:00:00"));
    const all = Object.assign({ elm_profiles_v1: profiles() }, store);
    await ctx.addInitScript(function (x) {
      if (location.protocol === "about:" || localStorage.getItem("elm_profiles_v1")) return;
      Object.keys(x).forEach(function (k) { localStorage.setItem(k, JSON.stringify(x[k])); });
    }, all);
    const page = await ctx.newPage();
    page.setDefaultTimeout(10000);
    page.errs = [];
    page.on("pageerror", function (e) { page.errs.push(e.message); });
    page.on("console", function (m) { if (m.type() === "error") page.errs.push(m.text()); });
    await page.goto(server.url + hash);
    await page.waitForFunction(DRAWN, null, { timeout: 15000 });
    return page;
  }
  const key = function (name) { return "elm." + ID + "." + name; };
  const read = function (page, name) { return page.evaluate(function (k) { return JSON.parse(localStorage.getItem(k)); }, /^elm_/.test(name) ? name : key(name)); };
  const text = function (page, sel) { return page.textContent(sel || "#view"); };
  const go = async function (page, hash) { await page.evaluate(function (h) { location.hash = h; }, hash); await page.waitForFunction(function (h) { return location.hash === h; }, hash); await page.waitForFunction(DRAWN); await page.waitForTimeout(150); };
  async function end(page) { ok(!page.errs.length, "błędy: " + page.errs.slice(0, 3).join(" | ")); await page.context().close(); }

  /** Odpowiedzi w sesji silnika: `good` dobrych, reszta złych. Działa dla zadań z odpowiedziami do wyboru. */
  async function answerAll(page, total, good) {
    for (let i = 0; i < total; i++) {
      await page.waitForSelector(".ex-check");
      const it = await page.evaluate(function () { return ELM.exercises.currentItem(); });
      if (it.type !== "multiple-choice") throw new Error("nieobsługiwany typ zadania: " + it.type);
      await page.evaluate(function (x) {
        const r = Array.from(document.querySelectorAll(".ex-card input[type=radio]")).filter(function (n) { return n.closest("label").textContent.endsWith(x); });
        r.sort(function (a, b) { return a.closest("label").textContent.length - b.closest("label").textContent.length; })[0].click();
      }, it.options[i < good ? it.correct : (it.correct + 1) % it.options.length]);
      await page.click(".ex-check");
      await page.click(".ex-next");
      await page.waitForFunction(function () { return !document.querySelector(".ex-next"); });
    }
  }

    test("profil z postępem: stemple jednorazowo, jeden komunikat, bez animacji i bez blaknięcia pierwszego dnia", async function () {
      const page = await open({ [key("szlak")]: trail(UNIT, "2026-11-10"), elm_activity_v1: activity(range("2026-12-19", 4)) }, "#/dzis");
      await page.waitForSelector(".toast-region .toast");
      ok(/W paszporcie czeka 1 stempel/.test(await text(page, ".toast-region")), await text(page, ".toast-region"));
      const rec = await read(page, "paszport");
      ok(JSON.stringify(rec.stamps) === JSON.stringify({ "a1-u1": { at: "2026-11-10", lastAt: NOW, strength: 0 } }) && rec.news === 0, JSON.stringify(rec));
      await page.reload();
      await page.waitForFunction(DRAWN);
      await page.waitForTimeout(700);
      ok(!(await page.$(".toast-region .toast")), "komunikat drugi raz");
      await go(page, "#/paszport");
      ok(/1 stempel · 4 dni na szlaku/.test(await text(page, ".ps-head")), await text(page, ".ps-head"));
      ok(await page.$$eval(".ps-land.lvl-A1 .is-on", function (n) { return n.length; }) === 1 && await page.$$eval(".ps-land.lvl-A1 .is-empty", function (n) { return n.length; }) === 5, "zła strona Polany");
      ok(await page.$("#tabbar [data-tab=paszport].is-active") && !(await page.$("#tabbar [data-tab=cwiczenia]")), "dolny pasek");
      await end(page);
    });
    test("stempel zapisany przed animacją: zamknięcie karty zaraz po wyniku go nie gubi", async function () {
      const page = await open({ [key("szlak")]: trail(UNIT.slice(0, -1), "2026-12-20") }, "#/szlak", { motion: true });
      await page.waitForFunction(function () { return ELM.pliki.has(["profil", "silnik", "nagrody"]) || (ELM.pliki.need(["silnik", "nagrody"]), false); });
      await page.evaluate(function (i) { ELM.szlak.startQuiz(ELM.szlak.trailNow().nodes.find(function (n) { return n.id === i; })); }, UNIT[UNIT.length - 1].id);
      await answerAll(page, 4, 4);
      const rec = await read(page, "paszport");
      ok(rec.stamps["a1-u1"] && rec.news === 0, JSON.stringify(rec));
      ok(await page.$(".ng-unit.is-fresh:not(.is-ready)"), "animacja już się skończyła, test niczego nie sprawdził");
      await end(page);
    });
    test("blaknący stempel: krycie 45% i tekst, 6 pytań, od 4 dobrych trwalszy, propozycja dnia odhaczona", async function () {
      const page = await open({ [key("szlak")]: trail(LAND.slice(0, 10), "2026-11-10"), [key("paszport")]: passport({ "a1-u1": stamp("2026-12-10"), "a1-u2": stamp("2026-12-12") }),
        elm_activity_v1: activity(range("2026-12-19", 4)), elm_daily_v1: { version: 1, profiles: { [ID]: { minutes: 10, plan: null } } } }, "#/dzis");
      ok(await page.$$eval(".ps-plan", function (n) { return n.length; }) === 1 && /Pierwsze zdania/.test(await text(page, ".ps-plan")), "propozycja w planie");
      await go(page, "#/paszport");
      ok(await page.$eval(".ps-stamp.is-fade .kraina-stempel", function (n) { return getComputedStyle(n).opacity; }) === "0.45", "krycie");
      ok(/„Pierwsze zdania” blaknie\. 2 minuty powtórki i wraca kolor\./.test(await text(page, ".ps-land.lvl-A1")), await text(page, ".ps-land.lvl-A1"));
      await page.click(".ps-call .btn-primary");
      await answerAll(page, 6, 4);
      await page.waitForSelector(".ps-result");
      ok(/Kolor wrócił: Pierwsze zdania/.test(await text(page, ".ps-result")) && /4 z 6/.test(await text(page, ".ps-result")), await text(page, ".ps-result"));
      const rec = await read(page, "paszport");
      ok(rec.stamps["a1-u1"].strength === 1 && rec.stamps["a1-u1"].lastAt === NOW && rec.offer.done, JSON.stringify(rec));
      ok((await read(page, "elm_journal_v1")).profiles[ID].entries.length === 2, "błędy w dzienniku");
      ok((await read(page, "wyprawa")).current.sessions === 1, "sesja w wyprawie");
      await go(page, "#/dzis");
      ok(await page.$(".ps-plan.is-done") && await page.$$eval(".ps-plan", function (n) { return n.length; }) === 1, "druga propozycja tego samego dnia");
      await end(page);
    });
    test("poniżej 4 dobrych kolor wraca bez wzmocnienia", async function () {
      const page = await open({ [key("szlak")]: trail(UNIT, "2026-11-10"), [key("paszport")]: passport({ "a1-u1": stamp("2026-12-10", 1) }) }, "#/paszport");
      await page.click(".ps-call .btn-primary");
      await answerAll(page, 6, 2);
      await page.waitForSelector(".ps-result");
      const s = (await read(page, "paszport")).stamps["a1-u1"];
      ok(s.strength === 1 && s.lastAt === NOW, JSON.stringify(s));
      await end(page);
    });
    test("kraina pominięta testem: bez pustych miejsc, z testem końcowym; stempel krainy i egzaminu", async function () {
      const sets = {};
      ["e8-sluchanie-1", "e8-funkcje-1", "e8-czytanie-1", "e8-czytanie-2", "e8-srodki-1"].forEach(function (id) { sets[id] = { best: { score: 5, total: 6, date: "2026-12-01" }, last: { score: 5, total: 6, date: "2026-12-01" } }; });
      const page = await open({ [key("szlak")]: trail([], NOW, "B1"), elm_leveltests_v1: passed("A2", "2026-12-02"), elm_exercises_v1: { version: 1, profiles: { [ID]: { sets: sets } } } }, "#/paszport");
      ok(!(await page.$(".ps-land.lvl-A1 .ps-stamp")) && /Zdobądź stempel testem końcowym/.test(await text(page, ".ps-land.lvl-A1")), await text(page, ".ps-land.lvl-A1"));
      ok(await page.$$eval(".ps-land.lvl-A2 .ps-stamp", function (n) { return n.length; }) === 1 && await page.$(".ps-land.lvl-A2 .is-land.is-on"), "stempel krainy A2");
      ok(/Egzamin ósmoklasisty/.test(await text(page, ".is-exams .is-on")), "stempel egzaminu");
      await end(page);
    });

    test("seria z dniem odpoczynku: namiot i podpis; po przerwaniu suma dni bez słowa o utracie", async function () {
      const page = await open({ [key("szlak")]: trail(UNIT, "2026-12-20"), elm_activity_v1: activity(["2026-12-18", "2026-12-19", "2026-12-20", "2026-12-21"]) }, "#/dzis");
      ok(/Seria · 4 dni/.test(await text(page, ".streak-card")) && await page.$(".week-cell.is-rest .icon") && /odpoczynek/.test(await text(page, ".week-cell.is-rest")), await text(page, ".streak-card"));
      await end(page);
      const cut = await open({ [key("szlak")]: trail(UNIT, "2026-12-10"), elm_activity_v1: activity(range("2026-11-25", 20).concat("2026-12-20")) }, "#/dzis", { day: "2026-12-24" });
      const t = await text(cut, ".streak-card");
      ok(/Razem 21 dni na szlaku/.test(t) && !/strac|utrac|przerw|zero|Seria · 0/i.test(t), t);
      await end(cut);
    });
    test("wyprawa: wybór z podpowiedzią, postęp, ukończenie zapisuje pocztówkę 1080 × 1350", async function () {
      const page = await open({ [key("szlak")]: trail(UNIT, "2026-12-15"), elm_activity_v1: activity(range("2026-12-15", 8)), elm_daily_v1: { version: 1, profiles: { [ID]: { minutes: 5, plan: null } } } }, "#/dzis");
      ok(/Spacer/.test(await text(page, ".wy-options [aria-pressed=true]")), "domyślny cel");
      await page.click(".wy-options [aria-pressed=true]");
      ok(/Przystanki0 z 2/.test(await text(page, ".wy-card")) && /Sesje powtórek0 z 2/.test(await text(page, ".wy-card")), await text(page, ".wy-card"));
      await page.evaluate(function (ids) { ids.forEach(function (i) { ELM.szlakStore.recordQuiz(i, 4); }); ELM.motywacja.policzSesje(); ELM.motywacja.policzSesje(); ELM.app.renderAll(); }, LAND.slice(5, 7).map(function (s) { return s.id; }));
      ok(/Spacer ukończony/.test(await text(page, ".wy-card")), await text(page, ".wy-card"));
      const w = await read(page, "wyprawa");
      ok(w.cards.length === 1 && w.cards[0].stops[0] === LAND[5].id && w.current.done === NOW, JSON.stringify(w));
      await go(page, "#/paszport/pocztowki");
      await page.waitForFunction(function () { return document.querySelectorAll(".pc-lines li").length === 3; });
      const wait = page.waitForEvent("download");
      await page.click(".pc .btn");
      const file = await wait, png = fs.readFileSync(await file.path());
      ok(file.suggestedFilename() === "pocztowka-" + NOW + ".png" && png.readUInt32BE(16) === 1080 && png.readUInt32BE(20) === 1350, file.suggestedFilename());
      if (dir) fs.writeFileSync(path.join(dir, "pocztowka-tygodnia.png"), png);
      await end(page);
    });
    test("nieukończona wyprawa znika w poniedziałek bez komentarza", async function () {
      const page = await open({ [key("szlak")]: trail(UNIT, "2026-12-15"), elm_activity_v1: activity(range("2026-12-21", 7)), [key("wyprawa")]: { version: 1, current: { week: "2026-12-21", kind: "wyprawa", base: 5, stops: 6, sessions: 1, done: null }, cards: [] } }, "#/dzis", { day: "2026-12-28" });
      const t = await text(page, ".wy-card");
      ok(/Wyprawa na ten tydzień/.test(t) && !/nie udało|nieukończ/i.test(t), t);
      await end(page);
    });
    test("powrót po przerwie: jeden kafel, 5 pytań, potem zwykły plan; zaległe powtórki po 15 bez zmiany terminów", async function () {
      const page = await open({ [key("szlak")]: trail(UNIT, "2026-11-20"), elm_activity_v1: activity(range("2026-11-20", 8)) }, "#/dzis");
      ok(await page.$$eval(".today-stack > *", function (n) { return n.length; }) === 1 && /Dobrze Cię widzieć\./.test(await text(page)) && /Rozgrzewka: 5 pytań z tego, co już znasz\./.test(await text(page)), await text(page));
      const due = await page.evaluate(function () { // 40 zaległych kart z pierwszej talii
        const f = ELM.fiszki.internal, st = f.st(), d = f.allDecks()[0], t = Date.now() - 5 * 86400000;
        st.settings.enabledDecks = [d.id];
        for (let i = 1; i <= 40; i++) st.cards[d.id + "-" + String(i).padStart(3, "0")] = Object.assign(ELM.fiszkiHarmonogram ? ELM.fiszkiHarmonogram.newCard() : {}, { state: "review", due: t, interval: 5, ease: 2.5, reps: 3, lapses: 0 });
        f.saveState();
        return { due: ELM.reviews.breakdown().due.total, first: st.cards[d.id + "-001"].due === t };
      });
      ok(due.due === 15 && due.first, JSON.stringify(due));
      await page.click(".ps-back .btn-primary");
      await answerAll(page, 5, 4);
      await page.waitForSelector(".ps-result");
      await page.click(".ps-result .btn-primary");
      await page.waitForSelector(".day-card");
      ok(!(await page.$(".ps-back")), "kafel powrotu po rozgrzewce");
      ok(await page.evaluate(function () { return ELM.reviews.breakdown().due.total; }) === 15, "limit po rozgrzewce");
      await end(page);
    });
    test("powrót: „Pokaż cały plan” bez rozgrzewki", async function () {
      const page = await open({ [key("szlak")]: trail(UNIT, "2026-11-20"), elm_activity_v1: activity(range("2026-11-20", 8)) }, "#/dzis");
      await page.click(".ps-back .today-ready");
      await page.waitForSelector(".day-card");
      await end(page);
    });

    test("kapsuła: pisanie, zamknięcie do testu końcowego, drugi tekst i oba obok siebie; HTML zostaje tekstem", async function () {
      const page = await open({ [key("szlak")]: trail([UNIT[0]], "2026-12-20") }, "#/dzis");
      ok(/Napisz 3 zdania o swoim dniu\. Otworzysz kapsułę na końcu Polany\./.test(await text(page, ".ps-capsule")), "kafel");
      await page.click(".ps-capsule .btn-secondary");
      await page.waitForSelector("#kc-text");
      await page.click(".kc-form [type=submit]");
      ok(/Napisz choć jedno zdanie/.test(await text(page, ".kc-error")), "pusty tekst");
      const SAY = "I get up at 7. <img src=x onerror=alert(1)>\nI like tea.";
      await page.fill("#kc-text", SAY);
      await page.reload();
      await page.waitForSelector("#kc-text");
      ok(await page.inputValue("#kc-text") === SAY, "szkic zniknął po odświeżeniu");
      await page.click(".kc-form [type=submit]");
      await page.waitForFunction(function () { return /Kapsuła zamknięta/.test(document.getElementById("view").textContent); });
      ok(!/get up at 7/.test(await text(page)), "tekst widać przed czasem");
      await page.evaluate(function () { ELM.profileData.saveFinalResult("A1", { score: 18, total: 20, passed: true }); });
      await go(page, "#/dzis");
      ok(/czeka na otwarcie/.test(await text(page, ".ps-capsule")), "kafel po teście");
      await page.click(".ps-capsule .btn-secondary");
      await page.fill("#kc-text", "I usually get up at 7, but today I slept until 9.");
      await page.click(".kc-form [type=submit]");
      await page.waitForSelector(".kc-pair");
      ok(await page.$$eval(".kc-body", function (n) { return n.length; }) === 2 && !(await page.$(".kc-body img")) && (await text(page, ".kc-body")).trim() === SAY, "dwa teksty");
      await end(page);
    });
    test("kapsułę można pominąć i nie wraca", async function () {
      const page = await open({}, "#/dzis");
      await page.click(".ps-capsule .btn-link");
      await page.waitForFunction(function () { return !document.querySelector(".ps-capsule"); });
      await page.reload();
      await page.waitForSelector(".day-card");
      ok(!(await page.$(".ps-capsule")), "wróciła");
      await end(page);
    });
    test("dźwięk: domyślnie wyłączony, przełącznik w sesji i w menu profilu", async function () {
      const page = await open({ [key("szlak")]: trail([], NOW) }, "#/szlak/a1-01");
      await page.waitForSelector(".ses-sound");
      ok(await page.getAttribute(".ses-sound", "aria-pressed") === "false", "włączony od początku");
      await page.evaluate(function () { const O = AudioContext.prototype.createOscillator; window.tones = 0; AudioContext.prototype.createOscillator = function () { window.tones++; return O.apply(this, arguments); }; ELM.dzwiek.dobrze(); });
      ok(await page.evaluate("tones") === 0, "dźwięk mimo wyłączenia");
      await page.click(".ses-sound");
      ok(await page.getAttribute(".ses-sound", "aria-pressed") === "true" && await page.evaluate("tones") > 0 && (await read(page, "paszport")).sound, "nie włączył się");
      await go(page, "#/dzis");
      await page.click("#profile-btn");
      ok(await page.getAttribute("[data-switch=sound]", "aria-checked") === "true", "menu profilu");
      await page.click("[data-switch=sound]");
      ok(!(await read(page, "paszport")).sound, "menu nie wyłącza");
      await end(page);
    });
    test("stary eksport bez nowych części: import bez błędu i stemple jednorazowo; nowy eksport je zawiera, usunięcie profilu kasuje", async function () {
      const page = await open({ [key("szlak")]: trail(UNIT, "2026-11-10") }, "#/dzis");
      await page.waitForFunction(function () { return ELM.pliki.has("profil") && localStorage.getItem("elm.p_e2e.paszport"); });
      const file = await page.evaluate(function () {
        return new Promise(function (resolve) { ELM.store.downloadJSON = function (name, data) { resolve(JSON.parse(JSON.stringify(data))); }; ELM.dataMenu.exportAll(); });
      });
      ok(["paszport", "wyprawa", "kapsula"].every(function (k) { return file.data[k]; }) && file.data.paszport[ID].stamps["a1-u1"], Object.keys(file.data).join());
      ["paszport", "wyprawa", "kapsula"].forEach(function (k) { delete file.data[k]; });
      await end(page);
      const other = await open({ elm_profiles_v1: { version: 2, activeId: null, profiles: [] } }, "#/prywatnosc");
      other.evaluate(function (x) { ELM.dataMenu.importText(JSON.stringify(x)); }, file).catch(function () { });
      await other.click("dialog[open] button:has-text('Importuj i nadpisz')");
      await other.waitForFunction(function () { return /zaimportowane/.test((document.querySelector("dialog[open]") || document.body).textContent); });
      await other.waitForFunction(function (k) { return !!localStorage.getItem(k); }, key("paszport"));
      ok((await read(other, "paszport")).stamps["a1-u1"], "stemple po imporcie");
      await other.evaluate(function (id) { document.querySelectorAll("dialog[open]").forEach(function (d) { d.close(); }); ELM.paszportStore.removeProfile(id); }, ID);
      ok(await read(other, "paszport") === null, "zapis po usunięciu");
      await end(other);
    });

  // =====================================================================
  // TRZY SCENARIUSZE Z PODSTAWIONYM CZASEM
  // =====================================================================

  /** Dzień nauki: jeden przystanek i jedna sesja powtórek. Zwraca to, co uczeń widzi na Dziś (przed nauką i po niej). */
  async function day(page, when, study) {
    await page.context().clock.setFixedTime(new Date(when + "T12:00:00"));
    await page.goto("about:blank");
    await page.goto(server.url + "#/dzis");
    await page.waitForFunction(DRAWN);
    await page.waitForFunction(function () { return ELM.pliki.has("profil"); });
    const look = function () {
      const t = function (s) { const n = document.querySelector(s); return n ? n.textContent.replace(/\s+/g, " ").trim() : null; };
      const rec = JSON.parse(localStorage.getItem("elm.p_e2e.paszport") || "null");
      return { back: !!document.querySelector(".ps-back"), streak: t("#streak-title"), trip: t("#wy-title"), rest: document.querySelectorAll(".week-cell.is-rest").length, offer: t(".ps-plan strong"), stamps: rec ? Object.keys(rec.stamps).length : 0 };
    };
    const before = await page.evaluate(look);
    if (study) await page.evaluate(function () {
      const M = ELM.motywacja, cur = ELM.szlak.current();
      if (M.powrot()) { ELM.markActivity(); M.policzSesje(); return; } // rozgrzewka
      ELM.szlakStore.recordQuiz(cur.node.id, 4); ELM.markActivity(); M.sync(); M.policzSesje();
      const pick = document.querySelector(".wy-options [aria-pressed=true]");
      if (pick) pick.click();
      ELM.app.renderAll();
    });
    return { day: when, before: before, after: study ? await page.evaluate(look) : null };
  }
  const base = { elm_daily_v1: { version: 1, profiles: { [ID]: { minutes: 10, plan: null } } } };
  const log = function (list) { list.forEach(function (r) { const x = r.after || r.before; console.log("       " + r.day + " " + (r.before.back ? "[powrót] " : "") + x.streak + " · odpoczynek " + x.rest + " · stemple " + x.stamps + " · " + (x.trip || "bez wyprawy") + (r.before.offer ? " · " + r.before.offer : "")); }); };

  test("codzienna nauka przez 10 dni (pon. 7.12 – śr. 16.12)", async function () {
    const page = await open(base, "#/dzis", { day: "2026-12-07" }), out = [];
    for (const d of range("2026-12-07", 10)) out.push(await day(page, d, true));
    log(out);
    ok(/Seria · 10 dni/.test(out[9].after.streak) && out[9].after.stamps === 2, JSON.stringify(out[9]));
    ok(/Wycieczka ukończona/.test(out[3].after.trip) || /Wycieczka ukończona/.test(out[4].after.trip), "wyprawa tygodnia");
    ok(/Wyprawa na ten tydzień/.test(out[7].before.trip), "nowy tydzień, nowy wybór");
    ok(out.some(function (r) { return /Pierwsze zdania/.test(r.before.offer || ""); }), "pierwszy stempel zblakł w ciągu 10 dni");
    await end(page);
  });
  test("nauka co drugi dzień przez 2 tygodnie (pon. 7.12 – nd. 20.12)", async function () {
    const page = await open(base, "#/dzis", { day: "2026-12-07" }), out = [];
    const days = range("2026-12-07", 14);
    for (let i = 0; i < 14; i++) out.push(await day(page, days[i], i % 2 === 0));
    log(out);
    const streaks = out.filter(function (r) { return r.after; }).map(function (r) { return parseInt((/Seria · (\d+)/.exec(r.after.streak) || [0, 0])[1], 10); });
    // pn, śr, pt, nd: trzecia przerwa w tygodniu wypada w sobotę, więc niedziela zaczyna nową serię; tak samo so w drugim tygodniu
    ok(streaks.join() === "1,2,3,1,2,3,1", "serie: " + streaks);
    ok(out.every(function (r) { return !r.before.back; }) && out[13].before.stamps === 1, "dzień przerwy to nie powrót");
    await end(page);
  });
  test("powrót po 3 tygodniach: rozgrzewka zamiast pełnego planu, stemple zostają", async function () {
    const page = await open(base, "#/dzis", { day: "2026-11-30" }), out = [];
    for (const d of range("2026-11-30", 5)) out.push(await day(page, d, true));
    out.push(await day(page, "2026-12-26", true), await day(page, "2026-12-27", true));
    log(out);
    ok(out[5].before.back && out[5].before.stamps === 1 && !out[6].before.back, JSON.stringify(out[5]));
    ok(/Seria · 1 dzień/.test(out[6].before.streak) && /Pierwsze zdania/.test(out[6].before.offer || ""), JSON.stringify(out[6]));
    await end(page);
  });

  // =====================================================================
  // UKŁAD I ZRZUTY
  // =====================================================================

  const full = {
    [key("szlak")]: (function () { const s = trail(LAND, "2026-12-10"); Object.assign(s.stops, trail(lessons(A2.units).slice(0, 6), "2026-12-22").stops); return s; })(),
    [key("paszport")]: passport({ "a1-u1": stamp("2026-12-20", 1), "a1-u2": stamp("2026-12-20", 1), "a1-u3": stamp("2026-12-01"), "a1-u4": stamp("2026-12-19", 2), "a1-u5": stamp("2026-12-20"), "kraina-a1": stamp("2026-12-11"), "a2-u1": stamp("2026-12-22") }),
    [key("wyprawa")]: { version: 1, current: { week: "2026-12-21", kind: "wycieczka", base: 25, stops: 4, sessions: 2, done: null }, cards: [{ week: "2026-12-14", kind: "wycieczka", at: "2026-12-18", level: "A2", stops: lessons(A2.units).slice(0, 4).map(function (s) { return s.id; }) }] },
    [key("kapsula")]: { version: 1, lands: { A1: { start: { text: "I get up at 7. I drink coffee and go to work.\nIn the evening I watch films.", at: "2026-11-12" }, end: { text: "I usually get up at 7, but today I got up at 9.\nI had coffee with my sister and we talked about her new job. In the evening I am going to the cinema.", at: "2026-12-11" } }, A2: { start: { text: "Last weekend I was at home.", at: "2026-12-12" } } } },
    elm_leveltests_v1: passed("A1", "2026-12-11"), elm_activity_v1: activity(range("2026-11-28", 19).concat(["2026-12-19", "2026-12-21", "2026-12-23"])), elm_daily_v1: { version: 1, profiles: { [ID]: { minutes: 10, plan: null } } }
  };
  const back = Object.assign({}, full, { elm_activity_v1: activity(range("2026-11-10", 20)) });
  const write = { [key("szlak")]: trail([], NOW), elm_activity_v1: activity([NOW]) };
  const chooser = Object.assign({}, full, { [key("wyprawa")]: { version: 1, current: null, cards: [] } });
  const VIEWS = [["paszport", full, "#/paszport", ".ps-stamp svg"], ["pocztowki", full, "#/paszport/pocztowki", ".pc-lines li"], ["dzis", full, "#/dzis", ".wy-list"], ["dzis-wybor-wyprawy", chooser, "#/dzis", ".wy-options"],
    ["powrot", back, "#/dzis", ".ps-back svg"], ["kapsula-pisanie", write, "#/paszport/kapsula/a1", "#kc-text"], ["kapsula-zamknieta", full, "#/paszport/kapsula/a2", ".ps-lead"], ["kapsula-otwarta", full, "#/paszport/kapsula/a1", ".kc-pair"], ["szlak", full, "#/szlak", ".sz-layout"], ["dzis-nowy", write, "#/dzis", ".ps-capsule"]];
  [["375", { width: 375, height: 667 }], ["1280", { width: 1280, height: 860 }]].forEach(function (s) { [false, true].forEach(function (dark) {
    test("układ: bez przewijania w bok, cele dotyku od 44 px, " + s[0] + " px, " + (dark ? "ciemny" : "jasny"), async function () {
      const bad = [];
      for (const v of VIEWS) {
        const page = await open(v[1], v[2], { size: s[1], dark: dark });
        await page.waitForSelector(v[3], { state: "attached" });
        await page.waitForTimeout(dir ? 400 : 100); // zrzut czeka na sceny i fonty
        const m = await page.evaluate(function () {
          const small = Array.from(document.querySelectorAll(".ps-view .btn, .ps-view a, .wy-card button, .ps-capsule .btn, .ps-back button")).filter(function (n) { const r = n.getBoundingClientRect(); return r.height && r.height < 43.5 && !n.closest(".tool-eyebrow"); }).map(function (n) { return n.textContent + " " + Math.round(n.getBoundingClientRect().height); });
          return { side: document.documentElement.scrollWidth - innerWidth, small: small };
        });
        if (m.side > 0 || m.small.length) bad.push(v[0] + " " + JSON.stringify(m));
        if (dir) await page.screenshot({ path: path.join(dir, v[0] + "-" + s[0] + (dark ? "-ciemny" : "-jasny") + ".png"), fullPage: v[0] !== "szlak" });
        await end(page);
      }
      ok(!bad.length, bad.join("; "));
    });
  }); });

  console.log("\nPaszport, seria, wyprawa, powrót, kapsuła, dźwięk");
  await Promise.all([0, 1, 2, 3, 4, 5].map(async function () { for (let x = queue.shift(); x; x = queue.shift()) await run(x[0], x[1]); }));

  await browser.close();
  await server.close();
  console.log("\nE2E paszport: " + passedCount + " ok, " + failures.length + " błędów" + (failures.length ? " (" + failures.join("; ") + ")" : ""));
  process.exitCode = failures.length ? 1 : 0;
}

if (require.main === module) main().catch(function (e) { console.error(e); process.exit(1); });
