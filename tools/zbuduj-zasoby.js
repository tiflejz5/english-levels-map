/*
 * zbuduj-zasoby.js — kopiuje zasoby z paczek npm do folderu assets/,
 * żeby strona działała BEZ node_modules (GitHub Pages, otwieranie z dysku).
 *
 * Użycie (z folderu projektu, po `npm install`):
 *   npm run zasoby        (albo: node tools/zbuduj-zasoby.js)
 *
 * Co trafia do assets/:
 *   fonts/   — National Park (nagłówki) i Atkinson Hyperlegible Next (tekst, też kursywa), oś wght, podzbiory latin
 *              i latin-ext (polskie znaki), woff2, przycięte do znaków używanych w aplikacji i grubości z css/style.css.
 *              Źródła: paczka docs/rozbudowa-v11-kraina/assets/fonts. Wymaga subset-font; bez niej zostają fonty,
 *              które już są w assets/fonts
 *   ikony.js — dane używanych ikon Lucide (ELM.ICON_NODES), rysowane przez
 *              js/icons.js bez innerHTML; lista ikon: ICONS poniżej
 *   vendor/gsap.min.js — GSAP (ładowany na żądanie przez ELM.loadGsap)
 *   vendor/DrawSVGPlugin.min.js, MotionPathPlugin.min.js — wtyczki GSAP (też na żądanie)
 *   vendor/qrcode.js — qrcode-generator, licencja MIT (vendor/qrcode-LICENSE.txt); kod QR zadania, js/nauczyciel.js
 *
 * Dodanie ikony: dopisz jej nazwę (z lucide.dev) do ICONS i uruchom skrypt.
 */
"use strict";

const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const NM = path.join(ROOT, "node_modules");
const OUT = path.join(ROOT, "assets");

const FONT_SRC = path.join(ROOT, "docs", "rozbudowa-v11-kraina", "assets", "fonts");
const FONTS = [
  // [plik w paczce, nazwa docelowa, zakres grubości używany w css/style.css (szerszy = większy plik)]
  ["national-park-latin-wght-normal.woff2", "national-park-latin.woff2", [600, 750]],
  ["national-park-latin-ext-wght-normal.woff2", "national-park-latin-ext.woff2", [600, 750]],
  ["atkinson-hyperlegible-next-latin-wght-normal.woff2", "atkinson-latin.woff2", [400, 750]],
  ["atkinson-hyperlegible-next-latin-ext-wght-normal.woff2", "atkinson-latin-ext.woff2", [400, 750]],
  ["atkinson-hyperlegible-next-latin-wght-italic.woff2", "atkinson-kursywa-latin.woff2", [400, 750]],
  ["atkinson-hyperlegible-next-latin-ext-wght-italic.woff2", "atkinson-kursywa-latin-ext.woff2", [400, 750]]
];

/** Znaki fontów: cały zestaw latin-1 (własne słowa i notatki ucznia), polskie litery i wszystko, co występuje w aplikacji (np. IPA). */
function usedChars() {
  const set = new Set("ąćęłńóśźżĄĆĘŁŃÓŚŹŻŒœ„”“’‘–—…•");
  for (let i = 32; i < 256; i++) if (i < 127 || i > 159) set.add(String.fromCharCode(i));
  ["index.html", "js", "css", "niezbednik", "dane", "cwiczenia", "szlak"].forEach(function (d) {
    (function walk(p) {
      if (fs.statSync(p).isDirectory()) fs.readdirSync(p).forEach(function (f) { walk(path.join(p, f)); });
      else if (/\.(js|md|json|html|css)$/.test(p)) for (const c of fs.readFileSync(p, "utf8")) set.add(c);
    })(path.join(ROOT, d));
  });
  return Array.from(set).join("");
}

// Używane ikony Lucide (nazwy jak na lucide.dev)
const ICONS = [
  "sunrise", "target", "notebook-pen", "award", "menu", "x", "pencil", "check", "plus",
  "chevron-right", "chevron-left", "chevron-down", "arrow-left", "arrow-right",
  "sun", "moon", "sun-moon", "mic", "square", "download", "upload", "rotate-ccw",
  "trash", "search", "copy", "play", "pause", "timer", "circle-question-mark", "map",
  "flag", "info", "triangle-alert", "user-round", "external-link",
  "pin", "pin-off", "panel-left-open", "panel-left-close",
  "flame", "calendar-days", "map-pin", "list-checks", "sparkles", "notebook-text", "eye",
  "flask-conical", "dumbbell", "volume-2", "shuffle", "arrow-left-right", "split", "layout-grid", "route",
  "chart-column", "notebook", "clock", "corner-down-left", "file-text", "graduation-cap", "undo-2", "layers", "star", "tent", "footprints", "stamp", "volume-x"
];

