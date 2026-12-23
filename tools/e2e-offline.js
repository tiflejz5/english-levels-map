/*
 * e2e-offline.js — działanie bez internetu po pierwszej wizycie i aktualizacja wersji (sw.js, js/pwa.js).
 *
 *   node tools/e2e-offline.js          (część npm run e2e)
 *
 * Strona stoi pod /english-levels-map/ jak na GitHub Pages, pod adresem *.localhost: przeglądarka traktuje go jak https,
 * a sw.js jak zwykłą stronę (na samym localhost działa tryb „najpierw sieć” dla zmian w kodzie).
 */
"use strict";

const fs = require("fs");
const path = require("path");
const { ROOT, browserOrNull, start } = require("./serwer-testowy.js");
const { PROFILE, DRAWN } = require("./e2e-wejscia.js");

async function main() {
  const b = browserOrNull("E2E offline");
  if (!b) return;
  let next = null; // numer „opublikowanej” nowej wersji
  let online = true;
  const read = function (f) { return fs.readFileSync(path.join(ROOT, f), "utf8"); };
  const server = await start({
    base: "/english-levels-map/",
    offline: function () { return !online; },
    override: function (rel) {
      if (!next) return null;
      if (rel === "index.html") return read(rel).replace(/\?v=\d+/g, "?v=" + next);
      return rel === "sw.js" ? read(rel).replace(/const VERSION = "\d+"/, 'const VERSION = "' + next + '"') : null;
    }
  });
  const BASE = server.url.replace("127.0.0.1", "elm.localhost");
  const browser = await b.chromium.launch({ executablePath: b.exe, headless: true });
  let passed = 0;
  const failures = [];
  async function test(name, fn) {
    try { await fn(); passed++; console.log("  ok  " + name); } catch (e) { failures.push(name); console.log("  BŁĄD " + name + "\n       " + e.message.split("\n")[0]); }
  }
  function ok(cond, msg) { if (!cond) throw new Error(msg); }
  const h1 = async function (page, hash) {
    await page.goto(BASE + hash);
    await page.waitForFunction(DRAWN, null, { timeout: 10000 });
    return page.textContent("#view");
  };
  const errs = [];
  async function visit(before) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.addInitScript(function (p) { if (location.protocol !== "about:" && !localStorage.getItem("elm_profiles_v1")) localStorage.setItem("elm_profiles_v1", p); }, PROFILE);
    const page = await ctx.newPage();
    page.on("pageerror", function (e) { errs.push(e.message); });
    if (before) await before(page);
    return page;
  }
  /** Czeka, aż fn() w stronie (async) zwróci prawdę. */
  async function until(page, fn, what) {
    const end = Date.now() + 40000;
    while (!(await page.evaluate(fn))) {
      if (Date.now() > end) throw new Error("nie doczekano się: " + what);
      await page.waitForTimeout(100);
    }
  }

  console.log("\nBez internetu po pierwszej wizycie");
  const page = await visit();
  await test("pierwsza wizyta: sw.js zapisuje powłokę w pamięci wersji z index.html", async function () {
    await h1(page, "#/a2/czasy-past-simple");
    await until(page, async function () {
      const reg = await navigator.serviceWorker.getRegistration();
      if (!reg || !reg.active || !navigator.serviceWorker.controller) return false;
      return !!(await caches.match(new URL("niezbednik/tresci/a2.js?v=" + ELM.pliki.VERSION, location.href).href)); // treść z pierwszej wizyty
    }, "sw.js przejmuje stronę");
    const s = await page.evaluate(async function () {
      const names = await caches.keys();
      const urls = (await (await caches.open(names[0])).keys()).map(function (r) { return r.url; });
      return { names: names, urls: urls, v: ELM.pliki.VERSION };
    });
    ok(s.names.length === 1 && s.names[0] === "elm-pliki-" + s.v, "pamięci: " + s.names.join(", ") + " przy wersji " + s.v);
    ["css/style.css?v=", "js/app.js?v=", "js/szlak.js?v=", "assets/fonts/atkinson-latin.woff2", "niezbednik/tresci/a2.js?v="].forEach(function (f) {
      ok(s.urls.some(function (u) { return u.indexOf(BASE + f) === 0; }), "brak w pamięci: " + f);
    });
    ok(s.urls.every(function (u) { return u.indexOf(BASE) === 0; }), "adres spoza strony");
  });
  online = false;
  [["#/", "Wróć do nauki"], ["#/dzis", "Następny przystanek na Polanie"], ["#/a2/czasy-past-simple", "Past Simple"], ["#/szlak", "Szlak"], ["#/powtorki", "Fiszki i błędy"], ["#/statystyki", "Statystyki"]].forEach(function (a) {
    page.todo = (page.todo || []).concat([a]);
  });
  for (const a of page.todo) {
    await test("offline, odświeżenie: " + a[0], async function () {
      await page.goto("about:blank");
      const t = await h1(page, a[0]);
      ok(t.indexOf(a[1]) !== -1, "jest: " + t.slice(0, 120));
    });
  }
  await test("offline, treść jeszcze nieotwierana: komunikat zamiast pustej strony, po powrocie sieci działa", async function () {
    await page.goto(BASE + "#/c2/sciaga");
    await page.waitForSelector(".view-error", { timeout: 8000 });
    online = true;
    await page.click(".view-error button");
    await page.waitForSelector(".view-error", { state: "detached", timeout: 8000 });
    await page.waitForFunction(DRAWN, null, { timeout: 8000 });
    ok(!errs.length, "błędy: " + errs.join(" | "));
  });

  console.log("\nNowa wersja");
  await test("komunikat dopiero po wyjściu z zadania, bez samoczynnego odświeżenia; „Odśwież” włącza nową wersję", async function () {
    await h1(page, "#/cwiczenia/zestaw/a1-present-simple");
    await page.evaluate(function () { window.TA_SAMA_STRONA = true; });
    const old = await page.evaluate(function () { return ELM.pliki.VERSION; });
    next = Number(old) + 1;
    await page.evaluate(async function () { await (await navigator.serviceWorker.getRegistration()).update(); });
    await until(page, async function () { return !!(await navigator.serviceWorker.getRegistration()).waiting; }, "nowa wersja pobrana");
    await page.waitForTimeout(800);
    ok(!(await page.$(".toast")), "komunikat w trakcie zadania");
    await page.evaluate(function () { location.hash = "#/a1"; });
    await page.waitForSelector(".toast >> text=Dostępna nowa wersja", { timeout: 5000 });
    ok(await page.evaluate(function () { return window.TA_SAMA_STRONA === true; }), "strona odświeżyła się sama");
    await page.click(".toast .toast-action");
    await page.waitForFunction(function (v) { return !window.TA_SAMA_STRONA && window.ELM && ELM.pliki && ELM.pliki.VERSION === v; }, String(next), { timeout: 10000 });
    const names = await page.evaluate(function () { return caches.keys(); });
    ok(names.length === 1 && names[0] === "elm-pliki-" + next, "zostały pamięci: " + names.join(", "));
  });
  await test("po aktualizacji wcześniej otwierane treści nadal działają offline", async function () {
    online = false;
    await page.goto("about:blank");
    const t = await h1(page, "#/a2/czasy-past-simple");
    ok(t.indexOf("Past Simple") !== -1, "jest: " + t.slice(0, 120));
    online = true;
  });

  await browser.close();
  await server.close();
  console.log("\nE2E offline: " + passed + " ok, " + failures.length + " błędów" + (failures.length ? " (" + failures.join("; ") + ")" : ""));
  process.exitCode = failures.length ? 1 : 0;
}

main().catch(function (e) { console.error(e); process.exit(1); });
