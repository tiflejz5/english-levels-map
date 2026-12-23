/*
 * e2e-pierwsze.js — strona główna, pierwsze uruchomienie (#/start) i cel dzienny na Dziś.
 *
 *   node tools/e2e-pierwsze.js         (część npm run e2e)
 *   node tools/e2e-pierwsze.js --tylko=<fragment nazwy>
 *
 * Nowy gość, pominięcie wszystkiego, powrót starego profilu, odhaczanie planu dnia, stary plik importu.
 */
"use strict";

const { browserOrNull, start } = require("./serwer-testowy.js");


const ONLY = (process.argv.find(function (a) { return /^--tylko=/.test(a); }) || "").slice(8);

async function main() {
  const b = browserOrNull("E2E pierwsze uruchomienie");
  if (!b) return;
  const server = await start({});
  const browser = await b.chromium.launch({ executablePath: b.exe, headless: true });
  let passed = 0;
  const failures = [];
  const jobs = [];
  /** Testy są niezależne (każdy ma własny kontekst), więc idą w trzech kolejkach naraz. --tylko=<fragment nazwy> wybiera część. */
  function test(name, fn) { if (name.indexOf(ONLY) !== -1) jobs.push([name, fn]); }
  async function run(name, fn) {
    try { await fn(); passed++; console.log("  ok  " + name); } catch (e) { failures.push(name); console.log("  BŁĄD " + name + "\n       " + e.message.split("\n").slice(0, 3).join(" | ")); }
  }
  function ok(cond, msg) { if (!cond) throw new Error(msg); }

  async function open(hash, storage, size, scheme) {
    const ctx = await browser.newContext({ viewport: size || { width: 1280, height: 800 }, colorScheme: scheme || "light", serviceWorkers: "block", reducedMotion: "reduce" });
    if (storage) await ctx.addInitScript(function (s) {
      if (localStorage.getItem("e2e_seeded")) return;
      localStorage.setItem("e2e_seeded", "1");
      Object.keys(s).forEach(function (k) { localStorage.setItem(k, JSON.stringify(s[k])); });
    }, storage);
    const page = await ctx.newPage();
    page.setDefaultTimeout(10000);
    page.errs = [];
    page.on("pageerror", function (e) { page.errs.push(e.message); });
    page.on("console", function (m) { if (m.type() === "error") page.errs.push(m.text()); });
    await page.goto(server.url + hash);
    return page;
  }
  async function close(page) { ok(!page.errs.length, "błędy JS: " + page.errs.join(" | ")); await page.context().close(); }
  const text = function (page, sel) { return page.innerText(sel || "#view").then(function (t) { return t.replace(/\s+/g, " "); }); };
  const hash = function (page) { return page.evaluate(function () { return location.hash; }); };
  const stored = function (page, key) { return page.evaluate(function (k) { return JSON.parse(localStorage.getItem(k)); }, key); };
  const profiles = async function (page) { const p = await stored(page, "elm_profiles_v1"); return p ? p.profiles : []; };
  const pick = function (page, label) { return page.click(".option-btn:has(strong:text-is('" + label + "'))"); };

  /** Odpowiada w quizie na wszystkie pytania poprawnie. */
  async function solve(page, n) {
    for (let i = 0; i < n; i++) {
      await page.waitForSelector(".ex-card .ex-option:not([disabled])");
      const idx = await page.evaluate(function () { // kolejność na ekranie jest losowa
        const it = ELM.exercises.currentItem();
        return [].slice.call(document.querySelectorAll(".ex-card .ex-option")).findIndex(function (n) { return n.innerText.replace(/\s+/g, " ").trim().replace(/^\d /, "") === it.options[it.correct].trim(); });
      });
      await page.locator(".ex-card .ex-option").nth(idx).click();
      await page.click(".ex-check");
      await page.click(".ex-next");
      await page.waitForTimeout(150);
    }
  }

  function oldProfile() {
    return {
      elm_profiles_v1: { version: 2, activeId: "p_old", profiles: [{ id: "p_old", name: "Stary Profil", progress: { e_a1_f01: true } }] },
      elm_activity_v1: { version: 1, profiles: { p_old: { days: ["2026-01-03", "2026-01-04", "2026-01-05"], lastPage: null } } },
      "elm.p_old.szlak": { version: 1, start: { level: "A1", source: "manual", at: "2026-01-03T10:00:00.000Z" }, stops: { "a1-01": { done: true, via: "quiz", best: 4, at: "2026-01-03T10:00:00.000Z" } }, reviews: {} }
    };
  }

  // --- Nowy gość ---
  test("strona główna: obietnica, dwa przyciski, mapa, egzaminy, nauczyciele; liczby z danych", async function () {
    const page = await open("");
    await page.waitForSelector(".try-card");
    const t = await text(page);
    ["Angielski krok po kroku", "Zacznij naukę", "Sprawdź swój poziom", "Spróbuj od razu", "Sześć krain", "Egzaminy", "Dla nauczycieli"].forEach(function (x) { ok(t.indexOf(x) !== -1, "brak: " + x); });
    const n = await page.evaluate(function () { return ELM.LICZBY; });
    ok(t.indexOf(n.lekcje + " lekcj") !== -1 && t.indexOf(n.fiszki + " fisz") !== -1, "liczby inne niż w danych");
    ok(await page.locator("#view .btn-primary").count() === 1, "więcej niż jeden główny przycisk");
    ok(await page.locator("#view h1").count() === 1, "h1");
    await page.click(".home-teachers a:has-text('Utwórz zadanie dla klasy')");
    await page.waitForFunction(function () { return location.hash === "#/nauczyciel" && document.querySelector("#view h1") && !document.querySelector(".home-teachers"); });
    await close(page);
  });
  test("przykładowe zadania działają bez profilu i niczego nie zapisują", async function () {
    const page = await open("");
    await page.click(".try-option >> nth=0");
    await page.waitForSelector(".try-option.is-correct");
    ok((await text(page, ".try-result")).length > 20, "brak wyjaśnienia");
    await page.click(".try-result button");
    await page.click(".try-option >> nth=1");
    await page.click(".try-result button");
    await page.click(".try-option >> nth=1");
    ok(await page.getAttribute(".try-result a", "href") === "#/start", "na końcu brak przejścia do nauki");
    ok((await profiles(page)).length === 0, "powstał profil");
    ok(await page.evaluate(function () { return localStorage.getItem("elm_attempts_v1"); }) === null, "zapisane podejście");
    await close(page);
  });
  test("Zacznij naukę → 4 kroki → pierwsza odpowiedź; egzamin przypięty z datą, talie A2, plan dnia", async function () {
    const page = await open("");
    const t0 = Date.now();
    await page.click("#view .btn-primary");
    await page.fill("#start-name", "Ola");
    await page.keyboard.press("Enter");
    await pick(page, "Do egzaminu");
    await pick(page, "Egzamin ósmoklasisty");
    await page.waitForSelector("#start-date");
    const date = await page.inputValue("#start-date");
    ok(/^\d{4}-\d\d-\d\d$/.test(date), "brak podpowiedzianej daty: " + date);
    await page.click(".start-date .btn-primary");
    await pick(page, "A2");
    await pick(page, "10 min");
    await page.waitForSelector(".ex-card .ex-option");
    await page.click(".ex-card .ex-option >> nth=0");
    await page.click(".ex-check");
    await page.waitForSelector(".ex-next");
    const ms = Date.now() - t0;
    console.log("       od „Zacznij naukę” do sprawdzonej odpowiedzi: " + ms + " ms pracy strony, 9 kliknięć i imię");
    ok(ms < 15000, "strona zabrała " + ms + " ms z 60 s"); // reszta minuty zostaje na czytanie i wybór
    const p = (await profiles(page))[0];
    ok(p.name === "Ola", "nazwa " + p.name);
    ok((await stored(page, "elm." + p.id + ".szlak")).start.level === "A2", "punkt startu");
    const daily = (await stored(page, "elm_daily_v1")).profiles[p.id];
    ok(daily.goal === "egzamin" && daily.minutes === 10 && daily.plan.goals.reviews === 8, JSON.stringify(daily));
    const ex = (await stored(page, "elm_exams_v1")).profiles[p.id];
    ok(ex.my["egzamin-osmoklasisty"] === "pinned" && ex.exams["egzamin-osmoklasisty"].examDate === date, "egzamin: " + JSON.stringify(ex.my));
    const decks = await page.evaluate(function () { return ELM.fiszkiStore.data().settings.enabledDecks; });
    ok(decks.length > 0, "brak talii startowych");
    await page.goto(server.url + "#/dzis");
    await page.waitForSelector(".day-card");
    ok(/Egzamin ósmoklasisty/.test(await text(page)), "egzaminu nie ma na Dziś");
    await close(page);
  });
  test("każdy poziom od razu daje zadanie do rozwiązania", async function () {
    for (const level of ["A1", "B1", "B2", "C1", "C2"]) {
      const page = await open("#/start");
      await page.click(".start-skip");
      await page.click(".start-skip");
      await pick(page, level);
      await pick(page, "5 min");
      await page.waitForFunction(function () { return !!document.querySelector(".ex-card .ex-option, .lk-card, .ex-intro, .fc-card, .fc-session") || /zestaw/.test(location.hash); });
      const h = await hash(page);
      ok(/^#\/(szlak\/[abc][12]-\d|cwiczenia\/(sesja|zestaw\/)|powtorki\/sesja)/.test(h), level + ": " + h);
      await page.waitForTimeout(400);
      ok(await page.locator("#view button:not([disabled])").count() > 0 && !/Nie udało|już się skończyła/.test(await text(page)), level + ": brak zadania");
      await close(page);
    }
  });
  test("poziom nieznany: po kreatorze test, po teście pierwsza lekcja", async function () {
    const page = await open("#/start");
    await page.fill("#start-name", "Ola");
    await page.keyboard.press("Enter");
    await pick(page, "Dla siebie");
    await pick(page, "Nie wiem, sprawdź mnie");
    await pick(page, "15 min");
    await page.waitForFunction(function () { return location.hash === "#/test-poziomu"; });
    await page.click("#view .btn-primary");
    for (let i = 0; i < 12; i++) { await page.click(".lt-option >> nth=0"); await page.click(".lt-next"); }
    await page.click("button:has-text('Zacznij pierwszą lekcję')");
    await page.waitForFunction(function () { return /^#\/szlak\/[abc][12]-\d/.test(location.hash) && document.querySelector(".ex-card, .lk-card"); });
    await close(page);
  });
  test("Wstecz pamięta wybory, zła nazwa ma komunikat, wyjście w połowie nic nie zapisuje", async function () {
    const page = await open("#/start");
    await page.fill("#start-name", "x".repeat(40));
    await page.click(".start-form .btn-primary");
    ok((await text(page, "#start-error")).length > 5, "brak komunikatu");
    await page.fill("#start-name", "Ola");
    await page.click(".start-form .btn-primary");
    await pick(page, "Do szkoły");
    await page.click("button:has-text('Wstecz')");
    ok(await page.getAttribute(".option-btn:has-text('Do szkoły')", "aria-pressed") === "true", "wybór przepadł");
    await page.click("button:has-text('Wstecz')");
    ok(await page.inputValue("#start-name") === "Ola", "imię przepadło");
    await page.evaluate(function () { location.hash = "#/"; });
    await page.waitForSelector(".try-card");
    ok((await profiles(page)).length === 0, "profil mimo wyjścia");
    await close(page);
  });

  // --- Pominięcie wszystkiego ---
  test("„Pomiń wszystko”: działający profil, start od A1, od razu pierwsza lekcja, plan domyślny", async function () {
    const page = await open("#/start");
    await page.click(".start-skip-all");
    await page.waitForSelector(".ex-card .ex-option");
    const p = (await profiles(page))[0];
    ok(p.name === "Mój profil", p.name);
    ok((await stored(page, "elm." + p.id + ".szlak")).start.level === "A1", "start");
    const daily = (await stored(page, "elm_daily_v1")).profiles[p.id];
    ok(daily.minutes === 10 && !("goal" in daily), JSON.stringify(daily));
    await close(page);
  });
  test("pominięcie kroków po kolei daje to samo; powrót na #/start prowadzi na Dziś", async function () {
    const page = await open("#/start");
    for (let i = 1; i <= 4; i++) { await page.waitForSelector(".start-count:has-text('Krok " + i + " z 4')"); await page.click(".start-skip"); }
    await page.waitForSelector(".ex-card .ex-option");
    await page.goBack();
    await page.waitForFunction(function () { return location.hash === "#/dzis" && document.querySelector(".day-card"); });
    ok((await profiles(page)).length === 1, "liczba profili");
    await close(page);
  });

  // --- Powrót starego profilu ---
  test("#/ zaczyna się od „Wróć do nauki” z następnym krokiem, bez treści dla gościa i bez kreatora", async function () {
    const page = await open("", oldProfile());
    await page.waitForSelector(".home-back");
    const t = await text(page);
    ok(/Wróć do nauki/.test(t) && /To be i have got/.test(t), "następny krok: " + t.slice(0, 200));
    ok(!/Zacznij naukę|Spróbuj od razu/.test(t), "treści dla gościa");
    await page.click(".home-back .btn-primary");
    await page.waitForFunction(function () { return /^#\/szlak\/a1-\d+$/.test(location.hash) && document.querySelector(".ex-card"); });
    await page.goto(server.url + "#/start");
    await page.waitForFunction(function () { return location.hash === "#/dzis"; });
    await close(page);
  });
  /** Po długiej przerwie „Dziś” pokazuje najpierw sam kafel powrotu (spec v11 17, sekcja 7). */
  async function showPlan(page) { await page.click(".ps-back .today-ready"); await page.waitForSelector(".day-card"); }

  test("Dziś: propozycja celu zamiast kreatora, przerwa w serii bez zera; dane starego profilu bez zmian", async function () {
    const page = await open("#/dzis", oldProfile());
    await showPlan(page);
    await page.waitForSelector(".day-card.is-goal");
    const t = await text(page);
    ok(/Razem 3 dni na szlaku/.test(t) && !/Seria · 0/.test(t), "seria po przerwie: " + t.slice(0, 600));
    ok(await stored(page, "elm_daily_v1") === null, "zapis bez decyzji ucznia");
    await page.click(".day-minutes .option-btn:has-text('10 min')");
    await page.waitForSelector(".day-tasks");
    ok(await page.locator(".day-task").count() === 3, "plan: " + await text(page, ".day-card"));
    ok(await page.locator("#view .btn-primary").count() === 1, "więcej niż jeden główny przycisk");
    ok((await profiles(page))[0].progress.e_a1_f01 === true, "postęp");
    await page.click(".day-change");
    await page.click(".day-minutes .option-btn:has-text('20 min')");
    ok(/2 przystanki/.test(await text(page, ".day-card")), "zmiana celu: " + await text(page, ".day-card"));
    await close(page);
  });
  test("stary plik eksportu (bez celu dziennego) wczytuje się i zostawia cel z tej przeglądarki; reset czyści", async function () {
    const page = await open("#/dzis", oldProfile());
    await showPlan(page);
    await page.click(".day-minutes .option-btn:has-text('10 min')");
    const res = await page.evaluate(function () {
      const file = JSON.parse(JSON.stringify(ELM.profileData.exportData()));
      const had = !!file.daily.profiles.p_old;
      delete file.daily;
      ELM.profileData.applyImport(ELM.profileData.parseImport(file), ["p_old"]);
      const kept = ELM.profileData.daily().minutes;
      ELM.profileData.clearAll();
      return [had, kept, localStorage.getItem("elm_daily_v1")];
    });
    ok(res[0] && res[1] === 10 && res[2] === null, JSON.stringify(res));
    await close(page);
  });

  // --- Plan dnia ---
  test("odhaczanie w trakcie: przystanek i powtórki → „Na dziś wystarczy”, także po odświeżeniu", async function () {
    const page = await open("#/start");
    await page.click(".start-skip"); await page.click(".start-skip");
    await pick(page, "A1");
    await pick(page, "5 min");
    // Lekcja w krokach do ekranu wyniku: pytania dobrze, karty przyciskiem na dole
    for (let i = 0; i < 25 && !(await page.locator(".lk-card.is-result").count()); i++) {
      await page.waitForSelector(".lk-card, .ex-card");
      if (await page.locator(".lk-card").count()) { await page.click(".lk-dock .btn-primary"); await page.waitForTimeout(80); } else await solve(page, 1);
    }
    await page.waitForSelector(".lk-card.is-result");
    await page.waitForSelector(".ng-plan:has-text('Przystanek odhaczony')");
    await page.goto(server.url + "#/dzis");
    await page.waitForSelector(".day-task.is-done");
    ok(await page.locator(".day-task.is-done").count() === 1, await text(page, ".day-card"));
    await page.click(".day-task.is-next .btn");
    await page.waitForSelector(".fc-session, .fc-card");
    // Nauka nowej fiszki wraca w tej samej sesji, więc ocen jest więcej niż 4
    for (let i = 0; i < 20 && !(await page.locator(".toast:has-text('Na dziś wystarczy')").count()); i++) {
      const input = page.locator("#view input[type=text]:not([disabled])");
      if (await input.count()) { await input.fill("x"); await page.keyboard.press("Enter"); } else await page.keyboard.press("Space");
      await page.waitForTimeout(150);
      await page.keyboard.press("4");
      await page.waitForTimeout(150);
    }
    await page.waitForSelector(".toast:has-text('Na dziś wystarczy')");
    await page.goto(server.url + "#/dzis");
    await page.reload();
    await page.waitForSelector(".day-card.is-complete");
    ok(/Na dziś wystarczy/.test(await text(page, ".day-card")), "brak zakończenia");
    await page.goto(server.url + "#/");
    await page.waitForSelector(".home-back");
    ok(/Na dziś wystarczy/.test(await text(page, ".home-back")), "strona główna nie wie o końcu planu");
    await close(page);
  });
  test("quiz dnia: 5 zadań odhacza quiz", async function () {
    const page = await open("#/dzis", oldProfile());
    await showPlan(page);
    await page.click(".day-minutes .option-btn:has-text('10 min')");
    await page.click(".day-task:has-text('1 quiz') .btn");
    await page.waitForFunction(function () { return location.hash === "#/cwiczenia/sesja" && document.querySelector(".ex-card"); });
    await page.evaluate(function () { // odpowiedzi różnego typu: ten sam zapis, którego używa silnik
      for (let i = 0; i < 5; i++) ELM.profileData.addAttempt({ itemId: "e2e-" + i, setId: "e2e-1", topic: "a1-czasy-present-simple", level: "A1", type: "multiple-choice", correct: true, mode: "learn" });
      ELM.app.refreshLearning();
    });
    await page.waitForSelector(".toast:has-text('Quiz odhaczony')");
    await close(page);
  });

  // --- Telefon ---
  test("bez poziomego przewijania 320 i 390 px, cele dotyku co najmniej 44 px", async function () {
    const bad = [];
    for (const width of [320, 390]) {
      for (const c of [["", null], ["#/start", null], ["", oldProfile()], ["#/dzis", oldProfile()]]) {
        const page = await open(c[0], c[1], { width: width, height: 780 });
        await page.waitForSelector(".try-card, .start-box, .home-back, .ps-back");
        if (c[0] === "#/dzis") await showPlan(page);
        await page.waitForTimeout(300);
        for (let step = 0; step < (c[0] === "#/start" ? 4 : 1); step++) {
          const r = await page.evaluate(function () {
            const small = [].slice.call(document.querySelectorAll(".home .btn, .home-links a, .try-option, .start-box button, .start-box input, .day-card button, .day-card a"))
              .filter(function (n) { const q = n.getBoundingClientRect(); return q.width && q.height < 43.5; }).map(function (n) { return n.className + " " + Math.round(n.getBoundingClientRect().height); });
            return { over: document.documentElement.scrollWidth - document.documentElement.clientWidth, small: small };
          });
          if (r.over > 0 || r.small.length) bad.push(c[0] + " @" + width + " krok " + (step + 1) + ": +" + r.over + " " + r.small.join(","));
          if (c[0] === "#/start" && step < 3) { await page.click(".start-skip"); await page.waitForTimeout(80); }
        }
        await close(page);
      }
    }
    ok(!bad.length, bad.join("; "));
  });

  await Promise.all([0, 1, 2].map(async function () { for (let j = jobs.shift(); j; j = jobs.shift()) await run(j[0], j[1]); }));

  await browser.close();
  await server.close();
  console.log("\nE2E pierwsze uruchomienie: " + passed + " ok, " + failures.length + " błędów");
  if (failures.length) process.exit(1);
}

main().catch(function (e) { console.error(e); process.exit(1); });
