/* © 2026 Adam Bogacz. Wszelkie prawa zastrzeżone. */
/*
 * e2e-plany.js — plany są wyłączone (nic się nie wczytuje ani nie pokazuje), a podgląd ?plany=demo działa na localhost.
 * Uruchamia go npm run e2e.
 */
"use strict";

const T = require("./serwer-testowy.js");
const { PROFILE, DRAWN } = require("./e2e-wejscia.js");

async function main() {
  const b = T.browserOrNull("E2E plany");
  if (!b) return;
  // Losowe opóźnienie: trzy pliki planów muszą się wykonać po kolei mimo różnego czasu pobierania
  const server = await T.start({ delay: function (rel) { return /\.js$/.test(rel) ? Math.random() * 200 : 0; } });
  const browser = await b.chromium.launch({ executablePath: b.exe, headless: true });
  let bad = 0;
  async function check(name, url, want) {
    const ctx = await browser.newContext({ serviceWorkers: "block" });
    await ctx.addInitScript(function (p) { if (location.protocol !== "about:") localStorage.setItem("elm_profiles_v1", p); }, PROFILE);
    const page = await ctx.newPage();
    const errs = [];
    page.on("pageerror", function (e) { errs.push(e.message); });
    await page.goto(server.url + url);
    await page.waitForFunction(DRAWN, null, { timeout: 15000 });
    await page.waitForTimeout(1500);
    const s = await page.evaluate(function () {
      return { ui: !!ELM.planUI, css: !!document.querySelector('link[href^="css/plan.css"]'), text: document.getElementById("view").textContent,
        keys: Object.keys(localStorage).filter(function (k) { return /^elm_plan/.test(k); }) };
    });
    const fail = errs[0] || want(s);
    if (fail) bad++;
    console.log(fail ? "  BŁĄD " + name + "\n       " + fail : "  ok  " + name);
    await ctx.close();
  }
  console.log("\nPlany");
  const off = function (s) { return s.ui || s.css || s.keys.length || /planu Plus/.test(s.text) ? "ślad planów: " + JSON.stringify(s).slice(0, 200) : ""; };
  await check("wyłączone: #/plany nie wczytuje kodu planów", "#/plany", off);
  await check("wyłączone: test końcowy dostępny jak dotąd", "#/a1/test", off);
  await check("demo: #/plany pokazuje porównanie", "?plany=demo#/plany", function (s) { return s.ui && s.css && /Plus/.test(s.text) ? "" : "brak strony planów: " + s.text.slice(0, 150); });
  await check("demo: test końcowy pokazuje kartę planu", "?plany=demo#/a1/test", function (s) { return /planu Plus/.test(s.text) ? "" : "brak karty: " + s.text.slice(0, 150); });
  await browser.close();
  await server.close();
  console.log("\nE2E plany: " + (4 - bad) + " ok, " + bad + " błędów");
  process.exitCode = bad ? 1 : 0;
}

main().catch(function (e) { console.error(e); process.exit(1); });
