/*
 * zbuduj-ikony-pwa.js — ikony aplikacji (manifest.webmanifest) i obraz podglądu linku (Open Graph) z assets/favicon.svg.
 *
 *   node tools/zbuduj-ikony-pwa.js     (tylko po zmianie znaku; wymaga playwright-core i przeglądarki)
 *
 * assets/ikona-192.png, ikona-512.png — znak jak favicon; ikona-maska-512.png — tło na cały kwadrat i znak w bezpiecznym
 * środku (maskable: system przycina brzegi); podglad.png — 1200 × 630.
 */
"use strict";

const fs = require("fs");
const path = require("path");
const { ROOT, browserOrNull, start } = require("./serwer-testowy.js");

(async function () {
  const b = browserOrNull("Ikony");
  if (!b) return;
  let html = "";
  const server = await start({ override: function (rel) { return rel === "ikona.html" ? html : null; } });
  const browser = await b.chromium.launch({ executablePath: b.exe, headless: true });
  const page = await browser.newPage();
  const svg = fs.readFileSync(path.join(ROOT, "assets", "favicon.svg"), "utf8").replace(/<!--[^]*?-->/g, "");
  const ink = /<rect[^>]*fill="(#[0-9a-f]+)"/i.exec(svg)[1];
  const bare = svg.replace(/<rect[^>]*\/>/, "");

  async function shot(file, w, h, body, css) {
    await page.setViewportSize({ width: w, height: h });
    html = "<!DOCTYPE html><meta charset=utf-8><style>@font-face{font-family:F;src:url(assets/fonts/fraunces-latin.woff2);font-weight:500 700}" +
      "@font-face{font-family:G;src:url(assets/fonts/inter-latin.woff2);font-weight:400 750}@font-face{font-family:H;src:url(assets/fonts/inter-latin-ext.woff2);font-weight:400 750}" +
      "*{margin:0}svg{display:block}" + css + "</style>" + body;
    await page.goto(server.url + "ikona.html");
    await page.evaluate(function () { return document.fonts.ready; });
    await page.screenshot({ path: path.join(ROOT, "assets", file), omitBackground: true });
    console.log("assets/" + file + ": " + Math.round(fs.statSync(path.join(ROOT, "assets", file)).size / 1024) + " KB");
  }

  await shot("ikona-192.png", 192, 192, svg, "svg{width:192px;height:192px}");
  await shot("ikona-512.png", 512, 512, svg, "svg{width:512px;height:512px}");
  await shot("ikona-maska-512.png", 512, 512, bare, "body{background:" + ink + "}svg{width:400px;height:400px;margin:56px}");
  await shot("podglad.png", 1200, 630, "<main>" + svg + "<div><h1>English Levels Map</h1><p>Mapa angielskiego od A1 do C2: wyjaśnienia, ćwiczenia, fiszki i egzaminy</p></div></main>",
    "body{background:#faf6ee;color:#1d2433}main{height:630px;display:flex;align-items:center;gap:64px;padding:0 96px;box-sizing:border-box}svg{width:260px;height:260px;flex:none}h1{font:640 84px/1.05 F,serif;letter-spacing:-.02em}p{font:500 34px/1.4 G,H,sans-serif;margin-top:28px}");
  await browser.close();
  await server.close();
})().catch(function (e) { console.error(e); process.exit(1); });
