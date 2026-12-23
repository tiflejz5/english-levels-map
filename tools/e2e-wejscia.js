/*
 * e2e-wejscia.js — wejście bezpośrednio na każdy typ adresu z pustą pamięcią podręczną (js/trasy.js: adres → pliki).
 *
 *   node tools/e2e-wejscia.js          (część npm run e2e)
 *
 * Każdy adres otwieramy w nowym kontekście przeglądarki, z profilem i bez. Pliki dochodzą z losowym opóźnieniem,
 * więc moduł, który przy wczytaniu wymaga innego modułu z grup na żądanie, da błąd. Na końcu: szkielet, błąd
 * wczytania z „Spróbuj ponownie” i szybkie przejście na inny adres w trakcie wczytywania.
 */
"use strict";

const { browserOrNull, start } = require("./serwer-testowy.js");

// [adres, tekst, który musi być w treści z profilem, tekst bez profilu (brak = ten sam)]
const WELCOME = "Ta strona potrzebuje profilu";
const ADRESY = [
  ["", "Wróć do nauki", "Angielski krok po kroku"],
  ["#/start", "Następny przystanek na Polanie", "Krok 1 z 4"],
  ["#/dzis", "Następny przystanek na Polanie", WELCOME],
  ["#/szlak", "Szlak", WELCOME],
  ["#/a1", "Polana"],
  ["#/a1/czasy-present-simple", "Present Simple"],
  ["#/c2/sciaga", "C2"],
  ["#/a1/nie-ma-takiej", ""],
  ["#/a2/test", "A2"],
  ["#/test-poziomu", "Szybki test poziomu", WELCOME],
  ["#/powtorki", "Fiszki i błędy", WELCOME],
  ["#/powtorki/moje-bledy", "Moje błędy", WELCOME],
  ["#/powtorki/talie", "Talie", WELCOME],
  ["#/powtorki/talie/tematy", "Tematy", WELCOME],
  ["#/powtorki/talie/import", "Import", WELCOME],
  ["#/powtorki/sesja", "", WELCOME],
  ["#/powtorki/moje-slowa", "Moje słowa", WELCOME],
  ["#/paszport", "Paszport wędrowca", WELCOME],
  ["#/paszport/pocztowki", "Pierwszą pocztówkę", WELCOME],
  ["#/paszport/kapsula/a1", "Kapsuła czasu", WELCOME],
  ["#/fiszki", "Talie", WELCOME],
  ["#/bledy", "Moje błędy", WELCOME],
  ["#/cwiczenia", "Centrum ćwiczeń"],
  ["#/cwiczenia/mieszane", "Centrum ćwiczeń"],
  ["#/cwiczenia/zestaw/a1-present-simple", ""],
  ["#/cwiczenia/slabe", ""],
  ["#/laboratorium-czasow", "Lab"],
  ["#/laboratorium-czasow/present-simple", "Present Simple"],
  ["#/laboratorium-czasow/porownaj", ""],
  ["#/statystyki", "Statystyki", WELCOME],
  ["#/notatki", "notatki", WELCOME],
  ["#/pisanie", "Pisanie"],
  ["#/pisanie/zwroty", "Zwroty"],
  ["#/zadanie", "Zadania od nauczyciela"],
  ["#/zadanie/Z1.uszkodzony", "Nie można otworzyć zadania"],
  ["#/nauczyciel", "Szukaj materiałów"],
  ["#/nauczyciel/wyniki", "Wklej wiadomości od uczniów"],
  ["#/lekcja/Z1.uszkodzony", "Nie można otworzyć lekcji"],
  ["#/prywatnosc", "Polityka prywatności"],
  ["#/prawa-autorskie", "Prawa autorskie"],
  ["#/certyfikat-c1", "C1"],
  ["#/certyfikat-c1/cwiczenia", "Ćwiczenia"],
  ["#/certyfikat-c1/trening-pisanie", "słów"],
  ["#/certyfikat-c1/trening-speaking", "Speaking"],
  ["#/egzamin-osmoklasisty", ""],
  ["#/zupelnie/nieznany", ""]
];

const PROFILE = JSON.stringify({ version: 2, activeId: "p_e2e", profiles: [{ id: "p_e2e", name: "Test Claude", progress: {} }] });
const DRAWN = function () {
  const v = document.getElementById("view");
  return v && v.firstElementChild && !v.querySelector(".view-loading, [data-home-intro]") && !v.hasAttribute("aria-busy");
};

module.exports = { ADRESY: ADRESY, PROFILE: PROFILE, DRAWN: DRAWN };

