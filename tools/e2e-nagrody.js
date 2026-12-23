/* © 2026 Adam Bogacz. Wszelkie prawa zastrzeżone. */
/*
 * e2e-nagrody.js — ekrany nagród na końcu lekcji w krokach i po quizie przystanku (js/nagrody.js) w prawdziwej przeglądarce.
 *
 *   node tools/e2e-nagrody.js          (część npm run e2e)
 *   ZRZUTY=<folder> node tools/e2e-nagrody.js   zapisuje też zrzuty: 375 i 1280 px, oba motywy
 */
"use strict";

const fs = require("fs");
const path = require("path");
const T = require("./serwer-testowy.js");
const { PROFILE, DRAWN } = require("./e2e-wejscia.js");

global.window = global;
require("../szlak/szlak-dane.js");
const A1 = global.ELM.SZLAK.levels[0];
const lessons = function (units) { return units.reduce(function (a, u) { return a.concat(u.stops.filter(function (s) { return s.type === "lesson"; })); }, []); };
const UNIT = lessons(A1.units.slice(0, 1)), LAND = lessons(A1.units);

/** Stan Szlaku, w którym podane przystanki mają zaliczony quiz. */
function trail(stops) {
  const s = { version: 1, start: { level: "A1", source: "manual", at: "2026-12-01" }, stops: {}, reviews: {} };
  stops.forEach(function (x) { s.stops[x.id] = { done: true, via: "quiz", best: 4, at: "2026-12-01" }; });
  return JSON.stringify(s);
}

