/*
 * zbuduj-ikony-pwa.js — ikony aplikacji (manifest.webmanifest) i obraz podglądu linku (Open Graph) z assets/favicon.svg.
 *
 *   node tools/zbuduj-ikony-pwa.js     (tylko po zmianie znaku; wymaga playwright-core i przeglądarki)
 *
 * assets/ikona-192.png, ikona-512.png — znak jak favicon; ikona-maska-512.png — tło na cały kwadrat i znak w bezpiecznym
 * środku (maskable: system przycina brzegi); favicon-180.png — tło na cały kwadrat (iOS sam zaokrągla rogi);
 * podglad.png — 1200 × 630, scena Polany z paczki v11 i pas ze znakiem.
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
    html = "<!DOCTYPE html><meta charset=utf-8><style>@font-face{font-family:F;src:url(assets/fonts/national-park-latin.woff2);font-weight:600 750}" +
      "@font-face{font-family:G;src:url(assets/fonts/atkinson-latin.woff2);font-weight:400 750}@font-face{font-family:H;src:url(assets/fonts/atkinson-latin-ext.woff2);font-weight:400 750}" +
      "*{margin:0}svg{display:block}" + css + "</style>" + body;
    await page.goto(server.url + "ikona.html");
    await page.evaluate(function () { return document.fonts.ready; });
    await page.screenshot({ path: path.join(ROOT, "assets", file), omitBackground: true });
    console.log("assets/" + file + ": " + Math.round(fs.statSync(path.join(ROOT, "assets", file)).size / 1024) + " KB");
  }

  await shot("ikona-192.png", 192, 192, svg, "svg{width:192px;height:192px}");
  await shot("ikona-512.png", 512, 512, svg, "svg{width:512px;height:512px}");
  await shot("ikona-maska-512.png", 512, 512, bare, "body{background:" + ink + "}svg{width:400px;height:400px;margin:56px}");
  await shot("favicon-180.png", 180, 180, bare, "body{background:" + ink + "}svg{width:180px;height:180px}");
  const scene = fs.readFileSync(path.join(ROOT, "docs", "rozbudowa-v11-kraina", "assets", "krainy", "scena-a1.svg"), "utf8");
  await shot("podglad.png", 1200, 630, scene + "<h1>English<br>Levels Map</h1><footer>" + bare + "<p>Angielski od A1 do C2: krótkie lekcje, fiszki i egzaminy</p></footer>",
    "body{background:" + ink + ";color:" + ink + "}.scena{width:1200px;height:480px}h1{position:absolute;left:72px;top:48px;font:750 108px/1 F,sans-serif}" +
    "footer{display:flex;align-items:center;gap:24px;height:150px;padding:0 72px 0 52px;color:#fff}footer svg{width:120px;height:120px;flex:none}p{font:600 36px/1.3 G,H,sans-serif}");
  await browser.close();
  await server.close();
})().catch(function (e) { console.error(e); process.exit(1); });
