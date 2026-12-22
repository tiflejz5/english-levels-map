/* © 2026 Adam Bogacz. Wszelkie prawa zastrzeżone. */
/*
 * e2e-zadania.js — zadania od nauczyciela od początku do końca w prawdziwej przeglądarce:
 * utworzenie → link → uczeń bez profilu i z profilem → oddanie → tabela klasy i CSV → lekcja na rzutniku.
 *
 *   node tools/e2e-zadania.js          (część npm run e2e)
 *   ZRZUTY=<folder> node tools/e2e-zadania.js   zapisuje też zrzuty ekranu
 */
"use strict";

const fs = require("fs");
const path = require("path");
const T = require("./serwer-testowy.js");
const { PROFILE, DRAWN } = require("./e2e-wejscia.js");

async function main() {
  const b = T.browserOrNull("E2E zadania");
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
  async function shot(page, name, full) { if (dir) await page.screenshot({ path: path.join(dir, name + ".png"), fullPage: !!full }); }

  async function open(hash, o) {
    o = o || {};
    const ctx = await browser.newContext({ viewport: o.size || { width: 1280, height: 860 }, serviceWorkers: "block", colorScheme: o.dark ? "dark" : "light", acceptDownloads: true });
    if (o.profile) await ctx.addInitScript(function (p) { if (location.protocol !== "about:" && !localStorage.getItem("elm_profiles_v1")) localStorage.setItem("elm_profiles_v1", p); }, PROFILE);
    const page = await ctx.newPage();
    page.errs = [];
    page.on("pageerror", function (e) { page.errs.push(e.message); });
    page.on("console", function (m) { if (m.type() === "error") page.errs.push(m.text()); });
    await page.goto(server.url + hash);
    await page.waitForFunction(DRAWN, null, { timeout: 15000 });
    return page;
  }
  async function go(page, hash, selector) { await page.evaluate(function (h) { location.hash = h; }, hash); await page.waitForSelector(selector); }
  const store = function (page) { return page.evaluate(function () { return JSON.stringify(Object.keys(localStorage).sort().map(function (k) { return [k, localStorage.getItem(k)]; })); }); };

  /** Rozwiązuje bieżącą sesję: pierwsze `bad` zadań źle, resztę dobrze (typy: wybór, luka, transformacja). */
  async function solve(page, bad) {
    for (let i = 0; i < 40; i++) {
      await page.waitForSelector(".ex-check, .ex-result");
      if (await page.$(".ex-result")) return;
      const it = await page.evaluate(function () { return ELM.exercises.currentItem(); });
      const wrong = i < bad;
      if (it.type === "multiple-choice") {
        const want = it.options[wrong ? (it.correct + 1) % it.options.length : it.correct];
        await page.evaluate(function (t) {
          const r = Array.prototype.find.call(document.querySelectorAll(".ex-card input[type=radio]"), function (x) { return x.closest("label").textContent.indexOf(t) !== -1; });
          r.click();
        }, want);
      } else if (it.type === "find-error") await page.click(".ex-body button[aria-pressed]:last-of-type");
      else {
        const f = await page.$(".ex-body input[type=text], .ex-body textarea");
        await f.fill(wrong ? "zle" : (it.accepted || it.answers || ["x"])[0]);
      }
      await page.click(".ex-check");
      await page.click(".ex-next");
    }
  }

  /** Liczby na ekranie wyniku odliczają się od zera, więc czekamy na końcową. */
  function percent(page, want) { return page.waitForFunction(function (w) { return document.querySelector(".ex-result-pct").textContent === w; }, want, { timeout: 5000 }); }

  console.log("\nZadania od nauczyciela");
  let link = "", code = "", result = "";

  await test("nauczyciel: tytuł, wyszukiwarka, wybór, termin, próg, link i kod QR", async function () {
    const page = await open("#/nauczyciel");
    ok((await page.textContent(".zd-share")).indexOf("Wpisz tytuł") !== -1, "brak podpowiedzi o tytule");
    await page.fill("#zd-title", "Powtórka przed środą: żółć i gęślą");
    for (const x of [["present simple", "l"], ["to be", "q"], ["dom i mieszkanie", "d"], ["warunki, wish", "u"]]) {
      await page.fill("#zd-q", x[0]);
      await page.click('.chip-filter[aria-label="Rodzaj"] button:nth-child(' + ({ l: 2, s: 3, u: 4, q: 5, d: 6 })[x[1]] + ")");
      await page.click(".zd-pick");
    }
    await page.fill("#zd-due", "2030-01-15");
    await page.fill("#zd-th", "60");
    await page.waitForSelector(".zd-qr-img path");
    link = await page.inputValue(".zd-link-field");
    code = link.split("#/zadanie/")[1];
    ok(link.indexOf(server.url) === 0 && /^Z1\.[0-9A-Za-z]+$/.test(code), "zły link: " + link);
    ok(link.length - server.url.length < 150, "za długi link: " + link.length);
    ok((await page.$$(".zd-rows li")).length === 4, "nie ma 4 elementów");
    await page.click(".zd-rows li:first-child .zd-down");
    ok((await page.inputValue(".zd-link-field")) !== link, "kolejność nie zmienia linku");
    await page.click(".zd-rows li:nth-child(2) .zd-up");
    ok((await page.inputValue(".zd-link-field")) === link, "powrót kolejności nie przywraca linku");
    await shot(page, "nauczyciel", true);
    await page.click(".zd-qr");
    await page.waitForSelector("dialog .zd-qr-img");
    await shot(page, "qr");
    ok(!page.errs.length, page.errs.join(" | "));
    await page.context().close();
  });

  const parallel = []; // osobne konteksty przeglądarki, więc testy nie wpływają na siebie
  parallel.push(test("uczeń bez profilu: kroki, quiz, wynik w pamięci, potem „Zapisz w profilu” i karta na „Dziś”", async function () {
    const page = await open("#/zadanie/" + code);
    await page.waitForSelector(".zd-step");
    const text = await page.textContent("#view");
    ok(text.indexOf("żółć i gęślą") !== -1 && text.indexOf("15.01.2030") !== -1 && text.indexOf("Próg zaliczenia: 60%") !== -1, text.slice(0, 200));
    ok(await page.isDisabled(".zd-hand button[type=submit]"), "oddanie bez pracy powinno być wyłączone");
    await page.click(".zd-step:nth-child(2) .btn-primary");
    await solve(page, 1);
    await percent(page, "75%");
    await shot(page, "wynik-kroku", true);
    await page.click(".ex-result a.btn-primary");
    await page.waitForSelector(".zd-step.is-done");
    ok(!(await store(page)).match(/elm_assignments/), "bez profilu nic nie powinno się zapisać");
    await page.click(".guest-note button");
    await page.fill("dialog input", "Test");
    await page.keyboard.press("Enter");
    await page.waitForFunction(function () { return !document.querySelector(".guest-note") && document.querySelector(".zd-step.is-done"); });
    ok(/elm_assignments_v1/.test(await store(page)), "postęp nie przeszedł do profilu");
    await go(page, "#/dzis", ".zd-today:not([hidden]) .zd-link");
    ok((await page.textContent(".zd-today")).indexOf("1 z 4") !== -1, await page.textContent(".zd-today"));
    await shot(page, "dzis", true);
    ok(!page.errs.length, page.errs.join(" | "));
    await page.context().close();
  }));

  const student = test("uczeń z profilem: lekcja, talia, Use of English, odświeżenie i oddanie", async function () {
    const page = await open("#/zadanie/" + code, { profile: true, size: { width: 390, height: 844 } });
    await page.waitForSelector(".zd-step");
    await page.click(".zd-step:nth-child(1) a.btn");
    await page.click(".zd-bar .btn-primary");
    await page.waitForSelector(".zd-step:nth-child(1).is-done");
    await page.click(".zd-step:nth-child(3) .zd-step-actions .btn");
    await solve(page, 12);
    await page.click('.ex-result a[href*="zadanie"]');
    await page.waitForSelector(".zd-step:nth-child(3).is-low");
    await page.click(".zd-step:nth-child(4) .zd-step-actions .btn");
    await solve(page, 0);
    await percent(page, "100%");
    ok(!/"c1|temat-dom|uoe-/.test(await page.evaluate(function () { return localStorage.getItem("elm_attempts_v1") + localStorage.getItem("elm_journal_v1"); })), "karty trafiły do dziennika");
    await page.reload();
    await page.waitForFunction(DRAWN);
    await go(page, "#/zadanie/" + code, ".zd-step:nth-child(4).is-done");
    await page.fill("#zd-nick", "=Żółw 7");
    await page.click(".zd-hand button[type=submit]");
    await page.waitForSelector(".zd-code:not([hidden])");
    result = await page.inputValue(".zd-code");
    ok(/\nW1\.[0-9A-Za-z]+$/.test(result) && result.indexOf("Zrobione: 2 z 4") !== -1 && result.indexOf("Najtrudniejsze:\n- ") !== -1, result);
    ok((await page.textContent(".zd-hand")).indexOf("da się podrobić") !== -1, "brak informacji o podrabianiu");
    await shot(page, "uczen-telefon", true);
    ok(await page.evaluate(function () { return document.documentElement.scrollWidth <= innerWidth; }), "strona szersza niż telefon");
    ok(!page.errs.length, page.errs.join(" | "));
    await page.context().close();
  });

  parallel.push(test("zły link i nieistniejący element: komunikat zamiast awarii", async function () {
    const page = await open("#/zadanie/" + code.slice(0, -3));
    ok((await page.textContent("[role=alert]")).indexOf("uszkodzony") !== -1, "brak komunikatu");
    await go(page, "#/zadanie/%3Cimg%20src=x%20onerror=alert(1)%3E", ".zd-problem");
    const ghost = await page.evaluate(function () { const Z = ELM.zadaniaLogic; return Z.encodeAssignment({ title: "<img src=x onerror=alert(1)>", steps: [Z.stepKey("s", "nie-ma"), Z.stepKey("l", "a1-czasy-present-simple")] }); });
    await go(page, "#/zadanie/" + ghost, ".zd-step.is-missing");
    ok((await page.textContent(".zd-progress")).indexOf("0 z 1") !== -1, "brakujący element liczy się do sumy");
    ok((await page.textContent("h1")) === "<img src=x onerror=alert(1)>" && !(await page.$("#view img")), "tytuł nie jest tekstem");
    await go(page, "#/lekcja/" + ghost, ".tl-cover");
    ok(!page.errs.length, page.errs.join(" | "));
    await page.context().close();
  }));

  parallel.push(student.then(function () { return test("wyniki: wiele kodów naraz, uszkodzony kod, tematy, pytania i CSV", async function () {
    const page = await open("#/nauczyciel/wyniki");
    const more = await page.evaluate(function (c) {
      const Z = ELM.zadaniaLogic, a = Z.decodeAssignment(c);
      return ["Ola", "Kot", "ola"].map(function (n, i) {
        const s = {};
        s[a.steps[1]] = { best: 25 * (i + 1), attempts: i + 1, answered: 4 * (i + 1), wrong: 3, hard: { 0: 2, 2: 1 } };
        return Z.encodeResult({ assignment: a, nick: n, day: i ? "2029-12-01" : "2030-02-01", steps: s });
      });
    }, code);
    await page.fill("#zd-paste", [result].concat(more, [more[0].slice(0, 50)]).join("\n\nHej!\n"));
    await page.click(".zd-card button[type=submit]");
    await page.waitForFunction(function () { return document.querySelector(".zd-insights") && document.querySelector(".zd-insights").textContent.indexOf("Wczytuję") === -1; });
    const t = await page.textContent(".zd-results");
    ok((await page.$$(".zd-table tbody tr")).length === 4, "nie ma 4 wierszy");
    ["Nieodczytane kody (1)", "powtórzony pseudonim", "po terminie", "Dom i mieszkanie"].forEach(function (x) { ok(t.indexOf(x) !== -1, "brak „" + x + "”"); });
    ok((await page.textContent("#view")).indexOf("Nie wystawiaj ocen") !== -1, "brak ostrzeżenia");
    const d = await Promise.all([page.waitForEvent("download"), page.click(".zd-group-head button")]);
    const csv = fs.readFileSync(await d[0].path(), "utf8");
    ok(csv.charCodeAt(0) === 0xfeff && csv.indexOf("\"'=Żółw 7\"") !== -1 && csv.trim().split("\r\n").length === 5, csv.slice(0, 400));
    ok(!/=Żółw|"W1\./.test(await store(page)), "wyniki uczniów zapisały się w przeglądarce");
    await shot(page, "wyniki", true);
    ok(!page.errs.length, page.errs.join(" | "));
    await page.context().close();
  }); }));

  parallel.push(test("lekcja: Spacja odsłania i przechodzi dalej, Esc kończy, profil bez zmian", async function () {
    const page = await open("#/dzis", { profile: true, dark: true });
    await page.waitForTimeout(1500);
    await go(page, "#/lekcja/" + code, ".tl-cover");
    const before = await store(page);
    ok(!(await page.isVisible(".topbar")) && !(await page.isVisible(".sidebar")), "widać interfejs aplikacji");
    await page.keyboard.press("Space");
    await shot(page, "lekcja-tresc");
    await page.keyboard.press("Home");
    await page.click(".tl-toc li:nth-child(2) button");
    ok(!(await page.$(".tl-answer, .is-correct")), "odpowiedź widoczna od razu");
    const n = await page.textContent(".tl-count");
    await shot(page, "lekcja-pytanie");
    await page.keyboard.press("Space");
    ok(await page.$(".tl-answer, .is-correct"), "Spacja nie odsłania");
    ok((await page.textContent(".tl-count")) === n, "Spacja od razu zmienia slajd");
    await shot(page, "lekcja-odpowiedz");
    await page.keyboard.press("PageDown");
    ok((await page.textContent(".tl-count")) !== n, "PageDown nie przechodzi dalej");
    await page.keyboard.press("ArrowLeft");
    ok((await page.textContent(".tl-count")) === n && !(await page.$(".tl-answer, .is-correct")), "strzałka w lewo nie wraca");
    await page.keyboard.press("/");
    ok(!(await page.isVisible(".search-panel").catch(function () { return false; })), "skrót wyszukiwarki działa w lekcji");
    const total = Number(n.split("/")[1]);
    for (let i = 0; i < total * 2; i++) await page.keyboard.press("Space"); // każdy slajd rysuje się bez błędu
    ok((await store(page)) === before, "lekcja zmieniła dane w przeglądarce");
    await page.keyboard.press("Escape");
    await page.waitForSelector(".zd-teacher");
    ok(await page.isVisible(".topbar"), "interfejs nie wrócił");
    ok(!page.errs.length, page.errs.join(" | "));
    await page.context().close();
  }));
  await Promise.all(parallel);

  await browser.close();
  await server.close();
  console.log("\nE2E zadania: " + passed + " ok, " + failures.length + " błędów");
  process.exitCode = failures.length ? 1 : 0;
}

main().catch(function (e) { console.error(e); process.exit(1); });