async function main() {
  const b = T.browserOrNull("E2E nagrody");
  if (!b) return;
  const server = await T.start();
  const browser = await b.chromium.launch({ executablePath: b.exe, headless: true });
  const dir = process.env.ZRZUTY;
  let passed = 0;
  const failures = [];
  async function test(name, fn) {
    try { await fn(); passed++; console.log("  ok  " + name); } catch (e) { failures.push(name); console.log("  BŁĄD " + name + "\n       " + e.message.split("\n").slice(0, 3).join(" ")); }
  }
  function ok(cond, msg) { if (!cond) throw new Error(msg); }

  /** Karta przeglądarki z profilem, który ma zaliczone podane przystanki. */
  async function open(done, hash, o) {
    const ctx = await browser.newContext({ viewport: o.size || { width: 1280, height: 860 }, serviceWorkers: "block", colorScheme: o.dark ? "dark" : "light", reducedMotion: o.reduce ? "reduce" : "no-preference", acceptDownloads: true });
    await ctx.addInitScript(function (x) {
      if (location.protocol === "about:" || localStorage.getItem("elm_profiles_v1")) return;
      localStorage.setItem("elm_profiles_v1", x.p);
      localStorage.setItem("elm.p_e2e.szlak", x.s);
    }, { p: PROFILE, s: trail(done) });
    const page = await ctx.newPage();
    page.setDefaultTimeout(10000);
    page.errs = [];
    page.on("pageerror", function (e) { page.errs.push(e.message); });
    page.on("console", function (m) { if (m.type() === "error") page.errs.push(m.text()); });
    await page.goto(server.url + hash);
    return page;
  }

  /** Odpowiedź na pytanie na ekranie. Opcje są w losowej kolejności, więc szukamy po pełnym tekście. */
  async function reply(page, good) {
    await page.waitForSelector(".ex-check");
    const it = await page.evaluate(function () { return ELM.exercises.currentItem(); });
    if (it.type !== "multiple-choice") throw new Error("nieobsługiwany typ zadania: " + it.type);
    await page.evaluate(function (x) {
      const r = Array.from(document.querySelectorAll(".ex-card input[type=radio]")).filter(function (n) { return n.closest("label").textContent.endsWith(x); });
      r.sort(function (a, b) { return a.closest("label").textContent.length - b.closest("label").textContent.length; })[0].click();
    }, it.options[good ? it.correct : (it.correct + 1) % it.options.length]);
    await page.click(".ex-check");
    await page.click(".ex-next");
    await page.waitForFunction(function () { return !document.querySelector(".ex-next"); });
  }

  /** Lekcja w krokach od wejścia do ekranu nagrody; `bad` błędów w liczonych pytaniach. o.step(page, nazwa): po każdym kroku. */
  async function lesson(done, id, o) {
    o = o || {};
    const page = await open(done, "#/szlak/" + id, o);
    let bad = o.bad || 0;
    for (let i = 0; i < 30; i++) {
      await page.waitForSelector(".lk-card, .ex-card");
      const name = await page.textContent(".lk-card.is-result, .lk-kicker, .ex-type");
      const end = await page.$(".lk-card.is-result");
      if (o.step) await o.step(page, end ? "koniec" : name);
      if (end) return page;
      if (await page.$(".lk-card")) { await page.click(".lk-dock .btn-primary"); continue; }
      const wrong = /Sprawdzam się/.test(name) && bad > 0;
      if (wrong) bad--;
      await reply(page, !wrong);
    }
    throw new Error("lekcja się nie kończy");
  }

  /** Quiz przystanku `id` rozwiązany z `bad` błędami, ekran wyniku. */
  async function quiz(done, id, o) {
    o = o || {};
    const page = await open(done, "#/szlak", o);
    await page.waitForFunction(DRAWN, null, { timeout: 15000 });
    await page.evaluate(function (i) { ELM.szlak.startQuiz(ELM.szlak.trailNow().nodes.find(function (n) { return n.id === i; })); }, id);
    for (let i = 0; i < 4; i++) await reply(page, i >= (o.bad || 0));
    await page.waitForSelector(".ex-result");
    return page;
  }
  const text = function (page, sel) { return page.textContent(sel); };
  async function end(page) { ok(!page.errs.length, "błędy: " + page.errs.slice(0, 3).join(" | ")); await page.context().close(); }

  console.log("\nNagrody na końcu lekcji w krokach");
  const LAST = UNIT[UNIT.length - 1].id;
  await Promise.all([
    test("przystanek: błąd w lekcji, wynik pierwszej próby, błędy pod nagrodą, „Dalej” otwiera następną lekcję", async function () {
      const page = await lesson([], "a1-01", { bad: 1 });
      const t = await text(page, ".ng-stop");
      ok(/Umiesz już: Hi! I'm Kasia\./.test(t) && /3 z 4 za pierwszym razem/.test(t) && /Na dziś wystarczy/.test(t), t);
      ok(/Do powtórzenia/.test(await text(page, ".ng ~ .lk-block")), "brak błędów pod nagrodą");
      await page.click(".ng-next");
      await page.waitForFunction(function () { return location.hash === "#/szlak/a1-02" && document.querySelector(".ex-card"); });
      await end(page);
    }),
    test("odcinek: stempel po ostatniej lekcji; odświeżenie pokazuje go jeszcze raz, a wynik jest zapisany raz", async function () {
      const page = await lesson(UNIT.slice(0, -1), LAST);
      await page.waitForSelector(".ng-unit.is-fresh .ng-stamp svg");
      ok(/5 z 5przystanków/.test(await text(page, ".ng-sum")) && /20 z 20dobrych odpowiedzi/.test(await text(page, ".ng-sum")), await text(page, ".ng-sum"));
      await page.reload();
      await page.waitForSelector(".ng-unit .ng-stamp svg");
      const saved = await page.evaluate(function (id) { return JSON.parse(localStorage.getItem("elm.p_e2e.szlak")).stops[id]; }, LAST);
      ok(saved.done && saved.best === 4, JSON.stringify(saved));
      await end(page);
      const again = await lesson(UNIT, UNIT[0].id);
      ok(await again.$(".ng-stop"), "stempel przyznany drugi raz");
      await end(again);
    }),
    test("kraina: okno na cały ekran, po Esc stempel odcinka; „Dalej” prowadzi do lekcji następnej krainy", async function () {
      const page = await lesson(LAND.slice(0, -1), LAND[LAND.length - 1].id);
      await page.waitForSelector("dialog.ng-land[open]");
      await page.keyboard.press("Escape");
      await page.waitForSelector(".lk-card > .ng-unit.is-fresh .ng-stamp svg");
      await page.click(".ng-next");
      await page.waitForFunction(function () { return /^#\/szlak\/a2-/.test(location.hash) && document.querySelector(".ex-card, .lk-card:not(.is-result)"); });
      await end(page);
    }),
    test("niezaliczona lekcja: bez nagrody, można spróbować jeszcze raz", async function () {
      const page = await lesson([], "a1-01", { bad: 2 });
      ok(!(await page.$(".ng")) && /Jeszcze nie tym razem/.test(await text(page, ".lk-card")) && /Spróbuj jeszcze raz/.test(await text(page, ".lk-dock")), "zły ekran");
      await end(page);
    })
  ]);

  console.log("\nNagrody po quizie przystanku");
  await Promise.all([
    test("przystanek: znak, zdanie, wynik, następny krok i wyjście", async function () {
      const page = await quiz([], "a1-01", { bad: 1 });
      ok(await page.$(".ng-stop.is-fresh .ng-mark"), "brak znaku szlaku");
      const t = await text(page, ".ng");
      ok(/Umiesz już: Hi! I'm Kasia\./.test(t) && /3 z 4 dobrych odpowiedzi/.test(t), t);
      ok(/Dalej: To be i have got4 minuty/.test(t) && /Na dziś wystarczy/.test(t), t);
      ok(/Do powtórzenia \(1\)/.test(await text(page, ".ng-details")), "brak błędów pod nagrodą");
      await page.waitForFunction(function () { return document.activeElement.classList.contains("ng-next"); }, null, { timeout: 3000 }); // fokus na „Dalej”
      await page.click(".ng .btn-link");
      await page.waitForFunction(function () { return location.hash === "#/dzis"; });
      await end(page);
    }),
    test("niezaliczony quiz: dotychczasowy ekran bez nagrody", async function () {
      const page = await quiz([], "a1-01", { bad: 2 });
      ok(!(await page.$(".ng")) && /Jeszcze nie/.test(await text(page, ".sz-result")), "nagroda za niezaliczony quiz");
      await end(page);
    }),
    test("odcinek: scena, stempel i podsumowanie; powtórzony quiz daje już tylko przystanek", async function () {
      const page = await quiz(UNIT.slice(0, -1), UNIT[UNIT.length - 1].id);
      const t = await text(page, ".ng-unit");
      ok(/Pierwsze zdania za Tobą/.test(t) && /5 z 5przystanków/.test(t) && /20 z 20dobrych odpowiedzi/.test(t), t);
      await page.waitForSelector(".ng-stamp svg");
      ok(!(await page.$("dialog.ng-land")), "okno krainy za sam odcinek");
      await end(page);
      const again = await quiz(UNIT, UNIT[0].id);
      ok(await again.$(".ng-stop"), "stempel przyznany drugi raz");
      await end(again);
    }),
    test("dotknięcie przeskakuje animację, a wynik jest zapisany przed nią", async function () {
      const page = await quiz(UNIT.slice(0, -1), UNIT[UNIT.length - 1].id);
      const saved = await page.evaluate(function (id) { return JSON.parse(localStorage.getItem("elm.p_e2e.szlak")).stops[id]; }, UNIT[UNIT.length - 1].id);
      ok(saved && saved.best === 4, "wynik niezapisany");
      await page.dispatchEvent(".ng", "pointerdown");
      ok(await page.evaluate(function () { return document.querySelector(".ng").getAnimations({ subtree: true }).filter(function (a) { return a instanceof CSSAnimation; }).length === 0; }), "animacja trwa po dotknięciu");
      await end(page);
    }),
    test("prefers-reduced-motion: od razu stan końcowy", async function () {
      const page = await quiz(LAND.slice(0, -1), LAND[LAND.length - 1].id, { reduce: true });
      await page.waitForSelector("dialog.ng-land[open]");
      ok(await page.evaluate(function () { return document.getAnimations().filter(function (a) { return a instanceof CSSAnimation && /^ng-/.test(a.animationName); }).length === 0; }), "ruch mimo reduced-motion");
      await end(page);
    }),
    test("kraina: okno do 3 s, pocztówka 1080 × 1350, potem stempel odcinka", async function () {
      const page = await quiz(LAND.slice(0, -1), LAND[LAND.length - 1].id);
      await page.waitForSelector("dialog.ng-land[open]");
      const ms = await page.evaluate(function () { return Math.max.apply(null, document.querySelector(".ng-land").getAnimations({ subtree: true }).map(function (a) { return a.effect.getComputedTiming().endTime; })); });
      ok(ms > 1000 && ms <= 3000, "czas animacji: " + ms);
      const t = await text(page, ".ng-land");
      ok(/Polana za Tobą/.test(t) && /Przed Tobą Las/.test(t) && /test końcowy A1/.test(t), t);
      const wait = page.waitForEvent("download");
      await page.click(".ng-land .btn-secondary");
      const file = await wait;
      ok(file.suggestedFilename() === "pocztowka-a1.png", file.suggestedFilename());
      const png = fs.readFileSync(await file.path());
      ok(png.readUInt32BE(16) === 1080 && png.readUInt32BE(20) === 1350, "zły rozmiar pocztówki");
      if (dir) fs.writeFileSync(path.join(dir, "pocztowka-a1.png"), png);
      await page.keyboard.press("Escape");
      await page.waitForSelector(".ng-unit.is-fresh .ng-stamp svg");
      ok(!(await page.$("dialog.ng-land")), "okno zostało po Esc");
      await end(page);
    }),
    test("„Wstecz” i „Dalej” zamykają okno krainy", async function () {
      const page = await quiz(LAND.slice(0, -1), LAND[LAND.length - 1].id);
      await page.waitForSelector("dialog.ng-land[open]");
      await page.goBack();
      await page.waitForFunction(function () { return !document.querySelector("dialog.ng-land"); });
      await end(page);
      const page2 = await quiz(LAND.slice(0, -1), LAND[LAND.length - 1].id);
      await page2.click(".ng-land .ng-next");
      await page2.waitForFunction(function () { return !document.querySelector("dialog.ng-land") && /^#\/szlak\/a2-/.test(location.hash); });
      await end(page2);
    })
  ]);

  const sizes = [["375", { width: 375, height: 667 }], ["1280", { width: 1280, height: 860 }]];
  const shots = [];
  sizes.forEach(function (s) { [false, true].forEach(function (dark) { [["przystanek", UNIT.slice(0, 2), "a1-03"], ["odcinek", UNIT.slice(0, -1), UNIT[UNIT.length - 1].id], ["kraina", LAND.slice(0, -1), LAND[LAND.length - 1].id]].forEach(function (c) { shots.push([s, dark, c], [s, dark, c, lesson]); }); }); });
  await test("bez przewijania w bok; na pierwszym ekranie widać „Dalej”, a przy odcinku też „Na dziś wystarczy” i całe podsumowanie (375 i 1280 px, oba motywy)", async function () {
    const bad = [];
    await Promise.all([0, 1, 2, 3].map(async function () {
      for (let x = shots.shift(); x; x = shots.shift()) {
        const name = (x[3] ? "lekcja-" : "") + x[2][0] + "-" + x[0][0] + (x[1] ? "-ciemny" : "-jasny");
        const page = await (x[3] || quiz)(x[2][1], x[2][2], { size: x[0][1], dark: x[1], reduce: true });
        await page.waitForSelector(x[2][0] === "kraina" ? "dialog.ng-land .kraina-scena svg" : x[2][0] === "odcinek" ? ".ng-stamp svg" : ".ng-known strong");
        await page.waitForTimeout(300);
        const m = await page.evaluate(function () {
          const r = (document.querySelector(".ng-land .ng-next") || document.querySelector(".ng-next")).getBoundingClientRect(), tab = document.getElementById("tabbar");
          const floor = document.querySelector(".ng-land") || !tab.offsetHeight ? innerHeight : tab.getBoundingClientRect().top;
          const sum = document.querySelector(".ng-land") ? null : document.querySelector(".ng-sum"), quit = document.querySelector(".ng-unit .ng-actions .btn-link");
          return { side: document.documentElement.scrollWidth - innerWidth, bottom: Math.round(sum && innerWidth < 768 ? quit.getBoundingClientRect().bottom : r.bottom), floor: Math.round(floor),
            covered: sum ? Math.round(sum.getBoundingClientRect().bottom - r.top) : 0 };
        });
        if (m.side > 0 || m.bottom > m.floor || m.covered > 0) bad.push(name + " " + JSON.stringify(m));
        if (dir) await page.screenshot({ path: path.join(dir, name + ".png") });
        await end(page);
      }
    }));
    ok(!bad.length, bad.join("; "));
  });

  await browser.close();
  await server.close();
  console.log("\nE2E nagrody: " + passed + " ok, " + failures.length + " błędów" + (failures.length ? " (" + failures.join("; ") + ")" : ""));
  process.exitCode = failures.length ? 1 : 0;
}

if (require.main === module) main().catch(function (e) { console.error(e); process.exit(1); });
