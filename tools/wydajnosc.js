/*
 * wydajnosc.js — pomiar startu strony w warunkach słabego telefonu.
 *
 *   node tools/wydajnosc.js                   pomiar (mediana z 3 prób na adres)
 *   node tools/wydajnosc.js --zapisz=nazwa    dopisuje wynik do docs/wydajnosc.json
 *   node tools/wydajnosc.js --pliki           dodatkowo lista pobranych plików (największe na górze)
 *   node tools/wydajnosc.js --proby=5         liczba prób
 *   node tools/wydajnosc.js --adres=szlak     tylko adresy zawierające ten tekst
 *   node tools/wydajnosc.js --folder=ścieżka  inna wersja strony (np. rozpakowane git archive)
 *   node tools/wydajnosc.js --h2              przez HTTP/2 (jak GitHub Pages, ale bez priorytetów plików; wymaga openssl)
 *
 * Warunki: gzip, pusta pamięć podręczna, okno 390×844, sieć 1,6 Mb/s i 150 ms, procesor 4× wolniejszy.
 * „start” to żądania i KB do zdarzenia load; „razem” liczy też to, co strona dociąga później
 * w wolnej chwili (wyprzedzanie) — do 1 s ciszy w sieci. Service worker jest w pomiarze wyłączony.
 * Wymaga playwright-core i przeglądarki (jak npm run e2e); bez nich kończy się komunikatem i kodem 0.
 */
"use strict";

const fs = require("fs");
const path = require("path");
const T = require("./serwer-testowy.js");

const arg = function (name) { const a = process.argv.find(function (x) { return x.indexOf("--" + name) === 0; }); return a ? a.split("=")[1] || true : null; };
const RUNS = Number(arg("proby")) || 3;
const OUT = path.join(T.ROOT, "docs", "wydajnosc.json");

const PROFILE = { version: 2, activeId: "p_perf", profiles: [{ id: "p_perf", name: "Test", progress: {} }] };
const PAGES = [
  { name: "start (#/)", hash: "" },
  { name: "#/dzis z profilem", hash: "#/dzis", profile: true },
  { name: "#/szlak z profilem", hash: "#/szlak", profile: true },
  { name: "#/a1/czasy-present-simple", hash: "#/a1/czasy-present-simple" }
];

function median(list) { const s = list.slice().sort(function (a, b) { return a - b; }); return s[Math.floor(s.length / 2)]; }

async function measure(browser, url, spec) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: "block", ignoreHTTPSErrors: true });
  await ctx.addInitScript(function (profile) {
    if (profile && !localStorage.getItem("elm_profiles_v1")) localStorage.setItem("elm_profiles_v1", JSON.stringify(profile));
    window.__p = { lcp: 0, lcpEl: "", cls: 0 };
    new PerformanceObserver(function (l) {
      l.getEntries().forEach(function (e) {
        window.__p.lcp = e.startTime;
        const n = e.element;
        window.__p.lcpEl = n ? n.tagName.toLowerCase() + (n.className ? "." + String(n.className).split(" ")[0] : "") + " „" + (n.textContent || "").trim().slice(0, 40) + "”" : "?";
      });
    }).observe({ type: "largest-contentful-paint", buffered: true });
    new PerformanceObserver(function (l) {
      l.getEntries().forEach(function (e) { if (!e.hadRecentInput) window.__p.cls += e.value; });
    }).observe({ type: "layout-shift", buffered: true });
  }, spec.profile ? PROFILE : null);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", function (e) { errors.push(e.message); });
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 });
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });

  const files = [], urls = {};
  let open = 0, last = Date.now();
  cdp.on("Network.requestWillBeSent", function (e) { if (!/^http/.test(e.request.url)) return; urls[e.requestId] = e.request.url; open++; last = Date.now(); });
  cdp.on("Network.loadingFinished", function (e) {
    if (!urls[e.requestId]) return;
    open--; last = Date.now();
    files.push({ url: urls[e.requestId].replace(url, "").replace(/\?.*$/, "") || "index.html", kb: e.encodedDataLength / 1024 });
  });
  cdp.on("Network.loadingFailed", function (e) { if (urls[e.requestId]) { open--; last = Date.now(); } });

  const answer = await page.goto(url + spec.hash, { waitUntil: "load" });
  if (!answer.ok()) throw new Error("strona nie działa: HTTP " + answer.status());
  const atLoad = files.slice();
  const t0 = Date.now();
  while ((open > 0 || Date.now() - last < 1000) && Date.now() - t0 < 20000) await page.waitForTimeout(100);
  const r = await page.evaluate(function () {
    const fcp = performance.getEntriesByName("first-contentful-paint")[0];
    return { lcp: window.__p.lcp, lcpEl: window.__p.lcpEl, cls: window.__p.cls, fcp: fcp ? fcp.startTime : 0 };
  });
  await ctx.close();
  const sum = function (l) { return l.reduce(function (n, f) { return n + f.kb; }, 0); };
  return Object.assign(r, { req: atLoad.length, kb: sum(atLoad), reqAll: files.length, kbAll: sum(files), files: files, startFiles: atLoad.length, errors: errors });
}