function need(file) {
  if (!fs.existsSync(file)) {
    console.error("BŁĄD: brak " + path.relative(ROOT, file) + ". Uruchom najpierw: npm install");
    process.exit(1);
  }
  return file;
}

fs.mkdirSync(path.join(OUT, "fonts"), { recursive: true });
fs.mkdirSync(path.join(OUT, "vendor"), { recursive: true });

// ---------- Fonty ----------
async function buildFonts() {
  let subset;
  try { subset = (await import("subset-font")).default; } catch (e) { // import(), nie require: zależność ma top-level await
    console.log("Fonty: bez zmian (" + (e.code === "ERR_MODULE_NOT_FOUND" ? "brak paczki subset-font; uruchom npm install, żeby je przyciąć od nowa" : e.message) + ")");
    return;
  }
  const text = usedChars();
  let before = 0, after = 0;
  for (const f of FONTS) {
    const src = fs.readFileSync(need(path.join(FONT_SRC, f[0])));
    const out = await subset(src, text, { targetFormat: "woff2", variationAxes: { wght: { min: f[2][0], max: f[2][1] } } });
    fs.writeFileSync(path.join(OUT, "fonts", f[1]), out);
    before += src.length;
    after += out.length;
  }
  console.log("Fonty: " + FONTS.length + " plików, " + Math.round(after / 1024) + " KB (przed przycięciem " + Math.round(before / 1024) + " KB)");
}
// Licencje fontów (SIL OFL) obok plików
[["LICENSE-national-park.txt", "NationalPark-LICENSE.txt"], ["LICENSE-atkinson.txt", "Atkinson-LICENSE.txt"]].forEach(function (l) {
  fs.copyFileSync(need(path.join(FONT_SRC, l[0])), path.join(OUT, "fonts", l[1]));
});

// ---------- Ikony ----------
const nodes = JSON.parse(fs.readFileSync(need(path.join(NM, "lucide-static", "icon-nodes.json")), "utf8"));
const icons = {};
const missing = [];
ICONS.forEach(function (name) {
  if (nodes[name]) icons[name] = nodes[name];
  else missing.push(name);
});
if (missing.length) {
  console.error("BŁĄD: nie ma takich ikon w lucide-static: " + missing.join(", "));
  process.exit(1);
}
const lucideVersion = JSON.parse(fs.readFileSync(path.join(NM, "lucide-static", "package.json"), "utf8")).version;
fs.writeFileSync(path.join(OUT, "ikony.js"),
  "/*\n * PLIK GENEROWANY AUTOMATYCZNIE — nie edytuj ręcznie.\n" +
  " * Ikony Lucide " + lucideVersion + " (licencja ISC, https://lucide.dev), tylko używane.\n" +
  " * Odśwież poleceniem: npm run zasoby\n */\n" +
  "window.ELM = window.ELM || {};\nwindow.ELM.ICON_NODES = " + JSON.stringify(icons) + ";\n", "utf8");
const lucideLicense = path.join(NM, "lucide-static", "LICENSE");
if (fs.existsSync(lucideLicense)) fs.copyFileSync(lucideLicense, path.join(OUT, "Lucide-LICENSE.txt"));

// ---------- GSAP ----------
fs.copyFileSync(need(path.join(NM, "gsap", "dist", "gsap.min.js")), path.join(OUT, "vendor", "gsap.min.js"));
// Wtyczki (od 3.13 darmowe): rysowanie ścieżki szlaku i ruch znacznika po ścieżce
["DrawSVGPlugin.min.js", "MotionPathPlugin.min.js"].forEach(function (f) {
  fs.copyFileSync(need(path.join(NM, "gsap", "dist", f)), path.join(OUT, "vendor", f));
});
const gsapVersion = JSON.parse(fs.readFileSync(path.join(NM, "gsap", "package.json"), "utf8")).version;

// ---------- Kod QR (licencja: assets/vendor/qrcode-LICENSE.txt, wpisana ręcznie, bo paczka nie ma pliku LICENSE) ----------
fs.copyFileSync(need(path.join(NM, "qrcode-generator", "dist", "qrcode.js")), path.join(OUT, "vendor", "qrcode.js"));

console.log("Ikony: " + Object.keys(icons).length + " (Lucide " + lucideVersion + ")");
console.log("GSAP " + gsapVersion + ": assets/vendor/gsap.min.js (ładowany tylko na żądanie)");
buildFonts().catch(function (e) { console.error("BŁĄD: fonty: " + e.message); process.exit(1); });