async function main() {
  const b = browserOrNull("E2E wejścia");
  if (!b) return;
  // Losowe opóźnienie plików JS: kolejność wczytania modułów na żądanie jest za każdym razem inna
  const server = await start({ delay: function (rel) { return /\.js$/.test(rel) ? Math.random() * 60 : 0; } });
  const browser = await b.chromium.launch({ executablePath: b.exe, headless: true });
  let passed = 0;
  const failures = [];
  async function test(name, fn) {
    try { await fn(); passed++; console.log("  ok  " + name); } catch (e) { failures.push(name); console.log("  BŁĄD " + name + "\n       " + e.message.split("\n")[0]); }
  }
  function ok(cond, msg) { if (!cond) throw new Error(msg); }

  /** Nowy kontekst = pusta pamięć podręczna. */
  async function open(hash, profile, before) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block" });
    if (profile) await ctx.addInitScript(function (p) { if (location.protocol !== "about:" && !localStorage.getItem("elm_profiles_v1")) localStorage.setItem("elm_profiles_v1", p); }, PROFILE);
    const page = await ctx.newPage();
    page.errs = [];
    page.on("pageerror", function (e) { page.errs.push(e.message); });
    page.on("console", function (m) { if (m.type() === "error") page.errs.push(m.text()); });
    if (before) await before(page);
    await page.goto(server.url + hash);
    return page;
  }

  console.log("\nWejście bezpośrednio na adres (pusta pamięć podręczna, pliki w losowej kolejności)");
  const jobs = [];
  ADRESY.forEach(function (a) { [true, false].forEach(function (p) { jobs.push([a, p]); }); });
  await Promise.all([0, 1, 2, 3, 4, 5, 6, 7].map(async function () {
    for (let j = jobs.shift(); j; j = jobs.shift()) {
      const a = j[0], profile = j[1];
      await test((a[0] || "#/") + (profile ? "" : " (bez profilu)"), async function () {
        const page = await open(a[0], profile,);
        try {
          await page.waitForFunction(DRAWN, null, { timeout: 15000 });
          await page.waitForTimeout(400); // elementy spoza pierwszego ekranu i moduły doczytywane po starcie
          const s = await page.evaluate(function () {
            const v = document.getElementById("view");
            return { text: v.textContent, bad: !!v.querySelector(".error-screen, .view-error") };
          });
          ok(!page.errs.length, "błędy: " + page.errs.slice(0, 3).join(" | "));
          ok(!s.bad, "ekran błędu: " + s.text.slice(0, 200));
          const want = profile || a[2] === undefined ? a[1] : a[2];
          ok(s.text.indexOf(want) !== -1, "brak tekstu „" + want + "”, jest: " + s.text.slice(0, 120));
        } finally { await page.context().close(); }
      });
    }
  }));

  console.log("\nWczytywanie widoku na żądanie");
  await test("szkielet dopiero po 150 ms, potem treść", async function () {
    let hold = true;
    const page = await open("", false, function (p) {
      return p.route(/js\/legal\.js/, async function (r) { while (hold) await new Promise(function (f) { setTimeout(f, 20); }); await r.continue(); });
    });
    await page.waitForFunction(DRAWN);
    const early = await page.evaluate(function () {
      location.hash = "#/prywatnosc";
      return new Promise(function (r) { setTimeout(function () { r(!!document.querySelector(".view-loading")); }, 80); });
    });
    ok(!early, "szkielet za wcześnie");
    await page.waitForSelector(".view-loading .is-skeleton", { timeout: 2000 });
    hold = false;
    await page.waitForFunction(DRAWN);
    ok((await page.textContent("#view h1")).indexOf("Polityka prywatności") === 0, "zła treść po wczytaniu");
    await page.context().close();
  });
  await test("plik się nie wczytał: komunikat i „Spróbuj ponownie” działa", async function () {
    let broken = true;
    const page = await open("", false, function (p) { return p.route(/js\/legal\.js/, function (r) { return broken ? r.abort() : r.continue(); }); });
    await page.waitForFunction(DRAWN);
    await page.evaluate(function () { location.hash = "#/prywatnosc"; });
    await page.waitForSelector(".view-error");
    broken = false;
    await page.click(".view-error button");
    await page.waitForFunction(function () { const h = document.querySelector("#view h1"); return h && h.textContent.indexOf("Polityka prywatności") === 0; }, null, { timeout: 5000 });
    await page.context().close();
  });
  await test("zmiana adresu w trakcie wczytywania: zostaje ostatni widok", async function () {
    const page = await open("", false, function (p) { return p.route(/js\/legal\.js/, async function (r) { await new Promise(function (f) { setTimeout(f, 600); }); await r.continue(); }); });
    await page.waitForFunction(DRAWN);
    await page.evaluate(function () { location.hash = "#/prywatnosc"; });
    await page.waitForTimeout(100);
    await page.evaluate(function () { location.hash = "#/a2"; });
    await page.waitForTimeout(1000);
    ok(/^Las/.test(await page.textContent("#view h1")), "spóźniony widok nadpisał treść");
    await page.context().close();
  });

  await test("przejście rusza dopiero po wczytaniu modułu widoku i od razu pokazuje jego treść", async function () {
    let hold = true;
    const page = await open("", true, async function (p) {
      await p.addInitScript(function () {
        window.vt = [];
        const real = Document.prototype.startViewTransition;
        Document.prototype.startViewTransition = function (fn) {
          const x = { module: !!(window.ELM && ELM.legal), h1: "" };
          window.vt.push(x);
          return real.call(this, function () { fn(); x.h1 = (document.querySelector("#view h1") || {}).textContent || ""; });
        };
      });
      await p.route(/js\/legal\.js/, async function (r) { while (hold) await new Promise(function (f) { setTimeout(f, 20); }); await r.continue(); });
    });
    await page.waitForFunction(DRAWN);
    await page.evaluate(function () { location.hash = "#/prywatnosc"; });
    await page.waitForSelector(".view-loading");
    ok(await page.evaluate(function () { return window.vt.length; }) === 0, "przejście ruszyło przed wczytaniem modułu");
    hold = false;
    await page.waitForFunction(function () { return window.vt.length && window.vt[0].h1; }, null, { timeout: 5000 });
    const vt = await page.evaluate(function () { return window.vt; });
    ok(vt.length === 1 && vt[0].module && vt[0].h1.indexOf("Polityka prywatności") === 0, JSON.stringify(vt));
    ok(!page.errs.length, "błędy: " + page.errs[0]);
    await page.context().close();
  });

  await test("wyprzedzanie: po starcie bieżąca kraina i silnik, po najechaniu pliki linku; z saveData nic", async function () {
    const loaded = function (page, f) { return page.evaluate(function (x) { return !!document.querySelector('script[src^="' + x + '"]'); }, f); };
    const page = await open("", false);
    await page.waitForSelector('script[src^="js/exercise-engine.js"]', { state: "attached", timeout: 8000 });
    ok(await loaded(page, "niezbednik/tresci/a1.js"), "brak treści bieżącej krainy");
    ok(!(await loaded(page, "js/tense-lab.js")), "Lab wczytany bez potrzeby");
    await page.hover("#tools-nav a[href='#/laboratorium-czasow']");
    await page.waitForSelector('script[src^="js/tense-lab.js"]', { state: "attached", timeout: 2000 });
    await page.context().close();
    const save = await open("", false, function (p) { return p.addInitScript(function () { Object.defineProperty(navigator, "connection", { value: { saveData: true, effectiveType: "4g" } }); }); });
    await save.waitForFunction(DRAWN);
    await save.waitForTimeout(2500);
    ok(!(await loaded(save, "js/exercise-engine.js")), "silnik wczytany mimo saveData");
    await save.context().close();
  });

  await test("eksport zawiera fiszki, choć ich moduł nie był jeszcze wczytany", async function () {
    const page = await open("#/prywatnosc", true, function (p) {
      return p.addInitScript(function () {
        Object.defineProperty(navigator, "connection", { value: { saveData: true, effectiveType: "4g" } });
      });
    });
    await page.waitForFunction(DRAWN);
    const r = await page.evaluate(async function () {
      await ELM.pliki.need("profil");
      ELM.fiszkiStore.data(); // zakłada zapis fiszek profilu
      ELM.fiszkiStore.save();
      return Object.keys(localStorage).filter(function (k) { return /\.fiszki$/.test(k); });
    });
    ok(r.length === 1, "zapisy fiszek na starcie: " + r.join(", "));
    await page.route(/js\/fiszki-store\.js/, async function (x) { await new Promise(function (f) { setTimeout(f, 300); }); await x.continue(); });
    await page.goto("about:blank");
    await page.goto(server.url + "#/prywatnosc");
    await page.waitForFunction(DRAWN);
    const out = await page.evaluate(async function () {
      const early = !ELM.fiszkiStore; // moduł jeszcze się nie wczytał
      let file = null;
      ELM.store.downloadJSON = function (name, data) { file = data; };
      await ELM.dataMenu.exportAll();
      return { early: early, fiszki: Object.keys((file && file.data.fiszki && file.data.fiszki.profiles) || (file && file.data.fiszki) || {}) };
    });
    ok(out.early, "moduł fiszek wczytany za wcześnie, test nic nie sprawdza");
    ok(JSON.stringify(out.fiszki).indexOf("p_e2e") !== -1, "eksport bez fiszek: " + JSON.stringify(out.fiszki));
    await page.context().close();
  });

  await browser.close();
  await server.close();
  console.log("\nE2E wejścia: " + passed + " ok, " + failures.length + " błędów" + (failures.length ? " (" + failures.join("; ") + ")" : ""));
  process.exitCode = failures.length ? 1 : 0;
}

if (require.main === module) main().catch(function (e) { console.error(e); process.exit(1); });