(async function () {
  const b = T.browserOrNull("Wydajność");
  if (!b) return;
  const server = await T.start({ base: "/english-levels-map/", h2: !!arg("h2"), root: arg("folder") ? path.resolve(arg("folder")) : undefined });
  if (arg("h2") && !server.h2) console.log("UWAGA: brak openssl, pomiar przez HTTP/1.1.");
  const browser = await b.chromium.launch({ executablePath: b.exe, headless: true });
  const result = {};
  const rows = [];
  for (const spec of PAGES.filter(function (p) { return !arg("adres") || p.name.indexOf(arg("adres")) !== -1; })) {
    const runs = [];
    for (let i = 0; i < RUNS; i++) runs.push(await measure(browser, server.url, spec));
    const m = function (k) { return median(runs.map(function (r) { return r[k]; })); };
    const res = result[spec.name] = {
      lcp: Math.round(m("lcp")), fcp: Math.round(m("fcp")), cls: Number(m("cls").toFixed(3)),
      zadania: m("req"), kb: Math.round(m("kb")), zadaniaRazem: m("reqAll"), kbRazem: Math.round(m("kbAll"))
    };
    rows.push({ adres: spec.name, "LCP ms": res.lcp, "FCP ms": res.fcp, CLS: res.cls, "żądania": res.zadania, KB: res.kb, "żądania razem": res.zadaniaRazem, "KB razem": res.kbRazem });
    console.log(spec.name + ": LCP " + runs.map(function (r) { return Math.round(r.lcp); }).join(" / ") + " ms — " + runs[0].lcpEl);
    runs.forEach(function (r) { r.errors.forEach(function (e) { console.log("  BŁĄD JS: " + e); }); });
    if (arg("pliki")) runs[0].files.map(function (f, i) { return Object.assign({ late: i >= runs[0].startFiles }, f); }).sort(function (x, y) { return y.kb - x.kb; })
      .forEach(function (f) { console.log("  " + f.kb.toFixed(1).padStart(7) + " KB  " + f.url + (f.late ? "  (po starcie)" : "")); });
  }
  console.table(rows);
  await browser.close();
  await server.close();
  const name = arg("zapisz");
  if (name && name !== true) {
    const all = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, "utf8")) : {};
    const key = name + (server.h2 ? " (HTTP/2)" : "");
    all[key] = Object.assign(all[key] || {}, result);
    fs.writeFileSync(OUT, JSON.stringify(all, null, 2) + "\n", "utf8");
    console.log("Zapisano: docs/wydajnosc.json → " + name);
  }
})().catch(function (e) { console.error(e); process.exit(1); });
